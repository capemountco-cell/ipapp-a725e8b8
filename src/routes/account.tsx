import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { PendingBar, SegmentedControl } from "@/components/prop/primitives";
import { PinDots, PinPad } from "@/components/prop/PinPad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccount } from "@/hooks/use-account";
import {
  enablePin,
  hasPin,
  pinLockedUsername,
  signIn,
  signOut,
  signUp,
  unlockWithPin,
} from "@/services/account/account";

import { PASSWORD_MIN, PIN_LENGTH, isValidPin, isWeakPin } from "@/services/account/identity";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Account — prop" },
      {
        name: "description",
        content: "Sign in to keep saved research on your account rather than in one browser.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AccountPage,
});

type Mode = "login" | "signup";

/**
 * A password field that can be READ BACK.
 *
 * There is no reset here, so a password typed wrong on a phone keyboard is an
 * account somebody has locked themselves out of before they ever reached it.
 * The eye is not a convenience on this form; it is the only correction the
 * design leaves available.
 *
 * `aria-pressed` rather than a changing label, so a screen reader hears the
 * state of one control instead of two controls that swap places.
 */
function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  autoComplete: string;
}) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;

  return (
    <label className="relative block">
      <span className="sr-only">{placeholder}</span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="h-14 rounded-full pl-5 pr-14 text-base"
      />
      <button
        type="button"
        onClick={() => setShown((on) => !on)}
        aria-label={`Show ${placeholder.toLowerCase()}`}
        aria-pressed={shown}
        className="focus-ring absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-full text-muted-foreground"
      >
        <Icon className="size-5" aria-hidden />
      </button>
    </label>
  );
}

