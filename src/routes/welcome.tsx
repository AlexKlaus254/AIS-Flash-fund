import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Globe2, HandCoins, Heart, Info, Rocket, Users } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { ProjectTile } from "@/components/project/ProjectTile";
import { useAuth } from "@/hooks/auth";
import { useProjects, useUpdatePrefs } from "@/hooks/queries";
import { t } from "@/lib/strings";
import type { UserRole } from "@/types";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "AIS Flash Fund: small grants for AI safety" },
      { name: "description", content: t.welcome.lead },
      { property: "og:title", content: "AIS Flash Fund: small grants for AI safety" },
      { property: "og:description", content: t.welcome.lead },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Welcome,
});

const FAIR_ICONS = [Globe2, Users, Info];

function Door({
  icon: Icon,
  title,
  body,
  steps,
  cta,
  primary,
  onChoose,
}: {
  icon: typeof Heart;
  title: string;
  body: string;
  steps: readonly string[];
  cta: string;
  primary?: boolean;
  onChoose: () => void;
}) {
  return (
    <div className="flex flex-col rounded-3xl border bg-card p-6 shadow-card">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary-soft text-primary">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="mt-4 text-xl font-bold">{title}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{body}</p>
      <ol className="mt-4 flex-1 space-y-2.5">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-3 text-sm">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface text-xs font-bold">
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <Button
        variant={primary ? "action" : "navy"}
        size="lg"
        className="mt-6 w-full"
        onClick={onChoose}
      >
        {cta} <ArrowRight className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  );
}

function Welcome() {
  const navigate = useNavigate();
  const { signedIn } = useAuth();
  const update = useUpdatePrefs();
  const { data: projects } = useProjects({}, "ending_soon");
  const examples = (projects ?? []).slice(0, 3);
  const allDemo = examples.length > 0 && examples.every((p) => p.isDemo);

  const choose = (role: UserRole, to: "/" | "/get-funding") =>
    update.mutate({ onboarded: true, role }, { onSuccess: () => navigate({ to }) });

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        {!signedIn && (
          <Button asChild variant="ghost">
            <Link to="/auth">{t.nav.signIn}</Link>
          </Button>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
        <section className="mx-auto max-w-3xl pt-6 text-center sm:pt-12">
          <h1 className="font-display text-[2rem] font-bold leading-tight sm:text-5xl">
            {t.welcome.title}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t.welcome.lead}
          </p>
        </section>

        <section className="mt-10 sm:mt-14" aria-labelledby="doors">
          <h2
            id="doors"
            className="text-center text-sm font-bold uppercase tracking-wider text-primary"
          >
            {t.welcome.question}
          </h2>
          <div className="mx-auto mt-5 grid max-w-4xl gap-4 md:grid-cols-2">
            <Door
              icon={Heart}
              title={t.welcome.backTitle}
              body={t.welcome.backBody}
              steps={t.welcome.backSteps}
              cta={t.welcome.backCta}
              primary
              onChoose={() => choose("backer", "/")}
            />
            <Door
              icon={Rocket}
              title={t.welcome.fundTitle}
              body={t.welcome.fundBody}
              steps={t.welcome.fundSteps}
              cta={t.welcome.fundCta}
              onChoose={() => choose("creator", "/get-funding")}
            />
          </div>
          <p className="mt-5 text-center text-sm">
            <button
              type="button"
              onClick={() => choose("both", "/")}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {t.welcome.both}
            </button>
            {!signedIn && (
              <>
                <span className="mx-2 text-muted-foreground">·</span>
                <span className="text-muted-foreground">{t.welcome.signInPrompt} </span>
                <Link to="/auth" className="font-semibold underline-offset-4 hover:underline">
                  {t.nav.signIn}
                </Link>
              </>
            )}
          </p>
        </section>

        <section className="mx-auto mt-14 grid max-w-4xl gap-4 sm:grid-cols-3">
          {t.welcome.fair.map((f, i) => {
            const Icon = FAIR_ICONS[i] ?? HandCoins;
            return (
              <div key={f.title} className="rounded-2xl bg-surface p-4">
                <Icon className="h-5 w-5 text-primary" aria-hidden />
                <p className="mt-2 font-semibold">{f.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{f.body}</p>
              </div>
            );
          })}
        </section>

        {examples.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-bold">
              {allDemo ? t.welcome.examplesDemo : t.welcome.examples}
            </h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {examples.map((p) => (
                <ProjectTile key={p.id} project={p} />
              ))}
            </div>
          </section>
        )}

        <footer className="mt-14 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <Link to="/about" className="hover:text-foreground hover:underline">
            {t.welcome.learnMore}
          </Link>
          <Link to="/onboarding" className="hover:text-foreground hover:underline">
            {t.welcome.tour}
          </Link>
          <Link to="/help" className="hover:text-foreground hover:underline">
            {t.nav.help}
          </Link>
          <Link to="/terms" className="hover:text-foreground hover:underline">
            {t.nav.terms}
          </Link>
          <Link to="/privacy" className="hover:text-foreground hover:underline">
            {t.nav.privacy}
          </Link>
        </footer>
      </main>
    </div>
  );
}
