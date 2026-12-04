import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, BookOpen, Github, GraduationCap, Linkedin, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useInvalidateAll } from "@/hooks/queries";
import { AUTH_METHODS } from "@/lib/launch";
import { checkProfileLink } from "@/lib/link-sites";
import { t } from "@/lib/strings";
import {
  getLinkedProviders,
  linkProvider,
  unlinkProvider,
  updateCurrentUser,
  type OAuthProvider,
} from "@/services";
import type { LinkKind, User } from "@/types";

function GoogleMark() {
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

const PROVIDERS: { id: OAuthProvider; label: string; icon: () => ReactNode }[] = [
  { id: "github", label: "GitHub", icon: () => <Github className="h-5 w-5" aria-hidden /> },
  { id: "google", label: "Google", icon: GoogleMark },
];

const LINK_ICON: Record<LinkKind, typeof Github> = {
  github: Github,
  linkedin: Linkedin,
  lesswrong: BookOpen,
  alignmentForum: MessageSquare,
  scholar: GraduationCap,
};

/** Verified sign-in accounts (proven by signing in) and self-reported profile links. */
export function LinkedAccounts({ me }: { me: User }) {
  const qc = useQueryClient();
  const inv = useInvalidateAll();
  const providers = useQuery({ queryKey: ["linked-providers"], queryFn: getLinkedProviders });

  const link = useMutation({
    mutationFn: (p: OAuthProvider) => linkProvider(p, "/profile"),
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  const unlink = useMutation({
    mutationFn: unlinkProvider,
    onSuccess: () => {
      toast(t.profile.disconnected);
      void qc.invalidateQueries({ queryKey: ["linked-providers"] });
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  const githubVerified = Boolean(me.verifiedAccounts?.github);
  const kinds = (Object.keys(t.links) as LinkKind[]).filter(
    (k) => !(k === "github" && githubVerified),
  );
  const [draft, setDraft] = useState<Partial<Record<LinkKind, string>>>(me.links);
  useEffect(() => setDraft(me.links), [me.links]);

  const problems = kinds
    .map((k) => [k, checkProfileLink(k, draft[k] ?? "")] as const)
    .filter(([, r]) => r === "not_https" || r === "wrong_site" || r === "not_profile");
  const dirty = kinds.some((k) => (draft[k] ?? "").trim() !== (me.links[k] ?? ""));

  const save = useMutation({
    mutationFn: () => {
      const links: Partial<Record<LinkKind, string>> = {};
      for (const k of kinds) {
        const v = (draft[k] ?? "").trim();
        if (v) links[k] = v;
      }
      return updateCurrentUser({ links });
    },
    onSuccess: () => {
      toast.success(t.profile.linksSaved);
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{t.profile.verifiedTitle}</h3>
        <p className="text-xs text-muted-foreground">{t.profile.verifiedBody}</p>
        <ul className="divide-y rounded-2xl border bg-card">
          {PROVIDERS.map(({ id, label, icon: Icon }) => {
            const available = AUTH_METHODS.has(id);
            const linked = providers.data?.includes(id) ?? false;
            const detail =
              id === "github" && me.verifiedAccounts?.github
                ? `@${me.verifiedAccounts.github}`
                : null;
            return (
              <li key={id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <Icon />
                <span className="flex-1 text-sm font-medium">
                  {label}
                  {detail && <span className="ml-2 text-muted-foreground">{detail}</span>}
                </span>
                {linked ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
                      <BadgeCheck className="h-4 w-4" aria-hidden /> {t.profile.verified}
                    </span>
                    {(providers.data?.length ?? 0) > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={unlink.isPending}
                        onClick={() => unlink.mutate(id)}
                      >
                        {t.profile.disconnect}
                      </Button>
                    )}
                  </>
                ) : available ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={link.isPending || providers.isPending}
                    onClick={() => link.mutate(id)}
                  >
                    {t.profile.connect}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">{t.profile.linkingSoon}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!problems.length) save.mutate();
        }}
      >
        <div>
          <h3 className="text-sm font-semibold">{t.profile.linksTitle}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{t.profile.linksBody}</p>
        </div>
        <div className="space-y-3 rounded-2xl border bg-card p-4">
          {kinds.map((k) => {
            const Icon = LINK_ICON[k];
            const check = checkProfileLink(k, draft[k] ?? "");
            const msg =
              check === "not_https"
                ? t.errors.invalid_link
                : check === "wrong_site"
                  ? t.profile.linkWrongSite(t.links[k])
                  : check === "not_profile"
                    ? t.profile.linkNotProfile(t.links[k])
                    : null;
            return (
              <div key={k} className="space-y-1">
                <Label htmlFor={`link-${k}`} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden /> {t.links[k]}
                </Label>
                <Input
                  id={`link-${k}`}
                  type="url"
                  inputMode="url"
                  value={draft[k] ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                  placeholder={t.profile.linkPlaceholder(t.links[k])}
                  aria-invalid={!!msg}
                  aria-describedby={msg ? `link-${k}-err` : undefined}
                  className="h-11 rounded-xl"
                />
                {msg && (
                  <p id={`link-${k}-err`} className="text-xs font-medium text-warning">
                    {msg}
                  </p>
                )}
              </div>
            );
          })}
          <Button
            type="submit"
            variant="navy"
            disabled={!dirty || problems.length > 0 || save.isPending}
          >
            {t.profile.saveLinks}
          </Button>
        </div>
      </form>
    </div>
  );
}
