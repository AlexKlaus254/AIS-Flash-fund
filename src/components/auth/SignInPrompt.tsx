import { Link } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/states";
import { t } from "@/lib/strings";

/** Shown in place of a private page when nobody is signed in. */
export function SignInPrompt({ next }: { next: string }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <EmptyState
        icon={<LockKeyhole className="h-6 w-6" />}
        title={t.auth.required}
        body={t.auth.requiredBody}
        action={
          <Button asChild variant="action">
            <Link to="/auth" search={{ next }}>
              {t.auth.signIn}
            </Link>
          </Button>
        }
      />
    </div>
  );
}
