import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  Check,
  Plus,
  Trash2,
  Cpu,
  AlertTriangle,
  CheckCircle2,
  Landmark,
  Smartphone,
  ImagePlus,
  Loader2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CauseTag, CreatorChip, FundingBar, RegionDots, DaysLeft } from "@/components/project/bits";
import { createProject, getDraft, saveDraft, uploadCoverImage } from "@/services";
import { useCurrentUser, useFees, useInvalidateAll } from "@/hooks/queries";
import {
  BUDGET_MAX,
  BUDGET_MIN,
  DEADLINE_MAX_DAYS,
  DEADLINE_MIN_DAYS,
  budgetItemsMatchTarget,
  isValidBudget,
  isValidDeadlineDays,
  maxPledgeForBudget,
  sumBudgetItems,
} from "@/lib/rules";
import { COVERS } from "@/lib/covers";
import { pct, usd } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { CauseArea, LinkKind, ProjectDraft, ProjectType, User } from "@/types";

export const Route = createFileRoute("/create/")({
  head: () => ({
    meta: [
      { title: "Start a project | AIS Flash Fund" },
      {
        name: "description",
        content:
          "Launch a small AI safety project in five guided steps. Budgets from $50 to $10,000.",
      },
      { property: "og:title", content: "Start a project | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Launch a small AI safety project in five guided steps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreatePage,
});

const CAUSES = Object.keys(t.causeAreas) as CauseArea[];
const TYPES = Object.keys(t.projectTypes) as ProjectType[];
const rid = () => Math.random().toString(36).slice(2, 9);

function stepErrors(step: number, d: ProjectDraft): string[] {
  const e: string[] = [];
  if (step === 0) {
    if (d.title.trim().length < 5) e.push("title");
    if (d.pitch.trim().length < 10) e.push("pitch");
    if (!d.causeArea) e.push("causeArea");
    if (!d.type) e.push("type");
    if (d.description.trim().length < 20) e.push("description");
  }
  if (step === 1) {
    if (d.goals.trim().length < 10) e.push("goals");
    if (!d.milestones.length || d.milestones.some((m) => !m.title.trim())) e.push("milestones");
  }
  if (step === 2) {
    if (!isValidBudget(d.target)) e.push("target");
    if (!budgetItemsMatchTarget(d.budgetItems, d.target)) e.push("budgetItems");
    if (!isValidDeadlineDays(d.deadlineDays)) e.push("deadline");
    if (d.partialPlan.trim().length < 10) e.push("partialPlan");
  }
  if (step === 3) {
    if (d.bio.trim().length < 10) e.push("bio");
  }
  if (step === 4) {
    if (!d.payoutMethod) e.push("payoutMethod");
  }
  return e;
}

function CreatePage() {
  const { data: initial } = useQuery({
    queryKey: ["draft"],
    queryFn: getDraft,
    staleTime: Infinity,
  });
  if (!initial)
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-64 w-full rounded-3xl" />
      </div>
    );
  return <Wizard initial={initial} />;
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p className="flex items-center gap-1 text-xs font-medium text-warning">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {t.create.required}
        </p>
      )}
    </div>
  );
}

