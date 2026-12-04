import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { EmptyState, ListSkeleton, StatCard } from "@/components/common/states";
import { useCurrentUser, useFees, useInvalidateAll } from "@/hooks/queries";
import {
  cancelAllPledges,
  getAnalytics,
  getComputePartners,
  getComputeRequests,
  getEndorsers,
  getMatchingPools,
  getReports,
  getReviewQueue,
  reviewProject,
  setComputePartnerActive,
  setEndorserVerified,
  setMatchingPoolActive,
  setProjectFrozen,
  setReportStatus,
  updateFees,
} from "@/services";
import { relativeTime, usd } from "@/lib/format";
import { t } from "@/lib/strings";
import type { FeeConfig, PaymentMethod } from "@/types";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin | AIS Flash Fund" },
      {
        name: "description",
        content:
          "Mock admin panel: review queue, reports, fees, endorsers, matching pools and analytics.",
      },
      { property: "og:title", content: "Admin | AIS Flash Fund" },
      { property: "og:description", content: "Mock admin panel for AIS Flash Fund." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const TABS = Object.entries(t.admin.tabs) as [keyof typeof t.admin.tabs, string][];

function AdminPage() {
  const { data: me, isPending } = useCurrentUser();
  if (isPending) return <ListSkeleton />;
  if (!me?.isAdmin)
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <EmptyState title={t.auth.adminOnly} body={t.auth.adminOnlyBody} />
      </div>
    );
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={t.admin.title} subtitle={t.admin.subtitle} />
      <div className="px-4 sm:px-6 lg:px-10">
        <Tabs defaultValue="review">
          <TabsList className="no-scrollbar h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl bg-surface p-1">
            {TABS.map(([v, l]) => (
              <TabsTrigger
                key={v}
                value={v}
                className="h-10 shrink-0 rounded-xl px-4 data-[state=active]:bg-card data-[state=active]:shadow-sm"
              >
                {l}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="review" className="mt-5">
            <ReviewQueue />
          </TabsContent>
          <TabsContent value="reports" className="mt-5">
            <Reports />
          </TabsContent>
          <TabsContent value="fees" className="mt-5">
            <FeeEditor />
          </TabsContent>
          <TabsContent value="endorsers" className="mt-5">
            <Endorsers />
          </TabsContent>
          <TabsContent value="pools" className="mt-5">
            <Pools />
          </TabsContent>
          <TabsContent value="compute" className="mt-5">
            <Compute />
          </TabsContent>
          <TabsContent value="analytics" className="mt-5">
            <Analytics />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function ReviewQueue() {
  const { data } = useQuery({ queryKey: ["admin", "queue"], queryFn: getReviewQueue });
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: ({ id, d }: { id: string; d: "approve" | "reject" }) => reviewProject(id, d),
    onSuccess: (_r, v) => {
      toast.success(v.d === "approve" ? t.admin.approved : t.admin.rejected);
      inv();
    },
  });
  if (!data) return <ListSkeleton />;
  if (!data.length) return <EmptyState title={t.admin.noQueue} />;
  return (
    <ul className="space-y-3">
      {data.map((p) => (
        <li
          key={p.id}
          className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center"
        >
          <img
            src={p.coverImage}
            alt=""
            loading="lazy"
            width={64}
            height={64}
            className="h-16 w-16 rounded-xl object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{p.title}</p>
            <p className="text-sm text-muted-foreground">
              {p.creator.name} · {t.causeAreas[p.causeArea]} · {usd(p.target)} ·{" "}
              {relativeTime(p.createdAt)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => m.mutate({ id: p.id, d: "reject" })}>
              {t.admin.reject}
            </Button>
            <Button variant="action" size="sm" onClick={() => m.mutate({ id: p.id, d: "approve" })}>
              {t.admin.approve}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Reports() {
  const { data } = useQuery({ queryKey: ["admin", "reports"], queryFn: getReports });
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: ({ id, s }: { id: string; s: "resolved" | "dismissed" }) => setReportStatus(id, s),
    onSuccess: inv,
  });
  const freeze = useMutation({
    mutationFn: ({ projectId, frozen }: { projectId: string; frozen: boolean }) =>
      setProjectFrozen(projectId, frozen),
    onSuccess: (_, v) => {
      toast(v.frozen ? t.admin.frozenToast : t.admin.unfrozenToast);
      inv();
    },
  });
  const cancelAll = useMutation({
    mutationFn: (projectId: string) => cancelAllPledges(projectId),
    onSuccess: (n) => {
      toast(t.admin.cancelledToast(n));
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  if (!data) return <ListSkeleton />;
  const open = data.filter((r) => r.status === "open");
  if (!open.length) return <EmptyState title={t.admin.noReports} />;
  return (
    <ul className="space-y-3">
      {open.map((r) => (
        <li key={r.id} className="rounded-2xl border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="warning">{r.reason}</Badge>
                {r.projectFrozen && <Badge variant="muted">{t.admin.frozenNow}</Badge>}
              </div>
              <Link
                to="/project/$id"
                params={{ id: r.projectId }}
                className="mt-2 block font-semibold hover:underline"
              >
                {r.projectTitle}
              </Link>
              <p className="text-sm text-muted-foreground">{r.details}</p>
              <p className="mt-1 text-xs text-muted-foreground">{relativeTime(r.createdAt)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={freeze.isPending}
                onClick={() => freeze.mutate({ projectId: r.projectId, frozen: !r.projectFrozen })}
              >
                {r.projectFrozen ? t.admin.unfreeze : t.admin.freeze}
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={cancelAll.isPending}>
                    {t.admin.cancelAll}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t.admin.cancelAllTitle}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {r.projectTitle}. {t.admin.cancelAllBody}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => cancelAll.mutate(r.projectId)}>
                      {t.admin.cancelAllConfirm}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => m.mutate({ id: r.id, s: "dismissed" })}
              >
                {t.admin.dismiss}
              </Button>
              <Button
                variant="navy"
                size="sm"
                onClick={() => m.mutate({ id: r.id, s: "resolved" })}
              >
                {t.admin.resolve}
              </Button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

const METHODS: PaymentMethod[] = ["card", "mpesa", "apple_pay", "google_pay"];

function FeeEditor() {
  const { data } = useFees();
  const [f, setF] = useState<FeeConfig | null>(null);
  const inv = useInvalidateAll();
  useEffect(() => {
    if (data && !f) setF(data);
  }, [data, f]);
  const m = useMutation({
    mutationFn: () => updateFees(f!),
    onSuccess: () => {
      toast.success(t.admin.feesSaved);
      inv();
    },
  });
  if (!f) return <ListSkeleton rows={4} />;
  const num = (v: string) => Number(v) || 0;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-surface text-left">
            <tr>
              <th className="p-3">{t.admin.feeMethod}</th>
              <th className="p-3">{t.admin.feePct}</th>
              <th className="p-3">{t.admin.feeFixed}</th>
            </tr>
          </thead>
          <tbody>
            {METHODS.map((k) => (
              <tr key={k} className="border-t">
                <td className="p-3 font-medium">{t.paymentMethods[k]}</td>
                <td className="p-3">
                  <Input
                    aria-label={`${t.paymentMethods[k]} ${t.admin.feePct}`}
                    type="number"
                    step="0.1"
                    value={+(f[k].pct * 100).toFixed(2)}
                    onChange={(e) =>
                      setF({ ...f, [k]: { ...f[k], pct: num(e.target.value) / 100 } })
                    }
                    className="h-10 w-24 rounded-lg"
                  />
                </td>
                <td className="p-3">
                  <Input
                    aria-label={`${t.paymentMethods[k]} ${t.admin.feeFixed}`}
                    type="number"
                    step="0.01"
                    value={f[k].fixed}
                    onChange={(e) => setF({ ...f, [k]: { ...f[k], fixed: num(e.target.value) } })}
                    className="h-10 w-24 rounded-lg"
                  />
                </td>
              </tr>
            ))}
            <tr className="border-t bg-surface">
              <td className="p-3 font-medium">{t.admin.platformFee}</td>
              <td className="p-3" colSpan={2}>
                <Input
                  aria-label={t.admin.platformFee}
                  type="number"
                  step="0.1"
                  value={+(f.platformPct * 100).toFixed(2)}
                  onChange={(e) => setF({ ...f, platformPct: num(e.target.value) / 100 })}
                  className="h-10 w-24 rounded-lg"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <Button variant="action" onClick={() => m.mutate()} disabled={m.isPending}>
        {t.admin.saveFees}
      </Button>
    </div>
  );
}

function Endorsers() {
  const { data } = useQuery({ queryKey: ["admin", "endorsers"], queryFn: getEndorsers });
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: ({ id, v }: { id: string; v: boolean }) => setEndorserVerified(id, v),
    onSuccess: inv,
  });
  if (!data) return <ListSkeleton />;
  return (
    <ul className="divide-y rounded-2xl border bg-card">
      {data.map((e) => (
        <li key={e.id} className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{e.name}</p>
            <p className="text-sm text-muted-foreground">
              {e.title} · {e.endorsementsGiven} endorsements
            </p>
          </div>
          <Badge variant={e.verified ? "info" : "muted"}>
            {e.verified ? t.admin.verified : t.admin.unverified}
          </Badge>
          <Switch
            aria-label={`${t.admin.verified}: ${e.name}`}
            checked={e.verified}
            onCheckedChange={(v) => m.mutate({ id: e.id, v })}
          />
        </li>
      ))}
    </ul>
  );
}

function Pools() {
  const { data } = useQuery({ queryKey: ["admin", "pools"], queryFn: getMatchingPools });
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: ({ id, v }: { id: string; v: boolean }) => setMatchingPoolActive(id, v),
    onSuccess: inv,
  });
  if (!data) return <ListSkeleton />;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {data.map((p) => (
        <div key={p.id} className="space-y-3 rounded-2xl border bg-card p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-muted-foreground">{p.sponsor}</p>
            </div>
            <Switch
              aria-label={`${t.admin.active}: ${p.name}`}
              checked={p.active}
              onCheckedChange={(v) => m.mutate({ id: p.id, v })}
            />
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(p.remaining / p.total) * 100}%` }}
            />
          </div>
          <p className="text-sm">{t.admin.poolRemaining(usd(p.remaining), usd(p.total))}</p>
          <p className="text-xs text-muted-foreground">
            {p.ratio}:1 match · up to {usd(p.capPerPledge)}/pledge ·{" "}
            {p.causeAreas.map((c) => t.causeAreas[c]).join(", ")}
          </p>
        </div>
      ))}
    </div>
  );
}

function Compute() {
  const { data: partners } = useQuery({
    queryKey: ["admin", "partners"],
    queryFn: getComputePartners,
  });
  const { data: requests } = useQuery({
    queryKey: ["admin", "computeReq"],
    queryFn: getComputeRequests,
  });
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: ({ id, v }: { id: string; v: boolean }) => setComputePartnerActive(id, v),
    onSuccess: inv,
  });
  if (!partners || !requests) return <ListSkeleton />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ul className="divide-y rounded-2xl border bg-card">
        {partners.map((c) => (
          <li key={c.id} className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{c.name}</p>
              <p className="text-sm text-muted-foreground">
                {c.gpuTypes.join(", ")} · {t.admin.hoursAvailable(c.hoursAvailable)}
              </p>
            </div>
            <Switch
              aria-label={`${t.admin.active}: ${c.name}`}
              checked={c.active}
              onCheckedChange={(v) => m.mutate({ id: c.id, v })}
            />
          </li>
        ))}
      </ul>
      <div>
        <h3 className="mb-2 text-sm font-semibold">{t.admin.computeRequests}</h3>
        <ul className="divide-y rounded-2xl border bg-card">
          {requests.map((r) => (
            <li key={r.id} className="p-4">
              <div className="flex justify-between gap-2">
                <p className="font-semibold">{r.title}</p>
                <Badge variant={r.status === "matched" ? "info" : "muted"}>{r.status}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {r.gpuType} · {r.gpuHours}h over {r.durationDays} days
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const PIE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function Analytics() {
  const { data } = useQuery({ queryKey: ["admin", "analytics"], queryFn: getAnalytics });
  if (!data) return <ListSkeleton />;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Pledged" value={usd(data.totals.raised)} />
        <StatCard label="Donors" value={data.totals.donors} />
        <StatCard label="Projects" value={data.totals.projects} />
        <StatCard label="Regions" value={data.totals.regions} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border bg-card p-4">
          <h3 className="mb-3 text-sm font-semibold">{t.admin.pledgesPerDay}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.pledgesPerDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  width={28}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Bar dataKey="pledges" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <h3 className="mb-3 text-sm font-semibold">{t.admin.outcomes}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.outcomes.map((o) => ({
                    ...o,
                    name: t.outcome[o.outcome as keyof typeof t.outcome],
                  }))}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={3}
                >
                  {data.outcomes.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4 lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold">{t.admin.byCause}</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.byCause.map((c) => ({ ...c, name: t.causeAreas[c.cause] }))}
                layout="vertical"
                margin={{ left: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                />
                <Tooltip
                  formatter={(v: number) => usd(v)}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Bar dataKey="raised" fill="var(--chart-2)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
