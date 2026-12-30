import {
  balance,
  getAvailableRigCount,
  getExponentialCost,
  getExternalContractConfig,
  getKontoraRoomUpgradeCost,
  getSiteConfig,
} from './balance';
import type {
  ActionResult,
  GameState,
  KontoraRoomId,
  StationId,
  StationUpgradeKind,
} from './types';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function fail(state: GameState, reason: string): ActionResult {
  return { state, ok: false, reason };
}

function ok(state: GameState): ActionResult {
  return { state, ok: true };
}

export function buySite(state: GameState, siteId: string): ActionResult {
  const siteCfg = getSiteConfig(siteId);
  const site = state.sites[siteId];
  if (!siteCfg || !site) return fail(state, 'site_not_found');
  if (site.status !== 'locked') return fail(state, 'site_already_unlocked');
  if (state.cash < siteCfg.purchaseCost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - siteCfg.purchaseCost),
    sites: {
      ...state.sites,
      [siteId]: {
        ...site,
        status: 'purchased',
      },
    },
  });
}

export function startSurvey(state: GameState, siteId: string): ActionResult {
  const siteCfg = getSiteConfig(siteId);
  const site = state.sites[siteId];
  if (!siteCfg || !site) return fail(state, 'site_not_found');
  if (site.status !== 'purchased') return fail(state, 'site_not_ready_for_survey');
  if (state.cash < siteCfg.surveyCost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - siteCfg.surveyCost),
    sites: {
      ...state.sites,
      [siteId]: {
        ...site,
        status: 'surveying',
        surveyProgressSec: 0,
      },
    },
  });
}

export function assignRig(state: GameState, siteId: string): ActionResult {
  const siteCfg = getSiteConfig(siteId);
  const site = state.sites[siteId];
  if (!siteCfg || !site) return fail(state, 'site_not_found');
  if (site.status !== 'surveyed' && site.status !== 'drilling') {
    return fail(state, 'site_not_ready_for_drilling');
  }
  if (site.drilledMeters >= siteCfg.targetDepthMeters) {
    return fail(state, 'site_already_drilled');
  }
  if (getAvailableRigCount(state) <= 0) {
    return fail(state, 'no_available_rigs');
  }

  return ok({
    ...state,
    sites: {
      ...state.sites,
      [siteId]: {
        ...site,
        status: 'drilling',
        assignedRigCount: site.assignedRigCount + 1,
      },
    },
  });
}

export function unassignRig(state: GameState, siteId: string): ActionResult {
  const site = state.sites[siteId];
  if (!site || site.assignedRigCount <= 0) {
    return fail(state, 'no_rig_assigned');
  }

  return ok({
    ...state,
    sites: {
      ...state.sites,
      [siteId]: {
        ...site,
        assignedRigCount: site.assignedRigCount - 1,
      },
    },
  });
}

export function buyDrillingRig(state: GameState): ActionResult {
  const cfg = balance.drillingRigs;
  if (state.rigs.totalOwned >= cfg.maxCount) {
    return fail(state, 'max_rigs_reached');
  }
  const cost = cfg.purchaseCosts[state.rigs.totalOwned];
  if (cost === undefined || state.cash < cost) {
    return fail(state, 'insufficient_cash');
  }

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    rigs: {
      ...state.rigs,
      totalOwned: state.rigs.totalOwned + 1,
    },
  });
}

export function upgradeDrillingRigSpeed(state: GameState): ActionResult {
  const cfg = balance.drillingRigs.speedUpgrade;
  if (state.rigs.speedLevel >= cfg.maxLevel) {
    return fail(state, 'max_level_reached');
  }
  const cost = getExponentialCost(cfg.baseCost, cfg.costMultiplier, state.rigs.speedLevel);
  if (state.cash < cost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    rigs: {
      ...state.rigs,
      speedLevel: state.rigs.speedLevel + 1,
    },
  });
}

export function repairStation(state: GameState, stationId: StationId): ActionResult {
  const stationState = state[stationId];
  const stationCfg = balance.stations[stationId];
  if (!stationState.broken) {
    return fail(state, 'station_already_repaired');
  }
  if (state.cash < stationCfg.repairCost) {
    return fail(state, 'insufficient_cash');
  }

  return ok({
    ...state,
    cash: round2(state.cash - stationCfg.repairCost),
    [stationId]: {
      ...stationState,
      broken: false,
    },
  });
}

export function upgradeWarehouse(state: GameState): ActionResult {
  const cfg = balance.stations.warehouse.upgrade;
  if (state.warehouse.level >= cfg.maxLevel) {
    return fail(state, 'max_level_reached');
  }
  const cost = getExponentialCost(
    cfg.baseCost,
    cfg.costMultiplier,
    state.warehouse.level - 1,
  );
  if (state.cash < cost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    warehouse: {
      ...state.warehouse,
      level: state.warehouse.level + 1,
    },
  });
}

