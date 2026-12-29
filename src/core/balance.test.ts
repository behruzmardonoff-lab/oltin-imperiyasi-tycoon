import { describe, expect, it } from 'vitest';
import { balance } from './index';

describe('balance.json foundational invariants', () => {
  it('defines the bankrupt geological company starting scenario', () => {
    expect(balance.startingState.cash).toBe(1200);
    expect(balance.startingState.drillingRigs).toBe(1);
    expect(balance.startingState.coreCuttingBroken).toBe(true);
    expect(balance.startingState.crushingBroken).toBe(true);
    expect(balance.startingState.ownsLab).toBe(false);
  });

  it('defines 6 world map sites with monotonically increasing target depths and costs', () => {
    const sites = balance.worldMapSites;
    expect(sites).toHaveLength(6);
    expect(sites[0].id).toBe(balance.startingState.openSiteId);
    expect(sites[0].startsUnlocked).toBe(true);
    expect(sites[0].purchaseCost).toBe(0);

    for (let i = 1; i < sites.length; i++) {
      expect(sites[i].startsUnlocked).toBe(false);
      expect(sites[i].purchaseCost).toBeGreaterThan(sites[i - 1].purchaseCost);
      expect(sites[i].targetDepthMeters).toBeGreaterThan(sites[i - 1].targetDepthMeters);
      expect(sites[i].baseQuarryIncomePerSec).toBeGreaterThan(
        sites[i - 1].baseQuarryIncomePerSec,
      );
    }
  });

  it('defines 3 external lab tiers and a zero-fee own assay lab', () => {
    expect(balance.laboratory.externalContracts).toHaveLength(3);
    expect(balance.laboratory.ownLab.purchaseCost).toBeGreaterThan(0);
    expect(balance.laboratory.ownLab.feePerBatch).toBe(0);
  });

  it('defines 4 Kontora rooms and soft-lock protection', () => {
    expect(Object.keys(balance.kontora.rooms).sort()).toEqual([
      'geologists',
      'logistics',
      'managers',
      'sales',
    ]);
    expect(balance.softLockProtection.emergencyRawCoreSellPrice).toBeGreaterThan(0);
    expect(balance.softLockProtection.minCashWarningThreshold).toBe(
      balance.laboratory.externalContracts[0].feePerBatch,
    );
  });
});
