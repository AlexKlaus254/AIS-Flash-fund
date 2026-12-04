import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { NotificationPrefsList } from "@/components/settings/NotificationPrefsList";
import { EmptyState, ListSkeleton, Section } from "@/components/common/states";
import { useInvalidateAll, useNotifications } from "@/hooks/queries";
import { markAllNotificationsRead } from "@/services";
import { relativeTime } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications | AIS Flash Fund" },
      { name: "description", content: "Pledge updates, funded projects, questions and reminders." },
      { property: "og:title", content: "Notifications | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Pledge updates, funded projects, questions and reminders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { data, isLoading } = useNotifications();
  const inv = useInvalidateAll();
  const markAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: inv });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t.notifications.title}
        actions={
          <Button variant="ghost" size="sm" onClick={() => markAll.mutate()}>
            <CheckCheck /> {t.notifications.markAllRead}
          </Button>
        }
      />
      <div className="space-y-10 px-4 sm:px-6 lg:px-10">
        {isLoading || !data ? (
          <ListSkeleton />
        ) : data.length === 0 ? (
          <EmptyState icon={<Bell className="h-6 w-6" />} title={t.notifications.empty} />
        ) : (
          <ul className="space-y-2">
            {data.map((n) => {
              const inner = (
                <div
                  className={cn(
                    "flex gap-3 rounded-2xl border p-4 transition-colors hover:bg-accent",
                    !n.read && "border-primary/30 bg-primary-soft/50",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full",
                      n.read ? "bg-transparent" : "bg-primary",
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {relativeTime(n.createdAt)}
                    </p>
                  </div>
                </div>
              );
              return (
                <li key={n.id}>
                  {n.type === "new_message" ? (
                    <Link to="/messages" className="block">
                      {inner}
                    </Link>
                  ) : n.type === "merge_suggested" ||
                    (n.type === "merge_update" && !n.projectId) ? (
                    <Link to="/combine" className="block">
                      {inner}
                    </Link>
                  ) : n.projectId ? (
                    <Link to="/project/$id" params={{ id: n.projectId }} className="block">
                      {inner}
                    </Link>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Section title={t.notifications.settings}>
          <NotificationPrefsList />
        </Section>
      </div>
    </div>
  );
}
