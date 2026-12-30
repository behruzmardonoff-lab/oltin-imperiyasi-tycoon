import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { balance } from '@/core';
import { startAutoSave, stopAutoSave, useGameStore } from '@/store';
import {
  FieldSiteScene,
  KontoraScene,
  LaboratoryScene,
  ProcessingBaseScene,
  WorldMapScene,
} from '@/scenes';
import { TopHud } from '@/components/TopHud';
import { BottomNav } from '@/components/BottomNav';
import { OfflineModal } from '@/components/OfflineModal';
import { GameModals } from '@/components/GameModals';
import { ToastContainer } from '@/components/ToastContainer';
import { FxCanvas } from '@/components/FxCanvas';

export function App() {
  const activeScene = useGameStore((s) => s.activeScene);
  const tick = useGameStore((s) => s.tick);
  const loadFromStorage = useGameStore((s) => s.loadFromStorage);
  const saveToStorage = useGameStore((s) => s.saveToStorage);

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

  const renderScene = () => {
    switch (activeScene) {
      case 'field_site':
        return <FieldSiteScene />;
      case 'processing_base':
        return <ProcessingBaseScene />;
      case 'laboratory':
        return <LaboratoryScene />;
      case 'kontora':
        return <KontoraScene />;
      case 'world_map':
      default:
        return <WorldMapScene />;
    }
  };

  return (
    <div className="flex h-dvh w-full items-center justify-center bg-[#040812]">
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden border-x border-slate-800/80 bg-slate-950 shadow-2xl">
        <TopHud />
        <main className="relative min-h-0 flex-1 overflow-hidden">
          {renderScene()}
        </main>
        <BottomNav />
        <FxCanvas
          showClouds={
            activeScene === 'world_map' || activeScene === 'processing_base'
          }
        />
        <ToastContainer />
        <GameModals />
        <OfflineModal />
      </div>
    </div>
  );
}
