import { createFileRoute, Link } from "@tanstack/react-router";
import { Bookmark } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { CardSkeleton, EmptyState } from "@/components/common/states";
import { ProjectTile } from "@/components/project/ProjectTile";
import { useMyRegion, useSavedProjects } from "@/hooks/queries";
import { t } from "@/lib/strings";

export const Route = createFileRoute("/saved")({
  head: () => ({
    meta: [
      { title: "Saved projects | AIS Flash Fund" },
      { name: "description", content: "AI safety projects you saved to fund later." },
      { property: "og:title", content: "Saved projects | AIS Flash Fund" },
      { property: "og:description", content: "AI safety projects you saved to fund later." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SavedPage,
});

function SavedPage() {
  const { data, isLoading } = useSavedProjects();
  const region = useMyRegion();
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={t.donor.saved} />
      <div className="px-4 sm:px-6 lg:px-10">
        {isLoading || !data ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-6 w-6" />}
            title={t.common.empty}
            body={t.donor.noSaved}
            action={
              <Button asChild variant="action">
                <Link to="/">{t.nav.discover}</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((p) => (
              <ProjectTile key={p.id} project={p} myRegion={region} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
