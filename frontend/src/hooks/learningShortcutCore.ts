export interface ShortcutTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/**
 * Pure helper to determine whether keyboard shortcuts should be suppressed
 * because the user is typing inside an editable field.
 */
export function isEditableTarget(target: ShortcutTargetLike | null): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  const role = target.getAttribute?.("role")?.toLowerCase();
  if (role === "textbox") return true;
  return false;
}

export interface ShortcutDecisionInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isEditable: boolean;
  isModalOpen: boolean;
  optionCount: number;
  hasSelectedAnswer: boolean;
  feedbackVisible: boolean;
  canContinueWhenNoFeedback: boolean;
  isBusy: boolean;
  hasAudio: boolean;
  hasHint: boolean;
  hasPrevNext: boolean;
}

export type ShortcutAction =
  | { type: "none" }
  | { type: "select_option"; index: number }
  | { type: "submit" }
  | { type: "continue" }
  | { type: "replay_audio" }
  | { type: "toggle_hint" }
  | { type: "prev" }
  | { type: "next" }
  | { type: "escape" }
  | { type: "toggle_help" };

/**
 * Pure decision function for Tulumi keyboard shortcuts.
 * Guarantees:
 * - Space NEVER selects an answer or skips an unanswered question.
 * - Enter NEVER submits multiple times or while busy.
 * - Number keys 1-4 ONLY work when feedback is hidden and index < optionCount.
 * - Browser/OS modifier chords (Cmd/Ctrl/Alt) are never intercepted.
 */
export function resolveLearningShortcut(input: ShortcutDecisionInput): ShortcutAction {
  const {
    key,
    ctrlKey = false,
    metaKey = false,
    altKey = false,
    repeat = false,
    isEditable,
    isModalOpen,
    optionCount,
    hasSelectedAnswer,
    feedbackVisible,
    canContinueWhenNoFeedback,
    isBusy,
    hasAudio,
    hasHint,
    hasPrevNext,
  } = input;

  if (ctrlKey || metaKey || altKey) return { type: "none" };
  if (key === "Escape") return { type: "escape" };
  if (isEditable) return { type: "none" };

  if (key === "?") return { type: "toggle_help" };
  if (isModalOpen) return { type: "none" };

  if (repeat) return { type: "none" };

  if (!feedbackVisible && !isBusy && (key === "1" || key === "2" || key === "3" || key === "4")) {
    const idx = Number(key) - 1;
    if (idx >= 0 && idx < optionCount) {
      return { type: "select_option", index: idx };
    }
    return { type: "none" };
  }

  if (key === " ") {
    if (feedbackVisible && !isBusy) return { type: "continue" };
    if (canContinueWhenNoFeedback && !isBusy) return { type: "continue" };
    return { type: "none" };
  }

  if (key === "Enter") {
    if (isBusy) return { type: "none" };
    if (feedbackVisible) return { type: "continue" };
    if (hasSelectedAnswer) return { type: "submit" };
    if (canContinueWhenNoFeedback) return { type: "continue" };
    return { type: "none" };
  }

  const lower = key.toLowerCase();
  if (lower === "r" && hasAudio) return { type: "replay_audio" };
  if (lower === "h" && hasHint) return { type: "toggle_hint" };
  if (hasPrevNext && key === "ArrowLeft") return { type: "prev" };
  if (hasPrevNext && key === "ArrowRight") return { type: "next" };

  return { type: "none" };
}
