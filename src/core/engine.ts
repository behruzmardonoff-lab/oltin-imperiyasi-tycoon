import {
  balance,
  getCoreCuttingStats,
  getCrushingStats,
  getDrillingSpeedMetersPerSec,
  getExternalContractConfig,
  getKontoraMultipliers,
  getOwnLabStats,
  getSiteConfig,
  getSiteQuarryIncomePerSec,
  getWarehouseFreeSlots,
} from './balance';
import type {
  AssayReport,
  FieldSiteState,
  GameState,
  RngFn,
  TruckState,
} from './types';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolveBatchSiteId(
  queue: string[],
  count: number,
  sites: Record<string, FieldSiteState>,
): string | null {
  let chosen: string | null = null;
  for (let i = 0; i < count && queue.length > 0; i++) {
    const id = queue.shift();
    if (id && !chosen) {
      chosen = id;
    }
  }
  if (chosen && sites[chosen]) {
    return chosen;
  }
  const fallback = Object.values(sites).find(
    (s) => s.status === 'assay_pending' || s.status === 'drilling' || s.drilledMeters > 0,
  );
  return fallback?.id ?? balance.startingState.openSiteId;
}

/**
 * Pure 7-stage simulation tick for Oltin Imperiyasi:
 * 1. Field Site: Survey -> Drilling (0m..targetDepth) -> Raw Cores
 * 2. Logistics: Trucks transport Raw Cores (Field -> Base) & Envelopes (Base -> Lab)
 * 3. Central Warehouse: Strict capacity bottleneck
 * 4. Core Cutting Workshop (active only when repaired)
 * 5. 2-Stage Crushing — Stage 1: Jaw Crusher (active only when repaired)
 * 6. 2-Stage Crushing — Stage 2: Fine Pulverizer & Enveloping (active only when repaired)
 * 7. Laboratory (External Contract / Own Assay Lab) -> Assay Report + Payout + Quarry Passive Income
 */
