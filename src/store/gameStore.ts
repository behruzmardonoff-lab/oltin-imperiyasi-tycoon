import { create } from 'zustand';
import {
  assignRig,
  balance,
  boostWorkshopCycle,
  buyDrillingRig,
  buyOwnLab,
  buySite,
  calculateOfflineEarnings,
  createInitialState,
  deserializeGameState,
  openGoldQuarry,
  repairStation,
  sellRawCore,
  selectExternalLabTier,
  serializeGameState,
  setAutoPayExternal,
  startSurvey,
  submitExternalLabBatch,
  tick,
  unassignRig,
  upgradeDrillingRigSpeed,
  upgradeKontoraRoom,
  upgradeOwnLab,
  upgradeStation,
  upgradeWarehouse,
  type ActionResult,
  type GameState,
  type KontoraRoomId,
  type OfflineEarningsReport,
  type StationId,
  type StationUpgradeKind,
} from '@/core';
import type { SceneId } from '@/scenes';
import { translateErrorUz, type BuyAmountMode } from '@/utils/format';
import { emitBurst, emitFloatingText } from '@/utils/fxBus';
import { playSfx, type SfxKind } from '@/utils/sfx';

export const SAVE_STORAGE_KEY = 'oltin_imperiyasi_save_v1';

export type ActiveModal = 'none' | 'quests' | 'settings';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

let toastSeq = 1;

export interface GameStoreState {
  game: GameState;
  activeScene: SceneId;
  selectedSiteId: string | null;
  activeModal: ActiveModal;
  soundEnabled: boolean;
  boostRemainingSec: number;
  offlineReport: OfflineEarningsReport | null;
  toasts: ToastItem[];
  lastError: string | null;

  // Simulation loop
  tick: (dtSeconds: number, nowMs?: number) => void;

