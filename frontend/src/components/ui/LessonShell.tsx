import type { ReactNode } from "react";
import { CloseIcon } from "./TulumiIcons";

/**
 * Unified 100dvh focused learning shell for iPhone-first lessons, quizzes, reviews, and games.
 *
 * - Compact safe-area top bar with exit button, animated progress bar, and optional right slot.
 * - Center stage shrinks/scrolls naturally only when content exceeds the viewport.
 * - Optional pinned bottom action dock with `env(safe-area-inset-bottom)` for one-handed reach.
 */
export function LessonShell({
  progressPct,
  stepLabel,
  title,
  onExit,
  exitLabel = "Exit lesson",
  rightSlot,
  footer,
  banner,
  maxWidthClass = "max-w-2xl",
  children,
}: {
  progressPct: number;
  stepLabel?: string;
  title?: string;
  onExit: () => void;
  exitLabel?: string;
  rightSlot?: ReactNode;
  footer?: ReactNode;
  banner?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(progressPct)));

  return (
    <div className="flex min-h-dvh-safe flex-col bg-cream text-ink">
      {/* Compact Sticky Top Bar */}
      <header
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
        className="sticky top-0 z-20 border-b border-warmgray bg-ivory/95 px-3 pb-2 backdrop-blur-md sm:px-5 sm:pb-2.5"
      >
        <div className={`mx-auto flex ${maxWidthClass} items-center gap-2.5 sm:gap-3`}>
          <button
            type="button"
            onClick={onExit}
            aria-label={exitLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading transition hover:border-bluejp-border hover:bg-bluejp-mist active:scale-95"
          >
            <CloseIcon size={17} />
          </button>

          <div className="min-w-0 flex-1">
            {(title || stepLabel) && (
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold text-ink-label">
                <span className="truncate">{title ?? ""}</span>
                {stepLabel && (
                  <span className="shrink-0 tabular-nums text-ink-secondary">
                    {stepLabel}
                  </span>
                )}
              </div>
            )}
            <div
              role="progressbar"
              aria-valuenow={clamped}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-grayblue"
            >
              <div
                className="h-full rounded-full bg-botanical transition-[width] duration-300 ease-out"
                style={{ width: `${clamped}%` }}
              />
            </div>
          </div>

          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      </header>

      {banner}

      {/* Focused Scroll-Only-When-Needed Main Stage */}
      <main className="flex flex-1 flex-col">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} flex-1 flex-col justify-start px-3 py-3 sm:px-5 sm:py-5`}
        >
          {children}
        </div>
      </main>

      {/* Thumb-Reachable Bottom Action Dock */}
      {footer && (
        <div
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          className="sticky bottom-0 z-20 border-t border-warmgray bg-ivory/95 px-3 pt-2.5 shadow-dock backdrop-blur-md sm:px-5 sm:pt-3"
        >
          <div className={`mx-auto w-full ${maxWidthClass}`}>{footer}</div>
        </div>
      )}
    </div>
  );
}
