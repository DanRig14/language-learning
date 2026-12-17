import { useEffect, useRef, useState } from "react";
import {
  convertRomaji,
  romajiToKana,
  type KanaOutputMode,
} from "../utils/romajiIme";

export type JapaneseInputMode = "hiragana" | "katakana" | "romaji" | "direct";

export interface JapaneseInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (finalValue: string) => void;
  mode?: JapaneseInputMode;
  onModeChange?: (mode: JapaneseInputMode) => void;
  allowModeSwitch?: boolean;
  allowedModes?: JapaneseInputMode[];
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  status?: "idle" | "correct" | "incorrect" | "incomplete";
  label?: string;
  helperText?: string;
  size?: "md" | "lg";
}

const MODE_LABELS: Record<JapaneseInputMode, { label: string; sample: string }> = {
  hiragana: { label: "Hiragana", sample: "あ" },
  katakana: { label: "Katakana", sample: "ア" },
  romaji: { label: "Romaji", sample: "abc" },
  direct: { label: "JP Keyboard", sample: "漢" },
};

/**
 * Reusable Tulumi Japanese input component.
 *
 * In `hiragana` or `katakana` mode, converts romaji into kana live as the learner types
 * while keeping incomplete syllables (like "k", "sh", "ts", "n") pending so they are never
 * prematurely turned into the wrong character.
 */
export function JapaneseInput({
  value,
  onChange,
  onSubmit,
  mode = "hiragana",
  onModeChange,
  allowModeSwitch = false,
  allowedModes = ["hiragana", "katakana", "direct"],
  placeholder,
  disabled = false,
  autoFocus = false,
  status = "idle",
  label,
  helperText,
  size = "lg",
}: JapaneseInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [internalMode, setInternalMode] = useState<JapaneseInputMode>(mode);
  const [isComposing, setIsComposing] = useState(false);

  const activeMode = onModeChange ? mode : internalMode;

  useEffect(() => {
    setInternalMode(mode);
  }, [mode]);

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRef.current?.focus();
    }
  }, [autoFocus, disabled]);

  function setMode(next: JapaneseInputMode) {
    if (onModeChange) onModeChange(next);
    else setInternalMode(next);
    inputRef.current?.focus();
  }

  function handleChange(raw: string) {
    if (isComposing || activeMode === "romaji" || activeMode === "direct") {
      onChange(raw);
      return;
    }
    const { committed, pending } = convertRomaji(raw, {
      mode: activeMode as KanaOutputMode,
      final: false,
      punctuation: true,
    });
    onChange(committed + pending);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !isComposing) {
      e.preventDefault();
      if (disabled) return;
      const finalized =
        activeMode === "hiragana" || activeMode === "katakana"
          ? romajiToKana(value, activeMode, false)
          : value;
      if (finalized !== value) {
        onChange(finalized);
      }
      onSubmit?.(finalized);
    }
  }

  const livePreview =
    activeMode === "hiragana" || activeMode === "katakana"
      ? convertRomaji(value, { mode: activeMode, final: false, punctuation: true })
      : { committed: value, pending: "" };

  const statusBorder =
    status === "correct"
      ? "border-sage-border bg-sage/45 ring-2 ring-sage-border/50"
      : status === "incorrect"
      ? "border-tulip-border bg-tulip/45 ring-2 ring-tulip-border/50"
      : status === "incomplete"
      ? "border-champagne-border bg-champagne-soft/60 ring-2 ring-champagne-border/50"
      : "border-bluejp-muted bg-ivory focus-within:border-slatejp focus-within:ring-2 focus-within:ring-slatejp/20";

  const defaultPlaceholder =
    activeMode === "hiragana"
      ? "Type in English letters (e.g. gakkou → がっこう)"
      : activeMode === "katakana"
      ? "Type in English letters (e.g. ko-hi- → コーヒー)"
      : activeMode === "romaji"
      ? "Type romaji (e.g. shi, tsu, kya)"
      : "Type directly with your Japanese keyboard";

  return (
    <div className="space-y-2">
      {(label || allowModeSwitch) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {label ? (
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-label">
              {label}
            </span>
          ) : (
            <span />
          )}

          {allowModeSwitch && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-warmgray bg-linen p-0.5">
              {allowedModes.map((m) => {
                const active = activeMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={disabled}
                    onClick={() => setMode(m)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      active
                        ? "bg-dusty text-ink-heading shadow-xs"
                        : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
                    }`}
                  >
                    <span className="font-jp mr-1">{MODE_LABELS[m].sample}</span>
                    {MODE_LABELS[m].label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div
        className={`flex items-center gap-2 rounded-2xl border px-4 transition ${statusBorder} ${
          size === "lg" ? "py-3" : "py-2"
        }`}
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-bluejp-soft bg-bluejp-pale font-jp text-xs font-extrabold text-ink-heading"
        >
          {MODE_LABELS[activeMode].sample}
        </span>

        <input
          ref={inputRef}
          type="text"
          enterKeyHint="send"
          value={value}
          disabled={disabled}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={placeholder ?? defaultPlaceholder}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={(e) => {
            setIsComposing(false);
            handleChange(e.currentTarget.value);
          }}
          className={`min-h-[36px] w-full bg-transparent font-jp font-bold text-ink-heading placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:text-ink-muted focus:outline-none ${
            size === "lg" ? "text-xl sm:text-2xl" : "text-base sm:text-lg"
          }`}
        />

        {value && !disabled && (
          <button
            type="button"
            aria-label="Clear input"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className="min-h-[36px] shrink-0 rounded-lg border border-warmgray bg-cream px-2.5 py-1 text-xs font-bold text-ink-secondary hover:bg-bluejp-pale hover:text-ink-heading"
          >
            Clear
          </button>
        )}
      </div>

      {/* Live Japanese Output Preview */}
      {(activeMode === "hiragana" || activeMode === "katakana") && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-1.5 text-ink-secondary">
            <span className="font-bold text-ink-label">Japanese preview:</span>
            {livePreview.committed || livePreview.pending ? (
              <span className="font-jp text-sm font-extrabold text-ink-heading">
                {livePreview.committed}
                {livePreview.pending && (
                  <span className="ml-0.5 rounded bg-champagne-soft px-1 font-sans text-xs font-bold text-champagne-deep underline decoration-dotted">
                    {livePreview.pending}
                  </span>
                )}
              </span>
            ) : (
              <span className="text-ink-muted">
                {activeMode === "hiragana"
                  ? "Type romaji (nn → ん, kk → っk)"
                  : "Type romaji (- → ー, nn → ン)"}
              </span>
            )}
          </div>
          {helperText && (
            <span className="text-[11px] font-semibold text-ink-secondary">
              {helperText}
            </span>
          )}
        </div>
      )}

      {activeMode !== "hiragana" && activeMode !== "katakana" && helperText && (
        <p className="px-1 text-[11px] font-semibold text-ink-secondary">
          {helperText}
        </p>
      )}
    </div>
  );
}
