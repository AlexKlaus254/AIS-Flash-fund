import type { Tables } from "@/integrations/supabase/types";
import type { FeeConfig, PaymentMethod, Pledge, Project, ProjectFilters } from "@/types";
import { countingPledges, remainingDonorCap } from "@/lib/rules";
import { feeConfigFromRows, type FeeRow } from "@/lib/pledge-plan";
import { check, currentUserId, invokeFunction, sb } from "./db";
import { resolveCover, toPledge } from "./mappers";
import { getProjects } from "./projects";

export interface PledgeWithProject extends Pledge {
  project: Pick<Project, "id" | "title" | "coverImage" | "deadline" | "target">;
}

/** Fee table as the signed-in donor will be charged (country rows override global ones). */
export async function getFees(): Promise<FeeConfig> {
  const userId = await currentUserId();
  const [{ data, error }, profile] = await Promise.all([
    sb().from("fee_config").select("key, country, pct, fixed"),
    userId
      ? sb().from("profiles").select("country").eq("id", userId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  check(error);
  return feeConfigFromRows((data ?? []) as FeeRow[], profile.data?.country ?? null);
}

export async function getMyPledges(): Promise<PledgeWithProject[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const { data, error } = await sb()
    .from("pledges")
    .select(
      "*, donor:profiles!pledges_donor_id_fkey(name), project:projects!pledges_project_id_fkey(id, title, cover_image, cause_area, deadline, duration_days, target)",
    )
    .eq("donor_id", userId)
    .order("created_at", { ascending: false });
  check(error);
  type Row = Tables<"pledges"> & {
    donor: { name: string } | null;
    project: Pick<
      Tables<"projects">,
      "id" | "title" | "cover_image" | "cause_area" | "deadline" | "duration_days" | "target"
    > | null;
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    ...toPledge(r, r.donor?.name ?? ""),
    project: r.project
      ? {
          id: r.project.id,
          title: r.project.title,
          coverImage: resolveCover(r.project.cover_image, r.project.cause_area),
          deadline: r.project.deadline ?? r.created_at,
          target: Number(r.project.target),
        }
      : { id: r.project_id, title: "", coverImage: "", deadline: r.created_at, target: 0 },
  }));
}

/** Visible to the project's creator and admins (and the donor's own pledges). */
export async function getPledgesForProject(projectId: string): Promise<Pledge[]> {
  const { data, error } = await sb()
    .from("pledges")
    .select("*, donor:profiles!pledges_donor_id_fkey(name)")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  check(error);
  type Row = Tables<"pledges"> & { donor: { name: string } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => toPledge(r, r.donor?.name ?? ""));
}

/** How much the current user has already pledged (active pledges) to a project. */
export async function getMyPledgedTotal(projectId: string): Promise<number> {
  const userId = await currentUserId();
  if (!userId) return 0;
  const { data, error } = await sb()
    .from("pledges")
    .select("amount, status")
    .eq("project_id", projectId)
    .eq("donor_id", userId);
  check(error);
  return countingPledges((data ?? []).map((p) => ({ ...p, amount: Number(p.amount) }))).reduce(
    (s, p) => s + p.amount,
    0,
  );
}

export interface CreatePledgeInput {
  projectId: string;
  amount: number;
  method: PaymentMethod;
  /** Ignored by the server: region is derived from the donor's profile (phase 1). */
  region: string;
}

export async function createPledge(input: CreatePledgeInput): Promise<Pledge> {
  const { pledge } = await invokeFunction<{ pledge: Pledge }>("pledges", {
    action: "create",
    projectId: input.projectId,
    amount: input.amount,
    method: input.method,
  });
  return pledge;
}

export async function cancelPledge(pledgeId: string): Promise<void> {
  await invokeFunction("pledges", { action: "cancel", pledgeId });
}

export async function reducePledge(pledgeId: string, amount: number): Promise<Pledge> {
  const { pledge } = await invokeFunction<{ pledge: Pledge }>("pledges", {
    action: "reduce",
    pledgeId,
    amount,
  });
  return pledge;
}

/** Pledge `amount` to 5 random open projects matching filters (respecting caps). */
export async function fundRandomProjects(
  amount: number,
  method: PaymentMethod,
  region: string,
  filters: ProjectFilters = {},
): Promise<Pledge[]> {
  const candidates = (await getProjects(filters)).filter(
    (p) => !p.isDemo && remainingDonorCap(p.target, 0) >= amount,
  );
  const picks = [...candidates].sort(() => Math.random() - 0.5).slice(0, 5);
  const out: Pledge[] = [];
  for (const p of picks) {
    try {
      out.push(await createPledge({ projectId: p.id, amount, method, region }));
    } catch {
      /* skip projects where the user hit their cap */
    }
  }
  return out;
}
