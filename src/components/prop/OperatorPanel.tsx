/**
 * What the operator panel shows once it is unlocked.
 *
 * ONE SCROLL, NO TABS, and that is the shape rather than a detail of it. Four
 * sections already crowded a segmented control at 390px — 89px a label, one
 * word each — and engagement does not fit as a fifth; cutting the labels to
 * make it fit is how a nav stops being readable. A panel somebody glances at on
 * a phone scrolls better than it tab-hunts, so it is one column, sections in
 * the order an operator cares about them, and the period is the only switch at
 * the top because it is the only control that changes every number below it.
 *
 * EVERY FIGURE CARRIES A CHIP NAMING ITS SOURCE. That is not decoration: a
 * screen rendering identical tiles where one is measured and the next could not
 * be read is § Live sources rule 6 broken by a dashboard. `SourceChip` is the
 * one place that distinction is drawn.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Panel } from "./primitives";
import {
  KIND_LABEL,
  PERIODS,
  describeLogoAllowance,
  periodFor,
  seriesBars,
  type EventPeriod,
  type OperatorEngagement,
} from "@/services/admin/events";
import {
  getEngagement,
  getSiteSettings,
  getWatchStore,
  setSiteSetting,
} from "@/services/admin/admin";
import { describeWatchStore, type WatchStoreOverview } from "@/services/admin/watch-store";
import { SETTING_KEYS, SETTING_SPEC, type SettingKey } from "@/services/admin/settings";

const BAR_HEIGHT = 56;

/**
 * Where a figure came from, or that it could not be read.
 *
 * A solid chip names a real table; a dashed one says the source did not answer.
 * Dashed rather than red for the same reason the coverage notes are: a gap is a
 * DISCLOSURE, not an alarm — nothing failed, a store was unreachable or has not
 * been created, and dressing that as an error is the opposite mistake to hiding
 * it.
 */
function SourceChip({ source, reachable }: { source: string; reachable: boolean }) {
  return (
    <span
      className={cn(
        "inline-block rounded-lg px-1.5 py-px align-middle text-[10px] leading-4",
        reachable
          ? "num border border-border bg-muted text-muted-foreground"
          : "border border-dashed border-border-strong text-muted-foreground",
      )}
    >
      {reachable ? source : "not recorded"}
    </span>
  );
}

