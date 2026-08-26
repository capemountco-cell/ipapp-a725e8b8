/**
 * Watching a record, from the browser's side.
 *
 * Every `.server` module is imported DYNAMICALLY inside a handler, never at the
 * top of this file: `createServerFn` strips a handler BODY from the client
 * bundle, but a static top-level import would still pull the credential path
 * into the client module graph, and the failure is silent.
 * `scripts/server-only.test.ts` guards it.
 */
import { createServerFn } from "@tanstack/react-start";

export type WatchKind = "mark" | "patent";

export interface WatchedRecord {
  kind: WatchKind;
  number: string;
  label?: string | undefined;
  createdAt: string;
  lastCheckedAt?: string | undefined;
  lastChangedAt?: string | undefined;
  changeNote?: string | undefined;
}

/**
 * The application-server key this deployment subscribes with.
 *
 * `null` means prop could not produce one — which the screen reports as
 * unavailable rather than as a refusal the reader did something to earn.
 */
export const getPushKey = createServerFn({ method: "GET" }).handler(
  async (): Promise<string | null> => {
    try {
      const { requestOrigin } = await import("../site-origin.server");
      const { applicationServerKey } = await import("./watch.server");
      /*
        THE ORIGIN IS LEARNED HERE, from the host this very request arrived at.
        pg_cron needs an address to post the sweep to and prop already knows its
        own — the same reason § The picture on the card stopped depending on a
        build-time setting. It is written once and never changed.
      */
      return (await applicationServerKey(requestOrigin())) ?? null;
    } catch (error) {
      console.error("push key failed", error);
      return null;
    }
  },
);

export const addWatch = createServerFn({ method: "POST" })
  .inputValidator(
    (input: {
      endpoint: string;
      kind: WatchKind;
      number: string;
      label?: string | undefined;
      fingerprint?: string | undefined;
    }) => input,
  )
  .handler(async ({ data }): Promise<boolean> => {
    try {
      const { addWatch: add } = await import("./watch.server");
      return await add(data);
    } catch (error) {
      console.error("watch add failed", error);
      return false;
    }
  });

export const removeWatch = createServerFn({ method: "POST" })
  .inputValidator((input: { endpoint: string; kind: WatchKind; number: string }) => input)
  .handler(async ({ data }): Promise<boolean> => {
    try {
      const { removeWatch: drop } = await import("./watch.server");
      return await drop(data.endpoint, data.kind, data.number);
    } catch (error) {
      console.error("watch remove failed", error);
      return false;
    }
  });

/**
 * Everything this browser is watching.
 *
 * `null` is "prop could not ask", which is not the same as an empty list and is
 * never printed as one — § Live sources rule 6, arriving at a list screen.
 */
export const listWatches = createServerFn({ method: "POST" })
  .inputValidator((endpoint: string) => endpoint)
  .handler(async ({ data: endpoint }): Promise<WatchedRecord[] | null> => {
    try {
      const { listWatches: list } = await import("./watch.server");
      return (await list(endpoint)) ?? null;
    } catch (error) {
      console.error("watch list failed", error);
      return null;
    }
  });