export function upgradeStation(
  state: GameState,
  stationId: StationId,
  upgradeKind: StationUpgradeKind,
): ActionResult {
  const stationState = state[stationId];
  if (stationState.broken) {
    return fail(state, 'station_is_broken');
  }
  const upgradeCfg = balance.stations[stationId].upgrades[upgradeKind];
  const fieldName = `${upgradeKind}Level` as const;
  const currentLevel = stationState.upgrades[fieldName];
  if (currentLevel >= upgradeCfg.maxLevel) {
    return fail(state, 'max_level_reached');
  }
  const cost = getExponentialCost(
    upgradeCfg.baseCost,
    upgradeCfg.costMultiplier,
    currentLevel,
  );
  if (state.cash < cost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    [stationId]: {
      ...stationState,
      upgrades: {
        ...stationState.upgrades,
        [fieldName]: currentLevel + 1,
      },
    },
  });
}

export function selectExternalLabTier(
  state: GameState,
  tierId: string,
): ActionResult {
  const tier = getExternalContractConfig(tierId);
  if (!tier) return fail(state, 'invalid_tier');

  return ok({
    ...state,
    laboratory: {
      ...state.laboratory,
      selectedExternalTierId: tier.id,
    },
  });
}

export function setAutoPayExternal(
  state: GameState,
  enabled: boolean,
): ActionResult {
  return ok({
    ...state,
    laboratory: {
      ...state.laboratory,
      autoPayExternal: enabled,
    },
  });
}

/**
 * Manually submits a batch of envelopes to the selected External Lab Contract tier,
 * deducting `feePerBatch` immediately.
 */
export function submitExternalLabBatch(
  state: GameState,
  tierId: string = state.laboratory.selectedExternalTierId,
): ActionResult {
  if (state.laboratory.ownLab.owned) {
    return fail(state, 'own_lab_already_owned');
  }
  if (state.laboratory.activeBatch !== null) {
    return fail(state, 'lab_busy');
  }
  if (state.laboratory.envelopesInLab <= 0) {
    return fail(state, 'no_envelopes_in_lab');
  }
  const tier = getExternalContractConfig(tierId);
  if (!tier) return fail(state, 'invalid_tier');
  if (state.cash < tier.feePerBatch) {
    return fail(state, 'insufficient_cash');
  }

  const count = Math.min(tier.batchSize, state.laboratory.envelopesInLab);
  const nextQueue = [...state.envelopeSiteQueue];
  let siteId: string | null = null;
  for (let i = 0; i < count && nextQueue.length > 0; i++) {
    const id = nextQueue.shift();
    if (id && !siteId) siteId = id;
  }

  return ok({
    ...state,
    cash: round2(state.cash - tier.feePerBatch),
    envelopeSiteQueue: nextQueue,
    laboratory: {
      ...state.laboratory,
      selectedExternalTierId: tier.id,
      envelopesInLab: state.laboratory.envelopesInLab - count,
      activeBatch: {
        count,
        progressSec: 0,
        cycleSec: tier.cycleSeconds,
        mode: 'external',
        tierId: tier.id,
        siteId,
      },
    },
  });
}

export function buyOwnLab(state: GameState): ActionResult {
  if (state.laboratory.ownLab.owned) {
    return fail(state, 'own_lab_already_owned');
  }
  const cost = balance.laboratory.ownLab.purchaseCost;
  if (state.cash < cost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    laboratory: {
      ...state.laboratory,
      ownLab: {
        owned: true,
        level: 1,
      },
    },
  });
}

export function upgradeOwnLab(state: GameState): ActionResult {
  if (!state.laboratory.ownLab.owned) {
    return fail(state, 'own_lab_not_owned');
  }
  const cfg = balance.laboratory.ownLab.upgrade;
  if (state.laboratory.ownLab.level >= cfg.maxLevel) {
    return fail(state, 'max_level_reached');
  }
  const cost = getExponentialCost(
    cfg.baseCost,
    cfg.costMultiplier,
    state.laboratory.ownLab.level - 1,
  );
  if (state.cash < cost) return fail(state, 'insufficient_cash');

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    laboratory: {
      ...state.laboratory,
      ownLab: {
        ...state.laboratory.ownLab,
        level: state.laboratory.ownLab.level + 1,
      },
    },
  });
}

/**
 * Converts a fully drilled & assayed field site into a permanent passive Gold Quarry ($/s).
 */
