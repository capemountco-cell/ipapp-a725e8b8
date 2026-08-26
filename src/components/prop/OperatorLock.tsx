/**
 * Getting in — and, on a fresh deployment, setting the credential in the first
 * place.
 *
 * THE PANEL CLAIMS ITSELF NOW. It used to read two server secrets, so an
 * operator who had not set them met a screen naming `PROP_ADMIN_PASSWORD` and
 * `PROP_ADMIN_PIN` and telling them to go and add both, then publish. Nothing
 * else in prop asks that of anybody. The first person to open this page sets a
 * password and a PIN, and that pair is the operator from then on — the
 * bootstrap every self-hosted tool uses, and the one nobody has to be told
 * about.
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
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PinDots, PinPad } from "./PinPad";
import { Input } from "@/components/ui/input";
import { adminClaim, adminSignIn } from "@/services/admin/admin";
import {
  ADMIN_PASSWORD_MIN,
  ADMIN_PIN_LENGTH,
  CREDENTIAL_PROBLEM,
  readCredentialProblem,
} from "@/services/admin/credential";
import { relativeTime } from "@/services/display";

export function OperatorLock({
  claimed,
  claimedAt,
}: {
  claimed: boolean;
  claimedAt?: string | undefined;
}) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"password" | "pin">("password");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pin, setPin] = useState("");

  const settled = () => {
    setPassword("");
    setConfirm("");
    setPin("");
    void queryClient.invalidateQueries({ queryKey: ["admin-status"] });
  };

  /*
    Back to the START on a refusal, every field cleared. Leaving the password
    filled and only clearing the PIN would tell whoever is trying that the
    password half was accepted, which is exactly what the coarse message exists
    to withhold.
  */
  const refused = (message: string) => {
    setPin("");
    setPassword("");
    setConfirm("");
    setStep("password");
    toast.error(message);
  };

  const signIn = useMutation({
    mutationFn: (value: string) => adminSignIn({ data: { password, pin: value } }),
    onSuccess: (result) => {
      if (result === "ok") return settled();
      refused(
        result === "locked"
          ? "Too many attempts. Try again in a few minutes."
          : result === "unreachable"
            ? "Could not check that just now — try again in a moment"
            : "That did not match",
      );
    },
    onError: () => refused("Could not reach the server"),
  });

  const claim = useMutation({
    mutationFn: (value: string) => adminClaim({ data: { password, confirm, pin: value } }),
    onSuccess: (result) => {
      if (result === "ok") return settled();
      /*
        THE OPERATOR'S OWN SCREEN MAY BE SPECIFIC, and § What a reader is never
        told exempts it by name — this page exists to tell one person what is
        wrong. `failed` and `unreachable` read as one message to a visitor and
        are completely different to whoever has to fix it: one is prop throwing,
        the other is the database not answering. Collapsing them is what sent a
        whole investigation after a database that was working perfectly.
      */
      refused(
        result === "taken"
          ? "This panel has just been claimed by somebody else."
          : result === "invalid"
            ? "That password and PIN were refused."
            : result === "unreachable"
              ? "The database did not answer — try again in a moment."
              : "Setting the credential failed on Bird's side. The server log has the reason.",
      );
    },
    onError: () => refused("Could not reach the server"),
  });

  const pending = signIn.isPending || claim.isPending;

  /*
    THE FORM VALIDATES SO A READER GETS A USEFUL MESSAGE; the handler validates
    because it is reachable without the form. Neither is the security on its
    own — see `adminClaim`.
  */
  const problem = claimed ? undefined : readCredentialProblem({ password, confirm, pin: "0000" });
  // "0000" stands in for the PIN, which has not been entered on this step yet:
  // it is a weak PIN, so anything the check returns about it is discarded and
  // only the two password rules can reach the screen.
  const passwordProblem = problem === "weak-pin" || problem === "bad-pin" ? undefined : problem;

  /*
    THE FOURTH DIGIT IS THE SUBMIT, AND FOR A LONG TIME IT WAS NOT.
    `OperatorLock` held a `press` helper that did exactly this and passed
    `onChange={setPin}` to the pad, so the helper was never called: the pad
    filled four dots, the screen said "Four digits unlocks", and nothing
    happened. `/account`'s unlock pad had the same job and the working version
    of it — § One logo runner, not two, arriving at the two PIN screens. This is
    now the same shape that one uses.
  */
  function onPin(next: string) {
    if (pending) return;
    setPin(next);
    if (next.length !== ADMIN_PIN_LENGTH) return;

    if (claimed) {
      signIn.mutate(next);
      return;
    }
    // The PIN rules are only checkable once all four digits are in.
    const bad = readCredentialProblem({ password, confirm, pin: next });
    if (bad) {
      setPin("");
      toast.error(CREDENTIAL_PROBLEM[bad]);
      return;
    }
    claim.mutate(next);
  }

  function onPasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (passwordProblem) {
      toast.error(CREDENTIAL_PROBLEM[passwordProblem]);
      return;
    }
    setStep("pin");
  }

  if (step === "password") {
    return (
      <div className="mx-auto flex w-full max-w-sm flex-col">
        <p className="label-eyebrow">{claimed ? "Restricted" : "Unclaimed"}</p>
        <h1 className="display mt-1.5 text-3xl leading-tight text-foreground">
          {claimed ? "Operator access" : "Claim this panel"}
        </h1>
        <p className="mt-2.5 text-pretty text-sm leading-relaxed text-muted-foreground">
          {claimed ? (
            <>
              Two factors. The password first, then a PIN — both are compared against the credential
              this deployment holds.
            </>
          ) : (
            <>
              {/*
                SAID PLAINLY, BECAUSE IT IS TRUE AND IT IS URGENT. Anyone who
                reaches this address before the operator does can take the
                panel, which is what "first claim wins" means and what makes it
                need no configuration. Hiding that would be the one dishonest
                sentence on the screen.
              */}
              Nobody has set a credential here yet, so the first person to set one becomes the
              operator. Set it now — until you do, anyone who finds this address can.
            </>
          )}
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
              autoComplete={claimed ? "current-password" : "new-password"}
              autoFocus
              className="h-12 rounded-xl text-base"
            />
            {claimed ? null : (
              <p className="text-xs text-muted-foreground">
                At least {ADMIN_PASSWORD_MIN} characters.
              </p>
            )}
          </div>

          {/*
            THE PASSWORD IS REPEATED ON A CLAIM, AND THERE IS NO RESET BEHIND
            IT. prop holds no address to mail one to and this is not an account,
            so a password mistyped once here is a panel nobody can open again.
            The confirmation field is the only correction the design leaves
            available — the same argument § Accounts makes, with less recourse.
          */}
          {claimed ? null : (
            <div className="space-y-2">
              <label htmlFor="admin-confirm" className="text-sm font-medium text-foreground">
                Password again
              </label>
              <Input
                id="admin-confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                className="h-12 rounded-xl text-base"
              />
            </div>
          )}

          <Button
            type="submit"
            className="h-12 w-full rounded-xl text-[15px]"
            disabled={!password || (!claimed && !confirm)}
          >
            Continue
          </Button>
        </form>

        <p className="mt-8 text-pretty text-[11px] leading-relaxed text-muted-foreground">
          {claimed ? (
            <>
              Being unlinked is not the security. Every handler behind this checks a live session,
              and a session can only be started by both factors.
              {claimedAt ? ` Claimed ${relativeTime(claimedAt, new Date())}.` : null}
            </>
          ) : (
            <>
              Both factors are stored as one-way digests, so neither can be read back out — and
              there is no reset, because Bird holds no address to send one to.
            </>
          )}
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
      <h1 className="display mt-1 text-2xl text-foreground">
        {claimed ? "Enter PIN" : "Choose a PIN"}
      </h1>

      <PinDots value={pin} length={ADMIN_PIN_LENGTH} className="mt-6" />

      <p className="mt-3.5 text-center text-xs text-muted-foreground">
        {pending
          ? claimed
            ? "Checking…"
            : "Setting…"
          : claimed
            ? "Four digits unlocks."
            : "Four digits. Not a repeated digit or a run."}
      </p>

      {/* The spacer is ABOVE the pad — see this file's header. */}
      <div className="min-h-3 flex-1" />

      <PinPad value={pin} length={ADMIN_PIN_LENGTH} onChange={onPin} disabled={pending} />

      <p className="mt-4 text-pretty text-[11px] leading-relaxed text-muted-foreground">
        {claimed
          ? "One message for a wrong password and a wrong PIN alike — saying which half was right halves the work of guessing the pair."
          : "This pair is the operator credential from the moment it is set. Nothing else on this deployment changes."}
      </p>
    </div>
  );
}
