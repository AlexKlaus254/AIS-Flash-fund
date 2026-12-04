import { motion, useReducedMotion } from "framer-motion";
import { BadgeCheck, Clock, Award, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { t } from "@/lib/strings";
import { usd, initials } from "@/lib/format";
import { REQUIRED_REGIONS } from "@/lib/rules";
import type { BadgeKind, CauseArea, FundingOutcome, ProjectStats, User } from "@/types";

export function FundingBar({
  stats,
  target,
  onImage,
  className,
}: {
  stats: ProjectStats;
  target: number;
  onImage?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const funded = stats.outcome === "released" || stats.outcome === "partial";
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
        <span className={cn("font-semibold", onImage ? "text-on-image" : "text-foreground")}>
          {usd(stats.raised)}
          <span
            className={cn("font-normal", onImage ? "text-on-image/75" : "text-muted-foreground")}
          >
            {" "}
            / {usd(target)}
          </span>
        </span>
        <span
          className={cn(
            "tabular-nums font-semibold",
            onImage ? "text-on-image" : "text-foreground",
          )}
        >
          {stats.percent}%
        </span>
      </div>
      <div
        className={cn(
          "h-2 w-full overflow-hidden rounded-full",
          onImage ? "bg-on-image/25" : "bg-muted",
        )}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={stats.percent}
        aria-label={t.common.raisedOf(usd(stats.raised), usd(target))}
      >
        <motion.div
          className={cn("h-full rounded-full", funded ? "bg-success" : "bg-primary")}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${stats.percent}%` }}
          transition={{ type: "spring", stiffness: 80, damping: 20 }}
        />
      </div>
    </div>
  );
}

export function RegionDots({
  count,
  onImage,
  className,
  showLabel = true,
}: {
  count: number;
  onImage?: boolean;
  className?: string;
  showLabel?: boolean;
}) {
  const label = t.common.regionsProgress(count, REQUIRED_REGIONS);
  return (
    <div className={cn("flex items-center gap-2", className)} aria-label={label} role="img">
      <div className="flex gap-1">
        {Array.from({ length: REQUIRED_REGIONS }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-2.5 w-2.5 rounded-full border transition-colors",
              i < count
                ? onImage
                  ? "border-on-image bg-on-image"
                  : "border-foreground bg-foreground"
                : onImage
                  ? "border-on-image/60"
                  : "border-muted-foreground/50",
            )}
          />
        ))}
      </div>
      {showLabel && (
        <span
          className={cn(
            "text-xs font-medium",
            onImage ? "text-on-image/90" : "text-muted-foreground",
          )}
        >
          {label}
        </span>
      )}
    </div>
  );
}

export function CauseTag({ cause, onImage }: { cause: CauseArea; onImage?: boolean }) {
  return <Badge variant={onImage ? "glass" : "muted"}>{t.causeAreas[cause]}</Badge>;
}

export function outcomeTone(outcome: FundingOutcome): "success" | "warning" | "info" {
  return outcome === "released" || outcome === "partial"
    ? "success"
    : outcome === "not_funded" || outcome === "frozen"
      ? "warning"
      : "info";
}

export function OutcomeBadge({ outcome }: { outcome: FundingOutcome }) {
  return (
    <Badge variant={outcomeTone(outcome)} title={t.outcomeHelp[outcome]}>
      {t.outcome[outcome]}
    </Badge>
  );
}

/** Badge plus a one-line plain-English explanation of what the status means. */
export function OutcomeExplainer({
  outcome,
  className,
}: {
  outcome: FundingOutcome;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <OutcomeBadge outcome={outcome} />
      <p className="text-xs leading-relaxed text-muted-foreground">{t.outcomeHelp[outcome]}</p>
    </div>
  );
}

export function DaysLeft({
  days,
  ended,
  onImage,
}: {
  days: number;
  ended?: boolean;
  onImage?: boolean;
}) {
  const urgent = !ended && days <= 3;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        onImage ? "text-on-image/90" : urgent ? "text-warning" : "text-muted-foreground",
      )}
    >
      <Clock className="h-3.5 w-3.5" aria-hidden />
      {ended ? t.common.ended : t.common.daysLeft(days)}
    </span>
  );
}

export function EndorsementCount({ count, onImage }: { count: number; onImage?: boolean }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        onImage ? "text-on-image/90" : "text-muted-foreground",
      )}
    >
      <Award className="h-3.5 w-3.5" aria-hidden />
      {t.common.endorsements(count)}
    </span>
  );
}

const BADGE_ICON: Partial<Record<BadgeKind, typeof BadgeCheck>> = {
  verified_identity: BadgeCheck,
  endorsed: Award,
  delivered: Trophy,
};

export function CreatorBadges({
  badges,
  onImage,
  max = 3,
}: {
  badges: BadgeKind[];
  onImage?: boolean;
  max?: number;
}) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Creator badges">
      {badges.slice(0, max).map((b) => {
        const Icon = BADGE_ICON[b] ?? BadgeCheck;
        return (
          <li key={b}>
            <Badge variant={onImage ? "glass" : "outline"} className="gap-1 font-medium">
              <Icon className="h-3 w-3" aria-hidden />
              {t.badges[b]}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

export function CreatorChip({ user, onImage }: { user: User; onImage?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar className="h-7 w-7">
        <AvatarFallback className="bg-primary-soft text-[11px] font-bold text-primary">
          {initials(user.name)}
        </AvatarFallback>
      </Avatar>
      <span className={cn("text-sm font-semibold", onImage ? "text-on-image" : "text-foreground")}>
        {user.name}
      </span>
    </div>
  );
}
