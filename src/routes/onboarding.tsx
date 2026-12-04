import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  Check,
  ChevronUp,
  Pointer,
  Cpu,
  FlaskConical,
  GraduationCap,
  Heart,
  Hourglass,
  Lock,
  Plane,
  ShieldCheck,
  UserRound,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/Logo";
import { InterestsEditor } from "@/components/settings/InterestsEditor";
import { useUpdatePrefs } from "@/hooks/queries";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { REQUIRED_REGIONS } from "@/lib/rules";
import type { CauseArea } from "@/types";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Welcome | AIS Flash Fund" },
      {
        name: "description",
        content:
          "AIS Flash Fund closes the gap between small AI safety ideas and the money to start them: travel, compute, courses and experiments, from $10.",
      },
      { property: "og:title", content: "Welcome | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Swipe, pledge from $10, only charged if a project qualifies.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Onboarding,
});

const CAUSES = Object.keys(t.causeAreas) as CauseArea[];
const COST_ICONS = [Plane, Cpu, GraduationCap, FlaskConical] as const;
const REGION_SAMPLES = ["KE", "US", "GB", "IN", "BR"];

function Backdrop() {
  return (
    <motion.div
      className="absolute inset-0 rounded-[3rem] bg-primary-soft"
      animate={{ rotate: [0, 4, 0] }}
      transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

/** One friendly illustration per intro slide. */
function SlideArt({ i }: { i: number }) {
  return (
    <div className="relative mx-auto grid h-60 w-full max-w-[19rem] place-items-center" aria-hidden>
      <Backdrop />
      {i === 0 && (
        <div className="relative grid w-full grid-cols-2 gap-2.5 p-4">
          {t.onboarding.costs.map((c, k) => {
            const Icon = COST_ICONS[k] ?? Plane;
            return (
              <motion.div
                key={c.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + k * 0.1 }}
                className="rounded-2xl bg-card p-3 text-left shadow-card"
              >
                <Icon className="h-5 w-5 text-primary" />
                <p className="mt-1.5 text-xs font-medium text-muted-foreground">{c.label}</p>
                <p className="font-display text-lg font-bold">{c.amount}</p>
              </motion.div>
            );
          })}
        </div>
      )}
      {i === 1 && (
        <div className="relative w-full space-y-3 p-5 text-left">
          <div className="rounded-2xl bg-card/70 p-3.5 shadow-card">
            <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <Hourglass className="h-4 w-4" /> {t.onboarding.gapBig}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{t.onboarding.gapBigDetail}</p>
          </div>
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.25, type: "spring" }}
            className="rounded-2xl bg-card p-3.5 shadow-lift ring-2 ring-primary"
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <Zap className="h-4 w-4 fill-primary text-primary" /> {t.onboarding.gapUs}
            </div>
            <p className="mt-1 text-xs font-medium">{t.onboarding.gapUsDetail}</p>
          </motion.div>
        </div>
      )}
      {i === 2 && (
        <div className="relative w-full space-y-3 p-5 text-left">
          <div className="flex items-center gap-3 rounded-2xl bg-card/70 p-3.5 shadow-card">
            <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted">
              <UserRound className="h-5 w-5 text-muted-foreground" />
              <Lock className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-card p-0.5 text-muted-foreground" />
            </span>
            <div>
              <p className="text-sm font-semibold text-muted-foreground">
                {t.onboarding.networkOld}
              </p>
              <p className="text-xs text-muted-foreground">{t.onboarding.networkOldDetail}</p>
            </div>
          </div>
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.25, type: "spring" }}
            className="rounded-2xl bg-card p-3.5 shadow-lift ring-2 ring-primary"
          >
            <div className="flex -space-x-2">
              {REGION_SAMPLES.map((r) => (
                <span
                  key={r}
                  className="grid h-8 w-8 place-items-center rounded-full border-2 border-card bg-primary-soft text-[10px] font-bold text-primary"
                >
                  {r}
                </span>
              ))}
            </div>
            <p className="mt-2 text-sm font-bold">{t.onboarding.networkNew}</p>
            <p className="text-xs font-medium">{t.onboarding.networkNewDetail}</p>
          </motion.div>
        </div>
      )}
      {i === 3 && (
        <div className="relative flex flex-col items-center">
          <div className="relative h-36 w-28">
            <div className="absolute inset-0 -rotate-6 rounded-3xl bg-card/70 shadow-card" />
            <motion.div
              className="absolute inset-0 overflow-hidden rounded-3xl bg-navy shadow-lift"
              animate={{ x: [0, 18, 0], rotate: [0, 6, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            >
              <div className="absolute inset-x-3 bottom-3 space-y-1.5">
                <div className="h-2 w-16 rounded-full bg-on-image/80" />
                <div className="h-1.5 w-full rounded-full bg-on-image/30">
                  <div className="h-full w-3/5 rounded-full bg-primary" />
                </div>
              </div>
            </motion.div>
          </div>
          <div className="mt-4 flex gap-3">
            {[
              { Icon: X, label: t.onboarding.swipeHints.pass, cls: "bg-card text-foreground" },
              { Icon: ChevronUp, label: t.onboarding.swipeHints.next, cls: "bg-card text-info" },
              {
                Icon: Heart,
                label: t.onboarding.swipeHints.pledge,
                cls: "bg-primary text-primary-foreground",
              },
            ].map(({ Icon, label, cls }) => (
              <div key={label} className="flex flex-col items-center gap-1">
                <span
                  className={cn("grid h-11 w-11 place-items-center rounded-full shadow-card", cls)}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
            <Pointer className="h-3.5 w-3.5" /> {t.onboarding.swipeHints.tap}
          </p>
        </div>
      )}
      {i === 4 && (
        <div className="relative flex flex-col items-center gap-4">
          <div className="flex gap-2">
            {Array.from({ length: REQUIRED_REGIONS }, (_, k) => (
              <motion.span
                key={k}
                className="grid h-12 w-12 place-items-center rounded-full bg-card font-display text-sm font-bold shadow-card"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.15 + k * 0.12, type: "spring" }}
              >
                {REGION_SAMPLES[k]}
              </motion.span>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-semibold shadow-card">
            <ShieldCheck className="h-4 w-4 text-success" /> 5 backers · 5 places
          </div>
        </div>
      )}
      {i === 5 && (
        <ol className="relative w-full space-y-2 p-5">
          {t.onboarding.projectSteps.map((label, k) => (
            <motion.li
              key={label}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 + k * 0.12 }}
              className="flex items-center gap-3 rounded-2xl bg-card px-3.5 py-2.5 text-left text-sm font-semibold shadow-card"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {k + 1}
              </span>
              {label}
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Onboarding() {
  const navigate = useNavigate();
  const update = useUpdatePrefs();
  const slides = t.onboarding.slides;
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [causes, setCauses] = useState<CauseArea[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const total = slides.length + 1;

  const go = (n: number) => {
    if (n < 0 || n >= total) return;
    setDir(n > step ? 1 : -1);
    setStep(n);
  };

  const finish = (selected: CauseArea[]) =>
    update.mutate(
      { onboarded: true, causes: selected, interests },
      { onSuccess: () => navigate({ to: "/" }) },
    );

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -80) go(step + 1);
    if (info.offset.x > 80) go(step - 1);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <div className="flex items-center justify-between px-5 pt-6">
        <Logo />
        <Button variant="ghost" onClick={() => finish([])}>
          {t.onboarding.skip}
        </Button>
      </div>

      <div className="relative flex flex-1 items-center overflow-hidden">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.section
            key={step}
            custom={dir}
            initial={{ x: dir * 80, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: dir * -80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            drag={step < slides.length ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            onDragEnd={onDragEnd}
            className="mx-auto w-full max-w-md px-6"
            aria-roledescription="slide"
            aria-label={t.onboarding.slideOf(step + 1, total)}
          >
            {slides[step] ? (
              <div className="text-center">
                <SlideArt i={step} />
                <p className="mt-8 text-xs font-bold uppercase tracking-wider text-primary">
                  {slides[step].kicker}
                </p>
                <h1 className="mt-2 text-[1.7rem] font-bold leading-tight sm:text-3xl">
                  {slides[step].title}
                </h1>
                <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                  {slides[step].body}
                </p>
                {step === slides.length - 1 && (
                  <Link
                    to="/about"
                    className="mt-4 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t.onboarding.learnMore} →
                  </Link>
                )}
              </div>
            ) : (
              <div>
                <h1 className="text-3xl font-bold">{t.onboarding.pickCauses}</h1>
                <p className="mt-2 text-muted-foreground">{t.onboarding.pickCausesBody}</p>
                <div className="mt-6 grid grid-cols-2 gap-2.5">
                  {CAUSES.map((c) => {
                    const on = causes.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setCauses(on ? causes.filter((x) => x !== c) : [...causes, c])
                        }
                        className={cn(
                          "flex min-h-16 items-center justify-between gap-2 rounded-2xl border p-3.5 text-left text-sm font-semibold transition-colors",
                          on
                            ? "border-primary bg-primary-soft text-foreground ring-1 ring-primary"
                            : "bg-card hover:bg-accent",
                        )}
                      >
                        {t.causeAreas[c]}
                        <span
                          className={cn(
                            "grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                            on && "border-primary bg-primary text-primary-foreground",
                          )}
                        >
                          {on && <Check className="h-4 w-4" aria-hidden />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-6 space-y-2">
                  <p className="text-sm font-semibold">{t.profile.interestsTitle}</p>
                  <InterestsEditor value={interests} onChange={setInterests} />
                </div>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      <div className="mx-auto w-full max-w-md space-y-5 px-6 pb-10">
        <div className="flex justify-center gap-2" role="tablist" aria-label="Intro progress">
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === step}
              aria-label={t.onboarding.slideOf(i + 1, total)}
              onClick={() => go(i)}
              className={cn(
                "h-2.5 rounded-full transition-all",
                i === step ? "w-8 bg-primary" : "w-2.5 bg-border",
              )}
            />
          ))}
        </div>
        {step < slides.length ? (
          <Button variant="action" size="lg" className="w-full" onClick={() => go(step + 1)}>
            {t.common.next}
          </Button>
        ) : (
          <Button
            variant="action"
            size="lg"
            className="w-full"
            onClick={() => finish(causes)}
            disabled={update.isPending}
          >
            {t.onboarding.getStarted}
          </Button>
        )}
      </div>
    </div>
  );
}
