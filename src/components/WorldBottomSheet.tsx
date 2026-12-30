import { useState, type MouseEvent } from 'react';
import {
  BadgeDollarSign,
  CheckCircle2,
  Compass,
  Drill,
  FileBarChart2,
  FlaskConical,
  Hammer,
  Lock,
  Minus,
  Package,
  Pickaxe,
  Plus,
  Scissors,
  Send,
  Sparkles,
  Truck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  balance,
  getAvailableRigCount,
  getCoreCuttingStats,
  getCrushingStats,
  getDrillingSpeedMetersPerSec,
  getExponentialCost,
  getExternalContractConfig,
  getKontoraMultipliers,
  getKontoraRoomUpgradeCost,
  getOwnLabStats,
  getSiteConfig,
  getSiteQuarryIncomePerSec,
  getWarehouseCapacity,
  getWarehouseUsedSlots,
  type KontoraRoomId,
  type StationId,
  type StationUpgradeKind,
} from '@/core';
import { useGameStore } from '@/store';
import type { BaseSubStation } from '@/three/worldLayout';
import {
  formatMoney,
  formatRate,
  previewStationUpgradeBulk,
  type BuyAmountMode,
} from '@/utils/format';
import { emitBurst, emitFloatingText, emitGoldenFlash } from '@/utils/fxBus';

interface WorldBottomSheetProps {
  baseSub: BaseSubStation;
  onBaseSubChange: (sub: BaseSubStation) => void;
  onClose: () => void;
}

export function WorldBottomSheet({
  baseSub,
  onBaseSubChange,
  onClose,
}: WorldBottomSheetProps) {
  const activeScene = useGameStore((s) => s.activeScene);
  const selectedSiteId = useGameStore((s) => s.selectedSiteId);
  const [buyMode, setBuyMode] = useState<BuyAmountMode>('x1');

  if (activeScene === 'world_map') return null;

  return (
    <div className="pointer-events-auto z-20 mx-2 mb-1.5 flex max-h-[43dvh] flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-slate-950/82 shadow-[0_-10px_30px_rgba(2,6,23,0.7)] backdrop-blur-md">
      {/* Compact Drag-Handle & Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-700/60 px-3 py-2">
        <SheetTitle activeScene={activeScene} selectedSiteId={selectedSiteId} />
        <div className="flex items-center gap-1.5">
          {activeScene === 'processing_base' && (
            <div className="flex rounded-lg border border-slate-700 bg-slate-900/90 p-0.5 text-[10px] font-extrabold">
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
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-slate-300 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Compact Controls */}
      <div className="no-scrollbar flex-1 overflow-y-auto p-2.5">
        {activeScene === 'field_site' && (
          <FieldSiteSheetContent siteId={selectedSiteId ?? balance.startingState.openSiteId} />
        )}
        {activeScene === 'processing_base' && (
          <ProcessingBaseSheetContent
            selected={baseSub}
            onSelect={onBaseSubChange}
            buyMode={buyMode}
          />
        )}
        {activeScene === 'laboratory' && <LaboratorySheetContent />}
        {activeScene === 'kontora' && <KontoraSheetContent />}
      </div>
    </div>
  );
}

function SheetTitle({
  activeScene,
  selectedSiteId,
}: {
  activeScene: string;
  selectedSiteId: string | null;
}) {
  if (activeScene === 'field_site') {
    const cfg =
      getSiteConfig(selectedSiteId ?? balance.startingState.openSiteId) ??
      balance.worldMapSites[0];
    return (
      <div className="min-w-0">
        <h2 className="truncate text-xs font-black text-amber-300">{cfg.nameUz}</h2>
        <p className="text-[10px] text-slate-400">{cfg.regionUz}</p>
      </div>
    );
  }
  if (activeScene === 'processing_base') {
    return (
      <h2 className="text-xs font-black text-amber-300">
        1. Qayta Ishlash Bazasi
      </h2>
    );
  }
  if (activeScene === 'laboratory') {
    return <h2 className="text-xs font-black text-sky-300">2. Assay Laboratoriyasi</h2>;
  }
  return <h2 className="text-xs font-black text-emerald-300">3. Kontora (Bosh Ofis)</h2>;
}

