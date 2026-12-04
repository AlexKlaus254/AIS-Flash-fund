import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { burstConfetti } from "@/components/common/Confetti";
import {
  CreditCard,
  Smartphone,
  Apple,
  Wallet,
  ShieldCheck,
  MapPin,
  AlertTriangle,
  LogIn,
  Info,
  Clock,
  Gift,
} from "lucide-react";
import { PAYMENTS_LIVE, PLEDGING_ENABLED } from "@/lib/launch";
import { PhoneVerify } from "@/components/auth/PhoneVerify";
import { useAuth } from "@/hooks/auth";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { t } from "@/lib/strings";
import { usd, usdCents, pct } from "@/lib/format";
import { regionLabel } from "@/lib/regions";
import {
  MIN_PLEDGE,
  grossUpCharge,
  matchedAmount,
  regionFor,
  remainingDonorCap,
  validatePledgeAmount,
  wouldAddRegion,
} from "@/lib/rules";
import { useCreatePledge, useCurrentUser, useFees, useMyPledgedTotal } from "@/hooks/queries";
import type { PaymentMethod, ProjectWithStats } from "@/types";

const METHODS: { id: PaymentMethod; icon: typeof CreditCard }[] = [
  { id: "card", icon: CreditCard },
  { id: "mpesa", icon: Smartphone },
  { id: "apple_pay", icon: Apple },
  { id: "google_pay", icon: Wallet },
];