function AccountPage() {
  const navigate = useNavigate();
  const { account, loading, configured, recheck } = useAccount();

  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  // Only meaningful before hydration completes, so read it once mounted.
  const [locked, setLocked] = useState<string | undefined>(undefined);
  useEffect(() => setLocked(hasPin() ? pinLockedUsername() : undefined), []);

  /*
    THE REFUSAL WAITS FOR AN ANSWER, and until this it never did.

    `isAccountsConfigured()` reads build-time `VITE_` values, so on a host that
    supplies configuration as runtime secrets it is false on a project that is
    configured and working. This screen printed "Accounts are not configured
    here" from it — synchronously, before anything had been asked — which is
    § Live sources rule 6 broken at the one screen where being wrong tells
    somebody the product simply does not have the feature.

    Three outcomes now, and the middle one is the fix: say nothing while the
    answer is outstanding, distinguish "this deployment has none" from "prop
    could not find out", and offer the second a way to ask again.
  */
  if (configured === "checking") {
    return (
      <AppShell chrome="minimal">
        <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-4 text-center">
          <h1 className="sr-only">Account</h1>
          <PendingBar label="Checking whether accounts are available here…" />
        </div>
      </AppShell>
    );
  }

  if (configured === "unreachable") {
    return (
      <AppShell chrome="minimal">
        <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-3 text-center">
          <h1 className="display text-xl text-foreground">
            prop could not check whether accounts are available
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            That request did not complete, so this is a gap rather than an answer — accounts may
            well be configured here. Search, research and profiles are unaffected.
          </p>
          <Button size="sm" variant="outline" className="mt-1" onClick={recheck}>
            Try again
          </Button>
        </div>
      </AppShell>
    );
  }

  if (configured === "absent") {
    return (
      <AppShell chrome="minimal">
        <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-3 text-center">
          <h1 className="display text-xl text-foreground">Accounts are unavailable</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Signing in is not available just now, so saved research stays in this browser.
            Everything else — search, research and profiles — works exactly the same. Try again
            later.
          </p>
        </div>
      </AppShell>
    );
  }

  /*
    ONE MORE WAIT, FOR A DIFFERENT QUESTION. `configured` says whether there is
    an account service; `loading` says whether prop has read the session yet.
    Rendering the sign-in form during the second is a form that appears and
    then vanishes under somebody already signed in.
  */
  if (loading) {
    return (
      <AppShell chrome="minimal">
        <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-4 text-center">
          <h1 className="sr-only">Account</h1>
          <PendingBar label="Reading your session…" />
        </div>
      </AppShell>
    );
  }

  /* ---------- signed in ---------- */

  if (account) {
    const armPin = async () => {
      if (!isValidPin(pin)) return;
      if (isWeakPin(pin)) {
        toast.error("Choose a less predictable PIN", {
          description: "Repeated digits and straight runs are the first things anyone tries.",
        });
        return;
      }
      setBusy(true);
      const result = await enablePin(pin);
      setBusy(false);
      setPin("");
      if (result.ok) {
        toast.success("PIN set for this device", {
          description: "Your PIN never leaves this device — it unlocks the session stored here.",
        });
        setLocked(account.username);
      } else toast.error(result.message ?? "Could not set that PIN");
    };

    return (
      <AppShell>
        <div className="mx-auto w-full max-w-sm">
          <h1 className="display text-2xl text-foreground sm:text-3xl">Account</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{account.username}</span>.
            Saved profiles follow this account; share links and research jobs stay in this browser.
          </p>

          <div className="mt-6 rounded-lg border border-border bg-card p-4 shadow-panel">
            <h2 className="text-sm font-semibold text-foreground">
              {locked ? "PIN is set on this device" : "Set a PIN for this device"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              A PIN unlocks the session already stored in this browser. It is never sent anywhere,
              so there is no PIN on any server to be stolen — and it protects nothing if you sign
              out.
            </p>

            {locked ? null : (
              <div className="mt-4">
                <PinDots value={pin} length={PIN_LENGTH} className="mb-4" />
                <PinPad value={pin} length={PIN_LENGTH} onChange={setPin} disabled={busy} />
                <Button
                  className="mt-5 h-12 w-full rounded-full"
                  disabled={!isValidPin(pin) || busy}
                  onClick={() => void armPin()}
                >
                  Set PIN
                </Button>
              </div>
            )}
          </div>

          <Button
            variant="outline"
            className="mt-4 w-full"
            onClick={() => {
              void signOut().then(() => {
                setLocked(undefined);
                toast("Signed out");
              });
            }}
          >
            Sign out
          </Button>
        </div>
      </AppShell>
    );
  }

  /* ---------- one screen: log in, unlock, or sign up ---------- */

  /*
    THE PIN LIVES ON THE LOGIN SCREEN, NOT ON ONE OF ITS OWN.

    It used to be a separate route-level branch that REPLACED the password
    form, with a "use a password instead" link to get back. Two screens for one
    question — how do you want to get in — and the second one hid the answer
    most people would give on a device they had not used before.

    They are the same screen now: username, password, and the pad underneath
    when this device actually has a sealed session to open. The password path
    submits on the button, the PIN path submits on its final digit, and neither
    one hides the other.

    THE PAD APPEARS ONLY WHEN IT CAN DO SOMETHING. A PIN here unseals a refresh
    token stored in THIS browser — on a fresh device there is nothing to
    unseal — so rendering the pad unconditionally would be a control that
    cannot work, which is the same failure as a search that never ran.
  */
  const canUnlock = mode === "login" && locked !== undefined;

  const tryUnlock = async (candidate: string) => {
    setBusy(true);
    const result = await unlockWithPin(candidate);
    setBusy(false);
    setPin("");
    if (result.ok) {
      toast.success(`Welcome back, ${result.account.username}`);
      void navigate({ to: "/saved" });
      return;
    }
    toast.error(result.message);
    // A rejected refresh token clears the vault, so re-read rather than leaving
    // a pad on screen that can no longer open anything.
    setLocked(hasPin() ? pinLockedUsername() : undefined);
  };

  const mismatch = mode === "signup" && confirm.length > 0 && confirm !== password;
  const canSubmit =
    !busy &&
    username.trim().length > 0 &&
    password.length > 0 &&
    (mode === "login" || (password.length >= PASSWORD_MIN && confirm === password));

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    const result =
      mode === "login" ? await signIn(username, password) : await signUp(username, password);
    setBusy(false);
    if (result.ok) {
      setPassword("");
      setConfirm("");
      toast.success(
        mode === "login" ? `Welcome back, ${result.account.username}` : "Account created",
      );
      void navigate({ to: "/saved" });
    } else {
      toast.error(result.message);
    }
  };

  return (
    <AppShell chrome="minimal">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-6 pt-8">
        {/*
          NO WORDMARK HERE, AND THE MASTHEAD IS WHY. This screen printed one at
          the top of the column with `AppShell`'s own eight pixels above it —
          the same fact twice, which is the landing page's duplicate-wordmark
          bug arriving on an interior route. The masthead is also the way back,
          so it is the copy that has to stay.

          The heading takes its place and is VISIBLE rather than screen-reader
          only: without a wordmark the column needs an anchor, and this page had
          no h1 at all until now — a screen reader arrived at a form with
          nothing naming it.
        */}
        <div className="text-center">
          <h1 className="display text-2xl text-foreground">
            {mode === "login" ? "Log in" : "Create an account"}
          </h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            {mode === "login"
              ? "Reach your saved research on any device."
              : "Just a username and a password."}
          </p>
        </div>

        <SegmentedControl
          fill
          label="Log in or create an account"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setConfirm("");
            setPin("");
          }}
          options={[
            { value: "login", label: "Log in" },
            { value: "signup", label: "Sign up" },
          ]}
        />

        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="block">
            <span className="sr-only">Username</span>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="h-14 rounded-full px-5 text-base"
            />
          </label>

          <PasswordField
            value={password}
            onChange={setPassword}
            placeholder="Password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />

          {mode === "signup" ? (
            <>
              {/*
                REPEAT IT, BECAUSE THERE IS NOWHERE TO GO IF IT IS WRONG. Every
                other product can fall back to a reset mail; prop holds no
                address, so a password mistyped once on a phone keyboard is an
                account locked before anyone ever reaches it. The confirmation
                is not friction here — it is the only check that exists.
              */}
              <PasswordField
                value={confirm}
                onChange={setConfirm}
                placeholder="Repeat password"
                autoComplete="new-password"
              />
              <p
                className={cn(
                  "px-1 text-xs leading-relaxed",
                  mismatch ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {mismatch
                  ? "Those two do not match."
                  : `At least ${String(PASSWORD_MIN)} characters. There is no reset email, so pick something you will remember.`}
              </p>
            </>
          ) : null}

          {canUnlock ? (
            <div className="mt-1">
              <p className="text-center text-xs text-muted-foreground">
                Or enter the PIN for <span className="font-medium text-foreground">{locked}</span>{" "}
                on this device.
              </p>
              <PinDots value={pin} length={PIN_LENGTH} className="mt-3.5" />
              <PinPad
                className="mt-5"
                value={pin}
                length={PIN_LENGTH}
                onChange={(next) => {
                  setPin(next);
                  if (next.length === PIN_LENGTH) void tryUnlock(next);
                }}
                disabled={busy}
              />
            </div>
          ) : null}

          <Button
            type="submit"
            className="mt-2 h-14 w-full rounded-full text-[15px]"
            disabled={!canSubmit}
          >
            {mode === "login" ? "Log in" : "Continue"}
          </Button>
        </form>

        {mode === "login" ? (
          <p className="px-1 text-center text-xs leading-relaxed text-muted-foreground">
            prop asks for no email address, so nothing can be sent to you — and a forgotten password
            cannot be reset.
          </p>
        ) : null}
      </div>
    </AppShell>
  );
}
