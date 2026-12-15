import { type VocabDisplayMode } from "../utils/vocabDisplay";

export function VocabDisplayToggle({
  mode,
  onChange,
  saving = false,
}: {
  mode: VocabDisplayMode;
  onChange: (next: VocabDisplayMode) => void;
  saving?: boolean;
}) {
  const options: Array<{ value: VocabDisplayMode; label: string; hint: string }> = [
    {
      value: "kana_first",
      label: "Kana-First (Beginner)",
      hint: "Shows easy phonetic spelling first (e.g., たべる) with kanji as a helpful reference.",
    },
    {
      value: "furigana",
      label: "Kanji + Readings",
      hint: "Shows standard kanji with small pronunciation guides (furigana) above each word.",
    },
    {
      value: "standard",
      label: "Standard Japanese",
      hint: "Shows natural kanji spelling the way it appears in everyday Japanese books and signs.",
    },
  ];

  const activeOption = options.find((o) => o.value === mode) ?? options[0];

  return (
    <div className="space-y-1.5">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-warmgray bg-linen p-1">
        <span className="px-2 text-[11px] font-bold text-ink-label">Word Display:</span>
        {options.map((opt) => {
          const active = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={saving}
              title={opt.hint}
              onClick={() => onChange(opt.value)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition duration-150 ${
                active
                  ? "bg-dusty text-ink-heading shadow-sm ring-1 ring-slatejp/25"
                  : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] font-medium text-ink-secondary">
        {activeOption.hint}
      </p>
    </div>
  );
}
