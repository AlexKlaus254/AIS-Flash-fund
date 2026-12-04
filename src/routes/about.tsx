import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  Cpu,
  GraduationCap,
  Megaphone,
  Microscope,
  Plane,
  Users,
  Globe2,
  Scale,
  Ban,
  ShieldCheck,
  Info,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/strings";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "How it works | AIS Flash Fund" },
      { name: "description", content: t.about.intro },
      { property: "og:title", content: "How AIS Flash Fund works" },
      { property: "og:description", content: t.about.intro },
    ],
  }),
  component: AboutPage,
});

const WHAT_ICONS = [GraduationCap, Plane, Microscope, Cpu, Users, Megaphone];
const FAIR_ICONS = [Globe2, Scale, Ban, ShieldCheck];

function Steps({ items }: { items: readonly string[] }) {
  return (
    <ol className="space-y-3">
      {items.map((s, i) => (
        <li key={s} className="flex gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {i + 1}
          </span>
          <p className="pt-0.5 text-[15px] leading-relaxed">{s}</p>
        </li>
      ))}
    </ol>
  );
}

function AboutPage() {
  const a = t.about;
  return (
    <div className="mx-auto max-w-3xl px-4 pb-12 pt-6 sm:px-6 lg:px-10 lg:pt-10">
      <div className="lg:hidden">
        <Logo />
      </div>
      <header className="mt-6 lg:mt-0">
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{a.title}</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{a.intro}</p>
      </header>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-bold">{a.problemTitle}</h2>
        {a.problem.map((p) => (
          <p key={p} className="text-[15px] leading-relaxed text-muted-foreground">
            {p}
          </p>
        ))}
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold">{a.whatTitle}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {a.what.map((w, i) => {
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
        <p className="mt-3 text-sm font-medium">{a.whatNote}</p>
      </section>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section className="rounded-3xl bg-surface p-5">
          <h2 className="mb-4 text-lg font-bold">{a.backersTitle}</h2>
          <Steps items={a.backers} />
        </section>
        <section className="rounded-3xl bg-surface p-5">
          <h2 className="mb-4 text-lg font-bold">{a.creatorsTitle}</h2>
          <Steps items={a.creators} />
        </section>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-bold">{a.fairTitle}</h2>
        <ul className="mt-4 space-y-3">
          {a.fair.map((f, i) => {
            const Icon = FAIR_ICONS[i] ?? CheckCircle2;
            return (
              <li key={f.title} className="flex gap-3">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-10 flex gap-3 rounded-2xl border border-info/30 bg-info-soft p-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" aria-hidden />
        <div>
          <h2 className="font-semibold">{a.nowTitle}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{a.now}</p>
        </div>
      </section>

      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Button asChild variant="action" size="lg">
          <Link to="/">{a.ctaDiscover}</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link to="/create">{a.ctaCreate}</Link>
        </Button>
        <Button asChild variant="ghost" size="lg">
          <Link to="/help">{a.ctaHelp}</Link>
        </Button>
      </div>
    </div>
  );
}
