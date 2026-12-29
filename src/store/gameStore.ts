import { create } from 'zustand';
import {
  assignRig,
  balance,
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

export const SAVE_STORAGE_KEY = 'oltin_imperiyasi_save_v1';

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

export interface GameStoreState {
  game: GameState;
  activeScene: SceneId;
  selectedSiteId: string | null;
  offlineReport: OfflineEarningsReport | null;
  lastError: string | null;

  // Simulation loop
  tick: (dtSeconds: number, nowMs?: number) => void;

  // Navigation
  setActiveScene: (scene: SceneId) => void;
  selectSite: (siteId: string | null) => void;
  dismissOfflineReport: () => void;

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
  selectExternalLabTier: (tierId: string) => ActionResult;
  setAutoPayExternal: (enabled: boolean) => ActionResult;
  submitExternalLabBatch: (tierId?: string) => ActionResult;
  buyOwnLab: () => ActionResult;
  upgradeOwnLab: () => ActionResult;
  openGoldQuarry: (siteId: string) => ActionResult;
  upgradeKontoraRoom: (roomId: KontoraRoomId) => ActionResult;
  sellRawCore: (amount?: number) => ActionResult;

  // Persistence
  saveToStorage: (nowMs?: number) => boolean;
  loadFromStorage: (nowMs?: number) => OfflineEarningsReport | null;
  resetGame: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const applyAction = (result: ActionResult): ActionResult => {
    if (result.ok) {
      set({ game: result.state, lastError: null });
    } else {
      set({ lastError: result.reason ?? 'action_failed' });
    }
    return result;
  };

  return {
    game: createInitialState(),
    activeScene: 'world_map',
    selectedSiteId: null,
    offlineReport: null,
    lastError: null,

    tick: (dtSeconds, nowMs = Date.now()) => {
      set((s) => ({
        game: tick(s.game, dtSeconds, Math.random, nowMs),
      }));
    },

    setActiveScene: (activeScene) => set({ activeScene }),
    selectSite: (selectedSiteId) =>
      set({
        selectedSiteId,
        activeScene: selectedSiteId ? 'field_site' : 'world_map',
      }),
    dismissOfflineReport: () => set({ offlineReport: null }),

    buySite: (siteId) => applyAction(buySite(get().game, siteId)),
    startSurvey: (siteId) => applyAction(startSurvey(get().game, siteId)),
    assignRig: (siteId) => applyAction(assignRig(get().game, siteId)),
    unassignRig: (siteId) => applyAction(unassignRig(get().game, siteId)),
    buyDrillingRig: () => applyAction(buyDrillingRig(get().game)),
    upgradeDrillingRigSpeed: () => applyAction(upgradeDrillingRigSpeed(get().game)),
    repairStation: (stationId) => applyAction(repairStation(get().game, stationId)),
    upgradeWarehouse: () => applyAction(upgradeWarehouse(get().game)),
    upgradeStation: (stationId, kind) =>
      applyAction(upgradeStation(get().game, stationId, kind)),
    selectExternalLabTier: (tierId) =>
      applyAction(selectExternalLabTier(get().game, tierId)),
    setAutoPayExternal: (enabled) =>
      applyAction(setAutoPayExternal(get().game, enabled)),
    submitExternalLabBatch: (tierId) =>
      applyAction(submitExternalLabBatch(get().game, tierId)),
    buyOwnLab: () => applyAction(buyOwnLab(get().game)),
    upgradeOwnLab: () => applyAction(upgradeOwnLab(get().game)),
    openGoldQuarry: (siteId) => applyAction(openGoldQuarry(get().game, siteId)),
    upgradeKontoraRoom: (roomId) => applyAction(upgradeKontoraRoom(get().game, roomId)),
    sellRawCore: (amount) => applyAction(sellRawCore(get().game, amount)),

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
        offlineReport: null,
        lastError: null,
      });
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
