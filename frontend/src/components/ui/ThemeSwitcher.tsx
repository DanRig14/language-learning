import { useTheme, type ThemePreference } from "../../context/ThemeContext";

const OPTIONS: Array<{ id: ThemePreference; label: string; icon: string }> = [
  { id: "light", label: "Light", icon: "☀" },
  { id: "dark", label: "Dark", icon: "☾" },
  { id: "system", label: "System", icon: "◐" },
];

export interface ThemeSwitcherProps {
  variant?: "segmented" | "compact";
  className?: string;
}

/**
 * Reusable Light / Dark / System theme control.
 * Updates immediately via ThemeContext without a page reload and persists across refreshes.
 */
export function ThemeSwitcher({
  variant = "segmented",
  className = "",
}: ThemeSwitcherProps) {
  const { theme, resolvedTheme, setTheme, cycleTheme } = useTheme();

  if (variant === "compact") {
    const activeOpt = OPTIONS.find((o) => o.id === theme) ?? OPTIONS[2];
    return (
      <button
        type="button"
        onClick={cycleTheme}
        aria-label={`Theme: ${activeOpt.label} (click to switch)`}
        title={`Theme: ${activeOpt.label} (${resolvedTheme} active) — click to switch`}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-bluejp-soft bg-bluejp-mist px-2.5 py-1.5 text-xs font-bold text-ink-heading transition hover:bg-bluejp-pale ${className}`}
      >
        <span aria-hidden="true">{activeOpt.icon}</span>
        <span>{activeOpt.label}</span>
      </button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className={`inline-flex items-center gap-1 rounded-xl border border-warmgray bg-linen p-1 ${className}`}
    >
      {OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(opt.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              active
                ? "bg-bluejp-pale text-ink-heading shadow-subtle ring-1 ring-dusty-border/60"
                : "text-ink-secondary hover:bg-ivory hover:text-ink-heading"
            }`}
          >
            <span aria-hidden="true">{opt.icon}</span>
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
