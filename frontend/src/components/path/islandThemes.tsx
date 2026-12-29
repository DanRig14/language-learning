/**
 * Bespoke Tulumi Adventure Island themes and handcrafted cozy SVG scenery
 * for all 12 curriculum chapters.
 *
 * Uses Tulumi's cohesive dusty-blue, warm-cream, muted-sage, soft-tulip, and
 * champagne palette with zero white text.
 */

export interface IslandTheme {
  chapterNumber: number;
  islandName: string;
  jpRegion: string;
  landmark: string;
  rewardBadge: string;
  terrainBg: string;
  trailStroke: string;
  accentBg: string;
  practiceRoute: string;
  practiceLabel: string;
  arcadeLabel: string;
  /** World map percentage coordinates for desktop archipelago layout */
  mapX: number;
  mapY: number;
}

export const ISLAND_THEMES: Record<number, IslandTheme> = {
  1: {
    chapterNumber: 1,
    islandName: "Kana Gardens",
    jpRegion: "かなの庭",
    landmark: "Footbridge & Tulip Gate",
    rewardBadge: "Kana Gardener Emblem",
    terrainBg: "from-[#EEF3EC] via-[#F6F2E8] to-[#E6EFE8] dark:from-[#1D2B26] dark:via-[#202A36] dark:to-[#1B2724]",
    trailStroke: "#8EA894",
    accentBg: "bg-sage border-sage-border",
    practiceRoute: "/kana/hiragana",
    practiceLabel: "Kana Chart & Drills",
    arcadeLabel: "Kana Rush & Typing",
    mapX: 12,
    mapY: 74,
  },
  2: {
    chapterNumber: 2,
    islandName: "Vocabulary Village",
    jpRegion: "ことばの村",
    landmark: "Lantern Market Street",
    rewardBadge: "Village Explorer Emblem",
    terrainBg: "from-[#F5EDE1] via-[#FAF7F0] to-[#EAE4D8] dark:from-[#282722] dark:via-[#202A36] dark:to-[#24262E]",
    trailStroke: "#B09679",
    accentBg: "bg-champagne-soft border-champagne-border",
    practiceRoute: "/vocab",
    practiceLabel: "Vocabulary Flashcards",
    arcadeLabel: "Vocab Match & Recall",
    mapX: 29,
    mapY: 54,
  },
  3: {
    chapterNumber: 3,
    islandName: "Kanji Forest",
    jpRegion: "漢字の森",
    landmark: "Cedar Torii Trail",
    rewardBadge: "Forest Scribe Emblem",
    terrainBg: "from-[#E5EEE7] via-[#F2F3EC] to-[#DCE8DF] dark:from-[#1C2A24] dark:via-[#202A36] dark:to-[#1A2622]",
    trailStroke: "#6E8F79",
    accentBg: "bg-sage border-sage-border",
    practiceRoute: "/kanji",
    practiceLabel: "Radicals & Kanji Deck",
    arcadeLabel: "Kanji Builder",
    mapX: 47,
    mapY: 72,
  },
  4: {
    chapterNumber: 4,
    islandName: "Particle Harbor",
    jpRegion: "助詞の港",
    landmark: "Dusty-Blue Lighthouse",
    rewardBadge: "Harbor Navigator Emblem",
    terrainBg: "from-[#E3ECF3] via-[#F3F5F7] to-[#D9E5EF] dark:from-[#1C2836] dark:via-[#202A36] dark:to-[#1A2532]",
    trailStroke: "#6D88A3",
    accentBg: "bg-bluejp-pale border-dusty-border",
    practiceRoute: "/grammar",
    practiceLabel: "Particle Guide",
    arcadeLabel: "Sentence Scramble",
    mapX: 66,
    mapY: 54,
  },
  5: {
    chapterNumber: 5,
    islandName: "Verb Valley",
    jpRegion: "動詞の谷",
    landmark: "Stone Arch Creek",
    rewardBadge: "Valley Pathfinder Emblem",
    terrainBg: "from-[#F3EAE5] via-[#FAF6F0] to-[#E8E2DC] dark:from-[#2A2226] dark:via-[#202A36] dark:to-[#24232B]",
    trailStroke: "#B88474",
    accentBg: "bg-tulip border-tulip-border",
    practiceRoute: "/grammar",
    practiceLabel: "Verb Conjugation Guide",
    arcadeLabel: "Vocabulary Recall",
    mapX: 85,
    mapY: 70,
  },
  6: {
    chapterNumber: 6,
    islandName: "Grammar Meadow",
    jpRegion: "文法の草原",
    landmark: "Timber Study Pavilion",
    rewardBadge: "Meadow Scholar Emblem",
    terrainBg: "from-[#EAF1E8] via-[#F7F4EC] to-[#E1EBE2] dark:from-[#1D2B25] dark:via-[#202A36] dark:to-[#1B2724]",
    trailStroke: "#7E9A84",
    accentBg: "bg-sage border-sage-border",
    practiceRoute: "/sentences",
    practiceLabel: "Interactive Sentences",
    arcadeLabel: "Sentence Scramble",
    mapX: 84,
    mapY: 36,
  },
  7: {
    chapterNumber: 7,
    islandName: "Everyday Town",
    jpRegion: "日常の町",
    landmark: "Tea House & Station",
    rewardBadge: "Town Conversationalist",
    terrainBg: "from-[#F4ECE2] via-[#FAF7F1] to-[#E6EBF0] dark:from-[#272726] dark:via-[#202A36] dark:to-[#1D2733]",
    trailStroke: "#7F93A8",
    accentBg: "bg-champagne-soft border-champagne-border",
    practiceRoute: "/sentences",
    practiceLabel: "Everyday Expressions",
    arcadeLabel: "Listening Challenge",
    mapX: 65,
    mapY: 26,
  },
  8: {
    chapterNumber: 8,
    islandName: "Reading Coast",
    jpRegion: "読書の岬",
    landmark: "Seaside Pagoda",
    rewardBadge: "N5 Voyager Crest",
    terrainBg: "from-[#DFEAF2] via-[#F2F5F8] to-[#D6E4EE] dark:from-[#1B2836] dark:via-[#202A36] dark:to-[#192431]",
    trailStroke: "#5D7A96",
    accentBg: "bg-bluejp-pale border-dusty-border",
    practiceRoute: "/reading",
    practiceLabel: "Graded Reading Library",
    arcadeLabel: "Memory Match",
    mapX: 46,
    mapY: 36,
  },
  9: {
    chapterNumber: 9,
    islandName: "Potential Pass",
    jpRegion: "可能の峠",
    landmark: "Misty Switchback Gate",
    rewardBadge: "Mountain Climber Crest",
    terrainBg: "from-[#EAE8EE] via-[#F6F4EF] to-[#DFE5EC] dark:from-[#232634] dark:via-[#202A36] dark:to-[#1D2633]",
    trailStroke: "#78889E",
    accentBg: "bg-bluejp-pale border-dusty-border",
    practiceRoute: "/grammar",
    practiceLabel: "N4 Grammar Reference",
    arcadeLabel: "Mixed Practice",
    mapX: 28,
    mapY: 24,
  },
  10: {
    chapterNumber: 10,
    islandName: "Expression Highlands",
    jpRegion: "表現の高原",
    landmark: "Cedar Shrine & Onsen",
    rewardBadge: "Highland Artisan Crest",
    terrainBg: "from-[#E6EFE9] via-[#F4F3EC] to-[#DCE6E1] dark:from-[#1C2A25] dark:via-[#202A36] dark:to-[#1B2624]",
    trailStroke: "#6B8B77",
    accentBg: "bg-sage border-sage-border",
    practiceRoute: "/kanji",
    practiceLabel: "Intermediate Kanji",
    arcadeLabel: "Kanji Builder",
    mapX: 14,
    mapY: 38,
  },
  11: {
    chapterNumber: 11,
    islandName: "Nuance River",
    jpRegion: "ニュアンス川",
    landmark: "Arched Terracotta Bridge",
    rewardBadge: "River Crossing Crest",
    terrainBg: "from-[#F3EAE6] via-[#F9F6F0] to-[#E2EBF0] dark:from-[#2A2327] dark:via-[#202A36] dark:to-[#1D2733]",
    trailStroke: "#A77A6C",
    accentBg: "bg-tulip border-tulip-border",
    practiceRoute: "/sentences",
    practiceLabel: "Complex Clauses",
    arcadeLabel: "Sentence Scramble",
    mapX: 38,
    mapY: 12,
  },
  12: {
    chapterNumber: 12,
    islandName: "Mastery Summit",
    jpRegion: "到達の頂",
    landmark: "Golden Bell Overlook",
    rewardBadge: "Tulumi Summit Crown",
    terrainBg: "from-[#F5EEDB] via-[#FAF7F0] to-[#DCE6EF] dark:from-[#2C281F] dark:via-[#202A36] dark:to-[#1C2735]",
    trailStroke: "#9E8447",
    accentBg: "bg-champagne-soft border-champagne-border",
    practiceRoute: "/reading",
    practiceLabel: "N4 Reading Stories",
    arcadeLabel: "Mixed Mastery Run",
    mapX: 74,
    mapY: 12,
  },
};

