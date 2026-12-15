/**
 * 12 bespoke illustrated SVG destination landmarks for the Tulumi Adventure World Map.
 * Every chapter has its own distinctive silhouette, architecture, terrain, and flora,
 * with cohesive light/dark adaptive tones and visual state evolution (locked, current, completed).
 */

import type { WorldBiome } from "./adventureWorldData";

interface DestinationLandmarkProps {
  biome: WorldBiome;
  status: "locked" | "current" | "completed";
  size?: number;
  className?: string;
}

export function DestinationLandmark({
  biome,
  status,
  size = 138,
  className = "",
}: DestinationLandmarkProps) {
  const locked = status === "locked";
  const completed = status === "completed";
  const current = status === "current";

  // Cohesive muted Japanese watercolor palette; locked softens into misty slate
  const grass = locked ? "#A7B2B8" : "#8FA98E";
  const grassLight = locked ? "#BCC5CA" : "#B5C9B0";
  const earth = locked ? "#8D969C" : "#9E8D7B";
  const stone = locked ? "#99A2A8" : "#B9B2A5";
  const roof = locked ? "#76828C" : "#445D75";
  const roofLight = locked ? "#8C97A0" : "#6B859E";
  const wood = locked ? "#8A8D90" : "#8E6E58";
  const cream = locked ? "#CFD5D9" : "#F5EFE4";
  const water = locked ? "#93A3AE" : "#7FA1BA";
  const blossom = locked ? "#B8BCC0" : "#DFA69A";
  const lantern = completed || current ? "#E8C670" : locked ? "#A6ADB3" : "#D9B86C";
  const gold = completed ? "#DFBA62" : "#C9AE74";

  return (
    <svg
      width={size}
      height={Math.round(size * 0.76)}
      viewBox="0 0 160 122"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Soft ground shadow */}
      <ellipse cx="80" cy="107" rx="58" ry="11" fill="#22313F" fillOpacity={locked ? 0.12 : 0.2} />

      {/* Base island/terrain plinth */}
      <path
        d="M22 92 C28 108, 132 108, 138 92 C132 82, 28 82, 22 92 Z"
        fill={earth}
        opacity={locked ? 0.72 : 0.92}
      />
      <ellipse cx="80" cy="89" rx="58" ry="16" fill={grassLight} />
      <ellipse cx="80" cy="87" rx="52" ry="13" fill={grass} opacity="0.65" />

      {/* 1. KANA GARDENS — Cherry blossom, koi pond, garden gate & stepping stones */}
      {biome === "garden" && (
        <g>
          <ellipse cx="52" cy="91" rx="18" ry="7" fill={water} />
          <circle cx="48" cy="90" r="2.2" fill={blossom} />
          <circle cx="57" cy="92" r="1.8" fill={grassLight} />
          {/* Stone path */}
          <ellipse cx="78" cy="96" rx="5" ry="2.5" fill={stone} />
          <ellipse cx="88" cy="92" rx="4.5" ry="2.2" fill={stone} />
          <ellipse cx="97" cy="88" rx="4" ry="2" fill={stone} />
          {/* Wooden garden gate */}
          <rect x="74" y="54" width="5" height="31" rx="1.5" fill={wood} />
          <rect x="103" y="54" width="5" height="31" rx="1.5" fill={wood} />
          <path d="M67 52 Q91 46 115 52 L113 58 Q91 53 69 58 Z" fill={blossom} />
          <rect x="72" y="61" width="38" height="3.5" rx="1" fill={wood} />
          {/* Cherry blossom tree */}
          <path d="M40 84 Q42 66 36 52" stroke={wood} strokeWidth="5" strokeLinecap="round" />
          <circle cx="34" cy="46" r="15" fill={blossom} />
          <circle cx="48" cy="43" r="12" fill={blossom} opacity="0.9" />
          <circle cx="25" cy="52" r="10" fill={blossom} opacity="0.85" />
          {/* Tulip blooms */}
          <circle cx="117" cy="83" r="3" fill={blossom} />
          <circle cx="123" cy="86" r="2.6" fill={lantern} />
        </g>
      )}

      {/* 2. VOCABULARY VILLAGE — Machiya houses, market stall & lanterns */}
      {biome === "village" && (
        <g>
          {/* Left house */}
          <rect x="34" y="62" width="34" height="25" rx="2" fill={cream} />
          <path d="M29 63 L51 47 L73 63 Z" fill={roof} />
          <rect x="44" y="72" width="12" height="15" rx="1" fill={wood} />
          <rect x="38" y="68" width="5" height="6" fill={lantern} />
          {/* Right market shop */}
          <rect x="74" y="56" width="44" height="31" rx="2" fill={cream} />
          <path d="M68 58 L96 40 L124 58 Z" fill={roofLight} />
          {/* Awning */}
          <path d="M74 69 L118 69 L121 76 L71 76 Z" fill={blossom} />
          <rect x="88" y="76" width="16" height="11" fill={wood} />
          {/* Warm lanterns */}
          <circle cx="77" cy="79" r="3.5" fill={lantern} />
          <circle cx="114" cy="79" r="3.5" fill={lantern} />
          <circle cx="127" cy="74" r="9" fill={grass} />
        </g>
      )}

      {/* 3. KANJI FOREST — Tall cedar pines, mossy stone torii & glowing stone lantern */}
      {biome === "forest" && (
        <g>
          {/* Back pines */}
          <polygon points="44,24 27,76 61,76" fill={roof} opacity="0.85" />
          <polygon points="116,28 99,78 133,78" fill={roof} opacity="0.85" />
          <polygon points="62,36 47,82 77,82" fill={grass} />
          <polygon points="98,38 84,82 112,82" fill={grass} />
          {/* Ancient stone Torii */}
          <rect x="68" y="57" width="5" height="29" fill={stone} />
          <rect x="92" y="57" width="5" height="29" fill={stone} />
          <path d="M60 54 Q82 49 105 54 L103 59 Q82 55 62 59 Z" fill={stone} />
          <rect x="65" y="63" width="35" height="3.5" fill={stone} />
          {/* Glowing stone lantern (Toro) */}
          <rect x="109" y="75" width="7" height="11" rx="1" fill={stone} />
          <rect x="108" y="69" width="9" height="6" rx="1" fill={lantern} />
          <polygon points="105,69 112.5,63 120,69" fill={stone} />
        </g>
      )}

      {/* 4. PARTICLE HARBOR — Coastal water, wooden dock, lighthouse & sailboat */}
      {biome === "harbor" && (
        <g>
          <ellipse cx="80" cy="91" rx="56" ry="14" fill={water} />
          {/* Wooden pier */}
          <rect x="34" y="79" width="52" height="6" rx="1.5" fill={wood} />
          <rect x="42" y="85" width="4" height="9" fill={wood} />
          <rect x="60" y="85" width="4" height="9" fill={wood} />
          <rect x="78" y="85" width="4" height="9" fill={wood} />
          {/* Lighthouse */}
          <path d="M98 84 L103 38 L117 38 L122 84 Z" fill={cream} />
          <rect x="101" y="52" width="18" height="7" fill={roofLight} />
          <rect x="103" y="32" width="14" height="7" rx="1" fill={lantern} />
          <polygon points="100,32 110,22 120,32" fill={roof} />
          {/* Sailboat */}
          <path d="M40 76 L64 76 L59 82 L44 82 Z" fill={wood} />
          <polygon points="52,48 52,74 66,74" fill={cream} />
          <polygon points="50,54 50,74 39,74" fill={blossom} />
        </g>
      )}

      {/* 5. VERB VALLEY — Rolling terraced hills, stream & traditional waterwheel */}
      {biome === "valley" && (
        <g>
          <path d="M24 86 Q56 46 92 78 Q118 54 138 86 Z" fill={grassLight} />
          <path d="M36 90 Q74 62 118 90 Z" fill={grass} />
          {/* Winding creek */}
          <path d="M78 68 Q68 80 82 96" stroke={water} strokeWidth="9" strokeLinecap="round" />
          {/* Mill cottage */}
          <rect x="88" y="54" width="32" height="26" rx="2" fill={cream} />
          <path d="M83 56 L104 40 L125 56 Z" fill={roof} />
          {/* Waterwheel */}
          <circle cx="84" cy="72" r="11" stroke={wood} strokeWidth="3" fill="none" />
          <line x1="84" y1="61" x2="84" y2="83" stroke={wood} strokeWidth="2" />
          <line x1="73" y1="72" x2="95" y2="72" stroke={wood} strokeWidth="2" />
          <circle cx="84" cy="72" r="2.5" fill={lantern} />
        </g>
      )}

      {/* 6. GRAMMAR MEADOW — Wildflowers, pond, arched wooden bridge & pavilion */}
      {biome === "meadow" && (
        <g>
          <ellipse cx="52" cy="90" rx="22" ry="8" fill={water} />
          {/* Curved footbridge */}
          <path d="M36 88 Q52 74 68 88" stroke={wood} strokeWidth="4.5" fill="none" strokeLinecap="round" />
          {/* Study pavilion */}
          <rect x="84" y="58" width="4" height="26" fill={wood} />
          <rect x="116" y="58" width="4" height="26" fill={wood} />
          <rect x="80" y="81" width="44" height="5" rx="1.5" fill={stone} />
          <path d="M74 59 Q102 42 130 59 Z" fill={roofLight} />
          <circle cx="102" cy="43" r="3" fill={gold} />
          {/* Flowers */}
          <circle cx="34" cy="82" r="3" fill={blossom} />
          <circle cx="72" cy="84" r="2.8" fill={lantern} />
          <circle cx="126" cy="82" r="3" fill={blossom} />
        </g>
      )}

      {/* 7. EVERYDAY TOWN — Station, shops, crosswalk & vending machine */}
      {biome === "town" && (
        <g>
          {/* Station building */}
          <rect x="34" y="52" width="46" height="34" rx="2" fill={cream} />
          <rect x="30" y="47" width="54" height="7" rx="2" fill={roof} />
          <circle cx="57" cy="59" r="5" fill={lantern} />
          <rect x="46" y="70" width="22" height="16" rx="1" fill={roofLight} />
          {/* Cafe shop */}
          <rect x="86" y="60" width="34" height="26" rx="2" fill={cream} />
          <path d="M82 61 L103 48 L124 61 Z" fill={blossom} />
          {/* Cute vending machine */}
          <rect x="122" y="70" width="11" height="16" rx="1.5" fill={roofLight} />
          <rect x="124" y="73" width="7" height="6" fill={cream} />
          {/* Crosswalk stripes */}
          <rect x="52" y="92" width="10" height="3" fill={cream} />
          <rect x="68" y="92" width="10" height="3" fill={cream} />
          <rect x="84" y="92" width="10" height="3" fill={cream} />
        </g>
      )}

      {/* 8. READING COAST — Seaside cliffs, reading pagoda & ocean horizon */}
      {biome === "coast" && (
        <g>
          <ellipse cx="80" cy="92" rx="56" ry="13" fill={water} />
          {/* Cliff bluff */}
          <path d="M44 90 L52 64 L112 64 L120 90 Z" fill={stone} />
          <ellipse cx="82" cy="64" rx="30" ry="7" fill={grass} />
          {/* Seaside reading pagoda */}
          <rect x="66" y="43" width="32" height="20" rx="2" fill={cream} />
          <path d="M58 45 Q82 32 106 45 Z" fill={roof} />
          <rect x="75" y="49" width="14" height="10" rx="1" fill={lantern} />
          {/* Distant boat */}
          <polygon points="34,76 34,85 43,85" fill={cream} />
        </g>
      )}

      {/* 9. POTENTIAL PASS — Steep mountain slopes, stone gate & mist */}
      {biome === "pass" && (
        <g>
          <polygon points="32,88 76,28 118,88" fill={roofLight} opacity="0.85" />
          <polygon points="62,88 106,38 142,88" fill={roof} opacity="0.75" />
          {/* Stone steps */}
          <path d="M68 92 L78 72 L88 72 L96 92 Z" fill={stone} />
          {/* Mountain gate */}
          <rect x="64" y="54" width="5" height="24" fill={stone} />
          <rect x="92" y="54" width="5" height="24" fill={stone} />
          <path d="M57 52 Q80 46 104 52 L101 57 Q80 52 59 57 Z" fill={roof} />
          {/* Soft mist band */}
          <ellipse cx="52" cy="66" rx="20" ry="6" fill={cream} opacity="0.7" />
          <ellipse cx="114" cy="70" rx="18" ry="5" fill={cream} opacity="0.65" />
        </g>
      )}

      {/* 10. TIMBER HIGHLANDS — Alpine cedar forest & warm timber lodge */}
      {biome === "highlands" && (
        <g>
          <polygon points="40,26 24,78 56,78" fill={roof} />
          <polygon points="122,30 106,80 138,80" fill={roof} />
          <polygon points="56,42 42,84 70,84" fill={grass} />
          {/* Timber cabin */}
          <rect x="64" y="56" width="44" height="28" rx="2" fill={wood} />
          <path d="M58 58 L86 38 L114 58 Z" fill={roof} />
          <rect x="74" y="64" width="10" height="10" rx="1" fill={lantern} />
          <rect x="90" y="66" width="11" height="18" rx="1" fill={cream} />
          {/* Chimney smoke puff */}
          <circle cx="102" cy="34" r="4" fill={cream} opacity="0.75" />
          <circle cx="107" cy="27" r="5" fill={cream} opacity="0.6" />
        </g>
      )}

      {/* 11. CLOVER RIVER — Cascading waterfall, river & arched terracotta bridge */}
      {biome === "river" && (
        <g>
          {/* Hill & waterfall */}
          <path d="M26 84 Q56 36 86 84 Z" fill={grass} />
          <path d="M50 56 L58 56 L62 86 L46 86 Z" fill={water} />
          <path d="M53 58 L55 84" stroke={cream} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          {/* River pool */}
          <ellipse cx="86" cy="91" rx="46" ry="11" fill={water} />
          {/* Arched terracotta bridge */}
          <path d="M58 88 Q88 64 118 88" stroke={blossom} strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M62 83 Q88 62 114 83" stroke={wood} strokeWidth="2" fill="none" />
          {/* Riverside pavilion */}
          <rect x="108" y="62" width="22" height="18" rx="1.5" fill={cream} />
          <path d="M104 63 L119 52 L134 63 Z" fill={roof} />
        </g>
      )}

      {/* 12. MASTERY SUMMIT — Grand snow-kissed peak & golden multi-tiered pagoda */}
      {biome === "summit" && (
        <g>
          <polygon points="20,90 80,26 140,90" fill={roofLight} />
          <polygon points="62,45 80,26 98,45 88,49 80,43 72,49" fill={cream} />
          {/* Multi-tier summit pagoda */}
          <rect x="66" y="64" width="28" height="22" fill={cream} />
          <path d="M54 66 Q80 56 106 66 Z" fill={roof} />
          <rect x="70" y="48" width="20" height="14" fill={cream} />
          <path d="M60 50 Q80 40 100 50 Z" fill={roof} />
          <path d="M66 38 Q80 30 94 38 Z" fill={gold} />
          <line x1="80" y1="18" x2="80" y2="33" stroke={gold} strokeWidth="3" strokeLinecap="round" />
          <circle cx="80" cy="17" r="4" fill={gold} />
          {/* Celebratory lanterns */}
          <circle cx="58" cy="70" r="3.5" fill={lantern} />
          <circle cx="102" cy="70" r="3.5" fill={lantern} />
        </g>
      )}

      {/* Completion golden laurel accent */}
      {completed && (
        <g>
          <circle cx="132" cy="28" r="11" fill={gold} />
          <path
            d="M127 28 L130.5 31.5 L137.5 24.5"
            stroke="#22313F"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}
