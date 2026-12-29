import { balance, getTotalQuarryIncomePerSec } from './balance';
import type { GameState, OfflineEarningsReport } from './types';

/**
 * Calculates passive offline earnings from active Gold Quarries,
 * capped at balance.meta.offlineMaxHours (8 hours) and scaled by offlineEfficiency.
 * Pure TypeScript — zero DOM/React dependencies.
 */
export function calculateOfflineEarnings(
  state: GameState,
  elapsedSeconds: number,
  nowMs: number = Date.now(),
): { state: GameState; report: OfflineEarningsReport } {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  const maxSeconds = balance.meta.offlineMaxHours * 3600;
  const cappedSeconds = Math.min(safeElapsed, maxSeconds);
  const wasCapped = safeElapsed > maxSeconds;

  const activeQuarryCount = Object.values(state.sites).filter(
    (s) => s.status === 'quarry_active',
  ).length;
  const quarryIncomePerSec = getTotalQuarryIncomePerSec(state);
  const efficiency = balance.meta.offlineEfficiency;
  const earnedCash =
    Math.round(quarryIncomePerSec * cappedSeconds * efficiency * 100) / 100;

  const nextState: GameState = {
    ...state,
    cash: Math.round((state.cash + earnedCash) * 100) / 100,
    totalEarnedUsd: Math.round((state.totalEarnedUsd + earnedCash) * 100) / 100,
    lastTickAtMs: nowMs,
  };

  return {
    state: nextState,
    report: {
      elapsedSeconds: safeElapsed,
      cappedSeconds,
      wasCapped,
      efficiency,
      quarryIncomePerSec,
      earnedCash,
      activeQuarryCount,
    },
  };
}
