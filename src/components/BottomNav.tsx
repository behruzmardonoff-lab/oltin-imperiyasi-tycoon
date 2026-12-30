import { Building2, Factory, FlaskConical, Map, Zap } from 'lucide-react';
import { useGameStore } from '@/store';

interface BottomNavProps {
  onQuickJump: (scene: 'world_map' | 'processing_base' | 'laboratory' | 'kontora') => void;
}

export function BottomNav({ onQuickJump }: BottomNavProps) {
  const activeScene = useGameStore((s) => s.activeScene);
  const boostRemainingSec = useGameStore((s) => s.boostRemainingSec);
  const game = useGameStore((s) => s.game);
  const activateBoost2x = useGameStore((s) => s.activateBoost2x);

  const baseNeedsRepair = game.coreCutting.broken || game.crushing.broken;

  return (
    <nav className="pointer-events-auto z-30 shrink-0 px-2 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
      <div className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-700/70 bg-slate-950/80 p-1 shadow-xl backdrop-blur-md">
        {/* Xarita */}
        <button
          type="button"
          onClick={() => onQuickJump('world_map')}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition active:scale-95 ${
            activeScene === 'world_map'
              ? 'border border-amber-400/70 bg-amber-500/25 text-amber-300'
              : 'text-slate-300 hover:bg-slate-800/70'
          }`}
        >
          <Map className="h-3.5 w-3.5" />
          <span>Xarita</span>
        </button>

        {/* 1. Baza */}
        <button
          type="button"
          onClick={() => onQuickJump('processing_base')}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition active:scale-95 ${
            activeScene === 'processing_base'
              ? 'border border-amber-400/70 bg-amber-500/25 text-amber-300'
              : 'text-slate-300 hover:bg-slate-800/70'
          }`}
        >
          <Factory className="h-3.5 w-3.5" />
          <span>1. Baza</span>
          {baseNeedsRepair && (
            <span className="absolute top-1 right-1.5 h-2 w-2 rounded-full bg-orange-500" />
          )}
        </button>

        {/* 2. Lab */}
        <button
          type="button"
          onClick={() => onQuickJump('laboratory')}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition active:scale-95 ${
            activeScene === 'laboratory'
              ? 'border border-sky-400/70 bg-sky-500/25 text-sky-300'
              : 'text-slate-300 hover:bg-slate-800/70'
          }`}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          <span>2. Lab</span>
          {game.laboratory.envelopesInLab > 0 && (
            <span className="absolute top-0.5 right-1 rounded-full bg-amber-400 px-1 text-[8px] font-black text-slate-950">
              {game.laboratory.envelopesInLab}
            </span>
          )}
        </button>

        {/* 3. Kontora */}
        <button
          type="button"
          onClick={() => onQuickJump('kontora')}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition active:scale-95 ${
            activeScene === 'kontora'
              ? 'border border-emerald-400/70 bg-emerald-500/25 text-emerald-300'
              : 'text-slate-300 hover:bg-slate-800/70'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>3. Kontora</span>
        </button>

        {/* 2x Boost */}
        <button
          type="button"
          onClick={activateBoost2x}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition active:scale-95 ${
            boostRemainingSec > 0
              ? 'border border-emerald-400/70 bg-emerald-500/25 text-emerald-300'
              : 'border border-amber-500/45 bg-amber-500/20 text-amber-300'
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          <span>
            {boostRemainingSec > 0 ? `${Math.ceil(boostRemainingSec)}s` : '2x Boost'}
          </span>
        </button>
      </div>
    </nav>
  );
}
