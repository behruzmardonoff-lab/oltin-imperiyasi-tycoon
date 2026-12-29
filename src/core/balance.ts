import rawBalance from '@/config/balance.json';
import type { GameState, KontoraRoomId, WarehouseState } from './types';

export type BalanceConfig = typeof rawBalance;
export type WorldMapSiteConfig = BalanceConfig['worldMapSites'][number];
export type ExternalLabContractConfig =
  BalanceConfig['laboratory']['externalContracts'][number];

/**
 * Typed access to the single source of truth for all game balance numbers.
 * Pure TypeScript — zero React or DOM imports.
 */
export const balance: BalanceConfig = rawBalance;

export function getExponentialCost(
  baseCost: number,
  costMultiplier: number,
  currentLevel: number,
): number {
  return Math.round(baseCost * Math.pow(costMultiplier, Math.max(0, currentLevel)));
}

export function getSiteConfig(siteId: string): WorldMapSiteConfig | undefined {
  return balance.worldMapSites.find((site) => site.id === siteId);
}

export function getExternalContractConfig(
  tierId: string,
): ExternalLabContractConfig | undefined {
  return balance.laboratory.externalContracts.find((tier) => tier.id === tierId);
}

export function getWarehouseCapacity(level: number): number {
  const cfg = balance.stations.warehouse;
  return cfg.baseCapacity + Math.max(0, level - 1) * cfg.capacityPerLevel;
}

export function getWarehouseUsedSlots(warehouse: WarehouseState): number {
  return (
    warehouse.rawCores +
    warehouse.cutCores +
    warehouse.jawCrushedCores +
    warehouse.envelopes
  );
}

export function getWarehouseFreeSlots(warehouse: WarehouseState): number {
  return Math.max(0, getWarehouseCapacity(warehouse.level) - getWarehouseUsedSlots(warehouse));
}

export function getKontoraMultipliers(state: GameState) {
  const { geologistsLevel, managersLevel, salesLevel, logisticsLevel, salesBonusActive } =
    state.kontora;
  const rooms = balance.kontora.rooms;

  const surveySpeedMultiplier =
    1 + Math.max(0, geologistsLevel) * rooms.geologists.surveySpeedBonusPerLevel;

  const richVeinChance = Math.min(
    0.85,
    geologistsLevel > 0
      ? rooms.geologists.richVeinChanceBase +
          (geologistsLevel - 1) * rooms.geologists.richVeinChancePerLevel
      : 0,
  );

  const baseSalesMultiplier =
    1 + Math.max(0, salesLevel) * rooms.sales.goldPriceMultiplierPerLevel;
  const salesPriceMultiplier =
    salesLevel > 0 && salesBonusActive
      ? baseSalesMultiplier * rooms.sales.contractBonusMultiplier
      : baseSalesMultiplier;

  const globalEfficiencyMultiplier = managersLevel >= 6 ? 1.2 : 1.0;

  // Truck count scales with Logistics room unlock thresholds (always at least baseTruckCount)
  let truckCount = rooms.logistics.baseTruckCount;
  if (logisticsLevel > 0) {
    const unlockedByLevel = rooms.logistics.truckUnlockLevels.filter(
      (reqLevel) => logisticsLevel >= reqLevel,
    ).length;
    truckCount = Math.max(rooms.logistics.baseTruckCount, unlockedByLevel);
  }

  const truckSpeed =
    rooms.logistics.baseTruckSpeed *
    (1 + Math.max(0, logisticsLevel) * rooms.logistics.speedBonusPerLevel) *
    globalEfficiencyMultiplier;

  const truckCapacity =
    rooms.logistics.baseTruckCapacity +
    Math.max(0, logisticsLevel) * rooms.logistics.capacityPerLevel;

  return {
    surveySpeedMultiplier,
    richVeinChance,
    richVeinMultiplier: rooms.geologists.richVeinMultiplier,
    salesPriceMultiplier,
    globalEfficiencyMultiplier,
    truckCount,
    truckSpeed,
    truckCapacity,
    automation: {
      autoCoreCutting: managersLevel >= 1,
      autoCrushing: managersLevel >= 2,
      autoLogistics: managersLevel >= 3,
      autoLabSubmit: managersLevel >= 4,
      autoQuarryCollect: managersLevel >= 5,
    },
  };
}

export function getCoreCuttingStats(state: GameState) {
  const cfg = balance.stations.coreCutting;
  const { speedLevel, capacityLevel, qualityLevel } = state.coreCutting.upgrades;
  const { globalEfficiencyMultiplier } = getKontoraMultipliers(state);

  const speedMultiplier =
    (1 + speedLevel * cfg.upgrades.speed.bonusPerLevel) * globalEfficiencyMultiplier;
  const cycleSeconds = cfg.baseCycleSeconds / speedMultiplier;
  const batchSize = cfg.baseBatchSize + capacityLevel * cfg.upgrades.capacity.bonusPerLevel;
  const qualityMultiplier =
    cfg.baseQualityMultiplier + qualityLevel * cfg.upgrades.quality.bonusPerLevel;

  return { cycleSeconds, batchSize, qualityMultiplier };
}

