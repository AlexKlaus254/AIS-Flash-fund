/**
 * Combining projects. Someone who has pledged suggests merging 2-5 live projects; every
 * creator must accept; then the database creates one joint project and moves the pledges.
 * All rules are enforced in the database (see the combine_projects migration).
 */
import { check, requireUserId, sb, serviceError } from "./db";
import { resolveCover } from "./mappers";
import type { CauseArea, MergeResponse, MergeStatus, MergeSuggestion } from "@/types";

export const MERGE_MAX_PROJECTS = 5;
export const MERGE_BUDGET_LIMIT = 10_000;

export async function suggestMerge(
  projectIds: string[],
  title: string,
  reason: string,
): Promise<string> {
  await requireUserId();
  const { data, error } = await sb().rpc("suggest_merge", {
    p_project_ids: projectIds,
    p_title: title.trim(),
    p_reason: reason.trim(),
  });
  check(error);
  if (!data) throw serviceError("server_error");
  return data;
}

export async function respondToMerge(
  suggestionId: string,
  projectId: string,
  accept: boolean,
): Promise<"declined" | "waiting" | "merged"> {
  await requireUserId();
  const { data, error } = await sb().rpc("respond_to_merge", {
    p_suggestion: suggestionId,
    p_project_id: projectId,
    p_accept: accept,
  });
  check(error);
  return data as "declined" | "waiting" | "merged";
}

export async function withdrawMerge(suggestionId: string): Promise<void> {
  await requireUserId();
  const { error } = await sb().rpc("withdraw_merge", { p_suggestion: suggestionId });
  check(error);
}

type Row = {
  id: string;
  title: string;
  reason: string;
  status: MergeStatus;
  created_at: string;
  suggested_by: string;
  merged_project_id: string | null;
  suggester: { name: string } | null;
  items: {
    project_id: string;
    position: number;
    creator_id: string;
    response: MergeResponse;
    project: { title: string; target: number; cover_image: string; cause_area: CauseArea } | null;
    creator: { name: string } | null;
  }[];
};

/** Suggestions I made, or that involve one of my projects. Newest first. */
export async function getMergeSuggestions(): Promise<MergeSuggestion[]> {
  const me = await requireUserId();
  const { data, error } = await sb()
    .from("merge_suggestions")
    .select(
      "*, suggester:profiles!merge_suggestions_suggested_by_fkey(name), items:merge_suggestion_projects(project_id, position, creator_id, response, project:projects!merge_suggestion_projects_project_id_fkey(title, target, cover_image, cause_area), creator:profiles!merge_suggestion_projects_creator_id_fkey(name))",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  check(error);
  return ((data ?? []) as unknown as Row[]).map((r) => {
    const items = [...r.items].sort((a, b) => a.position - b.position);
    return {
      id: r.id,
      title: r.title,
      reason: r.reason,
      status: r.status,
      createdAt: r.created_at,
      suggestedByName: r.suggester?.name || "A backer",
      suggestedByMe: r.suggested_by === me,
      mergedProjectId: r.merged_project_id ?? undefined,
      combinedTarget: items.reduce((s, i) => s + Number(i.project?.target ?? 0), 0),
      projects: items.map((i) => ({
        projectId: i.project_id,
        title: i.project?.title ?? "",
        target: Number(i.project?.target ?? 0),
        coverImage: resolveCover(i.project?.cover_image ?? "", i.project?.cause_area ?? "travel"),
        creatorName: i.creator?.name || "Creator",
        response: i.response,
        mine: i.creator_id === me,
      })),
    };
  });
}

/** Number of suggestions waiting for my answer. */
export async function countMergeSuggestionsWaiting(): Promise<number> {
  try {
    return (await getMergeSuggestions()).filter(
      (s) => s.status === "open" && s.projects.some((p) => p.mine && p.response === "pending"),
    ).length;
  } catch {
    return 0;
  }
}
