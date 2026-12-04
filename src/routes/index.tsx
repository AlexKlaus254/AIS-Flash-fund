import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { burstConfetti } from "@/components/common/Confetti";
import { useAuth } from "@/hooks/auth";
import { PLEDGING_ENABLED } from "@/lib/launch";
import { matchesFavourites } from "@/lib/interests";
import { Search, SlidersHorizontal, LayoutList, Layers, Shuffle, Lightbulb } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { NotificationBell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { CardSkeleton, EmptyState } from "@/components/common/states";
import { SwipeDeck } from "@/components/project/SwipeDeck";
import { ProjectTile } from "@/components/project/ProjectTile";
import { FilterSheet, activeFilterCount } from "@/components/project/FilterSheet";
import { PledgeSheet } from "@/components/project/PledgeSheet";
import { AskSheet } from "@/components/project/AskSheet";
import {
  useCurrentUser,
  useInvalidateAll,
  useMyRegion,
  usePrefs,
  useProjects,
  useSavedIds,
  useToggleSave,
} from "@/hooks/queries";
import { fundRandomProjects } from "@/services";
import { regionFor } from "@/lib/rules";
import { usd } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { ProjectFilters, ProjectWithStats, SortKey } from "@/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Discover AI safety projects | AIS Flash Fund" },
      {
        name: "description",
        content:
          "Swipe through small AI safety projects and pledge from $10. Only charged if 5 backers from 5 countries back it.",
      },
      { property: "og:title", content: "Discover AI safety projects | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Swipe through small AI safety projects and pledge from $10.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Discover,
});

const SORTS = Object.keys(t.sort) as SortKey[];
type View = "deck" | "grid";
/** Remembers whether someone prefers swiping or scrolling. */
const VIEW_KEY = "aisff-discover-view";
/** Shared with the old swipe tip, so people who already saw that aren't shown this again. */
const INTRO_KEY = "aisff-swipe-tip-seen";

/** One-time, dismissible explanation for first-time visitors. */
function DiscoverIntro() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem(INTRO_KEY));
    } catch {
      setShow(false);
    }
  }, []);
  if (!show) return null;
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(INTRO_KEY, "1");
    } catch {
      /* storage unavailable */
    }
  };
  return (
    <div className="mx-auto mb-3 flex max-w-md items-center gap-3 rounded-2xl border bg-card py-2.5 pl-3.5 pr-1.5">
      <Lightbulb className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-muted-foreground">
        <span className="font-semibold text-foreground">{t.discoverIntro.title}</span>{" "}
        {t.discoverIntro.body}
      </p>
      <Button variant="ghost" size="sm" className="shrink-0" onClick={dismiss}>
        {t.discoverIntro.gotIt}
      </Button>
    </div>
  );
}

