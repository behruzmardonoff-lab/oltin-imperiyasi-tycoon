import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  ArrowLeft,
  Cog,
  Hammer,
  Package,
  Scissors,
  Wrench,
} from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import {
  balance,
  getCoreCuttingStats,
  getCrushingStats,
  getExponentialCost,
  getWarehouseCapacity,
  getWarehouseUsedSlots,
  type StationId,
  type StationUpgradeKind,
} from '@/core';
import { useGameStore } from '@/store';
import {
  formatMoney,
  previewStationUpgradeBulk,
  type BuyAmountMode,
} from '@/utils/format';
import { emitBurst, emitFloatingText, emitGoldenFlash } from '@/utils/fxBus';

type SelectedBuilding = 'warehouse' | 'coreCutting' | 'crushing';

export function ProcessingBaseScene() {
  const game = useGameStore((s) => s.game);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const repairStation = useGameStore((s) => s.repairStation);
  const upgradeWarehouse = useGameStore((s) => s.upgradeWarehouse);
  const upgradeStationBulk = useGameStore((s) => s.upgradeStationBulk);
  const sellRawCore = useGameStore((s) => s.sellRawCore);
  const boostWorkshopCycle = useGameStore((s) => s.boostWorkshopCycle);

  const yardRef = useRef<HTMLDivElement | null>(null);
  const [selected, setSelected] = useState<SelectedBuilding>(() =>
    game.coreCutting.broken
      ? 'coreCutting'
      : game.crushing.broken
        ? 'crushing'
        : 'warehouse',
  );
  const [buyMode, setBuyMode] = useState<BuyAmountMode>('x1');
  const [popPad, setPopPad] = useState<SelectedBuilding | null>(null);
  const [yardShake, setYardShake] = useState(false);

  const warehouseCap = getWarehouseCapacity(game.warehouse.level);
  const warehouseUsed = getWarehouseUsedSlots(game.warehouse);
  const warehousePct = Math.min(100, Math.round((warehouseUsed / warehouseCap) * 100));
  const warehouseUpgradeCost =
    game.warehouse.level < balance.stations.warehouse.upgrade.maxLevel
      ? getExponentialCost(
          balance.stations.warehouse.upgrade.baseCost,
          balance.stations.warehouse.upgrade.costMultiplier,
          game.warehouse.level - 1,
        )
      : null;

  const cuttingStats = getCoreCuttingStats(game);
  const crushingStats = getCrushingStats(game);

  const cuttingRunning = !game.coreCutting.broken && game.coreCutting.activeBatch > 0;
  const crushingRunning =
    !game.crushing.broken &&
    (game.crushing.jawActiveBatch > 0 || game.crushing.pulverizerActiveBatch > 0);

  const belt1Active = !game.coreCutting.broken && (game.warehouse.rawCores > 0 || cuttingRunning);
  const belt2Active = !game.crushing.broken && (game.warehouse.cutCores > 0 || crushingRunning);
  const belt3Active = !game.crushing.broken && (game.warehouse.envelopes > 0 || crushingRunning);

  const cuttingPct =
    game.coreCutting.activeBatch > 0
      ? Math.min(
          100,
          Math.round((game.coreCutting.progressSec / cuttingStats.cycleSeconds) * 100),
        )
      : 0;
  const jawPct =
    game.crushing.jawActiveBatch > 0
      ? Math.min(
          100,
          Math.round(
            (game.crushing.jawProgressSec / crushingStats.jawCycleSeconds) * 100,
          ),
        )
      : 0;
  const pulvPct =
    game.crushing.pulverizerActiveBatch > 0
      ? Math.min(
          100,
          Math.round(
            (game.crushing.pulverizerProgressSec /
              crushingStats.pulverizerCycleSeconds) *
              100,
          ),
        )
      : 0;

  // Continuous live sparks, blue mist (Core Cutting) & dust puffs (2-Stage Crushing)
  useEffect(() => {
    const interval = setInterval(() => {
      const yard = yardRef.current;
      if (!yard) return;
      const rect = yard.getBoundingClientRect();
      const st = useGameStore.getState().game;

      if (!st.coreCutting.broken && st.coreCutting.activeBatch > 0) {
        const cx = rect.left + rect.width * 0.2;
        const cy = rect.top + rect.height * 0.63;
        emitBurst('spark', cx, cy, 4);
        emitBurst('mist', cx + 4, cy + 4, 2);
      }

      if (
        !st.crushing.broken &&
        (st.crushing.jawActiveBatch > 0 || st.crushing.pulverizerActiveBatch > 0)
      ) {
        const rx = rect.left + rect.width * 0.81;
        const ry = rect.top + rect.height * 0.64;
        emitBurst('dust', rx, ry, 4);
        if (Math.random() < 0.45) {
          emitBurst('gold', rx - 6, ry - 6, 3);
        }
      }
    }, 380);

    return () => clearInterval(interval);
  }, []);

  const triggerPadPop = (pad: SelectedBuilding) => {
    setPopPad(pad);
    setTimeout(() => setPopPad((prev) => (prev === pad ? null : prev)), 260);
  };

  const handlePadClick = (pad: SelectedBuilding, e: MouseEvent) => {
    setSelected(pad);
    triggerPadPop(pad);

    if (pad === 'coreCutting' && cuttingRunning) {
      if (boostWorkshopCycle('coreCutting')) {
        setYardShake(true);
        emitBurst('spark', e.clientX, e.clientY, 10);
        emitBurst('mist', e.clientX, e.clientY, 3);
        emitFloatingText('+Tez!', e.clientX, e.clientY - 14, '#38bdf8', 1.05);
        setTimeout(() => setYardShake(false), 160);
      }
    } else if (pad === 'crushing' && crushingRunning) {
      if (boostWorkshopCycle('crushing')) {
        setYardShake(true);
        emitBurst('spark', e.clientX, e.clientY, 9);
        emitBurst('dust', e.clientX, e.clientY, 5);
        emitFloatingText('+Tez!', e.clientX, e.clientY - 14, '#fbbf24', 1.05);
        setTimeout(() => setYardShake(false), 160);
      }
    }
  };

  const handleRepair = (stationId: StationId, e: MouseEvent) => {
    const res = repairStation(stationId);
    if (res.ok) {
      setYardShake(true);
      emitGoldenFlash();
      emitBurst('spark', e.clientX, e.clientY, 16);
      emitBurst('gold', e.clientX, e.clientY, 12);
      emitFloatingText("TA'MIRLANDI!", e.clientX, e.clientY - 18, '#fb923c', 1.2);
      setTimeout(() => setYardShake(false), 180);
    }
  };

  const handleEmergencySell = (e: MouseEvent) => {
    const res = sellRawCore();
    if (res.ok) {
      const cashGain =
        balance.softLockProtection.emergencyRawCoreSellPrice *
        Math.min(
          balance.softLockProtection.emergencySellBatchSize,
          game.warehouse.rawCores,
        );
      emitBurst('coin', e.clientX, e.clientY, 5);
      emitFloatingText(`+$${cashGain}`, e.clientX, e.clientY - 16, '#4ade80', 1.05);
    }
  };

  const renderUpgradeRow = (
    stationId: StationId,
    kind: StationUpgradeKind,
    labelUz: string,
    currentVal: string,
  ) => {
    const preview = previewStationUpgradeBulk(game, stationId, kind, buyMode);
    const canAfford = !preview.isMaxed && game.cash >= preview.totalCost;

    return (
      <div
        key={`${stationId}-${kind}`}
        className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/80 px-3 py-2"
      >
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-200">{labelUz}</p>
          <p className="text-[10px] font-semibold text-amber-300">{currentVal}</p>
        </div>
        <button
          type="button"
          disabled={preview.isMaxed}
          onClick={(e) => {
            const bought = upgradeStationBulk(stationId, kind, buyMode);
            if (bought > 0) {
              emitBurst('gold', e.clientX, e.clientY, 8);
              emitFloatingText(`+${bought} Lv`, e.clientX, e.clientY - 14, '#4ade80', 1);
            }
          }}
          className={`shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
            preview.isMaxed
              ? 'bg-slate-800 text-slate-500'
              : canAfford
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                : 'border border-slate-700 bg-slate-800 text-slate-300'
          }`}
        >
          {preview.isMaxed
            ? 'MAX'
            : `+${preview.count} (${formatMoney(preview.totalCost)})`}
        </button>
      </div>
    );
  };

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden bg-slate-950 ${
        yardShake ? 'micro-shake' : ''
      }`}
    >
      {/* Top 2.5D Isometric Industrial Compound Canvas */}
      <div
        ref={yardRef}
        className="relative h-[290px] shrink-0 overflow-hidden border-b border-amber-500/30 bg-slate-900"
      >
        <img
          src={SPRITES.baseYardBg}
          alt="Qayta Ishlash Bazasi"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_62%] select-none"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/75 via-transparent to-slate-950/70" />

        {/* Animated Moving Conveyor Belts + Sliding Core Boxes & Envelopes */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
        >
          {/* Belt 1: Warehouse -> Core Cutting */}
          <path
            id="belt-wh-cut"
            d="M 48 45 Q 32 50, 22 64"
            fill="none"
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
          <path
            d="M 48 45 Q 32 50, 22 64"
            fill="none"
            stroke={belt1Active ? '#38bdf8' : '#64748b'}
            strokeWidth="1.2"
            strokeDasharray="2.5 2"
            className={belt1Active ? 'conveyor-dash' : ''}
          />
          {belt1Active && (
            <rect width="3.4" height="2.4" rx="0.6" fill="#d97706" stroke="#fef3c7" strokeWidth="0.4">
              <animateMotion dur="1.8s" repeatCount="indefinite" rotate="auto">
                <mpath href="#belt-wh-cut" />
              </animateMotion>
            </rect>
          )}

          {/* Belt 2: Core Cutting -> 2-Stage Crushing */}
          <path
            id="belt-cut-crush"
            d="M 24 68 Q 51 74, 77 68"
            fill="none"
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
          <path
            d="M 24 68 Q 51 74, 77 68"
            fill="none"
            stroke={belt2Active ? '#f59e0b' : '#64748b'}
            strokeWidth="1.2"
            strokeDasharray="2.5 2"
            className={belt2Active ? 'conveyor-dash' : ''}
          />
          {belt2Active && (
            <rect width="3.4" height="2.4" rx="0.6" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.4">
              <animateMotion dur="2.1s" repeatCount="indefinite" rotate="auto">
                <mpath href="#belt-cut-crush" />
              </animateMotion>
            </rect>
          )}

          {/* Belt 3: 2-Stage Crushing -> Gate (Envelopes exiting toward Lab) */}
          <path
            id="belt-crush-lab"
            d="M 80 70 Q 74 84, 62 96"
            fill="none"
            stroke="#0f172a"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeOpacity="0.6"
          />
          <path
            d="M 80 70 Q 74 84, 62 96"
            fill="none"
            stroke={belt3Active ? '#22c55e' : '#64748b'}
            strokeWidth="1.2"
            strokeDasharray="2.4 1.8"
            className={belt3Active ? 'conveyor-dash' : ''}
          />
          {belt3Active && (
            <rect width="3.4" height="2.6" rx="0.5" fill="#fde047" stroke="#f59e0b" strokeWidth="0.45">
              <animateMotion dur="1.7s" repeatCount="indefinite" rotate="auto">
                <mpath href="#belt-crush-lab" />
              </animateMotion>
            </rect>
          )}
        </svg>

        {/* Overlay Header */}
        <div className="absolute inset-x-2.5 top-2 z-20 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveScene('world_map')}
            className="flex items-center gap-1 rounded-xl border border-slate-600/70 bg-slate-950/85 px-2.5 py-1.5 text-xs font-bold text-slate-100 shadow-lg backdrop-blur-sm active:scale-95"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
            Xarita
          </button>
          <span className="rounded-full border border-amber-400/40 bg-slate-950/85 px-3 py-1 text-[11px] font-extrabold text-amber-300 shadow-lg backdrop-blur-sm">
            1. Qayta Ishlash Bazasi
          </span>
          <div className="flex rounded-lg border border-slate-600/70 bg-slate-950/85 p-0.5 text-[10px] font-extrabold backdrop-blur-sm">
            {(['x1', 'x10', 'max'] as BuyAmountMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBuyMode(mode)}
                className={`rounded-md px-1.5 py-0.5 uppercase ${
                  buyMode === mode
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* CENTER PAD: Core Sample Warehouse */}
        <button
          type="button"
          onClick={(e) => handlePadClick('warehouse', e)}
          style={{ left: '51%', top: '43%' }}
          className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center active:scale-95"
        >
          <div
            className={`relative rounded-2xl p-1 transition ${
              popPad === 'warehouse' ? 'squash-pop' : ''
            } ${
              selected === 'warehouse'
                ? 'ring-2 ring-amber-400 bg-amber-500/15 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                : ''
            }`}
          >
            <img
              src={SPRITES.coreWarehouse}
              alt="Markaziy Kern Ombori"
              className="h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.9)] transition group-hover:scale-105"
            />
          </div>
          <span className="-mt-1 whitespace-nowrap rounded-full border border-amber-400/50 bg-slate-950/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 shadow-md backdrop-blur-sm">
            Ombor {warehouseUsed}/{warehouseCap}
          </span>
        </button>

        {/* LEFT PAD: Core Cutting Workshop (tap rapidly while running to boost!) */}
        <button
          type="button"
          onClick={(e) => handlePadClick('coreCutting', e)}
          style={{ left: '20%', top: '66%' }}
          className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center active:scale-95"
        >
          <div
            className={`relative rounded-2xl p-1 transition ${
              popPad === 'coreCutting' ? 'squash-pop' : ''
            } ${
              selected === 'coreCutting'
                ? 'ring-2 ring-amber-400 bg-amber-500/15 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                : ''
            }`}
          >
            <img
              src={SPRITES.coreCutting}
              alt="Kern Kesish Sexi"
              className={`h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.9)] transition group-hover:scale-105 ${
                game.coreCutting.broken
                  ? 'sprite-broken'
                  : cuttingRunning
                    ? 'saw-vibrate'
                    : ''
              }`}
            />
          </div>
          {game.coreCutting.broken ? (
            <span className="repair-glow -mt-1 flex items-center gap-0.5 whitespace-nowrap rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-black text-slate-950 shadow">
              <Wrench className="h-2.5 w-2.5" />
              Ta'mirlash
            </span>
          ) : (
            <span className="-mt-1 whitespace-nowrap rounded-full border border-sky-400/50 bg-slate-950/90 px-2 py-0.5 text-[9px] font-extrabold text-sky-300 shadow backdrop-blur-sm">
              Kesish {cuttingPct}%{cuttingRunning ? ' ⚡' : ''}
            </span>
          )}
        </button>

        {/* RIGHT PAD: 2-Stage Crushing Workshop (tap rapidly while running to boost!) */}
        <button
          type="button"
          onClick={(e) => handlePadClick('crushing', e)}
          style={{ left: '81%', top: '66%' }}
          className="group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center active:scale-95"
        >
          <div
            className={`relative rounded-2xl p-1 transition ${
              popPad === 'crushing' ? 'squash-pop' : ''
            } ${
              selected === 'crushing'
                ? 'ring-2 ring-amber-400 bg-amber-500/15 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                : ''
            }`}
          >
            <img
              src={SPRITES.crusherTwoStage}
              alt="2-Bosqichli Maydalash Sexi"
              className={`h-20 w-20 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.9)] transition group-hover:scale-105 ${
                game.crushing.broken
                  ? 'sprite-broken'
                  : crushingRunning
                    ? 'crusher-shake'
                    : ''
              }`}
            />
          </div>
          {game.crushing.broken ? (
            <span className="repair-glow -mt-1 flex items-center gap-0.5 whitespace-nowrap rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-black text-slate-950 shadow">
              <Wrench className="h-2.5 w-2.5" />
              Ta'mirlash
            </span>
          ) : (
            <span className="-mt-1 whitespace-nowrap rounded-full border border-emerald-400/50 bg-slate-950/90 px-2 py-0.5 text-[9px] font-extrabold text-emerald-300 shadow backdrop-blur-sm">
              Maydalash {Math.max(jawPct, pulvPct)}%{crushingRunning ? ' ⚡' : ''}
            </span>
          )}
        </button>
      </div>

      {/* Bottom One-Hand Thumb Control Card for Selected Building */}
      <div className="no-scrollbar flex-1 overflow-y-auto p-3">
        {/* Quick Building Switcher Pills */}
        <div className="mb-2.5 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setSelected('coreCutting')}
            className={`rounded-xl border py-1.5 text-[10px] font-extrabold transition ${
              selected === 'coreCutting'
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            Kern Kesish
          </button>
          <button
            type="button"
            onClick={() => setSelected('warehouse')}
            className={`rounded-xl border py-1.5 text-[10px] font-extrabold transition ${
              selected === 'warehouse'
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            Ombor ({warehouseUsed}/{warehouseCap})
          </button>
          <button
            type="button"
            onClick={() => setSelected('crushing')}
            className={`rounded-xl border py-1.5 text-[10px] font-extrabold transition ${
              selected === 'crushing'
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            Maydalash
          </button>
        </div>

        {/* SELECTED: WAREHOUSE */}
        {selected === 'warehouse' && (
          <div className="gold-card rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    Markaziy Kern Ombori (Lv.{game.warehouse.level})
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Sig'im: {warehouseUsed} / {warehouseCap} namuna
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={warehouseUpgradeCost === null}
                onClick={(e) => {
                  const res = upgradeWarehouse();
                  if (res.ok) {
                    emitBurst('gold', e.clientX, e.clientY, 10);
                    emitFloatingText('Sig‘im +25', e.clientX, e.clientY - 14, '#4ade80', 1);
                  }
                }}
                className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
              >
                {warehouseUpgradeCost !== null
                  ? `Kengaytirish (${formatMoney(warehouseUpgradeCost)})`
                  : 'MAX'}
              </button>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-950">
              <div
                style={{ width: `${warehousePct}%` }}
                className={`h-full rounded-full transition-all duration-150 ${
                  warehousePct >= 90
                    ? 'bg-orange-500'
                    : 'bg-gradient-to-r from-amber-500 to-amber-300'
                }`}
              />
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-xl bg-slate-950/80 py-2">
                <p className="text-[9px] text-slate-400">Xom</p>
                <p className="text-sm font-black text-white">
                  {game.warehouse.rawCores}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/80 py-2">
                <p className="text-[9px] text-slate-400">Kesilgan</p>
                <p className="text-sm font-black text-sky-300">
                  {game.warehouse.cutCores}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/80 py-2">
                <p className="text-[9px] text-slate-400">Jag'li</p>
                <p className="text-sm font-black text-amber-300">
                  {game.warehouse.jawCrushedCores}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950/80 py-2">
                <p className="text-[9px] text-slate-400">Konvert</p>
                <p className="text-sm font-black text-emerald-400">
                  {game.warehouse.envelopes}
                </p>
              </div>
            </div>

            {game.warehouse.rawCores > 0 && (
              <button
                type="button"
                onClick={handleEmergencySell}
                className="mt-3 w-full rounded-xl border border-orange-500/50 bg-orange-950/45 py-2.5 text-xs font-bold text-orange-200 active:scale-95"
              >
                Favqulodda xom kern sotish ($
                {balance.softLockProtection.emergencyRawCoreSellPrice}/dona)
              </button>
            )}
          </div>
        )}

        {/* SELECTED: CORE CUTTING */}
        {selected === 'coreCutting' && (
          <div className="metallic-panel rounded-2xl p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    game.coreCutting.broken
                      ? 'bg-orange-500/20 text-orange-400'
                      : 'bg-sky-500/20 text-sky-400'
                  }`}
                >
                  <Scissors className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    Kern Kesish Sexi
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {game.coreCutting.broken
                      ? "Buzuq holatda — ta'mirlash talab etiladi"
                      : `Faol • Tezlashtirish uchun binoga bosing`}
                  </p>
                </div>
              </div>
            </div>

            {game.coreCutting.broken ? (
              <div className="mt-3 rounded-xl border border-orange-500/45 bg-orange-950/35 p-3.5 text-center">
                <p className="text-xs text-orange-200">
                  Arra dastgohi ishdan chiqqan. Xom kernlarni kesish uchun uni
                  ta'mirlang.
                </p>
                <button
                  type="button"
                  onClick={(e) => handleRepair('coreCutting', e)}
                  className="repair-glow mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-3 text-sm font-black text-slate-950 active:scale-95"
                >
                  <Wrench className="h-4 w-4" />
                  Ta'mirlash ({formatMoney(balance.stations.coreCutting.repairCost)})
                </button>
              </div>
            ) : (
              <>
                <div className="mt-3 rounded-xl bg-slate-950/85 p-2.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-300">
                    <span>Faol partiya: {game.coreCutting.activeBatch} dona</span>
                    <span>{cuttingPct}%</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ width: `${cuttingPct}%` }}
                      className="h-full rounded-full bg-sky-400 transition-all duration-100"
                    />
                  </div>
                </div>
                <div className="mt-2.5 space-y-2">
                  {renderUpgradeRow(
                    'coreCutting',
                    'speed',
                    'Kesish tezligi',
                    `${cuttingStats.cycleSeconds.toFixed(1)} soniya / sikl`,
                  )}
                  {renderUpgradeRow(
                    'coreCutting',
                    'capacity',
                    'Partiya sig‘imi',
                    `${cuttingStats.batchSize} dona / sikl`,
                  )}
                  {renderUpgradeRow(
                    'coreCutting',
                    'quality',
                    'Kesish sifati',
                    `${Math.round(cuttingStats.qualityMultiplier * 100)}% aniqlik`,
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* SELECTED: 2-STAGE CRUSHING */}
        {selected === 'crushing' && (
          <div className="metallic-panel rounded-2xl p-3.5">
            <div className="flex items-center gap-2">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  game.crushing.broken
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-amber-500/20 text-amber-400'
                }`}
              >
                <Hammer className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  2-Bosqichli Maydalash Sexi
                </h2>
                <p className="text-[11px] text-slate-400">
                  {game.crushing.broken
                    ? "Buzuq holatda — Jag'li maydalagich + Pulverizator"
                    : `Faol • Tezlashtirish uchun binoga bosing`}
                </p>
              </div>
            </div>

            {game.crushing.broken ? (
              <div className="mt-3 rounded-xl border border-orange-500/45 bg-orange-950/35 p-3.5 text-center">
                <Cog className="mx-auto h-6 w-6 text-orange-400" />
                <p className="mt-1.5 text-xs text-orange-200">
                  Jag'li maydalagich va pulverizator buzilgan. Tahlil konvertlarini
                  tayyorlash uchun ta'mirlang.
                </p>
                <button
                  type="button"
                  onClick={(e) => handleRepair('crushing', e)}
                  className="repair-glow mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-3 text-sm font-black text-slate-950 active:scale-95"
                >
                  <Wrench className="h-4 w-4" />
                  Ta'mirlash ({formatMoney(balance.stations.crushing.repairCost)})
                </button>
              </div>
            ) : (
              <>
                <div className="mt-3 space-y-2 rounded-xl bg-slate-950/85 p-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-slate-300">
                      <span>
                        1-bosqich: Jag'li maydalagich ({game.crushing.jawActiveBatch})
                      </span>
                      <span>{jawPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        style={{ width: `${jawPct}%` }}
                        className="h-full rounded-full bg-amber-400 transition-all duration-100"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-slate-300">
                      <span>
                        2-bosqich: Pulverizator ({game.crushing.pulverizerActiveBatch})
                      </span>
                      <span>{pulvPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        style={{ width: `${pulvPct}%` }}
                        className="h-full rounded-full bg-emerald-400 transition-all duration-100"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 space-y-2">
                  {renderUpgradeRow(
                    'crushing',
                    'speed',
                    'Maydalash tezligi',
                    `${crushingStats.totalCycleSeconds.toFixed(1)} soniya / sikl`,
                  )}
                  {renderUpgradeRow(
                    'crushing',
                    'capacity',
                    'Partiya sig‘imi',
                    `${crushingStats.batchSize} dona / sikl`,
                  )}
                  {renderUpgradeRow(
                    'crushing',
                    'quality',
                    'Kukun sifati',
                    `${Math.round(crushingStats.qualityMultiplier * 100)}% aniqlik`,
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
