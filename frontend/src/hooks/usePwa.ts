import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  detectInstallPlatform,
  isDismissedRecently,
  isStandaloneDisplayMode,
  PWA_DISMISS_KEY,
  type InstallPlatform,
} from "../utils/pwa";
import {
  checkForTulumiUpdate,
  registerTulumiServiceWorker,
} from "../utils/registerServiceWorker";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  platform: InstallPlatform;
  isStandalone: boolean;
  isOnline: boolean;
  canPromptInstall: boolean;
  bannerDismissed: boolean;
  updateAvailable: boolean;
  checkingUpdate: boolean;
  updateStatusMessage: string | null;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  dismissBanner: () => void;
  applyUpdate: () => void;
  checkForUpdate: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function readStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mm = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
  const navStandalone = (window.navigator as { standalone?: boolean }).standalone;
  return isStandaloneDisplayMode(mm, navStandalone);
}

function readDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return isDismissedRecently(localStorage.getItem(PWA_DISMISS_KEY), Date.now());
  } catch {
    return false;
  }
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [platform] = useState<InstallPlatform>(() =>
    typeof navigator === "undefined"
      ? "other"
      : detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0)
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(() => readStandalone());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() =>
    readDismissed()
  );
  const [applyUpdateFn, setApplyUpdateFn] = useState<(() => void) | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusMessage, setUpdateStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const cleanupSw = registerTulumiServiceWorker({
      onUpdateAvailable: (fn) => {
        setApplyUpdateFn(() => fn);
        setUpdateStatusMessage("A newer version of Tulumi is ready.");
      },
    });
    return cleanupSw;
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    const mq = window.matchMedia?.("(display-mode: standalone)");
    const onDisplayChange = () => setIsStandalone(readStandalone());
    mq?.addEventListener?.("change", onDisplayChange);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      mq?.removeEventListener?.("change", onDisplayChange);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return "unavailable";
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (outcome === "dismissed") {
        setBannerDismissed(true);
        try {
          localStorage.setItem(PWA_DISMISS_KEY, new Date().toISOString());
        } catch {
          // Ignore storage restrictions
        }
      }
      return outcome;
    } catch {
      return "unavailable";
    }
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(PWA_DISMISS_KEY, new Date().toISOString());
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const applyUpdate = useCallback(() => {
    applyUpdateFn?.();
  }, [applyUpdateFn]);

  const checkForUpdate = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateStatusMessage(null);
    try {
      const result = await checkForTulumiUpdate();
      if (result === "update-found") {
        setUpdateStatusMessage("Update found — tap Reload to apply it.");
      } else if (result === "up-to-date") {
        setUpdateStatusMessage("You're on the latest version.");
      } else {
        setUpdateStatusMessage("App updates are active on the deployed site.");
      }
    } catch {
      setUpdateStatusMessage("Could not check for updates right now.");
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  const value = useMemo<PwaContextValue>(
    () => ({
      platform,
      isStandalone,
      isOnline,
      canPromptInstall: deferredPrompt !== null,
      bannerDismissed,
      updateAvailable: applyUpdateFn !== null,
      checkingUpdate,
      updateStatusMessage,
      promptInstall,
      dismissBanner,
      applyUpdate,
      checkForUpdate,
    }),
    [
      platform,
      isStandalone,
      isOnline,
      deferredPrompt,
      bannerDismissed,
      applyUpdateFn,
      checkingUpdate,
      updateStatusMessage,
      promptInstall,
      dismissBanner,
      applyUpdate,
      checkForUpdate,
    ]
  );

  return createElement(PwaContext.Provider, { value }, children);
}

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error("usePwa must be used within a PwaProvider");
  }
  return ctx;
}
