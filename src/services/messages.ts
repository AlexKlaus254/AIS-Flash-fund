/**
 * Private messages between a person and a project's creator (before or after pledging).
 * The database only lets the two participants read or write a conversation.
 */
import { resolveCover } from "./mappers";
import { check, requireUserId, sb, serviceError, unwrap } from "./db";
import type { CauseArea, ChatMessage, Conversation } from "@/types";

export const MAX_MESSAGE_LENGTH = 2000;

/** Opens (or reuses) the conversation with this project's creator. Returns its id. */
export async function startConversation(projectId: string): Promise<string> {
  await requireUserId();
  const { data, error } = await sb().rpc("start_conversation", { p_project_id: projectId });
  check(error);
  if (!data) throw serviceError("not_found");
  return data;
}

const CONVERSATION_SELECT =
  "*, project:projects!conversations_project_id_fkey(title, cover_image, cause_area), member:profiles!conversations_member_id_fkey(name), creator:profiles!conversations_creator_id_fkey(name), messages(body, sender_id, created_at)";

type ConversationRow = {
  id: string;
  project_id: string;
  member_id: string;
  creator_id: string;
  last_message_at: string;
  member_read_at: string;
  creator_read_at: string;
  project: { title: string; cover_image: string; cause_area: string } | null;
  member: { name: string } | null;
  creator: { name: string } | null;
  messages: { body: string; sender_id: string; created_at: string }[];
};

function toConversation(r: ConversationRow, me: string): Conversation {
  const iAmCreator = r.creator_id === me;
  const readAt = iAmCreator ? r.creator_read_at : r.member_read_at;
  const last = r.messages[0];
  return {
    id: r.id,
    projectId: r.project_id,
    projectTitle: r.project?.title ?? "",
    projectCover: resolveCover(
      r.project?.cover_image ?? "",
      (r.project?.cause_area ?? "technical-alignment") as CauseArea,
    ),
    otherName: (iAmCreator ? r.member?.name : r.creator?.name) || "Member",
    iAmCreator,
    lastMessageAt: r.last_message_at,
    lastMessage: last ? { body: last.body, mine: last.sender_id === me } : undefined,
    // Unread only if the latest message came from the other person after we last looked.
    unread: !!last && last.sender_id !== me && new Date(r.last_message_at) > new Date(readAt),
  };
}

/** All of my conversations (as a backer and as a creator), newest first. */
export async function getConversations(): Promise<Conversation[]> {
  const me = await requireUserId();
  const { data, error } = await sb()
    .from("conversations")
    .select(CONVERSATION_SELECT)
    .order("last_message_at", { ascending: false })
    .order("created_at", { referencedTable: "messages", ascending: false })
    .limit(1, { referencedTable: "messages" });
  check(error);
  return ((data ?? []) as unknown as ConversationRow[]).map((r) => toConversation(r, me));
}

export async function getConversation(id: string): Promise<Conversation> {
  const me = await requireUserId();
  const row = unwrap(
    await sb()
      .from("conversations")
      .select(CONVERSATION_SELECT)
      .eq("id", id)
      .order("created_at", { referencedTable: "messages", ascending: false })
      .limit(1, { referencedTable: "messages" })
      .maybeSingle(),
  );
  return toConversation(row as unknown as ConversationRow, me);
}

type MessageRow = {
  id: string;
  conversation_id: string;
  body: string;
  created_at: string;
  sender_id: string;
  sender: { name: string } | null;
};

const toMessage = (r: MessageRow, me: string): ChatMessage => ({
  id: r.id,
  conversationId: r.conversation_id,
  body: r.body,
  createdAt: r.created_at,
  mine: r.sender_id === me,
  senderName: r.sender?.name || "Member",
});

export async function getMessages(conversationId: string): Promise<ChatMessage[]> {
  const me = await requireUserId();
  const { data, error } = await sb()
    .from("messages")
    .select("*, sender:profiles!messages_sender_id_fkey(name)")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(500);
  check(error);
  return ((data ?? []) as unknown as MessageRow[]).map((r) => toMessage(r, me));
}

export async function sendMessage(conversationId: string, body: string): Promise<ChatMessage> {
  const me = await requireUserId();
  const text = body.trim();
  if (!text) throw serviceError("invalid");
  if (text.length > MAX_MESSAGE_LENGTH) throw serviceError("message_too_long");
  const row = unwrap(
    await sb()
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: me, body: text })
      .select("*, sender:profiles!messages_sender_id_fkey(name)")
      .single(),
  );
  return toMessage(row as unknown as MessageRow, me);
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await requireUserId();
  const { error } = await sb().rpc("mark_conversation_read", { p_conversation: conversationId });
  check(error);
}

export async function getUnreadConversationCount(): Promise<number> {
  try {
    return (await getConversations()).filter((c) => c.unread).length;
  } catch {
    return 0;
  }
}

/** Live updates for one conversation. Returns an unsubscribe function. */
export function subscribeToConversation(conversationId: string, onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const channel = sb()
    .channel(`messages:${conversationId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${conversationId}`,
      },
      () => onChange(),
    )
    .subscribe();
  return () => {
    void sb().removeChannel(channel);
  };
}