// =============================================================================
// 1. FIELD SITE BOTTOM SHEET CONTROLS
// =============================================================================
function FieldSiteSheetContent({ siteId }: { siteId: string }) {
  const game = useGameStore((s) => s.game);
  const buySite = useGameStore((s) => s.buySite);
  const startSurvey = useGameStore((s) => s.startSurvey);
  const assignRig = useGameStore((s) => s.assignRig);
  const unassignRig = useGameStore((s) => s.unassignRig);
  const buyDrillingRig = useGameStore((s) => s.buyDrillingRig);
  const upgradeDrillingRigSpeed = useGameStore((s) => s.upgradeDrillingRigSpeed);
  const openGoldQuarry = useGameStore((s) => s.openGoldQuarry);

  const siteCfg = getSiteConfig(siteId) ?? balance.worldMapSites[0];
  const site = game.sites[siteCfg.id];
  if (!site) return null;

  const availableRigs = getAvailableRigCount(game);
  const drillSpeed = getDrillingSpeedMetersPerSec(game);
  const depthPct = Math.min(
    100,
    Math.round((site.drilledMeters / siteCfg.targetDepthMeters) * 100),
  );
  const surveyPct = Math.min(
    100,
    Math.round((site.surveyProgressSec / siteCfg.surveySeconds) * 100),
  );
  const nextRigCost =
    game.rigs.totalOwned < balance.drillingRigs.maxCount
      ? balance.drillingRigs.purchaseCosts[game.rigs.totalOwned]
      : null;
  const rigSpeedUpgradeCost =
    game.rigs.speedLevel < balance.drillingRigs.speedUpgrade.maxLevel
      ? getExponentialCost(
          balance.drillingRigs.speedUpgrade.baseCost,
          balance.drillingRigs.speedUpgrade.costMultiplier,
          game.rigs.speedLevel,
        )
      : null;
  const canOpenQuarry =
    site.status !== 'quarry_active' &&
    site.drilledMeters >= siteCfg.targetDepthMeters &&
    site.latestAssayReport !== null;
  const quarryIncome = getSiteQuarryIncomePerSec(game, siteCfg.id);

  const handleOpenQuarry = (e: MouseEvent) => {
    const res = openGoldQuarry(siteCfg.id);
    if (res.ok) {
      emitGoldenFlash();
      emitBurst('gold', e.clientX, e.clientY, 18);
      emitBurst('coin', e.clientX, e.clientY, 8);
      emitFloatingText('KARER OCHILDI! ★', e.clientX, e.clientY - 16, '#fde047', 1.2);
    }
  };

  return (
    <div className="space-y-2">
      {/* Depth & Grade Summary */}
      <div className="rounded-xl border border-amber-500/30 bg-slate-900/75 p-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-slate-200">
            Chuqurlik: {site.drilledMeters.toFixed(1)}m / {siteCfg.targetDepthMeters}m ({depthPct}%)
          </span>
          <span className="font-bold text-amber-300">
            {siteCfg.gradeRangeGt.min}–{siteCfg.gradeRangeGt.max} g/t
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-950">
          <div
            style={{ width: `${depthPct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-150"
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
          <span>Uchastkadagi xom kernlar: {site.rawCoresAtSite} quti</span>
          {site.isRichVein && (
            <span className="inline-flex items-center gap-0.5 font-extrabold text-amber-300">
              <Sparkles className="h-3 w-3" /> Boy tomir (1.45x)
            </span>
          )}
        </div>
      </div>

      {/* Locked -> Buy Site */}
      {site.status === 'locked' && (
        <button
          type="button"
          onClick={() => buySite(siteCfg.id)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 active:scale-95"
        >
          <Lock className="h-3.5 w-3.5" />
          Hududni sotib olish ({formatMoney(siteCfg.purchaseCost)})
        </button>
      )}

      {/* Purchased -> Start Survey */}
      {site.status === 'purchased' && (
        <button
          type="button"
          onClick={() => startSurvey(siteCfg.id)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 active:scale-95"
        >
          <Compass className="h-4 w-4" />
          Razvedkani boshlash ({formatMoney(siteCfg.surveyCost)}) • {siteCfg.surveySeconds}s
        </button>
      )}

      {/* Surveying Progress */}
      {site.status === 'surveying' && (
        <div className="rounded-xl border border-sky-500/40 bg-slate-900/80 p-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
            <span className="flex items-center gap-1">
              <Compass className="h-3.5 w-3.5 animate-spin" />
              Geologik razvedka ketmoqda...
            </span>
            <span>{surveyPct}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-950">
            <div
              style={{ width: `${surveyPct}%` }}
              className="h-full rounded-full bg-amber-400 transition-all duration-150"
            />
          </div>
        </div>
      )}

      {/* Surveyed / Drilling -> Rig Controls */}
      {(site.status === 'surveyed' || site.status === 'drilling') && (
        <div className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 font-bold text-white">
              <Drill className="h-3.5 w-3.5 text-amber-400" />
              Uskunalar: {site.assignedRigCount} faol • Bo'sh: {availableRigs}/{game.rigs.totalOwned}
            </span>
            <span className="font-semibold text-amber-300">
              {(drillSpeed * Math.max(1, site.assignedRigCount)).toFixed(1)} m/s
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={site.assignedRigCount <= 0}
              onClick={() => unassignRig(siteCfg.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 py-2 text-[11px] font-bold text-slate-200 disabled:opacity-40 active:scale-95"
            >
              <Minus className="h-3.5 w-3.5" />
              Bo'shatish
            </button>
            <button
              type="button"
              disabled={availableRigs <= 0}
              onClick={() => assignRig(siteCfg.id)}
              className="flex items-center justify-center gap-1 rounded-lg bg-emerald-500 py-2 text-[11px] font-extrabold text-slate-950 disabled:opacity-40 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              Uskuna biriktirish
            </button>
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={nextRigCost === null}
              onClick={() => buyDrillingRig()}
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 py-1.5 text-[10px] font-bold text-amber-200 disabled:opacity-40 active:scale-95"
            >
              {nextRigCost !== null ? `+1 Uskuna (${formatMoney(nextRigCost)})` : 'Maks. uskuna'}
            </button>
            <button
              type="button"
              disabled={rigSpeedUpgradeCost === null}
              onClick={() => upgradeDrillingRigSpeed()}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 py-1.5 text-[10px] font-bold text-emerald-200 disabled:opacity-40 active:scale-95"
            >
              {rigSpeedUpgradeCost !== null
                ? `Tezlik Lv.${game.rigs.speedLevel + 1} (${formatMoney(rigSpeedUpgradeCost)})`
                : 'Tezlik MAX'}
            </button>
          </div>
        </div>
      )}

      {/* Latest Assay Report */}
      {site.latestAssayReport && (
        <div className="flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-900/75 px-2.5 py-2 text-[11px]">
          <span className="flex items-center gap-1 font-bold text-amber-300">
            <FileBarChart2 className="h-3.5 w-3.5" />
            Hisobot: {site.latestAssayReport.gradeGt.toFixed(2)} g/t
          </span>
          <span className="font-semibold text-emerald-400">
            Ajratish {site.latestAssayReport.recoveryPercent.toFixed(1)}%
          </span>
        </div>
      )}

      {/* Quarry Open / Active Quarry */}
      {site.status === 'quarry_active' ? (
        <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
            <Pickaxe className="h-4 w-4 text-amber-400" />
            Oltin Karyeri Faol!
          </span>
          <span className="text-sm font-black text-emerald-400">
            {formatRate(quarryIncome)}
          </span>
        </div>
      ) : (
        site.status !== 'locked' && (
          <button
            type="button"
            disabled={!canOpenQuarry}
            onClick={handleOpenQuarry}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
          >
            <Pickaxe className="h-4 w-4" />
            Karer ochish ({formatMoney(siteCfg.quarryOpenCost)}) • ~
            {formatRate(siteCfg.baseQuarryIncomePerSec)}
          </button>
        )
      )}
    </div>
  );
}

// =============================================================================
// 2. PROCESSING BASE BOTTOM SHEET CONTROLS
// =============================================================================
function ProcessingBaseSheetContent({
  selected,
  onSelect,
  buyMode,
}: {
  selected: BaseSubStation;
  onSelect: (sub: BaseSubStation) => void;
  buyMode: BuyAmountMode;
}) {
  const game = useGameStore((s) => s.game);
  const repairStation = useGameStore((s) => s.repairStation);
  const upgradeWarehouse = useGameStore((s) => s.upgradeWarehouse);
  const upgradeStationBulk = useGameStore((s) => s.upgradeStationBulk);
  const sellRawCore = useGameStore((s) => s.sellRawCore);
  const boostWorkshopCycle = useGameStore((s) => s.boostWorkshopCycle);

  const warehouseCap = getWarehouseCapacity(game.warehouse.level);
  const warehouseUsed = getWarehouseUsedSlots(game.warehouse);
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
      ? Math.min(100, Math.round((game.coreCutting.progressSec / cuttingStats.cycleSeconds) * 100))
      : 0;
  const jawPct =
    game.crushing.jawActiveBatch > 0
      ? Math.min(100, Math.round((game.crushing.jawProgressSec / crushingStats.jawCycleSeconds) * 100))
      : 0;
  const pulvPct =
    game.crushing.pulverizerActiveBatch > 0
      ? Math.min(
          100,
          Math.round((game.crushing.pulverizerProgressSec / crushingStats.pulverizerCycleSeconds) * 100),
        )
      : 0;

  const renderUpgradeRow = (
    stationId: StationId,
    kind: StationUpgradeKind,
    labelUz: string,
    val: string,
  ) => {
    const preview = previewStationUpgradeBulk(game, stationId, kind, buyMode);
    const canAfford = !preview.isMaxed && game.cash >= preview.totalCost;
    return (
      <div
        key={`${stationId}-${kind}`}
        className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-slate-200">{labelUz}</p>
          <p className="text-[10px] text-amber-300">{val}</p>
        </div>
        <button
          type="button"
          disabled={preview.isMaxed}
          onClick={(e) => {
            const bought = upgradeStationBulk(stationId, kind, buyMode);
            if (bought > 0) {
              emitBurst('gold', e.clientX, e.clientY, 6);
              emitFloatingText(`+${bought} Lv`, e.clientX, e.clientY - 12, '#4ade80', 1);
            }
          }}
          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold active:scale-95 ${
            preview.isMaxed
              ? 'bg-slate-800 text-slate-500'
              : canAfford
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-700 bg-slate-800 text-slate-300'
          }`}
        >
          {preview.isMaxed ? 'MAX' : `+${preview.count} (${formatMoney(preview.totalCost)})`}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {/* Sub-station switcher */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => onSelect('coreCutting')}
          className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10px] font-extrabold ${
            selected === 'coreCutting'
              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
              : 'border-slate-700 bg-slate-900/80 text-slate-300'
          }`}
        >
          <Scissors className="h-3 w-3" />
          Kesish {game.coreCutting.broken ? '⚠' : ''}
        </button>
        <button
          type="button"
          onClick={() => onSelect('warehouse')}
          className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10px] font-extrabold ${
            selected === 'warehouse'
              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
              : 'border-slate-700 bg-slate-900/80 text-slate-300'
          }`}
        >
          <Package className="h-3 w-3" />
          Ombor {warehouseUsed}/{warehouseCap}
        </button>
        <button
          type="button"
          onClick={() => onSelect('crushing')}
          className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10px] font-extrabold ${
            selected === 'crushing'
              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
              : 'border-slate-700 bg-slate-900/80 text-slate-300'
          }`}
        >
          <Hammer className="h-3 w-3" />
          Maydalash {game.crushing.broken ? '⚠' : ''}
        </button>
      </div>

      {/* WAREHOUSE */}
      {selected === 'warehouse' && (
        <div className="space-y-2 rounded-xl border border-amber-500/30 bg-slate-900/70 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-white">
                Markaziy Kern Ombori (Lv.{game.warehouse.level})
              </p>
              <p className="text-[10px] text-slate-400">
                Sig'im: {warehouseUsed} / {warehouseCap}
              </p>
            </div>
            <button
              type="button"
              disabled={warehouseUpgradeCost === null}
              onClick={() => upgradeWarehouse()}
              className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
            >
              {warehouseUpgradeCost !== null
                ? `Kengaytirish (${formatMoney(warehouseUpgradeCost)})`
                : 'MAX'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1 text-center">
            <div className="rounded-lg bg-slate-950/80 py-1.5">
              <p className="text-[9px] text-slate-400">Xom</p>
              <p className="text-xs font-black text-white">{game.warehouse.rawCores}</p>
            </div>
            <div className="rounded-lg bg-slate-950/80 py-1.5">
              <p className="text-[9px] text-slate-400">Kesilgan</p>
              <p className="text-xs font-black text-sky-300">{game.warehouse.cutCores}</p>
            </div>
            <div className="rounded-lg bg-slate-950/80 py-1.5">
              <p className="text-[9px] text-slate-400">Jag'li</p>
              <p className="text-xs font-black text-amber-300">{game.warehouse.jawCrushedCores}</p>
            </div>
            <div className="rounded-lg bg-slate-950/80 py-1.5">
              <p className="text-[9px] text-slate-400">Konvert</p>
              <p className="text-xs font-black text-emerald-400">{game.warehouse.envelopes}</p>
            </div>
          </div>
          {game.warehouse.rawCores > 0 && (
            <button
              type="button"
              onClick={() => sellRawCore()}
              className="w-full rounded-lg border border-orange-500/50 bg-orange-950/50 py-1.5 text-[11px] font-bold text-orange-200 active:scale-95"
            >
              Favqulodda xom kern sotish (${balance.softLockProtection.emergencyRawCoreSellPrice}/dona)
            </button>
          )}
        </div>
      )}

      {/* CORE CUTTING */}
      {selected === 'coreCutting' && (
        <div className="space-y-1.5">
          {game.coreCutting.broken ? (
            <button
              type="button"
              onClick={(e) => {
                const res = repairStation('coreCutting');
                if (res.ok) {
                  emitGoldenFlash();
                  emitBurst('spark', e.clientX, e.clientY, 12);
                }
              }}
              className="repair-glow flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2.5 text-xs font-black text-slate-950 active:scale-95"
            >
              <Wrench className="h-4 w-4" />
              Kern Kesish Sexini Ta'mirlash ({formatMoney(balance.stations.coreCutting.repairCost)})
            </button>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-bold text-sky-300">
                    <span>Faol partiya: {game.coreCutting.activeBatch}</span>
                    <span>{cuttingPct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ width: `${cuttingPct}%` }}
                      className="h-full rounded-full bg-sky-400"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={game.coreCutting.activeBatch <= 0}
                  onClick={() => boostWorkshopCycle('coreCutting')}
                  className="flex items-center gap-0.5 rounded-lg bg-sky-500/20 px-2 py-1 text-[10px] font-extrabold text-sky-300 disabled:opacity-40 active:scale-95"
                >
                  <Zap className="h-3 w-3" /> +Tez
                </button>
              </div>
              {renderUpgradeRow('coreCutting', 'speed', 'Kesish tezligi', `${cuttingStats.cycleSeconds.toFixed(1)}s / sikl`)}
              {renderUpgradeRow('coreCutting', 'capacity', "Partiya sig'imi", `${cuttingStats.batchSize} dona`)}
              {renderUpgradeRow('coreCutting', 'quality', 'Kesish sifati', `${Math.round(cuttingStats.qualityMultiplier * 100)}%`)}
            </>
          )}
        </div>
      )}

      {/* 2-STAGE CRUSHING */}
      {selected === 'crushing' && (
        <div className="space-y-1.5">
          {game.crushing.broken ? (
            <button
              type="button"
              onClick={(e) => {
                const res = repairStation('crushing');
                if (res.ok) {
                  emitGoldenFlash();
                  emitBurst('spark', e.clientX, e.clientY, 12);
                }
              }}
              className="repair-glow flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2.5 text-xs font-black text-slate-950 active:scale-95"
            >
              <Wrench className="h-4 w-4" />
              Maydalash Sexini Ta'mirlash ({formatMoney(balance.stations.crushing.repairCost)})
            </button>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                <div className="flex-1 space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-amber-300">
                    <span>1-bosqich Jag'li: {jawPct}%</span>
                    <span className="text-emerald-300">2-bosqich Pulverizator: {pulvPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      style={{ width: `${Math.max(jawPct, pulvPct)}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    game.crushing.jawActiveBatch <= 0 &&
                    game.crushing.pulverizerActiveBatch <= 0
                  }
                  onClick={() => boostWorkshopCycle('crushing')}
                  className="flex items-center gap-0.5 rounded-lg bg-amber-500/20 px-2 py-1 text-[10px] font-extrabold text-amber-300 disabled:opacity-40 active:scale-95"
                >
                  <Zap className="h-3 w-3" /> +Tez
                </button>
              </div>
              {renderUpgradeRow('crushing', 'speed', 'Maydalash tezligi', `${crushingStats.totalCycleSeconds.toFixed(1)}s / sikl`)}
              {renderUpgradeRow('crushing', 'capacity', "Partiya sig'imi", `${crushingStats.batchSize} dona`)}
              {renderUpgradeRow('crushing', 'quality', 'Kukun sifati', `${Math.round(crushingStats.qualityMultiplier * 100)}%`)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 3. ASSAY LABORATORY BOTTOM SHEET CONTROLS
// =============================================================================
function LaboratorySheetContent() {
  const game = useGameStore((s) => s.game);
  const selectExternalLabTier = useGameStore((s) => s.selectExternalLabTier);
  const setAutoPayExternal = useGameStore((s) => s.setAutoPayExternal);
  const submitExternalLabBatch = useGameStore((s) => s.submitExternalLabBatch);
  const buyOwnLab = useGameStore((s) => s.buyOwnLab);
  const upgradeOwnLab = useGameStore((s) => s.upgradeOwnLab);

  const lab = game.laboratory;
  const ownLabStats = getOwnLabStats(game);
  const selectedTier =
    getExternalContractConfig(lab.selectedExternalTierId) ??
    balance.laboratory.externalContracts[0];
  const batchPct = lab.activeBatch
    ? Math.min(100, Math.round((lab.activeBatch.progressSec / lab.activeBatch.cycleSec) * 100))
    : 0;
  const ownLabUpgradeCost =
    lab.ownLab.owned && lab.ownLab.level < balance.laboratory.ownLab.upgrade.maxLevel
      ? getExponentialCost(
          balance.laboratory.ownLab.upgrade.baseCost,
          balance.laboratory.ownLab.upgrade.costMultiplier,
          lab.ownLab.level - 1,
        )
      : null;

  return (
    <div className="space-y-2">
      {/* Queue & active batch bar */}
      <div className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 font-bold text-white">
            <FlaskConical className="h-3.5 w-3.5 text-sky-400" />
            Navbatda: {lab.envelopesInLab} konvert
          </span>
          <span className="font-black text-sky-300">{batchPct}%</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
          <div
            style={{ width: `${batchPct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
          />
        </div>
      </div>

      {!lab.ownLab.owned ? (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-200">
                Tashqi Shartnomalar
              </span>
              <button
                type="button"
                onClick={() => setAutoPayExternal(!lab.autoPayExternal)}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                  lab.autoPayExternal
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                Avto-to'lov: {lab.autoPayExternal ? 'YOQ' : "O'CH"}
              </button>
            </div>
            {balance.laboratory.externalContracts.map((tier) => {
              const isSelected = tier.id === selectedTier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => selectExternalLabTier(tier.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-slate-700/80 bg-slate-900/80'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-extrabold text-white">{tier.nameUz}</p>
                    <p className="text-[9px] text-slate-400">
                      {tier.batchSize} konv • {tier.cycleSeconds}s • {tier.payoutMultiplier}x
                    </p>
                  </div>
                  <span className="text-xs font-black text-amber-300">
                    {formatMoney(tier.feePerBatch)}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              disabled={lab.envelopesInLab <= 0 || lab.activeBatch !== null}
              onClick={() => submitExternalLabBatch(selectedTier.id)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-black text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
            >
              <Send className="h-3.5 w-3.5" />
              Tahlilga yuborish ({formatMoney(selectedTier.feePerBatch)})
            </button>
          </div>

          <button
            type="button"
            onClick={() => buyOwnLab()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
            Shaxsiy Lab sotib olish ({formatMoney(balance.laboratory.ownLab.purchaseCost)})
          </button>
        </>
      ) : (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1 text-[11px] font-extrabold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Shaxsiy Lab Lv.{lab.ownLab.level} ($0 to'lov)
              </p>
              <p className="text-[10px] text-slate-300">
                {ownLabStats.cycleSeconds.toFixed(1)}s • {ownLabStats.batchSize} konv •{' '}
                {Math.round(ownLabStats.accuracyMin * 100)}–{Math.round(ownLabStats.accuracyMax * 100)}%
              </p>
            </div>
            <button
              type="button"
              disabled={ownLabUpgradeCost === null}
              onClick={() => upgradeOwnLab()}
              className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
            >
              {ownLabUpgradeCost !== null ? `Lv.+1 (${formatMoney(ownLabUpgradeCost)})` : 'MAX'}
            </button>
          </div>
        </div>
      )}

      {/* Recent Assay Reports */}
      {lab.reports.length > 0 && (
        <div className="space-y-1">
          {lab.reports.slice(0, 3).map((report) => (
            <div
              key={report.id}
              className="flex items-center justify-between rounded-lg bg-slate-900/80 px-2.5 py-1.5 text-[10px]"
            >
              <span className="font-bold text-slate-200">
                {getSiteConfig(report.siteId)?.nameUz ?? report.siteId}
              </span>
              <span className="font-black text-amber-300">
                {report.gradeGt.toFixed(2)} g/t (+{formatMoney(report.payoutUsd)})
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 4. KONTORA HQ BOTTOM SHEET CONTROLS
// =============================================================================
function KontoraSheetContent() {
  const game = useGameStore((s) => s.game);
  const upgradeKontoraRoom = useGameStore((s) => s.upgradeKontoraRoom);
  const mult = getKontoraMultipliers(game);

  const rooms: Array<{
    id: KontoraRoomId;
    titleUz: string;
    statUz: string;
    level: number;
    maxLevel: number;
    icon: typeof Compass;
  }> = [
    {
      id: 'geologists',
      titleUz: 'Geologlar',
      statUz: `Razvedka x${mult.surveySpeedMultiplier.toFixed(2)} • Boy tomir ${Math.round(mult.richVeinChance * 100)}%`,
      level: game.kontora.geologistsLevel,
      maxLevel: balance.kontora.rooms.geologists.maxLevel,
      icon: Compass,
    },
    {
      id: 'managers',
      titleUz: 'Menejerlar',
      statUz: `Global samaradorlik x${mult.globalEfficiencyMultiplier.toFixed(2)}`,
      level: game.kontora.managersLevel,
      maxLevel: balance.kontora.rooms.managers.maxLevel,
      icon: Users,
    },
    {
      id: 'logistics',
      titleUz: 'Logistika',
      statUz: `${mult.truckCount} yuk mashina • Sig'im ${mult.truckCapacity}`,
      level: game.kontora.logisticsLevel,
      maxLevel: balance.kontora.rooms.logistics.maxLevel,
      icon: Truck,
    },
    {
      id: 'sales',
      titleUz: "Sotuv bo'limi",
      statUz: `Oltin narxi x${mult.salesPriceMultiplier.toFixed(2)}${game.kontora.salesBonusActive ? ' (+25% FAOL)' : ''}`,
      level: game.kontora.salesLevel,
      maxLevel: balance.kontora.rooms.sales.maxLevel,
      icon: BadgeDollarSign,
    },
  ];

  return (
    <div className="space-y-1.5">
      {rooms.map((room) => {
        const Icon = room.icon;
        const cost = getKontoraRoomUpgradeCost(game, room.id);
        const isLocked = room.level === 0;
        const isMaxed = cost === null;
        const canAfford = cost !== null && game.cash >= cost;

        return (
          <div
            key={room.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-900/80 px-2.5 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-amber-400">
                {isLocked ? <Lock className="h-4 w-4 text-slate-400" /> : <Icon className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {room.titleUz}{' '}
                  <span className="text-[10px] text-amber-300">
                    {isLocked ? '(Qulf)' : `Lv.${room.level}/${room.maxLevel}`}
                  </span>
                </p>
                <p className="truncate text-[10px] text-slate-400">{room.statUz}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={isMaxed}
              onClick={() => upgradeKontoraRoom(room.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold active:scale-95 ${
                isMaxed
                  ? 'bg-slate-800 text-slate-500'
                  : canAfford
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              {isMaxed
                ? 'MAX'
                : isLocked
                  ? `Ochish (${formatMoney(cost)})`
                  : `Lv.${room.level + 1} (${formatMoney(cost)})`}
            </button>
          </div>
        );
      })}
    </div>
  );
}
