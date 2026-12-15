import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PathChapter } from "../../api/engagement";
import { TulumiMascot } from "../brand/TulumiBrand";
import { CheckIcon, LockIcon, TrophyIcon } from "../ui/TulumiIcons";
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  buildWorldRouteSegments,
  getWorldDestination,
} from "./adventureWorldData";
import { DestinationLandmark } from "./DestinationLandmarks";

interface AdventureWorldMapProps {
  chapters: PathChapter[];
  selectedChapterNumber: number;
  currentChapterNumber: number;
  onSelectChapter: (chapterNumber: number) => void;
}

const MIN_ZOOM = 0.52;
const MAX_ZOOM = 1.65;

export function AdventureWorldMap({
  chapters,
  selectedChapterNumber,
  currentChapterNumber,
  onSelectChapter,
}: AdventureWorldMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState<number>(0.78);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [smoothCamera, setSmoothCamera] = useState<boolean>(true);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);

  const routeSegments = useMemo(
    () => buildWorldRouteSegments(chapters.map((c) => c.chapter_number)),
    [chapters]
  );

  const chapterMap = useMemo(() => {
    const m = new Map<number, PathChapter>();
    chapters.forEach((c) => m.set(c.chapter_number, c));
    return m;
  }, [chapters]);

  const clampPan = useCallback((x: number, y: number, z: number) => {
    const vp = viewportRef.current;
    if (!vp) return { x, y };
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    const scaledW = WORLD_WIDTH * z;
    const scaledH = WORLD_HEIGHT * z;

    const minX = Math.min(40, vw - scaledW - 40);
    const maxX = scaledW < vw ? (vw - scaledW) / 2 : 40;
    const minY = Math.min(40, vh - scaledH - 40);
    const maxY = scaledH < vh ? (vh - scaledH) / 2 : 40;

    return {
      x: scaledW < vw ? (vw - scaledW) / 2 : Math.max(minX, Math.min(maxX, x)),
      y: scaledH < vh ? (vh - scaledH) / 2 : Math.max(minY, Math.min(maxY, y)),
    };
  }, []);

  const focusOnChapter = useCallback(
    (chapterNumber: number, targetZoom?: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const dest = getWorldDestination(chapterNumber);
      const nextZoom = targetZoom ?? Math.max(zoom, vp.clientWidth < 640 ? 0.68 : 0.92);
      const rawX = vp.clientWidth / 2 - dest.worldX * nextZoom;
      const rawY = vp.clientHeight / 2 - dest.worldY * nextZoom;
      setSmoothCamera(true);
      setZoom(nextZoom);
      setPan(clampPan(rawX, rawY, nextZoom));
    },
    [clampPan, zoom]
  );

  const fitFullWorld = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const fitZ = Math.max(
      MIN_ZOOM,
      Math.min(1.0, (vp.clientWidth - 28) / WORLD_WIDTH, (vp.clientHeight - 28) / WORLD_HEIGHT)
    );
    const cx = (vp.clientWidth - WORLD_WIDTH * fitZ) / 2;
    const cy = (vp.clientHeight - WORLD_HEIGHT * fitZ) / 2;
    setSmoothCamera(true);
    setZoom(fitZ);
    setPan({ x: cx, y: cy });
  }, []);

  // Center on the learner's current chapter on initial mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      focusOnChapter(currentChapterNumber, undefined);
    }, 40);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentChapterNumber]);

  function handleZoomBy(delta: number) {
    const vp = viewportRef.current;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((zoom + delta).toFixed(2))));
    if (!vp) {
      setZoom(nextZoom);
      return;
    }
    // Zoom around viewport center
    const worldCenterX = (vp.clientWidth / 2 - pan.x) / zoom;
    const worldCenterY = (vp.clientHeight / 2 - pan.y) / zoom;
    const nextX = vp.clientWidth / 2 - worldCenterX * nextZoom;
    const nextY = vp.clientHeight / 2 - worldCenterY * nextZoom;
    setSmoothCamera(true);
    setZoom(nextZoom);
    setPan(clampPan(nextX, nextY, nextZoom));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    setSmoothCamera(false);
    setIsDragging(true);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current;
    if (!origin) return;
    const dx = e.clientX - origin.pointerX;
    const dy = e.clientY - origin.pointerY;
    if (Math.hypot(dx, dy) > 4) origin.moved = true;
    setPan(clampPan(origin.panX + dx, origin.panY + dy, zoom));
  }

  function handlePointerUp() {
    dragOriginRef.current = null;
    setIsDragging(false);
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      handleZoomBy(step);
    }
  }

  function handleLandmarkClick(chNum: number) {
    onSelectChapter(chNum);
    focusOnChapter(chNum, Math.max(zoom, 0.88));
  }

  return (
    <section
      aria-label="Tulumi Interactive Japanese Adventure World Map"
      className="relative flex flex-col overflow-hidden rounded-3xl border border-bluejp-soft bg-bluejp-pale shadow-layered-lg"
    >
      {/* Top Floating Map Controls Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-bluejp-soft/80 bg-ivory/90 px-4 py-2.5 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-extrabold text-ink-heading">Tulumi World Map</span>
          <span className="hidden text-ink-muted sm:inline">·</span>
          <span className="hidden text-ink-secondary sm:inline">
            Drag to explore · Scroll or tap controls to zoom · Click any destination
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => focusOnChapter(currentChapterNumber, 0.96)}
            className="rounded-xl border border-slatejp bg-bluejp-pale px-2.5 py-1 text-[11px] font-extrabold text-ink-heading transition hover:bg-dusty"
            title="Center on your current destination"
          >
            Current (Ch {currentChapterNumber})
          </button>
          <button
            type="button"
            onClick={fitFullWorld}
            className="rounded-xl border border-warmgray bg-cream px-2.5 py-1 text-[11px] font-extrabold text-ink-heading transition hover:border-dusty-border"
            title="View the entire 12-destination map"
          >
            Full World
          </button>
          <div className="flex items-center overflow-hidden rounded-xl border border-warmgray bg-cream">
            <button
              type="button"
              onClick={() => handleZoomBy(-0.16)}
              aria-label="Zoom out"
              className="px-2.5 py-1 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
            >
              −
            </button>
            <span className="border-x border-warmgray px-2 py-1 text-[11px] font-bold text-ink-secondary">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => handleZoomBy(0.16)}
              aria-label="Zoom in"
              className="px-2.5 py-1 text-xs font-extrabold text-ink-heading hover:bg-bluejp-pale"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Pan/Zoom Map Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className={`relative h-[470px] w-full select-none overflow-hidden touch-none sm:h-[560px] lg:h-[640px] ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Transformable World Canvas */}
        <div
          style={{
            width: WORLD_WIDTH,
            height: WORLD_HEIGHT,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: "0 0",
          }}
          className={`relative will-change-transform ${
            smoothCamera ? "transition-transform duration-500 ease-out motion-reduce:transition-none" : ""
          }`}
        >
          {/* ILLUSTRATED JAPANESE ADVENTURE LANDSCAPE SVG */}
          <svg
            width={WORLD_WIDTH}
            height={WORLD_HEIGHT}
            viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="tulumiSkyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgb(var(--tulumi-bluejp-pale))" />
                <stop offset="48%" stopColor="rgb(var(--tulumi-bluejp-mist))" />
                <stop offset="100%" stopColor="rgb(var(--tulumi-cream))" />
              </linearGradient>
              <linearGradient id="tulumiSeaGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="rgb(var(--tulumi-bluejp-soft))" stopOpacity="0.62" />
                <stop offset="100%" stopColor="rgb(var(--tulumi-dusty))" stopOpacity="0.48" />
              </linearGradient>
              <linearGradient id="tulumiLandGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgb(var(--tulumi-sage))" />
                <stop offset="65%" stopColor="rgb(var(--tulumi-cream))" />
                <stop offset="100%" stopColor="rgb(var(--tulumi-linen))" />
              </linearGradient>
              <linearGradient id="tulumiHighlandGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgb(var(--tulumi-bluejp-soft))" stopOpacity="0.7" />
                <stop offset="100%" stopColor="rgb(var(--tulumi-sage))" stopOpacity="0.85" />
              </linearGradient>
            </defs>

            {/* Sky & Coastal Sea Base */}
            <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill="url(#tulumiSkyGrad)" />
            <rect y="360" width={WORLD_WIDTH} height="600" fill="url(#tulumiSeaGrad)" />

            {/* Subtle Moon / Sun Halo */}
            <circle
              cx="1410"
              cy="110"
              r="54"
              fill="rgb(var(--tulumi-champagne-soft))"
              opacity="0.72"
            />
            <circle
              cx="1410"
              cy="110"
              r="34"
              fill="rgb(var(--tulumi-ivory))"
              opacity="0.85"
            />

            {/* Distant Mt. Fuji-Inspired Mountain Range */}
            <path
              d="M0 320 L180 185 L340 270 L560 150 L740 255 L970 140 L1210 72 L1450 230 L1600 185 L1600 380 L0 380 Z"
              fill="rgb(var(--tulumi-bluejp-soft))"
              opacity="0.42"
            />
            {/* Snow Cap on Mastery Summit Peak */}
            <path
              d="M1158 100 L1210 72 L1264 102 L1238 112 L1210 96 L1182 110 Z"
              fill="rgb(var(--tulumi-ivory))"
              opacity="0.82"
            />

            {/* Main Illustrated Japanese Continent & Peninsulas */}
            <path
              d="M70 860 C40 720, 90 540, 120 320 C150 155, 310 115, 540 135 C760 155, 920 110, 1180 115 C1420 120, 1520 220, 1515 415 C1510 565, 1495 720, 1345 775 C1190 830, 1085 695, 965 780 C840 865, 650 885, 455 865 C280 845, 110 930, 70 860 Z"
              fill="url(#tulumiLandGrad)"
              stroke="rgb(var(--tulumi-warmgray))"
              strokeWidth="4"
            />

            {/* Northern Highlands & Mountain Ridges */}
            <path
              d="M140 330 Q360 165 650 270 Q940 155 1290 225 Q1430 250 1470 365 L1420 420 Q1060 350 740 390 Q410 355 170 420 Z"
              fill="url(#tulumiHighlandGrad)"
              opacity="0.55"
            />

            {/* Flowing Clover River from Highlands to Particle Harbor Bay */}
            <path
              d="M665 180 C740 240, 665 320, 735 410 C800 490, 910 555, 955 710 C980 795, 1010 860, 1045 940"
              fill="none"
              stroke="rgb(var(--tulumi-dusty-strong))"
              strokeOpacity="0.42"
              strokeWidth="26"
              strokeLinecap="round"
            />
            <path
              d="M665 180 C740 240, 665 320, 735 410 C800 490, 910 555, 955 710 C980 795, 1010 860, 1045 940"
              fill="none"
              stroke="rgb(var(--tulumi-bluejp-pale))"
              strokeOpacity="0.65"
              strokeWidth="12"
              strokeLinecap="round"
            />

            {/* Decorative Rolling Hills & Rice Field Terraces */}
            <g opacity="0.55" fill="rgb(var(--tulumi-sage-tile))">
              <ellipse cx="305" cy="760" rx="115" ry="38" />
              <ellipse cx="1220" cy="560" rx="145" ry="44" />
              <ellipse cx="560" cy="560" rx="110" ry="32" />
            </g>
            {/* Subtle Rice Field Lines near Verb Valley */}
            <g stroke="rgb(var(--tulumi-sage-border))" strokeOpacity="0.4" strokeWidth="2">
              <path d="M1230 610 Q1290 598 1355 612" fill="none" />
              <path d="M1220 626 Q1290 614 1365 628" fill="none" />
              <path d="M1240 642 Q1295 632 1350 644" fill="none" />
            </g>

            {/* Decorative Pine Tree Clusters & Blossom Accents */}
            <g fill="rgb(var(--tulumi-sage-accent))" opacity="0.65">
              <polygon points="585,730 570,765 600,765" />
              <polygon points="610,740 598,770 622,770" />
              <polygon points="180,295 166,330 194,330" />
              <polygon points="340,210 326,245 354,245" />
              <polygon points="880,245 866,280 894,280" />
              <polygon points="1070,215 1056,250 1084,250" />
            </g>
            <g fill="rgb(var(--tulumi-tulip-accent))" opacity="0.65">
              <circle cx="145" cy="745" r="8" />
              <circle cx="285" cy="825" r="6" />
              <circle cx="1390" cy="495" r="7" />
              <circle cx="760" cy="185" r="6" />
            </g>

            {/* Drifting Atmospheric Clouds */}
            <g className="animate-cloud-drift motion-reduce:animate-none" fill="rgb(var(--tulumi-ivory))" opacity="0.58">
              <ellipse cx="260" cy="88" rx="74" ry="20" />
              <ellipse cx="304" cy="82" rx="44" ry="16" />
            </g>
            <g
              className="animate-cloud-drift motion-reduce:animate-none"
              style={{ animationDelay: "-7s" }}
              fill="rgb(var(--tulumi-ivory))"
              opacity="0.52"
            >
              <ellipse cx="905" cy="76" rx="82" ry="22" />
              <ellipse cx="950" cy="70" rx="48" ry="16" />
            </g>

            {/* Subtle Ocean Ripples */}
            <g
              className="animate-water-drift motion-reduce:animate-none"
              stroke="rgb(var(--tulumi-ivory))"
              strokeOpacity="0.45"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M110 915 Q145 907 180 915" fill="none" />
              <path d="M845 910 Q885 902 925 910" fill="none" />
              <path d="M1380 860 Q1420 852 1460 860" fill="none" />
              <path d="M1480 650 Q1515 642 1550 650" fill="none" />
            </g>

            {/* WINDING EXPEDITION ROUTE (Base Trail + Completed Golden/Sage Path) */}
            {routeSegments.map((seg) => {
              const fromCh = chapterMap.get(seg.fromChapter);
              const isCompletedSeg = fromCh?.status === "completed";
              const isActiveSeg =
                fromCh?.status === "completed" || seg.fromChapter < currentChapterNumber;
              return (
                <g key={`${seg.fromChapter}-${seg.toChapter}`}>
                  {/* Outer road border */}
                  <path
                    d={seg.d}
                    fill="none"
                    stroke="rgb(var(--tulumi-ivory))"
                    strokeOpacity="0.72"
                    strokeWidth="15"
                    strokeLinecap="round"
                  />
                  {/* Main pathway */}
                  <path
                    d={seg.d}
                    fill="none"
                    stroke={
                      isCompletedSeg
                        ? "rgb(var(--tulumi-champagne-accent))"
                        : isActiveSeg
                        ? "rgb(var(--tulumi-sage-border))"
                        : "rgb(var(--tulumi-dusty-strong))"
                    }
                    strokeOpacity={isCompletedSeg ? 0.92 : 0.58}
                    strokeWidth={isCompletedSeg ? "8" : "6"}
                    strokeDasharray={isCompletedSeg ? undefined : "12 12"}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Checkpoint Shrine Markers along the Route */}
            {routeSegments.map((seg) => {
              const fromCh = chapterMap.get(seg.fromChapter);
              const passed = Boolean(fromCh?.challenge?.completed);
              return (
                <g key={`cp-${seg.fromChapter}`} transform={`translate(${seg.midX}, ${seg.midY})`}>
                  <circle
                    r="11"
                    fill={passed ? "rgb(var(--tulumi-champagne))" : "rgb(var(--tulumi-ivory))"}
                    stroke={
                      passed
                        ? "rgb(var(--tulumi-champagne-border))"
                        : "rgb(var(--tulumi-dusty-border))"
                    }
                    strokeWidth="2.5"
                  />
                  <polygon
                    points="-5,3 0,-5 5,3"
                    fill={passed ? "rgb(var(--tulumi-champagne-deep))" : "rgb(var(--tulumi-slatejp-mid))"}
                  />
                </g>
              );
            })}
          </svg>

          {/* 12 INTERACTIVE ILLUSTRATED DESTINATIONS */}
          {chapters.map((ch) => {
            const dest = getWorldDestination(ch.chapter_number);
            const isSelected = ch.chapter_number === selectedChapterNumber;
            const isCurrent = ch.chapter_number === currentChapterNumber;
            const isCompleted = ch.status === "completed";
            const isLocked = ch.status === "locked";
            const pct =
              ch.total_lessons > 0
                ? Math.round((ch.completed_lessons / ch.total_lessons) * 100)
                : 0;

            return (
              <button
                key={ch.slug}
                type="button"
                onClick={() => handleLandmarkClick(ch.chapter_number)}
                style={{
                  left: `${dest.worldX}px`,
                  top: `${dest.worldY}px`,
                }}
                aria-label={`Chapter ${ch.chapter_number}: ${dest.name} (${pct}% complete)`}
                aria-pressed={isSelected}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none ${
                  isSelected ? "z-30" : isCurrent ? "z-20" : "z-10"
                }`}
              >
                {/* Current Destination Aura + Traveling Companion */}
                {isCurrent && (
                  <div className="pointer-events-none relative mb-0.5 flex items-center gap-1 rounded-full border border-slatejp bg-ivory/95 px-2.5 py-0.5 text-[10px] font-extrabold text-ink-heading shadow-layered">
                    <TulumiMascot mood="happy" stage="growing" size={20} />
                    <span>You are here</span>
                  </div>
                )}

                {/* Landmark Artwork Container */}
                <div
                  className={`relative rounded-3xl p-1 transition duration-300 motion-reduce:transition-none ${
                    isSelected
                      ? "scale-110 ring-4 ring-slatejp/55 bg-ivory/45 shadow-layered-lg"
                      : isCurrent
                      ? "scale-105 ring-2 ring-champagne-border bg-ivory/25 group-hover:scale-110"
                      : "group-hover:-translate-y-1.5 group-hover:scale-105"
                  }`}
                >
                  <DestinationLandmark
                    biome={dest.biome}
                    status={ch.status}
                    size={isCurrent || ch.chapter_number === 12 ? 152 : 134}
                  />

                  {/* Status Pill on Top-Right */}
                  <span
                    className={`absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-extrabold shadow-subtle ${
                      isCompleted
                        ? "border-champagne-border bg-champagne text-champagne-deep"
                        : isCurrent
                        ? "border-slatejp bg-bluejp-pale text-ink-heading"
                        : isLocked
                        ? "border-warmgray bg-linen text-ink-muted"
                        : "border-sage-border bg-sage text-sage-deep"
                    }`}
                  >
                    {isCompleted ? (
                      <TrophyIcon size={13} />
                    ) : isLocked ? (
                      <LockIcon size={12} />
                    ) : (
                      ch.chapter_number
                    )}
                  </span>
                </div>

                {/* Illustrated Nameplate Banner */}
                <div
                  className={`-mt-2 min-w-[154px] rounded-2xl border px-3 py-1.5 text-center shadow-layered transition ${
                    isSelected
                      ? "border-slatejp bg-ivory text-ink-heading"
                      : isCompleted
                      ? "border-champagne-border bg-ivory/95 text-ink-heading"
                      : isLocked
                      ? "border-warmgray bg-ivory/85 text-ink-secondary"
                      : "border-bluejp-soft bg-ivory/95 text-ink-heading group-hover:border-slatejp"
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                    <span>Ch {ch.chapter_number}</span>
                    <span>·</span>
                    <span className="font-jp">{dest.jpRegion}</span>
                  </div>
                  <div className="text-xs font-extrabold leading-tight text-ink-heading">
                    {dest.name}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-warmgray/80">
                      <div
                        className={`h-full rounded-full ${
                          isCompleted ? "bg-champagne-accent" : "bg-slatejp"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-extrabold text-ink-secondary">
                      {ch.completed_lessons}/{ch.total_lessons}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom-Left Legend Overlay */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden flex-wrap items-center gap-2 rounded-2xl border border-bluejp-soft/80 bg-ivory/90 px-3 py-1.5 text-[11px] font-bold text-ink-label backdrop-blur-sm md:flex">
          <span className="inline-flex items-center gap-1">
            <CheckIcon size={11} className="text-sage-deep" /> Completed
          </span>
          <span className="text-ink-muted">·</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-champagne-accent" /> Checkpoint Shrine
          </span>
          <span className="text-ink-muted">·</span>
          <span className="inline-flex items-center gap-1">
            <LockIcon size={11} /> Locked (Previewable)
          </span>
        </div>
      </div>

      {/* Quick Destination Ribbon (Accessible on Desktop, Tablet & Mobile) */}
      <div className="relative z-20 flex items-center gap-1.5 overflow-x-auto border-t border-bluejp-soft/80 bg-ivory/95 px-3 py-2">
        <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
          Jump:
        </span>
        {chapters.map((ch) => {
          const dest = getWorldDestination(ch.chapter_number);
          const isSelected = ch.chapter_number === selectedChapterNumber;
          const isCurrent = ch.chapter_number === currentChapterNumber;
          return (
            <button
              key={ch.slug}
              type="button"
              onClick={() => handleLandmarkClick(ch.chapter_number)}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition ${
                isSelected
                  ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-subtle"
                  : isCurrent
                  ? "border-champagne-border bg-champagne-soft text-ink-heading"
                  : ch.status === "completed"
                  ? "border-sage-border bg-sage/60 text-sage-deep"
                  : "border-warmgray bg-cream text-ink-secondary hover:text-ink-heading"
              }`}
            >
              {ch.chapter_number}. {dest.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}
