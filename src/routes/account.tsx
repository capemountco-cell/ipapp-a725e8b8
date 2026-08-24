import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Delete } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { PendingBar, SegmentedControl, Wordmark } from "@/components/prop/primitives";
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

import { PIN_LENGTH, isValidPin, isWeakPin } from "@/services/account/identity";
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
 * The numeric keypad from the reference.
 *
 * Rendered as real buttons rather than a numeric text input: an `inputMode`
 * hint only *asks* for a numeric keyboard, and on desktop gives nothing at all,
 * so the keypad is the only way the control looks the same everywhere.
 */
function Keypad({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const press = (digit: string) => {
    if (value.length < PIN_LENGTH) onChange(value + digit);
  };

  return (
    <div className="w-full max-w-xs">
      <div
        className="mb-5 flex items-center justify-center gap-3"
        role="status"
        aria-label={`${value.length} of ${PIN_LENGTH} digits entered`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "size-2.5 rounded-full transition-colors",
              i < value.length ? "bg-foreground" : "bg-border-strong",
            )}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => press(digit)}
            className="rounded-xl border border-border bg-card py-3.5 text-lg font-medium text-foreground shadow-panel transition-colors hover:bg-secondary disabled:opacity-50"
          >
            {digit}
          </button>
        ))}
        <span aria-hidden />
        <button
          type="button"
          disabled={disabled}
          onClick={() => press("0")}
          className="rounded-xl border border-border bg-card py-3.5 text-lg font-medium text-foreground shadow-panel transition-colors hover:bg-secondary disabled:opacity-50"
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={() => onChange(value.slice(0, -1))}
          aria-label="Delete last digit"
          className="flex items-center justify-center rounded-xl border border-border bg-card py-3.5 text-foreground shadow-panel transition-colors hover:bg-secondary disabled:opacity-50"
        >
          <Delete className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function AccountPage() {
  const navigate = useNavigate();
  const { account, loading, configured, recheck } = useAccount();

  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
          <Wordmark className="text-3xl" />
          <PendingBar label="Checking whether accounts are available here…" />
        </div>
      </AppShell>
    );
  }

  if (configured === "unreachable") {
    return (
      <AppShell chrome="minimal">
        <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-3 text-center">
          <Wordmark className="text-3xl" />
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
          <Wordmark className="text-3xl" />
          <h1 className="display text-xl text-foreground">Accounts are not configured here</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This deployment has no account service attached, so saved research stays in this
            browser. Everything else — search, research and profiles — works exactly the same.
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
          <Wordmark className="text-3xl" />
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
              <div className="mt-4 flex flex-col items-center">
                <Keypad value={pin} onChange={setPin} disabled={busy} />
                <Button
                  className="mt-5 w-full max-w-xs"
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

  /* ---------- PIN unlock ---------- */

  if (locked) {
    const tryUnlock = async (candidate: string) => {
      setBusy(true);
      const result = await unlockWithPin(candidate);
      setBusy(false);
      setPin("");
      if (result.ok) {
        toast.success(`Welcome back, ${result.account.username}`);
        void navigate({ to: "/saved" });
      } else {
        toast.error(result.message);
        // A rejected refresh token clears the vault, so re-read rather than
        // leaving the user on a lock screen that can no longer open.
        setLocked(hasPin() ? pinLockedUsername() : undefined);
      }
    };

    return (
      <AppShell chrome="minimal">
        <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-5 pt-6 text-center">
          <Wordmark className="text-3xl" />
          <h1 className="sr-only">Enter your PIN</h1>
          <p className="text-sm text-muted-foreground">
            Enter your PIN to unlock <span className="font-medium text-foreground">{locked}</span>.
          </p>

          <Keypad
            value={pin}
            onChange={(next) => {
              setPin(next);
              if (next.length === PIN_LENGTH) void tryUnlock(next);
            }}
            disabled={busy}
          />

          <button
            type="button"
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => {
              setLocked(undefined);
              setPin("");
            }}
          >
            Use a password instead
          </button>
        </div>
      </AppShell>
    );
  }

  /* ---------- username + password ---------- */

  const submit = async () => {
    setBusy(true);
    const result =
      mode === "login" ? await signIn(username, password) : await signUp(username, password);
    setBusy(false);
    if (result.ok) {
      setPassword("");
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
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 pt-6">
        <div className="text-center">
          <Wordmark className="text-3xl" />
          {/*
            The heading is for the document, not the design: the wordmark is an
            image of a name and the line under it is a sentence, so without this
            the page had no h1 at all and a screen reader arrived at a form with
            nothing naming it. § Design requires semantic headings everywhere.
          */}
          <h1 className="sr-only">
            {mode === "login" ? "Log in to prop" : "Create a prop account"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "login" ? "Sign in to reach your saved research." : "Create an account."}
          </p>
        </div>

        <SegmentedControl
          label="Sign in or create an account"
          value={mode}
          onChange={(next) => setMode(next)}
          options={[
            { value: "login", label: "Log in" },
            { value: "signup", label: "Sign up" },
          ]}
          className="w-full max-w-xs justify-center"
        />

        <form
          className="flex w-full flex-col gap-3"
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
              className="h-12 rounded-full px-5"
            />
          </label>

          <label className="block">
            <span className="sr-only">Password</span>
            <Input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="h-12 rounded-full px-5"
            />
          </label>

          <Button
            type="submit"
            className="h-12 w-full rounded-full"
            disabled={busy || !username.trim() || !password}
          >
            {mode === "login" ? "Log in" : "Create account"}
          </Button>
        </form>

        {/*
          Said plainly rather than buried: prop asks for no email, so there is
          no reset link to send. That is a real consequence of the design and
          the user has to know it before choosing a password, not after.
        */}
        <p className="max-w-xs text-center text-xs leading-relaxed text-muted-foreground">
          prop asks for no email address, so nothing can be sent to you — and a forgotten password
          cannot be reset. Keep it somewhere safe.
        </p>
      </div>
    </AppShell>
  );
}
