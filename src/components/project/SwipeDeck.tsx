import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from "framer-motion";
import {
  Heart,
  X,
  Bookmark,
  BookmarkCheck,
  Undo2,
  HelpCircle,
  Info,
  RotateCcw,
  Compass,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/states";
import {
  CauseTag,
  CreatorBadges,
  CreatorChip,
  DaysLeft,
  EndorsementCount,
  FundingBar,
  RegionDots,
} from "./bits";
import { cn } from "@/lib/utils";
import { t } from "@/lib/strings";
import type { ProjectWithStats } from "@/types";

/** Directions that move on to the next card. Swiping down goes back instead. */
export type SwipeDir = "left" | "right" | "up";

interface CardHandle {
  swipe: (dir: SwipeDir) => void;
}

const THRESHOLD = 110;
const VELOCITY = 550;
/** Movement (px) below which a press counts as a tap, not a drag. */
const TAP_SLOP = 8;
const STORE_KEY = "aisff-deck-position";

const SwipeCard = forwardRef<
  CardHandle,
  {
    project: ProjectWithStats;
    isTop: boolean;
    canGoBack: boolean;
    onSwiped: (dir: SwipeDir) => void;
    onBack: () => void;
    onOpen: () => void;
    myRegion?: string;
  }
>(function SwipeCard({ project, isTop, canGoBack, onSwiped, onBack, onOpen, myRegion }, ref) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], reduce ? [0, 0] : [-14, 14]);
  const pledgeO = useTransform(x, [15, THRESHOLD], [0, 1]);
  const passO = useTransform(x, [-THRESHOLD, -15], [1, 0]);
  const nextO = useTransform(y, [-THRESHOLD, -15], [1, 0]);
  const backO = useTransform(y, [15, THRESHOLD], [0, canGoBack ? 1 : 0]);
  const flying = useRef(false);
  const press = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  const fly = useCallback(
    async (dir: SwipeDir) => {
      if (flying.current) return;
      flying.current = true;
      const w = typeof window !== "undefined" ? window.innerWidth : 800;
      const h = typeof window !== "undefined" ? window.innerHeight : 800;
      const opts = reduce
        ? { duration: 0.12 }
        : { type: "spring" as const, stiffness: 220, damping: 28, velocity: 800 };
      const tx = dir === "right" ? w * 1.1 : dir === "left" ? -w * 1.1 : x.get();
      const ty = dir === "up" ? -h : y.get() + 40;
      await Promise.all([animate(x, tx, opts), animate(y, ty, opts)]);
      onSwiped(dir);
    },
    [onSwiped, reduce, x, y],
  );

  useImperativeHandle(ref, () => ({ swipe: fly }), [fly]);

  const snapBack = () => {
    const spring = { type: "spring" as const, stiffness: 500, damping: 32 };
    animate(x, 0, spring);
    animate(y, 0, spring);
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const { offset, velocity } = info;
    const horizontal = Math.abs(offset.x) >= Math.abs(offset.y);
    if (horizontal && (offset.x > THRESHOLD || velocity.x > VELOCITY)) return void fly("right");
    if (horizontal && (offset.x < -THRESHOLD || velocity.x < -VELOCITY)) return void fly("left");
    if (!horizontal && (offset.y < -THRESHOLD || velocity.y < -VELOCITY)) return void fly("up");
    snapBack();
    if (!horizontal && canGoBack && (offset.y > THRESHOLD || velocity.y > VELOCITY)) onBack();
  };

  const s = project.stats;
  const needsMe = myRegion && !s.regions.includes(myRegion) && s.regionCount < 5;

  return (
    <motion.article
      aria-label={t.discover.openCard(project.title)}
      role={isTop ? "link" : undefined}
      tabIndex={isTop ? 0 : -1}
      style={{ x, y, rotate }}
      drag={isTop}
      dragElastic={0.9}
      dragMomentum={false}
      onPointerDown={(e) => {
        press.current = { x: e.clientX, y: e.clientY };
        dragged.current = false;
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) dragged.current = true;
      }}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={onDragEnd}
      onClick={() => {
        // A tap (not a drag) opens the full project page.
        if (isTop && !dragged.current && !flying.current) onOpen();
        press.current = null;
      }}
      onKeyDown={(e) => {
        if (isTop && e.key === "Enter") onOpen();
      }}
      whileDrag={{ cursor: "grabbing" }}
      className={cn(
        "absolute inset-0 touch-none select-none overflow-hidden rounded-[2rem] bg-navy shadow-lift outline-none focus-visible:ring-4 focus-visible:ring-primary/60",
        isTop ? "cursor-pointer active:cursor-grabbing" : "pointer-events-none",
      )}
    >
      <img
        src={project.coverImage}
        alt=""
        draggable={false}
        width={800}
        height={1008}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="bg-cover-fade absolute inset-0" />

      {/* Drag hints */}
      <motion.div
        style={{ opacity: pledgeO }}
        className="pointer-events-none absolute inset-0 bg-primary/35"
      >
        <span className="absolute left-6 top-8 -rotate-12 rounded-xl border-4 border-on-image px-3 py-1 font-display text-3xl font-extrabold text-on-image">
          {t.discover.hintPledge}
        </span>
      </motion.div>
      <motion.div
        style={{ opacity: passO }}
        className="pointer-events-none absolute inset-0 bg-overlay"
      >
        <span className="absolute right-6 top-8 rotate-12 rounded-xl border-4 border-on-image px-3 py-1 font-display text-3xl font-extrabold text-on-image">
          {t.discover.hintPass}
        </span>
      </motion.div>
      <motion.div
        style={{ opacity: nextO }}
        className="pointer-events-none absolute inset-0 bg-info/40"
      >
        <span className="absolute bottom-1/2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border-4 border-on-image px-3 py-1 font-display text-3xl font-extrabold text-on-image">
          <ChevronUp className="h-7 w-7" aria-hidden /> {t.discover.hintNext}
        </span>
      </motion.div>
      <motion.div
        style={{ opacity: backO }}
        className="pointer-events-none absolute inset-0 bg-navy/45"
      >
        <span className="absolute left-1/2 top-1/3 flex -translate-x-1/2 items-center gap-1 rounded-xl border-4 border-on-image px-3 py-1 font-display text-3xl font-extrabold text-on-image">
          <ChevronDown className="h-7 w-7" aria-hidden /> {t.discover.hintBack}
        </span>
      </motion.div>

      <div className="absolute left-4 right-4 top-4 flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {project.isDemo && <Badge variant="warning">{t.discover.demoBadge}</Badge>}
          <CauseTag cause={project.causeArea} onImage />
          {project.matchingPool?.active && <Badge variant="soft">{t.discover.matched}</Badge>}
          {needsMe && <Badge variant="glass">{t.discover.needsYourRegion}</Badge>}
        </div>
        <Link
          to="/project/$id"
          params={{ id: project.id }}
          tabIndex={-1}
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-overlay text-on-image backdrop-blur-md"
          onPointerDownCapture={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <Info className="h-5 w-5" />
        </Link>
      </div>

      <div className="absolute inset-x-0 bottom-0 space-y-3 p-5">
        <CreatorBadges badges={project.creator.badges} onImage max={2} />
        <div>
          <h2 className="font-display text-2xl font-bold leading-tight text-on-image sm:text-[1.7rem]">
            {project.title}
          </h2>
          <p className="mt-1.5 line-clamp-2 text-sm text-on-image/85 [@media(min-height:740px)]:line-clamp-3">
            {project.pitch}
          </p>
        </div>
        <FundingBar stats={s} target={project.target} onImage />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RegionDots count={s.regionCount} onImage />
          <DaysLeft days={s.daysLeft} onImage />
        </div>
        <div className="flex items-center justify-between border-t border-on-image/20 pt-3">
          <CreatorChip user={project.creator} onImage />
          <EndorsementCount count={project.endorsementCount} onImage />
        </div>
      </div>
    </motion.article>
  );
});

