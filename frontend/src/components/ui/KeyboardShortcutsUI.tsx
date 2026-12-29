import { useState } from "react";
import { isSfxMuted, setSfxMuted } from "../../utils/tulumiSfx";
import { CloseIcon } from "./TulumiIcons";

/**
 * Unobtrusive desktop-only keyboard shortcut badge placed inside interactive answer cards.
 */
export function KeyBadge({ k, className = "" }: { k: string; className?: string }) {
  return (
    <kbd
      aria-hidden="true"
      className={`hidden h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md border border-warmgray bg-ivory/90 px-1 font-sans text-[10px] font-extrabold text-ink-label shadow-subtle sm:inline-flex ${className}`}
    >
      {k}
    </kbd>
  );
}

export interface ShortcutHintItem {
  key: string;
  label: string;
}

/**
 * Quiet bottom keyboard hints bar with optional Sound Effects mute toggle and "? Shortcuts" trigger.
 * Hidden on narrow mobile viewports where touch targets are primary.
 */
export function ShortcutsHintBar({
  items,
  onOpenHelp,
  className = "",
}: {
  items: ShortcutHintItem[];
  onOpenHelp: () => void;
  className?: string;
}) {
  const [muted, setMuted] = useState(() => isSfxMuted());

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
  }

  return (
    <div
      className={`mt-4 hidden flex-wrap items-center justify-between gap-2 rounded-2xl border border-warmgray/80 bg-ivory/80 px-3.5 py-2 text-[11px] font-semibold text-ink-secondary sm:flex ${className}`}
    >
      <div className="hidden flex-wrap items-center gap-3 sm:flex">
        {items.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md border border-warmgray bg-cream px-1.5 font-sans text-[10px] font-extrabold text-ink-heading">
              {item.key}
            </kbd>
            <span>{item.label}</span>
          </span>
        ))}
      </div>

      <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? "Unmute feedback sounds" : "Mute feedback sounds"}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-warmgray bg-cream px-2.5 text-[11px] font-bold text-ink-secondary transition hover:border-slatejp hover:text-ink-heading"
        >
          <span>{muted ? "SFX: Off" : "SFX: On"}</span>
        </button>

        <button
          type="button"
          onClick={onOpenHelp}
          className="hidden min-h-[32px] items-center gap-1 rounded-lg border border-warmgray bg-cream px-2.5 text-[11px] font-bold text-ink-secondary transition hover:border-slatejp hover:text-ink-heading sm:inline-flex"
        >
          <kbd className="font-sans text-[10px] font-extrabold text-ink-heading">?</kbd>
          <span>Shortcuts</span>
        </button>
      </div>
    </div>
  );
}

const ALL_SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: "1 – 4", desc: "Select a multiple-choice answer option" },
  { keys: "Enter", desc: "Submit selected answer or continue after feedback" },
  { keys: "Space", desc: "Advance to the next screen after feedback (never skips)" },
  { keys: "R", desc: "Replay the current Japanese audio" },
  { keys: "H", desc: "Show or hide a hint / mnemonic reminder" },
  { keys: "← / →", desc: "Navigate between flashcards or teaching slides" },
  { keys: "Esc", desc: "Close this panel or exit the current activity" },
  { keys: "?", desc: "Open or close this keyboard shortcuts guide" },
];

export function ShortcutsHelpModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tulumi-shortcuts-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/40 p-4 backdrop-blur-sm"
    >
      <div className="animate-soft-pop w-full max-w-md rounded-3xl border border-bluejp-soft bg-ivory p-6 shadow-layered-lg">
        <div className="flex items-center justify-between gap-2 border-b border-warmgray pb-3">
          <div>
            <h2
              id="tulumi-shortcuts-title"
              className="text-base font-extrabold text-ink-heading"
            >
              Keyboard Shortcuts
            </h2>
            <p className="text-xs text-ink-secondary">
              Study faster on desktop — shortcuts are always optional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts guide"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading hover:bg-bluejp-pale"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <ul className="mt-4 space-y-2.5">
          {ALL_SHORTCUTS.map((s) => (
            <li
              key={s.keys}
              className="flex items-center justify-between gap-3 rounded-xl border border-warmgray bg-cream px-3 py-2 text-xs"
            >
              <span className="font-medium text-ink-secondary">{s.desc}</span>
              <kbd className="shrink-0 rounded-lg border border-bluejp-soft bg-ivory px-2 py-0.5 font-sans text-[11px] font-extrabold text-ink-heading">
                {s.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-[11px] text-ink-muted">
          Shortcuts automatically pause while you type in Japanese or English text fields.
        </p>
      </div>
    </div>
  );
}
