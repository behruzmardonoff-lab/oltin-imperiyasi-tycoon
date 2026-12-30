import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import { Compass, Lock, RotateCcw, Wrench, ZoomIn, ZoomOut } from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import { balance, getSiteQuarryIncomePerSec } from '@/core';
import { useGameStore } from '@/store';
import { formatMoney, formatRate } from '@/utils/format';
import { emitBurst, emitFloatingText } from '@/utils/fxBus';

interface Point {
  x: number;
  y: number;
}

const BASE_HUB_POS: Point = { x: 24, y: 94 };
const LAB_HUB_POS: Point = { x: 54, y: 94 };

/**
 * Multi-point curved road waypoints matching the winding dirt roads of world_map_bg.jpg
 * from each exploration clearing down through the canyon junction to City Hub 1 (Base).
 */
const SITE_ROAD_WAYPOINTS: Record<string, Point[]> = {
  site_qizilqum_edge: [
    { x: 26, y: 66 },
    { x: 42, y: 74 },
    { x: 49, y: 84 },
    BASE_HUB_POS,
  ],
  site_zarafshon_terrace: [
    { x: 74, y: 68 },
    { x: 58, y: 78 },
    { x: 46, y: 86 },
    BASE_HUB_POS,
  ],
  site_nurota_ridge: [
    { x: 24, y: 42 },
    { x: 46, y: 52 },
    { x: 52, y: 68 },
    { x: 46, y: 84 },
    BASE_HUB_POS,
  ],
  site_olmaliq_belt: [
    { x: 54, y: 50 },
    { x: 51, y: 68 },
    { x: 46, y: 84 },
    BASE_HUB_POS,
  ],
  site_chotqol_fault: [
    { x: 42, y: 21 },
    { x: 53, y: 36 },
    { x: 52, y: 56 },
    { x: 48, y: 78 },
    BASE_HUB_POS,
  ],
  site_muruntov_deep: [
    { x: 73, y: 34 },
    { x: 55, y: 44 },
    { x: 52, y: 64 },
    { x: 47, y: 82 },
    BASE_HUB_POS,
  ],
};

const BASE_TO_LAB_WAYPOINTS: Point[] = [
  BASE_HUB_POS,
  { x: 39, y: 90 },
  LAB_HUB_POS,
];

function samplePath(points: Point[], rawT: number): { x: number; y: number; dx: number } {
  const t = Math.max(0, Math.min(1, rawT));
  if (points.length < 2) {
    return { x: points[0]?.x ?? 50, y: points[0]?.y ?? 50, dx: 1 };
  }
  const segCount = points.length - 1;
  const scaled = t * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  // Catmull-Rom-like smooth interpolation for natural curved road driving
  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[idx + 1];
  const p3 = points[Math.min(segCount, idx + 2)];

  const tt = localT * localT;
  const ttt = tt * localT;

  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * localT +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * tt +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * ttt);
  const y =
    0.5 *
    (2 * p1.y +
      (-p0.y + p2.y) * localT +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * tt +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * ttt);

  return { x, y, dx: p2.x - p1.x };
}

