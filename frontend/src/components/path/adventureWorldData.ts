/**
 * Data-driven world map coordinates, terrain metadata, and destination lore
 * for all 12 Tulumi Learning Path chapters.
 *
 * Canvas coordinate system: 1600 x 960 logical world units.
 * Route winds organically from South-West (Chapter 1: Kana Gardens) to
 * North-East peak (Chapter 12: Mastery Summit).
 */

export type WorldBiome =
  | "garden"
  | "village"
  | "forest"
  | "harbor"
  | "valley"
  | "meadow"
  | "town"
  | "coast"
  | "pass"
  | "highlands"
  | "river"
  | "summit";

export interface WorldDestinationMeta {
  chapterNumber: number;
  name: string;
  jpRegion: string;
  biome: WorldBiome;
  worldX: number;
  worldY: number;
  atmosphere: string;
  checkpointLandmark: string;
  terrainNote: string;
  practiceRoute: string;
  practiceLabel: string;
  missionSlug?: string;
  souvenirHint?: string;
}

export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 960;

export const WORLD_DESTINATIONS: Record<number, WorldDestinationMeta> = {
  1: {
    chapterNumber: 1,
    name: "Kana Gardens",
    jpRegion: "かなの庭",
    biome: "garden",
    worldX: 200,
    worldY: 790,
    atmosphere: "Peaceful cherry-blossom gardens, koi ponds, and stepping stones where every journey begins.",
    checkpointLandmark: "Sakura Torii Gate",
    terrainNote: "Stone garden path",
    practiceRoute: "/kana/hiragana",
    practiceLabel: "Kana Charts & Drills",
  },
  2: {
    chapterNumber: 2,
    name: "Vocabulary Village",
    jpRegion: "ことばの村",
    biome: "village",
    worldX: 430,
    worldY: 690,
    atmosphere: "Warm lantern-lit market lanes, wooden machiya shops, and everyday Japanese words.",
    checkpointLandmark: "Lantern Market Arch",
    terrainNote: "Cobblestone village road",
    practiceRoute: "/vocab",
    practiceLabel: "Vocabulary Flashcards",
    missionSlug: "convenience-store",
    souvenirHint: "Konbini Onigiri Seal",
  },
  3: {
    chapterNumber: 3,
    name: "Kanji Forest",
    jpRegion: "漢字の森",
    biome: "forest",
    worldX: 690,
    worldY: 775,
    atmosphere: "Ancient cedar groves, mossy stone shrines, and glowing lanterns illuminating kanji radicals.",
    checkpointLandmark: "Moss Shrine Monument",
    terrainNote: "Cedar forest trail",
    practiceRoute: "/kanji",
    practiceLabel: "Radicals & Kanji Deck",
  },
  4: {
    chapterNumber: 4,
    name: "Particle Harbor",
    jpRegion: "助詞の港",
    biome: "harbor",
    worldX: 985,
    worldY: 720,
    atmosphere: "Breezy coastal docks, wooden piers, and a lighthouse guiding every sentence particle home.",
    checkpointLandmark: "Harbor Beacon Pier",
    terrainNote: "Wooden harbor boardwalk",
    practiceRoute: "/grammar",
    practiceLabel: "Particle Guide",
  },
  5: {
    chapterNumber: 5,
    name: "Verb Valley",
    jpRegion: "動詞の谷",
    biome: "valley",
    worldX: 1320,
    worldY: 655,
    atmosphere: "Open terraced hills, turning waterwheels, and rushing streams full of motion and action.",
    checkpointLandmark: "Stone Arch Waterwheel",
    terrainNote: "Winding valley path",
    practiceRoute: "/grammar",
    practiceLabel: "Verb Conjugation Guide",
  },
  6: {
    chapterNumber: 6,
    name: "Grammar Meadow",
    jpRegion: "文法の草原",
    biome: "meadow",
    worldX: 1350,
    worldY: 435,
    atmosphere: "Sunlit wildflower fields, timber footbridges, and a quiet pavilion for core sentence patterns.",
    checkpointLandmark: "Timber Study Pavilion",
    terrainNote: "Meadow timber bridge",
    practiceRoute: "/sentences",
    practiceLabel: "Interactive Sentences",
  },
  7: {
    chapterNumber: 7,
    name: "Everyday Town",
    jpRegion: "日常の町",
    biome: "town",
    worldX: 1055,
    worldY: 465,
    atmosphere: "Bustling neighborhood streets, a cozy local train station, cafes, and practical daily Japanese.",
    checkpointLandmark: "Station Clocktower",
    terrainNote: "Town crosswalk street",
    practiceRoute: "/immersion",
    practiceLabel: "Immersion World",
    missionSlug: "japanese-restaurant",
    souvenirHint: "Shinjuku Ramen Stamp",
  },
  8: {
    chapterNumber: 8,
    name: "Reading Coast",
    jpRegion: "読書の岬",
    biome: "coast",
    worldX: 745,
    worldY: 455,
    atmosphere: "Quiet oceanfront cliffs, a seaside reading pagoda, and horizon views for N5 reading mastery.",
    checkpointLandmark: "Cliffside Reading Pagoda",
    terrainNote: "Coastal cliffside path",
    practiceRoute: "/reading",
    practiceLabel: "Graded Reading Library",
  },
  9: {
    chapterNumber: 9,
    name: "Potential Pass",
    jpRegion: "可能の峠",
    biome: "pass",
    worldX: 435,
    worldY: 430,
    atmosphere: "Misty mountain switchbacks and grand stone gates marking the ascent into JLPT N4.",
    checkpointLandmark: "Misty Switchback Gate",
    terrainNote: "Mountain stone steps",
    practiceRoute: "/grammar",
    practiceLabel: "N4 Grammar Guide",
    missionSlug: "train-station",
    souvenirHint: "Tokyo Station Ticket",
  },
  10: {
    chapterNumber: 10,
    name: "Expression Highlands",
    jpRegion: "表現の高原",
    biome: "highlands",
    worldX: 255,
    worldY: 235,
    atmosphere: "High-altitude cedar forests, warm timber lodges, and sweeping mountain overlooks.",
    checkpointLandmark: "Highland Cedar Watchtower",
    terrainNote: "Alpine ridge trail",
    practiceRoute: "/kanji",
    practiceLabel: "Intermediate Kanji",
  },
  11: {
    chapterNumber: 11,
    name: "Nuance River",
    jpRegion: "ニュアンス川",
    biome: "river",
    worldX: 695,
    worldY: 215,
    atmosphere: "Crystal waterfalls, arched terracotta bridges, and reflective riverbanks for complex clauses.",
    checkpointLandmark: "Arched Waterfall Bridge",
    terrainNote: "Riverside stone bridge",
    practiceRoute: "/sentences",
    practiceLabel: "Complex Clauses",
    missionSlug: "asking-directions",
    souvenirHint: "Kyoto Street Compass",
  },
  12: {
    chapterNumber: 12,
    name: "Mastery Summit",
    jpRegion: "到達の頂",
    biome: "summit",
    worldX: 1215,
    worldY: 185,
    atmosphere: "A majestic snow-dusted peak crowned by a golden pagoda overlooking the entire Tulumi world.",
    checkpointLandmark: "Golden Bell Overlook",
    terrainNote: "Summit ceremonial steps",
    practiceRoute: "/jlpt",
    practiceLabel: "JLPT Preparation Center",
    missionSlug: "casual-hangout",
    souvenirHint: "Izakaya Lantern Pin",
  },
};

