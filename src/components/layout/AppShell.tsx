import type { ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  Compass,
  Bookmark,
  Plus,
  Rocket,
  UserRound,
  Bell,
  HelpCircle,
  Shield,
  LogIn,
  LogOut,
  MessageCircle,
  Info,
  Heart,
  FolderOpen,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { SignInPrompt } from "@/components/auth/SignInPrompt";
import { ListSkeleton } from "@/components/common/states";
import { useAuth, useSignOut } from "@/hooks/auth";
import { isPrivatePath } from "@/lib/access";
import { cn } from "@/lib/utils";
import { t } from "@/lib/strings";
import { useExperience, useNotifications, useUnreadMessages } from "@/hooks/queries";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Compass;
  /** Unread count shown as a badge. */
  badge?: number;
  /** The "start a project" action, drawn as a filled button in the mobile tab bar. */
  create?: boolean;
}

const I = {
  discover: { to: "/", label: t.nav.discover, icon: Compass },
  saved: { to: "/saved", label: t.nav.saved, icon: Bookmark },
  pledges: { to: "/activity", label: t.nav.activity, icon: Heart },
  projects: { to: "/creator", label: t.nav.creator, icon: FolderOpen },
  create: { to: "/create", label: t.nav.create, icon: Plus, create: true },
  messages: { to: "/messages", label: t.nav.messages, icon: MessageCircle },
  notifications: { to: "/notifications", label: t.nav.notifications, icon: Bell },
  profile: { to: "/profile", label: t.nav.profile, icon: UserRound },
  getFunding: { to: "/get-funding", label: t.nav.getFunding, icon: Rocket },
  about: { to: "/about", label: t.nav.about, icon: Info },
  help: { to: "/help", label: t.nav.help, icon: HelpCircle },
  admin: { to: "/admin", label: t.nav.admin, icon: Shield },
  signIn: { to: "/auth", label: t.nav.signIn, icon: LogIn },
} satisfies Record<string, NavItem>;

/**
 * Menus shaped around what each person came for (see useExperience). Signed-out visitors only
 * see the basics; admin tools only appear for admins.
 */
function useNav(unread: number, unreadMessages: number) {
  const x = useExperience();
  const messages = { ...I.messages, badge: unreadMessages };
  const notifications = { ...I.notifications, badge: unread };
  const admin = x.isAdmin ? [I.admin] : [];

  if (!x.signedIn)
    return {
      primary: [I.discover, I.getFunding, I.about] as NavItem[],
      secondary: [I.help] as NavItem[],
      tabs: [I.discover, I.getFunding, I.about, I.signIn] as NavItem[],
    };
  if (x.role === "backer")
    return {
      primary: [I.discover, I.saved, I.pledges, messages, notifications, I.profile] as NavItem[],
      secondary: [I.getFunding, I.about, I.help, ...admin] as NavItem[],
      tabs: [I.discover, I.saved, I.pledges, messages, I.profile] as NavItem[],
    };
  if (x.role === "creator")
    return {
      primary: [I.discover, I.projects, I.create, messages, notifications, I.profile] as NavItem[],
      secondary: [I.pledges, I.saved, I.about, I.help, ...admin] as NavItem[],
      tabs: [I.discover, I.projects, I.create, messages, I.profile] as NavItem[],
    };
  return {
    primary: [
      I.discover,
      I.saved,
      I.pledges,
      I.projects,
      I.create,
      messages,
      notifications,
      I.profile,
    ] as NavItem[],
    secondary: [I.about, I.help, ...admin] as NavItem[],
    tabs: [I.discover, I.pledges, I.create, I.projects, I.profile] as NavItem[],
  };
}

function AuthGate({ pathname, children }: { pathname: string; children: ReactNode }) {
  const auth = useAuth();
  if (!isPrivatePath(pathname)) return <>{children}</>;
  if (auth.isPending)
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <ListSkeleton rows={3} />
      </div>
    );
  if (!auth.signedIn) return <SignInPrompt next={pathname} />;
  return <>{children}</>;
}

function AccountBox() {
  const { data, signedIn } = useAuth();
  const signOut = useSignOut();
  if (!signedIn)
    return (
      <Link
        to="/auth"
        className="mb-3 flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-sidebar-foreground hover:bg-sidebar-accent"
      >
        <LogIn className="h-5 w-5" aria-hidden />
        {t.auth.signIn}
      </Link>
    );
  return (
    <div className="mb-3 flex items-center gap-2 px-3 text-xs text-muted-foreground">
      <span className="min-w-0 flex-1 truncate" title={data?.email ?? undefined}>
        {t.auth.signedInAs(data?.email ?? data?.phone ?? "")}
      </span>
      <button
        type="button"
        onClick={() => signOut.mutate()}
        className="grid h-9 w-9 place-items-center rounded-lg hover:bg-sidebar-accent"
        aria-label={t.auth.signOut}
        title={t.auth.signOut}
      >
        <LogOut className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function SidebarLink({ item, active, quiet }: { item: NavItem; active: boolean; quiet?: boolean }) {
  const { to, label, icon: Icon, badge } = item;
  return (
    <Link
      to={to}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
        quiet ? "h-9 text-[13px] text-muted-foreground" : "h-11 text-sm",
        active && "bg-sidebar-accent text-sidebar-foreground",
      )}
      aria-current={active ? "page" : undefined}
    >
      <Icon className={cn(quiet ? "h-4 w-4" : "h-5 w-5", active && "text-primary")} aria-hidden />
      <span className="flex-1">{label}</span>
      {!!badge && (
        <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
          {badge}
        </span>
      )}
    </Link>
  );
}

