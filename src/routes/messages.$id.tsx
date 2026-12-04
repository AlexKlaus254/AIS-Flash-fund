import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, SendHorizontal, ShieldAlert } from "lucide-react";
import { EmptyState, ListSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  getConversation,
  getMessages,
  markConversationRead,
  MAX_MESSAGE_LENGTH,
  sendMessage,
  subscribeToConversation,
} from "@/services";
import { relativeTime } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types";

export const Route = createFileRoute("/messages/$id")({
  head: () => ({
    meta: [{ title: "Messages | AIS Flash Fund" }, { name: "robots", content: "noindex" }],
  }),
  component: ThreadPage,
});

function ThreadPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const conv = useQuery({ queryKey: ["conversation", id], queryFn: () => getConversation(id) });
  const msgs = useQuery({
    queryKey: ["messages", id],
    queryFn: () => getMessages(id),
    // Realtime pushes new messages; polling is a fallback if the live connection drops.
    refetchInterval: 15_000,
  });
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  // Live updates + mark as read whenever new messages arrive.
  useEffect(
    () =>
      subscribeToConversation(id, () => {
        void qc.invalidateQueries({ queryKey: ["messages", id] });
        void qc.invalidateQueries({ queryKey: ["conversations"] });
      }),
    [id, qc],
  );
  const count = msgs.data?.length ?? 0;
  useEffect(() => {
    if (!conv.data) return;
    void markConversationRead(id)
      .then(() => qc.invalidateQueries({ queryKey: ["conversations"] }))
      .catch(() => {});
    endRef.current?.scrollIntoView({ block: "end" });
  }, [count, conv.data, id, qc]);

  const send = useMutation({
    mutationFn: () => sendMessage(id, text),
    onSuccess: (m) => {
      setText("");
      qc.setQueryData<ChatMessage[]>(["messages", id], (old) =>
        old?.some((x) => x.id === m.id) ? old : [...(old ?? []), m],
      );
      void qc.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  const submit = () => {
    if (text.trim() && !send.isPending) send.mutate();
  };

  if (conv.isError)
    return (
      <div className="p-6">
        <EmptyState
          title={t.messages.notFound}
          action={
            <Button asChild variant="outline">
              <Link to="/messages">{t.messages.back}</Link>
            </Button>
          }
        />
      </div>
    );

  const c = conv.data;
  return (
    <div className="mx-auto flex h-[calc(100dvh-7rem)] max-w-3xl flex-col lg:h-[calc(100dvh-2.5rem)]">
      <header className="flex items-center gap-3 border-b px-4 py-3 sm:px-6">
        <Link
          to="/messages"
          aria-label={t.messages.back}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl hover:bg-accent"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        {c ? (
          <>
            <img
              src={c.projectCover}
              alt=""
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold">
                {c.otherName}
                {!c.iAmCreator && (
                  <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                    · {t.messages.creatorTag}
                  </span>
                )}
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {t.messages.aboutProject(c.projectTitle)}
              </p>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link to="/project/$id" params={{ id: c.projectId }}>
                {t.messages.viewProject}
              </Link>
            </Button>
          </>
        ) : (
          <div className="h-11 flex-1" />
        )}
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6" aria-live="polite">
        <p className="flex gap-2 rounded-2xl bg-warning-soft p-3 text-xs text-warning">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
          {t.messages.safety}
        </p>
        {!msgs.data ? (
          <ListSkeleton rows={3} />
        ) : msgs.data.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t.messages.firstMessageHint}
          </p>
        ) : (
          <ol className="space-y-2">
            {msgs.data.map((m) => (
              <li key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm",
                    m.mine
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md bg-surface text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p
                    className={cn(
                      "mt-1 text-[11px]",
                      m.mine ? "text-primary-foreground/75" : "text-muted-foreground",
                    )}
                  >
                    {relativeTime(m.createdAt)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="border-t p-3 sm:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex items-end gap-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={t.messages.placeholder}
            aria-label={t.messages.placeholder}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl"
          />
          <Button
            type="submit"
            variant="action"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-full"
            disabled={!text.trim() || send.isPending}
            aria-label={send.isPending ? t.messages.sending : t.messages.send}
          >
            <SendHorizontal className="h-5 w-5" aria-hidden />
          </Button>
        </div>
        <p className="mt-1 hidden text-[11px] text-muted-foreground sm:block">
          {t.messages.enterHint}
        </p>
      </form>
    </div>
  );
}
