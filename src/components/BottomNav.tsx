import { ClipboardList, Map, Settings, Zap } from 'lucide-react';
import { useGameStore } from '@/store';
import { getStoryQuests } from '@/utils/quests';

export function BottomNav() {
  const activeScene = useGameStore((s) => s.activeScene);
  const activeModal = useGameStore((s) => s.activeModal);
  const boostRemainingSec = useGameStore((s) => s.boostRemainingSec);
  const game = useGameStore((s) => s.game);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const activateBoost2x = useGameStore((s) => s.activateBoost2x);

  const quests = getStoryQuests(game);
  const completedCount = quests.filter((q) => q.completed).length;

  return (
    <nav className="z-30 shrink-0 border-t border-slate-700/80 bg-slate-950/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md">
      <div className="grid grid-cols-4 gap-1.5">
        {/* Xarita */}
        <button
          type="button"
          onClick={() => setActiveScene('world_map')}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition active:scale-95 ${
            activeScene === 'world_map' && activeModal === 'none'
              ? 'border border-amber-500/60 bg-amber-500/20 text-amber-300'
              : 'border border-slate-800 bg-slate-900/90 text-slate-300'
          }`}
        >
          <Map className="h-4 w-4" />
          <span>Xarita</span>
        </button>

        {/* Vazifalar */}
        <button
          type="button"
          onClick={() =>
            setActiveModal(activeModal === 'quests' ? 'none' : 'quests')
          }
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition active:scale-95 ${
            activeModal === 'quests'
              ? 'border border-amber-500/60 bg-amber-500/20 text-amber-300'
              : 'border border-slate-800 bg-slate-900/90 text-slate-300'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Vazifalar</span>
          <span className="absolute top-1 right-1.5 rounded-full bg-slate-800 px-1 text-[9px] font-bold text-amber-400">
            {completedCount}/{quests.length}
          </span>
        </button>

        {/* 2x Boost */}
        <button
          type="button"
          onClick={activateBoost2x}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition active:scale-95 ${
            boostRemainingSec > 0
              ? 'border border-emerald-400/70 bg-emerald-500/25 text-emerald-300'
              : 'border border-amber-500/50 bg-gradient-to-b from-amber-500/25 to-amber-600/15 text-amber-300'
          }`}
        >
          <Zap className="h-4 w-4" />
          <span>
            {boostRemainingSec > 0
              ? `2x (${Math.ceil(boostRemainingSec)}s)`
              : '2x Boost'}
          </span>
        </button>

        {/* Sozlamalar */}
        <button
          type="button"
          onClick={() =>
            setActiveModal(activeModal === 'settings' ? 'none' : 'settings')
          }
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition active:scale-95 ${
            activeModal === 'settings'
              ? 'border border-amber-500/60 bg-amber-500/20 text-amber-300'
              : 'border border-slate-800 bg-slate-900/90 text-slate-300'
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>Sozlamalar</span>
        </button>
      </div>
    </nav>
  );
}
