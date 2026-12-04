import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Search, AlertTriangle } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useInvalidateAll, useProjects } from "@/hooks/queries";
import { MERGE_BUDGET_LIMIT, MERGE_MAX_PROJECTS, suggestMerge } from "@/services";
import { usd } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { ProjectWithStats } from "@/types";

/** Lets someone who pledged suggest combining this project with similar ones. */
export function SuggestMergeSheet({
  project,
  open,
  onOpenChange,
}: {
  project: ProjectWithStats;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const inv = useInvalidateAll();
  const { data: all } = useProjects({}, "newest");
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (all ?? []).filter(
      (p) =>
        p.id !== project.id &&
        !p.isDemo &&
        p.stats.outcome === "active" &&
        (!q || [p.title, p.pitch, p.creator.name].some((s) => s.toLowerCase().includes(q))),
    );
  }, [all, project.id, search]);

  const chosen = (all ?? []).filter((p) => picked.includes(p.id));
  const total = project.target + chosen.reduce((s, p) => s + p.target, 0);
  const over = total > MERGE_BUDGET_LIMIT;
  const maxOthers = MERGE_MAX_PROJECTS - 1;
  const valid =
    picked.length >= 1 && !over && title.trim().length >= 3 && reason.trim().length >= 10;

  const send = useMutation({
    mutationFn: () => suggestMerge([project.id, ...picked], title, reason),
    onSuccess: () => {
      toast.success(t.combine.sent);
      setPicked([]);
      setTitle("");
      setReason("");
      onOpenChange(false);
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  const toggle = (id: string) =>
    setPicked((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : p.length < maxOthers ? [...p, id] : p,
    );

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[92dvh] max-w-lg">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display text-xl">{t.combine.sheetTitle}</DrawerTitle>
          <DrawerDescription>{t.combine.sheetBody}</DrawerDescription>
        </DrawerHeader>
        <form
          className="space-y-5 overflow-y-auto px-4 pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) send.mutate();
          }}
        >
          <div className="space-y-2">
            <Label>{t.combine.pickLabel}</Label>
            <p className="text-xs text-muted-foreground">{t.combine.pickHint(maxOthers)}</p>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.combine.searchPlaceholder}
                aria-label={t.combine.searchPlaceholder}
                className="h-11 rounded-xl pl-9"
              />
            </div>
            <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border p-1.5">
              {candidates.length === 0 ? (
                <li className="p-3 text-sm text-muted-foreground">{t.combine.noOthers}</li>
              ) : (
                candidates.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => toggle(p.id)}
                        aria-pressed={on}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-accent",
                          on && "bg-primary-soft",
                        )}
                      >
                        <img
                          src={p.coverImage}
                          alt=""
                          width={40}
                          height={40}
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{p.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {p.creator.name} · {usd(p.target)}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                            on && "border-primary bg-primary text-primary-foreground",
                          )}
                        >
                          {on && <Check className="h-4 w-4" aria-hidden />}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="merge-title">{t.combine.titleLabel}</Label>
            <Input
              id="merge-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.combine.titlePlaceholder}
              maxLength={120}
              className="h-11 rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="merge-reason">{t.combine.reasonLabel}</Label>
            <div className="flex flex-wrap gap-1.5">
              {t.combine.quickReasons.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason((x) => (x.trim() ? `${x.trim()} ${r}.` : `${r}.`))}
                  className="min-h-9 rounded-full border px-3 text-xs font-medium hover:bg-accent"
                >
                  {r}
                </button>
              ))}
            </div>
            <Textarea
              id="merge-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t.combine.reasonPlaceholder}
              rows={3}
              maxLength={1000}
              className="rounded-xl"
            />
          </div>

          <div
            className={cn(
              "flex items-center justify-between rounded-2xl p-3 text-sm",
              over ? "bg-warning-soft" : "bg-surface",
            )}
          >
            <span className="font-medium">{t.combine.combinedBudget}</span>
            <span className={cn("font-display text-lg font-bold", over && "text-warning")}>
              {usd(total)} / {usd(MERGE_BUDGET_LIMIT)}
            </span>
          </div>
          {over && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-warning">
              <AlertTriangle className="h-4 w-4" aria-hidden /> {t.combine.overLimit}
            </p>
          )}
          <p className="text-xs text-muted-foreground">{t.combine.whatHappens}</p>

          <Button
            type="submit"
            variant="action"
            size="lg"
            className="w-full"
            disabled={!valid || send.isPending}
          >
            {t.combine.send}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
