import { useState } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { Eye, EyeOff, Github, Mail, MailCheck } from "lucide-react";
import { AUTH_METHODS, CONTACT_EMAIL } from "@/lib/launch";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useMutation } from "@tanstack/react-query";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/auth";
import {
  MIN_PASSWORD_LENGTH,
  safeNext,
  signInWithEmail,
  signInWithPassword,
  signInWithProvider,
  signUpWithPassword,
  type OAuthProvider,
} from "@/services";
import { t } from "@/lib/strings";

export const Route = createFileRoute("/auth/")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s["next"] === "string" ? s["next"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in | AIS Flash Fund" },
      { name: "description", content: "Sign in to back or create AI safety projects." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

function PasswordForm({
  next,
  onConfirmSent,
}: {
  next?: string;
  onConfirmSent: (email: string) => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  const submit = useMutation({
    mutationFn: async () => {
      if (mode === "signin") {
        await signInWithPassword(email, password);
        return "signed_in" as const;
      }
      return signUpWithPassword(email, password, next);
    },
    onSuccess: (result) => {
      if (result === "confirm_email") onConfirmSent(email.trim());
      else if (mode === "signup") toast.success(t.auth.welcome);
      // On sign-in the auth listener refreshes the session and this page redirects.
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  return (
    <form
      className="mt-8 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (email.trim() && password) submit.mutate();
      }}
    >
      <div className="grid grid-cols-2 rounded-xl bg-surface p-1" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "h-10 rounded-lg text-sm font-semibold transition-colors",
              mode === m ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m === "signin" ? t.auth.signInTab : t.auth.signUpTab}
          </button>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-email">{t.auth.emailLabel}</Label>
        <Input
          id="pw-email"
          type="email"
          autoComplete="email"
          required
          placeholder={t.auth.emailPlaceholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-12 rounded-xl"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-password">{t.auth.passwordLabel}</Label>
        <div className="relative">
          <Input
            id="pw-password"
            type={show ? "text" : "password"}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            required
            minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={mode === "signup" ? "pw-hint" : undefined}
            className="h-12 rounded-xl pr-12"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? t.auth.hidePassword : t.auth.showPassword}
            aria-pressed={show}
            className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
          >
            {show ? (
              <EyeOff className="h-5 w-5" aria-hidden />
            ) : (
              <Eye className="h-5 w-5" aria-hidden />
            )}
          </button>
        </div>
        {mode === "signup" && (
          <p id="pw-hint" className="text-xs text-muted-foreground">
            {t.auth.passwordNewHint(MIN_PASSWORD_LENGTH)}
          </p>
        )}
      </div>
      <Button
        type="submit"
        variant="action"
        size="lg"
        className="w-full"
        disabled={submit.isPending}
      >
        {submit.isPending
          ? t.auth.working
          : mode === "signin"
            ? t.auth.signInCta
            : t.auth.signUpCta}
      </Button>
      {mode === "signin" && CONTACT_EMAIL && (
        <p className="text-center text-xs text-muted-foreground">
          {t.auth.forgotPassword(CONTACT_EMAIL)}
        </p>
      )}
    </form>
  );
}

function AuthPage() {
  const { next } = Route.useSearch();
  const { signedIn } = useAuth();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [confirmTo, setConfirmTo] = useState<string | null>(null);
  const hasPassword = AUTH_METHODS.has("password");
  const hasLink = AUTH_METHODS.has("email");
  const hasOAuth = AUTH_METHODS.has("google") || AUTH_METHODS.has("github");

  const emailLink = useMutation({
    mutationFn: (address: string) => signInWithEmail(address, next),
    onSuccess: (_, address) => setSentTo(address),
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  const oauth = useMutation({
    mutationFn: (provider: OAuthProvider) => signInWithProvider(provider, next),
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  if (signedIn) return <Navigate to={safeNext(next)} replace />;

  return (
    <div className="mx-auto flex min-h-[80dvh] max-w-sm flex-col justify-center px-4 py-10">
      <Logo />
      <h1 className="mt-8 text-2xl font-bold">{t.auth.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t.auth.subtitle}</p>

      {sentTo || confirmTo ? (
        <div className="mt-8 rounded-3xl border bg-card p-6 text-center" role="status">
          <MailCheck className="mx-auto h-10 w-10 text-primary" aria-hidden />
          <h2 className="mt-3 font-semibold">{t.auth.checkEmail}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {sentTo ? t.auth.checkEmailBody(sentTo) : t.auth.confirmSentBody(confirmTo ?? "")}
          </p>
          <Button
            variant="ghost"
            className="mt-4"
            onClick={() => {
              setSentTo(null);
              setConfirmTo(null);
            }}
          >
            {t.auth.useDifferentEmail}
          </Button>
        </div>
      ) : (
        <>
          {hasPassword && <PasswordForm next={next} onConfirmSent={setConfirmTo} />}

          {hasPassword && hasLink && (
            <div className="my-6 flex items-center gap-3 text-xs uppercase text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t.auth.or}
              <span className="h-px flex-1 bg-border" />
            </div>
          )}

          {hasLink && (
            <form
              className={cn("space-y-3", !hasPassword && "mt-8")}
              onSubmit={(e) => {
                e.preventDefault();
                if (email.trim()) emailLink.mutate(email.trim());
              }}
            >
              <Label htmlFor="auth-email">{t.auth.emailLabel}</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                placeholder={t.auth.emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl"
              />
              <Button
                type="submit"
                variant="action"
                size="lg"
                className="w-full"
                disabled={emailLink.isPending}
              >
                <Mail className="h-5 w-5" aria-hidden />
                {emailLink.isPending ? t.auth.sending : t.auth.sendLink}
              </Button>
            </form>
          )}

          {(hasPassword || hasLink) && hasOAuth && (
            <div className="my-6 flex items-center gap-3 text-xs uppercase text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t.auth.or}
              <span className="h-px flex-1 bg-border" />
            </div>
          )}

          <div className={cn("space-y-3", !hasPassword && !hasLink && "mt-8")}>
            {AUTH_METHODS.has("google") && (
              <Button
                variant="outline"
                size="lg"
                className="w-full"
                disabled={oauth.isPending}
                onClick={() => oauth.mutate("google")}
              >
                <GoogleIcon />
                {t.auth.continueWith(t.auth.providers.google)}
              </Button>
            )}
            {AUTH_METHODS.has("github") && (
              <Button
                variant="outline"
                size="lg"
                className="w-full"
                disabled={oauth.isPending}
                onClick={() => oauth.mutate("github")}
              >
                <Github className="h-5 w-5" aria-hidden />
                {t.auth.continueWith(t.auth.providers.github)}
              </Button>
            )}
          </div>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            {t.auth.agree}{" "}
            <Link to="/terms" className="underline underline-offset-4">
              {t.nav.terms}
            </Link>{" "}
            &{" "}
            <Link to="/privacy" className="underline underline-offset-4">
              {t.nav.privacy}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
