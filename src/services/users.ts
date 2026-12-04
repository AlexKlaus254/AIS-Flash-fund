import type { Tables } from "@/integrations/supabase/types";
import type { AppNotification, AppPrefs, NotificationPrefs, NotificationType, User } from "@/types";
import { check, currentUserId, requireUserId, sb, serviceError, unwrap } from "./db";
import { isSafeHttpsUrl, toNotification, toUser } from "./mappers";

export type { AppPrefs };

export async function getCurrentUser(): Promise<User> {
  const userId = await requireUserId();
  const { data, error } = await sb().from("profiles").select("*").eq("id", userId).maybeSingle();
  check(error);
  if (!data) throw serviceError("not_found");
  return toUser(data);
}

export async function updateCurrentUser(
  patch: Partial<Pick<User, "country" | "state" | "bio" | "links">>,
): Promise<User> {
  const userId = await requireUserId();
  const row: Partial<Pick<Tables<"profiles">, "country" | "state" | "bio" | "links">> = {};
  if (patch.country !== undefined) {
    row.country = patch.country ? patch.country.toUpperCase() : null;
    if (row.country !== "US") row.state = null;
  }
  if (patch.state !== undefined && row.state === undefined)
    row.state = patch.state ? patch.state.toUpperCase() : null;
  if (patch.bio !== undefined) row.bio = patch.bio;
  if (patch.links !== undefined) {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(patch.links)) {
      if (!v) continue;
      if (!isSafeHttpsUrl(v)) throw serviceError("invalid_link");
      clean[k] = v;
    }
    row.links = clean;
  }
  return toUser(
    unwrap(await sb().from("profiles").update(row).eq("id", userId).select("*").single()),
  );
}

// ---------- Display prefs: stored per user, mirrored locally so they apply before sign-in ----------

const PREFS_KEY = "aisff-prefs";
const DEFAULT_PREFS: AppPrefs = {
  onboarded: false,
  causes: [],
  interests: [],
  darkMode: false,
  reducedMotion: false,
};

function readLocalPrefs(): AppPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    return raw
      ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<AppPrefs>) }
      : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function writeLocalPrefs(prefs: AppPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage full / disabled */
  }
}

type PrefsRow = Tables<"user_prefs">;

const ROLES = ["backer", "creator", "both"] as const;
const toRole = (v: unknown): AppPrefs["role"] =>
  (ROLES as readonly unknown[]).includes(v) ? (v as AppPrefs["role"]) : undefined;

const toPrefs = (r: PrefsRow): AppPrefs => ({
  onboarded: r.onboarded,
  role: toRole(r.role),
  causes: r.causes,
  interests: r.interests ?? [],
  darkMode: r.dark_mode,
  reducedMotion: r.reduced_motion,
});

async function myPrefsRow(userId: string): Promise<PrefsRow | null> {
  const { data, error } = await sb()
    .from("user_prefs")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  check(error);
  return data;
}

export async function getPrefs(): Promise<AppPrefs> {
  const userId = await currentUserId();
  if (!userId) return readLocalPrefs();
  const row = await myPrefsRow(userId);
  if (!row) return readLocalPrefs();
  // Choices made before signing up (front page, interests) carry over to the new account.
  const local = readLocalPrefs();
  if (!row.onboarded && local.onboarded) {
    return updatePrefs({
      onboarded: true,
      role: local.role,
      causes: local.causes,
      interests: local.interests,
    });
  }
  const prefs = toPrefs(row);
  writeLocalPrefs(prefs);
  return prefs;
}

export async function updatePrefs(patch: Partial<AppPrefs>): Promise<AppPrefs> {
  const userId = await currentUserId();
  if (!userId) {
    const next = { ...readLocalPrefs(), ...patch };
    writeLocalPrefs(next);
    return next;
  }
  const row: Partial<
    Pick<PrefsRow, "onboarded" | "role" | "causes" | "interests" | "dark_mode" | "reduced_motion">
  > = {};
  if (patch.onboarded !== undefined) row.onboarded = patch.onboarded;
  if (patch.role !== undefined) row.role = patch.role ?? null;
  if (patch.causes !== undefined) row.causes = patch.causes;
  if (patch.interests !== undefined) row.interests = patch.interests;
  if (patch.darkMode !== undefined) row.dark_mode = patch.darkMode;
  if (patch.reducedMotion !== undefined) row.reduced_motion = patch.reducedMotion;
  const prefs = toPrefs(
    unwrap(await sb().from("user_prefs").update(row).eq("user_id", userId).select("*").single()),
  );
  writeLocalPrefs(prefs);
  return prefs;
}

// ---------- Notifications ----------

export async function getNotifications(): Promise<AppNotification[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const { data, error } = await sb()
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  check(error);
  return (data ?? []).map(toNotification);
}

export async function markAllNotificationsRead() {
  const userId = await requireUserId();
  const { error } = await sb()
    .from("notifications")
    .update({ read: true })
    .eq("user_id", userId)
    .eq("read", false);
  check(error);
}

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  pledge_update: true,
  project_funded: true,
  project_not_funded: true,
  new_question: true,
  creator_update: true,
  deadline_reminder: true,
  region_needed: false,
  new_message: true,
  merge_suggested: true,
  merge_update: true,
};

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const userId = await currentUserId();
  if (!userId) return { ...DEFAULT_NOTIFICATION_PREFS };
  const row = await myPrefsRow(userId);
  return {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...((row?.notification_prefs ?? {}) as Partial<NotificationPrefs>),
  };
}

export async function setNotificationPref(
  type: NotificationType,
  enabled: boolean,
): Promise<NotificationPrefs> {
  const userId = await requireUserId();
  const next = { ...(await getNotificationPrefs()), [type]: enabled };
  const { error } = await sb()
    .from("user_prefs")
    .update({ notification_prefs: next })
    .eq("user_id", userId);
  check(error);
  return next;
}
