import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/LegalPage";
import { t } from "@/lib/strings";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of use | AIS Flash Fund" },
      { name: "description", content: t.legal.terms.intro },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalPage doc={t.legal.terms} />;
}
