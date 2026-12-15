import { type ReadingBookSummary } from "../../api/reading";

const PALETTES: Record<
  string,
  { bg: string; spine: string; border: string; motif: string; accent: string }
> = {
  dusty: {
    bg: "from-[#DCE5ED] to-[#EDF2F6] dark:from-[#263443] dark:to-[#2F4053]",
    spine: "bg-[#B7C8D8] dark:bg-[#3A4E64]",
    border: "border-[#9EB6CC] dark:border-[#49607A]",
    motif: "#7189A5",
    accent: "#D7C69A",
  },
  slate: {
    bg: "from-[#D5E1EC] to-[#EAEFF4] dark:from-[#233140] dark:to-[#2C3C4E]",
    spine: "bg-[#A9BED2] dark:bg-[#35485D]",
    border: "border-[#8FA6BC] dark:border-[#475E76]",
    motif: "#91A9C5",
    accent: "#D6A18D",
  },
  champagne: {
    bg: "from-[#EFE6CF] to-[#FAF5E8] dark:from-[#363022] dark:to-[#433B2A]",
    spine: "bg-[#DECFA8] dark:bg-[#524730]",
    border: "border-[#C4B07B] dark:border-[#786842]",
    motif: "#D7BD7A",
    accent: "#91A9C5",
  },
  grayblue: {
    bg: "from-[#E6ECEF] to-[#F4F6F8] dark:from-[#242F3B] dark:to-[#2D3A48]",
    spine: "bg-[#C7D2DB] dark:bg-[#384756]",
    border: "border-[#B0C0CE] dark:border-[#495B6E]",
    motif: "#91A9C5",
    accent: "#A9B9A5",
  },
  cream: {
    bg: "from-[#F6EFE2] to-[#FAF8F3] dark:from-[#2A2F38] dark:to-[#323A46]",
    spine: "bg-[#E4DAC4] dark:bg-[#3F4855]",
    border: "border-[#CFC6B4] dark:border-[#515C6B]",
    motif: "#B2BFCC",
    accent: "#D6A18D",
  },
  mist: {
    bg: "from-[#E2ECE8] to-[#F3F7F5] dark:from-[#22322D] dark:to-[#2A3E38]",
    spine: "bg-[#BBD0C4] dark:bg-[#364F46]",
    border: "border-[#9AB5A6] dark:border-[#496A5E]",
    motif: "#7FA38B",
    accent: "#D7C69A",
  },
};

function GenreMotif({
  genre,
  color,
  accent,
}: {
  genre: string;
  color: string;
  accent: string;
}) {
  const g = genre.toLowerCase();
  return (
    <svg
      viewBox="0 0 120 80"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute bottom-1 right-1 h-20 w-28 opacity-30"
    >
      {g.includes("mystery") ? (
        /* Crescent moon & misty hill */
        <>
          <path d="M84 16 A16 16 0 1 0 100 38 A12 12 0 1 1 84 16Z" fill={color} />
          <path d="M10 74 Q50 48 118 74" stroke={color} strokeWidth="2.5" fill="none" />
          <circle cx="42" cy="30" r="3" fill={accent} />
        </>
      ) : g.includes("romance") ? (
        /* Soft twin botanical petals */
        <>
          <path d="M72 72 Q72 42 94 26" stroke={color} strokeWidth="2" fill="none" />
          <path d="M84 36 C78 24, 94 18, 98 30 C92 36, 86 38, 84 36Z" fill={accent} />
          <path d="M68 50 C58 44, 62 30, 74 36 C74 44, 72 48, 68 50Z" fill={color} />
        </>
      ) : g.includes("fantasy") ? (
        /* Floating islands & starlight */
        <>
          <ellipse cx="80" cy="54" rx="24" ry="7" fill={color} />
          <path d="M62 56 Q80 70 98 56" fill={color} opacity="0.6" />
          <circle cx="44" cy="24" r="3.5" fill={accent} />
          <circle cx="96" cy="22" r="2.5" fill={color} />
        </>
      ) : g.includes("history") ? (
        /* Minimal Japanese roof silhouette */
        <>
          <path d="M36 52 L74 32 L112 52" stroke={color} strokeWidth="3" strokeLinecap="round" fill="none" />
          <rect x="52" y="52" width="44" height="18" stroke={color} strokeWidth="2" fill="none" />
          <circle cx="74" cy="22" r="5" fill={accent} />
        </>
      ) : g.includes("culture") ? (
        /* Seigaiha-inspired gentle arcs */
        <>
          <path d="M24 72 A26 26 0 0 1 76 72" stroke={color} strokeWidth="2" fill="none" />
          <path d="M34 72 A16 16 0 0 1 66 72" stroke={accent} strokeWidth="2" fill="none" />
          <path d="M62 72 A26 26 0 0 1 114 72" stroke={color} strokeWidth="2" fill="none" />
        </>
      ) : (
        /* Everyday life: warm teacup & drifting steam */
        <>
          <path d="M54 46 H94 V58 C94 67, 54 67, 54 58 Z" stroke={color} strokeWidth="2.5" fill="none" />
          <path d="M66 36 Q70 28 66 20" stroke={accent} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M80 38 Q84 30 80 22" stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" />
        </>
      )}
    </svg>
  );
}

