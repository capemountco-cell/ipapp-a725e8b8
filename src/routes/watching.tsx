/**
 * Everything this browser is watching.
 *
 * DEVICE-SCOPED, AND THAT FOLLOWS FROM WHAT A WATCH IS. The identity is the
 * push endpoint — the unguessable token a push service issued to this browser —
 * which is what lets watching need no account at all. So this page lists what
 * THIS device asked for, in the same way `/saved` lists what this device
 * pinned; § Accounts exists for carrying research across devices, and nothing
 * in prop has ever required a login to get an answer.
 *
 * A CHANGE STAYS ON THE ROW AFTER IT IS NOTIFIED. The notification is the
 * interruption; this is the record of it, and somebody who dismissed a
 * notification on the lock screen has nowhere else to find out what it said.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/prop/AppShell";
import { Panel, PendingBar, SectionHeading } from "@/components/prop/primitives";
import { relativeTime } from "@/services/display";
import { listWatches } from "@/services/watch/watch";
import { currentEndpoint, needsHomeScreen, pushSupported } from "@/services/watch/subscribe";

export const Route = createFileRoute("/watching")({
  head: () => ({ meta: [{ title: "Watching — prop" }] }),
  component: WatchingPage,
});

function WatchingPage() {
  const [endpoint, setEndpoint] = useState<string | undefined>(undefined);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let live = true;
    void currentEndpoint().then((value) => {
      if (!live) return;
      setEndpoint(value);
      setChecked(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const { data: watches, isPending } = useQuery({
    queryKey: ["watches", endpoint],
    queryFn: () => listWatches({ data: endpoint! }),
    enabled: !!endpoint,
  });

  const now = new Date();

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl">
        <SectionHeading
          title="Watching"
          hint="Records this device asked to be told about. prop re-reads each one against the register and tells you when something moves."
        />

        {!checked ? (
          <PendingBar label="Checking this device…" />
        ) : !endpoint ? (
          <Panel>
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              This device is not watching anything yet. Open a trademark or patent record and tap
              the bell to be told when the register moves it.
            </p>
            {/*
              THE IPHONE STEP IS NAMED HERE TOO, because this is the screen
              somebody lands on wondering why nothing arrived. Apple supports
              web notifications only from an installed app, which is one step
              away rather than a refusal.
            */}
            {needsHomeScreen() ? (
              <p className="mt-2 text-pretty text-xs leading-relaxed text-muted-foreground">
                On iPhone, add prop to your Home Screen first — notifications only work from there.
              </p>
            ) : !pushSupported() ? (
              <p className="mt-2 text-pretty text-xs leading-relaxed text-muted-foreground">
                This browser cannot show notifications.
              </p>
            ) : null}
            <Link to="/" className="link mt-3 inline-block text-sm">
              Start a new search
            </Link>
          </Panel>
        ) : isPending ? (
          <PendingBar label="Reading what this device watches…" />
        ) : /*
             NULL IS "PROP COULD NOT ASK", NEVER AN EMPTY LIST — § Live sources
             rule 6, arriving at a list screen. Printing "nothing watched" over
             a failed request would tell somebody their watches were gone.
           */
        watches == null ? (
          <Panel>
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              That did not complete, so this list was not retrieved — a gap rather than an empty
              one. Reloading may be enough.
            </p>
          </Panel>
        ) : watches.length === 0 ? (
          <Panel>
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              Nothing yet. Open a record and tap the bell.
            </p>
          </Panel>
        ) : (
          <ul className="space-y-2.5">
            {watches.map((watch) => (
              <li key={`${watch.kind}:${watch.number}`}>
                <Link
                  to={watch.kind === "patent" ? "/patent/$applicationNumber" : "/mark/$serial"}
                  params={
                    watch.kind === "patent"
                      ? { applicationNumber: watch.number }
                      : { serial: watch.number }
                  }
                  className="focus-ring spring-snappy block rounded-lg border border-border bg-card p-4 shadow-panel transition-[border-color,transform] hover:border-border-strong active:scale-[0.995]"
                >
                  <p className="label-eyebrow">
                    {watch.kind === "patent" ? "US patent" : "US trademark"}
                  </p>
                  <p className="mt-1 text-sm font-medium text-foreground">
                    {watch.label || <span className="num">{watch.number}</span>}
                  </p>

                  {/*
                    WHAT MOVED LEADS, when something did. That is the whole
                    reason the row exists, and it is what somebody who dismissed
                    a notification came here to read.
                  */}
                  {watch.changeNote ? (
                    <p className="mt-1.5 text-pretty text-xs leading-relaxed text-foreground">
                      {watch.changeNote}
                      {watch.lastChangedAt ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {relativeTime(watch.lastChangedAt, now)}
                        </span>
                      ) : null}
                    </p>
                  ) : null}

                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    <span className="num">{watch.number}</span>
                    {" · "}
                    {/*
                      NOT-CHECKED IS SAID, NEVER IMPLIED. A watch prop has not
                      re-read yet has no finding attached to it, and printing
                      nothing there would read as "no change so far".
                    */}
                    {watch.lastCheckedAt
                      ? `last checked ${relativeTime(watch.lastCheckedAt, now)}`
                      : "not checked yet"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-6 text-pretty text-[11px] leading-relaxed text-muted-foreground">
          prop compares the register's own status, recorded owner, identifiers and dates. It reports
          what the register recorded — never whether anything is at risk, and never what to do about
          it.
        </p>
      </div>
    </AppShell>
  );
}
