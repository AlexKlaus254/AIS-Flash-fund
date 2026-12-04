import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/states";
import { completeAuthRedirect } from "@/services";
import { t } from "@/lib/strings";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({
    meta: [{ title: "Signing in | AIS Flash Fund" }, { name: "robots", content: "noindex" }],
  }),
  component: AuthCallback,
});

function AuthCallback() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    completeAuthRedirect()
      .then(async ({ next }) => {
        await qc.invalidateQueries();
        navigate({ to: next, replace: true });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : t.common.error));
  }, [navigate, qc]);

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <EmptyState
          title={t.auth.failed}
          body={error}
          action={
            <Button asChild variant="action">
              <Link to="/auth">{t.auth.tryAgain}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div
      className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 text-muted-foreground"
      role="status"
    >
      <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
      {t.auth.finishing}
    </div>
  );
}
