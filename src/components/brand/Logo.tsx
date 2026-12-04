import { cn } from "@/lib/utils";
import { t } from "@/lib/strings";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("h-8 w-8", className)}>
      <rect width="32" height="32" rx="10" className="fill-primary" />
      <path
        d="M18.5 5.5 9.5 18h6l-2 8.5 9-12.5h-6l2-8.5Z"
        className="fill-primary-foreground"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-lg font-bold leading-none text-foreground">
          {t.app.name}
        </span>
      )}
    </span>
  );
}