function Wizard({ initial }: { initial: ProjectDraft }) {
  const [d, setD] = useState<ProjectDraft>(initial);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [savedAt, setSavedAt] = useState<string | undefined>(initial.updatedAt);
  const { data: me } = useCurrentUser();
  const { data: fees } = useFees();
  const navigate = useNavigate();
  const inv = useInvalidateAll();
  const first = useRef(true);

  // Prefill bio/links from profile
  useEffect(() => {
    if (me && !d.bio && !Object.keys(d.links).length)
      setD((x) => ({ ...x, bio: me.bio, links: me.links }));
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  // Autosave
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(async () => {
      const s = await saveDraft(d);
      setSavedAt(s.updatedAt);
    }, 700);
    return () => clearTimeout(id);
  }, [d]);

  const set = <K extends keyof ProjectDraft>(k: K, v: ProjectDraft[K]) =>
    setD((x) => ({ ...x, [k]: v }));
  const errors = stepErrors(step, d);
  const err = (k: string) => showErrors && errors.includes(k);

  const submit = useMutation({
    mutationFn: () => createProject(d),
    onSuccess: () => {
      toast.success(t.create.submitted);
      inv();
      navigate({ to: "/creator" });
    },
  });

  const next = () => {
    if (errors.length) {
      setShowErrors(true);
      toast(t.create.fixErrors);
      return;
    }
    setShowErrors(false);
    if (step < 4) setStep(step + 1);
    else submit.mutate();
  };

  const sum = sumBudgetItems(d.budgetItems);
  const matches = budgetItemsMatchTarget(d.budgetItems, d.target);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t.create.title}
        subtitle={t.create.subtitle}
        actions={
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link to="/create/compute">
              <Cpu /> {t.compute.title}
            </Link>
          </Button>
        }
      />
      <div className="px-4 sm:px-6 lg:px-10">
        {/* Stepper */}
        <ol className="no-scrollbar mb-6 flex gap-2 overflow-x-auto" aria-label="Steps">
          {t.create.steps.map((s, i) => (
            <li key={s} className="shrink-0">
              <button
                type="button"
                onClick={() => i < step && setStep(i)}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "flex h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium",
                  i === step
                    ? "border-foreground bg-foreground text-background"
                    : i < step
                      ? "bg-surface"
                      : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid h-6 w-6 place-items-center rounded-full text-xs font-bold",
                    i === step
                      ? "bg-background text-foreground"
                      : i < step
                        ? "bg-foreground text-background"
                        : "bg-muted",
                  )}
                >
                  {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                {s}
              </button>
            </li>
          ))}
        </ol>

        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 rounded-3xl border bg-card p-5 sm:p-7">
            <div className="mb-5 flex items-center justify-between text-xs text-muted-foreground">
              <span>{t.create.stepOf(step + 1, 5)}</span>
              {savedAt && (
                <span aria-live="polite">
                  {t.create.autosaved(
                    new Date(savedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  )}
                </span>
              )}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                {step === 0 && (
                  <>
                    <Field id="title" label={t.create.titleLabel} error={err("title")}>
                      <Input
                        id="title"
                        value={d.title}
                        onChange={(e) => set("title", e.target.value)}
                        placeholder={t.create.titlePlaceholder}
                        className="h-11 rounded-xl"
                        maxLength={90}
                      />
                    </Field>
                    <Field id="pitch" label={t.create.pitchLabel} error={err("pitch")}>
                      <Input
                        id="pitch"
                        value={d.pitch}
                        onChange={(e) => set("pitch", e.target.value)}
                        placeholder={t.create.pitchPlaceholder}
                        className="h-11 rounded-xl"
                        maxLength={160}
                      />
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field id="cause" label={t.create.causeLabel} error={err("causeArea")}>
                        <Select
                          value={d.causeArea}
                          onValueChange={(v) => set("causeArea", v as CauseArea)}
                        >
                          <SelectTrigger id="cause" className="h-11 rounded-xl">
                            <SelectValue placeholder={t.common.choose} />
                          </SelectTrigger>
                          <SelectContent>
                            {CAUSES.map((c) => (
                              <SelectItem key={c} value={c}>
                                {t.causeAreas[c]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field id="type" label={t.create.typeLabel} error={err("type")}>
                        <Select value={d.type} onValueChange={(v) => set("type", v as ProjectType)}>
                          <SelectTrigger id="type" className="h-11 rounded-xl">
                            <SelectValue placeholder={t.common.choose} />
                          </SelectTrigger>
                          <SelectContent>
                            {TYPES.map((c) => (
                              <SelectItem key={c} value={c}>
                                {t.projectTypes[c]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                    <Field id="desc" label={t.create.descriptionLabel} error={err("description")}>
                      <Textarea
                        id="desc"
                        rows={5}
                        value={d.description}
                        onChange={(e) => set("description", e.target.value)}
                        className="rounded-xl"
                      />
                    </Field>
                    <fieldset>
                      <legend className="mb-1 text-sm font-semibold">{t.create.coverLabel}</legend>
                      <p className="mb-3 text-xs text-muted-foreground">{t.create.coverHint}</p>
                      <CoverUpload
                        value={d.coverImage}
                        builtIn={Object.values(COVERS).includes(d.coverImage)}
                        onUploaded={(url) => set("coverImage", url)}
                      />
                      <p className="mb-2 mt-4 text-xs font-medium text-muted-foreground">
                        {t.create.coverOrPick}
                      </p>
                      <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                        {CAUSES.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => set("coverImage", COVERS[c])}
                            aria-pressed={d.coverImage === COVERS[c]}
                            aria-label={t.causeAreas[c]}
                            className={cn(
                              "aspect-square overflow-hidden rounded-xl ring-offset-2 ring-offset-card",
                              d.coverImage === COVERS[c] && "ring-2 ring-primary",
                            )}
                          >
                            <img
                              src={COVERS[c]}
                              alt=""
                              loading="lazy"
                              width={80}
                              height={80}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </>
                )}

                {step === 1 && (
                  <>
                    <Field id="goals" label={t.create.goalsLabel} error={err("goals")}>
                      <Textarea
                        id="goals"
                        rows={4}
                        value={d.goals}
                        onChange={(e) => set("goals", e.target.value)}
                        className="rounded-xl"
                      />
                    </Field>
                    <Field id="progress" label={t.create.progressLabel}>
                      <Textarea
                        id="progress"
                        rows={3}
                        value={d.progressSoFar}
                        onChange={(e) => set("progressSoFar", e.target.value)}
                        className="rounded-xl"
                      />
                    </Field>
                    <fieldset className="space-y-2">
                      <legend className="mb-1 text-sm font-semibold">
                        {t.create.milestonesLabel}
                      </legend>
                      {d.milestones.map((m, i) => (
                        <div key={m.id} className="flex gap-2">
                          <Input
                            aria-label={`Milestone ${i + 1}`}
                            value={m.title}
                            onChange={(e) =>
                              set(
                                "milestones",
                                d.milestones.map((x) =>
                                  x.id === m.id ? { ...x, title: e.target.value } : x,
                                ),
                              )
                            }
                            className="h-11 flex-1 rounded-xl"
                          />
                          <Input
                            aria-label={`Milestone ${i + 1} date`}
                            type="date"
                            value={m.dueDate.slice(0, 10)}
                            onChange={(e) =>
                              set(
                                "milestones",
                                d.milestones.map((x) =>
                                  x.id === m.id
                                    ? { ...x, dueDate: new Date(e.target.value).toISOString() }
                                    : x,
                                ),
                              )
                            }
                            className="h-11 w-40 rounded-xl"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t.common.remove}
                            onClick={() =>
                              set(
                                "milestones",
                                d.milestones.filter((x) => x.id !== m.id),
                              )
                            }
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      ))}
                      {err("milestones") && (
                        <p className="text-xs font-medium text-warning">{t.create.required}</p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          set("milestones", [
                            ...d.milestones,
                            {
                              id: rid(),
                              title: "",
                              dueDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
                              done: false,
                            },
                          ])
                        }
                      >
                        <Plus /> {t.create.addMilestone}
                      </Button>
                    </fieldset>
                  </>
                )}

                {step === 2 && (
                  <>
                    <Field
                      id="target"
                      label={t.create.targetLabel}
                      hint={t.create.targetHint(usd(BUDGET_MIN), usd(BUDGET_MAX))}
                    >
                      <div className="relative">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-display text-xl font-bold text-muted-foreground">
                          $
                        </span>
                        <Input
                          id="target"
                          inputMode="numeric"
                          value={d.target || ""}
                          onChange={(e) =>
                            set("target", Number(e.target.value.replace(/\D/g, "")) || 0)
                          }
                          className="h-13 rounded-xl pl-9 font-display text-xl font-bold"
                          aria-invalid={!isValidBudget(d.target)}
                        />
                      </div>
                      {!isValidBudget(d.target) && (
                        <p className="text-xs font-medium text-warning">
                          {t.create.targetInvalid(usd(BUDGET_MIN), usd(BUDGET_MAX))}
                        </p>
                      )}
                      {isValidBudget(d.target) && (
                        <p className="text-xs text-muted-foreground">
                          {t.create.capInfo(usd(maxPledgeForBudget(d.target)))}
                        </p>
                      )}
                    </Field>
                    <fieldset className="space-y-2">
                      <legend className="mb-1 text-sm font-semibold">{t.create.budgetItems}</legend>
                      {d.budgetItems.map((b, i) => (
                        <div key={b.id} className="flex gap-2">
                          <Input
                            aria-label={`${t.create.itemLabel} ${i + 1}`}
                            placeholder={t.create.itemLabel}
                            value={b.label}
                            onChange={(e) =>
                              set(
                                "budgetItems",
                                d.budgetItems.map((x) =>
                                  x.id === b.id ? { ...x, label: e.target.value } : x,
                                ),
                              )
                            }
                            className="h-11 flex-1 rounded-xl"
                          />
                          <Input
                            aria-label={`${t.create.itemAmount} ${i + 1}`}
                            inputMode="numeric"
                            placeholder="$"
                            value={b.amount || ""}
                            onChange={(e) =>
                              set(
                                "budgetItems",
                                d.budgetItems.map((x) =>
                                  x.id === b.id
                                    ? {
                                        ...x,
                                        amount: Number(e.target.value.replace(/[^\d.]/g, "")) || 0,
                                      }
                                    : x,
                                ),
                              )
                            }
                            className="h-11 w-28 rounded-xl"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t.common.remove}
                            onClick={() =>
                              set(
                                "budgetItems",
                                d.budgetItems.filter((x) => x.id !== b.id),
                              )
                            }
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          set("budgetItems", [
                            ...d.budgetItems,
                            { id: rid(), label: "", amount: Math.max(0, d.target - sum) },
                          ])
                        }
                      >
                        <Plus /> {t.create.addItem}
                      </Button>
                      <div
                        className={cn(
                          "flex items-center gap-2 rounded-xl p-3 text-sm font-medium",
                          matches ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
                        )}
                        aria-live="polite"
                      >
                        {matches ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden />
                        ) : (
                          <AlertTriangle className="h-4 w-4" aria-hidden />
                        )}
                        {t.create.budgetSum(usd(sum), usd(d.target))}.{" "}
                        {matches ? t.create.budgetMatch : t.create.budgetMismatch}
                      </div>
                    </fieldset>
                    <div className="space-y-3">
                      <div className="flex justify-between text-sm">
                        <Label className="font-semibold">{t.create.deadlineLabel}</Label>
                        <span className="font-semibold">{t.filters.days(d.deadlineDays)}</span>
                      </div>
                      <Slider
                        min={DEADLINE_MIN_DAYS}
                        max={DEADLINE_MAX_DAYS}
                        step={1}
                        value={[d.deadlineDays]}
                        onValueChange={([v]) => set("deadlineDays", v ?? DEADLINE_MIN_DAYS)}
                        aria-label={t.create.deadlineLabel}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t.create.deadlineHint(DEADLINE_MIN_DAYS, DEADLINE_MAX_DAYS)}
                      </p>
                    </div>
                    <Field
                      id="partial"
                      label={t.create.partialPlanLabel}
                      hint={t.create.partialPlanHint}
                      error={err("partialPlan")}
                    >
                      <Textarea
                        id="partial"
                        rows={3}
                        value={d.partialPlan}
                        onChange={(e) => set("partialPlan", e.target.value)}
                        className="rounded-xl"
                      />
                    </Field>
                  </>
                )}

                {step === 3 && (
                  <>
                    <Field id="bio" label={t.create.bioLabel} error={err("bio")}>
                      <Textarea
                        id="bio"
                        rows={4}
                        value={d.bio}
                        onChange={(e) => set("bio", e.target.value)}
                        className="rounded-xl"
                      />
                    </Field>
                    <fieldset className="space-y-3">
                      <legend className="mb-1 text-sm font-semibold">{t.create.linksLabel}</legend>
                      {(Object.keys(t.links) as LinkKind[]).map((k) => (
                        <div key={k} className="grid grid-cols-[130px_1fr] items-center gap-2">
                          <Label htmlFor={`link-${k}`} className="text-sm">
                            {t.links[k]}
                          </Label>
                          <Input
                            id={`link-${k}`}
                            type="url"
                            placeholder="https://"
                            value={d.links[k] ?? ""}
                            onChange={(e) => set("links", { ...d.links, [k]: e.target.value })}
                            className="h-11 rounded-xl"
                          />
                        </div>
                      ))}
                    </fieldset>
                  </>
                )}

                {step === 4 && (
                  <>
                    <div className="rounded-2xl bg-surface p-4 text-sm text-muted-foreground">
                      {t.create.payoutPlaceholder}
                    </div>
                    <fieldset>
                      <legend className="mb-2 text-sm font-semibold">{t.create.payoutTitle}</legend>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup">
                        {(
                          [
                            ["bank", t.create.payoutBank, Landmark],
                            ["mpesa", t.create.payoutMpesa, Smartphone],
                          ] as const
                        ).map(([v, l, Icon]) => (
                          <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={d.payoutMethod === v}
                            onClick={() => set("payoutMethod", v)}
                            className={cn(
                              "flex min-h-14 items-center gap-3 rounded-2xl border p-3 text-sm font-semibold",
                              d.payoutMethod === v
                                ? "border-primary bg-primary-soft ring-1 ring-primary"
                                : "hover:bg-accent",
                            )}
                          >
                            <Icon className="h-5 w-5" aria-hidden /> {l}
                          </button>
                        ))}
                      </div>
                      {err("payoutMethod") && (
                        <p className="mt-1 text-xs font-medium text-warning">{t.create.required}</p>
                      )}
                    </fieldset>
                    <Field id="acct" label={t.create.payoutAccount}>
                      <Input
                        id="acct"
                        value={d.payoutAccount}
                        onChange={(e) => set("payoutAccount", e.target.value)}
                        placeholder={
                          d.payoutMethod === "mpesa" ? "+254 7XX XXX XXX" : "IBAN / account number"
                        }
                        className="h-11 rounded-xl"
                      />
                    </Field>
                    {fees && (
                      <p className="text-sm text-muted-foreground">
                        {t.create.feeNote(pct(fees.platformPct))}
                      </p>
                    )}
                    <div className="lg:hidden">
                      <p className="mb-2 text-sm font-semibold">{t.create.preview}</p>
                      <PreviewCard d={d} me={me} />
                    </div>
                  </>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-8 flex gap-2 border-t pt-5">
              {step > 0 && (
                <Button variant="outline" size="lg" onClick={() => setStep(step - 1)}>
                  {t.common.back}
                </Button>
              )}
              <Button
                variant="action"
                size="lg"
                className="flex-1"
                onClick={next}
                disabled={submit.isPending}
              >
                {step < 4 ? t.common.continue : t.create.submit}
              </Button>
            </div>
            <Link
              to="/create/compute"
              className="mt-4 block text-center text-sm font-medium text-primary hover:underline sm:hidden"
            >
              {t.create.computeLink}
            </Link>
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-8 space-y-2">
              <p className="text-sm font-semibold">{t.create.preview}</p>
              <PreviewCard d={d} me={me} />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function PreviewCard({ d, me }: { d: ProjectDraft; me?: User }) {
  const stats = useMemo(
    () => ({
      raised: 0,
      donorCount: 0,
      regions: [],
      regionCount: 0,
      percent: 0,
      daysLeft: d.deadlineDays,
      outcome: "active" as const,
      qualifies: false,
      matchedTotal: 0,
    }),
    [d.deadlineDays],
  );
  const cover = d.coverImage || (d.causeArea ? COVERS[d.causeArea] : COVERS["technical-alignment"]);
  return (
    <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-navy shadow-lift">
      <img
        src={cover}
        alt=""
        width={800}
        height={1008}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="bg-cover-fade absolute inset-0" />
      {d.causeArea && (
        <div className="absolute left-4 top-4">
          <CauseTag cause={d.causeArea} onImage />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 space-y-3 p-5">
        <div>
          <h3 className="font-display text-xl font-bold leading-tight text-on-image">
            {d.title || "Your project title"}
          </h3>
          <p className="mt-1 line-clamp-2 text-sm text-on-image/85">
            {d.pitch || "Your one-line pitch appears here."}
          </p>
        </div>
        <FundingBar stats={stats} target={d.target || 0} onImage />
        <div className="flex items-center justify-between">
          <RegionDots count={0} onImage />
          <DaysLeft days={d.deadlineDays} onImage />
        </div>
        {me && (
          <div className="border-t border-on-image/20 pt-3">
            <CreatorChip user={me} onImage />
          </div>
        )}
      </div>
    </div>
  );
}

function CoverUpload({
  value,
  builtIn,
  onUploaded,
}: {
  value: string;
  builtIn: boolean;
  onUploaded: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: uploadCoverImage,
    onSuccess: (url) => {
      onUploaded(url);
      toast.success(t.create.coverUploaded);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  const hasOwn = !!value && !builtIn;
  return (
    <div className="flex items-center gap-3">
      {hasOwn && (
        <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-card">
          <img src={value} alt={t.create.coverYours} className="h-full w-full object-cover" />
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={t.create.coverUpload}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload.mutate(file);
          e.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={upload.isPending}
        onClick={() => inputRef.current?.click()}
      >
        {upload.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <ImagePlus className="h-4 w-4" aria-hidden />
        )}
        {upload.isPending ? t.create.coverUploading : t.create.coverUpload}
      </Button>
    </div>
  );
}
