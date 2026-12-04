import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { EmptyState, ListSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useConversations } from "@/hooks/queries";
import { relativeTime } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/messages/")({
  head: () => ({
    meta: [{ title: "Messages | AIS Flash Fund" }, { name: "robots", content: "noindex" }],
  }),
  component: MessagesPage,
});

function MessagesPage() {
  const { data, isLoading } = useConversations();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.messages.title} subtitle={t.messages.subtitle} />
      <div className="px-4 pb-10 sm:px-6 lg:px-10">
        {isLoading || !data ? (
          <ListSkeleton rows={3} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="h-6 w-6" />}
            title={t.messages.empty}
            body={t.messages.emptyBody}
            action={
              <Button asChild variant="outline">
                <Link to="/">{t.nav.discover}</Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {data.map((c) => (
              <li key={c.id}>
                <Link
                  to="/messages/$id"
                  params={{ id: c.id }}
                  className="flex items-center gap-3 p-4 hover:bg-accent"
                >
                  <img
                    src={c.projectCover}
                    alt=""
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={cn("truncate", c.unread ? "font-bold" : "font-semibold")}>
                        {c.otherName}
                        {!c.iAmCreator && (
                          <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                            · {t.messages.creatorTag}
                          </span>
                        )}
                      </p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {relativeTime(c.lastMessageAt)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{c.projectTitle}</p>
                    <p
                      className={cn(
                        "mt-0.5 truncate text-sm",
                        c.unread ? "font-semibold text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {c.lastMessage
                        ? `${c.lastMessage.mine ? `${t.messages.you}: ` : ""}${c.lastMessage.body}`
                        : t.messages.firstMessageHint}
                    </p>
                  </div>
                  {c.unread && (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary"
                      aria-label="Unread"
                    />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
