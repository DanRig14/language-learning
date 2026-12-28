import { useEffect, useRef } from "react";
import {
  isEditableTarget,
  resolveLearningShortcut,
  type ShortcutTargetLike,
} from "./learningShortcutCore";

export { isEditableTarget, resolveLearningShortcut } from "./learningShortcutCore";
export type {
  ShortcutAction,
  ShortcutDecisionInput,
  ShortcutTargetLike,
} from "./learningShortcutCore";

export interface UseLearningShortcutsOptions {
  enabled?: boolean;
  isModalOpen?: boolean;
  optionCount?: number;
  hasSelectedAnswer?: boolean;
  feedbackVisible?: boolean;
  canContinueWhenNoFeedback?: boolean;
  isBusy?: boolean;
  onSelectOption?: (index: number) => void;
  onSubmit?: () => void;
  onContinue?: () => void;
  onReplayAudio?: () => void;
  onToggleHint?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onEscape?: () => void;
  onToggleHelp?: () => void;
}

/**
 * Reusable global keyboard shortcut listener for Tulumi lessons, quizzes, flashcards, and games.
 * Registers once, cleans up cleanly on unmount, and uses a ref so handlers always stay fresh.
 */
export function useLearningShortcuts(options: UseLearningShortcutsOptions): void {
  const optsRef = useRef(options);
  optsRef.current = options;

  const enabled = options.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;

    function handleKeyDown(e: KeyboardEvent) {
      const o = optsRef.current;
      const action = resolveLearningShortcut({
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        repeat: e.repeat,
        isEditable: isEditableTarget(e.target as ShortcutTargetLike | null),
        isModalOpen: Boolean(o.isModalOpen),
        optionCount: o.optionCount ?? 0,
        hasSelectedAnswer: Boolean(o.hasSelectedAnswer),
        feedbackVisible: Boolean(o.feedbackVisible),
        canContinueWhenNoFeedback: Boolean(o.canContinueWhenNoFeedback),
        isBusy: Boolean(o.isBusy),
        hasAudio: Boolean(o.onReplayAudio),
        hasHint: Boolean(o.onToggleHint),
        hasPrevNext: Boolean(o.onPrev || o.onNext),
      });

      if (action.type === "none") return;

      switch (action.type) {
        case "select_option":
          e.preventDefault();
          o.onSelectOption?.(action.index);
          break;
        case "submit":
          e.preventDefault();
          o.onSubmit?.();
          break;
        case "continue":
          e.preventDefault();
          o.onContinue?.();
          break;
        case "replay_audio":
          e.preventDefault();
          o.onReplayAudio?.();
          break;
        case "toggle_hint":
          e.preventDefault();
          o.onToggleHint?.();
          break;
        case "prev":
          if (o.onPrev) {
            e.preventDefault();
            o.onPrev();
          }
          break;
        case "next":
          if (o.onNext) {
            e.preventDefault();
            o.onNext();
          }
          break;
        case "escape":
          if (o.onEscape) {
            e.preventDefault();
            o.onEscape();
          }
          break;
        case "toggle_help":
          if (o.onToggleHelp) {
            e.preventDefault();
            o.onToggleHelp();
          }
          break;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}
