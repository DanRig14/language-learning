import type { ReactNode } from "react";
import {
  BASE_KANA_MNEMONICS,
  FOREIGN_COMBO_MNEMONICS,
} from "../../data/kanaMnemonics";

/**
 * Original colorful SVG mnemonic illustrations mapped to every Hiragana, Katakana,
 * Dakuten, Handakuten, and Combination character in Tulumi's Lessons 1-10.
 * Uses established Tofugu-inspired visual associations in a cohesive, friendly style.
 */

const DAKUTEN_TO_BASE: Record<string, string> = {
  が: "か", ぎ: "き", ぐ: "く", げ: "け", ご: "こ",
  ざ: "さ", じ: "し", ず: "す", ぜ: "せ", ぞ: "そ",
  だ: "た", ぢ: "ち", づ: "つ", で: "て", ど: "と",
  ば: "は", び: "ひ", ぶ: "ふ", べ: "へ", ぼ: "ほ",
  ガ: "カ", ギ: "キ", グ: "ク", ゲ: "ケ", ゴ: "コ",
  ザ: "サ", ジ: "シ", ズ: "ス", ゼ: "セ", ゾ: "ソ",
  ダ: "タ", ヂ: "チ", ヅ: "ツ", デ: "テ", ド: "ト",
  バ: "ハ", ビ: "ヒ", ブ: "フ", ベ: "ヘ", ボ: "ホ",
  ヴ: "ウ",
};

const HANDAKUTEN_TO_BASE: Record<string, string> = {
  ぱ: "は", ぴ: "ひ", ぷ: "ふ", ぺ: "へ", ぽ: "ほ",
  パ: "ハ", ピ: "ヒ", プ: "フ", ペ: "ヘ", ポ: "ホ",
};

interface VisualMeta {
  bg: string;
  accent: string;
  label: string;
  draw: () => ReactNode;
}

