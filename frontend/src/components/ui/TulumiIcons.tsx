import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function BaseIcon({
  size = 18,
  className = "",
  children,
  ...props
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...props}
    >
      {children}
    </svg>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6" />
    </BaseIcon>
  );
}

export function PathIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="6" cy="19" r="2.5" />
      <circle cx="18" cy="5" r="2.5" />
      <path d="M8.5 19H13a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h4.5" />
    </BaseIcon>
  );
}

export function ReviewIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 12a9 9 0 0 1 15.5-6.3" />
      <path d="M18.5 3v4h-4" />
      <path d="M21 12a9 9 0 0 1-15.5 6.3" />
      <path d="M5.5 21v-4h4" />
    </BaseIcon>
  );
}

export function KanaIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M9 10h6" />
      <path d="M12 8v8" />
      <path d="M9.5 14.5c1.5 1.2 4.5 1.2 5.5-.5" />
    </BaseIcon>
  );
}

export function CardsIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="3" y="6" width="14" height="14" rx="3" />
      <path d="M7 6V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2" />
    </BaseIcon>
  );
}

export function KanjiIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 6h16" />
      <path d="M12 4v4" />
      <rect x="6" y="10" width="12" height="10" rx="2" />
      <path d="M6 15h12" />
      <path d="M12 10v10" />
    </BaseIcon>
  );
}

export function GrammarIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 7h10" />
      <path d="M4 12h16" />
      <path d="M4 17h12" />
      <circle cx="18" cy="7" r="2" />
    </BaseIcon>
  );
}

export function BookOpenIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 6.5A2.5 2.5 0 0 1 5 4h5.5a2 2 0 0 1 1.5.7A2 2 0 0 1 13.5 4H19a2.5 2.5 0 0 1 2.5 2.5V19a1.5 1.5 0 0 1-1.5 1.5h-6.5a2 2 0 0 0-1.5.7 2 2 0 0 0-1.5-.7H4A1.5 1.5 0 0 1 2.5 19V6.5Z" />
      <path d="M12 5v15.5" />
    </BaseIcon>
  );
}

export function SentenceIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 3V7a2 2 0 0 1 2-2Z" />
      <path d="M8 10h8" />
      <path d="M8 13.5h5" />
    </BaseIcon>
  );
}

export function ChartIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 20h16" />
      <rect x="6" y="12" width="3" height="8" rx="1" />
      <rect x="11" y="8" width="3" height="12" rx="1" />
      <rect x="16" y="4" width="3" height="16" rx="1" />
    </BaseIcon>
  );
}

export function LibraryRefIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 4h4v16H5z" />
      <path d="M9 6h4v14H9z" />
      <path d="M13 8l5-1 2 13-5 1z" />
    </BaseIcon>
  );
}

export function FlameIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3c.5 3.5-2.5 5-2.5 8a3.5 3.5 0 0 0 7 0c0-2-1-3.5-1.8-4.5.3 1.4-.5 2.5-1.4 2.8.8-2.2.4-4.5-1.3-6.3Z" />
      <path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-3.5-2.5-6-3.5-7-.2 2.2-1.2 3.5-2.5 3.8.5-2.6-.2-5.5-2.2-7.8C7.6 6.2 5.5 10.2 5.5 14.5A6.5 6.5 0 0 0 12 21Z" />
    </BaseIcon>
  );
}

export function StarIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3.5l2.6 5.3 5.9.8-4.3 4.2 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.2 5.9-.8L12 3.5Z" />
    </BaseIcon>
  );
}

export function ShieldSnowIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z" />
      <path d="M12 8v8" />
      <path d="M9 10l6 4" />
      <path d="M15 10l-6 4" />
    </BaseIcon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </BaseIcon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M7 5.5l11 6.5-11 6.5V5.5Z" />
    </BaseIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </BaseIcon>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4.5a2 2 0 0 0 0 4H7" />
      <path d="M17 6h2.5a2 2 0 0 1 0 4H17" />
      <path d="M12 14v5" />
      <path d="M8.5 20h7" />
    </BaseIcon>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 9.5h3.5L13 5.5v13l-4.5-4H5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" />
      <path d="M16.5 9a4.5 4.5 0 0 1 0 6" />
      <path d="M19 6.5a8 8 0 0 1 0 11" />
    </BaseIcon>
  );
}

export function MicIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3" />
      <path d="M8.5 21h7" />
    </BaseIcon>
  );
}

export function PenIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </BaseIcon>
  );
}

export function JlptIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="9" r="5" />
      <path d="M9.5 13.5 8 21l4-2 4 2-1.5-7.5" />
      <path d="M10.2 9.1 11.4 10.3 14 7.7" />
    </BaseIcon>
  );
}

export function ImmersionIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8" />
      <path d="M3.6 15h16.8" />
      <path d="M12 3a13 13 0 0 0 0 18" />
      <path d="M12 3a13 13 0 0 1 0 18" />
    </BaseIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </BaseIcon>
  );
}

export function BookmarkIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.8L6 21V4.5Z" />
    </BaseIcon>
  );
}

export function SproutIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 21V11" />
      <path d="M12 13C7.5 13 5 10 5 6c4 0 7 2.5 7 7Z" />
      <path d="M12 11c4.5 0 7-3 7-7-4 0-7 2.5-7 7Z" />
    </BaseIcon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </BaseIcon>
  );
}

export function ArcadeIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="3" y="6" width="18" height="12" rx="4" />
      <path d="M8 10v4" />
      <path d="M6 12h4" />
      <circle cx="15.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="13" r="0.9" fill="currentColor" stroke="none" />
    </BaseIcon>
  );
}
