import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Combine, Globe2, MessageSquare, Megaphone, Star, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ListSkeleton, Section, StatCard } from "@/components/common/states";
import { FundingBar, OutcomeBadge, RegionDots } from "@/components/project/bits";
import { WorldMap } from "@/components/project/WorldMap";
import {
  useCreatorInbox,
  useCreatorProjects,
  useCurrentUser,
  useFees,
  useInvalidateAll,
  usePledgesForProject,
} from "@/hooks/queries";
import { answerQuestion, countMergeSuggestionsWaiting, postUpdate } from "@/services";
import { creatorPayout, REQUIRED_REGIONS } from "@/lib/rules";
import { pct, relativeTime, shortDate, usd, usdCents } from "@/lib/format";
import { ALL_REGIONS, regionLabel } from "@/lib/regions";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/creator")({
  head: () => ({
    meta: [
      { title: "Creator dashboard | AIS Flash Fund" },
      {
        name: "description",
        content: "Track pledges, regions, Q&A, updates and payouts for your projects.",
      },
      { property: "og:title", content: "Creator dashboard | AIS Flash Fund" },
      { property: "og:description", content: "Track pledges, regions, Q&A, updates and payouts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreatorPage,
});

function CreatorPage() {
  const { data: mergeWaiting = 0 } = useQuery({
    queryKey: ["merge-waiting"],
    queryFn: countMergeSuggestionsWaiting,
  });
  const { data: projects, isLoading } = useCreatorProjects();
  const { data: me } = useCurrentUser();
  const { data: fees } = useFees();
  const [selected, setSelected] = useState<string>("");
  useEffect(() => {
    const first = projects?.[0];
    if (!selected && first) setSelected(first.id);
  }, [projects, selected]);
  const project = projects?.find((p) => p.id === selected);

  if (isLoading || !projects)
    return (
      <div className="p-6">
        <ListSkeleton />
      </div>
    );

  if (projects.length === 0)
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t.creatorDash.title} />
        <div className="px-4">
          <EmptyState
            title={t.creatorDash.noProjects}
            action={
              <Button asChild variant="action">
                <Link to="/create">{t.create.title}</Link>
              </Button>
            }
          />
        </div>
      </div>
    );

  const payout = project && fees ? creatorPayout(project.stats.raised, fees) : null;
  const missingRegions = project ? Math.max(0, REQUIRED_REGIONS - project.stats.regionCount) : 0;
  const suggestions = project
    ? ALL_REGIONS.filter((r) => !project.stats.regions.includes(r.code)).slice(0, 6)
    : [];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t.creatorDash.title}
        actions={
          <Button asChild variant="action" size="sm">
            <Link to="/create">
              <Plus /> {t.nav.create}
            </Link>
          </Button>
        }
      />
      <div className="space-y-8 px-4 sm:px-6 lg:px-10">
        {mergeWaiting > 0 && (
          <Link
            to="/combine"
            className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary-soft p-4 hover:opacity-90"
          >
            <Combine className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <span className="flex-1 text-sm font-semibold">
              {t.creatorDash.mergeWaiting(mergeWaiting)}
            </span>
            <span aria-hidden>→</span>
          </Link>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0 space-y-1.5">
            <Label>{t.creatorDash.yourProjects}</Label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="h-12 min-w-0 rounded-2xl [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3">
            <Star className="h-5 w-5 text-primary" aria-hidden />
            <div>
              <p className="text-xs text-muted-foreground">{t.creatorDash.reputation}</p>
              <p className="font-display text-xl font-bold">
                {me?.reputation ?? 0}
                <span className="text-sm text-muted-foreground">/100</span>
              </p>
            </div>
          </div>
        </div>

        {project && (
          <>
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-4 rounded-3xl border bg-card p-5 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    to="/project/$id"
                    params={{ id: project.id }}
                    className="font-display text-xl font-bold hover:underline"
                  >
                    {project.title}
                  </Link>
                  <OutcomeBadge outcome={project.stats.outcome} />
                </div>
                <FundingBar stats={project.stats} target={project.target} />
                <div className="grid grid-cols-3 gap-2">
                  <StatCard label={t.project.donors} value={project.stats.donorCount} />
                  <StatCard
                    label={t.project.regions}
                    value={
                      project.stats.regionCount >= REQUIRED_REGIONS
                        ? `${project.stats.regionCount} ✓`
                        : `${project.stats.regionCount}/${REQUIRED_REGIONS}`
                    }
                  />
                  <StatCard
                    label={t.project.timeLeft}
                    value={
                      project.stats.outcome === "active"
                        ? `${project.stats.daysLeft}d`
                        : t.common.ended
                    }
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {t.creatorDash.releaseStatus}:{" "}
                  </span>
                  {project.stats.outcome === "active"
                    ? t.project.statusActive(
                        Math.max(0, 5 - project.stats.donorCount),
                        missingRegions,
                      )
                    : t.outcomeHelp[project.stats.outcome]}
                </p>
              </div>
              <div className="space-y-3 rounded-3xl border bg-card p-5">
                <h2 className="flex items-center gap-2 font-semibold">
                  <Globe2 className="h-4 w-4" aria-hidden /> {t.creatorDash.regionsNeeded}
                </h2>
                <RegionDots count={project.stats.regionCount} />
                {missingRegions === 0 ? (
                  <p className="text-sm font-medium text-success">{t.creatorDash.regionsDone}</p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Need {missingRegions} more. Try sharing with:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((r) => (
                        <Badge key={r.code} variant="outline">
                          {r.flag} {regionLabel(r.code)}
                        </Badge>
                      ))}
                    </div>
                  </>
                )}
                <WorldMap regions={project.stats.regions} />
              </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-2">
              <PledgesList projectId={project.id} />
              <Section title={t.creatorDash.payouts}>
                {payout && fees && (
                  <dl className="space-y-2 rounded-2xl border bg-card p-4 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">{t.creatorDash.gross}</dt>
                      <dd className="tabular-nums">{usdCents(payout.gross)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">
                        {t.creatorDash.platformFee(pct(fees.platformPct))}
                      </dt>
                      <dd className="tabular-nums">−{usdCents(payout.platformFee)}</dd>
                    </div>
                    <div className="flex justify-between border-t pt-2 text-base font-bold">
                      <dt>{t.creatorDash.net}</dt>
                      <dd
                        className={cn(
                          "tabular-nums",
                          (project.stats.outcome === "released" ||
                            project.stats.outcome === "partial") &&
                            "text-success",
                        )}
                      >
                        {usdCents(payout.net)}
                      </dd>
                    </div>
                    <p className="pt-1 text-xs text-muted-foreground">
                      {t.create.feeNote(pct(fees.platformPct))}
                    </p>
                  </dl>
                )}
                <div className="rounded-2xl border bg-card p-4">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <CalendarClock className="h-4 w-4" aria-hidden />{" "}
                    {t.creatorDash.reportDeadlines}
                  </h3>
                  <ul className="space-y-1.5 text-sm">
                    {project.milestones.map((m) => (
                      <li key={m.id} className="flex justify-between gap-2">
                        <span className={cn(m.done && "text-muted-foreground line-through")}>
                          {m.title}
                        </span>
                        <span className="text-muted-foreground">{shortDate(m.dueDate)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-2 border-t pt-1.5 font-semibold">
                      <span>Final report</span>
                      <span>{shortDate(project.reportDeadline)}</span>
                    </li>
                  </ul>
                </div>
              </Section>
            </div>

            <div className="grid gap-8 lg:grid-cols-2">
              <Inbox />
              <PostUpdate projectId={project.id} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PledgesList({ projectId }: { projectId: string }) {
  const { data } = usePledgesForProject(projectId);
  return (
    <Section title={t.creatorDash.pledges}>
      {!data ? (
        <ListSkeleton rows={3} />
      ) : data.length === 0 ? (
        <EmptyState title={t.common.empty} />
      ) : (
        <ul className="max-h-96 divide-y overflow-y-auto rounded-2xl border bg-card">
          {data.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{p.donorName}</p>
                <p className="text-xs text-muted-foreground">
                  {regionLabel(p.region)} · {relativeTime(p.createdAt)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold tabular-nums">{usd(p.amount)}</p>
                <p className="text-xs text-muted-foreground">{t.pledgeStatus[p.status]}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Inbox() {
  const { data } = useCreatorInbox();
  const inv = useInvalidateAll();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: ({ id, a }: { id: string; a: string }) => answerQuestion(id, a),
    onSuccess: () => {
      inv();
      toast.success(t.creatorDash.postAnswer);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  return (
    <Section title={t.creatorDash.inbox}>
      {!data ? (
        <ListSkeleton rows={2} />
      ) : data.length === 0 ? (
        <EmptyState icon={<MessageSquare className="h-6 w-6" />} title={t.common.empty} />
      ) : (
        <ul className="space-y-3">
          {data.map((q) => (
            <li key={q.id} className="rounded-2xl border bg-card p-4">
              <p className="text-xs font-semibold text-primary">{q.projectTitle}</p>
              <p className="mt-1 font-medium">{q.text}</p>
              <p className="text-xs text-muted-foreground">
                {q.askerName} · {relativeTime(q.createdAt)}
              </p>
              {q.answer ? (
                <p className="mt-2 rounded-xl bg-surface p-3 text-sm">{q.answer}</p>
              ) : (
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const a = drafts[q.id]?.trim();
                    if (a) m.mutate({ id: q.id, a });
                  }}
                >
                  <Input
                    aria-label={t.creatorDash.answer}
                    placeholder={t.creatorDash.answerPlaceholder}
                    value={drafts[q.id] ?? ""}
                    onChange={(e) => setDrafts({ ...drafts, [q.id]: e.target.value })}
                    className="h-11 rounded-xl"
                  />
                  <Button type="submit" disabled={!drafts[q.id]?.trim() || m.isPending}>
                    {t.creatorDash.answer}
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function PostUpdate({ projectId }: { projectId: string }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: () => postUpdate(projectId, title.trim(), body.trim()),
    onSuccess: () => {
      toast.success(t.creatorDash.published);
      setTitle("");
      setBody("");
      inv();
    },
  });
  return (
    <Section title={t.creatorDash.postUpdate}>
      <form
        className="space-y-3 rounded-2xl border bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim() && body.trim()) m.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="up-title">{t.creatorDash.updateTitle}</Label>
          <Input
            id="up-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="up-body">{t.creatorDash.updateBody}</Label>
          <Textarea
            id="up-body"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="rounded-xl"
          />
        </div>
        <Button
          type="submit"
          variant="action"
          className="w-full"
          disabled={!title.trim() || !body.trim() || m.isPending}
        >
          <Megaphone /> {t.creatorDash.publish}
        </Button>
      </form>
    </Section>
  );
}
