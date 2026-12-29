import { describe, expect, it } from 'vitest';
import {
  assignRig,
  balance,
  buyOwnLab,
  calculateOfflineEarnings,
  createInitialState,
  deserializeGameState,
  getTotalQuarryIncomePerSec,
  getWarehouseCapacity,
  getWarehouseUsedSlots,
  openGoldQuarry,
  repairStation,
  SAVE_SCHEMA_VERSION,
  sellRawCore,
  serializeGameState,
  setAutoPayExternal,
  startSurvey,
  submitExternalLabBatch,
  tick,
  upgradeKontoraRoom,
  type GameState,
} from '../index';

const deterministicRng = () => 0.5;

function advanceSeconds(
  state: GameState,
  totalSeconds: number,
  stepSec: number = 1,
): GameState {
  let current = state;
  let remaining = totalSeconds;
  while (remaining > 0) {
    const dt = Math.min(stepSec, remaining);
    current = tick(current, dt, deterministicRng);
    remaining -= dt;
  }
  return current;
}

describe('Oltin Imperiyasi core simulation engine', () => {
  it('initializes the bankrupt starting state accurately from balance.json', () => {
    const state = createInitialState(1_000_000);

    expect(state.cash).toBe(1200);
    expect(state.rigs.totalOwned).toBe(1);
    expect(state.sites[balance.startingState.openSiteId].status).toBe('purchased');
    expect(state.sites.site_zarafshon_terrace.status).toBe('locked');
    expect(state.coreCutting.broken).toBe(true);
    expect(state.crushing.broken).toBe(true);
    expect(state.laboratory.ownLab.owned).toBe(false);

    // Kontora rooms locked except Geologists Lv.1
    expect(state.kontora.geologistsLevel).toBe(1);
    expect(state.kontora.managersLevel).toBe(0);
    expect(state.kontora.salesLevel).toBe(0);
    expect(state.kontora.logisticsLevel).toBe(0);
  });

  it('enforces repair flow: broken workshops do not process cores until repaired', () => {
    let state = createInitialState(1_000_000);
    state = {
      ...state,
      warehouse: { ...state.warehouse, rawCores: 6 },
    };

    // While broken, ticking produces zero cutCores and zero envelopes
    const whileBroken = advanceSeconds(state, 30, 1);
    expect(whileBroken.warehouse.rawCores).toBe(6);
    expect(whileBroken.warehouse.cutCores).toBe(0);
    expect(whileBroken.warehouse.envelopes).toBe(0);

    // Repair Core Cutting ($350) and 2-Stage Crushing ($500)
    const cutRepair = repairStation(state, 'coreCutting');
    expect(cutRepair.ok).toBe(true);
    expect(cutRepair.state.coreCutting.broken).toBe(false);
    expect(cutRepair.state.cash).toBe(
      1200 - balance.stations.coreCutting.repairCost,
    );

    const crushRepair = repairStation(cutRepair.state, 'crushing');
    expect(crushRepair.ok).toBe(true);
    expect(crushRepair.state.crushing.broken).toBe(false);
    expect(crushRepair.state.cash).toBe(
      1200 -
        balance.stations.coreCutting.repairCost -
        balance.stations.crushing.repairCost,
    );

    // After repair, cores flow: rawCores -> cutCores -> jawCrushedCores -> envelopes -> lab
    const afterProcessing = advanceSeconds(crushRepair.state, 40, 1);
    expect(afterProcessing.warehouse.rawCores).toBe(0);
    expect(
      afterProcessing.warehouse.envelopes +
        afterProcessing.laboratory.envelopesInLab +
        afterProcessing.trucks.reduce((s, t) => s + t.cargoAmount, 0),
    ).toBeGreaterThan(0);
  });

  it('enforces Central Warehouse capacity bottleneck on incoming logistics trucks', () => {
    const capacity = getWarehouseCapacity(1); // 40 slots
    const siteId = balance.startingState.openSiteId;

    let state = createInitialState(1_000_000);
    // Keep workshops broken so warehouse does not drain, fill warehouse to max capacity
    state = {
      ...state,
      warehouse: {
        ...state.warehouse,
        rawCores: capacity,
      },
      sites: {
        ...state.sites,
        [siteId]: {
          ...state.sites[siteId],
          rawCoresAtSite: 12,
        },
      },
    };

    const next = advanceSeconds(state, 20, 1);
    expect(getWarehouseUsedSlots(next.warehouse)).toBe(capacity);
    // Truck must not pick up or overflow raw cores while Warehouse is at capacity
    expect(next.sites[siteId].rawCoresAtSite).toBe(12);

    // Now test a truck already in transit arriving when Warehouse is full:
    const inTransitState: GameState = {
      ...state,
      trucks: [
        {
          id: 'truck_1',
          route: 'field_to_base',
          siteId,
          progress: 0.95,
          returning: false,
          cargoType: 'raw_cores',
          cargoAmount: 5,
        },
      ],
    };
    const blocked = advanceSeconds(inTransitState, 5, 1);
    expect(getWarehouseUsedSlots(blocked.warehouse)).toBe(capacity);
    expect(blocked.trucks[0].cargoAmount).toBe(5);
    expect(blocked.trucks[0].returning).toBe(false);
  });

  it('deducts external lab contract fee, generates Assay Report, and supports free Own Lab', () => {
    const siteId = balance.startingState.openSiteId;
    const budgetTier = balance.laboratory.externalContracts[0];

    let state = createInitialState(1_000_000);
    state = {
      ...state,
      sites: {
        ...state.sites,
        [siteId]: {
          ...state.sites[siteId],
          status: 'assay_pending',
          drilledMeters: balance.worldMapSites[0].targetDepthMeters,
        },
      },
      laboratory: {
        ...state.laboratory,
        envelopesInLab: 6,
      },
      envelopeSiteQueue: Array(6).fill(siteId),
    };

    // Manual external lab submission deducts feePerBatch immediately
    const cashBefore = state.cash;
    const submitted = submitExternalLabBatch(state, budgetTier.id);
    expect(submitted.ok).toBe(true);
    expect(submitted.state.cash).toBe(cashBefore - budgetTier.feePerBatch);
    expect(submitted.state.laboratory.activeBatch).not.toBeNull();
    expect(submitted.state.laboratory.activeBatch?.count).toBe(budgetTier.batchSize);

    // Complete external lab batch -> produces Assay Report with depth, recovery%, grade (g/t)
    const afterAssay = advanceSeconds(
      submitted.state,
      budgetTier.cycleSeconds + 1,
      1,
    );
    const report = afterAssay.sites[siteId].latestAssayReport;
    expect(report).not.toBeNull();
    expect(report?.depthMeters).toBe(balance.worldMapSites[0].targetDepthMeters);
    expect(report?.recoveryPercent).toBeGreaterThanOrEqual(60);
    expect(report?.recoveryPercent).toBeLessThanOrEqual(100);
    expect(report?.gradeGt).toBeGreaterThan(0);
    expect(report?.labSource).toBe('external');
    expect(afterAssay.cash).toBeGreaterThan(submitted.state.cash);

    // Auto-pay external contract test
    const autoReady = setAutoPayExternal(
      {
        ...afterAssay,
        laboratory: { ...afterAssay.laboratory, envelopesInLab: 4 },
      },
      true,
    ).state;
    const afterAutoStart = tick(autoReady, 1, deterministicRng);
    expect(afterAutoStart.laboratory.activeBatch?.mode).toBe('external');
    expect(afterAutoStart.cash).toBe(autoReady.cash - budgetTier.feePerBatch);

    // Purchase Own Lab -> analyzes automatically for $0 fee
    const richState: GameState = {
      ...afterAssay,
      cash: balance.laboratory.ownLab.purchaseCost + 500,
      laboratory: {
        ...afterAssay.laboratory,
        envelopesInLab: 8,
        activeBatch: null,
      },
    };
    const bought = buyOwnLab(richState);
    expect(bought.ok).toBe(true);
    expect(bought.state.laboratory.ownLab.owned).toBe(true);
    expect(bought.state.cash).toBe(500);

    const ownLabStarted = tick(bought.state, 1, deterministicRng);
    expect(ownLabStarted.laboratory.activeBatch?.mode).toBe('own');
    expect(ownLabStarted.cash).toBe(500); // $0 fee deducted
  });

  it('runs full field-to-quarry flow and generates permanent passive quarry income ($/s)', () => {
    const siteCfg = balance.worldMapSites[0];
    let state = createInitialState(1_000_000);
    state = { ...state, cash: 5000 };

    // Repair workshops so pipeline runs end-to-end
    state = repairStation(state, 'coreCutting').state;
    state = repairStation(state, 'crushing').state;
    state = setAutoPayExternal(state, true).state;

    // 1. Survey Site #1
    const surveyedStart = startSurvey(state, siteCfg.id);
    expect(surveyedStart.ok).toBe(true);
    state = advanceSeconds(surveyedStart.state, siteCfg.surveySeconds + 1, 1);
    expect(state.sites[siteCfg.id].status).toBe('surveyed');

    // 2. Assign Drilling Rig and drill to target depth (60m)
    const rigged = assignRig(state, siteCfg.id);
    expect(rigged.ok).toBe(true);
    state = advanceSeconds(rigged.state, 120, 1);
    expect(state.sites[siteCfg.id].drilledMeters).toBe(siteCfg.targetDepthMeters);
    expect(state.sites[siteCfg.id].latestAssayReport).not.toBeNull();

    // 3. Convert to Gold Quarry
    const opened = openGoldQuarry(state, siteCfg.id);
    expect(opened.ok).toBe(true);
    expect(opened.state.sites[siteCfg.id].status).toBe('quarry_active');

    const baseRate = getTotalQuarryIncomePerSec(opened.state);
    expect(baseRate).toBeGreaterThan(0);

    // 4. Verify passive income accrues over 10 seconds
    const cashAfterOpen = opened.state.cash;
    const after10s = advanceSeconds(opened.state, 10, 1);
    expect(after10s.cash).toBeCloseTo(cashAfterOpen + baseRate * 10, 1);

    // 5. Verify Kontora Sales Dept live multiplier increases quarry passive $/s
    const salesReady: GameState = { ...opened.state, cash: 10000 };
    const upgradedSales = upgradeKontoraRoom(salesReady, 'sales');
    expect(upgradedSales.ok).toBe(true);
    expect(getTotalQuarryIncomePerSec(upgradedSales.state)).toBeGreaterThan(baseRate);
  });

  it('calculates offline earnings from active quarries and caps at 8 hours', () => {
    const siteId = balance.startingState.openSiteId;
    let state = createInitialState(1_000_000);
    state = {
      ...state,
      cash: 500,
      sites: {
        ...state.sites,
        [siteId]: {
          ...state.sites[siteId],
          status: 'quarry_active',
          quarryBaseIncomePerSec: 20,
        },
      },
    };

    // 2 hours offline (below 8h cap)
    const twoHours = calculateOfflineEarnings(state, 2 * 3600, 1_000_000 + 7_200_000);
    expect(twoHours.report.wasCapped).toBe(false);
    expect(twoHours.report.cappedSeconds).toBe(7200);
    expect(twoHours.report.activeQuarryCount).toBe(1);
    expect(twoHours.report.earnedCash).toBe(
      20 * 7200 * balance.meta.offlineEfficiency,
    );
    expect(twoHours.state.cash).toBe(500 + twoHours.report.earnedCash);

    // 14 hours offline -> strictly capped at 8 hours (28800s)
    const fourteenHours = calculateOfflineEarnings(
      state,
      14 * 3600,
      1_000_000 + 14 * 3_600_000,
    );
    expect(fourteenHours.report.wasCapped).toBe(true);
    expect(fourteenHours.report.cappedSeconds).toBe(8 * 3600);
    expect(fourteenHours.report.earnedCash).toBe(
      20 * 8 * 3600 * balance.meta.offlineEfficiency,
    );
  });

  it('prevents economic soft-lock via sellRawCore() and round-trips versioned saves', () => {
    let state = createInitialState(1_000_000);
    state = {
      ...state,
      cash: 10,
      warehouse: { ...state.warehouse, rawCores: 5 },
    };

    const sold = sellRawCore(state, 5);
    expect(sold.ok).toBe(true);
    expect(sold.state.warehouse.rawCores).toBe(0);
    expect(sold.state.cash).toBe(
      10 + 5 * balance.softLockProtection.emergencyRawCoreSellPrice,
    );

    // Versioned serialization round-trip
    const rawJson = serializeGameState(sold.state, 2_000_000);
    const parsed = deserializeGameState(rawJson);
    expect(parsed).not.toBeNull();
    expect(parsed?.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(parsed?.savedAtMs).toBe(2_000_000);
    expect(parsed?.state.cash).toBe(sold.state.cash);
    expect(deserializeGameState('{"invalid":true}')).toBeNull();
  });
});
