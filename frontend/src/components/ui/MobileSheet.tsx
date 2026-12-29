import { useEffect, type ReactNode } from "react";
import { CloseIcon } from "./TulumiIcons";

/**
 * Accessible mobile-first bottom sheet (renders as a centered dialog on larger screens).
 * Honors iPhone bottom safe areas and supports Escape + backdrop dismissal.
 */
export function MobileSheet({
  open,
  title,
  subtitle,
  onClose,
  maxWidthClass = "sm:max-w-lg",
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-heading/35 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        className={`animate-soft-pop flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-warmgray bg-ivory shadow-layered-lg sm:rounded-3xl ${maxWidthClass}`}
      >
        {/* Subtle drag-handle cue on mobile */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-warmgray" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-warmgray px-4 pb-3 pt-2.5 sm:px-5 sm:pt-4">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold tracking-tight text-ink-heading">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-ink-secondary">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading hover:bg-bluejp-mist"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          {children}
        </div>
      </div>
    </div>
  );
}
