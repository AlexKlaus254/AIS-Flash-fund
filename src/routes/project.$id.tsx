import { useEffect, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Share2,
  Flag,
  Bookmark,
  BookmarkCheck,
  Heart,
  CheckCircle2,
  Circle,
  Github,
  BadgeCheck,
  Combine,
  Linkedin,
  BookOpen,
  GraduationCap,
  MessageSquare,
  Users,
  Globe2,
  Timer,
  ShieldCheck,
  Quote,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { EmptyState, Section } from "@/components/common/states";
import {
  CauseTag,
  CreatorBadges,
  CreatorChip,
  FundingBar,
  OutcomeBadge,
  RegionDots,
  outcomeTone,
} from "@/components/project/bits";
import { WorldMap } from "@/components/project/WorldMap";
import { PledgeSheet } from "@/components/project/PledgeSheet";
import { AskSheet } from "@/components/project/AskSheet";
import { MessageCreatorButton } from "@/components/project/MessageCreatorButton";
import {
  useInvalidateAll,
  useMyPledgedTotal,
  useProject,
  useSavedIds,
  useToggleSave,
} from "@/hooks/queries";
import { SuggestMergeSheet } from "@/components/project/SuggestMergeSheet";
import { useAuth } from "@/hooks/auth";
import { answerQuestion, reportProject } from "@/services";
import { maxPledgeForBudget, REQUIRED_DONORS, REQUIRED_REGIONS } from "@/lib/rules";
import { relativeTime, shortDate, usd } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { LinkKind, ProjectDetail } from "@/types";

export const Route = createFileRoute("/project/$id")({
  head: () => ({
    meta: [
      { title: "Project | AIS Flash Fund" },
      {
        name: "description",
        content: "Progress, budget, creator and Q&A for an AI safety micro-project.",
      },
      { property: "og:title", content: "Project | AIS Flash Fund" },
      { property: "og:description", content: "Back a small AI safety project from $10." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProjectPage,
});

const LINK_ICON: Record<LinkKind, typeof Github> = {
  github: Github,
  linkedin: Linkedin,
  lesswrong: BookOpen,
  alignmentForum: MessageSquare,
  scholar: GraduationCap,
};

function useCountdown(deadline?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  if (!deadline) return { d: 0, h: 0 };
  const ms = Math.max(0, new Date(deadline).getTime() - now);
  return { d: Math.floor(ms / 86_400_000), h: Math.floor((ms % 86_400_000) / 3_600_000) };
}

function ProjectPage() {
  const { id } = Route.useParams();
  const { data: p, isLoading } = useProject(id);
  const router = useRouter();
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const { data: savedIds } = useSavedIds();
  const auth = useAuth();
  const { data: myPledged } = useMyPledgedTotal(auth.signedIn ? id : undefined);
  const toggleSave = useToggleSave();
  const saved = savedIds?.includes(id);

  if (isLoading) return <ProjectSkeleton />;
  if (!p)
    return (
      <div className="p-6">
        <EmptyState
          title={t.project.notFound}
          body={t.project.notFoundBody}
          action={
            <Button asChild>
              <Link to="/">{t.nav.discover}</Link>
            </Button>
          }
        />
      </div>
    );

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: p.title, url });
      } catch {
        /* cancelled */
      }
    } else {
      await navigator.clipboard?.writeText(url);
      toast.success(t.project.shareCopied);
    }
  };

  const active = p.stats.outcome === "active" && !p.isDemo;
  const isCreator = !!auth.data?.userId && auth.data.userId === p.creatorId;

  return (
    <div className="mx-auto max-w-6xl pb-24 lg:pb-0">
      {/* Cover */}
      <div className="relative h-72 overflow-hidden sm:h-96 lg:mx-10 lg:mt-8 lg:rounded-[2rem]">
        <img
          src={p.coverImage}
          alt=""
          width={800}
          height={1008}
          className="h-full w-full object-cover"
        />
        <div className="bg-cover-fade absolute inset-0" />
        <div className="absolute inset-x-4 top-4 flex justify-between">
          <Button
            variant="surface"
            size="icon"
            className="rounded-full bg-overlay text-on-image backdrop-blur-md border-transparent"
            onClick={() => router.history.back()}
            aria-label={t.common.back}
          >
            <ArrowLeft />
          </Button>
          <div className="flex gap-2">
            <Button
              variant="surface"
              size="icon"
              className="rounded-full bg-overlay text-on-image backdrop-blur-md border-transparent"
              onClick={share}
              aria-label={t.project.share}
            >
              <Share2 />
            </Button>
            <Button
              variant="surface"
              size="icon"
              className="rounded-full bg-overlay text-on-image backdrop-blur-md border-transparent"
              onClick={() => setReportOpen(true)}
              aria-label={t.project.report}
            >
              <Flag />
            </Button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 space-y-3 p-5 sm:p-8">
          <div className="flex flex-wrap gap-2">
            {p.isDemo && <Badge variant="warning">{t.discover.demoBadge}</Badge>}
            <CauseTag cause={p.causeArea} onImage />
            <Badge variant="glass">{t.projectTypes[p.type]}</Badge>
            {p.matchingPool?.active && (
              <Badge variant="soft">
                {t.discover.matched}: {p.matchingPool.name}
              </Badge>
            )}
          </div>
          <h1 className="max-w-3xl font-display text-3xl font-bold leading-tight text-on-image sm:text-4xl">
            {p.title}
          </h1>
          <p className="max-w-2xl text-on-image/85">{p.pitch}</p>
        </div>
      </div>

      {p.mergedIntoProject && (
        <div className="mx-4 mt-6 flex flex-col gap-3 rounded-2xl border border-info/30 bg-info-soft p-4 sm:mx-6 sm:flex-row sm:items-center lg:mx-10">
          <Combine className="h-6 w-6 shrink-0 text-info" aria-hidden />
          <div className="flex-1">
            <p className="font-semibold">{t.combine.mergedBanner}</p>
            <p className="text-sm text-muted-foreground">{t.combine.mergedBannerBody}</p>
          </div>
          <Button asChild variant="navy">
            <Link to="/project/$id" params={{ id: p.mergedIntoProject.id }}>
              {t.combine.goToJoint}
            </Link>
          </Button>
        </div>
      )}

      <div className="grid gap-8 px-4 pt-6 sm:px-6 lg:grid-cols-[1fr_380px] lg:px-10">
        <div className="min-w-0 space-y-10">
          <FundingPanel
            p={p}
            className="lg:hidden"
            onPledge={() => setPledgeOpen(true)}
            saved={!!saved}
            onSave={() => toggleSave.mutate({ id })}
          />

          <Section title={t.project.about}>
            <p className="leading-relaxed text-muted-foreground">{p.description}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-surface p-4">
                <h3 className="mb-1 text-sm font-semibold">{t.project.goals}</h3>
                <p className="text-sm text-muted-foreground">{p.goals}</p>
              </div>
              <div className="rounded-2xl bg-surface p-4">
                <h3 className="mb-1 text-sm font-semibold">{t.project.progressSoFar}</h3>
                <p className="text-sm text-muted-foreground">{p.progressSoFar}</p>
              </div>
            </div>
          </Section>

          <Section title={t.project.budget}>
            <div className="rounded-2xl border">
              {p.budgetItems.map((b) => (
                <div key={b.id} className="flex items-center gap-3 border-b p-4 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{b.label}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-foreground/70"
                        style={{ width: `${(b.amount / p.target) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">{usd(b.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between bg-surface p-4 text-sm font-bold">
                <span>Total</span>
                <span>{usd(p.target)}</span>
              </div>
            </div>
          </Section>

          <Section title={t.project.milestones}>
            <ol className="space-y-3">
              {p.milestones.map((m) => (
                <li key={m.id} className="flex items-start gap-3">
                  {m.done ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-success" aria-label="Done" />
                  ) : (
                    <Circle
                      className="mt-0.5 h-5 w-5 text-muted-foreground"
                      aria-label="Upcoming"
                    />
                  )}
                  <div>
                    <p className="font-medium">{m.title}</p>
                    <p className="text-xs text-muted-foreground">{shortDate(m.dueDate)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          <Section title={t.project.partialPlan}>
            <p className="rounded-2xl border-l-4 border-primary bg-surface p-4 text-sm leading-relaxed">
              {p.partialPlan}
            </p>
          </Section>

          {p.members.length > 1 && (
            <Section title={t.combine.jointTitle}>
              <div className="space-y-3 rounded-2xl border p-5">
                <p className="text-sm text-muted-foreground">{t.combine.jointBody}</p>
                <ul className="space-y-2">
                  {p.members.map((m) => (
                    <li key={m.userId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold">{m.name}</span>
                      <span className="text-muted-foreground">
                        {t.combine.share(`${Math.round(m.share * 1000) / 10}%`)}
                      </span>
                    </li>
                  ))}
                </ul>
                {p.combinedFrom.length > 0 && (
                  <div className="border-t pt-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t.combine.combinedFrom}
                    </p>
                    <ul className="flex flex-wrap gap-2">
                      {p.combinedFrom.map((c) => (
                        <li key={c.id}>
                          <Link
                            to="/project/$id"
                            params={{ id: c.id }}
                            className="inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium hover:bg-accent"
                          >
                            {c.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Section>
          )}

          <Section title={t.project.creator}>
            <div className="rounded-2xl border p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CreatorChip user={p.creator} />
                <span className="text-sm text-muted-foreground">
                  {t.project.reputation}:{" "}
                  <strong className="text-foreground">{p.creator.reputation}</strong>/100
                </span>
              </div>
              {p.creator.bio && (
                <p className="mt-3 text-sm text-muted-foreground">{p.creator.bio}</p>
              )}
              {p.creator.badges.length > 0 && (
                <div className="mt-3">
                  <CreatorBadges badges={p.creator.badges} max={6} />
                </div>
              )}
              {(p.creator.verifiedAccounts?.github || Object.keys(p.creator.links).length > 0) && (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {p.creator.verifiedAccounts?.github && (
                    <li>
                      <a
                        href={`https://github.com/${encodeURIComponent(p.creator.verifiedAccounts.github)}`}
                        target="_blank"
                        rel="noreferrer noopener"
                        title={t.profile.verifiedOn("GitHub")}
                        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-success/40 bg-success-soft px-3.5 text-sm font-medium hover:bg-accent"
                      >
                        <Github className="h-4 w-4" aria-hidden /> @
                        {p.creator.verifiedAccounts.github}
                        <BadgeCheck
                          className="h-4 w-4 text-success"
                          aria-label={t.profile.verified}
                        />
                      </a>
                    </li>
                  )}
                  {(Object.entries(p.creator.links) as [LinkKind, string][])
                    .filter(([k]) => !(k === "github" && p.creator.verifiedAccounts?.github))
                    .map(([k, url]) => {
                      const Icon = LINK_ICON[k];
                      return (
                        <li key={k}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer noopener nofollow ugc"
                            title={t.profile.notVerified}
                            className="inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium hover:bg-accent"
                          >
                            <Icon className="h-4 w-4" aria-hidden /> {t.links[k]}
                          </a>
                        </li>
                      );
                    })}
                </ul>
              )}
              {Object.keys(p.creator.links).length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">{t.profile.notVerified}</p>
              )}
              {!p.isDemo && (
                <div className="mt-4 space-y-1.5">
                  <MessageCreatorButton
                    projectId={p.id}
                    creatorId={p.creatorId}
                    isDemo={p.isDemo}
                    size="sm"
                    className="sm:w-auto"
                  />
                  {!isCreator && (
                    <p className="text-xs text-muted-foreground">{t.messages.messageCreatorHint}</p>
                  )}
                </div>
              )}
            </div>
          </Section>

          {p.endorsements.length > 0 && (
            <Section title={`${t.project.endorsements} (${p.endorsements.length})`}>
              <div className="grid gap-3 sm:grid-cols-2">
                {p.endorsements.map((e) => (
                  <figure key={e.id} className="rounded-2xl bg-surface p-4">
                    <Quote className="h-5 w-5 text-primary" aria-hidden />
                    <blockquote className="mt-2 text-sm leading-relaxed">{e.quote}</blockquote>
                    <figcaption className="mt-3 text-xs">
                      <span className="font-semibold">{e.endorserName}</span>
                      <span className="text-muted-foreground"> · {e.endorserTitle}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </Section>
          )}

          {active && !isCreator && (myPledged ?? 0) > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4 sm:flex-row sm:items-center">
              <Combine className="h-5 w-5 shrink-0 text-primary" aria-hidden />
              <p className="flex-1 text-sm">{t.combine.suggestHint}</p>
              <Button variant="outline" size="sm" onClick={() => setMergeOpen(true)}>
                {t.combine.suggestCta}
              </Button>
            </div>
          )}

          <Section
            title={t.project.qa}
            action={
              p.isDemo ? undefined : (
                <Button variant="outline" size="sm" onClick={() => setAskOpen(true)}>
                  <HelpCircle /> {t.discover.ask}
                </Button>
              )
            }
          >
            {p.questions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.project.noQuestions}</p>
            ) : (
              <ul className="space-y-3">
                {p.questions.map((q) => (
                  <li key={q.id} className="rounded-2xl border p-4">
                    <p className="text-sm font-semibold">{q.text}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {q.askerName} · {relativeTime(q.createdAt)}
                    </p>
                    {q.answer ? (
                      <p className="mt-3 rounded-xl bg-surface p-3 text-sm">
                        <span className="font-semibold">{p.creator.name}: </span>
                        {q.answer}
                      </p>
                    ) : isCreator ? (
                      <AnswerForm questionId={q.id} />
                    ) : (
                      <Badge variant="muted" className="mt-3">
                        {t.project.awaitingAnswer}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={t.project.updates}>
            {p.updates.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.project.noUpdates}</p>
            ) : (
              <ol className="relative space-y-6 border-l pl-6">
                {p.updates.map((u) => (
                  <li key={u.id} className="relative">
                    <span
                      className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-background bg-primary"
                      aria-hidden
                    />
                    <p className="text-xs text-muted-foreground">{shortDate(u.createdAt)}</p>
                    <h3 className="font-semibold">{u.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{u.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-8">
            <FundingPanel
              p={p}
              onPledge={() => setPledgeOpen(true)}
              saved={!!saved}
              onSave={() => toggleSave.mutate({ id })}
            />
          </div>
        </aside>
      </div>

      {/* Mobile sticky CTA */}
      {active && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t bg-background/95 p-3 backdrop-blur-lg lg:hidden">
          <div className="mx-auto flex max-w-lg gap-2">
            <Button
              variant="surface"
              size="icon"
              className="h-12 w-12 shrink-0"
              onClick={() => toggleSave.mutate({ id })}
              aria-label={saved ? t.project.savedCta : t.project.saveCta}
              aria-pressed={!!saved}
            >
              {saved ? <BookmarkCheck className="text-info" /> : <Bookmark />}
            </Button>
            <Button
              variant="action"
              size="lg"
              className="h-12 flex-1"
              onClick={() => setPledgeOpen(true)}
            >
              <Heart className="fill-current" /> {t.project.pledgeCta}
            </Button>
          </div>
        </div>
      )}

      <PledgeSheet project={p} open={pledgeOpen} onOpenChange={setPledgeOpen} />
      <AskSheet project={p} open={askOpen} onOpenChange={setAskOpen} />
      {active && <SuggestMergeSheet project={p} open={mergeOpen} onOpenChange={setMergeOpen} />}
      <ReportDialog projectId={p.id} open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  );
}

function AnswerForm({ questionId }: { questionId: string }) {
  const [text, setText] = useState("");
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: () => answerQuestion(questionId, text.trim()),
    onSuccess: () => {
      toast.success(t.project.answered);
      setText("");
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) m.mutate();
      }}
    >
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t.project.answerPlaceholder}
        aria-label={t.project.answerHere}
        rows={3}
        maxLength={2000}
        className="rounded-xl"
      />
      <Button type="submit" size="sm" variant="navy" disabled={!text.trim() || m.isPending}>
        {t.project.answerCta}
      </Button>
    </form>
  );
}

function FundingPanel({
  p,
  onPledge,
  saved,
  onSave,
  className,
}: {
  p: ProjectDetail;
  onPledge: () => void;
  saved: boolean;
  onSave: () => void;
  className?: string;
}) {
  const { d, h } = useCountdown(p.deadline);
  const donorsNeeded = Math.max(0, REQUIRED_DONORS - p.stats.donorCount);
  const regionsNeeded = Math.max(0, REQUIRED_REGIONS - p.stats.regionCount);
  const active = p.stats.outcome === "active" && !p.isDemo;
  return (
    <div className={cn("space-y-5 rounded-3xl border bg-card p-5 shadow-card", className)}>
      {p.isDemo && (
        <div className="rounded-2xl border border-warning/30 bg-warning-soft p-4 text-sm">
          <p className="font-semibold text-warning">{t.pledge.demoTitle}</p>
          <p className="mt-0.5 text-muted-foreground">{t.pledge.demoBody}</p>
        </div>
      )}
      <div className="flex items-center justify-between">
        <OutcomeBadge outcome={p.stats.outcome} />
        <span className="text-xs text-muted-foreground">
          Cap {usd(maxPledgeForBudget(p.target))}/donor
        </span>
      </div>
      <div>
        <p className="font-display text-4xl font-bold">{usd(p.stats.raised)}</p>
        <p className="text-sm text-muted-foreground">
          {t.project.raised} of {usd(p.target)} {t.project.target}
          {p.stats.matchedTotal > 0 && ` · incl. ${usd(p.stats.matchedTotal)} matched`}
        </p>
      </div>
      <FundingBar stats={p.stats} target={p.target} />
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-surface p-3">
          <Users className="mx-auto h-4 w-4 text-muted-foreground" aria-hidden />
          <dd className="mt-1 font-display text-xl font-bold">{p.stats.donorCount}</dd>
          <dt className="text-[11px] text-muted-foreground">{t.project.donors}</dt>
        </div>
        <div className="rounded-2xl bg-surface p-3">
          <Globe2 className="mx-auto h-4 w-4 text-muted-foreground" aria-hidden />
          <dd className="mt-1 font-display text-xl font-bold">{p.stats.regionCount}</dd>
          <dt className="text-[11px] text-muted-foreground">{t.project.regions}</dt>
        </div>
        <div className="rounded-2xl bg-surface p-3">
          <Timer className="mx-auto h-4 w-4 text-muted-foreground" aria-hidden />
          <dd className="mt-1 font-display text-xl font-bold">
            {active ? t.project.countdown(d, h) : t.common.ended}
          </dd>
          <dt className="text-[11px] text-muted-foreground">{t.project.timeLeft}</dt>
        </div>
      </dl>
      <RegionDots count={p.stats.regionCount} />
      <WorldMap regions={p.stats.regions} />
      <div
        className={cn(
          "flex gap-3 rounded-2xl p-4 text-sm",
          { info: "bg-info-soft", warning: "bg-warning-soft", success: "bg-success-soft" }[
            outcomeTone(p.stats.outcome)
          ],
        )}
      >
        <ShieldCheck
          className={cn(
            "h-5 w-5 shrink-0",
            { info: "text-info", warning: "text-warning", success: "text-success" }[
              outcomeTone(p.stats.outcome)
            ],
          )}
          aria-hidden
        />
        <div>
          <p className="font-semibold">{t.project.status}</p>
          <p className="text-muted-foreground">
            {active
              ? t.project.statusActive(donorsNeeded, regionsNeeded)
              : t.outcomeHelp[p.stats.outcome]}
          </p>
        </div>
      </div>
      {active && (
        <div className="hidden gap-2 lg:flex">
          <Button
            variant="surface"
            size="icon"
            className="h-13 w-13 shrink-0"
            onClick={onSave}
            aria-pressed={saved}
            aria-label={saved ? t.project.savedCta : t.project.saveCta}
          >
            {saved ? <BookmarkCheck className="text-info" /> : <Bookmark />}
          </Button>
          <Button variant="action" size="lg" className="flex-1" onClick={onPledge}>
            <Heart className="fill-current" /> {t.project.pledgeCta}
          </Button>
        </div>
      )}
      {!p.isDemo && (
        <MessageCreatorButton projectId={p.id} creatorId={p.creatorId} isDemo={p.isDemo} />
      )}
      <p className="text-center text-xs text-muted-foreground">{t.pledge.chargeNote}</p>
    </div>
  );
}

function ReportDialog({
  projectId,
  open,
  onOpenChange,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [reason, setReason] = useState<string>(t.project.reportReasons[0]);
  const [details, setDetails] = useState("");
  const m = useMutation({
    mutationFn: () => reportProject(projectId, reason, details),
    onSuccess: () => {
      toast.success(t.project.reportDone);
      onOpenChange(false);
      setDetails("");
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{t.project.reportTitle}</DialogTitle>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">{t.project.reportReason}</legend>
          <RadioGroup value={reason} onValueChange={setReason}>
            {t.project.reportReasons.map((r) => (
              <div key={r} className="flex items-center gap-2">
                <RadioGroupItem value={r} id={`r-${r}`} />
                <Label htmlFor={`r-${r}`}>{r}</Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="report-details">{t.project.reportDetails}</Label>
          <Textarea
            id="report-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="rounded-xl"
          />
        </div>
        <DialogFooter>
          <Button variant="action" onClick={() => m.mutate()} disabled={m.isPending}>
            {t.project.reportSubmit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProjectSkeleton() {
  return (
    <div className="mx-auto max-w-6xl" aria-busy="true">
      <Skeleton className="h-72 w-full rounded-none sm:h-96 lg:mx-10 lg:mt-8 lg:w-auto lg:rounded-[2rem]" />
      <div className="space-y-4 p-6 lg:px-10">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    </div>
  );
}
