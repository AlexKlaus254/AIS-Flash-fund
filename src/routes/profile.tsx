import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Github,
  Linkedin,
  BookOpen,
  MessageSquare,
  GraduationCap,
  ChevronRight,
  HelpCircle,
  Shield,
  Bell,
  BadgeCheck,
  LogOut,
  FileText,
  Lock,
  MessageCircle,
  Combine,
  Rocket,
  Bookmark,
  Info,
  Heart,
  FolderOpen,
} from "lucide-react";
import { PhoneVerify } from "@/components/auth/PhoneVerify";
import { useAuth, useSignOut } from "@/hooks/auth";
import { PageHeader } from "@/components/layout/AppShell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Section } from "@/components/common/states";
import { CreatorBadges } from "@/components/project/bits";
import { NotificationPrefsList } from "@/components/settings/NotificationPrefsList";
import {
  useCurrentUser,
  useExperience,
  useInvalidateAll,
  useMyRegion,
  usePrefs,
  useUpdatePrefs,
} from "@/hooks/queries";
import { updateCurrentUser } from "@/services";
import { LinkedAccounts } from "@/components/settings/LinkedAccounts";
import { InterestsEditor } from "@/components/settings/InterestsEditor";
import { COUNTRIES, US_STATES, regionLabel } from "@/lib/regions";
import { initials } from "@/lib/format";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { CauseArea, LinkKind } from "@/types";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile & settings | AIS Flash Fund" },
      {
        name: "description",
        content: "Your region, appearance, notifications and linked accounts.",
      },
      { property: "og:title", content: "Profile & settings | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Your region, appearance, notifications and linked accounts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const LINK_ICON: Record<LinkKind, typeof Github> = {
  github: Github,
  linkedin: Linkedin,
  lesswrong: BookOpen,
  alignmentForum: MessageSquare,
  scholar: GraduationCap,
};

