import { balance } from './balance';
import type { FieldSiteState, GameState, TruckState } from './types';

/**
 * Creates the bankrupt geological company starting state directly from balance.json:
 * - $1,200 cash
 * - 1 drilling rig
 * - Site #1 unlocked (purchased), Sites #2-#6 locked
 * - Core Cutting & 2-Stage Crushing marked broken: true
 * - Own Lab marked owned: false
 * - Kontora rooms locked (level 0) except Geologists Lv.1
 */
export function createInitialState(nowMs: number = Date.now()): GameState {
  const sites: Record<string, FieldSiteState> = {};

  for (const siteCfg of balance.worldMapSites) {
    const isStartingOpen =
      siteCfg.startsUnlocked || siteCfg.id === balance.startingState.openSiteId;
    sites[siteCfg.id] = {
      id: siteCfg.id,
      status: isStartingOpen ? 'purchased' : 'locked',
      surveyProgressSec: 0,
      drilledMeters: 0,
      unyieldedMeters: 0,
      rawCoresAtSite: 0,
      assignedRigCount: 0,
      assayCount: 0,
      discoveredGradeGt: null,
      isRichVein: false,
      latestAssayReport: null,
      quarryBaseIncomePerSec: 0,
    };
  }

  const initialTruckCount = balance.kontora.rooms.logistics.baseTruckCount;
  const trucks: TruckState[] = Array.from({ length: initialTruckCount }, (_, idx) => ({
    id: `truck_${idx + 1}`,
    route: 'idle',
    siteId: null,
    progress: 0,
    returning: false,
    cargoType: 'none',
    cargoAmount: 0,
  }));

  return {
    cash: balance.startingState.cash,
    totalEarnedUsd: 0,
    elapsedSeconds: 0,
    lastTickAtMs: nowMs,
    sites,
    rigs: {
      totalOwned: balance.startingState.drillingRigs,
      speedLevel: 0,
    },
    warehouse: {
      level: balance.startingState.warehouseLevel,
      rawCores: 0,
      cutCores: 0,
      jawCrushedCores: 0,
      envelopes: 0,
    },
    coreCutting: {
      broken: balance.startingState.coreCuttingBroken,
      upgrades: {
        speedLevel: 0,
        capacityLevel: 0,
        qualityLevel: 0,
      },
      progressSec: 0,
      activeBatch: 0,
    },
    crushing: {
      broken: balance.startingState.crushingBroken,
      upgrades: {
        speedLevel: 0,
        capacityLevel: 0,
        qualityLevel: 0,
      },
      jawProgressSec: 0,
      jawActiveBatch: 0,
      pulverizerProgressSec: 0,
      pulverizerActiveBatch: 0,
    },
    laboratory: {
      ownLab: {
        owned: balance.startingState.ownsLab,
        level: 1,
      },
      selectedExternalTierId: balance.laboratory.externalContracts[0].id,
      autoPayExternal: false,
      envelopesInLab: 0,
      activeBatch: null,
      reports: [],
      reportCounter: 0,
    },
    kontora: {
      geologistsLevel: balance.startingState.geologistsLevel,
      managersLevel: 0,
      salesLevel: 0,
      logisticsLevel: 0,
      salesBonusTimerSec: 0,
      salesBonusActive: false,
    },
    trucks,
    envelopeSiteQueue: [],
  };
}