export function formatBookDifficulty(diff: string): string {
  const lower = diff.toLowerCase();
  if (lower === "beginner") return "Beginner";
  if (lower === "unclassified") return "General";
  return lower.toUpperCase();
}

export function formatBookGenre(genre: string): string {
  return genre
    .split("_")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

export function BookCoverArtwork({
  book,
  size = "md",
  className = "",
}: {
  book: ReadingBookSummary;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const palette = PALETTES[book.cover_theme] ?? PALETTES.dusty;
  const minH =
    size === "lg"
      ? "min-h-[218px]"
      : size === "sm"
      ? "min-h-[132px]"
      : "min-h-[168px]";

  return (
    <div
      className={`relative flex w-full overflow-hidden rounded-2xl border bg-gradient-to-br shadow-subtle transition duration-200 ${palette.bg} ${palette.border} ${minH} ${className}`}
    >
      {/* Authentic Japanese Book Spine */}
      <div
        className={`flex w-8 shrink-0 flex-col items-center justify-between border-r py-3 ${palette.spine} ${palette.border}`}
      >
        <span className="text-[10px] font-extrabold tracking-widest text-ink-heading [writing-mode:vertical-rl]">
          {formatBookDifficulty(book.difficulty)}
        </span>
        <span className="h-2 w-2 rounded-full bg-slatejp/45" />
      </div>

      {/* Subtle Paper Binding Groove */}
      <div className="w-1 shrink-0 bg-ink-heading/5" />

      {/* Cover Body */}
      <div className="relative flex flex-1 flex-col justify-between p-4">
        <GenreMotif
          genre={book.genre}
          color={palette.motif}
          accent={palette.accent}
        />

        {/* Top Editorial Tag */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5">
          <span className="rounded-full border border-bluejp-muted/70 bg-ivory/90 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-heading">
            {formatBookGenre(book.genre)}
          </span>
          {book.jlpt_level && (
            <span className="rounded-full border border-bluejp-soft bg-ivory/85 px-2 py-0.5 text-[10px] font-extrabold text-ink-label">
              JLPT N{book.jlpt_level}
            </span>
          )}
        </div>

        {/* Cover Typography */}
        <div className="relative z-10 my-2.5">
          <h3
            className={`font-jp font-extrabold leading-snug text-ink-heading line-clamp-2 ${
              size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-lg"
            }`}
          >
            {book.title}
          </h3>
          {book.english_title && (
            <p
              className={`mt-1 font-semibold text-ink-secondary line-clamp-1 ${
                size === "lg" ? "text-sm" : "text-xs"
              }`}
            >
              {book.english_title}
            </p>
          )}
        </div>

        {/* Bottom Metadata */}
        <div className="relative z-10 flex items-center justify-between gap-2 text-[11px] font-bold text-ink-label">
          <span className="truncate">{book.author || "Tulumi Edition"}</span>
          {book.estimated_minutes > 0 && (
            <span className="shrink-0">~{book.estimated_minutes} min</span>
          )}
        </div>
      </div>
    </div>
  );
}
