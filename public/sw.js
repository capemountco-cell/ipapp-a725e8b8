/**
 * prop's service worker. Notifications only.
 *
 * IT CACHES NOTHING AND INTERCEPTS NOTHING. A service worker is most often an
 * offline cache, and prop must not have one: every record it displays was
 * retrieved from a register during that request, and a cached answer would be
 * a stored copy presented as a live one — the one thing § Live sources refuses
 * outright. There is no `fetch` handler here, so the app is served exactly as
 * it would be without this file.
 *
 * WHAT IT IS FOR is the two events only a service worker can receive: a push
 * arriving while the app is closed, and a tap on the notification that follows.
 *
 * THE PUSH CARRIES NOTHING. prop sends a wake with no payload — see
 * `push.server.ts` for why register records must not travel through a push
 * vendor — so this asks prop what changed and shows the answer.
 */

self.addEventListener("install", () => {
  // Take over immediately rather than waiting for every tab to close: a worker
  // that installs on the tap that enabled notifications should be the one that
  // receives them.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  event.waitUntil(showPending());
});

async function showPending() {
  let endpoint = "";
  try {
    const subscription = await self.registration.pushManager.getSubscription();
    endpoint = subscription ? subscription.endpoint : "";
  } catch {
    endpoint = "";
  }

  /*
    A WAKE PROP CANNOT EXPLAIN STILL SHOWS SOMETHING. Every push platform
    requires a visible notification for every push delivered — a silent one
    costs the site its permission — so a failed fetch produces an honest,
    general notice rather than nothing at all.
  */
  if (!endpoint) return notifyGeneric();

  let changes = [];
  try {
    const response = await fetch("/api/watch/pending", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
    if (response.ok) {
      const payload = await response.json();
      changes = Array.isArray(payload.changes) ? payload.changes : [];
    }
  } catch {
    changes = [];
  }

  if (changes.length === 0) return notifyGeneric();

  /*
    ONE NOTIFICATION PER RECORD, up to a handful, then one that counts the
    rest. A phone that stacks eleven separate notices for one sweep is a phone
    whose owner turns them off.
  */
  const shown = changes.slice(0, 3);
  await Promise.all(
    shown.map((change) =>
      self.registration.showNotification(change.label || recordNumber(change), {
        body: change.changeNote || "The register updated this record.",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: `${change.kind}:${change.number}`,
        data: { path: recordPath(change) },
      }),
    ),
  );

  if (changes.length > shown.length) {
    const rest = changes.length - shown.length;
    await self.registration.showNotification(
      `${rest} more watched record${rest === 1 ? "" : "s"} changed`,
      {
        body: "Open prop to see what moved.",
        icon: "/icon-192.png",
        tag: "prop-more",
        data: { path: "/watching" },
      },
    );
  }
}

function notifyGeneric() {
  return self.registration.showNotification("A watched record changed", {
    body: "Open prop to see what moved.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: "prop-watch",
    data: { path: "/watching" },
  });
}

const recordNumber = (change) =>
  change.kind === "patent" ? `US patent ${change.number}` : `US trademark ${change.number}`;

const recordPath = (change) =>
  change.kind === "patent" ? `/patent/${change.number}` : `/mark/${change.number}`;

/**
 * A tap opens the RECORD, not the app's front door.
 *
 * An existing prop window is reused where there is one — opening a fourth tab
 * of the same site is the thing everybody hates about web notifications.
 */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.path) || "/watching";

  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if (client.url.includes(self.location.origin) && "navigate" in client) {
          await client.navigate(path);
          return client.focus();
        }
      }
      return self.clients.openWindow(path);
    })(),
  );
});