export function PledgeSheet({
  project,
  open,
  onOpenChange,
}: {
  project: ProjectWithStats | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: fees } = useFees();
  const { data: me } = useCurrentUser();
  const { data: already = 0 } = useMyPledgedTotal(open ? project?.id : undefined);
  const create = useCreatePledge();
  const auth = useAuth();
  const canPledge = auth.signedIn && !!auth.data?.phoneVerified;

  const [amount, setAmount] = useState(25);
  const [raw, setRaw] = useState("25");
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [phone, setPhone] = useState("");
  // M-Pesa counts as Kenya, so it's only offered to donors whose profile country is Kenya.
  const methods = METHODS.filter(({ id }) => id !== "mpesa" || me?.country === "KE");

  const cap = project ? remainingDonorCap(project.target, already) : 0;

  useEffect(() => {
    if (!open || !project) return;
    const start = Math.min(25, Math.max(MIN_PLEDGE, cap));
    setAmount(start);
    setRaw(String(start));
    setMethod(me?.country === "KE" ? "mpesa" : "card");
  }, [open, project?.id, cap, me?.country]); // eslint-disable-line react-hooks/exhaustive-deps

  const region = me ? regionFor({ country: me.country, state: me.state, method }) : "";
  const validation = project
    ? validatePledgeAmount(amount, project.target, already)
    : { ok: false as const, reason: "invalid" as const };
  const breakdown = useMemo(
    () => (fees ? grossUpCharge(amount || 0, method, fees) : null),
    [amount, method, fees],
  );
  const match = project ? matchedAmount(amount || 0, project.matchingPool) : 0;
  const addsRegion = project ? wouldAddRegion(project.stats.regions, region) : false;
  const closed = project?.stats.outcome !== "active" || !!project?.isDemo;

  const setBoth = (v: number) => {
    setAmount(v);
    setRaw(String(v));
  };

  const submit = () => {
    if (!project || !validation.ok) return;
    create.mutate(
      { projectId: project.id, amount, method, region },
      {
        onSuccess: () => {
          burstConfetti();
          toast.success(t.pledge.success, { description: t.pledge.successBody });
          onOpenChange(false);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
      },
    );
  };

  const error =
    !validation.ok && raw !== ""
      ? validation.reason === "below_min"
        ? t.pledge.belowMin(usd(MIN_PLEDGE))
        : validation.reason === "above_cap"
          ? t.pledge.aboveCap(usd(cap))
          : null
      : null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        {project && (
          <>
            <DrawerHeader className="text-left">
              <DrawerTitle className="font-display text-xl leading-tight">
                {t.pledge.title(project.title)}
              </DrawerTitle>
              <DrawerDescription>
                {t.pledge.amountHint(usd(MIN_PLEDGE), usd(remainingDonorCap(project.target, 0)))}
              </DrawerDescription>
            </DrawerHeader>
            <div className="space-y-6 overflow-y-auto px-4 pb-4">
              {project.isDemo ? (
                <div className="rounded-2xl bg-warning-soft p-4 text-sm">
                  <p className="font-semibold text-warning">{t.pledge.demoTitle}</p>
                  <p className="mt-0.5 text-muted-foreground">{t.pledge.demoBody}</p>
                </div>
              ) : closed ? (
                <p className="rounded-2xl bg-warning-soft p-4 text-sm text-warning">
                  {t.pledge.projectEnded}
                </p>
              ) : !PLEDGING_ENABLED ? (
                <div className="flex gap-3 rounded-2xl bg-info-soft p-4 text-sm">
                  <Clock className="h-5 w-5 shrink-0 text-info" aria-hidden />
                  <div>
                    <p className="font-semibold">{t.pledge.pausedTitle}</p>
                    <p className="mt-0.5 text-muted-foreground">{t.pledge.pausedBody}</p>
                  </div>
                </div>
              ) : !auth.signedIn ? (
                <Button asChild variant="action" size="lg" className="w-full">
                  <Link to="/auth" search={{ next: `/project/${project.id}` }}>
                    <LogIn className="h-5 w-5" aria-hidden />
                    {t.auth.signInToPledge}
                  </Link>
                </Button>
              ) : !auth.data?.phoneVerified ? (
                <PhoneVerify />
              ) : cap < MIN_PLEDGE ? (
                <p className="rounded-2xl bg-warning-soft p-4 text-sm text-warning">
                  {t.pledge.capReached}
                </p>
              ) : (
                <>
                  {!PAYMENTS_LIVE && (
                    <div className="flex gap-3 rounded-2xl border border-info/30 bg-info-soft p-4 text-sm">
                      <Info className="h-5 w-5 shrink-0 text-info" aria-hidden />
                      <div>
                        <p className="font-semibold">{t.pledge.notLiveTitle}</p>
                        <p className="mt-0.5 text-muted-foreground">{t.pledge.notLiveBody}</p>
                      </div>
                    </div>
                  )}
                  {/* Amount */}
                  <div className="space-y-4">
                    <Label htmlFor="pledge-amount" className="text-sm font-semibold">
                      {t.pledge.amount}
                    </Label>
                    <div className="flex items-center gap-3">
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-display text-3xl font-bold text-muted-foreground">
                          $
                        </span>
                        <Input
                          id="pledge-amount"
                          inputMode="decimal"
                          value={raw}
                          onChange={(e) => {
                            const v = e.target.value.replace(/[^\d.]/g, "");
                            setRaw(v);
                            setAmount(Number(v) || 0);
                          }}
                          aria-invalid={!!error}
                          aria-describedby="pledge-amount-help"
                          className="h-16 rounded-2xl pl-10 font-display text-3xl font-bold"
                        />
                      </div>
                      <AnimatePresence>
                        {match > 0 && (
                          <motion.span
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.6, opacity: 0 }}
                            className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-2 text-sm font-bold text-primary"
                          >
                            <Gift className="h-4 w-4" aria-hidden />
                            {t.pledge.matchedBadge}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <Slider
                      min={MIN_PLEDGE}
                      max={Math.max(cap, MIN_PLEDGE)}
                      step={1}
                      value={[Math.min(Math.max(amount, MIN_PLEDGE), cap)]}
                      onValueChange={([v]) => setBoth(v ?? MIN_PLEDGE)}
                      aria-label={t.pledge.amount}
                    />
                    <div className="flex flex-wrap gap-2">
                      {[10, 25, 50, 100]
                        .filter((v) => v <= cap)
                        .map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setBoth(v)}
                            className={cn(
                              "min-h-10 rounded-full border px-4 text-sm font-semibold",
                              amount === v
                                ? "border-foreground bg-foreground text-background"
                                : "hover:bg-accent",
                            )}
                          >
                            {usd(v)}
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() => setBoth(cap)}
                        className={cn(
                          "min-h-10 rounded-full border px-4 text-sm font-semibold",
                          amount === cap
                            ? "border-foreground bg-foreground text-background"
                            : "hover:bg-accent",
                        )}
                      >
                        Max {usd(cap)}
                      </button>
                    </div>
                    <div id="pledge-amount-help" aria-live="polite" className="space-y-1 text-sm">
                      {error && (
                        <p className="flex items-center gap-1.5 font-medium text-warning">
                          <AlertTriangle className="h-4 w-4" aria-hidden /> {error}
                        </p>
                      )}
                      {already > 0 && (
                        <p className="text-muted-foreground">
                          {t.pledge.alreadyPledged(usd(already))}
                        </p>
                      )}
                      {match > 0 && project.matchingPool && (
                        <p className="text-muted-foreground">
                          {t.pledge.matchedBody(project.matchingPool.name, usd(match))}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Method */}
                  <fieldset className="space-y-3">
                    <legend className="text-sm font-semibold">
                      {PAYMENTS_LIVE ? t.pledge.method : t.pledge.methodLater}
                    </legend>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup">
                      {methods.map(({ id, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={method === id}
                          onClick={() => setMethod(id)}
                          className={cn(
                            "flex min-h-14 items-center gap-3 rounded-2xl border p-3 text-left text-sm font-semibold transition-colors",
                            method === id
                              ? "border-primary bg-primary-soft ring-1 ring-primary"
                              : "hover:bg-accent",
                          )}
                        >
                          <Icon
                            className={cn(
                              "h-5 w-5",
                              method === id ? "text-primary" : "text-muted-foreground",
                            )}
                            aria-hidden
                          />
                          <span className="flex-1">{t.paymentMethods[id]}</span>
                          {fees && (
                            <span className="text-xs font-normal text-muted-foreground">
                              {pct(fees[id].pct)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    {!PAYMENTS_LIVE ? (
                      me?.country !== "KE" && (
                        <p className="text-xs text-muted-foreground">{t.pledge.mpesaKenyaOnly}</p>
                      )
                    ) : method === "mpesa" ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="mpesa-phone">{t.pledge.mpesaPhone}</Label>
                        <Input
                          id="mpesa-phone"
                          inputMode="tel"
                          placeholder="+254 7XX XXX XXX"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="h-11 rounded-xl"
                        />
                        <p className="text-xs text-muted-foreground">{t.pledge.mpesaPhoneHint}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">{t.pledge.paymentUiOnly}</p>
                    )}
                  </fieldset>

                  {/* Region */}
                  <div className="flex items-start gap-3 rounded-2xl bg-surface p-3 text-sm">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div>
                      <p>
                        <span className="font-semibold">{t.pledge.region}:</span>{" "}
                        {region && regionLabel(region)}
                      </p>
                      {method === "mpesa" && (
                        <p className="text-xs text-muted-foreground">{t.pledge.regionMpesa}</p>
                      )}
                      {addsRegion && (
                        <p className="mt-0.5 text-xs font-semibold text-primary">
                          {t.pledge.newRegion}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Breakdown */}
                  {breakdown && (
                    <div className="rounded-2xl border p-4">
                      <h3 className="mb-3 text-sm font-semibold">{t.pledge.breakdown}</h3>
                      <dl className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <dt className="text-muted-foreground">{t.pledge.toProject}</dt>
                          <dd className="tabular-nums">{usdCents(breakdown.pledge)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">
                            {t.pledge.processingFee(
                              t.paymentMethods[method],
                              `${pct(breakdown.pct)}${breakdown.fixed ? ` + ${usdCents(breakdown.fixed)}` : ""}`,
                            )}
                          </dt>
                          <dd className="tabular-nums">{usdCents(breakdown.fee)}</dd>
                        </div>
                        {match > 0 && (
                          <div className="flex justify-between text-primary">
                            <dt>{t.pledge.matchedBadge} (free)</dt>
                            <dd className="tabular-nums">+{usdCents(match)}</dd>
                          </div>
                        )}
                        <div className="flex justify-between border-t pt-2 text-base font-bold">
                          <dt>{PAYMENTS_LIVE ? t.pledge.youPay : t.pledge.estimatedTotal}</dt>
                          <dd className="tabular-nums">{usdCents(breakdown.charge)}</dd>
                        </div>
                      </dl>
                    </div>
                  )}

                  <div className="flex gap-3 rounded-2xl bg-info-soft p-4 text-sm">
                    <ShieldCheck className="h-5 w-5 shrink-0 text-info" aria-hidden />
                    <div>
                      <p className="font-semibold">{t.pledge.chargeNote}</p>
                      <p className="mt-0.5 text-muted-foreground">{t.pledge.chargeNoteDetail}</p>
                    </div>
                  </div>
                </>
              )}
            </div>
            {!closed && PLEDGING_ENABLED && canPledge && cap >= MIN_PLEDGE && (
              <div className="border-t p-4 pb-safe">
                <Button
                  variant="action"
                  size="lg"
                  className="w-full"
                  disabled={!validation.ok || create.isPending}
                  onClick={submit}
                >
                  {create.isPending
                    ? t.common.loading
                    : t.pledge.confirm(
                        PAYMENTS_LIVE && breakdown ? usdCents(breakdown.charge) : usd(amount),
                      )}
                </Button>
              </div>
            )}
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
