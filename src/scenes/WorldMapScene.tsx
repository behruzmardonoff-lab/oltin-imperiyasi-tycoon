import { useRef, useState, type PointerEvent } from 'react';
import {
  Compass,
  Lock,
  Wrench,
} from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import { balance, getSiteQuarryIncomePerSec } from '@/core';
import { useGameStore } from '@/store';
import { formatMoney, formatRate } from '@/utils/format';

const BASE_HUB_POS = { x: 24, y: 86 };
const LAB_HUB_POS = { x: 52, y: 86 };

export function WorldMapScene() {
  const game = useGameStore((s) => s.game);
  const selectSite = useGameStore((s) => s.selectSite);
  const setActiveScene = useGameStore((s) => s.setActiveScene);

  // Touch-friendly pan/drag state for exploring the stylized 2.5D map
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0, moved: false });

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    const clampedX = Math.max(-55, Math.min(55, dragRef.current.originX + dx));
    const clampedY = Math.max(-55, Math.min(55, dragRef.current.originY + dy));
    setPan({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const brokenWorkshopsCount =
    (game.coreCutting.broken ? 1 : 0) + (game.crushing.broken ? 1 : 0);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-950">
      {/* Interactive Pan/Drag 2.5D Stylized Map Canvas */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex-1 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
      >
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
          }}
          className="relative h-full w-full transition-transform duration-75 ease-out"
        >
          {/* 2.5D Stylized Topographic Background & Gold Belt Roads */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <radialGradient id="desertGlow" cx="50%" cy="38%" r="68%">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="55%" stopColor="#0f172a" />
                <stop offset="100%" stopColor="#060b16" />
              </radialGradient>
              <linearGradient id="goldRoad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.35" />
              </linearGradient>
            </defs>

            <rect x="0" y="0" width="100" height="100" fill="url(#desertGlow)" />

            {/* Stylized isometric contour ridges */}
            <path
              d="M -5 22 Q 25 12, 52 24 T 105 18"
              fill="none"
              stroke="#334155"
              strokeOpacity="0.35"
              strokeWidth="0.6"
            />
            <path
              d="M -5 44 Q 32 34, 62 46 T 105 38"
              fill="none"
              stroke="#334155"
              strokeOpacity="0.35"
              strokeWidth="0.6"
            />
            <path
              d="M -5 68 Q 35 58, 70 70 T 105 62"
              fill="none"
              stroke="#334155"
              strokeOpacity="0.3"
              strokeWidth="0.6"
            />

            {/* Mountain peaks silhouettes (2.5D stylized) */}
            <polygon points="10,18 22,8 34,18" fill="#1e293b" opacity="0.7" />
            <polygon points="44,24 54,13 65,24" fill="#1e293b" opacity="0.65" />
            <polygon points="65,38 75,27 86,38" fill="#1e293b" opacity="0.6" />

            {/* Logistics roads connecting each exploration site to Central Base */}
            {balance.worldMapSites.map((siteCfg) => {
              const siteState = game.sites[siteCfg.id];
              const isUnlocked = siteState && siteState.status !== 'locked';
              return (
                <line
                  key={`road-${siteCfg.id}`}
                  x1={siteCfg.mapPosition.x}
                  y1={siteCfg.mapPosition.y}
                  x2={BASE_HUB_POS.x}
                  y2={BASE_HUB_POS.y}
                  stroke={isUnlocked ? 'url(#goldRoad)' : '#334155'}
                  strokeWidth={isUnlocked ? '0.85' : '0.45'}
                  strokeDasharray={isUnlocked ? '2 1.5' : '1.5 2'}
                  strokeOpacity={isUnlocked ? 0.85 : 0.45}
                />
              );
            })}

            {/* Road between Base and Laboratory */}
            <line
              x1={BASE_HUB_POS.x}
              y1={BASE_HUB_POS.y}
              x2={LAB_HUB_POS.x}
              y2={LAB_HUB_POS.y}
              stroke="#22c55e"
              strokeWidth="0.9"
              strokeDasharray="1.8 1.2"
              strokeOpacity="0.7"
            />
          </svg>

          {/* Animated Logistics Trucks (core_truck.png) moving along active routes */}
          {game.trucks
            .filter((t) => t.route !== 'idle')
            .map((truck) => {
              const startPos =
                truck.route === 'field_to_base' && truck.siteId
                  ? (balance.worldMapSites.find((s) => s.id === truck.siteId)
                      ?.mapPosition ?? BASE_HUB_POS)
                  : BASE_HUB_POS;
              const endPos =
                truck.route === 'field_to_base' ? BASE_HUB_POS : LAB_HUB_POS;
              const t = truck.returning ? 1 - truck.progress : truck.progress;
              const x = startPos.x + (endPos.x - startPos.x) * t;
              const y = startPos.y + (endPos.y - startPos.y) * t;
              const movingLeft = (endPos.x - startPos.x) * (truck.returning ? -1 : 1) < 0;

              return (
                <div
                  key={truck.id}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
                >
                  <div className="sprite-truck-drive relative flex items-center justify-center">
                    <img
                      src={SPRITES.coreTruck}
                      alt="Yuk mashinasi"
                      className={`h-8 w-8 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)] ${
                        movingLeft ? '-scale-x-100' : ''
                      }`}
                    />
                    {truck.cargoAmount > 0 && (
                      <span className="absolute -top-1 -right-1 rounded-full border border-amber-300 bg-slate-950/95 px-1 text-[8px] font-black text-amber-300">
                        {truck.cargoAmount}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

          {/* 6 Clickable Field Exploration Site Pins */}
          {balance.worldMapSites.map((siteCfg) => {
            const site = game.sites[siteCfg.id];
            if (!site) return null;

            const quarryIncome = getSiteQuarryIncomePerSec(game, siteCfg.id);

            let badgeText = `Qulflangan (${formatMoney(siteCfg.purchaseCost)})`;
            let badgeClass =
              'border-slate-600/80 bg-slate-900/90 text-slate-300';
            let pinColor = 'bg-slate-800 border-slate-600 text-slate-400';

            if (site.status === 'purchased') {
              badgeText = 'Razvedkaga tayyor';
              badgeClass = 'border-sky-400/70 bg-sky-950/90 text-sky-200';
              pinColor = 'bg-sky-500/20 border-sky-400 text-sky-300';
            } else if (site.status === 'surveying') {
              const pct = Math.min(
                100,
                Math.round((site.surveyProgressSec / siteCfg.surveySeconds) * 100),
              );
              badgeText = `Razvedka ${pct}%`;
              badgeClass = 'border-amber-400/80 bg-amber-950/90 text-amber-200';
              pinColor = 'bg-amber-500/25 border-amber-400 text-amber-300';
            } else if (site.status === 'surveyed') {
              badgeText = "Burg'ulashga tayyor";
              badgeClass = 'border-amber-400/80 bg-amber-950/90 text-amber-200';
              pinColor = 'bg-amber-500/25 border-amber-400 text-amber-300';
            } else if (site.status === 'drilling') {
              badgeText = `${Math.floor(site.drilledMeters)}m/${siteCfg.targetDepthMeters}m`;
              badgeClass = 'border-emerald-400/80 bg-emerald-950/90 text-emerald-200';
              pinColor = 'bg-emerald-500/25 border-emerald-400 text-emerald-300';
            } else if (site.status === 'assay_pending') {
              badgeText = site.latestAssayReport
                ? `${site.latestAssayReport.gradeGt.toFixed(1)} g/t • Karer!`
                : 'Tahlil kutilmoqda';
              badgeClass = 'border-amber-400 bg-amber-950/95 text-amber-200';
              pinColor = 'bg-amber-500/30 border-amber-400 text-amber-300';
            } else if (site.status === 'quarry_active') {
              badgeText = `Karer ${formatRate(quarryIncome)}`;
              badgeClass =
                'border-amber-400 bg-gradient-to-r from-amber-600/90 to-amber-500/90 text-slate-950 font-black';
              pinColor =
                'bg-amber-500 border-amber-200 text-slate-950 shadow-lg shadow-amber-500/40';
            }

            return (
              <button
                key={siteCfg.id}
                type="button"
                onClick={() => {
                  if (!dragRef.current.moved) {
                    selectSite(siteCfg.id);
                  }
                }}
                style={{
                  left: `${siteCfg.mapPosition.x}%`,
                  top: `${siteCfg.mapPosition.y}%`,
                }}
                className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center active:scale-95"
              >
                {site.status === 'quarry_active' ? (
                  <img
                    src={SPRITES.goldQuarry}
                    alt={siteCfg.nameUz}
                    className="h-12 w-12 object-contain drop-shadow-[0_4px_10px_rgba(245,158,11,0.5)] transition group-hover:scale-110"
                  />
                ) : site.status === 'drilling' || site.status === 'surveyed' || site.status === 'assay_pending' ? (
                  <img
                    src={SPRITES.drillingRig}
                    alt={siteCfg.nameUz}
                    className={`h-11 w-11 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)] transition group-hover:scale-110 ${
                      site.status === 'drilling' && site.assignedRigCount > 0
                        ? 'sprite-bob-drill'
                        : ''
                    }`}
                  />
                ) : (
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-2xl border-2 shadow-lg transition group-hover:scale-105 ${pinColor}`}
                  >
                    {site.status === 'locked' ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <Compass className="h-4 w-4" />
                    )}
                  </div>
                )}
                <span className="mt-0.5 whitespace-nowrap rounded-md bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                  {siteCfg.nameUz}
                </span>
                <span
                  className={`mt-0.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] font-bold shadow ${badgeClass}`}
                >
                  {badgeText}
                </span>
              </button>
            );
          })}
        </div>

        {/* Subtle Map Hint Pill */}
        <div className="pointer-events-none absolute top-2 left-2.5 rounded-full border border-slate-700/70 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold text-slate-300 backdrop-blur-sm">
          O'zbekiston Oltin Xaritasi • Suring
        </div>
      </div>

      {/* 3 Prominent City Hub Pins at the bottom of the Map */}
      <div className="z-20 shrink-0 border-t border-slate-700/70 bg-gradient-to-t from-slate-950 via-slate-950/95 to-slate-900/90 px-2.5 py-2">
        <div className="grid grid-cols-3 gap-2">
          {/* City Hub 1: Baza */}
          <button
            type="button"
            onClick={() => setActiveScene('processing_base')}
            className="metallic-panel relative flex flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2 text-center transition hover:border-amber-400/60 active:scale-95"
          >
            {brokenWorkshopsCount > 0 && (
              <span className="repair-glow absolute -top-1.5 -right-1 flex items-center gap-0.5 rounded-full bg-orange-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                <Wrench className="h-2.5 w-2.5" />
                {brokenWorkshopsCount}
              </span>
            )}
            <img
              src={SPRITES.coreWarehouse}
              alt="1. Baza"
              className="h-10 w-10 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]"
            />
            <span className="text-[11px] font-extrabold text-white">1. Baza</span>
            <span className="text-[9px] text-slate-400">
              {game.warehouse.rawCores + game.warehouse.cutCores + game.warehouse.envelopes} namuna
            </span>
          </button>

          {/* City Hub 2: Laboratoriya */}
          <button
            type="button"
            onClick={() => setActiveScene('laboratory')}
            className="metallic-panel relative flex flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2 text-center transition hover:border-amber-400/60 active:scale-95"
          >
            {game.laboratory.envelopesInLab > 0 && (
              <span className="absolute -top-1.5 -right-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                {game.laboratory.envelopesInLab}
              </span>
            )}
            <img
              src={SPRITES.assayLab}
              alt="2. Laboratoriya"
              className={`h-10 w-10 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)] ${
                game.laboratory.ownLab.owned ? '' : 'opacity-80 saturate-75'
              }`}
            />
            <span className="text-[11px] font-extrabold text-white">
              2. Laboratoriya
            </span>
            <span className="text-[9px] text-slate-400">
              {game.laboratory.ownLab.owned ? 'Shaxsiy Lab' : 'Tashqi tahlil'}
            </span>
          </button>

          {/* City Hub 3: Kontora */}
          <button
            type="button"
            onClick={() => setActiveScene('kontora')}
            className="metallic-panel flex flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2 text-center transition hover:border-amber-400/60 active:scale-95"
          >
            <img
              src={SPRITES.kontoraHq}
              alt="3. Kontora"
              className="h-10 w-10 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]"
            />
            <span className="text-[11px] font-extrabold text-white">
              3. Kontora
            </span>
            <span className="text-[9px] text-slate-400">Bosh ofis</span>
          </button>
        </div>
      </div>
    </div>
  );
}