export function getWorldDestination(chapterNumber: number): WorldDestinationMeta {
  return WORLD_DESTINATIONS[chapterNumber] ?? WORLD_DESTINATIONS[1];
}

/**
 * Build smooth cubic/quadratic SVG path segments between consecutive chapters
 * so completed segments can be styled distinctly from upcoming segments.
 */
export interface WorldRouteSegment {
  fromChapter: number;
  toChapter: number;
  d: string;
  midX: number;
  midY: number;
}

export function buildWorldRouteSegments(chapterNumbers: number[]): WorldRouteSegment[] {
  const ordered = [...chapterNumbers].sort((a, b) => a - b);
  const segments: WorldRouteSegment[] = [];
  for (let i = 0; i < ordered.length - 1; i++) {
    const a = getWorldDestination(ordered[i]);
    const b = getWorldDestination(ordered[i + 1]);
    const dx = b.worldX - a.worldX;
    const dy = b.worldY - a.worldY;
    // Perpendicular curve offset for organic winding feel
    const sign = i % 2 === 0 ? -1 : 1;
    const curveAmp = Math.min(58, Math.hypot(dx, dy) * 0.16);
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len) * curveAmp * sign;
    const ny = (dx / len) * curveAmp * sign;
    const cx = (a.worldX + b.worldX) / 2 + nx;
    const cy = (a.worldY + b.worldY) / 2 + ny;
    // Point at t=0.5 on quadratic Bezier
    const midX = 0.25 * a.worldX + 0.5 * cx + 0.25 * b.worldX;
    const midY = 0.25 * a.worldY + 0.5 * cy + 0.25 * b.worldY;
    segments.push({
      fromChapter: a.chapterNumber,
      toChapter: b.chapterNumber,
      d: `M ${a.worldX} ${a.worldY} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.worldX} ${b.worldY}`,
      midX,
      midY,
    });
  }
  return segments;
}