function loadPosition(key: string): number {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    const saved = raw ? (JSON.parse(raw) as { key: string; index: number }) : null;
    return saved && saved.key === key ? saved.index : 0;
  } catch {
    return 0;
  }
}

function savePosition(key: string, index: number) {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify({ key, index }));
  } catch {
    /* storage unavailable */
  }
}

export function SwipeDeck({
  projects,
  myRegion,
  onPledge,
  isSaved,
  onToggleSave,
  onAsk,
  paused,
}: {
  projects: ProjectWithStats[];
  myRegion?: string;
  onPledge: (p: ProjectWithStats) => void;
  isSaved: (p: ProjectWithStats) => boolean;
  onToggleSave: (p: ProjectWithStats, save: boolean) => void;
  onAsk: (p: ProjectWithStats) => void;
  /** Disable keyboard shortcuts (e.g. while a sheet is open) */
  paused?: boolean;
}) {
  const navigate = useNavigate();
  const idsKey = projects.map((p) => p.id).join(",");
  // Keep your place when you open a project and come back (same list only).
  const [index, setIndex] = useState(() => Math.min(loadPosition(idsKey), projects.length));
  const restoredFor = useRef(idsKey);
  const topRef = useRef<CardHandle>(null);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    if (restoredFor.current === idsKey) return;
    restoredFor.current = idsKey;
    setIndex(Math.min(loadPosition(idsKey), projects.length));
  }, [idsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Only save once this list's position has been restored, so we never overwrite it with 0.
    if (restoredFor.current === idsKey) savePosition(idsKey, index);
  }, [idsKey, index]);

  const top = projects[index];
  const canGoBack = index > 0;

  const handleSwiped = useCallback(
    (dir: SwipeDir) => {
      const p = projects[index];
      if (!p) return;
      setIndex((i) => i + 1);
      if (dir === "right") onPledge(p);
      setAnnounce(
        dir === "right"
          ? t.discover.pledge
          : dir === "up"
            ? t.discover.nextToast
            : t.discover.passedToast,
      );
    },
    [index, projects, onPledge],
  );

  const back = useCallback(() => {
    if (index === 0) return;
    setIndex((i) => Math.max(0, i - 1));
    setAnnounce(t.discover.backToast);
  }, [index]);

  const open = useCallback(
    (p: ProjectWithStats) => navigate({ to: "/project/$id", params: { id: p.id } }),
    [navigate],
  );

  const saved = top ? isSaved(top) : false;
  const toggleSave = useCallback(() => {
    if (top) onToggleSave(top, !isSaved(top));
  }, [top, isSaved, onToggleSave]);

  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable))
        return;
      if (document.querySelector("[role='dialog']")) return;
      if (e.key === "ArrowRight") topRef.current?.swipe("right");
      else if (e.key === "ArrowLeft") topRef.current?.swipe("left");
      else if (e.key === "ArrowUp") topRef.current?.swipe("up");
      else if (e.key === "ArrowDown" || e.key === "Backspace") back();
      else if (e.key.toLowerCase() === "s") toggleSave();
      else if (e.key === "Enter" && top && el === document.body) open(top);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, back, toggleSave, open, top]);

  const visible = projects.slice(index, index + 3);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center">
      <div className="relative h-[clamp(300px,calc(100dvh-23rem),620px)] w-full lg:h-[clamp(440px,calc(100dvh-16rem),640px)]">
        {visible.length === 0 ? (
          <EmptyState
            className="h-full justify-center"
            icon={<Compass className="h-6 w-6" />}
            title={t.discover.deckEmpty}
            body={t.discover.deckEmptyBody}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {canGoBack && (
                  <Button variant="outline" onClick={back}>
                    <Undo2 /> {t.discover.undo}
                  </Button>
                )}
                <Button variant="outline" onClick={() => setIndex(0)}>
                  <RotateCcw /> {t.discover.resetDeck}
                </Button>
              </div>
            }
          />
        ) : (
          [...visible].reverse().map((p) => {
            const depth = visible.indexOf(p);
            return (
              <motion.div
                key={p.id}
                className="absolute inset-0"
                initial={{ scale: 0.92, y: 24, opacity: 0 }}
                animate={{ scale: 1 - depth * 0.045, y: depth * 16, opacity: depth > 1 ? 0.6 : 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
                style={{ zIndex: 10 - depth }}
              >
                <SwipeCard
                  ref={depth === 0 ? topRef : undefined}
                  project={p}
                  isTop={depth === 0}
                  canGoBack={canGoBack}
                  onSwiped={handleSwiped}
                  onBack={back}
                  onOpen={() => open(p)}
                  myRegion={myRegion}
                />
              </motion.div>
            );
          })
        )}
      </div>

      <div
        className="mt-5 flex items-center justify-center gap-3 sm:mt-6 sm:gap-4"
        role="toolbar"
        aria-label="Swipe actions"
      >
        <Button
          variant="surface"
          size="icon"
          className="rounded-full"
          onClick={back}
          disabled={!canGoBack}
          aria-label={t.discover.undo}
        >
          <Undo2 />
        </Button>
        <Button
          variant="surface"
          size="iconLg"
          className="text-foreground"
          onClick={() => topRef.current?.swipe("left")}
          disabled={!top}
          aria-label={t.discover.pass}
        >
          <X />
        </Button>
        <Button
          variant="surface"
          size="icon"
          className="rounded-full"
          onClick={() => top && onAsk(top)}
          disabled={!top || !!top.isDemo}
          aria-label={t.discover.ask}
        >
          <HelpCircle />
        </Button>
        <Button
          variant="surface"
          size="iconLg"
          className="text-info"
          onClick={toggleSave}
          disabled={!top}
          aria-pressed={saved}
          aria-label={saved ? t.discover.unsave : t.discover.save}
        >
          {saved ? <BookmarkCheck /> : <Bookmark />}
        </Button>
        <Button
          variant="action"
          size="iconLg"
          className="h-16 w-16"
          onClick={() => topRef.current?.swipe("right")}
          disabled={!top}
          aria-label={t.discover.pledge}
        >
          <Heart className="fill-current" />
        </Button>
      </div>
      <p className="mt-4 hidden text-xs text-muted-foreground md:block">
        {t.discover.keyboardHint}
      </p>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
