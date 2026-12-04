import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  GraduationCap,
  Megaphone,
  Microscope,
  Plane,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/strings";

export const Route = createFileRoute("/get-funding")({
  head: () => ({
    meta: [
      { title: "Get funding | AIS Flash Fund" },
      { name: "description", content: t.getFunding.lead },
      { property: "og:title", content: "Get funding for your AI safety project" },
      { property: "og:description", content: t.getFunding.lead },
    ],
  }),
  component: GetFunding,
});

const WHAT_ICONS = [GraduationCap, Plane, Microscope, Cpu, Users, Megaphone];

function StartButtons() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Button asChild variant="action" size="lg">
        <Link to="/create">
          {t.getFunding.cta} <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </Button>
      <p className="text-xs text-muted-foreground sm:ml-2">{t.getFunding.ctaHint}</p>
    </div>
  );
}

function GetFunding() {
  const g = t.getFunding;
  return (
    <div className="mx-auto max-w-3xl px-4 pb-12 pt-6 sm:px-6 lg:px-10 lg:pt-10">
      <header>
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{g.title}</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{g.lead}</p>
        <div className="mt-6">
          <StartButtons />
        </div>
      </header>

      <section className="mt-12">
        <h2 className="text-xl font-bold">{g.stepsTitle}</h2>
        <ol className="mt-4 space-y-4">
          {g.steps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary font-display font-bold text-primary-foreground">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold">{s.title}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">{g.whatTitle}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {t.about.what.map((w, i) => {
            const Icon = WHAT_ICONS[i] ?? GraduationCap;
            return (
              <li key={w.title} className="flex gap-3 rounded-2xl border bg-card p-4">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <p className="font-semibold">{w.title}</p>
                  <p className="text-sm text-muted-foreground">{w.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <Link
          to="/create/compute"
          className="mt-3 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          {g.compute}
        </Link>
      </section>

      <section className="mt-12 rounded-3xl bg-surface p-5">
        <h2 className="text-lg font-bold">{g.rulesTitle}</h2>
        <ul className="mt-3 space-y-2.5">
          {g.rules.map((r) => (
            <li key={r} className="flex gap-2.5 text-sm leading-relaxed">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-10 space-y-4">
        <StartButtons />
        <Link
          to="/"
          className="inline-block text-sm font-semibold underline-offset-4 hover:underline"
        >
          {g.seeExamples}
        </Link>
      </div>
    </div>
  );
}
