/**
 * The numeric PIN pad. ONE copy, used by `/account` and by `/aaravos`.
 *
 * There were two. They had already drifted — the operator lock's keys are 64px
 * with the raised-control bezel and a spring press, the account screen's were
 * ~52px, flat, and had no press feedback at all — and only one of them had ever
 * been thought about. § Design's rules about a pad (64px keys, the pad low on
 * the screen, the dots where the eye is) were written for the first and were
 * simply absent from the second. Same failure as `useLogoBatch` and
 * `research-lists`: build it twice and only one gets fixed.
 *
 * The LENGTH is a prop because the two are deliberately different — four digits
 * for the operator, six for an account — and that is the only difference either
 * of them actually needed.
 *
 * RENDERED AS REAL BUTTONS, never a numeric text input. An `inputMode` hint only
 * ASKS for a numeric keyboard and gives nothing at all on a desktop, so the pad
 * is the only control that looks the same everywhere.
 */
import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function PinDots({
  value,
  length,
  className,
}: {
  value: string;
  length: number;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-center gap-3.5", className)} role="status" aria-live="polite">
      <span className="sr-only">
        {value.length} of {length} digits entered
      </span>
      {Array.from({ length }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            "spring-snappy size-3 rounded-full transition-[background-color,transform]",
            index < value.length ? "scale-110 bg-primary" : "bg-input",
          )}
        />
      ))}
    </div>
  );
}

export function PinPad({
  value,
  length,
  onChange,
  disabled = false,
  className,
}: {
  value: string;
  length: number;
  onChange: (next: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const press = (digit: string) => {
    if (value.length < length) onChange(value + digit);
  };

  return (
    <div className={cn("grid grid-cols-3 gap-3", className)}>
      {KEYS.map((key) => (
        <PinKey key={key} label={key} onPress={() => press(key)} disabled={disabled} />
      ))}
      {/*
        The bottom-left cell stays EMPTY. A pad is read by position as much as
        by label — 0 belongs under 8 — and filling the gap with a control moves
        every key a thumb has already learned.
      */}
      <span />
      <PinKey label="0" onPress={() => press("0")} disabled={disabled} />
      <button
        type="button"
        aria-label="Delete last digit"
        disabled={disabled || value.length === 0}
        onClick={() => onChange(value.slice(0, -1))}
        className="focus-ring spring-snappy flex h-16 items-center justify-center rounded-xl text-muted-foreground transition-transform active:scale-95 disabled:opacity-40"
      >
        <Delete className="size-6" aria-hidden />
      </button>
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
