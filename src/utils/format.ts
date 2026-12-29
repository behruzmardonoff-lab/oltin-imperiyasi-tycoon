import { balance, getExponentialCost, type GameState, type StationId, type StationUpgradeKind } from '@/core';

export function formatMoney(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 10_000) {
    return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }
  if (abs >= 1_000) {
    return `${sign}$${(abs / 1_000).toFixed(2)}K`;
  }
  if (abs >= 100) {
    return `${sign}$${Math.round(abs)}`;
  }
  return `${sign}$${abs.toFixed(abs % 1 === 0 ? 0 : 1)}`;
}

export function formatRate(amountPerSec: number): string {
  if (amountPerSec <= 0) return '+$0/s';
  return `+${formatMoney(amountPerSec)}/s`;
}

export function formatGoldKg(totalEarnedUsd: number): string {
  const grams = totalEarnedUsd / balance.meta.goldSpotPricePerGram;
  const kg = grams / 1000;
  if (kg >= 100) return `${kg.toFixed(1)} kg`;
  if (kg >= 1) return `${kg.toFixed(2)} kg`;
  return `${kg.toFixed(3)} kg`;
}

export function formatDurationUz(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return `${hours} soat ${mins} daq`;
  }
  if (mins > 0) {
    return `${mins} daq ${secs} son`;
  }
  return `${secs} son`;
}

export function computePlayerLevel(state: GameState): number {
  let points = 0;
  if (!state.coreCutting.broken) points += 2;
  if (!state.crushing.broken) points += 2;
  if (state.laboratory.ownLab.owned) points += 4 + state.laboratory.ownLab.level;
  points += state.warehouse.level - 1;
  points +=
    state.coreCutting.upgrades.speedLevel +
    state.coreCutting.upgrades.capacityLevel +
    state.coreCutting.upgrades.qualityLevel;
  points +=
    state.crushing.upgrades.speedLevel +
    state.crushing.upgrades.capacityLevel +
    state.crushing.upgrades.qualityLevel;
  points +=
    state.kontora.geologistsLevel -
    1 +
    state.kontora.managersLevel +
    state.kontora.salesLevel +
    state.kontora.logisticsLevel;

  for (const site of Object.values(state.sites)) {
    if (site.status !== 'locked') points += 1;
    if (site.status === 'quarry_active') points += 3;
  }

  return 1 + Math.floor(points / 3);
}

export type BuyAmountMode = 'x1' | 'x10' | 'max';

export function previewStationUpgradeBulk(
  state: GameState,
  stationId: StationId,
  kind: StationUpgradeKind,
  mode: BuyAmountMode,
): { count: number; totalCost: number; isMaxed: boolean } {
  const cfg = balance.stations[stationId].upgrades[kind];
  const field = `${kind}Level` as const;
  const startLevel = state[stationId].upgrades[field];
  if (startLevel >= cfg.maxLevel) {
    return { count: 0, totalCost: 0, isMaxed: true };
  }

  const maxSteps =
    mode === 'x1'
      ? 1
      : mode === 'x10'
        ? Math.min(10, cfg.maxLevel - startLevel)
        : cfg.maxLevel - startLevel;

  let count = 0;
  let totalCost = 0;
  for (let i = 0; i < maxSteps; i++) {
    const stepCost = getExponentialCost(cfg.baseCost, cfg.costMultiplier, startLevel + i);
    if (mode === 'max') {
      if (totalCost + stepCost <= state.cash) {
        totalCost += stepCost;
        count += 1;
      } else {
        break;
      }
    } else {
      totalCost += stepCost;
      count += 1;
    }
  }

  // For 'max' mode when player cannot afford even 1 level, show cost of next 1 level
  if (mode === 'max' && count === 0) {
    const nextOne = getExponentialCost(cfg.baseCost, cfg.costMultiplier, startLevel);
    return { count: 1, totalCost: nextOne, isMaxed: false };
  }

  return { count, totalCost, isMaxed: false };
}

const ERROR_MESSAGES_UZ: Record<string, string> = {
  insufficient_cash: "Mablag' yetarli emas!",
  no_available_rigs: "Bo'sh burg'ulash uskunasi yo'q!",
  station_is_broken: "Avval ushbu sexni ta'mirlang!",
  station_already_repaired: "Sex allaqachon ta'mirlangan.",
  max_level_reached: 'Maksimal darajaga yetildi!',
  no_envelopes_in_lab: "Laboratoriyada konvertlar yo'q!",
  lab_busy: 'Laboratoriya hozir band!',
  drilling_incomplete: "Burg'ulash hali tugallanmagan!",
  assay_report_required: 'Avval laboratoriya tahlil hisoboti kerak!',
  no_raw_cores_available: "Sotish uchun xom kern mavjud emas!",
  site_not_ready_for_drilling: 'Avval geologik razvedkani tugating!',
};

export function translateErrorUz(reason?: string): string {
  if (!reason) return "Amalni bajarib bo'lmadi.";
  return ERROR_MESSAGES_UZ[reason] ?? "Amalni bajarib bo'lmadi.";
}
