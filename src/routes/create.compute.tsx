import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Cpu } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { createComputeRequest } from "@/services";
import { useInvalidateAll } from "@/hooks/queries";
import { t } from "@/lib/strings";
import { cn } from "@/lib/utils";
import type { GpuType } from "@/types";

export const Route = createFileRoute("/create/compute")({
  head: () => ({
    meta: [
      { title: "Request compute | AIS Flash Fund" },
      { name: "description", content: "Request donated GPU hours for an AI safety experiment." },
      { property: "og:title", content: "Request compute | AIS Flash Fund" },
      {
        property: "og:description",
        content: "Request donated GPU hours for an AI safety experiment.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ComputePage,
});

const GPUS: GpuType[] = ["H100 80GB", "A100 80GB", "A100 40GB", "L4", "RTX 4090"];

function ComputePage() {
  const [title, setTitle] = useState("");
  const [gpu, setGpu] = useState<GpuType>("A100 80GB");
  const [hours, setHours] = useState(100);
  const [days, setDays] = useState(14);
  const [purpose, setPurpose] = useState("");
  const navigate = useNavigate();
  const inv = useInvalidateAll();
  const m = useMutation({
    mutationFn: () =>
      createComputeRequest({ title, gpuType: gpu, gpuHours: hours, durationDays: days, purpose }),
    onSuccess: () => {
      toast.success(t.compute.submitted);
      inv();
      navigate({ to: "/creator" });
    },
  });
  const valid = title.trim().length >= 4 && purpose.trim().length >= 20;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={t.compute.title}
        subtitle={t.compute.subtitle}
        actions={
          <Button asChild variant="ghost" size="icon" aria-label={t.common.back}>
            <Link to="/create">
              <ArrowLeft />
            </Link>
          </Button>
        }
      />
      <form
        className="mx-4 space-y-6 rounded-3xl border bg-card p-5 sm:mx-6 sm:p-7 lg:mx-10"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) m.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="ct" className="font-semibold">
            {t.compute.projectTitle}
          </Label>
          <Input
            id="ct"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 rounded-xl"
          />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t.compute.gpuType}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup">
            {GPUS.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={gpu === g}
                onClick={() => setGpu(g)}
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-2xl border px-3 text-sm font-semibold",
                  gpu === g
                    ? "border-primary bg-primary-soft ring-1 ring-primary"
                    : "hover:bg-accent",
                )}
              >
                <Cpu className="h-4 w-4" aria-hidden /> {g}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <Label className="font-semibold">{t.compute.hours}</Label>
            <span className="font-semibold">{hours}</span>
          </div>
          <Slider
            min={10}
            max={2000}
            step={10}
            value={[hours]}
            onValueChange={([v]) => setHours(v ?? 10)}
            aria-label={t.compute.hours}
          />
        </div>
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <Label className="font-semibold">{t.compute.duration}</Label>
            <span className="font-semibold">{days}</span>
          </div>
          <Slider
            min={1}
            max={90}
            step={1}
            value={[days]}
            onValueChange={([v]) => setDays(v ?? 1)}
            aria-label={t.compute.duration}
          />
          <p className="text-xs text-muted-foreground">{t.compute.estimate(hours, days)}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cp" className="font-semibold">
            {t.compute.purpose}
          </Label>
          <Textarea
            id="cp"
            rows={5}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder={t.compute.purposePlaceholder}
            className="rounded-xl"
          />
        </div>
        <Button
          type="submit"
          variant="action"
          size="lg"
          className="w-full"
          disabled={!valid || m.isPending}
        >
          {t.compute.submit}
        </Button>
      </form>
    </div>
  );
}
