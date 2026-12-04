import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addInterest, MAX_INTERESTS } from "@/lib/interests";
import { t } from "@/lib/strings";

/** Free-text interests shown as removable chips. */
export function InterestsEditor({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const full = value.length >= MAX_INTERESTS;

  const add = () => {
    const next = addInterest(value, draft);
    if (next !== value) onChange(next);
    setDraft("");
  };

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((i) => (
            <li
              key={i}
              className="inline-flex min-h-10 items-center gap-1 rounded-full border border-foreground bg-foreground pl-3.5 pr-1 text-sm font-medium text-background"
            >
              {i}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== i))}
                disabled={disabled}
                aria-label={t.profile.removeInterest(i)}
                className="grid h-8 w-8 place-items-center rounded-full hover:bg-background/20"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.profile.interestPlaceholder}
          aria-label={t.profile.interestPlaceholder}
          maxLength={40}
          disabled={disabled || full}
          className="h-11 flex-1 rounded-xl"
        />
        <Button
          type="submit"
          variant="outline"
          className="h-11 rounded-xl"
          disabled={disabled || full || draft.trim().length < 2}
        >
          <Plus className="h-4 w-4" aria-hidden /> {t.profile.addInterest}
        </Button>
      </form>
      {full && (
        <p className="text-xs text-muted-foreground">{t.profile.interestsFull(MAX_INTERESTS)}</p>
      )}
    </div>
  );
}
