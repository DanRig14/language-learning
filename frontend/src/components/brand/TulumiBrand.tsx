import type { GrowthStageId } from "../../utils/tulumiGrowth";

/**
 * Clean geometric tulip mark whose outer petals subtly form open book pages.
 * Strictly light-ground / dark-stroke compatible for crisp readability.
 */
export function TulumiMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="18"
        fill="#FAF8F3"
        stroke="#6E89A3"
        strokeWidth="2.5"
      />
      {/* Sage stem & curved leaves */}
      <path
        d="M32 53V37"
        stroke="#2D5340"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M32 49C24 49 18 44 18 37C24 37 29 41 32 49Z"
        fill="#CEE1D5"
        stroke="#2D5340"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M32 49C40 49 46 44 46 37C40 37 35 41 32 49Z"
        fill="#CEE1D5"
        stroke="#2D5340"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Outer tulip petals suggesting open book pages */}
      <path
        d="M32 39C21 38 16 29 19 18C25 20 29 25 32 32C35 25 39 20 45 18C48 29 43 38 32 39Z"
        fill="#DCE5ED"
        stroke="#34495E"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* Central dusty-pink bud */}
      <path
        d="M32 37C27 32 26 22 32 13C38 22 37 32 32 37Z"
        fill="#EAD2D6"
        stroke="#34495E"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Open book spine crease */}
      <path
        d="M32 27V38"
        stroke="#34495E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TulumiLogo({
  variant = "full",
}: {
  variant?: "full" | "compact";
}) {
  if (variant === "compact") {
    return (
      <span className="inline-flex items-center gap-2.5">
        <TulumiMark size={32} />
        <span className="text-base font-extrabold tracking-tight text-ink-heading">
          Tulumi
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-3">
      <TulumiMark size={40} />
      <span>
        <span className="block text-base font-extrabold leading-tight tracking-tight text-ink-heading">
          Tulumi
        </span>
        <span className="block text-[11px] font-semibold text-ink-secondary">
          Grow your Japanese
        </span>
      </span>
    </span>
  );
}

export type MascotMood =
  | "welcoming"
  | "happy"
  | "celebrating"
  | "reading"
  | "encouraging";

/**
 * Expressive Tulumi tulip mascot supporting both emotional poses and organic growth stages.
 */
export function TulumiMascot({
  mood = "welcoming",
  stage = "blooming",
  size = 88,
  className = "",
}: {
  mood?: MascotMood;
  stage?: GrowthStageId;
  size?: number;
  className?: string;
}) {
  const showSeedOnly = stage === "seed";
  const showSproutOnly = stage === "sprout";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 110"
      fill="none"
      aria-label={`Tulumi mascot (${mood})`}
      className={`shrink-0 ${className}`}
    >
      {/* Soft cream circular halo */}
      <circle
        cx="55"
        cy="56"
        r="48"
        fill="#FAF8F3"
        stroke="#B7C8D8"
        strokeWidth="2"
      />

      {/* Ground line / soil mound */}
      <path
        d="M27 89C38 83 72 83 83 89"
        stroke="#7DA68F"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {showSeedOnly ? (
        <g className="animate-tulip-sway">
          {/* Gentle planted seed with tiny leaf tip */}
          <ellipse
            cx="55"
            cy="72"
            rx="15"
            ry="18"
            fill="#F3EBD6"
            stroke="#34495E"
            strokeWidth="2.4"
          />
          <path
            d="M55 54C55 46 61 42 66 44C64 50 59 53 55 54Z"
            fill="#CEE1D5"
            stroke="#2D5340"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Sleepy warm face on seed */}
          <circle cx="50" cy="70" r="1.8" fill="#263746" />
          <circle cx="60" cy="70" r="1.8" fill="#263746" />
          <path
            d="M51.5 75C53.5 77 56.5 77 58.5 75"
            stroke="#263746"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      ) : showSproutOnly ? (
        <g className="animate-tulip-sway">
          {/* Sprout stem */}
          <path
            d="M55 86V56"
            stroke="#2D5340"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* Left & Right Sprout Leaves */}
          <path
            d="M55 72C41 72 34 62 36 52C44 53 51 60 55 72Z"
            fill="#CEE1D5"
            stroke="#2D5340"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M55 72C69 72 76 62 74 52C66 53 59 60 55 72Z"
            fill="#CEE1D5"
            stroke="#2D5340"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Cute little bud */}
          <circle
            cx="55"
            cy="49"
            r="11"
            fill="#E0EDE5"
            stroke="#34495E"
            strokeWidth="2.3"
          />
          <circle cx="51" cy="48" r="1.8" fill="#263746" />
          <circle cx="59" cy="48" r="1.8" fill="#263746" />
          <path
            d="M51.5 52.5C53.5 54.5 56.5 54.5 58.5 52.5"
            stroke="#263746"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g className="animate-tulip-sway">
          {/* Celebratory sparkles / floating petals */}
          {mood === "celebrating" && (
            <>
              <circle
                cx="26"
                cy="27"
                r="3"
                fill="#E5D2A0"
                stroke="#C5AD74"
                strokeWidth="1.2"
                className="animate-petal-float"
              />
              <circle
                cx="84"
                cy="25"
                r="3.2"
                fill="#EAD2D6"
                stroke="#C9949D"
                strokeWidth="1.2"
                className="animate-petal-float"
              />
              <path
                d="M78 15L80 19L84 21L80 23L78 27L76 23L72 21L76 19Z"
                fill="#E5D2A0"
                stroke="#5C4B24"
                strokeWidth="1.2"
              />
            </>
          )}

          {/* Full-bloom subtle outer aura */}
          {stage === "full_bloom" && (
            <circle
              cx="55"
              cy="40"
              r="28"
              fill="#F3EBD6"
              opacity="0.55"
            />
          )}

          {/* Stem & Leaves */}
          <path
            d="M55 86V56"
            stroke="#2D5340"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M55 82C39 82 31 72 31 59C41 60 49 69 55 82Z"
            fill="#CEE1D5"
            stroke="#2D5340"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M55 82C71 82 79 72 79 59C69 60 61 69 55 82Z"
            fill="#CEE1D5"
            stroke="#2D5340"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Tulip Blossom */}
          {stage === "growing" ? (
            /* Unopened rounded dusty-blue & blush tulip bud */
            <path
              d="M55 58C42 57 38 41 44 26C48 30 51 25 55 21C59 25 62 30 66 26C72 41 68 57 55 58Z"
              fill="#DCE5ED"
              stroke="#34495E"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          ) : (
            <>
              {/* Outer book-shaped petals */}
              <path
                d="M55 58C38 57 30 43 34 25C43 27 49 34 55 44C61 34 67 27 76 25C80 43 72 57 55 58Z"
                fill="#DCE5ED"
                stroke="#34495E"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Center petal bud */}
              <path
                d="M55 57C44 50 43 33 55 18C67 33 66 50 55 57Z"
                fill="#EAD2D6"
                stroke="#34495E"
                strokeWidth="2.3"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Expressive Face */}
          {mood === "happy" || mood === "celebrating" ? (
            <>
              <path
                d="M47 41C48.5 39 50.5 39 52 41"
                stroke="#263746"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path
                d="M58 41C59.5 39 61.5 39 63 41"
                stroke="#263746"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path
                d="M50.5 45.5C53 48.5 57 48.5 59.5 45.5"
                stroke="#263746"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </>
          ) : mood === "encouraging" ? (
            <>
              <circle cx="49.5" cy="40.5" r="2" fill="#263746" />
              <circle cx="60.5" cy="40.5" r="2" fill="#263746" />
              <path
                d="M51 46C53.5 47 56.5 47 59 46"
                stroke="#263746"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <circle cx="49.5" cy="40.5" r="2" fill="#263746" />
              <circle cx="60.5" cy="40.5" r="2" fill="#263746" />
              <circle cx="46" cy="43.5" r="2" fill="#C9949D" opacity="0.55" />
              <circle cx="64" cy="43.5" r="2" fill="#C9949D" opacity="0.55" />
              <path
                d="M51 45.5C53 47.8 57 47.8 59 45.5"
                stroke="#263746"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Small open book held when reading */}
          {mood === "reading" && (
            <g transform="translate(38, 60)">
              <path
                d="M2 5C7 3 13 3 17 6C21 3 27 3 32 5V19C27 17 21 17 17 20C13 17 7 17 2 19V5Z"
                fill="#FAF8F3"
                stroke="#34495E"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path d="M17 6V20" stroke="#34495E" strokeWidth="1.6" />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}
