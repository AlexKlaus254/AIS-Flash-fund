import { useState } from "react";
import { Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useConfirmPhoneVerification, useStartPhoneVerification } from "@/hooks/auth";
import { normalizePhone } from "@/services";
import { t } from "@/lib/strings";

/** Two-step SMS verification that attaches a phone number to the signed-in account. */
export function PhoneVerify({ onVerified }: { onVerified?: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const start = useStartPhoneVerification();
  const confirm = useConfirmPhoneVerification();
  const valid = normalizePhone(phone) !== null;

  const send = () =>
    start.mutate(phone, {
      onSuccess: () => {
        setSentTo(normalizePhone(phone));
        setCode("");
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
    });

  const verify = () =>
    confirm.mutate(
      { phone, code },
      {
        onSuccess: () => {
          toast.success(t.auth.phoneVerified);
          onVerified?.();
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : t.common.error),
      },
    );

  return (
    <div className="space-y-4 rounded-2xl border p-4">
      <div className="flex gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <Smartphone className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h3 className="font-semibold">{t.auth.phoneTitle}</h3>
          <p className="text-sm text-muted-foreground">{t.auth.phoneBody}</p>
        </div>
      </div>

      {sentTo ? (
        <div className="space-y-3">
          <Label htmlFor="phone-code">{t.auth.codeLabel}</Label>
          <p className="text-sm text-muted-foreground">{t.auth.codeSentTo(sentTo)}</p>
          <InputOTP
            id="phone-code"
            maxLength={6}
            value={code}
            onChange={setCode}
            inputMode="numeric"
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              {Array.from({ length: 6 }, (_, i) => (
                <InputOTPSlot key={i} index={i} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          <div className="flex gap-2">
            <Button
              variant="action"
              disabled={code.length !== 6 || confirm.isPending}
              onClick={verify}
            >
              {confirm.isPending ? t.common.loading : t.auth.verify}
            </Button>
            <Button variant="ghost" onClick={() => setSentTo(null)}>
              {t.auth.changeNumber}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="verify-phone">{t.auth.phoneLabel}</Label>
          <div className="flex gap-2">
            <Input
              id="verify-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t.auth.phonePlaceholder}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={phone !== "" && !valid}
              aria-describedby="verify-phone-hint"
              className="h-11 rounded-xl"
            />
            <Button disabled={!valid || start.isPending} onClick={send} className="h-11">
              {start.isPending ? t.common.loading : t.auth.sendCode}
            </Button>
          </div>
          <p id="verify-phone-hint" className="text-xs text-muted-foreground">
            {phone !== "" && !valid ? t.auth.invalidPhone : t.auth.phoneHint}
          </p>
        </div>
      )}
    </div>
  );
}
