import type { ButtonHTMLAttributes, ReactNode } from "react";
import { TulumiMark, TulumiMascot } from "../brand/TulumiBrand";

export type SurfaceTone =
  | "ivory"
  | "cream"
  | "linen"
  | "pale"
  | "grayblue"
  | "soft"
  | "slate"
  | "champagne"
  | "mint"
  | "sage"
  | "tulip"
  | "peach"
  | "lavender"
  | "green"
  | "blue"
  | "pink"
  | "yellow"
  | "coral"
  | "purple"
  | "teal";

export function Card({
  children,
  className = "",
  interactive = false,
  tone = "ivory",
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  tone?: SurfaceTone;
}) {
  const toneCls: Record<SurfaceTone, string> = {
    ivory: "bg-ivory border-warmgray text-ink",
    cream: "bg-cream border-warmgray text-ink",
    linen: "bg-linen border-warmgray text-ink",
    pale: "bg-bluejp-pale border-bluejp-border/80 text-ink",
    grayblue: "bg-grayblue border-bluejp-soft text-ink",
    soft: "bg-bluejp-pale border-bluejp-border/80 text-ink",
    slate: "bg-deepblue-soft border-deepblue-border/80 text-ink-heading",
    champagne: "bg-yellowjp-soft border-yellowjp-border/85 text-ink",
    mint: "bg-greenjp-soft border-greenjp-border/85 text-ink",
    sage: "bg-greenjp-soft border-greenjp-border/85 text-ink",
    tulip: "bg-pinkjp-soft border-pinkjp-border/85 text-ink",
    peach: "bg-coraljp-soft border-coraljp-border/85 text-ink",
    lavender: "bg-purplejp-soft border-purplejp-border/80 text-ink",
    green: "bg-greenjp-soft border-greenjp-border text-ink",
    blue: "bg-bluejp-pale border-bluejp-border text-ink",
    pink: "bg-pinkjp-soft border-pinkjp-border text-ink",
    yellow: "bg-yellowjp-soft border-yellowjp-border text-ink",
    coral: "bg-coraljp-soft border-coraljp-border text-ink",
    purple: "bg-purplejp-soft border-purplejp-border text-ink",
    teal: "bg-tealjp-soft border-tealjp-border text-ink",
  };

  return (
    <div
      className={`rounded-2xl border shadow-layered transition-all duration-200 ${toneCls[tone]} ${
        interactive
          ? "hover:-translate-y-0.5 hover:border-bluejp-border hover:shadow-layered-lg"
          : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "subtle"
  | "outline"
  | "ghost"
  | "champagne";

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
}) {
  const variantCls: Record<ButtonVariant, string> = {
    primary:
      "border border-greenjp-border bg-botanical text-botanical-fg hover:bg-botanical-hover active:translate-y-px shadow-subtle",
    secondary:
      "border border-bluejp-border bg-bluejp-pale text-bluejp-deep hover:bg-bluejp-gray active:translate-y-px",
    subtle:
      "border border-warmgray bg-cream text-ink-heading hover:bg-grayblue active:translate-y-px",
    outline:
      "border border-warmgray bg-ivory text-ink-heading hover:border-bluejp-border hover:bg-bluejp-mist",
    ghost:
      "border border-transparent text-ink-label hover:bg-cream hover:text-ink-heading",
    champagne:
      "border border-yellowjp-border bg-yellowjp-soft text-yellowjp-text hover:bg-yellowjp/60 active:translate-y-px shadow-subtle",
  };

  const sizeCls = {
    sm: "min-h-[40px] px-3.5 py-2 text-xs rounded-xl",
    md: "min-h-[44px] px-4 py-2.5 text-sm rounded-xl",
    lg: "min-h-[48px] px-5 py-3 text-sm rounded-2xl",
  }[size];

  return (
    <button
      {...props}
      className={`inline-flex touch-manipulation items-center justify-center gap-2 font-bold tracking-[-0.01em] transition duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${variantCls[variant]} ${sizeCls} ${className}`}
    >
      {children}
    </button>
  );
}

export type BadgeTone =
  | "dusty"
  | "slate"
  | "pale"
  | "champagne"
  | "neutral"
  | "umber"
  | "mint"
  | "sage"
  | "tulip"
  | "peach"
  | "lavender"
  | "green"
  | "blue"
  | "pink"
  | "yellow"
  | "coral"
  | "purple"
  | "teal";

export function Badge({
  children,
  tone = "pale",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const cls: Record<BadgeTone, string> = {
    dusty: "bg-bluejp-pale text-bluejp-deep border-bluejp-border",
    slate: "bg-deepblue-soft text-deepblue-text border-deepblue-border",
    pale: "bg-bluejp-pale text-bluejp-deep border-bluejp-border",
    champagne: "bg-yellowjp-soft text-yellowjp-text border-yellowjp-border",
    neutral: "bg-grayblue text-ink-label border-warmgray",
    umber: "bg-umber-soft text-umber border-umber/35",
    mint: "bg-greenjp-soft text-greenjp-deep border-greenjp-border",
    sage: "bg-greenjp-soft text-greenjp-deep border-greenjp-border",
    tulip: "bg-pinkjp-soft text-pinkjp-text border-pinkjp-border",
    peach: "bg-coraljp-soft text-coraljp-text border-coraljp-border",
    lavender: "bg-purplejp-soft text-purplejp-text border-purplejp-border",
    green: "bg-greenjp-soft text-greenjp-deep border-greenjp-border",
    blue: "bg-bluejp-pale text-bluejp-deep border-bluejp-border",
    pink: "bg-pinkjp-soft text-pinkjp-text border-pinkjp-border",
    yellow: "bg-yellowjp-soft text-yellowjp-text border-yellowjp-border",
    coral: "bg-coraljp-soft text-coraljp-text border-coraljp-border",
    purple: "bg-purplejp-soft text-purplejp-text border-purplejp-border",
    teal: "bg-tealjp-soft text-tealjp-text border-tealjp-border",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-tight ${cls[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  tone = "pale",
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  tone?: "pale" | "slate" | "grayblue";
}) {
  const accentRuleCls = {
    pale: "border-bluejp-soft bg-bluejp-mist/85",
    grayblue: "border-warmgray bg-ivory/90",
    slate: "border-bluejp-soft bg-bluejp-pale/80",
  }[tone];

  return (
    <header
      className={`mb-4 rounded-2xl border px-4 py-3.5 shadow-subtle sm:mb-7 sm:rounded-3xl sm:px-7 sm:py-5 ${accentRuleCls}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0 max-w-2xl">
          {eyebrow && (
            <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-ink-label sm:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-botanical" />
              <span>{eyebrow}</span>
            </div>
          )}
          <h1 className="text-fluid-title mt-1 font-extrabold tracking-[-0.025em] text-ink-heading">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary sm:text-sm">
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">{actions}</div>
        )}
      </div>
    </header>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:mb-4">
      <div className="min-w-0">
        <h2 className="text-base font-extrabold tracking-[-0.02em] text-ink-heading sm:text-lg">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs font-medium text-ink-secondary">
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  tone = "green",
  height = "h-2.5",
}: {
  value: number;
  max: number;
  tone?:
    | "slate"
    | "dusty"
    | "muted"
    | "champagne"
    | "mint"
    | "sage"
    | "peach"
    | "green"
    | "blue"
    | "pink"
    | "yellow"
    | "coral"
    | "purple"
    | "teal";
  height?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fillCls = {
    slate: "bg-greenjp-bright",
    dusty: "bg-bluejp",
    muted: "bg-bluejp-muted",
    champagne: "bg-yellowjp",
    mint: "bg-greenjp-bright",
    sage: "bg-greenjp-bright",
    peach: "bg-coraljp",
    green: "bg-greenjp-bright",
    blue: "bg-bluejp",
    pink: "bg-pinkjp",
    yellow: "bg-yellowjp",
    coral: "bg-coraljp",
    purple: "bg-purplejp",
    teal: "bg-tealjp",
  }[tone];

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-grayblue ${height}`}
    >
      <div
        className={`h-full rounded-full transition-all duration-500 ease-out ${fillCls}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  max,
  size = 84,
  stroke = 7,
  label,
  sublabel,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label: string;
  sublabel?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const offset = circumference * (1 - ratio);

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-grayblue"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-greenjp-bright transition-all duration-700 ease-out"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-sm font-extrabold text-ink-heading">{label}</span>
        {sublabel && (
          <span className="text-[10px] font-bold text-ink-label">{sublabel}</span>
        )}
      </div>
    </div>
  );
}

export function LoadingState({
  message = "Preparing your garden...",
}: {
  message?: string;
}) {
  return (
    <div className="rounded-3xl border border-bluejp-soft bg-ivory/90 px-8 py-14 text-center shadow-subtle">
      <div className="mx-auto inline-flex items-center justify-center rounded-2xl border border-bluejp-soft bg-bluejp-mist p-2.5">
        <TulumiMark size={38} />
      </div>
      <p className="mt-3.5 text-sm font-bold text-ink-heading">{message}</p>
      <p className="mt-0.5 text-xs font-medium text-ink-secondary">
        Tulumi · Grow your Japanese, one word at a time
      </p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-bluejp-muted/70 bg-ivory/80 px-6 py-10 text-center">
      <div className="flex justify-center">
        <TulumiMascot mood="encouraging" stage="sprout" size={74} />
      </div>
      <h3 className="mt-3 text-base font-extrabold text-ink-heading">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-ink-secondary">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
