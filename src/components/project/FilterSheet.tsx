import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { t } from "@/lib/strings";
import { usd } from "@/lib/format";
import { BUDGET_MAX, BUDGET_MIN } from "@/lib/rules";
import { ALL_REGIONS } from "@/lib/regions";
import type { CauseArea, ProjectFilters, ProjectType } from "@/types";

const CAUSES = Object.keys(t.causeAreas) as CauseArea[];
const TYPES = Object.keys(t.projectTypes) as ProjectType[];

export function activeFilterCount(f: ProjectFilters) {
  return (
    (f.causeAreas?.length ? 1 : 0) +
    (f.types?.length ? 1 : 0) +
    (f.budgetMin != null || f.budgetMax != null ? 1 : 0) +
    (f.fundedMin ? 1 : 0) +
    (f.daysLeftMax != null ? 1 : 0) +
    (f.region ? 1 : 0) +
    (f.hasEndorsements ? 1 : 0)
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "min-h-10 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
        selected ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

export function FilterSheet({
  open,
  onOpenChange,
  value,
  onApply,
  extra,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  value: ProjectFilters;
  onApply: (f: ProjectFilters) => void;
  /** Settings that apply straight away (sort order, layout), shown above the filters. */
  extra?: React.ReactNode;
}) {
  const [f, setF] = useState<ProjectFilters>(value);
  useEffect(() => {
    if (open) setF(value);
  }, [open, value]);

  const toggle = <T,>(list: T[] | undefined, v: T) =>
    list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b p-5">
          <SheetTitle className="font-display text-xl">{t.filters.title}</SheetTitle>
        </SheetHeader>
        <div className="flex-1 space-y-7 overflow-y-auto p-5">
          {extra}
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">{t.filters.causeArea}</legend>
            <div className="flex flex-wrap gap-2">
              {CAUSES.map((c) => (
                <Chip
                  key={c}
                  selected={!!f.causeAreas?.includes(c)}
                  onClick={() => setF({ ...f, causeAreas: toggle(f.causeAreas, c) })}
                >
                  {t.causeAreas[c]}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">{t.filters.projectType}</legend>
            <div className="flex flex-wrap gap-2">
              {TYPES.map((c) => (
                <Chip
                  key={c}
                  selected={!!f.types?.includes(c)}
                  onClick={() => setF({ ...f, types: toggle(f.types, c) })}
                >
                  {t.projectTypes[c]}
                </Chip>
              ))}
            </div>
          </fieldset>
          <div>
            <div className="mb-3 flex justify-between text-sm">
              <span className="font-semibold">{t.filters.budget}</span>
              <span className="text-muted-foreground">
                {usd(f.budgetMin ?? BUDGET_MIN)} – {usd(f.budgetMax ?? BUDGET_MAX)}
              </span>
            </div>
            <Slider
              min={BUDGET_MIN}
              max={BUDGET_MAX}
              step={50}
              value={[f.budgetMin ?? BUDGET_MIN, f.budgetMax ?? BUDGET_MAX]}
              onValueChange={([a, b]) =>
                setF({
                  ...f,
                  budgetMin: a === BUDGET_MIN ? undefined : a,
                  budgetMax: b === BUDGET_MAX ? undefined : b,
                })
              }
              aria-label={t.filters.budget}
            />
          </div>
          <div>
            <div className="mb-3 flex justify-between text-sm">
              <span className="font-semibold">{t.filters.funded}</span>
              <span className="text-muted-foreground">{f.fundedMin ?? 0}%</span>
            </div>
            <Slider
              min={0}
              max={100}
              step={5}
              value={[f.fundedMin ?? 0]}
              onValueChange={([v]) => setF({ ...f, fundedMin: v || undefined })}
              aria-label={t.filters.funded}
            />
          </div>
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">{t.filters.daysLeft}</legend>
            <div className="flex flex-wrap gap-2">
              {[3, 7, 14, 30].map((d) => (
                <Chip
                  key={d}
                  selected={f.daysLeftMax === d}
                  onClick={() => setF({ ...f, daysLeftMax: f.daysLeftMax === d ? undefined : d })}
                >
                  {t.filters.days(d)}
                </Chip>
              ))}
            </div>
          </fieldset>
          <div className="space-y-2">
            <Label className="text-sm font-semibold">{t.filters.region}</Label>
            <Select
              value={f.region ?? "any"}
              onValueChange={(v) => setF({ ...f, region: v === "any" ? undefined : v })}
            >
              <SelectTrigger className="h-11 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t.filters.anyRegion}</SelectItem>
                {ALL_REGIONS.map((r) => (
                  <SelectItem key={r.code} value={r.code}>
                    {r.flag} {r.code.startsWith("US-") ? `${r.name}, US` : r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-2xl border p-4">
            <Label htmlFor="has-endorsements" className="text-sm font-semibold">
              {t.filters.hasEndorsements}
            </Label>
            <Switch
              id="has-endorsements"
              checked={!!f.hasEndorsements}
              onCheckedChange={(v) => setF({ ...f, hasEndorsements: v || undefined })}
            />
          </div>
        </div>
        <SheetFooter className="flex-row gap-2 border-t p-4">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => setF({ search: value.search })}
          >
            {t.filters.reset}
          </Button>
          <Button
            variant="action"
            className="flex-1"
            onClick={() => {
              onApply(f);
              onOpenChange(false);
            }}
          >
            {t.filters.apply}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