export function openGoldQuarry(state: GameState, siteId: string): ActionResult {
  const siteCfg = getSiteConfig(siteId);
  const site = state.sites[siteId];
  if (!siteCfg || !site) return fail(state, 'site_not_found');
  if (site.status === 'quarry_active') return fail(state, 'quarry_already_open');
  if (site.drilledMeters < siteCfg.targetDepthMeters) {
    return fail(state, 'drilling_incomplete');
  }
  if (!site.latestAssayReport || site.discoveredGradeGt === null) {
    return fail(state, 'assay_report_required');
  }
  if (state.cash < siteCfg.quarryOpenCost) {
    return fail(state, 'insufficient_cash');
  }

  const gradeRatio = site.discoveredGradeGt / balance.formulas.referenceGradeGt;
  const quarryBaseIncomePerSec = round2(siteCfg.baseQuarryIncomePerSec * gradeRatio);

  return ok({
    ...state,
    cash: round2(state.cash - siteCfg.quarryOpenCost),
    sites: {
      ...state.sites,
      [siteId]: {
        ...site,
        status: 'quarry_active',
        assignedRigCount: 0,
        quarryBaseIncomePerSec,
      },
    },
  });
}

export function upgradeKontoraRoom(
  state: GameState,
  roomId: KontoraRoomId,
): ActionResult {
  const cost = getKontoraRoomUpgradeCost(state, roomId);
  if (cost === null) return fail(state, 'max_level_reached');
  if (state.cash < cost) return fail(state, 'insufficient_cash');

  const fieldMap: Record<KontoraRoomId, keyof GameState['kontora']> = {
    geologists: 'geologistsLevel',
    managers: 'managersLevel',
    sales: 'salesLevel',
    logistics: 'logisticsLevel',
  };
  const field = fieldMap[roomId];
  const currentLevel = state.kontora[field] as number;

  return ok({
    ...state,
    cash: round2(state.cash - cost),
    kontora: {
      ...state.kontora,
      [field]: currentLevel + 1,
    },
  });
}

/**
 * Soft-lock protection: sells raw cores directly for emergency cash.
 * Sells from Warehouse first; if Warehouse has no raw cores, sells directly from field sites.
 */
export function sellRawCore(
  state: GameState,
  requestedAmount: number = balance.softLockProtection.emergencySellBatchSize,
): ActionResult {
  const amount = Math.max(1, Math.floor(requestedAmount));
  let remainingToSell = amount;
  let soldTotal = 0;

  let nextWarehouseRaw = state.warehouse.rawCores;
  if (nextWarehouseRaw > 0) {
    const fromWarehouse = Math.min(nextWarehouseRaw, remainingToSell);
    nextWarehouseRaw -= fromWarehouse;
    remainingToSell -= fromWarehouse;
    soldTotal += fromWarehouse;
  }

  const nextSites = { ...state.sites };
  if (remainingToSell > 0) {
    for (const [id, site] of Object.entries(state.sites)) {
      if (remainingToSell <= 0) break;
      if (site.rawCoresAtSite > 0) {
        const fromSite = Math.min(site.rawCoresAtSite, remainingToSell);
        nextSites[id] = {
          ...site,
          rawCoresAtSite: site.rawCoresAtSite - fromSite,
        };
        remainingToSell -= fromSite;
        soldTotal += fromSite;
      }
    }
  }

  if (soldTotal <= 0) {
    return fail(state, 'no_raw_cores_available');
  }

  const revenue = round2(
    soldTotal * balance.softLockProtection.emergencyRawCoreSellPrice,
  );

  return ok({
    ...state,
    cash: round2(state.cash + revenue),
    totalEarnedUsd: round2(state.totalEarnedUsd + revenue),
    warehouse: {
      ...state.warehouse,
      rawCores: nextWarehouseRaw,
    },
    sites: nextSites,
  });
}

/**
 * Rapid-tap manual speed boost on a repaired, actively running workshop.
 * Advances active cycle progress immediately so player taps speed up production.
 */
export function boostWorkshopCycle(
  state: GameState,
  stationId: StationId,
  boostSeconds: number = 0.85,
): ActionResult {
  if (stationId === 'coreCutting') {
    if (state.coreCutting.broken) return fail(state, 'station_is_broken');
    if (state.coreCutting.activeBatch <= 0) return fail(state, 'station_idle');
    return ok({
      ...state,
      coreCutting: {
        ...state.coreCutting,
        progressSec: state.coreCutting.progressSec + boostSeconds,
      },
    });
  }

  if (state.crushing.broken) return fail(state, 'station_is_broken');
  if (
    state.crushing.jawActiveBatch <= 0 &&
    state.crushing.pulverizerActiveBatch <= 0
  ) {
    return fail(state, 'station_idle');
  }
  return ok({
    ...state,
    crushing: {
      ...state.crushing,
      jawProgressSec:
        state.crushing.jawActiveBatch > 0
          ? state.crushing.jawProgressSec + boostSeconds
          : state.crushing.jawProgressSec,
      pulverizerProgressSec:
        state.crushing.pulverizerActiveBatch > 0
          ? state.crushing.pulverizerProgressSec + boostSeconds
          : state.crushing.pulverizerProgressSec,
    },
  });
}