export function getIslandTheme(chapterNumber: number): IslandTheme {
  return ISLAND_THEMES[chapterNumber] ?? ISLAND_THEMES[1];
}

/**
 * Handcrafted cozy SVG island illustration unique to each chapter.
 * Evolves visually when `completed` (extra blooms / warm lantern glow) and mutes calmly when `locked`.
 */
export function IslandArtwork({
  chapterNumber,
  status,
  size = 112,
}: {
  chapterNumber: number;
  status: "locked" | "current" | "completed";
  size?: number;
}) {
  const muted = status === "locked";
  const landTop = muted ? "#D7D8D4" : chapterNumber % 3 === 1 ? "#B8CEB8" : chapterNumber % 3 === 2 ? "#C8D7C0" : "#B9CDD9";
  const landBase = muted ? "#BEBEB7" : "#9BA99C";
  const cliff = muted ? "#A8A8A1" : "#8896A3";
  const accent = muted ? "#B5B8BC" : "#D6A18D";
  const gold = muted ? "#C7C4B9" : "#D7B96F";
  const roof = muted ? "#9AA0A6" : "#526B83";

  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="0 0 140 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="select-none drop-shadow-sm"
    >
      {/* Gentle water ripple beneath floating island */}
      <ellipse cx="70" cy="88" rx="52" ry="7" fill="#B7C8D8" opacity={muted ? 0.35 : 0.55} />

      {/* Floating island earth underside */}
      <path
        d="M22 64 C28 82, 48 86, 70 86 C92 86, 112 82, 118 64 Z"
        fill={cliff}
      />
      <path
        d="M26 64 C32 76, 50 79, 70 79 C90 79, 108 76, 114 64 Z"
        fill={landBase}
      />

      {/* Lush island top surface */}
      <ellipse cx="70" cy="63" rx="50" ry="15" fill={landTop} stroke="#34495E" strokeOpacity="0.25" strokeWidth="1.2" />

      {/* Chapter-specific landmark scenery */}
      {chapterNumber === 1 && (
        /* Kana Gardens: wooden bridge + tulip stems */
        <>
          <path d="M44 63 Q70 50 96 63" stroke="#8F6E56" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M48 63 Q70 54 92 63" stroke="#C9A88A" strokeWidth="2" strokeLinecap="round" fill="none" />
          <g className={muted ? "" : "animate-tulip-sway"}>
            <line x1="36" y1="60" x2="36" y2="48" stroke="#5A7D65" strokeWidth="2" />
            <path d="M32 48 C32 42, 40 42, 40 48 C40 52, 32 52, 32 48Z" fill={accent} />
          </g>
          <g className={muted ? "" : "animate-tulip-sway"}>
            <line x1="104" y1="59" x2="104" y2="47" stroke="#5A7D65" strokeWidth="2" />
            <path d="M100 47 C100 41, 108 41, 108 47 C108 51, 100 51, 100 47Z" fill={gold} />
          </g>
        </>
      )}

      {chapterNumber === 2 && (
        /* Vocabulary Village: two cozy Japanese houses + lantern */
        <>
          <rect x="42" y="45" width="22" height="16" rx="2" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.2" />
          <path d="M38 46 L53 35 L68 46 Z" fill={roof} />
          <rect x="50" y="52" width="6" height="9" fill="#B7C8D8" />
          <rect x="74" y="48" width="20" height="13" rx="2" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.2" />
          <path d="M71 49 L84 40 L97 49 Z" fill={accent} />
          <circle cx="101" cy="54" r="3" fill={gold} />
        </>
      )}

      {chapterNumber === 3 && (
        /* Kanji Forest: cedar pines + wooden torii gate */
        <>
          <polygon points="38,58 46,35 54,58" fill={muted ? "#9DA59E" : "#5D8069"} />
          <polygon points="88,59 97,33 106,59" fill={muted ? "#9DA59E" : "#4E705A"} />
          <rect x="61" y="41" width="3" height="20" fill={accent} />
          <rect x="77" y="41" width="3" height="20" fill={accent} />
          <path d="M56 41 Q70 37 85 41" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="60" y1="46" x2="81" y2="46" stroke={accent} strokeWidth="2.2" />
        </>
      )}

      {chapterNumber === 4 && (
        /* Particle Harbor: lighthouse + pier + sailboat */
        <>
          <rect x="48" y="34" width="12" height="26" rx="2" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.2" />
          <rect x="48" y="41" width="12" height="5" fill={accent} />
          <polygon points="46,34 54,26 62,34" fill={roof} />
          <circle cx="54" cy="31" r="2.2" fill={gold} />
          <path d="M76 58 L98 58 L93 63 L80 63 Z" fill={roof} />
          <polygon points="86,57 86,42 96,55" fill="#FAF8F3" stroke="#34495E" strokeWidth="1" />
        </>
      )}

      {chapterNumber === 5 && (
        /* Verb Valley: rolling twin hills + stone arch */
        <>
          <path d="M28 60 Q48 36 68 60" fill={muted ? "#AEB2AE" : "#8EA894"} />
          <path d="M62 60 Q86 32 112 60" fill={muted ? "#A4AAA4" : "#789780"} />
          <path d="M54 62 Q70 50 86 62" stroke="#FAF8F3" strokeWidth="3.5" fill="none" />
        </>
      )}

      {chapterNumber === 6 && (
        /* Grammar Meadow: timber study pavilion */
        <>
          <rect x="52" y="46" width="36" height="14" rx="2" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.2" />
          <path d="M44 47 Q70 30 96 47 Z" fill={roof} />
          <circle cx="70" cy="35" r="2.5" fill={gold} />
          <circle cx="38" cy="56" r="3" fill={accent} />
          <circle cx="102" cy="55" r="3" fill={gold} />
        </>
      )}

      {chapterNumber === 7 && (
        /* Everyday Town: tea house + lantern row */
        <>
          <rect x="44" y="42" width="52" height="18" rx="3" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.2" />
          <path d="M40 43 L70 30 L100 43 Z" fill={roof} />
          <rect x="54" y="49" width="10" height="11" fill={accent} rx="1" />
          <rect x="74" y="49" width="12" height="7" fill="#DCE5ED" rx="1" />
          <circle cx="48" cy="46" r="2.2" fill={gold} />
          <circle cx="92" cy="46" r="2.2" fill={gold} />
        </>
      )}

      {chapterNumber === 8 && (
        /* Reading Coast: two-tier seaside pagoda */
        <>
          <rect x="58" y="47" width="24" height="13" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.2" />
          <path d="M50 48 L70 39 L90 48 Z" fill={roof} />
          <rect x="62" y="34" width="16" height="8" fill="#FAF8F3" stroke="#34495E" strokeWidth="1.1" />
          <path d="M56 35 L70 25 L84 35 Z" fill={accent} />
          <line x1="70" y1="25" x2="70" y2="19" stroke={gold} strokeWidth="2" />
        </>
      )}

      {chapterNumber === 9 && (
        /* Potential Pass: twin misty mountain peaks */
        <>
          <polygon points="34,60 58,28 82,60" fill={muted ? "#A6ABB0" : "#7189A5"} />
          <polygon points="52,36 58,28 64,36" fill="#FAF8F3" />
          <polygon points="62,60 88,33 110,60" fill={muted ? "#9AA0A6" : "#526B83"} />
          <polygon points="82,39 88,33 94,39" fill="#FAF8F3" />
        </>
      )}

      {chapterNumber === 10 && (
        /* Timber Highlands: pine ridge + hot spring pool */
        <>
          <polygon points="36,58 46,32 56,58" fill={muted ? "#9DA59E" : "#527560"} />
          <polygon points="50,58 58,38 66,58" fill={muted ? "#A6AEA7" : "#6D8F78"} />
          <ellipse cx="88" cy="58" rx="15" ry="6" fill="#B7C8D8" stroke="#526B83" strokeWidth="1" />
          <path d="M84 50 Q86 44 84 40" stroke="#FAF8F3" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M92 50 Q94 44 92 40" stroke="#FAF8F3" strokeWidth="2" strokeLinecap="round" fill="none" />
        </>
      )}

      {chapterNumber === 11 && (
        /* Clover River: curved river + arched terracotta bridge */
        <>
          <path d="M38 66 Q70 55 102 65" stroke="#8FA6BC" strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M50 58 Q70 39 90 58" stroke={accent} strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <line x1="58" y1="52" x2="58" y2="58" stroke={accent} strokeWidth="2" />
          <line x1="82" y1="52" x2="82" y2="58" stroke={accent} strokeWidth="2" />
        </>
      )}

      {chapterNumber === 12 && (
        /* Mastery Summit: golden bell overlook & sunrise halo */
        <>
          <circle cx="70" cy="36" r="18" fill={gold} opacity={muted ? 0.25 : 0.4} />
          <polygon points="36,60 70,24 104,60" fill={muted ? "#A5AAB0" : "#7189A5"} />
          <polygon points="59,36 70,24 81,36" fill="#FAF8F3" />
          <rect x="64" y="42" width="12" height="10" rx="2" fill={gold} stroke="#34495E" strokeWidth="1.2" />
        </>
      )}

      {/* Completed island celebratory bloom sparkles */}
      {status === "completed" && (
        <>
          <circle cx="28" cy="40" r="3" fill={gold} />
          <circle cx="114" cy="38" r="2.8" fill={accent} />
          <circle cx="70" cy="14" r="2.5" fill={gold} />
        </>
      )}
    </svg>
  );
}
