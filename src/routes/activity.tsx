import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Heart, Receipt, AlertTriangle } from "lucide-react";
import { PageHeader, NotificationBell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, ListSkeleton, StatCard } from "@/components/common/states";
import { ProjectTile } from "@/components/project/ProjectTile";
import {
  useBackedUpdates,
  useInvalidateAll,
  useMyPledges,
  useMyRegion,
  useSavedProjects,
} from "@/hooks/queries";
import { cancelPledge, reducePledge, type PledgeWithProject } from "@/services";
import { MIN_PLEDGE } from "@/lib/rules";
import { relativeTime, shortDate, usd, usdCents } from "@/lib/format";
import { t } from "@/lib/strings";
import type { PledgeStatus } from "@/types";

export const Route = createFileRoute("/activity")({
  head: () => ({
    meta: [
      { title: "Your activity | AIS Flash Fund" },
      { name: "description", content: "Your pledges, saved projects, updates and receipts." },
      { property: "og:title", content: "Your activity | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Your pledges, saved projects, updates and receipts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ActivityPage,
});

const STATUS_VARIANT: Record<PledgeStatus, "info" | "warning" | "success" | "muted"> = {
  pending: "info",
  needs_action: "warning",
  charged: "success",
  cancelled: "muted",
  refunded: "muted",
};

function ActivityPage() {
  const { data: pledges, isLoading } = useMyPledges();
  const { data: saved } = useSavedProjects();
  const { data: updates } = useBackedUpdates();
  const region = useMyRegion();
  const inv = useInvalidateAll();
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reduceP, setReduceP] = useState<PledgeWithProject | null>(null);
  const [reduceTo, setReduceTo] = useState(MIN_PLEDGE);

  const cancel = useMutation({
    mutationFn: (id: string) => cancelPledge(id),
    onSuccess: () => {
      toast.success(t.donor.cancelled);
      inv();
    },
  });
  const reduce = useMutation({
    mutationFn: () => reducePledge(reduceP!.id, reduceTo),
    onSuccess: () => {
      toast.success(t.donor.reduced);
      setReduceP(null);
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  const charged = pledges?.filter((p) => p.status === "charged") ?? [];
  const pending =
    pledges?.filter((p) => p.status === "pending" || p.status === "needs_action") ?? [];
  const totalGiven = charged.reduce((s, p) => s + p.amount, 0);
  const pendingTotal = pending.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t.donor.title} actions={<NotificationBell />} />
      <div className="space-y-6 px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard label={t.donor.totalGiven} value={usd(totalGiven)} tone="success" />
          <StatCard
            label={t.donor.pending}
            value={usd(pendingTotal)}
            hint={t.common.donors(pending.length).replace("donor", "pledge")}
          />
          <StatCard label={t.donor.saved} value={saved?.length ?? 0} />
        </div>

        <Tabs defaultValue="pledges">
          <TabsList className="no-scrollbar h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl bg-surface p-1">
            {(
              [
                ["pledges", t.donor.pledges],
                ["saved", t.donor.saved],
                ["updates", t.donor.updates],
                ["receipts", t.donor.receipts],
              ] as const
            ).map(([v, l]) => (
              <TabsTrigger
                key={v}
                value={v}
                className="h-10 shrink-0 rounded-xl px-4 data-[state=active]:bg-card data-[state=active]:shadow-sm"
              >
                {l}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="pledges" className="mt-5">
            {isLoading || !pledges ? (
              <ListSkeleton />
            ) : pledges.length === 0 ? (
              <EmptyState
                icon={<Heart className="h-6 w-6" />}
                title={t.donor.noPledges}
                action={
                  <Button asChild variant="action">
                    <Link to="/">{t.nav.discover}</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-3">
                {pledges.map((p) => (
                  <li key={p.id} className="rounded-2xl border bg-card p-4">
                    <div className="flex gap-3">
                      <img
                        src={p.project.coverImage}
                        alt=""
                        loading="lazy"
                        width={64}
                        height={64}
                        className="h-16 w-16 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <Link
                            to="/project/$id"
                            params={{ id: p.projectId }}
                            className="line-clamp-2 font-semibold hover:underline"
                          >
                            {p.project.title}
                          </Link>
                          <Badge variant={STATUS_VARIANT[p.status]}>
                            {t.pledgeStatus[p.status]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {usd(p.amount)} · {t.paymentMethods[p.method]} ·{" "}
                          {relativeTime(p.createdAt)}
                          {p.matchedAmount ? ` · +${usd(p.matchedAmount)} matched` : ""}
                        </p>
                        <p
                          className={
                            p.status === "needs_action"
                              ? "mt-1 flex items-center gap-1 text-xs font-medium text-warning"
                              : "mt-1 text-xs text-muted-foreground"
                          }
                        >
                          {p.status === "needs_action" && (
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                          )}
                          {t.pledgeStatusHelp[p.status]}
                        </p>
                      </div>
                    </div>
                    {(p.status === "pending" || p.status === "needs_action") && (
                      <div className="mt-3 flex flex-wrap justify-end gap-2 border-t pt-3">
                        {p.status === "needs_action" && (
                          <Button
                            size="sm"
                            variant="soft"
                            onClick={() => toast(t.pledge.paymentUiOnly)}
                          >
                            {t.donor.fixPayment}
                          </Button>
                        )}
                        {p.status === "pending" && p.amount > MIN_PLEDGE && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setReduceP(p);
                              setReduceTo(Math.max(MIN_PLEDGE, Math.floor(p.amount / 2)));
                            }}
                          >
                            {t.donor.reduce}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setCancelId(p.id)}>
                          {t.donor.cancel}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="saved" className="mt-5">
            {!saved?.length ? (
              <EmptyState title={t.common.empty} body={t.donor.noSaved} />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                {saved.map((p) => (
                  <ProjectTile key={p.id} project={p} myRegion={region} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="updates" className="mt-5">
            {!updates?.length ? (
              <EmptyState title={t.project.noUpdates} />
            ) : (
              <ul className="space-y-3">
                {updates.map((u) => (
                  <li key={u.id} className="rounded-2xl border bg-card p-4">
                    <Link
                      to="/project/$id"
                      params={{ id: u.projectId }}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      {u.projectTitle}
                    </Link>
                    <h3 className="mt-1 font-semibold">{u.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{u.body}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {relativeTime(u.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="receipts" className="mt-5">
            {charged.length === 0 ? (
              <EmptyState
                icon={<Receipt className="h-6 w-6" />}
                title={t.common.empty}
                body={t.donor.noReceipts}
              />
            ) : (
              <ul className="divide-y rounded-2xl border bg-card">
                {charged.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 p-4">
                    <Receipt className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {t.donor.receiptFor(p.id.toUpperCase())}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.project.title} · {shortDate(p.createdAt)}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="font-semibold tabular-nums">{usdCents(p.charge)}</p>
                      <p className="text-xs text-muted-foreground">
                        {usdCents(p.amount)} + {usdCents(p.fee)} fee
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <AlertDialog open={!!cancelId} onOpenChange={(o) => !o && setCancelId(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t.donor.cancelConfirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.donor.cancelConfirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.back}</AlertDialogCancel>
            <AlertDialogAction onClick={() => cancelId && cancel.mutate(cancelId)}>
              {t.donor.cancel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!reduceP} onOpenChange={(o) => !o && setReduceP(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle>{t.donor.reduceTitle}</DialogTitle>
          </DialogHeader>
          {reduceP && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{reduceP.project.title}</p>
              <p className="font-display text-4xl font-bold">{usd(reduceTo)}</p>
              <Slider
                min={MIN_PLEDGE}
                max={Math.max(MIN_PLEDGE, reduceP.amount - 1)}
                step={1}
                value={[reduceTo]}
                onValueChange={([v]) => setReduceTo(v ?? MIN_PLEDGE)}
                aria-label={t.pledge.amount}
              />
              <p className="text-xs text-muted-foreground">
                {usd(MIN_PLEDGE)} – {usd(reduceP.amount - 1)}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="action" onClick={() => reduce.mutate()} disabled={reduce.isPending}>
              {t.donor.reduceConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