export function tick(
  state: GameState,
  dtSeconds: number,
  rng: RngFn = Math.random,
  nowMs: number = state.lastTickAtMs + Math.round(dtSeconds * 1000),
): GameState {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return state;
  }

  // Shallow-deep clone mutable slices for pure immutable return
  const sites: Record<string, FieldSiteState> = {};
  for (const [id, site] of Object.entries(state.sites)) {
    sites[id] = { ...site };
  }
  const warehouse = { ...state.warehouse };
  const coreCutting = {
    ...state.coreCutting,
    upgrades: { ...state.coreCutting.upgrades },
  };
  const crushing = {
    ...state.crushing,
    upgrades: { ...state.crushing.upgrades },
  };
  const laboratory = {
    ...state.laboratory,
    ownLab: { ...state.laboratory.ownLab },
    activeBatch: state.laboratory.activeBatch
      ? { ...state.laboratory.activeBatch }
      : null,
    reports: [...state.laboratory.reports],
  };
  const kontora = { ...state.kontora };
  const trucks: TruckState[] = state.trucks.map((t) => ({ ...t }));
  const envelopeSiteQueue = [...state.envelopeSiteQueue];

  let cash = state.cash;
  let totalEarnedUsd = state.totalEarnedUsd;

  // Update Sales Dept periodic contract bonus timer
  if (kontora.salesLevel > 0) {
    const interval = balance.kontora.rooms.sales.contractBonusIntervalSeconds;
    kontora.salesBonusTimerSec += dtSeconds;
    if (kontora.salesBonusTimerSec >= interval) {
      kontora.salesBonusTimerSec -= interval;
      kontora.salesBonusActive = !kontora.salesBonusActive;
    }
  }

  const nextDraft: GameState = {
    ...state,
    cash,
    totalEarnedUsd,
    elapsedSeconds: state.elapsedSeconds + dtSeconds,
    lastTickAtMs: nowMs,
    sites,
    warehouse,
    coreCutting,
    crushing,
    laboratory,
    kontora,
    trucks,
    envelopeSiteQueue,
  };

  const kontoraMult = getKontoraMultipliers(nextDraft);
  const drillingSpeed = getDrillingSpeedMetersPerSec(nextDraft);
  const cuttingStats = getCoreCuttingStats(nextDraft);
  const crushingStats = getCrushingStats(nextDraft);
  const ownLabStats = getOwnLabStats(nextDraft);

  // ---------------------------------------------------------------------------
  // STAGE 1: Field Site — Survey & Drilling -> Raw Cores
  // ---------------------------------------------------------------------------
  for (const siteCfg of balance.worldMapSites) {
    const site = sites[siteCfg.id];
    if (!site) continue;

    if (site.status === 'surveying') {
      site.surveyProgressSec += dtSeconds * kontoraMult.surveySpeedMultiplier;
      if (site.surveyProgressSec >= siteCfg.surveySeconds) {
        site.surveyProgressSec = siteCfg.surveySeconds;
        site.status = 'surveyed';
        site.isRichVein = rng() < kontoraMult.richVeinChance;
      }
    } else if (site.status === 'drilling' && site.assignedRigCount > 0) {
      const remaining = Math.max(0, siteCfg.targetDepthMeters - site.drilledMeters);
      const drilledNow = Math.min(
        remaining,
        site.assignedRigCount * drillingSpeed * dtSeconds,
      );
      site.drilledMeters = round2(site.drilledMeters + drilledNow);
      site.unyieldedMeters += drilledNow;

      const yieldStep = balance.drillingRigs.coreYieldPerMeters;
      if (site.unyieldedMeters >= yieldStep) {
        const produced = Math.floor(site.unyieldedMeters / yieldStep);
        site.unyieldedMeters -= produced * yieldStep;
        site.rawCoresAtSite += produced;
      }

      if (site.drilledMeters >= siteCfg.targetDepthMeters) {
        site.drilledMeters = siteCfg.targetDepthMeters;
        site.assignedRigCount = 0;
        site.status = 'assay_pending';
      }
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 2: Logistics — Ensure truck fleet count & transport Field -> Base -> Lab
  // ---------------------------------------------------------------------------
  while (trucks.length < kontoraMult.truckCount) {
    trucks.push({
      id: `truck_${trucks.length + 1}`,
      route: 'idle',
      siteId: null,
      progress: 0,
      returning: false,
      cargoType: 'none',
      cargoAmount: 0,
    });
  }

  const baseToLabDistance = Math.max(
    40,
    balance.worldMapSites[0].truckRouteDistance * 0.6,
  );

  for (const truck of trucks) {
    if (truck.route === 'idle') {
      // Priority 1: Pick up raw cores from field site if Warehouse has free capacity
      const freeSlots = getWarehouseFreeSlots(warehouse);
      let bestSite: FieldSiteState | null = null;
      if (freeSlots > 0) {
        for (const site of Object.values(sites)) {
          if (
            site.rawCoresAtSite > 0 &&
            (!bestSite || site.rawCoresAtSite > bestSite.rawCoresAtSite)
          ) {
            bestSite = site;
          }
        }
      }

      if (bestSite && freeSlots > 0) {
        const load = Math.min(
          kontoraMult.truckCapacity,
          bestSite.rawCoresAtSite,
          freeSlots,
        );
        if (load > 0) {
          bestSite.rawCoresAtSite -= load;
          truck.route = 'field_to_base';
          truck.siteId = bestSite.id;
          truck.progress = 0;
          truck.returning = false;
          truck.cargoType = 'raw_cores';
          truck.cargoAmount = load;
          continue;
        }
      }

      // Priority 2: Deliver finished envelopes from Base Warehouse to Laboratory
      if (warehouse.envelopes > 0) {
        const load = Math.min(kontoraMult.truckCapacity, warehouse.envelopes);
        warehouse.envelopes -= load;
        truck.route = 'base_to_lab';
        truck.siteId = null;
        truck.progress = 0;
        truck.returning = false;
        truck.cargoType = 'envelopes';
        truck.cargoAmount = load;
      }
      continue;
    }

    // Advance active truck along route
    const routeDistance =
      truck.route === 'field_to_base' && truck.siteId
        ? (getSiteConfig(truck.siteId)?.truckRouteDistance ?? 100)
        : baseToLabDistance;
    truck.progress = Math.min(
      1,
      truck.progress + (kontoraMult.truckSpeed / routeDistance) * dtSeconds,
    );

    if (!truck.returning && truck.progress >= 1) {
      if (truck.cargoType === 'raw_cores') {
        // STAGE 3: Warehouse capacity bottleneck enforced on unload
        const freeSlots = getWarehouseFreeSlots(warehouse);
        const delivered = Math.min(truck.cargoAmount, freeSlots);
        if (delivered > 0) {
          warehouse.rawCores += delivered;
          truck.cargoAmount -= delivered;
          if (truck.siteId) {
            for (let i = 0; i < delivered; i++) {
              envelopeSiteQueue.push(truck.siteId);
            }
          }
        }
        if (truck.cargoAmount === 0) {
          truck.returning = true;
          truck.progress = 0;
          truck.cargoType = 'none';
        }
      } else if (truck.cargoType === 'envelopes') {
        laboratory.envelopesInLab += truck.cargoAmount;
        truck.cargoAmount = 0;
        truck.returning = true;
        truck.progress = 0;
        truck.cargoType = 'none';
      }
    } else if (truck.returning && truck.progress >= 1) {
      truck.route = 'idle';
      truck.siteId = null;
      truck.progress = 0;
      truck.returning = false;
      truck.cargoType = 'none';
      truck.cargoAmount = 0;
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 4: Processing Base — Core Cutting Workshop (only when repaired)
  // ---------------------------------------------------------------------------
  if (!coreCutting.broken) {
    if (coreCutting.activeBatch === 0 && warehouse.rawCores > 0) {
      const batch = Math.min(cuttingStats.batchSize, warehouse.rawCores);
      warehouse.rawCores -= batch;
      coreCutting.activeBatch = batch;
      coreCutting.progressSec = 0;
    }

    if (coreCutting.activeBatch > 0) {
      coreCutting.progressSec += dtSeconds;
      if (coreCutting.progressSec >= cuttingStats.cycleSeconds) {
        warehouse.cutCores += coreCutting.activeBatch;
        coreCutting.activeBatch = 0;
        coreCutting.progressSec = 0;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 5 & 6: 2-Stage Crushing Workshop (Jaw Crusher -> Fine Pulverizer)
  // ---------------------------------------------------------------------------
  if (!crushing.broken) {
    // Stage 5: Stage 1 Jaw Crusher
    if (crushing.jawActiveBatch === 0 && warehouse.cutCores > 0) {
      const batch = Math.min(crushingStats.batchSize, warehouse.cutCores);
      warehouse.cutCores -= batch;
      crushing.jawActiveBatch = batch;
      crushing.jawProgressSec = 0;
    }

    if (crushing.jawActiveBatch > 0) {
      crushing.jawProgressSec += dtSeconds;
      if (crushing.jawProgressSec >= crushingStats.jawCycleSeconds) {
        warehouse.jawCrushedCores += crushing.jawActiveBatch;
        crushing.jawActiveBatch = 0;
        crushing.jawProgressSec = 0;
      }
    }

    // Stage 6: Stage 2 Fine Pulverizer & Enveloping
    if (crushing.pulverizerActiveBatch === 0 && warehouse.jawCrushedCores > 0) {
      const batch = Math.min(crushingStats.batchSize, warehouse.jawCrushedCores);
      warehouse.jawCrushedCores -= batch;
      crushing.pulverizerActiveBatch = batch;
      crushing.pulverizerProgressSec = 0;
    }

    if (crushing.pulverizerActiveBatch > 0) {
      crushing.pulverizerProgressSec += dtSeconds;
      if (crushing.pulverizerProgressSec >= crushingStats.pulverizerCycleSeconds) {
        warehouse.envelopes += crushing.pulverizerActiveBatch;
        crushing.pulverizerActiveBatch = 0;
        crushing.pulverizerProgressSec = 0;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 7: Laboratory — External Contract or Own Assay Lab
  // ---------------------------------------------------------------------------
  if (laboratory.activeBatch === null && laboratory.envelopesInLab > 0) {
    if (laboratory.ownLab.owned) {
      const count = Math.min(ownLabStats.batchSize, laboratory.envelopesInLab);
      const siteId = resolveBatchSiteId(envelopeSiteQueue, count, sites);
      laboratory.envelopesInLab -= count;
      laboratory.activeBatch = {
        count,
        progressSec: 0,
        cycleSec: ownLabStats.cycleSeconds,
        mode: 'own',
        siteId,
      };
    } else if (laboratory.autoPayExternal || kontoraMult.automation.autoLabSubmit) {
      const tier = getExternalContractConfig(laboratory.selectedExternalTierId);
      if (tier && cash >= tier.feePerBatch) {
        cash = round2(cash - tier.feePerBatch);
        const count = Math.min(tier.batchSize, laboratory.envelopesInLab);
        const siteId = resolveBatchSiteId(envelopeSiteQueue, count, sites);
        laboratory.envelopesInLab -= count;
        laboratory.activeBatch = {
          count,
          progressSec: 0,
          cycleSec: tier.cycleSeconds,
          mode: 'external',
          tierId: tier.id,
          siteId,
        };
      }
    }
  }

  if (laboratory.activeBatch !== null) {
    laboratory.activeBatch.progressSec += dtSeconds;
    if (laboratory.activeBatch.progressSec >= laboratory.activeBatch.cycleSec) {
      const batch = laboratory.activeBatch;
      const targetSiteId = batch.siteId ?? balance.startingState.openSiteId;
      const targetSite = sites[targetSiteId];
      const siteCfg = getSiteConfig(targetSiteId) ?? balance.worldMapSites[0];

      let accMin = ownLabStats.accuracyMin;
      let accMax = ownLabStats.accuracyMax;
      let payoutMult = 1.25;

      if (batch.mode === 'external') {
        const tier =
          getExternalContractConfig(
            batch.tierId ?? laboratory.selectedExternalTierId,
          ) ?? balance.laboratory.externalContracts[0];
        accMin = tier.accuracyRange.min;
        accMax = tier.accuracyRange.max;
        payoutMult = tier.payoutMultiplier;
      }

      const accuracyRoll = accMin + rng() * (accMax - accMin);
      const qualityMult =
        (cuttingStats.qualityMultiplier + crushingStats.qualityMultiplier) / 2;

      const baseGrade =
        siteCfg.gradeRangeGt.min +
        rng() * (siteCfg.gradeRangeGt.max - siteCfg.gradeRangeGt.min);
      const veinBoost = targetSite?.isRichVein ? kontoraMult.richVeinMultiplier : 1;
      const gradeGt = round2(baseGrade * veinBoost * accuracyRoll);

      const recoveryPercent = round2(
        clamp(accuracyRoll * qualityMult * 88, 60, 99.9),
      );

      const payoutUsd = round2(
        balance.formulas.baseEnvelopeValueUsd *
          gradeGt *
          qualityMult *
          payoutMult *
          kontoraMult.salesPriceMultiplier *
          batch.count,
      );

      cash = round2(cash + payoutUsd);
      totalEarnedUsd = round2(totalEarnedUsd + payoutUsd);
      laboratory.reportCounter += 1;

      const report: AssayReport = {
        id: `assay_${laboratory.reportCounter}`,
        siteId: siteCfg.id,
        depthMeters: targetSite ? targetSite.drilledMeters : siteCfg.targetDepthMeters,
        recoveryPercent,
        gradeGt,
        isRichVein: targetSite?.isRichVein ?? false,
        payoutUsd,
        labSource: batch.mode,
        contractTierId: batch.tierId,
        timestampMs: nowMs,
      };

      if (targetSite) {
        targetSite.assayCount += batch.count;
        targetSite.latestAssayReport = report;
        targetSite.discoveredGradeGt =
          targetSite.discoveredGradeGt === null
            ? gradeGt
            : round2((targetSite.discoveredGradeGt + gradeGt) / 2);
      }

      laboratory.reports = [report, ...laboratory.reports].slice(0, 25);
      laboratory.activeBatch = null;
    }
  }

  // ---------------------------------------------------------------------------
  // PASSIVE INCOME: Active Gold Quarries ($/s)
  // ---------------------------------------------------------------------------
  nextDraft.cash = cash;
  nextDraft.totalEarnedUsd = totalEarnedUsd;

  let quarryEarned = 0;
  for (const siteId of Object.keys(sites)) {
    const incomePerSec = getSiteQuarryIncomePerSec(nextDraft, siteId);
    if (incomePerSec > 0) {
      quarryEarned += incomePerSec * dtSeconds;
    }
  }

  if (quarryEarned > 0) {
    nextDraft.cash = round2(nextDraft.cash + quarryEarned);
    nextDraft.totalEarnedUsd = round2(nextDraft.totalEarnedUsd + quarryEarned);
  }

  return nextDraft;
}