function useUnread() {
  const { data } = useNotifications();
  return data?.filter((n) => !n.read).length ?? 0;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const unread = useUnread();
  const unreadMessages = useUnreadMessages();
  const bare =
    pathname.startsWith("/onboarding") || pathname.startsWith("/auth") || pathname === "/welcome";
  // Exact section match, so "/create" isn't highlighted on "/creator".
  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
  const nav = useNav(unread, unreadMessages);

  if (bare) return <>{children}</>;

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only z-[60] rounded-lg bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t.app.skipToContent}
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r bg-sidebar px-4 py-6 lg:flex">
        <Link to="/" className="mb-8 px-2" aria-label={t.app.name}>
          <Logo />
        </Link>
        <nav aria-label={t.nav.mainNav} className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {nav.primary.map((item) => (
            <SidebarLink key={item.to} item={item} active={isActive(item.to)} />
          ))}
          <div className="my-3 border-t" />
          {nav.secondary.map((item) => (
            <SidebarLink key={item.to} item={item} active={isActive(item.to)} quiet />
          ))}
        </nav>
        <AccountBox />
        <div className="rounded-2xl border bg-card p-4 text-xs text-muted-foreground">
          <p className="mb-1 font-semibold text-foreground">{t.common.ruleShort}</p>
          {t.common.demoNote}
        </div>
        <p className="mt-3 flex gap-3 px-2 text-xs text-muted-foreground">
          <Link to="/terms" className="hover:text-foreground hover:underline">
            {t.nav.terms}
          </Link>
          <Link to="/privacy" className="hover:text-foreground hover:underline">
            {t.nav.privacy}
          </Link>
        </p>
      </aside>

      <main id="main" className="pb-28 lg:pb-10 lg:pl-64">
        <AuthGate pathname={pathname}>{children}</AuthGate>
      </main>

      {/* Mobile bottom tabs */}
      <nav
        aria-label={t.nav.mainNav}
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur-lg lg:hidden"
      >
        <ul
          className="mx-auto grid max-w-lg"
          style={{ gridTemplateColumns: `repeat(${nav.tabs.length}, minmax(0, 1fr))` }}
        >
          {nav.tabs.map(({ to, label, icon: Icon, create, badge }) => {
            const active = isActive(to);
            return (
              <li key={to}>
                <Link
                  to={to}
                  aria-current={active ? "page" : undefined}
                  className="relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium"
                >
                  {create ? (
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-action">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                  ) : (
                    <Icon
                      className={cn("h-6 w-6", active ? "text-primary" : "text-muted-foreground")}
                      aria-hidden
                    />
                  )}
                  {!!badge && (
                    <span className="absolute right-[calc(50%-1.1rem)] top-2.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background" />
                  )}
                  <span
                    className={cn(
                      "max-w-full truncate px-1",
                      create ? "sr-only" : active ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex items-start justify-between gap-4 px-4 pb-4 pt-6 sm:px-6 lg:px-10 lg:pt-10",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Mobile header icons: private messages and notifications, each with an unread dot. */
export function NotificationBell() {
  const unread = useUnread();
  const unreadMessages = useUnreadMessages();
  const { signedIn } = useAuth();
  if (!signedIn)
    return (
      <Link
        to="/auth"
        className="inline-flex h-11 items-center gap-2 rounded-xl border bg-card px-4 text-sm font-semibold lg:hidden"
      >
        <LogIn className="h-4 w-4" aria-hidden /> {t.nav.signIn}
      </Link>
    );
  return (
    <div className="flex gap-2 lg:hidden">
      {signedIn && (
        <Link
          to="/messages"
          className="relative grid h-11 w-11 place-items-center rounded-xl border bg-card"
          aria-label={`${t.nav.messages}${unreadMessages ? ` (${unreadMessages} unread)` : ""}`}
        >
          <MessageCircle className="h-5 w-5" aria-hidden />
          {unreadMessages > 0 && (
            <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" />
          )}
        </Link>
      )}
      <NotificationBellIcon unread={unread} />
    </div>
  );
}

function NotificationBellIcon({ unread }: { unread: number }) {
  return (
    <Link
      to="/notifications"
      className="relative grid h-11 w-11 place-items-center rounded-xl border bg-card lg:hidden"
      aria-label={`${t.nav.notifications}${unread ? ` (${unread} unread)` : ""}`}
    >
      <Bell className="h-5 w-5" aria-hidden />
      {unread > 0 && (
        <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" />
      )}
    </Link>
  );
}
