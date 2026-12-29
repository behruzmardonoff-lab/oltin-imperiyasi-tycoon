import { useState } from 'react';
import {
  ArrowLeft,
  Cog,
  Hammer,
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

export function ProcessingBaseScene() {
  const game = useGameStore((s) => s.game);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const repairStation = useGameStore((s) => s.repairStation);
  const upgradeWarehouse = useGameStore((s) => s.upgradeWarehouse);
  const upgradeStationBulk = useGameStore((s) => s.upgradeStationBulk);
  const sellRawCore = useGameStore((s) => s.sellRawCore);

  const [buyMode, setBuyMode] = useState<BuyAmountMode>('x1');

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
        className="flex items-center justify-between gap-1.5 rounded-lg bg-slate-950/75 px-2 py-1.5"
      >
        <div className="min-w-0">
          <p className="text-[10px] font-bold text-slate-200">{labelUz}</p>
          <p className="text-[9px] text-amber-300">{currentVal}</p>
        </div>
        <button
          type="button"
          disabled={preview.isMaxed}
          onClick={() => upgradeStationBulk(stationId, kind, buyMode)}
          className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-extrabold transition active:scale-95 ${
            preview.isMaxed
              ? 'bg-slate-800 text-slate-500'
              : canAfford
                ? 'bg-emerald-500 text-slate-950'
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
    <div className="no-scrollbar flex h-full w-full flex-col gap-2.5 overflow-y-auto bg-slate-950 p-2.5">
      {/* Header + x1/x10/MAX selector */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveScene('world_map')}
          className="metallic-panel flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-200 active:scale-95"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
          Xarita
        </button>
        <h1 className="text-sm font-extrabold text-amber-300">
          1. Qayta Ishlash Bazasi
        </h1>
        <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[10px] font-extrabold">
          {(['x1', 'x10', 'max'] as BuyAmountMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setBuyMode(mode)}
              className={`rounded-md px-1.5 py-0.5 uppercase ${
                buyMode === mode
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Central Core Sample Warehouse (Top-center compound visual) */}
      <div className="gold-card rounded-2xl p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img
              src={SPRITES.coreWarehouse}
              alt="Markaziy Kern Ombori"
              className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]"
            />
            <div>
              <h2 className="text-xs font-extrabold text-white">
                Markaziy Kern Ombori (Lv.{game.warehouse.level})
              </h2>
              <p className="text-[10px] text-slate-300">
                Sig'im: {warehouseUsed} / {warehouseCap} namuna
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={warehouseUpgradeCost === null}
            onClick={() => upgradeWarehouse()}
            className="rounded-xl bg-emerald-500 px-2.5 py-1.5 text-[10px] font-extrabold text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
          >
            {warehouseUpgradeCost !== null
              ? `Kengaytirish (${formatMoney(warehouseUpgradeCost)})`
              : 'MAX'}
          </button>
        </div>

        {/* Warehouse Capacity Bar */}
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-950/90">
          <div
            style={{ width: `${warehousePct}%` }}
            className={`h-full rounded-full transition-all duration-150 ${
              warehousePct >= 90
                ? 'bg-orange-500'
                : 'bg-gradient-to-r from-amber-500 to-amber-300'
            }`}
          />
        </div>

        {/* 4 Queue Counters */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
          <div className="rounded-lg bg-slate-950/75 py-1.5">
            <p className="text-[9px] text-slate-400">Xom</p>
            <p className="text-xs font-black text-white">{game.warehouse.rawCores}</p>
          </div>
          <div className="rounded-lg bg-slate-950/75 py-1.5">
            <p className="text-[9px] text-slate-400">Kesilgan</p>
            <p className="text-xs font-black text-sky-300">{game.warehouse.cutCores}</p>
          </div>
          <div className="rounded-lg bg-slate-950/75 py-1.5">
            <p className="text-[9px] text-slate-400">Jag'li</p>
            <p className="text-xs font-black text-amber-300">
              {game.warehouse.jawCrushedCores}
            </p>
          </div>
          <div className="rounded-lg bg-slate-950/75 py-1.5">
            <p className="text-[9px] text-slate-400">Konvert</p>
            <p className="text-xs font-black text-emerald-400">
              {game.warehouse.envelopes}
            </p>
          </div>
        </div>

        {/* Emergency Raw Core Sell (Soft-lock protection) */}
        {game.warehouse.rawCores > 0 && (
          <button
            type="button"
            onClick={() => sellRawCore()}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-orange-500/45 bg-orange-950/40 py-1.5 text-[10px] font-bold text-orange-200 active:scale-95"
          >
            Favqulodda xom kern sotish ($
            {balance.softLockProtection.emergencyRawCoreSellPrice}/dona)
          </button>
        )}
      </div>

      {/* Flanked Side-by-Side Workshops: Left Core Cutting | Right 2-Stage Crushing */}
      <div className="grid grid-cols-2 gap-2">
        {/* LEFT: Core Cutting Workshop */}
        <section className="metallic-panel flex flex-col justify-between rounded-2xl p-2.5">
          <div>
            <div className="flex items-center gap-1.5">
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                  game.coreCutting.broken
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-sky-500/20 text-sky-400'
                }`}
              >
                <Scissors className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-[11px] font-extrabold text-white">
                  Kern Kesish
                </h3>
                <p className="text-[9px] text-slate-400">
                  {game.coreCutting.broken ? 'Buzuq holatda' : 'Faol ishlamoqda'}
                </p>
              </div>
            </div>

            {/* 2.5D Isometric Core Cutting Sprite */}
            <div className="mt-2 flex h-20 items-center justify-center rounded-xl bg-slate-950/60 p-1">
              <img
                src={SPRITES.coreCutting}
                alt="Kern Kesish Sexi"
                className={`h-full w-auto object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)] transition-all duration-300 ${
                  game.coreCutting.broken
                    ? 'sprite-broken'
                    : game.coreCutting.activeBatch > 0
                      ? 'sprite-work-hum'
                      : ''
                }`}
              />
            </div>

            {game.coreCutting.broken ? (
              <div className="mt-2 flex flex-col items-center rounded-xl border border-orange-500/40 bg-orange-950/30 p-2.5 text-center">
                <Wrench className="h-4 w-4 text-orange-400" />
                <p className="mt-1 text-[10px] text-orange-200">
                  Arra dastgohi ishdan chiqqan.
                </p>
                <button
                  type="button"
                  onClick={() => repairStation('coreCutting')}
                  className="repair-glow mt-2 w-full rounded-xl bg-orange-500 py-2 text-xs font-black text-slate-950 active:scale-95"
                >
                  Ta'mirlash ({formatMoney(balance.stations.coreCutting.repairCost)})
                </button>
              </div>
            ) : (
              <>
                {/* Live Progress Bar */}
                <div className="mt-2 rounded-lg bg-slate-950/80 p-2">
                  <div className="flex justify-between text-[9px] font-bold text-slate-300">
                    <span>Partiya: {game.coreCutting.activeBatch}</span>
                    <span>{cuttingPct}%</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ width: `${cuttingPct}%` }}
                      className="h-full rounded-full bg-sky-400 transition-all duration-100"
                    />
                  </div>
                </div>

                {/* Speed / Capacity / Quality Upgrade Cards */}
                <div className="mt-2 space-y-1.5">
                  {renderUpgradeRow(
                    'coreCutting',
                    'speed',
                    'Tezlik',
                    `${cuttingStats.cycleSeconds.toFixed(1)}s`,
                  )}
                  {renderUpgradeRow(
                    'coreCutting',
                    'capacity',
                    'Partiya',
                    `${cuttingStats.batchSize} dona`,
                  )}
                  {renderUpgradeRow(
                    'coreCutting',
                    'quality',
                    'Sifat',
                    `${Math.round(cuttingStats.qualityMultiplier * 100)}%`,
                  )}
                </div>
              </>
            )}
          </div>
        </section>

        {/* RIGHT: 2-Stage Crushing Workshop (Jaw Crusher + Pulverizer) */}
        <section className="metallic-panel flex flex-col justify-between rounded-2xl p-2.5">
          <div>
            <div className="flex items-center gap-1.5">
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                  game.crushing.broken
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-amber-500/20 text-amber-400'
                }`}
              >
                <Hammer className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-[11px] font-extrabold text-white">
                  2-Bosqich Maydalash
                </h3>
                <p className="text-[9px] text-slate-400">
                  {game.crushing.broken ? 'Buzuq holatda' : "Jag'li + Pulverizator"}
                </p>
              </div>
            </div>

            {/* 2.5D Isometric 2-Stage Crusher Sprite */}
            <div className="mt-2 flex h-20 items-center justify-center rounded-xl bg-slate-950/60 p-1">
              <img
                src={SPRITES.crusherTwoStage}
                alt="2-Bosqichli Maydalash Sexi"
                className={`h-full w-auto object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)] transition-all duration-300 ${
                  game.crushing.broken
                    ? 'sprite-broken'
                    : game.crushing.jawActiveBatch > 0 ||
                        game.crushing.pulverizerActiveBatch > 0
                      ? 'sprite-work-hum'
                      : ''
                }`}
              />
            </div>

            {game.crushing.broken ? (
              <div className="mt-2 flex flex-col items-center rounded-xl border border-orange-500/40 bg-orange-950/30 p-2.5 text-center">
                <Cog className="h-4 w-4 text-orange-400" />
                <p className="mt-1 text-[10px] text-orange-200">
                  Jag'li maydalagich va pulverizator buzilgan.
                </p>
                <button
                  type="button"
                  onClick={() => repairStation('crushing')}
                  className="repair-glow mt-2 w-full rounded-xl bg-orange-500 py-2 text-xs font-black text-slate-950 active:scale-95"
                >
                  Ta'mirlash ({formatMoney(balance.stations.crushing.repairCost)})
                </button>
              </div>
            ) : (
              <>
                {/* 2-Stage Progress Bars */}
                <div className="mt-2.5 space-y-1.5 rounded-lg bg-slate-950/80 p-2">
                  <div>
                    <div className="flex justify-between text-[9px] font-bold text-slate-300">
                      <span>1. Jag'li ({game.crushing.jawActiveBatch})</span>
                      <span>{jawPct}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        style={{ width: `${jawPct}%` }}
                        className="h-full rounded-full bg-amber-400 transition-all duration-100"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] font-bold text-slate-300">
                      <span>2. Pulver. ({game.crushing.pulverizerActiveBatch})</span>
                      <span>{pulvPct}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        style={{ width: `${pulvPct}%` }}
                        className="h-full rounded-full bg-emerald-400 transition-all duration-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Speed / Capacity / Quality Upgrade Cards */}
                <div className="mt-2 space-y-1.5">
                  {renderUpgradeRow(
                    'crushing',
                    'speed',
                    'Tezlik',
                    `${crushingStats.totalCycleSeconds.toFixed(1)}s`,
                  )}
                  {renderUpgradeRow(
                    'crushing',
                    'capacity',
                    'Partiya',
                    `${crushingStats.batchSize} dona`,
                  )}
                  {renderUpgradeRow(
                    'crushing',
                    'quality',
                    'Sifat',
                    `${Math.round(crushingStats.qualityMultiplier * 100)}%`,
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