export function getCrushingStats(state: GameState) {
  const cfg = balance.stations.crushing;
  const { speedLevel, capacityLevel, qualityLevel } = state.crushing.upgrades;
  const { globalEfficiencyMultiplier } = getKontoraMultipliers(state);

  const speedMultiplier =
    (1 + speedLevel * cfg.upgrades.speed.bonusPerLevel) * globalEfficiencyMultiplier;
  const totalCycleSeconds = cfg.baseCycleSeconds / speedMultiplier;
  const jawCycleSeconds = totalCycleSeconds * cfg.stages.jawCrusher.cycleShare;
  const pulverizerCycleSeconds = totalCycleSeconds * cfg.stages.pulverizer.cycleShare;
  const batchSize = cfg.baseBatchSize + capacityLevel * cfg.upgrades.capacity.bonusPerLevel;
  const qualityMultiplier =
    cfg.baseQualityMultiplier + qualityLevel * cfg.upgrades.quality.bonusPerLevel;

  return {
    totalCycleSeconds,
    jawCycleSeconds,
    pulverizerCycleSeconds,
    batchSize,
    qualityMultiplier,
  };
}

export function getOwnLabStats(state: GameState) {
  const cfg = balance.laboratory.ownLab;
  const level = Math.max(1, state.laboratory.ownLab.level);
  const levelIndex = level - 1;
  const { globalEfficiencyMultiplier } = getKontoraMultipliers(state);

  const speedMultiplier =
    (1 + levelIndex * cfg.speedBonusPerLevel) * globalEfficiencyMultiplier;
  const cycleSeconds = cfg.baseCycleSeconds / speedMultiplier;
  const batchSize = cfg.baseBatchSize + levelIndex * cfg.batchSizePerLevel;
  const accuracyMin = cfg.baseAccuracyRange.min + levelIndex * cfg.accuracyBonusPerLevel;
  const accuracyMax = cfg.baseAccuracyRange.max + levelIndex * cfg.accuracyBonusPerLevel;

  return { cycleSeconds, batchSize, accuracyMin, accuracyMax };
}

export function getDrillingSpeedMetersPerSec(state: GameState): number {
  const cfg = balance.drillingRigs;
  const { globalEfficiencyMultiplier } = getKontoraMultipliers(state);
  return (
    cfg.baseMetersPerSecond *
    (1 + state.rigs.speedLevel * cfg.speedUpgrade.bonusPerLevel) *
    globalEfficiencyMultiplier
  );
}

export function getAssignedRigCount(state: GameState): number {
  return Object.values(state.sites).reduce(
    (sum, site) => sum + site.assignedRigCount,
    0,
  );
}

export function getAvailableRigCount(state: GameState): number {
  return Math.max(0, state.rigs.totalOwned - getAssignedRigCount(state));
}

export function getKontoraRoomUpgradeCost(
  state: GameState,
  roomId: KontoraRoomId,
): number | null {
  const roomCfg = balance.kontora.rooms[roomId];
  const levelMap: Record<KontoraRoomId, number> = {
    geologists: state.kontora.geologistsLevel,
    managers: state.kontora.managersLevel,
    sales: state.kontora.salesLevel,
    logistics: state.kontora.logisticsLevel,
  };
  const currentLevel = levelMap[roomId];
  if (currentLevel >= roomCfg.maxLevel) {
    return null;
  }
  if (currentLevel === 0) {
    return roomCfg.unlockCost;
  }
  return getExponentialCost(
    roomCfg.upgradeBaseCost,
    roomCfg.upgradeCostMultiplier,
    currentLevel - 1,
  );
}

export function getSiteQuarryIncomePerSec(
  state: GameState,
  siteId: string,
): number {
  const site = state.sites[siteId];
  if (!site || site.status !== 'quarry_active') {
    return 0;
  }
  const { salesPriceMultiplier, globalEfficiencyMultiplier } =
    getKontoraMultipliers(state);
  return site.quarryBaseIncomePerSec * salesPriceMultiplier * globalEfficiencyMultiplier;
}

export function getTotalQuarryIncomePerSec(state: GameState): number {
  return Object.keys(state.sites).reduce(
    (sum, siteId) => sum + getSiteQuarryIncomePerSec(state, siteId),
    0,
  );
}

export function isSoftLockWarningActive(state: GameState): boolean {
  if (state.laboratory.ownLab.owned) {
    return false;
  }
  const hasRawCores =
    state.warehouse.rawCores > 0 ||
    Object.values(state.sites).some((s) => s.rawCoresAtSite > 0);
  return (
    state.cash < balance.softLockProtection.minCashWarningThreshold &&
    getTotalQuarryIncomePerSec(state) === 0 &&
    hasRawCores
  );
}
