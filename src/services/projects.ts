import type { Json, Tables, TablesInsert } from "@/integrations/supabase/types";
import type {
  Pledge,
  Project,
  ProjectDetail,
  ProjectDraft,
  ProjectFilters,
  ProjectRecordStatus,
  ProjectWithStats,
  SortKey,
  User,
} from "@/types";
import { evaluateProject } from "@/lib/rules";
import { check, currentUserId, requireUserId, sb, serviceError, unwrap } from "./db";
import {
  encodeCover,
  toEndorsement,
  toPool,
  toProject,
  toQuestion,
  toUpdate,
  toUser,
} from "./mappers";

// Explicit FK names: projects and profiles are linked through several tables.
const PROJECT_SELECT =
  "*, creator:profiles!projects_creator_id_fkey(*), matching_pool:matching_pools!projects_matching_pool_id_fkey(*), endorsements(count)";

type ProjectRow = Tables<"projects"> & {
  creator: Tables<"profiles"> | null;
  matching_pool: Tables<"matching_pools"> | null;
  endorsements: { count: number }[];
};

type FactPledge = Pick<Pledge, "amount" | "donorId" | "region" | "status" | "matchedAmount">;

/** Anonymous pledge facts per project, for evaluateProject (src/lib/rules.ts). */
async function loadFacts(ids: string[]): Promise<Map<string, FactPledge[]>> {
  const map = new Map<string, FactPledge[]>();
  if (!ids.length) return map;
  const { data, error } = await sb().rpc("project_pledge_facts", { p_project_ids: ids });
  check(error);
  for (const f of data ?? []) {
    const list = map.get(f.project_id) ?? [];
    list.push({
      amount: Number(f.amount),
      donorId: f.donor_key,
      region: f.region,
      status: f.status,
      matchedAmount: Number(f.matched_amount),
    });
    map.set(f.project_id, list);
  }
  return map;
}

const unknownCreator = (id: string): User => ({
  id,
  name: "",
  handle: "",
  bio: "",
  country: "",
  links: {},
  badges: [],
  reputation: 0,
  joinedAt: new Date(0).toISOString(),
});

/** Attach derived stats + creator, using the shared rules. */
async function enrichRows(rows: ProjectRow[], now = new Date()): Promise<ProjectWithStats[]> {
  const facts = await loadFacts(rows.map((r) => r.id));
  return rows.map((r) => {
    const p = toProject(r, now.getTime());
    const e = evaluateProject({
      target: p.target,
      deadline: p.deadline,
      pledges: facts.get(r.id) ?? [],
      now,
    });
    return {
      ...p,
      creator: r.creator ? toUser(r.creator) : unknownCreator(r.creator_id),
      endorsementCount: r.endorsements?.[0]?.count ?? 0,
      matchingPool: r.matching_pool ? toPool(r.matching_pool) : undefined,
      stats: {
        raised: e.raised,
        donorCount: e.donorCount,
        regions: e.regions,
        regionCount: e.regionCount,
        percent: e.percent,
        daysLeft: e.daysLeft,
        outcome: p.status === "frozen" ? "frozen" : p.status === "merged" ? "merged" : e.outcome,
        qualifies: e.qualifies,
        matchedTotal: e.matchedTotal,
      },
    };
  });
}

/** Internal: load projects (RLS-filtered) with stats. Used by admin too. */
export async function loadProjectsWithStats(
  where: { status?: ProjectRecordStatus[]; ids?: string[]; creatorId?: string } = {},
): Promise<ProjectWithStats[]> {
  let q = sb().from("projects").select(PROJECT_SELECT);
  if (where.status) q = q.in("status", where.status);
  if (where.ids) q = q.in("id", where.ids);
  if (where.creatorId) q = q.eq("creator_id", where.creatorId);
  const { data, error } = await q.order("created_at", { ascending: false });
  check(error);
  return enrichRows((data ?? []) as unknown as ProjectRow[]);
}

