import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import {
  CauseTag,
  CreatorChip,
  DaysLeft,
  EndorsementCount,
  FundingBar,
  OutcomeBadge,
  RegionDots,
} from "./bits";
import { t } from "@/lib/strings";
import type { ProjectWithStats } from "@/types";

export function ProjectTile({
  project,
  myRegion,
}: {
  project: ProjectWithStats;
  myRegion?: string;
}) {
  const s = project.stats;
  const needsMe =
    s.outcome === "active" && myRegion && !s.regions.includes(myRegion) && s.regionCount < 5;
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="group overflow-hidden rounded-3xl border bg-card shadow-card transition-shadow hover:shadow-lift"
    >
      <Link
        to="/project/$id"
        params={{ id: project.id }}
        className="block focus-visible:outline-none"
      >
        <div className="relative aspect-[16/10] overflow-hidden">
          <img
            src={project.coverImage}
            alt=""
            loading="lazy"
            width={800}
            height={500}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {project.isDemo && <Badge variant="warning">{t.discover.demoBadge}</Badge>}
            <CauseTag cause={project.causeArea} onImage />
            {project.matchingPool?.active && <Badge variant="soft">{t.discover.matched}</Badge>}
          </div>
          {needsMe && (
            <Badge variant="glass" className="absolute bottom-3 left-3">
              {t.discover.needsYourRegion}
            </Badge>
          )}
        </div>
        <div className="space-y-3 p-4">
          <div>
            <h3 className="line-clamp-2 text-lg font-semibold leading-snug">{project.title}</h3>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{project.pitch}</p>
          </div>
          <FundingBar stats={s} target={project.target} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <RegionDots count={s.regionCount} />
            {s.outcome === "active" ? (
              <DaysLeft days={s.daysLeft} />
            ) : (
              <OutcomeBadge outcome={s.outcome} />
            )}
          </div>
          {s.outcome !== "active" && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t.outcomeHelp[s.outcome]}
            </p>
          )}
          <div className="flex items-center justify-between border-t pt-3">
            <CreatorChip user={project.creator} />
            <EndorsementCount count={project.endorsementCount} />
          </div>
        </div>
      </Link>
    </motion.article>
  );
}
