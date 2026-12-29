/**
 * Production-only Service Worker registration with clean update detection
 * and user-triggered reload (never strands learners on stale versions).
 */

export interface ServiceWorkerUpdateCallbacks {
  onUpdateAvailable: (applyUpdate: () => void) => void;
  onRegistered?: (registration: ServiceWorkerRegistration) => void;
}

let activeRegistration: ServiceWorkerRegistration | null = null;
let reloadingForUpdate = false;

function triggerUpdate(reg: ServiceWorkerRegistration) {
  if (reg.waiting) {
    reg.waiting.postMessage({ type: "SKIP_WAITING" });
  }
}

export function registerTulumiServiceWorker(
  callbacks: ServiceWorkerUpdateCallbacks
): () => void {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !import.meta.env.PROD
  ) {
    return () => {};
  }

  let cancelled = false;

  const onControllerChange = () => {
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

  const register = async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      if (cancelled) return;
      activeRegistration = reg;
      callbacks.onRegistered?.(reg);

      // If an updated SW is already waiting (e.g., opened in another tab), surface it.
      if (reg.waiting && navigator.serviceWorker.controller) {
        callbacks.onUpdateAvailable(() => triggerUpdate(reg));
      }

      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (
            installing.state === "installed" &&
            navigator.serviceWorker.controller &&
            !cancelled
          ) {
            callbacks.onUpdateAvailable(() => triggerUpdate(reg));
          }
        });
      });
    } catch {
      // Silently ignore SW registration errors (e.g. private browsing restrictions).
    }
  };

  if (document.readyState === "complete") {
    void register();
  } else {
    window.addEventListener("load", register, { once: true });
  }

  // Gently check for new versions when returning to an installed app after backgrounding.
  const onVisibilityChange = () => {
    if (document.visibilityState === "visible" && activeRegistration) {
      void activeRegistration.update().catch(() => {});
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  return () => {
    cancelled = true;
    window.removeEventListener("load", register);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  };
}

export async function checkForTulumiUpdate(): Promise<"update-found" | "up-to-date" | "unsupported"> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !import.meta.env.PROD) {
    return "unsupported";
  }
  const reg = activeRegistration ?? (await navigator.serviceWorker.getRegistration("/"));
  if (!reg) return "unsupported";
  if (reg.waiting) return "update-found";
  await reg.update();
  return reg.installing || reg.waiting ? "update-found" : "up-to-date";
}