/** A figure, or a dash when its source could not be read. Never a zero for an unread source. */
function Figure({ value, className }: { value: number | undefined; className?: string }) {
  return (
    <span className={cn("num", value === undefined && "text-muted-foreground", className)}>
      {value === undefined ? "—" : value.toLocaleString()}
    </span>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="label-eyebrow mt-2">{children}</p>;
}

function Engagement({
  data,
  period,
}: {
  data: OperatorEngagement | undefined;
  period: EventPeriod;
}) {
  const spec = periodFor(period);
  const recorded = data?.recorded === true;
  const series = data?.series ?? [];
  const bars = seriesBars(series, BAR_HEIGHT);
  const termTop = data?.terms[0]?.n ?? 0;
  const kindTotal = (data?.kinds ?? []).reduce((sum, k) => sum + k.n, 0);

  return (
    <>
      <Eyebrow>Engagement</Eyebrow>

      <Panel>
        <p className="text-4xl font-semibold leading-none tracking-tight">
          <Figure value={recorded ? data?.total : undefined} />
        </p>
        <p className="mt-1 text-xs text-muted-foreground">searches {spec.phrase}</p>

        {recorded && series.length > 0 ? (
          <div className="mt-4 flex h-14 items-end gap-[3px]" aria-hidden>
            {bars.map((height, index) => (
              <span
                key={series[index]?.at ?? index}
                className="spring min-w-0 flex-1 rounded-t-sm bg-primary transition-[height]"
                style={{ height: `${String(height)}px` }}
              />
            ))}
          </div>
        ) : null}

        <p className="mt-3 border-t border-border pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <SourceChip source="prop_events" reachable={recorded} />{" "}
          {recorded
            ? "One row per search, carrying the reading Bird already made of the input. No identifier of any kind is stored with it."
            : "The events store could not be read, so this is a gap rather than a quiet day. A dash, not a zero."}
        </p>
      </Panel>

      <Panel>
        <p className="text-2xl font-semibold leading-none tracking-tight">
          <Figure value={data?.logoSearches} />
        </p>
        <p className="mt-1 text-xs text-muted-foreground">logo checks {spec.phrase}</p>

        {/*
          THE COUNT AND THE CLAIM ARE DIFFERENT DOORS, AND THE COUNT IS THE ONE
          THAT MISLEADS. It is read with the service key straight off the table,
          so it answers normally on a deployment where the claim function was
          never created — a healthy figure sitting above a feature that refused
          every upload. This line is the other door.
        */}
        <p className="mt-3 border-t border-border pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <SourceChip source="prop_logo_searches" reachable={data?.logoSearches !== undefined} />{" "}
          The one metered search in Bird. This is the figure the public screens deliberately never
          show — the ceiling is a runaway-bill backstop, not a ration.
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          <SourceChip source="claim path" reachable={data?.logoAllowance !== undefined} />{" "}
          {describeLogoAllowance(data?.logoAllowance)}
        </p>
      </Panel>

      {/*
        The terms panel is the reason an operator opens this at all, and the one
        with real weight to it: on prop a search is usually a company checking
        whether a name is free. It renders only when there is something to rank —
        an empty ranking is a row of labels with no bars, which reads as broken
        rather than as quiet.
      */}
      {recorded && (data?.terms.length ?? 0) > 0 ? (
        <>
          <Eyebrow>What people searched</Eyebrow>
          <Panel>
            <ul className="space-y-2.5">
              {data?.terms.map((term) => (
                <li key={term.term} className="flex items-center gap-2.5">
                  <span className="w-24 shrink-0 truncate text-[13px]">{term.term}</span>
                  <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="spring block h-full rounded-full bg-primary transition-[width]"
                      style={{ width: `${String(termTop ? (term.n / termTop) * 100 : 0)}%` }}
                    />
                  </span>
                  <span className="num w-9 shrink-0 text-right text-xs text-muted-foreground">
                    {term.n}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : null}

      {recorded && kindTotal > 0 ? (
        <>
          <Eyebrow>How Bird read the input</Eyebrow>
          <Panel>
            {/*
              A grey ramp, not a hue wheel. § Design keeps colour for status, and
              these categories say nothing about whether anything is healthy.
            */}
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={data?.kinds.map((k) => `${String(k.n)} ${KIND_LABEL[k.kind]}`).join(", ")}
            >
              {data?.kinds.map((kind, index) => (
                <span
                  key={kind.kind}
                  className={cn(
                    index === 0 && "bg-foreground",
                    index === 1 && "bg-primary",
                    index === 2 && "bg-muted-foreground",
                    index === 3 && "bg-border-strong",
                    index > 3 && "bg-border",
                  )}
                  style={{ width: `${String((kind.n / kindTotal) * 100)}%` }}
                />
              ))}
            </div>
            <ul className="mt-3.5 flex flex-wrap gap-x-4 gap-y-2">
              {data?.kinds.map((kind, index) => (
                <li
                  key={kind.kind}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 shrink-0 rounded-[2px]",
                      index === 0 && "bg-foreground",
                      index === 1 && "bg-primary",
                      index === 2 && "bg-muted-foreground",
                      index === 3 && "bg-border-strong",
                      index > 3 && "bg-border",
                    )}
                  />
                  {KIND_LABEL[kind.kind]}{" "}
                  <span className="num font-medium text-foreground">{kind.n}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-border pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
              The reading Bird printed under the box before it searched. Recording the label it
              chose costs a column and no new judgement.
            </p>
          </Panel>
        </>
      ) : null}
    </>
  );
}

/**
 * The watch store, which had no readout at all while the bell was refusing on
 * every device.
 *
 * A FIGURE HERE IS A DASH UNLESS THE STORE ANSWERED, the rule every other
 * figure on this panel follows — the counts are meaningless if the read failed,
 * and printing them as zeros would say nobody is watching anything.
 *
 * `claimed` LEADS BECAUSE IT IS THE GATE. A browser subscribes with the
 * application-server key, so until that row exists no bell on any device can
 * work whatever the counts say.
 */
function WatchStore({ data }: { data: WatchStoreOverview | undefined }) {
  const read = data?.reachable === true;
  const figure = (value: number) => (read ? value : undefined);

  return (
    <>
      <Eyebrow>Notifications</Eyebrow>

      <Panel>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <p className="text-2xl font-semibold leading-none tracking-tight">
            <Figure value={figure(data?.watches ?? 0)} />
            <span className="ml-1.5 align-baseline text-xs font-normal text-muted-foreground">
              watched
            </span>
          </p>
          <p className="text-2xl font-semibold leading-none tracking-tight">
            <Figure value={figure(data?.endpoints ?? 0)} />
            <span className="ml-1.5 align-baseline text-xs font-normal text-muted-foreground">
              browsers
            </span>
          </p>
          <p className="text-2xl font-semibold leading-none tracking-tight">
            <Figure value={figure(data?.unchecked ?? 0)} />
            <span className="ml-1.5 align-baseline text-xs font-normal text-muted-foreground">
              never re-read
            </span>
          </p>
        </div>

        <ul className="mt-3.5 space-y-1.5 text-xs text-muted-foreground">
          <li>
            Application-server keypair{" "}
            <span className="font-medium text-foreground">
              {read ? (data?.claimed ? "claimed" : "not claimed") : "—"}
            </span>
          </li>
          <li>
            {/*
              THREE STATES, NEVER TWO. pg_cron may not be installed, in which
              case prop cannot tell — and printing that as "not scheduled" is
              the same substitution § Live sources rule 6 forbids everywhere
              else, on the figure an operator would act on.
            */}
            Sweep{" "}
            <span className="font-medium text-foreground">
              {!read
                ? "—"
                : data?.scheduled === true
                  ? "scheduled, every 15 minutes"
                  : data?.scheduled === false
                    ? "not scheduled"
                    : "could not be read"}
            </span>
          </li>
          {read && data?.origin ? (
            <li>
              Sweep posts to <span className="num text-foreground">{data.origin}</span>
            </li>
          ) : null}
        </ul>

        <p className="mt-3 border-t border-border pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <SourceChip source="prop_watches" reachable={read} /> {describeWatchStore(data)}
        </p>
      </Panel>
    </>
  );
}

function Settings({ writable }: { writable: boolean }) {
  const queryClient = useQueryClient();
  const { data: settings } = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => getSiteSettings(),
    staleTime: 0,
  });

  const save = useMutation({
    mutationFn: (input: { key: SettingKey; value: boolean }) => setSiteSetting({ data: input }),
    onSuccess: (result, input) => {
      if (result === "ok") {
        void queryClient.invalidateQueries({ queryKey: ["site-settings"] });
        toast.success(`${SETTING_SPEC[input.key].label} ${input.value ? "on" : "off"}`);
        return;
      }
      toast.error(
        result === "denied"
          ? "That session is no longer signed in"
          : result === "not-configured"
            ? "No service-role key is set, so settings are read-only"
            : "Could not save that",
      );
      if (result === "denied") void queryClient.invalidateQueries({ queryKey: ["admin-status"] });
    },
    onError: () => toast.error("Could not reach the server"),
  });

  return (
    <>
      <Eyebrow>Settings</Eyebrow>
      {SETTING_KEYS.map((key) => {
        const spec = SETTING_SPEC[key];
        const value = settings?.[key] ?? spec.default;
        return (
          <Panel key={key}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium">{spec.label}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{spec.detail}</p>
              </div>
              <Switch
                checked={value}
                disabled={!writable || save.isPending}
                aria-label={spec.label}
                onCheckedChange={(next) => save.mutate({ key, value: next })}
              />
            </div>
          </Panel>
        );
      })}
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        These apply to everyone, not to this browser. A setting is declared in `settings.ts` and
        nowhere else, so this panel cannot offer one the app does not read.
      </p>
    </>
  );
}

export function OperatorPanel({
  writable,
  onSignOut,
}: {
  writable: boolean;
  onSignOut: () => void;
}) {
  const [period, setPeriod] = useState<EventPeriod>("24h");
  const { data: engagement } = useQuery<OperatorEngagement>({
    queryKey: ["operator-engagement", period],
    queryFn: () => getEngagement({ data: period }),
    staleTime: 30_000,
  });

  const { data: watchStore } = useQuery<WatchStoreOverview>({
    queryKey: ["operator-watch-store"],
    queryFn: () => getWatchStore(),
    staleTime: 30_000,
  });

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="display text-2xl text-foreground">Operator</h1>
        <Button size="sm" variant="outline" onClick={onSignOut}>
          Sign out
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Everything this deployment can reach, and what it holds.
      </p>

      {/* 44px targets: the one control on a screen read one-handed. */}
      <div className="mt-3.5 flex gap-1 rounded-xl bg-muted p-1" role="tablist">
        {PERIODS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={period === option.id}
            onClick={() => setPeriod(option.id)}
            className={cn(
              "focus-ring spring-snappy h-11 min-w-0 flex-1 rounded-lg text-[13px] transition-[background-color,color,box-shadow]",
              period === option.id
                ? "bg-card font-medium text-foreground shadow-panel"
                : "text-muted-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {!writable ? (
        <div className="mt-3.5 rounded-lg border border-warning/60 bg-warning/22 p-3 text-xs leading-relaxed text-warning-foreground">
          No write credential is configured, so settings are read-only and engagement cannot be read
          at all. The Supabase secret key goes in as a server secret — see <code>.env.example</code>{" "}
          — and then publish. Searches are still being recorded either way: the write path uses the
          publishable key, so only this panel goes dark.
        </div>
      ) : null}

      <div className="mt-3.5 space-y-2.5">
        <Engagement data={engagement} period={period} />
        <WatchStore data={watchStore} />
        <Settings writable={writable} />
      </div>
    </div>
  );
}
