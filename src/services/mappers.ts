/** Database rows → domain types (src/types.ts). Only src/services imports this. */
import type { Tables } from "@/integrations/supabase/types";
import { COVERS } from "@/lib/covers";
import type {
  AppNotification,
  BudgetItem,
  CauseArea,
  ComputePartner,
  ComputeRequest,
  Endorsement,
  LinkKind,
  MatchingPool,
  Milestone,
  Pledge,
  Project,
  Question,
  Report,
  Update,
  User,
} from "@/types";

const DAY_MS = 86_400_000;
const addDays = (iso: string | number, days: number) =>
  new Date(new Date(iso).getTime() + days * DAY_MS).toISOString();

// ---------- Covers ----------
// Preset covers are bundled assets whose URLs change per build, so the database stores
// "preset:<cause>" and we resolve it here. Uploaded covers are stored as full URLs.
const PRESET = "preset:";

const UPLOAD = "upload:";

/** Public URL prefix of the "covers" storage bucket, e.g. https://x.supabase.co/storage/v1/object/public/covers/ */
export function coversBucketUrl(base = import.meta.env.VITE_SUPABASE_URL ?? ""): string {
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/covers/`;
}

/**
 * Store a cover as either "preset:<cause>" (built-in image) or "upload:<user id>/<file>"
 * (an image uploaded to our own bucket). Anything else falls back to the cause's built-in image.
 */
export function encodeCover(
  coverImage: string,
  causeArea: CauseArea,
  bucketUrl = coversBucketUrl(),
): string {
  if (!coverImage) return `${PRESET}${causeArea}`;
  const preset = (Object.keys(COVERS) as CauseArea[]).find((c) => COVERS[c] === coverImage);
  if (preset) return `${PRESET}${preset}`;
  if (coverImage.startsWith(UPLOAD)) return coverImage;
  if (bucketUrl && coverImage.startsWith(bucketUrl))
    return `${UPLOAD}${coverImage.slice(bucketUrl.length)}`;
  return `${PRESET}${causeArea}`;
}

export function resolveCover(
  stored: string,
  causeArea: CauseArea,
  bucketUrl = coversBucketUrl(),
): string {
  if (stored.startsWith(PRESET))
    return COVERS[stored.slice(PRESET.length) as CauseArea] ?? COVERS[causeArea];
  if (stored.startsWith(UPLOAD)) return `${bucketUrl}${stored.slice(UPLOAD.length)}`;
  return COVERS[causeArea];
}

// ---------- Mappers ----------

/** Only plain https links are ever rendered (the database enforces this too). */
export function isSafeHttpsUrl(url: unknown): url is string {
  if (typeof url !== "string" || url.length > 300) return false;
  try {
    const u = new URL(url);
    // Must be https and point at a specific page (placeholder home-page links aren't shown).
    const specific = u.pathname.replace(/\/+$/, "") !== "" || u.search.length > 1;
    return u.protocol === "https:" && specific && !/[\s<>"'`]/.test(url);
  } catch {
    return false;
  }
}

function safeLinks(raw: unknown): Partial<Record<LinkKind, string>> {
  const out: Partial<Record<LinkKind, string>> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isSafeHttpsUrl(v)) out[k as LinkKind] = v;
  }
  return out;
}

function verifiedAccounts(raw: unknown): User["verifiedAccounts"] {
  const v = (raw ?? {}) as Record<string, unknown>;
  const out: NonNullable<User["verifiedAccounts"]> = {};
  if (typeof v["github"] === "string") out.github = v["github"];
  if ("google" in v) out.google = true;
  return out;
}

export function toUser(r: Tables<"profiles">): User {
  return {
    id: r.id,
    name: r.name,
    handle: r.handle,
    avatarUrl: r.avatar_url ?? undefined,
    bio: r.bio,
    country: r.country ?? "",
    state: r.state ?? undefined,
    links: safeLinks(r.links),
    verifiedAccounts: verifiedAccounts(r.verified_accounts),
    badges: r.badges,
    reputation: r.reputation,
    isAdmin: r.is_admin || undefined,
    joinedAt: r.joined_at,
  };
}

