import type { Tables } from "@/integrations/supabase/types";
import type {
  CauseArea,
  ComputePartner,
  ComputeRequest,
  Endorser,
  FeeConfig,
  MatchingPool,
  PaymentMethod,
  ProjectWithStats,
  Report,
} from "@/types";
import { check, requireUserId, sb, unwrap } from "./db";
import { toComputePartner, toComputeRequest, toPool, toReport } from "./mappers";
import { loadProjectsWithStats } from "./projects";

// Admin rights are enforced by RLS and the admin RPCs; these calls fail for non-admins.

export async function getReviewQueue(): Promise<ProjectWithStats[]> {
  return loadProjectsWithStats({ status: ["in_review"] });
}

export async function reviewProject(id: string, decision: "approve" | "reject") {
  const { error } = await sb().rpc("review_project", { p_project_id: id, p_decision: decision });
  check(error);
}

export interface ReportWithProject extends Report {
  projectTitle: string;
  projectFrozen: boolean;
}

export async function getReports(): Promise<ReportWithProject[]> {
  const { data, error } = await sb()
    .from("reports")
    .select("*, project:projects(title, status)")
    .order("created_at", { ascending: false });
  check(error);
  type Row = Tables<"reports"> & { project: { title: string; status: string } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    ...toReport(r),
    projectTitle: r.project?.title ?? r.project_id,
    projectFrozen: r.project?.status === "frozen",
  }));
}

export async function setReportStatus(id: string, status: Report["status"]) {
  const { error } = await sb().from("reports").update({ status }).eq("id", id);
  check(error);
}

/**
 * Freeze pauses a project: hidden from Discover, no new pledges, nobody charged.
 * Unfreezing after the deadline settles the project immediately.
 */
export async function setProjectFrozen(projectId: string, frozen: boolean) {
  const { error } = await sb().rpc("set_project_frozen", {
    p_project_id: projectId,
    p_frozen: frozen,
  });
  check(error);
}

/** Cancel every pending / needs-action pledge on a project (logged in the ledger). */
export async function cancelAllPledges(projectId: string, reason?: string): Promise<number> {
  const { data, error } = await sb().rpc("admin_cancel_all_pledges", {
    p_project_id: projectId,
    p_reason: reason,
  });
  check(error);
  return data ?? 0;
}

const FEE_KEYS: PaymentMethod[] = ["card", "apple_pay", "google_pay", "mpesa"];

/** Updates the global fee rows (per-country overrides are left as they are). */
export async function updateFees(fees: FeeConfig): Promise<FeeConfig> {
  const userId = await requireUserId();
  const rows = [
    ...FEE_KEYS.map((key) => ({ key, pct: fees[key].pct, fixed: fees[key].fixed })),
    { key: "platform" as const, pct: fees.platformPct, fixed: 0 },
  ];
  for (const r of rows) {
    const { error } = await sb()
      .from("fee_config")
      .update({ pct: r.pct, fixed: r.fixed, updated_by: userId })
      .eq("key", r.key)
      .is("country", null);
    check(error);
  }
  return fees;
}

export async function getEndorsers(): Promise<Endorser[]> {
  const { data, error } = await sb()
    .from("endorsers")
    .select("*, endorsements(count)")
    .order("name");
  check(error);
  type Row = Tables<"endorsers"> & { endorsements: { count: number }[] };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    title: r.title,
    verified: r.verified,
    endorsementsGiven: r.endorsements?.[0]?.count ?? 0,
  }));
}

export async function setEndorserVerified(id: string, verified: boolean) {
  const { error } = await sb().from("endorsers").update({ verified }).eq("id", id);
  check(error);
}

export async function getMatchingPools(): Promise<MatchingPool[]> {
  const { data, error } = await sb().from("matching_pools").select("*").order("created_at");
  check(error);
  return (data ?? []).map(toPool);
}

export async function setMatchingPoolActive(id: string, active: boolean) {
  const { error } = await sb().from("matching_pools").update({ active }).eq("id", id);
  check(error);
}

export async function getComputePartners(): Promise<ComputePartner[]> {
  const { data, error } = await sb().from("compute_partners").select("*").order("created_at");
  check(error);
  return (data ?? []).map(toComputePartner);
}

export async function setComputePartnerActive(id: string, active: boolean) {
  const { error } = await sb().from("compute_partners").update({ active }).eq("id", id);
  check(error);
}

export async function getComputeRequests(): Promise<ComputeRequest[]> {
  const { data, error } = await sb()
    .from("compute_requests")
    .select("*")
    .order("created_at", { ascending: false });
  check(error);
  return (data ?? []).map(toComputeRequest);
}

export async function createComputeRequest(
  input: Pick<ComputeRequest, "title" | "gpuType" | "gpuHours" | "durationDays" | "purpose">,
): Promise<ComputeRequest> {
  const userId = await requireUserId();
  const data = unwrap(
    await sb()
      .from("compute_requests")
      .insert({
        requester_id: userId,
        title: input.title,
        gpu_type: input.gpuType,
        gpu_hours: input.gpuHours,
        duration_days: input.durationDays,
        purpose: input.purpose,
      })
      .select("*")
      .single(),
  );
  return toComputeRequest(data);
}

export interface Analytics {
  pledgesPerDay: { day: string; pledges: number; amount: number }[];
  byCause: { cause: CauseArea; raised: number }[];
  outcomes: { outcome: string; count: number }[];
  totals: { raised: number; donors: number; projects: number; regions: number };
}

export async function getAnalytics(): Promise<Analytics> {
  const now = Date.now();
  const [{ data: pledges, error }, enriched] = await Promise.all([
    sb().from("pledges").select("amount, donor_id, region, status, created_at"),
    loadProjectsWithStats({ status: ["live"] }),
  ]);
  check(error);
  const all = (pledges ?? []).map((p) => ({ ...p, amount: Number(p.amount) }));

  const days = Array.from({ length: 14 }, (_, i) =>
    new Date(now - (13 - i) * 86_400_000).toISOString().slice(0, 10),
  );
  const pledgesPerDay = days.map((day) => {
    const list = all.filter((p) => p.created_at.slice(0, 10) === day);
    return {
      day: day.slice(5),
      pledges: list.length,
      amount: list.reduce((s, p) => s + p.amount, 0),
    };
  });
  const causeMap = new Map<CauseArea, number>();
  enriched.forEach((p) =>
    causeMap.set(p.causeArea, (causeMap.get(p.causeArea) ?? 0) + p.stats.raised),
  );
  const outcomeMap = new Map<string, number>();
  enriched.forEach((p) =>
    outcomeMap.set(p.stats.outcome, (outcomeMap.get(p.stats.outcome) ?? 0) + 1),
  );
  const active = all.filter((p) => p.status !== "cancelled" && p.status !== "refunded");
  return {
    pledgesPerDay,
    byCause: [...causeMap]
      .map(([cause, raised]) => ({ cause, raised }))
      .sort((a, b) => b.raised - a.raised),
    outcomes: [...outcomeMap].map(([outcome, count]) => ({ outcome, count })),
    totals: {
      raised: active.reduce((s, p) => s + p.amount, 0),
      donors: new Set(active.map((p) => p.donor_id)).size,
      projects: enriched.length,
      regions: new Set(active.map((p) => p.region)).size,
    },
  };
}
