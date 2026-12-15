/**
 * Illustrated SVG scenes for Picture Speaking mode.
 * Designed with soft Tulumi colors that look crisp in both Light and Dark themes.
 */

export function PictureSceneCanvas({ sceneId }: { sceneId: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-bluejp-soft bg-bluejp-mist/70 p-2">
      <svg
        viewBox="0 0 480 220"
        role="img"
        aria-label={`Picture speaking scene: ${sceneId}`}
        className="h-48 w-full rounded-xl sm:h-56"
      >
        {sceneId === "cafe" && (
          <>
            <rect width="480" height="220" fill="#DCE5ED" className="dark:fill-[#223041]" />
            {/* Window & morning sun */}
            <rect x="30" y="20" width="170" height="100" rx="8" fill="#FAF8F3" stroke="#7189A5" strokeWidth="3" />
            <circle cx="80" cy="58" r="20" fill="#E6CF96" />
            <line x1="115" y1="20" x2="115" y2="120" stroke="#7189A5" strokeWidth="2.5" />
            {/* Café Table */}
            <rect x="40" y="148" width="400" height="58" rx="10" fill="#B89B7A" stroke="#5E4935" strokeWidth="2" />
            {/* Coffee cup with steam */}
            <rect x="130" y="118" width="44" height="32" rx="6" fill="#FAF8F3" stroke="#34495E" strokeWidth="2" />
            <path d="M174 126 Q188 126 188 136 Q188 144 174 144" fill="none" stroke="#34495E" strokeWidth="2.5" />
            <path d="M144 112 Q148 102 144 94" fill="none" stroke="#7189A5" strokeWidth="2" strokeLinecap="round" />
            <path d="M158 112 Q162 102 158 94" fill="none" stroke="#7189A5" strokeWidth="2" strokeLinecap="round" />
            {/* Croissant / Bread on plate */}
            <ellipse cx="245" cy="146" rx="34" ry="10" fill="#FAF8F3" stroke="#7189A5" strokeWidth="1.5" />
            <ellipse cx="245" cy="138" rx="22" ry="11" fill="#D7B96F" stroke="#7A5E28" strokeWidth="1.5" />
            {/* Open Book */}
            <rect x="315" y="128" width="76" height="26" rx="3" fill="#FAF8F3" stroke="#34495E" strokeWidth="2" />
            <line x1="353" y1="128" x2="353" y2="154" stroke="#7189A5" strokeWidth="2" />
          </>
        )}

        {sceneId === "station" && (
          <>
            <rect width="480" height="220" fill="#DCE5ED" className="dark:fill-[#1D2A38]" />
            {/* Platform canopy & clock */}
            <rect x="0" y="0" width="480" height="34" fill="#526B83" />
            <circle cx="240" cy="64" r="20" fill="#FAF8F3" stroke="#34495E" strokeWidth="2.5" />
            <line x1="240" y1="64" x2="240" y2="52" stroke="#34495E" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="240" y1="64" x2="250" y2="68" stroke="#34495E" strokeWidth="2" strokeLinecap="round" />
            {/* Train */}
            <rect x="30" y="96" width="280" height="72" rx="14" fill="#FAF8F3" stroke="#34495E" strokeWidth="2.5" />
            <rect x="30" y="138" width="280" height="12" fill="#89A385" />
            <rect x="52" y="108" width="46" height="24" rx="4" fill="#B7C8D8" stroke="#526B83" strokeWidth="1.5" />
            <rect x="112" y="108" width="46" height="24" rx="4" fill="#B7C8D8" stroke="#526B83" strokeWidth="1.5" />
            <rect x="172" y="108" width="46" height="24" rx="4" fill="#B7C8D8" stroke="#526B83" strokeWidth="1.5" />
            <rect x="232" y="108" width="54" height="24" rx="4" fill="#B7C8D8" stroke="#526B83" strokeWidth="1.5" />
            {/* Platform & yellow tactile line */}
            <rect x="0" y="168" width="480" height="52" fill="#C7D2DB" />
            <rect x="0" y="176" width="480" height="7" fill="#D7B96F" />
            {/* Commuter silhouette */}
            <circle cx="385" cy="126" r="13" fill="#526B83" />
            <rect x="372" y="142" width="26" height="42" rx="8" fill="#7189A5" />
          </>
        )}

        {sceneId === "park" && (
          <>
            <rect width="480" height="220" fill="#DCE7F0" className="dark:fill-[#1F2D3C]" />
            <circle cx="400" cy="48" r="24" fill="#E6CF96" />
            {/* Grass & path */}
            <ellipse cx="240" cy="210" rx="280" ry="70" fill="#A9B9A5" />
            {/* Sakura Tree */}
            <rect x="118" y="105" width="22" height="72" rx="4" fill="#7E6551" />
            <circle cx="105" cy="86" r="36" fill="#EAD2C9" />
            <circle cx="145" cy="76" r="40" fill="#F4E5DF" />
            <circle cx="172" cy="96" r="30" fill="#EAD2C9" />
            {/* Park Bench */}
            <rect x="260" y="140" width="110" height="16" rx="4" fill="#8F6E56" />
            <rect x="268" y="156" width="8" height="24" fill="#5E4935" />
            <rect x="354" y="156" width="8" height="24" fill="#5E4935" />
            {/* Falling petals */}
            <circle cx="220" cy="70" r="4" fill="#D6A18D" />
            <circle cx="255" cy="96" r="3.5" fill="#EAD2C9" />
            <circle cx="290" cy="64" r="4" fill="#D6A18D" />
          </>
        )}

        {sceneId === "classroom" && (
          <>
            <rect width="480" height="220" fill="#F4F0E8" className="dark:fill-[#222E3C]" />
            {/* Chalkboard */}
            <rect x="90" y="24" width="300" height="96" rx="6" fill="#2F5241" stroke="#8F6E56" strokeWidth="6" />
            <text x="240" y="78" textAnchor="middle" fill="#FAF8F3" fontSize="22" fontWeight="700">
              にほんご・あいうえお
            </text>
            {/* Desks */}
            <rect x="75" y="154" width="110" height="44" rx="6" fill="#C9A88A" stroke="#7E6551" strokeWidth="2" />
            <rect x="185" y="142" width="34" height="14" rx="2" fill="#FAF8F3" stroke="#526B83" strokeWidth="1.5" />
            <rect x="295" y="154" width="110" height="44" rx="6" fill="#C9A88A" stroke="#7E6551" strokeWidth="2" />
            <rect x="330" y="142" width="34" height="14" rx="2" fill="#DCE5ED" stroke="#526B83" strokeWidth="1.5" />
          </>
        )}

        {sceneId === "market" && (
          <>
            <rect width="480" height="220" fill="#F5EDD8" className="dark:fill-[#242D38]" />
            {/* Awning */}
            <rect x="20" y="16" width="440" height="36" rx="8" fill="#7189A5" />
            <rect x="80" y="16" width="60" height="36" fill="#FAF8F3" opacity="0.35" />
            <rect x="200" y="16" width="60" height="36" fill="#FAF8F3" opacity="0.35" />
            <rect x="320" y="16" width="60" height="36" fill="#FAF8F3" opacity="0.35" />
            {/* Wooden fruit crates */}
            <rect x="60" y="128" width="150" height="68" rx="6" fill="#B89B7A" stroke="#5E4935" strokeWidth="2" />
            <rect x="270" y="128" width="150" height="68" rx="6" fill="#B89B7A" stroke="#5E4935" strokeWidth="2" />
            {/* Apples */}
            <circle cx="100" cy="116" r="16" fill="#C96B5E" />
            <circle cx="136" cy="114" r="16" fill="#D67C6E" />
            <circle cx="172" cy="116" r="16" fill="#C96B5E" />
            {/* Mikan */}
            <circle cx="310" cy="116" r="15" fill="#DF9A57" />
            <circle cx="345" cy="114" r="15" fill="#E6AB6A" />
            <circle cx="380" cy="116" r="15" fill="#DF9A57" />
          </>
        )}

        {sceneId === "room" && (
          <>
            <rect width="480" height="220" fill="#233041" />
            {/* Night window & crescent moon */}
            <rect x="44" y="24" width="150" height="106" rx="8" fill="#171E27" stroke="#7189A5" strokeWidth="3" />
            <circle cx="145" cy="60" r="16" fill="#E6CF96" />
            <circle cx="152" cy="56" r="14" fill="#171E27" />
            <circle cx="80" cy="48" r="2" fill="#E6CF96" />
            <circle cx="110" cy="84" r="1.8" fill="#E6CF96" />
            {/* Desk & warm study lamp */}
            <rect x="210" y="148" width="230" height="52" rx="8" fill="#6B5A49" stroke="#3D3127" strokeWidth="2" />
            <polygon points="380,82 414,82 426,110 368,110" fill="#E6CF96" />
            <line x1="397" y1="110" x2="397" y2="148" stroke="#B7C8D8" strokeWidth="3" />
            {/* Notebook */}
            <rect x="255" y="132" width="74" height="18" rx="3" fill="#FAF8F3" stroke="#526B83" strokeWidth="1.5" />
          </>
        )}
      </svg>
    </div>
  );
}