function applyFilters(list: ProjectWithStats[], f: ProjectFilters): ProjectWithStats[] {
  const q = f.search?.trim().toLowerCase();
  return list.filter((p) => {
    if (!f.includeEnded && p.stats.outcome !== "active") return false;
    if (
      q &&
      ![p.title, p.pitch, p.creator.name, p.description].some((s) => s.toLowerCase().includes(q))
    )
      return false;
    if (f.causeAreas?.length && !f.causeAreas.includes(p.causeArea)) return false;
    if (f.types?.length && !f.types.includes(p.type)) return false;
    if (f.budgetMin != null && p.target < f.budgetMin) return false;
    if (f.budgetMax != null && p.target > f.budgetMax) return false;
    if (f.fundedMin != null && p.stats.percent < f.fundedMin) return false;
    if (f.daysLeftMax != null && p.stats.daysLeft > f.daysLeftMax) return false;
    if (f.region && !p.stats.regions.includes(f.region)) return false;
    if (f.hasEndorsements && p.endorsementCount === 0) return false;
    return true;
  });
}

function applySort(list: ProjectWithStats[], sort: SortKey, userRegion?: string) {
  const s = [...list];
  switch (sort) {
    case "ending_soon":
      return s.sort((a, b) => +new Date(a.deadline) - +new Date(b.deadline));
    case "closest_to_goal":
      return s.sort((a, b) => b.stats.percent - a.stats.percent);
    case "newest":
      return s.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    case "smallest_budget":
      return s.sort((a, b) => a.target - b.target);
    case "most_endorsed":
      return s.sort((a, b) => b.endorsementCount - a.endorsementCount);
    case "needs_my_region": {
      const needs = (p: ProjectWithStats) =>
        userRegion && !p.stats.regions.includes(userRegion) ? 1 : 0;
      return s.sort((a, b) => needs(b) - needs(a) || a.stats.regionCount - b.stats.regionCount);
    }
  }
}

export async function getProjects(
  filters: ProjectFilters = {},
  sort: SortKey = "ending_soon",
  opts: { userRegion?: string } = {},
): Promise<ProjectWithStats[]> {
  const live = await loadProjectsWithStats({ status: ["live"] });
  const sorted = applySort(applyFilters(live, filters), sort, opts.userRegion);
  // Real projects first; labelled demo projects after them.
  return [...sorted.filter((p) => !p.isDemo), ...sorted.filter((p) => p.isDemo)];
}

