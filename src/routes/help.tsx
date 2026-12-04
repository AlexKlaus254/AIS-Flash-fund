import { createFileRoute, Link } from "@tanstack/react-router";
import { CONTACT_EMAIL } from "@/lib/launch";
import { PageHeader } from "@/components/layout/AppShell";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Section } from "@/components/common/states";
import { useFees } from "@/hooks/queries";
import { grossUpCharge } from "@/lib/rules";
import { pct, usdCents } from "@/lib/format";
import { t } from "@/lib/strings";
import type { PaymentMethod } from "@/types";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & FAQ | AIS Flash Fund" },
      {
        name: "description",
        content:
          "When you're charged, what happens if a project isn't funded, why 5 countries, fees, and M-Pesa payouts.",
      },
      { property: "og:title", content: "Help & FAQ | AIS Flash Fund" },
      {
        property: "og:description",
        content: "How pledges, regions, fees and payouts work on AIS Flash Fund.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HelpPage,
});

const METHODS: PaymentMethod[] = ["card", "mpesa", "apple_pay", "google_pay"];

function HelpPage() {
  const { data: fees } = useFees();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.help.title} subtitle={t.help.subtitle} />
      <div className="space-y-10 px-4 sm:px-6 lg:px-10">
        <Link
          to="/about"
          className="flex items-center justify-between gap-3 rounded-2xl bg-primary-soft p-4 text-sm font-semibold hover:opacity-90"
        >
          {t.help.newHere}
          <span aria-hidden>→</span>
        </Link>
        <Accordion type="single" collapsible defaultValue="item-0" className="space-y-2">
          {t.help.faqs.map((f, i) => (
            <AccordionItem
              key={f.q}
              value={`item-${i}`}
              className="rounded-2xl border bg-card px-5"
            >
              <AccordionTrigger className="py-5 text-left text-base font-semibold hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-[15px] leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <Section title={t.help.feeTable}>
          <div className="overflow-hidden rounded-2xl border">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left">
                <tr>
                  <th className="p-3 font-semibold">{t.admin.feeMethod}</th>
                  <th className="p-3 font-semibold">{t.admin.feePct}</th>
                  <th className="p-3 font-semibold">{t.admin.feeFixed}</th>
                  <th className="p-3 font-semibold">$25 pledge →</th>
                </tr>
              </thead>
              <tbody>
                {fees &&
                  METHODS.map((m) => (
                    <tr key={m} className="border-t">
                      <td className="p-3 font-medium">{t.paymentMethods[m]}</td>
                      <td className="p-3">{pct(fees[m].pct)}</td>
                      <td className="p-3">{usdCents(fees[m].fixed)}</td>
                      <td className="p-3 font-semibold">
                        {usdCents(grossUpCharge(25, m, fees).charge)}
                      </td>
                    </tr>
                  ))}
                {fees && (
                  <tr className="border-t bg-surface">
                    <td className="p-3 font-medium" colSpan={3}>
                      {t.admin.platformFee}
                    </td>
                    <td className="p-3 font-semibold">{pct(fees.platformPct)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-6 text-sm text-muted-foreground">
          {CONTACT_EMAIL && <p>{t.help.contact(CONTACT_EMAIL)}</p>}
          <Link to="/terms" className="underline-offset-4 hover:underline">
            {t.nav.terms}
          </Link>
          <Link to="/privacy" className="underline-offset-4 hover:underline">
            {t.nav.privacy}
          </Link>
        </div>
      </div>
    </div>
  );
}
