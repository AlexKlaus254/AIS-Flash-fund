import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Combine } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { EmptyState, ListSkeleton, Section } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useInvalidateAll } from "@/hooks/queries";
import { getMergeSuggestions, respondToMerge, withdrawMerge } from "@/services";
import { relativeTime, usd } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { MergeSuggestion } from "@/types";

export const Route = createFileRoute("/combine")({
  head: () => ({
    meta: [
      { title: "Combine suggestions | AIS Flash Fund" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CombinePage,
});

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

function SuggestionCard({ s }: { s: MergeSuggestion }) {
  const inv = useInvalidateAll();
  const navigate = useNavigate();
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const respond = useMutation({
    mutationFn: ({ projectId, accept }: { projectId: string; accept: boolean }) =>
      respondToMerge(s.id, projectId, accept),
    onSuccess: (result) => {
      inv();
      if (result === "merged") {
        toast.success(t.combine.combined);
        void getMergeSuggestions().then((all) => {
          const merged = all.find((x) => x.id === s.id)?.mergedProjectId;
          if (merged) navigate({ to: "/project/$id", params: { id: merged } });
        });
      } else toast(result === "declined" ? t.combine.declined : t.combine.accepted);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  const withdraw = useMutation({
    mutationFn: () => withdrawMerge(s.id),
    onSuccess: () => {
      inv();
      toast(t.combine.withdrawn);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  const myPending =
    s.status === "open" ? s.projects.filter((p) => p.mine && p.response === "pending") : [];
  const confirming = s.projects.find((p) => p.projectId === confirmFor);

  return (
    <li className="space-y-4 rounded-3xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold leading-tight">{s.title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {s.suggestedByMe ? t.combine.suggestedByYou : t.combine.suggestedBy(s.suggestedByName)}{" "}
            · {relativeTime(s.createdAt)}
          </p>
        </div>
        <Badge variant={s.status === "merged" ? "success" : s.status === "open" ? "info" : "muted"}>
          {t.combine.statuses[s.status]}
        </Badge>
      </div>
      <p className="rounded-2xl bg-surface p-3 text-sm leading-relaxed">{s.reason}</p>

      <ul className="space-y-2">
        {s.projects.map((p, i) => (
          <li key={p.projectId} className="flex items-center gap-3">
            <img
              src={p.coverImage}
              alt=""
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0 flex-1">
              <Link
                to="/project/$id"
                params={{ id: p.projectId }}
                className="block truncate text-sm font-semibold hover:underline"
              >
                {p.title}
              </Link>
              <p className="truncate text-xs text-muted-foreground">
                {p.creatorName}
                {i === 0 && " · lead"} · {usd(p.target)} ({pct(p.target / s.combinedTarget)})
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 text-xs font-semibold",
                p.response === "accepted"
                  ? "text-success"
                  : p.response === "declined"
                    ? "text-warning"
                    : "text-muted-foreground",
              )}
            >
              {t.combine.responses[p.response]}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm">
        <span className="text-muted-foreground">{t.combine.combinedBudget}: </span>
        <span className="font-semibold">{usd(s.combinedTarget)}</span>
      </p>

      {myPending.map((p) => (
        <div
          key={p.projectId}
          className="space-y-2 rounded-2xl border border-primary/30 bg-primary-soft p-3"
        >
          <p className="text-sm font-semibold">
            {p.title} · {t.combine.yourShare(pct(p.target / s.combinedTarget))}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="action"
              size="sm"
              disabled={respond.isPending}
              onClick={() => setConfirmFor(p.projectId)}
            >
              {t.combine.accept}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={respond.isPending}
              onClick={() => respond.mutate({ projectId: p.projectId, accept: false })}
            >
              {t.combine.decline}
            </Button>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        {s.status === "merged" && s.mergedProjectId && (
          <Button asChild variant="navy" size="sm">
            <Link to="/project/$id" params={{ id: s.mergedProjectId }}>
              {t.combine.viewJoint}
            </Link>
          </Button>
        )}
        {s.suggestedByMe && s.status === "open" && (
          <Button
            variant="ghost"
            size="sm"
            disabled={withdraw.isPending}
            onClick={() => withdraw.mutate()}
          >
            {t.combine.withdraw}
          </Button>
        )}
      </div>

      <AlertDialog open={!!confirming} onOpenChange={(o) => !o && setConfirmFor(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t.combine.confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirming &&
                t.combine.confirmBody(s.title, pct(confirming.target / s.combinedTarget))}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirming) respond.mutate({ projectId: confirming.projectId, accept: true });
                setConfirmFor(null);
              }}
            >
              {t.combine.confirmCta}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function CombinePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["merge-suggestions"],
    queryFn: getMergeSuggestions,
  });
  const waiting = (data ?? []).filter(
    (s) => s.status === "open" && s.projects.some((p) => p.mine && p.response === "pending"),
  );
  const others = (data ?? []).filter((s) => !waiting.includes(s));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.combine.title} subtitle={t.combine.subtitle} />
      <div className="space-y-10 px-4 pb-10 sm:px-6 lg:px-10">
        {isLoading || !data ? (
          <ListSkeleton rows={2} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={<Combine className="h-6 w-6" />}
            title={t.combine.empty}
            body={t.combine.emptyBody}
          />
        ) : (
          <>
            {waiting.length > 0 && (
              <Section title={t.combine.waitingForYou}>
                <ul className="space-y-4">
                  {waiting.map((s) => (
                    <SuggestionCard key={s.id} s={s} />
                  ))}
                </ul>
              </Section>
            )}
            {others.length > 0 && (
              <Section title={t.combine.others}>
                <ul className="space-y-4">
                  {others.map((s) => (
                    <SuggestionCard key={s.id} s={s} />
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
