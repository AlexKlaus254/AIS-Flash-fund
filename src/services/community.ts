import type { Tables } from "@/integrations/supabase/types";
import type { Question, Update } from "@/types";
import { check, currentUserId, requireUserId, sb, unwrap } from "./db";
import { toQuestion, toUpdate } from "./mappers";

const QUESTION_SELECT = "*, asker:profiles!questions_asker_id_fkey(name)";
type QuestionRow = Tables<"questions"> & { asker: { name: string } | null };
const mapQuestion = (r: QuestionRow) => toQuestion(r, r.asker?.name ?? "");

export async function askQuestion(projectId: string, text: string): Promise<Question> {
  const userId = await requireUserId();
  const { data, error } = await sb()
    .from("questions")
    .insert({ project_id: projectId, asker_id: userId, text })
    .select(QUESTION_SELECT)
    .single();
  check(error);
  return mapQuestion(data as unknown as QuestionRow);
}

export async function answerQuestion(questionId: string, answer: string): Promise<Question> {
  await requireUserId();
  const { data, error } = await sb()
    .from("questions")
    .update({ answer })
    .eq("id", questionId)
    .select(QUESTION_SELECT)
    .single();
  check(error);
  return mapQuestion(data as unknown as QuestionRow);
}

export interface InboxQuestion extends Question {
  projectTitle: string;
}

/** Questions on projects created by the current user, unanswered first. */
export async function getCreatorInbox(): Promise<InboxQuestion[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const { data, error } = await sb()
    .from("questions")
    .select(`${QUESTION_SELECT}, project:projects!inner(title, creator_id)`)
    .eq("project.creator_id", userId);
  check(error);
  type Row = QuestionRow & { project: { title: string } };
  return ((data ?? []) as unknown as Row[])
    .map((r) => ({ ...mapQuestion(r), projectTitle: r.project.title }))
    .sort(
      (a, b) =>
        Number(!!a.answer) - Number(!!b.answer) || +new Date(b.createdAt) - +new Date(a.createdAt),
    );
}

export async function postUpdate(projectId: string, title: string, body: string): Promise<Update> {
  const userId = await requireUserId();
  return toUpdate(
    unwrap(
      await sb()
        .from("updates")
        .insert({ project_id: projectId, author_id: userId, title, body })
        .select("*")
        .single(),
    ),
  );
}

export interface FeedUpdate extends Update {
  projectTitle: string;
}

/** Updates from projects the current user has pledged to. */
export async function getBackedUpdates(): Promise<FeedUpdate[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const { data: pledges, error } = await sb()
    .from("pledges")
    .select("project_id, status")
    .eq("donor_id", userId);
  check(error);
  const ids = [
    ...new Set((pledges ?? []).filter((p) => p.status !== "cancelled").map((p) => p.project_id)),
  ];
  if (!ids.length) return [];
  const { data, error: updatesError } = await sb()
    .from("updates")
    .select("*, project:projects(title)")
    .in("project_id", ids)
    .order("created_at", { ascending: false });
  check(updatesError);
  type Row = Tables<"updates"> & { project: { title: string } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    ...toUpdate(r),
    projectTitle: r.project?.title ?? "",
  }));
}
