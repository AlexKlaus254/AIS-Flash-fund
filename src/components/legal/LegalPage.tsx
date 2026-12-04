import { Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/layout/AppShell";
import { CONTACT_EMAIL } from "@/lib/launch";
import { t } from "@/lib/strings";

interface LegalDoc {
  title: string;
  intro: string;
  sections: readonly { h: string; p: string }[];
}

export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={doc.title} subtitle={t.legal.updated} />
      <article className="space-y-6 px-4 pb-10 text-[15px] leading-relaxed sm:px-6 lg:px-10">
        <p>{doc.intro}</p>
        {doc.sections.map((s) => (
          <section key={s.h} className="space-y-1.5">
            <h2 className="text-lg font-semibold">{s.h}</h2>
            <p className="text-muted-foreground">{s.p}</p>
          </section>
        ))}
        {CONTACT_EMAIL && (
          <p className="text-muted-foreground">{t.legal.contactLine(CONTACT_EMAIL)}</p>
        )}
        <p className="flex gap-4 border-t pt-4 text-sm">
          <Link to="/terms" className="underline-offset-4 hover:underline">
            {t.nav.terms}
          </Link>
          <Link to="/privacy" className="underline-offset-4 hover:underline">
            {t.nav.privacy}
          </Link>
          <Link to="/help" className="underline-offset-4 hover:underline">
            {t.nav.help}
          </Link>
        </p>
      </article>
    </div>
  );
}
