import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth";
import { startConversation } from "@/services";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";

/** Opens a private chat with the project's creator. Hidden for demo projects and the creator. */
export function MessageCreatorButton({
  projectId,
  creatorId,
  isDemo,
  className,
  size = "lg",
}: {
  projectId: string;
  creatorId: string;
  isDemo?: boolean;
  className?: string;
  size?: "sm" | "lg";
}) {
  const auth = useAuth();
  const navigate = useNavigate();
  const start = useMutation({
    mutationFn: () => startConversation(projectId),
    onSuccess: (id) => navigate({ to: "/messages/$id", params: { id } }),
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });

  if (isDemo || auth.data?.userId === creatorId) return null;

  if (!auth.signedIn)
    return (
      <Button asChild variant="outline" size={size} className={cn("w-full", className)}>
        <Link to="/auth" search={{ next: `/project/${projectId}` }}>
          <MessageCircle className="h-5 w-5" aria-hidden /> {t.messages.signInToMessage}
        </Link>
      </Button>
    );

  return (
    <Button
      variant="outline"
      size={size}
      className={cn("w-full", className)}
      disabled={start.isPending}
      onClick={() => start.mutate()}
    >
      <MessageCircle className="h-5 w-5" aria-hidden /> {t.messages.messageCreator}
    </Button>
  );
}
