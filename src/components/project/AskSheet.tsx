import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Link } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { askQuestion } from "@/services";
import { useInvalidateAll } from "@/hooks/queries";
import { useAuth } from "@/hooks/auth";
import { t } from "@/lib/strings";

export function AskSheet({
  project,
  open,
  onOpenChange,
}: {
  project: { id: string; title: string } | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [text, setText] = useState("");
  const inv = useInvalidateAll();
  const { signedIn } = useAuth();
  const m = useMutation({
    mutationFn: () => askQuestion(project!.id, text.trim()),
    onSuccess: () => {
      toast.success(t.ask.success);
      setText("");
      onOpenChange(false);
      inv();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
  });
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display text-xl">{t.ask.title}</DrawerTitle>
          <DrawerDescription>{project?.title}</DrawerDescription>
        </DrawerHeader>
        {!signedIn ? (
          <div className="space-y-3 px-4 pb-6">
            <p className="text-sm text-muted-foreground">{t.ask.signInFirst}</p>
            <Button asChild variant="action" size="lg" className="w-full">
              <Link to="/auth" search={{ next: project ? `/project/${project.id}` : "/" }}>
                <LogIn className="h-5 w-5" aria-hidden /> {t.auth.signIn}
              </Link>
            </Button>
          </div>
        ) : (
          <form
            className="space-y-3 px-4 pb-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim().length >= 5) m.mutate();
            }}
          >
            <Label htmlFor="ask-text">{t.ask.label}</Label>
            <Textarea
              id="ask-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t.ask.placeholder}
              rows={4}
              maxLength={500}
              className="rounded-xl"
            />
            <p className="text-xs text-muted-foreground">{t.ask.public}</p>
            <Button
              type="submit"
              variant="action"
              size="lg"
              className="w-full"
              disabled={text.trim().length < 5 || m.isPending}
            >
              {t.ask.submit}
            </Button>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  );
}
