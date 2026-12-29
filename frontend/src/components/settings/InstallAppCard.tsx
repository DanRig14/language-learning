import { usePwa } from "../../hooks/usePwa";
import { Badge, Button, Card, SectionHeader } from "../ui/Primitives";
import { CheckIcon } from "../ui/TulumiIcons";

export function InstallAppCard() {
  const {
    platform,
    isStandalone,
    canPromptInstall,
    updateAvailable,
    checkingUpdate,
    updateStatusMessage,
    promptInstall,
    applyUpdate,
    checkForUpdate,
  } = usePwa();

  const appVersion =
    typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "dev";

  return (
    <Card tone="ivory" className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="Install Tulumi App"
          subtitle="Launch Tulumi from your Home Screen or desktop for a calm, full-screen study experience"
        />
        <Badge tone={isStandalone ? "sage" : "pale"}>
          {isStandalone ? "Installed · App Mode" : `Web · v${appVersion}`}
        </Badge>
      </div>

      {isStandalone ? (
        <div className="mt-2 flex items-start gap-3 rounded-2xl border border-greenjp-border bg-greenjp-soft p-4">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-botanical text-botanical-fg">
            <CheckIcon size={15} />
          </span>
          <div className="text-sm text-ink-heading">
            <div className="font-bold">Tulumi is running as an installed app</div>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Your account, lessons, and SRS progress stay synced whenever you are connected to the internet.
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-2 grid gap-4 md:grid-cols-2">
          {/* iPhone / iPad Instructions */}
          <div className="rounded-2xl border border-pinkjp-border bg-pinkjp-soft/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-ink-heading">
                iPhone &amp; iPad (Safari)
              </h3>
              {(platform === "ios-safari" || platform === "ios-other") && (
                <Badge tone="tulip">Your device</Badge>
              )}
            </div>

            {platform === "ios-other" && (
              <p className="mt-2 rounded-xl border border-yellowjp-border bg-yellowjp-soft px-3 py-2 text-xs font-semibold text-ink-heading">
                You appear to be using another iOS browser. Copy this link and open it in <strong>Safari</strong> to add Tulumi to your Home Screen.
              </p>
            )}

            <ol className="mt-3 space-y-2 text-xs text-ink-heading">
              <li className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ivory font-extrabold text-ink-heading border border-pinkjp-border">
                  1
                </span>
                <span>
                  Open <strong>Tulumi</strong> in <strong>Safari</strong> on your iPhone.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ivory font-extrabold text-ink-heading border border-pinkjp-border">
                  2
                </span>
                <span>
                  Tap the <strong>Share</strong> icon (square with an arrow pointing up) at the bottom of Safari.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ivory font-extrabold text-ink-heading border border-pinkjp-border">
                  3
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ivory font-extrabold text-ink-heading border border-pinkjp-border">
                  4
                </span>
                <span>
                  Launch Tulumi from its Home Screen icon for a distraction-free, app-like experience.
                </span>
              </li>
            </ol>
          </div>

          {/* Desktop & Android Install */}
          <div className="flex flex-col justify-between rounded-2xl border border-bluejp-soft bg-bluejp-mist p-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-ink-heading">
                  Desktop &amp; Android
                </h3>
                {(platform === "desktop-chromium" ||
                  platform === "android-chromium") && (
                  <Badge tone="pale">Supported</Badge>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                In Chrome, Edge, or other Chromium browsers, you can install Tulumi into its own app window for quick daily study.
              </p>
              {!canPromptInstall && (
                <p className="mt-2 text-xs text-ink-secondary">
                  Look for the <strong>Install</strong> icon in your browser&apos;s address bar, or open the browser menu and select <strong>Install Tulumi</strong>.
                </p>
              )}
            </div>

            {canPromptInstall && (
              <div className="mt-4">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void promptInstall()}
                >
                  Install Tulumi
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Offline Note + App Updates */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warmgray bg-cream px-4 py-3">
        <div className="text-xs text-ink-secondary">
          <span className="font-bold text-ink-heading">Version {appVersion}</span>
          {" · "}
          Lessons, reviews, audio, and progress sync require an internet connection.
          {updateStatusMessage && (
            <span className="mt-1 block font-semibold text-slatejp">
              {updateStatusMessage}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {updateAvailable ? (
            <Button size="sm" variant="primary" onClick={applyUpdate}>
              Reload to Update
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={checkingUpdate}
              onClick={() => void checkForUpdate()}
            >
              {checkingUpdate ? "Checking…" : "Check for Updates"}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