const VISUALS: Record<string, VisualMeta> = {
  // === HIRAGANA ===
  あ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Apple 'A'",
    draw: () => (
      <g>
        <circle cx="40" cy="46" r="21" fill="#E36A5B" />
        <path d="M40 25 Q46 14 54 16 Q49 25 40 25 Z" fill="#5D9E6B" />
        <path d="M40 25 L40 16" stroke="#6E4B3A" strokeWidth="3" strokeLinecap="round" />
        <text x="40" y="54" textAnchor="middle" fontSize="22" fontWeight="800" fill="#FFF7F2">A</text>
      </g>
    ),
  },
  い: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Two Eels",
    draw: () => (
      <g>
        <path d="M26 20 Q20 42 30 60" stroke="#3B82A6" strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M52 24 Q58 42 50 56" stroke="#5FA8C9" strokeWidth="7" fill="none" strokeLinecap="round" />
        <circle cx="25" cy="24" r="2" fill="#FFF" />
        <circle cx="53" cy="28" r="2" fill="#FFF" />
      </g>
    ),
  },
  う: {
    bg: "#FBF1DC", accent: "#C98A36", label: "Boxer 'Oo!'",
    draw: () => (
      <g>
        <circle cx="40" cy="20" r="8" fill="#E5A854" />
        <path d="M28 36 Q54 34 44 62" stroke="#C98A36" strokeWidth="7" fill="none" strokeLinecap="round" />
        <circle cx="24" cy="44" r="6" fill="#D95D4E" />
      </g>
    ),
  },
  え: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Energetic Ninja",
    draw: () => (
      <g>
        <circle cx="42" cy="18" r="7" fill="#34495E" />
        <rect x="36" y="15" width="12" height="3" fill="#D95D4E" />
        <path d="M24 32 L52 30 L28 56 L58 58" stroke="#34495E" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  お: {
    bg: "#ECE7F6", accent: "#745FA8", label: "UFO over 'o'",
    draw: () => (
      <g>
        <ellipse cx="58" cy="22" rx="12" ry="5" fill="#745FA8" />
        <ellipse cx="58" cy="19" rx="6" ry="4" fill="#B9A7E0" />
        <circle cx="36" cy="50" r="14" stroke="#5A468E" strokeWidth="6" fill="none" />
        <path d="M22 32 L46 32 M34 22 L34 62" stroke="#5A468E" strokeWidth="4" strokeLinecap="round" />
      </g>
    ),
  },
  か: {
    bg: "#FDE8E2", accent: "#C75A4A", label: "Cutting Blade",
    draw: () => (
      <g>
        <path d="M20 34 Q44 26 42 58" stroke="#4A6078" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M34 18 L24 62" stroke="#C75A4A" strokeWidth="5" strokeLinecap="round" />
        <path d="M56 28 L64 40" stroke="#E09F3E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  き: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Old Key",
    draw: () => (
      <g>
        <circle cx="40" cy="54" r="13" stroke="#C68B2C" strokeWidth="5" fill="#F5D99B" />
        <path d="M40 16 L40 41 M28 24 L52 24 M28 33 L52 33" stroke="#9C6A1B" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  く: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Cuckoo Beak",
    draw: () => (
      <g>
        <path d="M54 18 L24 40 L54 62" stroke="#E09F3E" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="52" cy="34" r="4" fill="#34495E" />
      </g>
    ),
  },
  け: {
    bg: "#F4E8DC", accent: "#9A6238", label: "Beer Keg",
    draw: () => (
      <g>
        <rect x="24" y="18" width="32" height="44" rx="10" fill="#C78A56" stroke="#8C552B" strokeWidth="3" />
        <line x1="24" y1="30" x2="56" y2="30" stroke="#5A3921" strokeWidth="3" />
        <line x1="24" y1="50" x2="56" y2="50" stroke="#5A3921" strokeWidth="3" />
      </g>
    ),
  },
  こ: {
    bg: "#E2F1F8", accent: "#D96B43", label: "Two Koi Fish",
    draw: () => (
      <g>
        <ellipse cx="40" cy="27" rx="18" ry="7" fill="#E37A55" />
        <polygon points="56,27 65,21 65,33" fill="#E37A55" />
        <ellipse cx="40" cy="53" rx="18" ry="7" fill="#4E94B5" />
        <polygon points="24,53 15,47 15,59" fill="#4E94B5" />
      </g>
    ),
  },
  さ: {
    bg: "#FBF1DC", accent: "#D48836", label: "Smiling Face",
    draw: () => (
      <g>
        <circle cx="40" cy="40" r="24" fill="#F7D58B" />
        <line x1="24" y1="32" x2="56" y2="30" stroke="#5A4220" strokeWidth="4" strokeLinecap="round" />
        <path d="M28 48 Q40 58 52 48" stroke="#5A4220" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  し: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Fishhook",
    draw: () => (
      <g>
        <path d="M32 16 L32 48 Q32 62 46 60 Q58 58 60 44" stroke="#3B82A6" strokeWidth="6" fill="none" strokeLinecap="round" />
        <circle cx="32" cy="16" r="4" fill="#D95D4E" />
      </g>
    ),
  },
  す: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Swinging Rope",
    draw: () => (
      <g>
        <line x1="18" y1="26" x2="62" y2="26" stroke="#4C8C5C" strokeWidth="5" strokeLinecap="round" />
        <path d="M44 16 L44 46" stroke="#4C8C5C" strokeWidth="5" strokeLinecap="round" />
        <circle cx="40" cy="46" r="8" stroke="#D95D4E" strokeWidth="4" fill="none" />
        <path d="M46 52 Q46 62 34 64" stroke="#4C8C5C" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  せ: {
    bg: "#FDE8E2", accent: "#C75A4A", label: "Say 'Se!'",
    draw: () => (
      <g>
        <path d="M22 30 Q40 22 58 30 Q56 58 40 58 Q24 58 22 30 Z" fill="#E36A5B" />
        <rect x="28" y="31" width="24" height="7" rx="2" fill="#FFF" />
      </g>
    ),
  },
  そ: {
    bg: "#E6EFE6", accent: "#4E8D6B", label: "Songbird",
    draw: () => (
      <g>
        <path d="M26 22 L52 22 L28 38 L54 38 Q36 52 46 62" stroke="#4E8D6B" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="52" cy="22" r="4" fill="#E09F3E" />
      </g>
    ),
  },
  た: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Spells 'ta'",
    draw: () => (
      <g>
        <text x="27" y="54" textAnchor="middle" fontSize="34" fontWeight="900" fill="#34495E">t</text>
        <text x="53" y="54" textAnchor="middle" fontSize="30" fontWeight="900" fill="#D95D4E">a</text>
      </g>
    ),
  },
  ち: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Cheerleader 5",
    draw: () => (
      <g>
        <text x="40" y="56" textAnchor="middle" fontSize="42" fontWeight="900" fill="#D95D4E">5</text>
        <circle cx="58" cy="24" r="7" fill="#E8B84B" />
      </g>
    ),
  },
  つ: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "Tsunami Wave",
    draw: () => (
      <g>
        <path d="M16 42 Q42 14 60 36 Q66 54 38 60" stroke="#2D78A3" strokeWidth="8" fill="none" strokeLinecap="round" />
        <circle cx="52" cy="30" r="3" fill="#FFF" />
        <circle cx="44" cy="24" r="2.5" fill="#FFF" />
      </g>
    ),
  },
  て: {
    bg: "#F4E8DC", accent: "#9A6238", label: "Dog's Tail",
    draw: () => (
      <g>
        <path d="M18 26 L58 24 Q34 38 42 58 Q48 64 58 60" stroke="#9A6238" strokeWidth="7" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  と: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Toe & Thorn",
    draw: () => (
      <g>
        <ellipse cx="44" cy="48" rx="18" ry="13" fill="#F2B89B" stroke="#B87456" strokeWidth="3" />
        <path d="M28 18 L38 40" stroke="#D95D4E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  な: {
    bg: "#F4E8DC", accent: "#8C6239", label: "Rope Knot",
    draw: () => (
      <g>
        <path d="M20 26 L42 26 M30 16 L24 44" stroke="#8C6239" strokeWidth="5" strokeLinecap="round" />
        <circle cx="46" cy="54" r="9" stroke="#C98A36" strokeWidth="5" fill="none" />
        <circle cx="58" cy="28" r="4" fill="#D95D4E" />
      </g>
    ),
  },
  に: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Knee Cap",
    draw: () => (
      <g>
        <path d="M24 18 Q20 40 26 62" stroke="#4C8C5C" strokeWidth="6" fill="none" strokeLinecap="round" />
        <line x1="38" y1="30" x2="60" y2="30" stroke="#34495E" strokeWidth="5" strokeLinecap="round" />
        <line x1="38" y1="52" x2="60" y2="52" stroke="#34495E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  ぬ: {
    bg: "#FBF1DC", accent: "#C98A36", label: "Noodles + Loop",
    draw: () => (
      <g>
        <circle cx="36" cy="44" r="16" stroke="#C98A36" strokeWidth="5" fill="none" />
        <circle cx="58" cy="54" r="6" stroke="#D95D4E" strokeWidth="4" fill="#FDE8E2" />
        <line x1="26" y1="18" x2="42" y2="56" stroke="#8C552B" strokeWidth="4" strokeLinecap="round" />
      </g>
    ),
  },
  ね: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Neko (Cat)",
    draw: () => (
      <g>
        <circle cx="38" cy="44" r="16" fill="#9E8BC9" />
        <polygon points="24,34 26,18 36,30" fill="#9E8BC9" />
        <polygon points="52,34 50,18 40,30" fill="#9E8BC9" />
        <circle cx="33" cy="42" r="2.5" fill="#FFF" />
        <circle cx="43" cy="42" r="2.5" fill="#FFF" />
        <circle cx="58" cy="54" r="5" stroke="#5A468E" strokeWidth="3.5" fill="none" />
      </g>
    ),
  },
  の: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "'No' Sign",
    draw: () => (
      <g>
        <circle cx="40" cy="40" r="22" stroke="#D95D4E" strokeWidth="6" fill="none" />
        <line x1="26" y1="26" x2="54" y2="54" stroke="#D95D4E" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
  },
  は: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "H + a",
    draw: () => (
      <g>
        <text x="27" y="54" textAnchor="middle" fontSize="32" fontWeight="900" fill="#3B82A6">H</text>
        <text x="54" y="54" textAnchor="middle" fontSize="28" fontWeight="900" fill="#D95D4E">a</text>
      </g>
    ),
  },
  ひ: {
    bg: "#FBF1DC", accent: "#D48836", label: "Big Smile 'Hee!'",
    draw: () => (
      <g>
        <path d="M18 30 Q40 70 62 30" stroke="#D48836" strokeWidth="8" fill="#FDE8C4" strokeLinecap="round" />
        <circle cx="28" cy="24" r="3" fill="#34495E" />
        <circle cx="52" cy="24" r="3" fill="#34495E" />
      </g>
    ),
  },
  ふ: {
    bg: "#E2F1F8", accent: "#34699A", label: "Mount Fuji",
    draw: () => (
      <g>
        <polygon points="14,62 40,20 66,62" fill="#4E83B5" />
        <polygon points="31,35 40,20 49,35 44,32 40,36 36,32" fill="#FFF" />
        <circle cx="18" cy="44" r="5" fill="#D4E8F5" />
        <circle cx="62" cy="44" r="5" fill="#D4E8F5" />
      </g>
    ),
  },
  へ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Mountain Peak",
    draw: () => (
      <g>
        <path d="M14 54 L36 28 L66 56" stroke="#4C8C5C" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="36" cy="18" r="4" fill="#E8B84B" />
      </g>
    ),
  },
  ほ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Holiday Hat",
    draw: () => (
      <g>
        <polygon points="22,36 40,14 58,36" fill="#D95D4E" />
        <rect x="20" y="34" width="40" height="7" rx="3" fill="#FFF" />
        <circle cx="40" cy="14" r="4" fill="#FFF" />
        <text x="40" y="60" textAnchor="middle" fontSize="18" fontWeight="800" fill="#34495E">ho</text>
      </g>
    ),
  },
  ま: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Ship's Mast",
    draw: () => (
      <g>
        <line x1="40" y1="14" x2="40" y2="62" stroke="#6E4B3A" strokeWidth="5" strokeLinecap="round" />
        <rect x="22" y="22" width="36" height="8" rx="3" fill="#E36A5B" />
        <rect x="24" y="36" width="32" height="8" rx="3" fill="#3B82A6" />
        <path d="M22 58 Q40 66 58 58" stroke="#6E4B3A" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  み: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Age 21 ('Me!')",
    draw: () => (
      <g>
        <text x="40" y="54" textAnchor="middle" fontSize="34" fontWeight="900" fill="#745FA8">21</text>
        <circle cx="60" cy="22" r="5" fill="#E8B84B" />
      </g>
    ),
  },
  む: {
    bg: "#F4E8DC", accent: "#6E4B3A", label: "Cow 'Moo!'",
    draw: () => (
      <g>
        <ellipse cx="40" cy="46" rx="18" ry="15" fill="#FFF" stroke="#5A4220" strokeWidth="3" />
        <ellipse cx="40" cy="52" rx="12" ry="7" fill="#F2B8B5" />
        <path d="M24 32 Q20 20 28 24 M56 32 Q60 20 52 24" stroke="#8C6239" strokeWidth="4" fill="none" strokeLinecap="round" />
        <circle cx="34" cy="40" r="2.5" fill="#34495E" />
        <circle cx="46" cy="40" r="2.5" fill="#34495E" />
      </g>
    ),
  },
  め: {
    bg: "#FBF1DC", accent: "#C98A36", label: "Messy Noodles",
    draw: () => (
      <g>
        <path d="M26 20 Q40 48 56 36 Q60 56 36 58 Q20 56 26 36" stroke="#C98A36" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  も: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "More Worms",
    draw: () => (
      <g>
        <path d="M38 16 L34 52 Q34 62 48 60 Q58 58 58 46" stroke="#3B82A6" strokeWidth="5" fill="none" strokeLinecap="round" />
        <line x1="22" y1="28" x2="54" y2="28" stroke="#D95D4E" strokeWidth="5" strokeLinecap="round" />
        <line x1="22" y1="40" x2="52" y2="40" stroke="#D95D4E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  や: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Yak Horns",
    draw: () => (
      <g>
        <ellipse cx="40" cy="48" rx="16" ry="14" fill="#8C552B" />
        <path d="M26 38 Q16 20 28 18 M54 38 Q64 20 52 18" stroke="#E8D5B5" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="34" cy="46" r="2.5" fill="#FFF" />
        <circle cx="46" cy="46" r="2.5" fill="#FFF" />
      </g>
    ),
  },
  ゆ: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "Unique Fish",
    draw: () => (
      <g>
        <ellipse cx="38" cy="42" rx="18" ry="13" fill="#4BA3C7" />
        <polygon points="54,42 66,32 66,52" fill="#E09F3E" />
        <circle cx="28" cy="39" r="3" fill="#FFF" />
      </g>
    ),
  },
  よ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Yo-Yo",
    draw: () => (
      <g>
        <line x1="40" y1="14" x2="40" y2="44" stroke="#34495E" strokeWidth="3.5" />
        <line x1="40" y1="24" x2="58" y2="24" stroke="#34495E" strokeWidth="4" strokeLinecap="round" />
        <circle cx="40" cy="54" r="12" fill="#D95D4E" />
        <circle cx="40" cy="54" r="5" fill="#FBF1DC" />
      </g>
    ),
  },
  ら: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Standing Rabbit",
    draw: () => (
      <g>
        <ellipse cx="36" cy="22" rx="5" ry="12" fill="#B9A7E0" />
        <ellipse cx="46" cy="22" rx="5" ry="12" fill="#B9A7E0" />
        <circle cx="41" cy="46" r="15" fill="#9E8BC9" />
        <circle cx="36" cy="44" r="2.5" fill="#FFF" />
        <circle cx="46" cy="44" r="2.5" fill="#FFF" />
      </g>
    ),
  },
  り: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "River Reeds",
    draw: () => (
      <g>
        <path d="M28 20 Q24 40 28 58" stroke="#4C8C5C" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M52 16 Q56 42 46 64" stroke="#6EB07E" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  る: {
    bg: "#FDE8E2", accent: "#C93B52", label: "Ruby Loop",
    draw: () => (
      <g>
        <polygon points="40,26 54,40 40,62 26,40" fill="#D9455F" />
        <polygon points="40,26 48,40 40,54 32,40" fill="#F48A9C" />
      </g>
    ),
  },
  れ: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Reindeer Kick",
    draw: () => (
      <g>
        <line x1="28" y1="18" x2="28" y2="62" stroke="#8C552B" strokeWidth="6" strokeLinecap="round" />
        <path d="M20 34 L50 30 Q44 54 60 58" stroke="#C98A36" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ろ: {
    bg: "#E8EEF2", accent: "#4E6B85", label: "Open Road",
    draw: () => (
      <g>
        <path d="M24 22 L52 22 L32 38 Q56 40 52 56 Q46 64 26 62" stroke="#4E6B85" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  わ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Wasp Belly",
    draw: () => (
      <g>
        <line x1="26" y1="18" x2="26" y2="62" stroke="#34495E" strokeWidth="6" strokeLinecap="round" />
        <path d="M26 36 Q58 26 56 50 Q52 62 38 60" stroke="#E0A526" strokeWidth="7" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  を: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Woah! Split",
    draw: () => (
      <g>
        <circle cx="40" cy="18" r="6" fill="#745FA8" />
        <path d="M22 30 L58 30 M36 24 L28 46 Q46 38 56 58" stroke="#5A468E" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ん: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Cursive 'n'",
    draw: () => (
      <g>
        <text x="40" y="56" textAnchor="middle" fontSize="42" fontWeight="900" fontStyle="italic" fill="#4C8C5C">n</text>
      </g>
    ),
  },

  // === KATAKANA ===
  ア: {
    bg: "#FDE8E2", accent: "#C75A4A", label: "Sharp Axe",
    draw: () => (
      <g>
        <line x1="42" y1="22" x2="32" y2="64" stroke="#8C552B" strokeWidth="6" strokeLinecap="round" />
        <path d="M20 22 L62 22 L50 38 Z" fill="#5D738A" />
      </g>
    ),
  },
  イ: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Artist Easel",
    draw: () => (
      <g>
        <line x1="52" y1="16" x2="22" y2="42" stroke="#8C552B" strokeWidth="6" strokeLinecap="round" />
        <line x1="44" y1="30" x2="44" y2="64" stroke="#C98A36" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
  },
  ウ: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Mohawk Crown",
    draw: () => (
      <g>
        <line x1="40" y1="14" x2="40" y2="26" stroke="#D95D4E" strokeWidth="6" strokeLinecap="round" />
        <path d="M22 38 L22 26 L58 26 Q58 54 36 64" stroke="#3B82A6" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  エ: {
    bg: "#E8EEF2", accent: "#4E6B85", label: "Elevator Doors",
    draw: () => (
      <g>
        <rect x="20" y="20" width="40" height="40" rx="4" fill="#C4D4E0" stroke="#4E6B85" strokeWidth="4" />
        <line x1="40" y1="20" x2="40" y2="60" stroke="#4E6B85" strokeWidth="4" />
      </g>
    ),
  },
  オ: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Opera Singer",
    draw: () => (
      <g>
        <circle cx="46" cy="18" r="6" fill="#745FA8" />
        <line x1="20" y1="32" x2="60" y2="32" stroke="#5A468E" strokeWidth="5" strokeLinecap="round" />
        <line x1="46" y1="26" x2="46" y2="62" stroke="#5A468E" strokeWidth="5" strokeLinecap="round" />
        <line x1="46" y1="34" x2="22" y2="56" stroke="#D95D4E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  カ: {
    bg: "#FDE8E2", accent: "#C75A4A", label: "Karate Chop",
    draw: () => (
      <g>
        <path d="M22 30 L56 30 L50 60 M40 16 L26 60" stroke="#C75A4A" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  キ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Skeleton Key",
    draw: () => (
      <g>
        <line x1="36" y1="16" x2="46" y2="64" stroke="#9C6A1B" strokeWidth="6" strokeLinecap="round" />
        <line x1="20" y1="30" x2="58" y2="26" stroke="#C68B2C" strokeWidth="6" strokeLinecap="round" />
        <line x1="18" y1="46" x2="60" y2="42" stroke="#C68B2C" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
  },
  ク: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Cook's Hat",
    draw: () => (
      <g>
        <path d="M36 18 L24 38 M34 26 L56 26 Q52 52 28 64" stroke="#3B82A6" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ケ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Tilted 'K'",
    draw: () => (
      <g>
        <text x="40" y="56" textAnchor="middle" fontSize="42" fontWeight="900" fill="#4C8C5C">K</text>
      </g>
    ),
  },
  コ: {
    bg: "#E8EEF2", accent: "#4E6B85", label: "Two Corners",
    draw: () => (
      <g>
        <path d="M22 24 L58 24 L58 56 L22 56" stroke="#4E6B85" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  サ: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Skewered Sardines",
    draw: () => (
      <g>
        <line x1="16" y1="32" x2="64" y2="32" stroke="#D95D4E" strokeWidth="5" strokeLinecap="round" />
        <line x1="30" y1="18" x2="30" y2="48" stroke="#3B82A6" strokeWidth="6" strokeLinecap="round" />
        <path d="M50 18 L50 42 Q50 58 38 62" stroke="#3B82A6" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  シ: {
    bg: "#FBF1DC", accent: "#D48836", label: "Smiley Looking UP",
    draw: () => (
      <g>
        <circle cx="28" cy="24" r="4.5" fill="#D95D4E" />
        <circle cx="24" cy="38" r="4.5" fill="#D95D4E" />
        <path d="M26 58 Q48 54 60 28" stroke="#3B82A6" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ス: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "Ski Slope",
    draw: () => (
      <g>
        <path d="M22 24 L54 24 L24 60 M44 44 L62 60" stroke="#2D78A3" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  セ: {
    bg: "#FDE8E2", accent: "#C75A4A", label: "Say 'Se!'",
    draw: () => (
      <g>
        <path d="M18 34 L60 28 L50 44 M32 18 L32 56 L58 56" stroke="#C75A4A" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ソ: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Sewing DOWN",
    draw: () => (
      <g>
        <circle cx="28" cy="24" r="4.5" fill="#745FA8" />
        <path d="M54 22 Q48 48 28 60" stroke="#745FA8" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  タ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Price Tag",
    draw: () => (
      <g>
        <path d="M36 18 L24 38 M34 26 L56 26 Q52 52 28 64" stroke="#C68B2C" strokeWidth="6" fill="none" strokeLinecap="round" />
        <line x1="32" y1="38" x2="46" y2="46" stroke="#D95D4E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  チ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Cheerleader",
    draw: () => (
      <g>
        <path d="M52 18 L26 24 M18 38 L62 38 M42 24 L42 46 Q42 58 30 64" stroke="#D95D4E" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ツ: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "Smiley Looking DOWN",
    draw: () => (
      <g>
        <circle cx="26" cy="24" r="4.5" fill="#2D78A3" />
        <circle cx="42" cy="22" r="4.5" fill="#2D78A3" />
        <path d="M58 24 Q52 50 28 60" stroke="#D95D4E" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  テ: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Telephone Pole",
    draw: () => (
      <g>
        <line x1="24" y1="22" x2="56" y2="22" stroke="#8C552B" strokeWidth="6" strokeLinecap="round" />
        <line x1="18" y1="36" x2="62" y2="36" stroke="#8C552B" strokeWidth="6" strokeLinecap="round" />
        <path d="M40 36 Q40 56 30 62" stroke="#5A3921" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ト: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Totem Pole",
    draw: () => (
      <g>
        <line x1="34" y1="14" x2="34" y2="64" stroke="#4C8C5C" strokeWidth="7" strokeLinecap="round" />
        <line x1="34" y1="34" x2="56" y2="44" stroke="#E09F3E" strokeWidth="7" strokeLinecap="round" />
      </g>
    ),
  },
  ナ: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Narwhal Horn",
    draw: () => (
      <g>
        <line x1="18" y1="32" x2="62" y2="32" stroke="#3B82A6" strokeWidth="6" strokeLinecap="round" />
        <path d="M42 16 L42 42 Q42 58 28 64" stroke="#2D5A78" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ニ: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Two Needles",
    draw: () => (
      <g>
        <line x1="24" y1="30" x2="56" y2="30" stroke="#745FA8" strokeWidth="6" strokeLinecap="round" />
        <line x1="18" y1="52" x2="62" y2="52" stroke="#5A468E" strokeWidth="7" strokeLinecap="round" />
      </g>
    ),
  },
  ヌ: {
    bg: "#FBF1DC", accent: "#C98A36", label: "Chopsticks & Noodle",
    draw: () => (
      <g>
        <path d="M22 24 L56 24 L26 60" stroke="#C98A36" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="28" y1="36" x2="58" y2="56" stroke="#D95D4E" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
  },
  ネ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Bird's Nest",
    draw: () => (
      <g>
        <line x1="40" y1="14" x2="40" y2="62" stroke="#8C552B" strokeWidth="5" strokeLinecap="round" />
        <path d="M22 26 L56 26 L22 50 M42 42 L58 52" stroke="#4C8C5C" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ノ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Long Nose",
    draw: () => (
      <g>
        <path d="M54 18 Q46 46 24 62" stroke="#D95D4E" strokeWidth="8" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ハ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Rice Hat",
    draw: () => (
      <g>
        <line x1="30" y1="24" x2="18" y2="58" stroke="#C68B2C" strokeWidth="7" strokeLinecap="round" />
        <line x1="50" y1="24" x2="62" y2="58" stroke="#C68B2C" strokeWidth="7" strokeLinecap="round" />
      </g>
    ),
  },
  ヒ: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Sideways Grin",
    draw: () => (
      <g>
        <path d="M28 18 L28 54 Q28 60 36 60 L58 60 M28 36 L56 28" stroke="#3B82A6" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  フ: {
    bg: "#E2F1F8", accent: "#34699A", label: "Mt. Fuji Slope",
    draw: () => (
      <g>
        <path d="M20 26 L58 26 Q54 52 26 62" stroke="#34699A" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ヘ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Mountain Peak",
    draw: () => (
      <g>
        <path d="M14 54 L36 28 L66 56" stroke="#4C8C5C" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ホ: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Holy Cross",
    draw: () => (
      <g>
        <line x1="40" y1="16" x2="40" y2="62" stroke="#745FA8" strokeWidth="6" strokeLinecap="round" />
        <line x1="18" y1="32" x2="62" y2="32" stroke="#745FA8" strokeWidth="6" strokeLinecap="round" />
        <line x1="26" y1="44" x2="18" y2="56" stroke="#E09F3E" strokeWidth="5" strokeLinecap="round" />
        <line x1="54" y1="44" x2="62" y2="56" stroke="#E09F3E" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },
  マ: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "Manta Ray",
    draw: () => (
      <g>
        <path d="M18 26 L60 26 L42 46 M34 40 L48 56" stroke="#2D78A3" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ミ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Three Missiles",
    draw: () => (
      <g>
        <line x1="24" y1="22" x2="54" y2="28" stroke="#D95D4E" strokeWidth="6" strokeLinecap="round" />
        <line x1="24" y1="38" x2="54" y2="44" stroke="#E09F3E" strokeWidth="6" strokeLinecap="round" />
        <line x1="22" y1="54" x2="56" y2="60" stroke="#D95D4E" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
  },
  ム: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Cow's Snout",
    draw: () => (
      <g>
        <path d="M40 18 L20 56 L58 54 M50 42 L60 60" stroke="#8C552B" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  メ: {
    bg: "#FDE8E2", accent: "#C75A4A", label: "Eye Scar 'X'",
    draw: () => (
      <g>
        <line x1="54" y1="18" x2="26" y2="62" stroke="#C75A4A" strokeWidth="6" strokeLinecap="round" />
        <line x1="26" y1="30" x2="54" y2="48" stroke="#34495E" strokeWidth="6" strokeLinecap="round" />
      </g>
    ),
  },
  モ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "More Bars",
    draw: () => (
      <g>
        <line x1="22" y1="24" x2="56" y2="24" stroke="#4C8C5C" strokeWidth="6" strokeLinecap="round" />
        <line x1="18" y1="40" x2="62" y2="40" stroke="#4C8C5C" strokeWidth="6" strokeLinecap="round" />
        <path d="M38 24 L38 56 L58 56" stroke="#34495E" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ヤ: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Yak Horn",
    draw: () => (
      <g>
        <path d="M18 34 L60 26 L48 44 M32 18 L44 62" stroke="#8C552B" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ユ: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "U-Boat Periscope",
    draw: () => (
      <g>
        <path d="M24 26 L54 26 L50 54 M16 56 L64 56" stroke="#2D78A3" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ヨ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Yogurt Cup",
    draw: () => (
      <g>
        <path d="M22 22 L56 22 L56 58 L22 58 M24 40 L56 40" stroke="#C68B2C" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ラ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "Cool Raptor",
    draw: () => (
      <g>
        <line x1="26" y1="22" x2="54" y2="22" stroke="#34495E" strokeWidth="6" strokeLinecap="round" />
        <path d="M20 36 L58 36 Q52 56 30 62" stroke="#4C8C5C" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  リ: {
    bg: "#E6EFE6", accent: "#4C8C5C", label: "River Reeds",
    draw: () => (
      <g>
        <line x1="28" y1="20" x2="28" y2="48" stroke="#4C8C5C" strokeWidth="6" strokeLinecap="round" />
        <path d="M52 18 L52 44 Q52 58 38 64" stroke="#6EB07E" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ル: {
    bg: "#F4E8DC", accent: "#8C552B", label: "Tree Roots",
    draw: () => (
      <g>
        <path d="M28 20 Q28 48 18 60 M46 18 L46 58 L62 46" stroke="#8C552B" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  レ: {
    bg: "#FDE8E2", accent: "#D95D4E", label: "Laser Beam",
    draw: () => (
      <g>
        <path d="M28 18 L28 58 L60 40" stroke="#D95D4E" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ロ: {
    bg: "#E8EEF2", accent: "#4E6B85", label: "Square Road",
    draw: () => (
      <g>
        <rect x="20" y="22" width="40" height="36" rx="4" stroke="#4E6B85" strokeWidth="7" fill="none" />
      </g>
    ),
  },
  ワ: {
    bg: "#ECE7F6", accent: "#745FA8", label: "Wine Glass",
    draw: () => (
      <g>
        <path d="M22 40 L22 24 L58 24 Q56 54 34 62" stroke="#745FA8" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
  },
  ヲ: {
    bg: "#E2F1F8", accent: "#2D78A3", label: "Wobbling Skier",
    draw: () => (
      <g>
        <path d="M20 24 L58 24 Q52 54 28 62 M20 38 L52 38" stroke="#2D78A3" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  ン: {
    bg: "#FBF1DC", accent: "#D48836", label: "One-Eyed Smiley UP",
    draw: () => (
      <g>
        <circle cx="26" cy="26" r="5" fill="#D95D4E" />
        <path d="M24 58 Q48 52 60 28" stroke="#D48836" strokeWidth="7" fill="none" strokeLinecap="round" />
      </g>
    ),
  },

  // === SPECIAL ===
  っ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Pause Beat",
    draw: () => (
      <g>
        <rect x="25" y="22" width="10" height="36" rx="4" fill="#C68B2C" />
        <rect x="45" y="22" width="10" height="36" rx="4" fill="#C68B2C" />
      </g>
    ),
  },
  ッ: {
    bg: "#FBF1DC", accent: "#C68B2C", label: "Pause Beat",
    draw: () => (
      <g>
        <rect x="25" y="22" width="10" height="36" rx="4" fill="#C68B2C" />
        <rect x="45" y="22" width="10" height="36" rx="4" fill="#C68B2C" />
      </g>
    ),
  },
  ー: {
    bg: "#E2F1F8", accent: "#3B82A6", label: "Long Stretch",
    draw: () => (
      <g>
        <line x1="14" y1="40" x2="66" y2="40" stroke="#3B82A6" strokeWidth="9" strokeLinecap="round" />
        <polygon points="60,32 70,40 60,48" fill="#D95D4E" />
      </g>
    ),
  },
};

const SMALL_COMBO_SECONDS = new Set([
  "ゃ", "ゅ", "ょ",
  "ャ", "ュ", "ョ",
  "ァ", "ィ", "ゥ", "ェ", "ォ",
]);

function normalizeKanaKey(raw: string): string {
  const trimmed = raw.trim();
  // Handle particle labels such as "は (particle)" or "へ (particle)"
  const parenIdx = trimmed.indexOf(" ");
  return parenIdx > 0 ? trimmed.slice(0, parenIdx).trim() : trimmed;
}

function resolveKanaParts(rawKana: string): {
  kana: string;
  baseKey: string;
  isDakuten: boolean;
  isHandakuten: boolean;
  comboSecond: string | null;
} | null {
  const kana = normalizeKanaKey(rawKana);
  if (!kana) return null;

  // Single character (core, dakuten, handakuten, っ, ッ, ー)
  if (kana.length === 1) {
    const isDakuten = Boolean(DAKUTEN_TO_BASE[kana]);
    const isHandakuten = Boolean(HANDAKUTEN_TO_BASE[kana]);
    const baseKey = isDakuten
      ? DAKUTEN_TO_BASE[kana]
      : isHandakuten
        ? HANDAKUTEN_TO_BASE[kana]
        : kana;
    if (!VISUALS[baseKey]) return null;
    return { kana, baseKey, isDakuten, isHandakuten, comboSecond: null };
  }

  // Two-character glide / foreign combo (e.g., きゃ, しゃ, ティ, ディ, ヴァ)
  if (kana.length === 2 && SMALL_COMBO_SECONDS.has(kana[1])) {
    const first = kana[0];
    const isDakuten = Boolean(DAKUTEN_TO_BASE[first]);
    const isHandakuten = Boolean(HANDAKUTEN_TO_BASE[first]);
    const baseKey = isDakuten
      ? DAKUTEN_TO_BASE[first]
      : isHandakuten
        ? HANDAKUTEN_TO_BASE[first]
        : first;
    if (!VISUALS[baseKey]) return null;
    return { kana, baseKey, isDakuten, isHandakuten, comboSecond: kana[1] };
  }

  return null;
}

export interface KanaMnemonicInfo {
  kana: string;
  title: string;
  explanation: string;
}

export function getKanaMnemonicInfo(rawKana: string): KanaMnemonicInfo | null {
  const parts = resolveKanaParts(rawKana);
  if (!parts) return null;
  const meta = VISUALS[parts.baseKey];
  if (!meta) return null;

  const foreign = FOREIGN_COMBO_MNEMONICS[parts.kana];
  if (foreign) {
    return {
      kana: parts.kana,
      title: foreign.title,
      explanation: foreign.explanation,
    };
  }

  if (parts.comboSecond) {
    const baseExplanation = BASE_KANA_MNEMONICS[parts.baseKey] ?? "";
    return {
      kana: parts.kana,
      title: `${meta.label} + Small ${parts.comboSecond}`,
      explanation: `Blend ${parts.kana[0]} (${meta.label}) smoothly with small ${parts.comboSecond} into one single beat. ${baseExplanation}`,
    };
  }

  if (parts.isDakuten) {
    const baseExplanation = BASE_KANA_MNEMONICS[parts.baseKey] ?? "";
    return {
      kana: parts.kana,
      title: `Voiced ${meta.label} (${parts.baseKey} + ゛)`,
      explanation: `Take ${parts.baseKey} (${meta.label}) and add two dakuten vibration marks (゛) to voice the consonant. ${baseExplanation}`,
    };
  }

  if (parts.isHandakuten) {
    const baseExplanation = BASE_KANA_MNEMONICS[parts.baseKey] ?? "";
    return {
      kana: parts.kana,
      title: `Popping ${meta.label} (${parts.baseKey} + ゜)`,
      explanation: `Take ${parts.baseKey} (${meta.label}) and add the small round pop-bubble (゜) to turn the sound into a crisp /p/. ${baseExplanation}`,
    };
  }

  return {
    kana: parts.kana,
    title: meta.label,
    explanation:
      BASE_KANA_MNEMONICS[parts.baseKey] ??
      `Picture ${meta.label} to remember ${parts.kana}.`,
  };
}

export function KanaMnemonicIllustration({
  kana,
  size = "md",
}: {
  kana: string;
  size?: "sm" | "md";
}) {
  const parts = resolveKanaParts(kana);
  if (!parts) return null;

  const meta = VISUALS[parts.baseKey];
  if (!meta) return null;

  const { isDakuten, isHandakuten, comboSecond } = parts;
  const dimClass = size === "sm" ? "h-14 w-14" : "h-20 w-20 sm:h-24 sm:w-24";

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-warmgray shadow-xs ${dimClass}`}
      style={{ backgroundColor: meta.bg }}
      aria-label={`Mnemonic illustration for ${parts.kana}: ${meta.label}`}
      title={meta.label}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full">
        {meta.draw()}

        {/* Dakuten vibration marks overlay */}
        {isDakuten && (
          <g>
            <circle cx="64" cy="16" r="11" fill="#D95D4E" />
            <text
              x="64"
              y="22"
              textAnchor="middle"
              fontSize="16"
              fontWeight="900"
              fill="#FFF"
            >
              ゛
            </text>
          </g>
        )}

        {/* Handakuten pop-bubble overlay */}
        {isHandakuten && (
          <g>
            <circle cx="64" cy="16" r="11" fill="#E09F3E" />
            <circle cx="64" cy="16" r="5" stroke="#FFF" strokeWidth="2.5" fill="none" />
          </g>
        )}

        {/* Yoon / foreign glide badge overlay */}
        {comboSecond && (
          <g>
            <rect x="44" y="48" width="32" height="26" rx="8" fill="#34495E" />
            <text
              x="60"
              y="66"
              textAnchor="middle"
              fontSize="15"
              fontWeight="800"
              fill="#FFF"
            >
              +{comboSecond}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