function ProfilePage() {
  const { data: me } = useCurrentUser();
  const region = useMyRegion();
  const { data: prefs } = usePrefs();
  const updatePrefs = useUpdatePrefs();
  const x = useExperience();
  const inv = useInvalidateAll();
  const navigate = useNavigate();
  const updateUser = useMutation({ mutationFn: updateCurrentUser, onSuccess: inv });

  const causes = Object.keys(t.causeAreas) as CauseArea[];
  const auth = useAuth();
  const signOut = useSignOut();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t.profile.title}
        actions={
          <Button variant="outline" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
            <LogOut className="h-4 w-4" aria-hidden />
            {t.auth.signOut}
          </Button>
        }
      />
      <div className="space-y-10 px-4 sm:px-6 lg:px-10">
        {me && (
          <div className="flex items-center gap-4 rounded-3xl border bg-card p-5">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="bg-primary text-xl font-bold text-primary-foreground">
                {initials(me.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-bold">{me.name}</p>
              <p className="text-sm text-muted-foreground">
                @{me.handle} · {region && regionLabel(region)}
              </p>
              <div className="mt-2">
                <CreatorBadges badges={me.badges} max={4} />
              </div>
            </div>
          </div>
        )}

        {auth.data && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t.auth.signedInAs(auth.data.email ?? auth.data.phone ?? "")}
            </p>
            {auth.data.phoneVerified ? (
              <p className="flex items-center gap-2 text-sm">
                <BadgeCheck className="h-5 w-5 text-success" aria-hidden />
                <span className="font-semibold">{t.auth.phoneStatus}:</span> +{auth.data.phone}
              </p>
            ) : (
              <PhoneVerify />
            )}
          </div>
        )}

        <nav aria-label="Shortcuts" className="divide-y rounded-2xl border bg-card lg:hidden">
          {[
            { to: "/messages" as const, label: t.nav.messages, icon: MessageCircle },
            { to: "/notifications" as const, label: t.nav.notifications, icon: Bell },
            ...(x.creates
              ? [
                  { to: "/creator" as const, label: t.nav.creator, icon: FolderOpen },
                  { to: "/combine" as const, label: t.nav.combine, icon: Combine },
                ]
              : [{ to: "/get-funding" as const, label: t.nav.getFunding, icon: Rocket }]),
            ...(x.role === "creator"
              ? [
                  { to: "/activity" as const, label: t.nav.activity, icon: Heart },
                  { to: "/saved" as const, label: t.nav.saved, icon: Bookmark },
                ]
              : []),
            { to: "/about" as const, label: t.nav.about, icon: Info },
            { to: "/help" as const, label: t.nav.help, icon: HelpCircle },
            ...(x.isAdmin ? [{ to: "/admin" as const, label: t.nav.admin, icon: Shield }] : []),
            { to: "/terms" as const, label: t.nav.terms, icon: FileText },
            { to: "/privacy" as const, label: t.nav.privacy, icon: Lock },
          ].map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-14 items-center gap-3 px-4 text-sm font-medium hover:bg-accent"
            >
              <Icon className="h-5 w-5 text-muted-foreground" aria-hidden />
              <span className="flex-1">{label}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </nav>

        <Section title={t.roleSetting.title}>
          <p className="-mt-1 mb-3 text-sm text-muted-foreground">{t.roleSetting.body}</p>
          <div
            role="radiogroup"
            aria-label={t.roleSetting.title}
            className="grid grid-cols-3 gap-2 rounded-2xl border bg-card p-1.5"
          >
            {(["backer", "creator", "both"] as const).map((r) => {
              const on = (prefs?.role ?? x.role) === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => updatePrefs.mutate({ role: r })}
                  className={cn(
                    "min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors",
                    on ? "bg-foreground text-background" : "text-muted-foreground hover:bg-accent",
                  )}
                >
                  {t.roleSetting.options[r]}
                </button>
              );
            })}
          </div>
        </Section>

        <Section title={t.profile.appearance}>
          <div className="divide-y rounded-2xl border bg-card">
            <div className="flex min-h-14 items-center justify-between px-4">
              <Label htmlFor="dark">{t.profile.darkMode}</Label>
              <Switch
                id="dark"
                checked={!!prefs?.darkMode}
                onCheckedChange={(v) => updatePrefs.mutate({ darkMode: v })}
              />
            </div>
            <div className="flex min-h-14 items-center justify-between px-4">
              <Label htmlFor="rm">{t.profile.reducedMotion}</Label>
              <Switch
                id="rm"
                checked={!!prefs?.reducedMotion}
                onCheckedChange={(v) => updatePrefs.mutate({ reducedMotion: v })}
              />
            </div>
          </div>
        </Section>

        {me && (
          <Section title={t.profile.region}>
            <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.profile.country}</Label>
                <Select
                  value={me.country}
                  onValueChange={(v) =>
                    updateUser.mutate({ country: v, state: v === "US" ? "CA" : undefined })
                  }
                >
                  <SelectTrigger className="h-11 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {me.country === "US" && (
                <div className="space-y-1.5">
                  <Label>{t.profile.state}</Label>
                  <Select
                    value={me.state ?? "CA"}
                    onValueChange={(v) => updateUser.mutate({ country: "US", state: v })}
                  >
                    <SelectTrigger className="h-11 rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {US_STATES.map((s) => (
                        <SelectItem key={s.code} value={s.code.slice(3)}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <p className="text-xs text-muted-foreground sm:col-span-2">{t.pledge.regionMpesa}</p>
            </div>
          </Section>
        )}

        <Section title={t.profile.causes}>
          <div className="flex flex-wrap gap-2">
            {causes.map((c) => {
              const on = !!prefs?.causes.includes(c);
              return (
                <button
                  key={c}
                  aria-pressed={on}
                  onClick={() =>
                    prefs &&
                    updatePrefs.mutate({
                      causes: on ? prefs.causes.filter((x) => x !== c) : [...prefs.causes, c],
                    })
                  }
                  className={cn(
                    "min-h-10 rounded-full border px-3.5 text-sm font-medium",
                    on
                      ? "border-foreground bg-foreground text-background"
                      : "bg-card hover:bg-accent",
                  )}
                >
                  {t.causeAreas[c]}
                </button>
              );
            })}
          </div>
          <div className="mt-6 space-y-2">
            <h3 className="text-sm font-semibold">{t.profile.interestsTitle}</h3>
            <p className="text-xs text-muted-foreground">{t.profile.interestsBody}</p>
            <InterestsEditor
              value={prefs?.interests ?? []}
              disabled={!prefs || updatePrefs.isPending}
              onChange={(interests) => updatePrefs.mutate({ interests })}
            />
          </div>
        </Section>

        {me && (
          <Section title={t.profile.linkedAccounts}>
            <LinkedAccounts me={me} />
          </Section>
        )}

        <Section title={t.profile.notificationPrefs}>
          <NotificationPrefsList />
        </Section>

        <div className="pb-6">
          <Button
            variant="outline"
            onClick={() =>
              updatePrefs.mutate(
                { onboarded: false },
                { onSuccess: () => navigate({ to: "/onboarding" }) },
              )
            }
          >
            {t.profile.resetOnboarding}
          </Button>
        </div>
      </div>
    </div>
  );
}