function Discover() {
  const navigate = useNavigate();
  const { data: prefs } = usePrefs();
  const { data: me } = useCurrentUser();
  const myRegion = useMyRegion();
  const [view, setView] = useState<View>("deck");
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "grid") setView("grid");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const [sort, setSort] = useState<SortKey>("ending_soon");
  const [filters, setFilters] = useState<ProjectFilters>({});
  const [search, setSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [pledgeFor, setPledgeFor] = useState<ProjectWithStats | null>(null);
  const [askFor, setAskFor] = useState<ProjectWithStats | null>(null);
  const [fundFiveOpen, setFundFiveOpen] = useState(false);
  const [fundAmount, setFundAmount] = useState(10);
  const toggleSave = useToggleSave();
  const { data: savedIds } = useSavedIds();
  const inv = useInvalidateAll();

  useEffect(() => {
    if (prefs && !prefs.onboarded) navigate({ to: "/welcome", replace: true });
  }, [prefs, navigate]);

  useEffect(() => {
    const id = setTimeout(() => setFilters((f) => ({ ...f, search: search || undefined })), 250);
    return () => clearTimeout(id);
  }, [search]);

  const { data, isLoading } = useProjects(filters, sort);

  // Favourite causes first in the deck (stable)
  const list = useMemo(() => {
    if (!data) return [];
    const fav = prefs?.causes ?? [];
    const own = prefs?.interests ?? [];
    const isFav = (p: (typeof data)[number]) =>
      matchesFavourites(p, fav, own, (c) => t.causeAreas[c]);
    const ordered =
      fav.length || own.length ? [...data.filter(isFav), ...data.filter((p) => !isFav(p))] : data;
    // Real projects always come before labelled demo projects.
    return [...ordered.filter((p) => !p.isDemo), ...ordered.filter((p) => p.isDemo)];
  }, [data, prefs?.causes, prefs?.interests]);
  const hasDemo = list.some((p) => p.isDemo);

  const auth = useAuth();
  const fundFive = useMutation({
    mutationFn: () => {
      const method = me?.country === "KE" ? "mpesa" : "card";
      return fundRandomProjects(
        fundAmount,
        method,
        me ? regionFor({ country: me.country, state: me.state, method }) : "KE",
        filters,
      );
    },
    onSuccess: (res) => {
      setFundFiveOpen(false);
      inv();
      if (res.length === 0) {
        toast.error(t.discover.fundFiveNone);
        return;
      }
      burstConfetti();
      toast.success(t.discover.fundFiveDoneN(res.length), {
        description: `${res.length} × ${usd(fundAmount)}`,
      });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  const filterCount = activeFilterCount(filters);

  const chooseView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* storage unavailable */
    }
  };
  // Swipe cards or a plain scrolling list; always one tap away next to Filters.
  const viewToggle = (
    <ToggleGroup
      type="single"
      value={view}
      onValueChange={(v) => v && chooseView(v as View)}
      className="h-12 shrink-0 gap-0.5 rounded-2xl bg-surface p-1"
    >
      {(
        [
          ["deck", Layers, t.discover.viewDeck],
          ["grid", LayoutList, t.discover.viewGrid],
        ] as const
      ).map(([v, Icon, label]) => (
        <ToggleGroupItem
          key={v}
          value={v}
          aria-label={label}
          title={label}
          className="h-10 min-w-10 gap-1.5 rounded-xl px-2.5 text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm"
        >
          <Icon className="h-5 w-5" />
          <span className="hidden text-sm font-medium sm:inline">{label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
  const sortAndView = (
    <div>
      <div>
        <p className="mb-3 text-sm font-semibold">{t.discover.sortBy}</p>
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger className="h-11 rounded-xl bg-card" aria-label={t.discover.sortBy}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s} value={s}>
                {t.sort[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
  const allDemo = list.length > 0 && list.every((p) => p.isDemo);
  const startFundFive = () => {
    if (!auth.signedIn) {
      navigate({ to: "/auth", search: { next: "/" } });
      return;
    }
    if (!auth.data?.phoneVerified) {
      toast.error(t.errors.phone_not_verified, { description: t.discover.verifyInProfile });
      return;
    }
    setFundFiveOpen(true);
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between px-4 pt-5 lg:hidden">
        <Logo />
        <NotificationBell />
      </div>
      <header className="space-y-3 px-4 pb-4 pt-4 sm:px-6 lg:px-10 lg:pt-10">
        <h1 className="hidden text-3xl font-bold lg:block">{t.discover.title}</h1>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.discover.searchPlaceholder}
              aria-label={t.discover.searchLabel}
              className="h-12 rounded-2xl bg-surface pl-11"
            />
          </div>
          <Button
            variant="surface"
            className="relative h-12 rounded-2xl px-4"
            onClick={() => setFilterOpen(true)}
            aria-label={t.discover.filters}
          >
            <SlidersHorizontal />
            <span className="hidden sm:inline">{t.discover.filters}</span>
            {filterCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">
                {filterCount}
              </span>
            )}
          </Button>
          {viewToggle}
        </div>
      </header>

      <div className="px-4 sm:px-6 lg:px-10">
        <DiscoverIntro />
        {allDemo ? (
          <p className="mx-auto mb-3 max-w-md rounded-2xl bg-warning-soft px-4 py-2 text-center text-xs leading-relaxed text-warning">
            {t.discoverIntro.allDemo}{" "}
            <Link to="/get-funding" className="font-semibold underline underline-offset-4">
              {t.discoverIntro.allDemoCta}
            </Link>
          </p>
        ) : (
          hasDemo && (
            <p className="mx-auto mb-3 max-w-md rounded-2xl bg-warning-soft px-4 py-2.5 text-center text-xs text-warning">
              {t.discover.demoNotice}
            </p>
          )
        )}
        {isLoading || !data ? (
          view === "deck" ? (
            <div className="mx-auto w-full max-w-md">
              <Skeleton className="h-[clamp(300px,calc(100dvh-23rem),620px)] lg:h-[clamp(440px,calc(100dvh-16rem),640px)] w-full rounded-[2rem]" />
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          )
        ) : list.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title={t.discover.noResults}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setFilters({});
                  setSearch("");
                }}
              >
                {t.discover.clearFilters}
              </Button>
            }
          />
        ) : view === "deck" ? (
          <SwipeDeck
            projects={list}
            myRegion={myRegion}
            paused={!!pledgeFor || !!askFor || filterOpen}
            onPledge={(p) => setPledgeFor(p)}
            isSaved={(p) => !!savedIds?.includes(p.id)}
            onToggleSave={(p, save) => {
              if (!auth.signedIn) {
                navigate({ to: "/auth", search: { next: "/" } });
                return;
              }
              toggleSave.mutate({ id: p.id, save });
              toast(save ? t.discover.savedToast : t.discover.unsavedToast, {
                description: p.title,
              });
            }}
            onAsk={(p) => setAskFor(p)}
          />
        ) : (
          <div className={cn("grid gap-5 sm:grid-cols-2 xl:grid-cols-3")}>
            {list.map((p) => (
              <ProjectTile key={p.id} project={p} myRegion={myRegion} />
            ))}
          </div>
        )}
        {PLEDGING_ENABLED && !allDemo && list.length > 0 && (
          <p className="mt-6 text-center">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={startFundFive}
            >
              <Shuffle /> {t.discover.fundFive}
            </Button>
          </p>
        )}
      </div>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        value={filters}
        onApply={(f) => setFilters({ ...f, search: filters.search })}
        extra={sortAndView}
      />
      <PledgeSheet
        project={pledgeFor}
        open={!!pledgeFor}
        onOpenChange={(o) => !o && setPledgeFor(null)}
      />
      <AskSheet project={askFor} open={!!askFor} onOpenChange={(o) => !o && setAskFor(null)} />

      <Dialog open={fundFiveOpen} onOpenChange={setFundFiveOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{t.discover.fundFiveTitle}</DialogTitle>
            <DialogDescription>{t.discover.fundFiveBody(usd(fundAmount))}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2" role="radiogroup" aria-label="Amount per project">
            {[10, 20, 50].map((v) => (
              <button
                key={v}
                role="radio"
                aria-checked={fundAmount === v}
                onClick={() => setFundAmount(v)}
                className={cn(
                  "h-12 flex-1 rounded-2xl border font-display text-lg font-bold",
                  fundAmount === v
                    ? "border-primary bg-primary-soft text-primary"
                    : "hover:bg-accent",
                )}
              >
                {usd(v)}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t.pledge.chargeNote}</p>
          <DialogFooter>
            <Button
              variant="action"
              size="lg"
              className="w-full"
              disabled={fundFive.isPending}
              onClick={() => fundFive.mutate()}
            >
              {fundFive.isPending ? t.common.loading : t.discover.fundFiveConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
