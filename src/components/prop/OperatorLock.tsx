/**
 * Getting in: the password, then a PIN pad.
 *
 * TWO SCREENS RATHER THAN ONE FORM, and the reason is the phone. Both factors
 * used to sit in one form as two 36px text inputs: that is two keyboard raises,
 * a keyboard covering the second field, and a submit button below the fold.
 *
 * The password wants a real keyboard and a password manager, so it keeps a text
 * input. A PIN wants neither — it wants big targets and no keyboard at all — so
 * it gets a pad, and the FOURTH DIGIT IS THE SUBMIT. A confirm tap after the
 * last digit is a step a phone keypad has never needed.
 *
 * The keypad sits at the BOTTOM of the screen. Laid out in reading order it
 * lands in the top third, which is the one part of a phone a thumb cannot
 * reach; the dots stay up where the eye is.
 *
 * WHAT DOES NOT CHANGE IS THE ANSWER. One message for a wrong password and a
 * wrong PIN alike — saying which half was right halves the work of guessing the
 * pair — so the pad returns to the password step on a refusal rather than
 * telling anybody the password was fine.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Delete } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminSignIn } from "@/services/admin/admin";

const PIN_LENGTH = 4;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function OperatorLock() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"password" | "pin">("password");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");

  const signIn = useMutation({
    mutationFn: (value: string) => adminSignIn({ data: { password, pin: value } }),
    onSuccess: (result) => {
      if (result === "ok") {
        setPassword("");
        setPin("");
        void queryClient.invalidateQueries({ queryKey: ["admin-status"] });
        return;
      }
      /*
        Back to the START on a refusal, both fields cleared. Leaving the
        password filled and only clearing the PIN would tell whoever is trying
        that the password half was accepted, which is exactly what the coarse
        message exists to withhold.
      */
      setPin("");
      setPassword("");
      setStep("password");
      toast.error(
        result === "not-configured" ? "No operator credential is set" : "That did not match",
      );
    },
    onError: () => {
      setPin("");
      toast.error("Could not reach the server");
    },
  });

  function press(digit: string) {
    if (signIn.isPending) return;
    const next = pin + digit;
    setPin(next);
    if (next.length >= PIN_LENGTH) signIn.mutate(next);
  }

  function onPasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (!password) return;
    setStep("pin");
  }

  if (step === "password") {
    return (
      <div className="mx-auto flex w-full max-w-sm flex-col">
        <p className="label-eyebrow">Restricted</p>
        <h1 className="display mt-1.5 text-3xl leading-tight text-foreground">Operator access</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
          Two factors. The password first, then a PIN — both are compared against values only this
          deployment holds.
        </p>

        <form onSubmit={onPasswordSubmit} className="mt-7 space-y-5">
          <div className="space-y-2">
            <label htmlFor="admin-password" className="text-sm font-medium text-foreground">
              Password
            </label>
            {/* 48px, not the app's 36px `h-9`: this is pressed with a thumb. */}
            <Input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
              className="h-12 rounded-xl text-base"
            />
          </div>
          <Button type="submit" className="h-12 w-full rounded-xl text-[15px]" disabled={!password}>
            Continue
          </Button>
        </form>

        <p className="mt-8 text-[11px] leading-relaxed text-muted-foreground">
          Being unlinked is not the security. Every handler behind this checks a sealed session, and
          the session can only be sealed by both factors.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
      <button
        type="button"
        onClick={() => {
          setPin("");
          setStep("password");
        }}
        className="focus-ring flex min-h-11 items-center gap-1.5 self-start rounded-sm text-[13px] text-muted-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Password
      </button>
      <h1 className="display mt-1 text-2xl text-foreground">Enter PIN</h1>

      <div className="mt-6 flex justify-center gap-3.5" role="status" aria-live="polite">
        <span className="sr-only">
          {pin.length} of {PIN_LENGTH} digits entered
        </span>
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <span
            key={index}
            aria-hidden
            className={cn(
              "spring-snappy size-3 rounded-full transition-[background-color,transform]",
              index < pin.length ? "scale-110 bg-primary" : "bg-input",
            )}
          />
        ))}
      </div>
      <p className="mt-3.5 text-center text-xs text-muted-foreground">
        {signIn.isPending ? "Checking…" : "Four digits unlocks."}
      </p>

      {/* The spacer is ABOVE the pad — see this file's header. */}
      <div className="min-h-3 flex-1" />

      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((key) => (
          <PinKey key={key} label={key} onPress={() => press(key)} disabled={signIn.isPending} />
        ))}
        <span />
        <PinKey label="0" onPress={() => press("0")} disabled={signIn.isPending} />
        <button
          type="button"
          aria-label="Delete"
          disabled={signIn.isPending || pin.length === 0}
          onClick={() => setPin(pin.slice(0, -1))}
          className="focus-ring spring-snappy flex h-16 items-center justify-center rounded-xl text-muted-foreground transition-transform active:scale-95 disabled:opacity-40"
        >
          <Delete className="size-6" aria-hidden />
        </button>
      </div>

      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        One message for a wrong password and a wrong PIN alike — saying which half was right halves
        the work of guessing the pair.
      </p>
    </div>
  );
}

function PinKey({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      className="focus-ring spring-snappy num h-16 rounded-xl border border-border-strong bg-gradient-to-b from-control to-control-edge text-[22px] text-foreground shadow-control transition-[box-shadow,transform] active:scale-[0.97] active:shadow-none disabled:opacity-50"
    >
      {label}
    </button>
  );
}
