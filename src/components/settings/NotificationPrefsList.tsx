import { useMutation } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { useInvalidateAll, useNotificationPrefs } from "@/hooks/queries";
import { setNotificationPref } from "@/services";
import { t } from "@/lib/strings";
import type { NotificationType } from "@/types";

export function NotificationPrefsList() {
  const { data: prefs } = useNotificationPrefs();
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: ({ type, on }: { type: NotificationType; on: boolean }) =>
      setNotificationPref(type, on),
    onSuccess: inv,
  });
  return (
    <ul className="divide-y rounded-2xl border bg-card">
      {(Object.keys(t.notificationTypes) as NotificationType[]).map((type) => (
        <li key={type} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
          <label htmlFor={`np-${type}`} className="text-sm font-medium">
            {t.notificationTypes[type]}
          </label>
          <Switch
            id={`np-${type}`}
            checked={!!prefs?.[type]}
            disabled={!prefs}
            onCheckedChange={(on) => m.mutate({ type, on })}
          />
        </li>
      ))}
    </ul>
  );
}
