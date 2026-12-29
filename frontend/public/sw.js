/* Tulumi Service Worker — Safe App Shell Caching & Clean Updates
 *
 * Build-time token `__TULUMI_SW_VERSION__` is replaced by Vite on build so
 * every production release automatically creates a fresh cache and purges
 * outdated caches during activation.
 *
 * Security & privacy invariants:
 * - Never cache non-GET requests.
 * - Never cache cross-origin requests (Render API, OAuth, external audio/fonts).
 * - Never cache `/api/*` paths.
 * - Never cache requests carrying an `Authorization` header.
 * - Never pretend server-dependent learning activities work offline.
 */

const SW_VERSION = "__TULUMI_SW_VERSION__";
const STATIC_CACHE = `tulumi-static-${SW_VERSION}`;
const RUNTIME_CACHE = `tulumi-runtime-${SW_VERSION}`;
const EXPECTED_CACHES = new Set([STATIC_CACHE, RUNTIME_CACHE]);

const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

function isCacheableStaticRequest(request) {
  if (!request || request.method !== "GET") return false;
  if (request.headers && request.headers.has("authorization")) return false;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }

  // Strictly same-origin only; never cache remote APIs or user resources.
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/api/") || url.pathname === "/api") return false;
  if (url.pathname === "/sw.js") return false;

  // Never cache query-stringed API/dynamic responses.
  return (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.svg" ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === OFFLINE_URL
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => {
              // Do not fail entire SW install if a single non-critical icon is missing.
            })
          )
        )
      )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("tulumi-") && !EXPECTED_CACHES.has(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data && event.data.type === "GET_VERSION" && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: SW_VERSION });
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  // SPA navigation requests: always prefer fresh network HTML so users never get
  // stuck on outdated releases; fall back to offline.html when connectivity is lost.
  if (request.mode === "navigate") {
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return;
    }
    if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
      return;
    }
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match(OFFLINE_URL);
        if (offline) return offline;
        return new Response("Offline — please reconnect to continue using Tulumi.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      })
    );
    return;
  }

  if (!isCacheableStaticRequest(request)) return;

  const url = new URL(request.url);
  const isHashedAsset = url.pathname.startsWith("/assets/");

  if (isHashedAsset) {
    // Vite hashed bundles (/assets/index-HASH.js, .css) are immutable.
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      })
    );
    return;
  }

  // Unhashed static assets (icons, manifest, offline page): stale-while-revalidate.
  event.respondWith(
    caches.open(STATIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkPromise;
    })
  );
});

/* --- Web Push Notification Handlers --- */

function safeNotificationPath(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return "/";
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Fall back safely to root dashboard
  }
  return "/";
}

function parsePushPayload(event) {
  const fallback = {
    title: "Tulumi Japanese Reminder",
    body: "Ready for a quick Japanese study session?",
    tag: "tulumi-reminder",
    url: "/",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    actions: [
      { action: "open", title: "Study Now", url: "/" },
      { action: "review", title: "Review Studio", url: "/review" },
    ],
  };

  if (!event || !event.data) return fallback;
  try {
    const data = event.data.json();
    if (!data || typeof data !== "object") return fallback;
    const rawActions = Array.isArray(data.actions) ? data.actions.slice(0, 2) : fallback.actions;
    const actionUrlMap = {};
    const actions = rawActions
      .filter((a) => a && typeof a.action === "string" && typeof a.title === "string")
      .map((a) => {
        actionUrlMap[a.action] = safeNotificationPath(a.url || data.url);
        return { action: a.action, title: a.title.slice(0, 32) };
      });
    return {
      title: typeof data.title === "string" && data.title.trim() ? data.title.slice(0, 80) : fallback.title,
      body: typeof data.body === "string" && data.body.trim() ? data.body.slice(0, 220) : fallback.body,
      tag: typeof data.tag === "string" && data.tag.trim() ? data.tag.slice(0, 64) : fallback.tag,
      url: safeNotificationPath(data.url),
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      actions,
      actionUrlMap,
    };
  } catch {
    try {
      const text = event.data.text();
      if (text && text.trim()) {
        return { ...fallback, body: text.trim().slice(0, 220), actions: [], actionUrlMap: {} };
      }
    } catch {
      // Ignore unreadable body
    }
    return fallback;
  }
}

self.addEventListener("push", (event) => {
  const payload = parsePushPayload(event);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      renotify: false,
      actions: payload.actions,
      data: {
        url: payload.url,
        actionUrlMap: payload.actionUrlMap || {},
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const actionUrl =
    event.action && data.actionUrlMap && data.actionUrlMap[event.action]
      ? data.actionUrlMap[event.action]
      : data.url;
  const targetPath = safeNotificationPath(actionUrl);
  const absoluteTarget = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          try {
            if (new URL(client.url).origin === self.location.origin) {
              return client.focus().then(() => {
                if ("navigate" in client && client.url !== absoluteTarget) {
                  return client.navigate(absoluteTarget).catch(() => client);
                }
                return client;
              });
            }
          } catch {
            // Skip invalid client URL
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(absoluteTarget);
        }
        return undefined;
      })
  );
});

