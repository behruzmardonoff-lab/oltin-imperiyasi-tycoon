import { create } from 'zustand';
import { balance } from '@/core';
import type { SceneId } from '@/scenes';

interface BootstrapGameStore {
  cash: number;
  activeScene: SceneId;
  setActiveScene: (scene: SceneId) => void;
}

/**
 * Minimal Zustand store shell wrapping src/core/.
 * Full simulation state and actions will be connected in the core engine milestone.
 */
export const useGameStore = create<BootstrapGameStore>((set) => ({
  cash: balance.startingState.cash,
  activeScene: 'world_map',
  setActiveScene: (activeScene) => set({ activeScene }),
}));
