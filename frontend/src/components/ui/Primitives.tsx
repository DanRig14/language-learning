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
  | "lavender";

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
    ivory: "bg-ivory border-warmgray/90 text-ink",
    cream: "bg-cream border-warmgray/90 text-ink",
    linen: "bg-linen border-warmgray text-ink",
    pale: "bg-bluejp-pale border-bluejp-soft text-ink",
    grayblue: "bg-grayblue border-bluejp-soft text-ink",
    soft: "bg-bluejp-pale border-bluejp-muted/60 text-ink",
    slate: "bg-bluejp-pale border-dusty-border/80 text-ink-heading",
    champagne: "bg-champagne-soft border-champagne-border/85 text-ink",
    mint: "bg-sage border-sage-border/85 text-ink",
    sage: "bg-sage border-sage-border/85 text-ink",
    tulip: "bg-tulip border-tulip-border/85 text-ink",
    peach: "bg-tulip border-tulip-border/85 text-ink",
    lavender: "bg-lavender border-lavender-border/80 text-ink",
  };

  return (
    <div
      className={`rounded-2xl border shadow-layered transition-all duration-200 ${toneCls[tone]} ${
        interactive
          ? "hover:-translate-y-0.5 hover:border-dusty-border hover:shadow-layered-lg"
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
      "border border-dusty-border bg-dusty text-ink-heading hover:bg-dusty-hover active:translate-y-px shadow-subtle",
    secondary:
      "border border-bluejp-soft bg-bluejp-pale text-ink-heading hover:bg-bluejp-soft/80 active:translate-y-px",
    subtle:
      "border border-warmgray bg-cream text-ink-heading hover:bg-linen active:translate-y-px",
    outline:
      "border border-bluejp-soft bg-ivory text-ink-heading hover:border-dusty-border hover:bg-bluejp-mist",
    ghost:
      "border border-transparent text-ink-label hover:bg-bluejp-pale/75 hover:text-ink-heading",
    champagne:
      "border border-champagne-border bg-champagne text-ink-heading hover:bg-champagne-accent/85 active:translate-y-px shadow-subtle",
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
  | "lavender";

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
    dusty: "bg-dusty text-ink-heading border-dusty-border/80",
    slate: "bg-bluejp-pale text-ink-heading border-slatejp/40",
    pale: "bg-bluejp-pale text-ink-label border-bluejp-soft",
    champagne: "bg-champagne-soft text-champagne-deep border-champagne-border",
    neutral: "bg-grayblue text-ink-label border-bluejp-soft/90",
    umber: "bg-umber-soft text-umber border-umber/35",
    mint: "bg-sage text-sage-deep border-sage-border",
    sage: "bg-sage text-sage-deep border-sage-border",
    tulip: "bg-tulip text-tulip-deep border-tulip-border",
    peach: "bg-tulip text-tulip-deep border-tulip-border",
    lavender: "bg-lavender text-ink-heading border-lavender-border",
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
      className={`mb-8 rounded-3xl border px-5 py-5 shadow-subtle sm:px-7 sm:py-6 ${accentRuleCls}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          {eyebrow && (
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.13em] text-ink-label">
              <span className="h-1.5 w-1.5 rounded-full bg-dusty-strong" />
              <span>{eyebrow}</span>
            </div>
          )}
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.025em] text-ink-heading sm:text-3xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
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
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-lg font-extrabold tracking-[-0.02em] text-ink-heading">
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
  tone = "dusty",
  height = "h-2.5",
}: {
  value: number;
  max: number;
  tone?: "slate" | "dusty" | "muted" | "champagne" | "mint" | "sage" | "peach";
  height?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fillCls = {
    slate: "bg-slatejp",
    dusty: "bg-dusty-strong",
    muted: "bg-bluejp-muted",
    champagne: "bg-champagne-accent",
    mint: "bg-sage-deep",
    sage: "bg-sage-deep",
    peach: "bg-tulip-accent",
  }[tone];

  return (
    <div
      className={`w-full overflow-hidden rounded-full border border-bluejp-soft/80 bg-ivory ${height}`}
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
          className="stroke-bluejp-pale"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-slatejp transition-all duration-700 ease-out"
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
