import { shouldUseTwoColumnChoices } from "../../utils/mobileLayout";
import { CheckIcon, CloseIcon } from "./TulumiIcons";

export interface ChoiceItem {
  value: string;
  label: string;
  sublabel?: string;
  isJapanese?: boolean;
  shortcut?: string | number;
}

/**
 * Responsive iPhone-first multiple-choice answer grid.
 *
 * - Automatically picks 2 columns for short kana/words (keeping >= 52px tap targets & crisp readable JP text)
 *   and 1 column for full sentences.
 * - Communicates correctness via icon + semantic border/tint (never color alone).
 */
export function AnswerChoiceGrid({
  choices,
  selectedValue,
  correctValue,
  revealed = false,
  disabled = false,
  forceColumns,
  onSelect,
}: {
  choices: ChoiceItem[];
  selectedValue?: string | null;
  correctValue?: string | null;
  revealed?: boolean;
  disabled?: boolean;
  forceColumns?: 1 | 2;
  onSelect: (value: string) => void;
}) {
  const twoCol =
    forceColumns === 2
      ? true
      : forceColumns === 1
      ? false
      : shouldUseTwoColumnChoices(choices.map((c) => c.label));

  return (
    <div
      className={`grid gap-2 sm:gap-2.5 ${
        twoCol ? "grid-cols-2" : "grid-cols-1"
      }`}
    >
      {choices.map((choice, idx) => {
        const isSelected = selectedValue === choice.value;
        const isCorrectOption = revealed && Boolean(correctValue) && choice.value === correctValue;
        const isWrongPick = revealed && isSelected && !isCorrectOption;

        let stateCls =
          "border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border hover:bg-bluejp-mist active:scale-[0.99]";
        if (isCorrectOption) {
          stateCls =
            "border-greenjp-border bg-greenjp-soft text-greenjp-deep ring-1 ring-greenjp-border animate-correct-pulse";
        } else if (isWrongPick) {
          stateCls =
            "border-coraljp-border bg-coraljp-soft text-coraljp-text ring-1 ring-coraljp-border animate-incorrect-nudge";
        } else if (isSelected && !revealed) {
          stateCls =
            "border-bluejp bg-bluejp-pale text-bluejp-deep ring-1 ring-bluejp-border";
        } else if (revealed) {
          stateCls = "border-warmgray/70 bg-cream/70 text-ink-secondary opacity-75";
        }

        const badge = choice.shortcut ?? idx + 1;

        return (
          <button
            key={`${choice.value}-${idx}`}
            type="button"
            disabled={disabled || revealed}
            onClick={() => onSelect(choice.value)}
            aria-pressed={isSelected}
            className={`flex min-h-[52px] w-full items-center gap-2.5 rounded-2xl border-2 px-3.5 py-2.5 text-left transition duration-150 disabled:cursor-default ${
              twoCol ? "justify-center text-center" : "justify-between"
            } ${stateCls}`}
          >
            <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-warmgray/80 bg-cream/90 text-[11px] font-extrabold text-ink-label md:inline-flex">
              {badge}
            </span>

            <span className={`min-w-0 flex-1 ${twoCol ? "text-center" : ""}`}>
              <span
                className={`block leading-snug ${
                  choice.isJapanese
                    ? twoCol
                      ? "font-jp text-xl font-extrabold sm:text-2xl"
                      : "font-jp text-base font-bold sm:text-lg"
                    : "text-sm font-bold sm:text-[15px]"
                }`}
              >
                {choice.label}
              </span>
              {choice.sublabel && (
                <span className="mt-0.5 block text-xs font-medium text-ink-secondary">
                  {choice.sublabel}
                </span>
              )}
            </span>

            {isCorrectOption && (
              <span
                aria-label="Correct"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-greenjp-bright text-botanical-fg"
              >
                <CheckIcon size={14} />
              </span>
            )}
            {isWrongPick && (
              <span
                aria-label="Incorrect"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-coraljp text-ink-heading"
              >
                <CloseIcon size={13} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