export function toProject(r: Tables<"projects">, now = Date.now()): Project {
  // Unapproved projects have no deadline yet: the window starts at approval.
  const deadline = r.deadline ?? addDays(now, r.duration_days);
  return {
    id: r.id,
    title: r.title,
    pitch: r.pitch,
    description: r.description,
    causeArea: r.cause_area,
    type: r.type,
    coverImage: resolveCover(r.cover_image, r.cause_area),
    creatorId: r.creator_id,
    isDemo: r.is_demo ?? false,
    mergedInto: r.merged_into ?? undefined,
    target: Number(r.target),
    createdAt: r.created_at,
    deadline,
    budgetItems: (r.budget_items ?? []) as unknown as BudgetItem[],
    milestones: (r.milestones ?? []) as unknown as Milestone[],
    goals: r.goals,
    progressSoFar: r.progress_so_far,
    partialPlan: r.partial_plan,
    status: r.status,
    reportDeadline: r.report_deadline ?? addDays(deadline, 60),
    matchingPoolId: r.matching_pool_id ?? undefined,
  };
}

export function toPledge(r: Tables<"pledges">, donorName = ""): Pledge {
  return {
    id: r.id,
    projectId: r.project_id,
    donorId: r.donor_id,
    donorName,
    amount: Number(r.amount),
    fee: Number(r.fee),
    charge: Number(r.charge),
    method: r.method,
    region: r.region,
    status: r.status,
    createdAt: r.created_at,
    matchedAmount: Number(r.matched_amount) || undefined,
  };
}

export function toQuestion(r: Tables<"questions">, askerName = ""): Question {
  return {
    id: r.id,
    projectId: r.project_id,
    askerName,
    text: r.text,
    answer: r.answer ?? undefined,
    createdAt: r.created_at,
    answeredAt: r.answered_at ?? undefined,
  };
}

export function toUpdate(r: Tables<"updates">): Update {
  return {
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    body: r.body,
    createdAt: r.created_at,
  };
}

export function toEndorsement(
  r: Tables<"endorsements">,
  endorser: Pick<Tables<"endorsers">, "name" | "title"> | null,
): Endorsement {
  return {
    id: r.id,
    projectId: r.project_id,
    endorserName: endorser?.name ?? "",
    endorserTitle: endorser?.title ?? "",
    quote: r.quote,
    createdAt: r.created_at,
  };
}

export function toPool(r: Tables<"matching_pools">): MatchingPool {
  return {
    id: r.id,
    name: r.name,
    sponsor: r.sponsor,
    causeAreas: r.cause_areas,
    ratio: Number(r.ratio),
    capPerPledge: Number(r.cap_per_pledge),
    total: Number(r.total),
    remaining: Number(r.remaining),
    active: r.active,
  };
}

export function toComputeRequest(r: Tables<"compute_requests">): ComputeRequest {
  return {
    id: r.id,
    requesterId: r.requester_id,
    title: r.title,
    gpuType: r.gpu_type,
    gpuHours: r.gpu_hours,
    durationDays: r.duration_days,
    purpose: r.purpose,
    status: r.status,
    partnerId: r.partner_id ?? undefined,
    createdAt: r.created_at,
  };
}

export function toComputePartner(r: Tables<"compute_partners">): ComputePartner {
  return {
    id: r.id,
    name: r.name,
    gpuTypes: r.gpu_types,
    hoursAvailable: r.hours_available,
    active: r.active,
  };
}

export function toReport(r: Tables<"reports">): Report {
  return {
    id: r.id,
    projectId: r.project_id,
    reason: r.reason,
    details: r.details,
    createdAt: r.created_at,
    status: r.status,
  };
}

export function toNotification(r: Tables<"notifications">): AppNotification {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    body: r.body,
    projectId: r.project_id ?? undefined,
    createdAt: r.created_at,
    read: r.read,
  };
}