function buildSvgPath(points: Point[]): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    const midY = (prev.y + curr.y) / 2;
    d += ` Q ${prev.x} ${prev.y}, ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` T ${last.x} ${last.y}`;
  return d;
}

export function WorldMapScene() {
  const game = useGameStore((s) => s.game);
  const selectSite = useGameStore((s) => s.selectSite);
  const setActiveScene = useGameStore((s) => s.setActiveScene);

  const mapLayerRef = useRef<HTMLDivElement | null>(null);
  const [cam, setCam] = useState({ x: 0, y: 0, scale: 1 });
  const [shaking, setShaking] = useState(false);
  const [popId, setPopId] = useState<string | null>(null);

  const camRef = useRef({ x: 0, y: 0, scale: 1, vx: 0, vy: 0 });
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const dragRef = useRef({
    active: false,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const clampCam = (x: number, y: number, scale: number) => {
    const safeScale = Math.max(1, Math.min(1.85, scale));
    const maxPanX = 14 + (safeScale - 1) * 175;
    const maxPanY = 18 + (safeScale - 1) * 210;
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, x)),
      y: Math.max(-maxPanY, Math.min(maxPanY, y)),
      scale: safeScale,
    };
  };

  // Smooth inertia damping loop
  useEffect(() => {
    let rafId = 0;
    const step = () => {
      const c = camRef.current;
      if (!dragRef.current.active && (Math.abs(c.vx) > 0.15 || Math.abs(c.vy) > 0.15)) {
        c.vx *= 0.9;
        c.vy *= 0.9;
        const next = clampCam(c.x + c.vx, c.y + c.vy, c.scale);
        c.x = next.x;
        c.y = next.y;
        setCam({ x: c.x, y: c.y, scale: c.scale });
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Periodic live FX: active quarry gold sparkles + flying coins + truck tire dust puffs
  useEffect(() => {
    const interval = setInterval(() => {
      const layer = mapLayerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      const currentGame = useGameStore.getState().game;

      // Active Gold Quarries emit golden sparkles & periodic flying coin bursts
      for (const siteCfg of balance.worldMapSites) {
        const site = currentGame.sites[siteCfg.id];
        if (!site || site.status !== 'quarry_active') continue;
        const px = rect.left + (siteCfg.mapPosition.x / 100) * rect.width;
        const py = rect.top + (siteCfg.mapPosition.y / 100) * rect.height;
        emitBurst('gold', px, py - 8, 4);
        if (Math.random() < 0.45) {
          const rate = getSiteQuarryIncomePerSec(currentGame, siteCfg.id);
          emitBurst('coin', px, py - 10, 3);
          emitFloatingText(formatRate(rate), px, py - 24, '#fde047', 0.92);
        }
      }

      // Moving logistics trucks emit small brown tire dust puffs behind them
      for (const truck of currentGame.trucks) {
        if (truck.route === 'idle') continue;
        const waypoints =
          truck.route === 'field_to_base' && truck.siteId
            ? (SITE_ROAD_WAYPOINTS[truck.siteId] ?? BASE_TO_LAB_WAYPOINTS)
            : BASE_TO_LAB_WAYPOINTS;
        const t = truck.returning ? 1 - truck.progress : truck.progress;
        const pos = samplePath(waypoints, t);
        const px = rect.left + (pos.x / 100) * rect.width;
        const py = rect.top + (pos.y / 100) * rect.height;
        emitBurst('dust', px, py + 6, 2);
      }
    }, 950);

    return () => clearInterval(interval);
  }, []);

  const triggerJuice = (id: string, e: MouseEvent) => {
    setPopId(id);
    setShaking(true);
    emitBurst('gold', e.clientX, e.clientY, 6);
    setTimeout(() => setShaking(false), 180);
    setTimeout(() => setPopId((prev) => (prev === id ? null : prev)), 280);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      pinchStartScaleRef.current = camRef.current.scale;
      dragRef.current.active = false;
      return;
    }

    dragRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
    camRef.current.vx = 0;
    camRef.current.vy = 0;
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchStartDistRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const nextScale =
        pinchStartScaleRef.current * (dist / Math.max(1, pinchStartDistRef.current));
      const next = clampCam(camRef.current.x, camRef.current.y, nextScale);
      camRef.current.x = next.x;
      camRef.current.y = next.y;
      camRef.current.scale = next.scale;
      setCam(next);
      dragRef.current.moved = true;
      return;
    }

    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    camRef.current.vx = dx * 0.85;
    camRef.current.vy = dy * 0.85;

    const next = clampCam(
      camRef.current.x + dx,
      camRef.current.y + dy,
      camRef.current.scale,
    );
    camRef.current.x = next.x;
    camRef.current.y = next.y;
    setCam(next);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartDistRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragRef.current.active = false;
    }
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    const delta = e.deltaY < 0 ? 0.14 : -0.14;
    const next = clampCam(
      camRef.current.x,
      camRef.current.y,
      camRef.current.scale + delta,
    );
    camRef.current.x = next.x;
    camRef.current.y = next.y;
    camRef.current.scale = next.scale;
    setCam(next);
  };

  const adjustZoom = (delta: number) => {
    const next = clampCam(
      camRef.current.x,
      camRef.current.y,
      camRef.current.scale + delta,
    );
    camRef.current.x = next.x;
    camRef.current.y = next.y;
    camRef.current.scale = next.scale;
    setCam(next);
  };

  const resetCamera = () => {
    camRef.current = { x: 0, y: 0, scale: 1, vx: 0, vy: 0 };
    setCam({ x: 0, y: 0, scale: 1 });
  };

  const brokenWorkshopsCount =
    (game.coreCutting.broken ? 1 : 0) + (game.crushing.broken ? 1 : 0);

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-slate-950 ${
        shaking ? 'micro-shake' : ''
      }`}
    >
      {/* Interactive Pan & Zoom 2.5D World Map Canvas */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="relative flex-1 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
      >
        <div
          style={{
            transform: `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.scale})`,
            transformOrigin: '50% 50%',
          }}
          className="relative h-full w-full will-change-transform"
        >
          {/* Full-bleed Sunlit Mountain & Desert Terrain Background */}
          <img
            src={SPRITES.worldMapBg}
            alt="O'zbekiston Oltin Xaritasi"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full scale-[1.08] object-cover object-center select-none"
          />

          {/* Subtle dark top/bottom gradient scrim for 100% label readability */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/10 to-slate-950/80" />

          {/* Safe-padded Interactive Map Overlay (top >= 56px clears header badge) */}
          <div
            ref={mapLayerRef}
            className="absolute inset-x-0 top-14 bottom-2"
          >
            {/* Curved Logistics Roads matching terrain canyons */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {balance.worldMapSites.map((siteCfg) => {
                const siteState = game.sites[siteCfg.id];
                const isUnlocked = siteState && siteState.status !== 'locked';
                const waypoints = SITE_ROAD_WAYPOINTS[siteCfg.id] ?? [
                  siteCfg.mapPosition,
                  BASE_HUB_POS,
                ];
                return (
                  <path
                    key={`road-${siteCfg.id}`}
                    d={buildSvgPath(waypoints)}
                    fill="none"
                    stroke={isUnlocked ? '#f59e0b' : '#0f172a'}
                    strokeWidth={isUnlocked ? '0.95' : '0.45'}
                    strokeDasharray={isUnlocked ? '2.4 1.6' : '1.5 2'}
                    strokeOpacity={isUnlocked ? 0.72 : 0.28}
                    className={isUnlocked ? 'conveyor-dash' : ''}
                  />
                );
              })}

              <path
                d={buildSvgPath(BASE_TO_LAB_WAYPOINTS)}
                fill="none"
                stroke="#22c55e"
                strokeWidth="1"
                strokeDasharray="2 1.2"
                strokeOpacity="0.8"
                className="conveyor-dash"
              />
            </svg>

            {/* Animated Logistics Trucks driving along curved road waypoints */}
            {game.trucks
              .filter((t) => t.route !== 'idle')
              .map((truck) => {
                const waypoints =
                  truck.route === 'field_to_base' && truck.siteId
                    ? (SITE_ROAD_WAYPOINTS[truck.siteId] ?? BASE_TO_LAB_WAYPOINTS)
                    : BASE_TO_LAB_WAYPOINTS;
                const t = truck.returning ? 1 - truck.progress : truck.progress;
                const pos = samplePath(waypoints, t);
                const movingLeft = (truck.returning ? -pos.dx : pos.dx) < 0;

                return (
                  <div
                    key={truck.id}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-100 ease-linear"
                  >
                    <div className="sprite-truck-drive relative flex items-center justify-center">
                      <img
                        src={SPRITES.coreTruck}
                        alt="Yuk mashinasi"
                        className={`h-9 w-9 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] ${
                          movingLeft ? '-scale-x-100' : ''
                        }`}
                      />
                      {truck.cargoAmount > 0 && (
                        <span className="absolute -top-1 -right-1 rounded-full border border-amber-300 bg-slate-950/95 px-1 text-[8px] font-black text-amber-300 shadow">
                          {truck.cargoAmount}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* 6 Clickable Field Exploration Site Pins aligned to terrain clearings */}
            {balance.worldMapSites.map((siteCfg) => {
              const site = game.sites[siteCfg.id];
              if (!site) return null;

              const quarryIncome = getSiteQuarryIncomePerSec(game, siteCfg.id);

              let badgeText = `Qulflangan (${formatMoney(siteCfg.purchaseCost)})`;
              let badgeClass =
                'border-slate-500/70 bg-slate-950/85 text-slate-200 backdrop-blur-sm';
              let pinColor =
                'bg-slate-950/85 border-amber-400/50 text-slate-300 backdrop-blur-sm';

              if (site.status === 'purchased') {
                badgeText = 'Razvedkaga tayyor';
                badgeClass =
                  'border-sky-400/70 bg-slate-950/90 text-sky-300 backdrop-blur-sm';
                pinColor =
                  'bg-slate-950/85 border-sky-400 text-sky-300 shadow-sky-500/30';
              } else if (site.status === 'surveying') {
                const pct = Math.min(
                  100,
                  Math.round(
                    (site.surveyProgressSec / siteCfg.surveySeconds) * 100,
                  ),
                );
                badgeText = `Razvedka ${pct}%`;
                badgeClass =
                  'border-amber-400/80 bg-slate-950/90 text-amber-300 backdrop-blur-sm';
                pinColor = 'bg-slate-950/85 border-amber-400 text-amber-300';
              } else if (site.status === 'surveyed') {
                badgeText = "Burg'ulashga tayyor";
                badgeClass =
                  'border-amber-400/80 bg-slate-950/90 text-amber-300 backdrop-blur-sm';
                pinColor = 'bg-slate-950/85 border-amber-400 text-amber-300';
              } else if (site.status === 'drilling') {
                badgeText = `${Math.floor(site.drilledMeters)}m/${siteCfg.targetDepthMeters}m`;
                badgeClass =
                  'border-emerald-400/80 bg-slate-950/90 text-emerald-300 backdrop-blur-sm';
                pinColor = 'bg-slate-950/85 border-emerald-400 text-emerald-300';
              } else if (site.status === 'assay_pending') {
                badgeText = site.latestAssayReport
                  ? `${site.latestAssayReport.gradeGt.toFixed(1)} g/t • Karer!`
                  : 'Tahlil kutilmoqda';
                badgeClass =
                  'border-amber-400 bg-slate-950/95 text-amber-300 backdrop-blur-sm';
                pinColor = 'bg-slate-950/85 border-amber-400 text-amber-300';
              } else if (site.status === 'quarry_active') {
                badgeText = `Karer ${formatRate(quarryIncome)}`;
                badgeClass =
                  'border-amber-300 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 font-black';
              }

              return (
                <button
                  key={siteCfg.id}
                  type="button"
                  onClick={(e) => {
                    if (!dragRef.current.moved) {
                      triggerJuice(siteCfg.id, e);
                      if (site.status === 'quarry_active') {
                        emitBurst('coin', e.clientX, e.clientY, 4);
                      }
                      selectSite(siteCfg.id);
                    }
                  }}
                  style={{
                    left: `${siteCfg.mapPosition.x}%`,
                    top: `${siteCfg.mapPosition.y}%`,
                  }}
                  className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center active:scale-95"
                >
                  <div className={popId === siteCfg.id ? 'squash-pop' : ''}>
                    {site.status === 'quarry_active' ? (
                      <img
                        src={SPRITES.goldQuarry}
                        alt={siteCfg.nameUz}
                        className="h-14 w-14 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.9)] transition group-hover:scale-110"
                      />
                    ) : site.status === 'drilling' ||
                      site.status === 'surveyed' ||
                      site.status === 'assay_pending' ? (
                      <img
                        src={SPRITES.drillingRig}
                        alt={siteCfg.nameUz}
                        className={`h-14 w-14 object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.9)] transition group-hover:scale-110 ${
                          site.status === 'drilling' && site.assignedRigCount > 0
                            ? 'sprite-bob-drill'
                            : ''
                        }`}
                      />
                    ) : (
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-2xl border-2 shadow-[0_6px_14px_rgba(0,0,0,0.75)] transition group-hover:scale-105 ${pinColor}`}
                      >
                        {site.status === 'locked' ? (
                          <Lock className="h-4 w-4" />
                        ) : (
                          <Compass className="h-4 w-4" />
                        )}
                      </div>
                    )}
                  </div>

                  {/* High-contrast dark slate pill label */}
                  <span className="mt-0.5 whitespace-nowrap rounded-full border border-amber-400/40 bg-slate-950/85 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-md backdrop-blur-sm">
                    {siteCfg.nameUz}
                  </span>
                  <span
                    className={`mt-0.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] font-bold shadow-md ${badgeClass}`}
                  >
                    {badgeText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* High-contrast Top-Left Map Header Pill */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 rounded-full border border-amber-400/40 bg-slate-950/85 px-3 py-1 text-[10px] font-bold text-amber-200 shadow-lg backdrop-blur-sm">
          O'zbekiston Oltin Xaritasi • Suring
        </div>

        {/* Compact One-Hand Zoom Controls */}
        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1">
          <button
            type="button"
            aria-label="Yaqinlashtirish"
            onClick={() => adjustZoom(0.22)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/40 bg-slate-950/85 text-amber-200 shadow backdrop-blur-sm active:scale-90"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Uzoqlashtirish"
            onClick={() => adjustZoom(-0.22)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/40 bg-slate-950/85 text-amber-200 shadow backdrop-blur-sm active:scale-90"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          {(cam.scale > 1.02 || Math.abs(cam.x) > 5 || Math.abs(cam.y) > 5) && (
            <button
              type="button"
              aria-label="Kamerani tiklash"
              onClick={resetCamera}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-600/80 bg-slate-950/85 text-slate-200 shadow backdrop-blur-sm active:scale-90"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 3 Prominent City Hub Cards at the bottom of the Map */}
      <div className="z-20 shrink-0 border-t border-amber-500/30 bg-gradient-to-t from-slate-950 via-slate-950/95 to-slate-900/95 px-2.5 py-2.5 shadow-[0_-8px_24px_rgba(2,6,23,0.75)]">
        <div className="grid grid-cols-3 gap-2">
          {/* City Hub 1: Baza */}
          <button
            type="button"
            onClick={(e) => {
              triggerJuice('hub_base', e);
              setActiveScene('processing_base');
            }}
            className={`metallic-panel relative flex flex-col items-center justify-center gap-0.5 rounded-2xl border-amber-400/35 px-2 py-2.5 text-center shadow-lg transition hover:border-amber-400/70 active:scale-95 ${
              popId === 'hub_base' ? 'squash-pop' : ''
            }`}
          >
            {brokenWorkshopsCount > 0 && (
              <span className="repair-glow absolute -top-1.5 -right-1 flex items-center gap-0.5 rounded-full bg-orange-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
                <Wrench className="h-2.5 w-2.5" />
                {brokenWorkshopsCount}
              </span>
            )}
            <img
              src={SPRITES.coreWarehouse}
              alt="1. Baza"
              className="h-12 w-12 object-contain drop-shadow-[0_5px_8px_rgba(0,0,0,0.85)]"
            />
            <span className="text-[11px] font-extrabold text-white">1. Baza</span>
            <span className="text-[9px] font-medium text-amber-200/80">
              {game.warehouse.rawCores +
                game.warehouse.cutCores +
                game.warehouse.envelopes}{' '}
              namuna
            </span>
          </button>

          {/* City Hub 2: Laboratoriya */}
          <button
            type="button"
            onClick={(e) => {
              triggerJuice('hub_lab', e);
              setActiveScene('laboratory');
            }}
            className={`metallic-panel relative flex flex-col items-center justify-center gap-0.5 rounded-2xl border-amber-400/35 px-2 py-2.5 text-center shadow-lg transition hover:border-amber-400/70 active:scale-95 ${
              popId === 'hub_lab' ? 'squash-pop' : ''
            }`}
          >
            {game.laboratory.envelopesInLab > 0 && (
              <span className="absolute -top-1.5 -right-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
                {game.laboratory.envelopesInLab}
              </span>
            )}
            <img
              src={SPRITES.assayLab}
              alt="2. Laboratoriya"
              className={`h-12 w-12 object-contain drop-shadow-[0_5px_8px_rgba(0,0,0,0.85)] ${
                game.laboratory.ownLab.owned ? '' : 'opacity-85 saturate-75'
              }`}
            />
            <span className="text-[11px] font-extrabold text-white">
              2. Laboratoriya
            </span>
            <span className="text-[9px] font-medium text-amber-200/80">
              {game.laboratory.ownLab.owned ? 'Shaxsiy Lab' : 'Tashqi tahlil'}
            </span>
          </button>

          {/* City Hub 3: Kontora */}
          <button
            type="button"
            onClick={(e) => {
              triggerJuice('hub_kontora', e);
              setActiveScene('kontora');
            }}
            className={`metallic-panel flex flex-col items-center justify-center gap-0.5 rounded-2xl border-amber-400/35 px-2 py-2.5 text-center shadow-lg transition hover:border-amber-400/70 active:scale-95 ${
              popId === 'hub_kontora' ? 'squash-pop' : ''
            }`}
          >
            <img
              src={SPRITES.kontoraHq}
              alt="3. Kontora"
              className="h-12 w-12 object-contain drop-shadow-[0_5px_8px_rgba(0,0,0,0.85)]"
            />
            <span className="text-[11px] font-extrabold text-white">
              3. Kontora
            </span>
            <span className="text-[9px] font-medium text-amber-200/80">
              Bosh ofis
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
