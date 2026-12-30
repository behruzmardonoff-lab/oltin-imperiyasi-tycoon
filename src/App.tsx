import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { balance } from '@/core';
import { startAutoSave, stopAutoSave, useGameStore } from '@/store';
import { World3DCanvas } from '@/three/World3DCanvas';
import type { BaseSubStation, InteractTarget } from '@/three/worldLayout';
import { TopHud } from '@/components/TopHud';
import { BottomNav } from '@/components/BottomNav';
import { WorldBottomSheet } from '@/components/WorldBottomSheet';
import { OfflineModal } from '@/components/OfflineModal';
import { GameModals } from '@/components/GameModals';
import { ToastContainer } from '@/components/ToastContainer';
import { FxCanvas } from '@/components/FxCanvas';

export function App() {
  const activeScene = useGameStore((s) => s.activeScene);
  const selectedSiteId = useGameStore((s) => s.selectedSiteId);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const selectSite = useGameStore((s) => s.selectSite);
  const tick = useGameStore((s) => s.tick);
  const loadFromStorage = useGameStore((s) => s.loadFromStorage);
  const saveToStorage = useGameStore((s) => s.saveToStorage);

  const [baseSub, setBaseSub] = useState<BaseSubStation>('coreCutting');
  const [focusSeq, setFocusSeq] = useState(0);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: '#060b16' }).catch(() => {});
    }

    loadFromStorage();
    startAutoSave();

    const tickMs = balance.meta.tickIntervalMs;
    const dtSeconds = tickMs / 1000;
    const timer = setInterval(() => {
      tick(dtSeconds);
    }, tickMs);

    const handleBeforeUnload = () => {
      saveToStorage();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(timer);
      stopAutoSave();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [loadFromStorage, saveToStorage, tick]);

  const handleSelect3DTarget = useCallback(
    (target: InteractTarget) => {
      if (target.kind === 'site') {
        selectSite(target.siteId);
      } else if (target.kind === 'base') {
        if (target.sub) {
          setBaseSub(target.sub);
        }
        setActiveScene('processing_base');
      } else if (target.kind === 'lab') {
        setActiveScene('laboratory');
      } else if (target.kind === 'kontora') {
        setActiveScene('kontora');
      }
      setFocusSeq((n) => n + 1);
    },
    [selectSite, setActiveScene],
  );

  const handleQuickJump = useCallback(
    (scene: 'world_map' | 'processing_base' | 'laboratory' | 'kontora') => {
      if (scene === 'world_map') {
        selectSite(null);
      } else {
        if (scene === 'processing_base') {
          const st = useGameStore.getState().game;
          setBaseSub(
            st.coreCutting.broken
              ? 'coreCutting'
              : st.crushing.broken
                ? 'crushing'
                : 'warehouse',
          );
        }
        setActiveScene(scene);
      }
      setFocusSeq((n) => n + 1);
    },
    [selectSite, setActiveScene],
  );

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-sky-200 select-none">
      {/* Full-Screen Live 60 FPS 3D Low-Poly World */}
      <div className="absolute inset-0">
        <World3DCanvas
          onSelectTarget={handleSelect3DTarget}
          onBaseSubSelect={setBaseSub}
          focusRequest={{
            scene: activeScene,
            siteId: selectedSiteId,
            seq: focusSeq,
          }}
        />
      </div>

      {/* Sleek Floating HUD Overlay (70%+ of screen stays open 3D world) */}
      <div className="pointer-events-none relative z-10 mx-auto flex h-full w-full max-w-[480px] flex-col justify-between">
        <TopHud />

        <div className="flex flex-col">
          <WorldBottomSheet
            baseSub={baseSub}
            onBaseSubChange={setBaseSub}
            onClose={() => handleQuickJump('world_map')}
          />
          <BottomNav onQuickJump={handleQuickJump} />
        </div>
      </div>

      <FxCanvas showClouds={false} />
      <ToastContainer />
      <GameModals />
      <OfflineModal />
    </div>
  );
}
