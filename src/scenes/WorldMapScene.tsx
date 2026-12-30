import { useRef, useState, type PointerEvent } from 'react';
import { Compass, Lock, Wrench } from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import { balance, getSiteQuarryIncomePerSec } from '@/core';
import { useGameStore } from '@/store';
import { formatMoney, formatRate } from '@/utils/format';

const BASE_HUB_POS = { x: 24, y: 92 };
const LAB_HUB_POS = { x: 52, y: 92 };

export function WorldMapScene() {
  const game = useGameStore((s) => s.game);
  const selectSite = useGameStore((s) => s.selectSite);
  const setActiveScene = useGameStore((s) => s.setActiveScene);

  // Touch-friendly pan/drag state for exploring the 2.5D terrain map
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
    const clampedX = Math.max(-45, Math.min(45, dragRef.current.originX + dx));
    const clampedY = Math.max(-45, Math.min(45, dragRef.current.originY + dy));
    setPan({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const brokenWorkshopsCount =
    (game.coreCutting.broken ? 1 : 0) + (game.crushing.broken ? 1 : 0);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-950">
      {/* Interactive Pan/Drag 2.5D World Map Canvas */}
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
          <div className="absolute inset-x-0 top-14 bottom-2">
            {/* Subtle Logistics Route Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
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
                    stroke={isUnlocked ? '#f59e0b' : '#0f172a'}
                    strokeWidth={isUnlocked ? '0.9' : '0.45'}
                    strokeDasharray={isUnlocked ? '2.2 1.6' : '1.5 2'}
                    strokeOpacity={isUnlocked ? 0.72 : 0.3}
                  />
                );
              })}

              <line
                x1={BASE_HUB_POS.x}
                y1={BASE_HUB_POS.y}
                x2={LAB_HUB_POS.x}
                y2={LAB_HUB_POS.y}
                stroke="#22c55e"
                strokeWidth="0.95"
                strokeDasharray="1.8 1.2"
                strokeOpacity="0.75"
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
                const movingLeft =
                  (endPos.x - startPos.x) * (truck.returning ? -1 : 1) < 0;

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

                  {/* High-contrast dark slate pill label over sunlit terrain */}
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
      </div>

      {/* 3 Prominent City Hub Cards at the bottom of the Map */}
      <div className="z-20 shrink-0 border-t border-amber-500/30 bg-gradient-to-t from-slate-950 via-slate-950/95 to-slate-900/95 px-2.5 py-2.5 shadow-[0_-8px_24px_rgba(2,6,23,0.75)]">
        <div className="grid grid-cols-3 gap-2">
          {/* City Hub 1: Baza */}
          <button
            type="button"
            onClick={() => setActiveScene('processing_base')}
            className="metallic-panel relative flex flex-col items-center justify-center gap-0.5 rounded-2xl border-amber-400/35 px-2 py-2.5 text-center shadow-lg transition hover:border-amber-400/70 active:scale-95"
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
            onClick={() => setActiveScene('laboratory')}
            className="metallic-panel relative flex flex-col items-center justify-center gap-0.5 rounded-2xl border-amber-400/35 px-2 py-2.5 text-center shadow-lg transition hover:border-amber-400/70 active:scale-95"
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
            onClick={() => setActiveScene('kontora')}
            className="metallic-panel flex flex-col items-center justify-center gap-0.5 rounded-2xl border-amber-400/35 px-2 py-2.5 text-center shadow-lg transition hover:border-amber-400/70 active:scale-95"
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