  // Navigation & UI
  setActiveScene: (scene: SceneId) => void;
  selectSite: (siteId: string | null) => void;
  setActiveModal: (modal: ActiveModal) => void;
  toggleSound: () => void;
  activateBoost2x: () => void;
  dismissOfflineReport: () => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: number) => void;

  // Player actions
  buySite: (siteId: string) => ActionResult;
  startSurvey: (siteId: string) => ActionResult;
  assignRig: (siteId: string) => ActionResult;
  unassignRig: (siteId: string) => ActionResult;
  buyDrillingRig: () => ActionResult;
  upgradeDrillingRigSpeed: () => ActionResult;
  repairStation: (stationId: StationId) => ActionResult;
  upgradeWarehouse: () => ActionResult;
  upgradeStation: (stationId: StationId, kind: StationUpgradeKind) => ActionResult;
  upgradeStationBulk: (
    stationId: StationId,
    kind: StationUpgradeKind,
    mode: BuyAmountMode,
  ) => number;
  selectExternalLabTier: (tierId: string) => ActionResult;
  setAutoPayExternal: (enabled: boolean) => ActionResult;
  submitExternalLabBatch: (tierId?: string) => ActionResult;
  buyOwnLab: () => ActionResult;
  upgradeOwnLab: () => ActionResult;
  openGoldQuarry: (siteId: string) => ActionResult;
  upgradeKontoraRoom: (roomId: KontoraRoomId) => ActionResult;
  sellRawCore: (amount?: number) => ActionResult;
  boostWorkshopCycle: (stationId: StationId) => boolean;

  // Persistence
  saveToStorage: (nowMs?: number) => boolean;
  loadFromStorage: (nowMs?: number) => OfflineEarningsReport | null;
  resetGame: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const pushToast = (message: string, tone: ToastItem['tone'] = 'info') => {
    const id = toastSeq++;
    set((s) => ({
      toasts: [...s.toasts.slice(-2), { id, message, tone }],
    }));
    if (typeof setTimeout !== 'undefined') {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 2800);
    }
  };

  const triggerSfx = (kind: SfxKind) => {
    playSfx(kind, get().soundEnabled);
  };

  const applyAction = (
    result: ActionResult,
    successMessage?: string,
    sfx: SfxKind = 'tap',
  ): ActionResult => {
    if (result.ok) {
      set({ game: result.state, lastError: null });
      triggerSfx(sfx);
      if (successMessage) {
        pushToast(successMessage, 'success');
      }
    } else {
      set({ lastError: result.reason ?? 'action_failed' });
      pushToast(translateErrorUz(result.reason), 'error');
    }
    return result;
  };

  return {
    game: createInitialState(),
    activeScene: 'world_map',
    selectedSiteId: null,
    activeModal: 'none',
    soundEnabled: true,
    boostRemainingSec: 0,
    offlineReport: null,
    toasts: [],
    lastError: null,

    tick: (dtSeconds, nowMs = Date.now()) => {
      const prev = get();
      const isBoosted = prev.boostRemainingSec > 0;
      const effectiveDt = isBoosted ? dtSeconds * 2 : dtSeconds;
      const nextBoost = isBoosted
        ? Math.max(0, prev.boostRemainingSec - dtSeconds)
        : 0;

      const prevReportCount = prev.game.laboratory.reportCounter;
      const nextGame = tick(prev.game, effectiveDt, Math.random, nowMs);

      set({
        game: nextGame,
        boostRemainingSec: nextBoost,
      });

      if (nextGame.laboratory.reportCounter > prevReportCount) {
        const latest = nextGame.laboratory.reports[0];
        if (latest) {
          triggerSfx('goldDiscovery');
          emitBurst('coin', 0.5, 0.45, 7, true);
          emitBurst('gold', 0.5, 0.45, 12, true);
          emitFloatingText(
            `${latest.gradeGt.toFixed(1)} g/t ★ +$${Math.round(latest.payoutUsd)}`,
            0.5,
            0.42,
            '#fde047',
            1.15,
            true,
          );
          pushToast(
            `Tahlil tayyor: ${latest.gradeGt.toFixed(2)} g/t (+$${latest.payoutUsd.toFixed(0)})`,
            'success',
          );
        }
      }
    },

    setActiveScene: (activeScene) => {
      triggerSfx('tap');
      set({ activeScene, activeModal: 'none' });
    },
    selectSite: (selectedSiteId) => {
      triggerSfx('tap');
      set({
        selectedSiteId,
        activeScene: selectedSiteId ? 'field_site' : 'world_map',
        activeModal: 'none',
      });
    },
    setActiveModal: (activeModal) => {
      triggerSfx('tap');
      set({ activeModal });
    },
    toggleSound: () =>
      set((s) => {
        const next = !s.soundEnabled;
        if (next) {
          playSfx('tap', true);
        }
        return { soundEnabled: next };
      }),
    activateBoost2x: () => {
      const current = get().boostRemainingSec;
      if (current > 0) {
        pushToast(`2x Tezlashtirish faol (${Math.ceil(current)}s qoldi)`, 'info');
        return;
      }
      set({ boostRemainingSec: 60 });
      triggerSfx('upgrade');
      pushToast('2x Tezlashtirish 60 soniyaga yoqildi!', 'success');
    },
    dismissOfflineReport: () => {
      triggerSfx('goldDiscovery');
      set({ offlineReport: null });
    },
    pushToast,
    dismissToast: (id) =>
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    buySite: (siteId) =>
      applyAction(buySite(get().game, siteId), 'Yangi hudud sotib olindi!', 'upgrade'),
    startSurvey: (siteId) =>
      applyAction(startSurvey(get().game, siteId), 'Geologik razvedka boshlandi!', 'tap'),
    assignRig: (siteId) =>
      applyAction(assignRig(get().game, siteId), "Burg'ulash uskunasi biriktirildi!", 'tap'),
    unassignRig: (siteId) =>
      applyAction(unassignRig(get().game, siteId), "Burg'ulash uskunasi bo'shatildi.", 'tap'),
    buyDrillingRig: () =>
      applyAction(buyDrillingRig(get().game), "Yangi burg'ulash uskunasi xarid qilindi!", 'upgrade'),
    upgradeDrillingRigSpeed: () =>
      applyAction(upgradeDrillingRigSpeed(get().game), "Burg'ulash tezligi oshirildi!", 'upgrade'),
    repairStation: (stationId) =>
      applyAction(
        repairStation(get().game, stationId),
        stationId === 'coreCutting'
          ? "Kern Kesish Sexi ta'mirlandi!"
          : "2-Bosqichli Maydalash Sexi ta'mirlandi!",
        'repair',
      ),
    upgradeWarehouse: () =>
      applyAction(upgradeWarehouse(get().game), "Markaziy Ombor sig'imi kengaytirildi!", 'upgrade'),
    upgradeStation: (stationId, kind) =>
      applyAction(upgradeStation(get().game, stationId, kind), 'Sex kuchaytirildi!', 'upgrade'),
    upgradeStationBulk: (stationId, kind, mode) => {
      const targetSteps = mode === 'x1' ? 1 : mode === 'x10' ? 10 : 50;
      let current = get().game;
      let bought = 0;
      let lastReason: string | undefined;

      for (let i = 0; i < targetSteps; i++) {
        const res = upgradeStation(current, stationId, kind);
        if (!res.ok) {
          lastReason = res.reason;
          break;
        }
        current = res.state;
        bought += 1;
      }

      if (bought > 0) {
        set({ game: current, lastError: null });
        triggerSfx('upgrade');
        pushToast(`+${bought} daraja kuchaytirildi!`, 'success');
      } else {
        set({ lastError: lastReason ?? 'action_failed' });
        pushToast(translateErrorUz(lastReason), 'error');
      }
      return bought;
    },
    selectExternalLabTier: (tierId) =>
      applyAction(selectExternalLabTier(get().game, tierId), undefined, 'tap'),
    setAutoPayExternal: (enabled) =>
      applyAction(setAutoPayExternal(get().game, enabled), undefined, 'tap'),
    submitExternalLabBatch: (tierId) =>
      applyAction(submitExternalLabBatch(get().game, tierId), 'Konvertlar tahlilga yuborildi!', 'tap'),
    buyOwnLab: () =>
      applyAction(buyOwnLab(get().game), 'Shaxsiy Assay Laboratoriyasi ochildi!', 'goldDiscovery'),
    upgradeOwnLab: () =>
      applyAction(upgradeOwnLab(get().game), 'Laboratoriya darajasi oshirildi!', 'upgrade'),
    openGoldQuarry: (siteId) =>
      applyAction(openGoldQuarry(get().game, siteId), 'Oltin Karyeri ishga tushdi! (+$/s)', 'goldDiscovery'),
    upgradeKontoraRoom: (roomId) =>
      applyAction(upgradeKontoraRoom(get().game, roomId), "Kontora bo'limi rivojlantirildi!", 'upgrade'),
    sellRawCore: (amount) =>
      applyAction(sellRawCore(get().game, amount), 'Xom kernlar favqulodda sotildi!', 'tap'),
    boostWorkshopCycle: (stationId) => {
      const res = boostWorkshopCycle(get().game, stationId);
      if (res.ok) {
        set({ game: res.state });
        triggerSfx('tap');
        return true;
      }
      return false;
    },

    saveToStorage: (nowMs = Date.now()) => {
      const storage = getSafeStorage();
      if (!storage) return false;
      try {
        storage.setItem(SAVE_STORAGE_KEY, serializeGameState(get().game, nowMs));
        return true;
      } catch {
        return false;
      }
    },

    loadFromStorage: (nowMs = Date.now()) => {
      const storage = getSafeStorage();
      if (!storage) return null;
      const raw = storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;

      const payload = deserializeGameState(raw);
      if (!payload) return null;

      const elapsedSeconds = Math.max(0, (nowMs - payload.savedAtMs) / 1000);
      const { state: hydratedState, report } = calculateOfflineEarnings(
        payload.state,
        elapsedSeconds,
        nowMs,
      );

      set({
        game: hydratedState,
        offlineReport: report.earnedCash > 0 ? report : null,
      });

      return report;
    },

    resetGame: () => {
      const storage = getSafeStorage();
      storage?.removeItem(SAVE_STORAGE_KEY);
      set({
        game: createInitialState(),
        activeScene: 'world_map',
        selectedSiteId: null,
        activeModal: 'none',
        boostRemainingSec: 0,
        offlineReport: null,
        lastError: null,
      });
      pushToast("O'yin boshidan boshlandi.", 'info');
    },
  };
});

let autoSaveTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Starts the 10-second periodic auto-save loop to localStorage (configured in balance.json).
 */
export function startAutoSave(): void {
  if (autoSaveTimer !== null) return;
  autoSaveTimer = setInterval(() => {
    useGameStore.getState().saveToStorage();
  }, balance.meta.autoSaveIntervalMs);
}

export function stopAutoSave(): void {
  if (autoSaveTimer !== null) {
    clearInterval(autoSaveTimer);
    autoSaveTimer = null;
  }
}