export async function getProject(id: string): Promise<ProjectDetail | null> {
  const { data, error } = await sb()
    .from("projects")
    .select(
      `${PROJECT_SELECT}, endorsement_list:endorsements(*, endorser:endorsers(name, title)), questions(*, asker:profiles!questions_asker_id_fkey(name)), updates(*)`,
    )
    .eq("id", id)
    .maybeSingle();
  check(error);
  if (!data) return null;
  type DetailRow = ProjectRow & {
    endorsement_list: (Tables<"endorsements"> & {
      endorser: Pick<Tables<"endorsers">, "name" | "title"> | null;
    })[];
    questions: (Tables<"questions"> & { asker: { name: string } | null })[];
    updates: Tables<"updates">[];
  };
  const row = data as unknown as DetailRow;
  const [[base], members, combinedFrom, mergedInto] = await Promise.all([
    enrichRows([row]),
    sb()
      .from("project_members")
      .select("user_id, share, member:profiles!project_members_user_id_fkey(name)")
      .eq("project_id", id),
    sb().from("projects").select("id, title").eq("merged_into", id),
    row.merged_into
      ? sb().from("projects").select("id, title").eq("id", row.merged_into).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  check(members.error);
  check(combinedFrom.error);
  const newest = (a: { created_at: string }, b: { created_at: string }) =>
    +new Date(b.created_at) - +new Date(a.created_at);
  return {
    ...base!,
    endorsements: row.endorsement_list.map((e) => toEndorsement(e, e.endorser)),
    questions: [...row.questions].sort(newest).map((q) => toQuestion(q, q.asker?.name ?? "")),
    updates: [...row.updates].sort(newest).map(toUpdate),
    members: (
      (members.data ?? []) as unknown as {
        user_id: string;
        share: number;
        member: { name: string } | null;
      }[]
    )
      .map((m) => ({
        userId: m.user_id,
        name: m.member?.name || "Creator",
        share: Number(m.share),
      }))
      .sort((a, b) => b.share - a.share),
    combinedFrom: (combinedFrom.data ?? []).map((p) => ({ id: p.id, title: p.title })),
    mergedIntoProject: mergedInto.data
      ? { id: mergedInto.data.id, title: mergedInto.data.title }
      : undefined,
  };
}

export async function getProjectsByCreator(creatorId?: string): Promise<ProjectWithStats[]> {
  const id = creatorId ?? (await currentUserId());
  if (!id) return [];
  return loadProjectsWithStats({ creatorId: id });
}

export async function getSavedProjects(): Promise<ProjectWithStats[]> {
  const ids = await getSavedIds();
  if (!ids.length) return [];
  const projects = await loadProjectsWithStats({ ids });
  const byId = new Map(projects.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is ProjectWithStats => !!p);
}

export async function toggleSaveProject(id: string, save?: boolean): Promise<boolean> {
  const userId = await requireUserId();
  const has = (await getSavedIds()).includes(id);
  const next = save ?? !has;
  if (next && !has) {
    const { error } = await sb().from("saved_projects").insert({ user_id: userId, project_id: id });
    check(error);
  }
  if (!next && has) {
    const { error } = await sb()
      .from("saved_projects")
      .delete()
      .eq("user_id", userId)
      .eq("project_id", id);
    check(error);
  }
  return next;
}

/** Newest first. Empty when signed out. */
export async function getSavedIds(): Promise<string[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const { data, error } = await sb()
    .from("saved_projects")
    .select("project_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  check(error);
  return (data ?? []).map((r) => r.project_id);
}

// ---------- Drafts & creation ----------

export const EMPTY_DRAFT: ProjectDraft = {
  title: "",
  pitch: "",
  description: "",
  causeArea: "",
  type: "",
  coverImage: "",
  goals: "",
  progressSoFar: "",
  milestones: [],
  target: 1000,
  budgetItems: [],
  deadlineDays: 30,
  partialPlan: "",
  bio: "",
  links: {},
  payoutMethod: "",
  payoutAccount: "",
};

export async function getDraft(): Promise<ProjectDraft> {
  const userId = await currentUserId();
  if (!userId) return structuredClone(EMPTY_DRAFT);
  const { data, error } = await sb()
    .from("project_drafts")
    .select("data, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  check(error);
  if (!data) return structuredClone(EMPTY_DRAFT);
  return {
    ...structuredClone(EMPTY_DRAFT),
    ...(data.data as Partial<ProjectDraft>),
    updatedAt: data.updated_at,
  };
}

export async function saveDraft(draft: ProjectDraft): Promise<ProjectDraft> {
  const userId = await requireUserId();
  // Payout details are never stored in drafts; payout setup happens with the processor.
  const { updatedAt: _updatedAt, payoutAccount: _payoutAccount, ...data } = draft;
  const values: TablesInsert<"project_drafts"> = {
    user_id: userId,
    data: { ...data, payoutAccount: "" } as unknown as Json,
  };
  const { data: row, error } = await sb()
    .from("project_drafts")
    .upsert(values)
    .select("updated_at")
    .single();
  check(error);
  return { ...draft, updatedAt: row?.updated_at ?? new Date().toISOString() };
}

export async function createProject(draft: ProjectDraft): Promise<Project> {
  if (!draft.causeArea || !draft.type) throw serviceError("invalid", "Missing cause area or type");
  const userId = await requireUserId();
  const res = await sb()
    .from("projects")
    .insert({
      id: crypto.randomUUID(),
      creator_id: userId,
      title: draft.title,
      pitch: draft.pitch,
      description: draft.description,
      cause_area: draft.causeArea,
      type: draft.type,
      cover_image: encodeCover(draft.coverImage, draft.causeArea),
      target: draft.target,
      duration_days: draft.deadlineDays,
      budget_items: draft.budgetItems as unknown as Tables<"projects">["budget_items"],
      milestones: draft.milestones as unknown as Tables<"projects">["milestones"],
      goals: draft.goals,
      progress_so_far: draft.progressSoFar,
      partial_plan: draft.partialPlan,
      status: "in_review",
    })
    .select("*")
    .single();
  const project = toProject(unwrap(res));
  await sb().from("project_drafts").delete().eq("user_id", userId);
  return project;
}

export async function reportProject(projectId: string, reason: string, details: string) {
  const userId = await requireUserId();
  const { error } = await sb()
    .from("reports")
    .insert({ project_id: projectId, reporter_id: userId, reason, details });
  check(error);
}
