import {
  AlertTriangle,
  Award,
  ChevronRight,
  ClipboardList,
  Coins,
  Gem,
  Settings,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getTotalQuarryIncomePerSec, isSoftLockWarningActive } from '@/core';
import { useGameStore } from '@/store';
import {
  computePlayerLevel,
  formatGoldKg,
  formatMoney,
  formatRate,
} from '@/utils/format';
import { getActiveQuest } from '@/utils/quests';

export function TopHud() {
  const game = useGameStore((s) => s.game);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const boostRemainingSec = useGameStore((s) => s.boostRemainingSec);
  const activeModal = useGameStore((s) => s.activeModal);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const selectSite = useGameStore((s) => s.selectSite);
  const sellRawCore = useGameStore((s) => s.sellRawCore);

  const level = computePlayerLevel(game);
  const passiveRate = getTotalQuarryIncomePerSec(game) * (boostRemainingSec > 0 ? 2 : 1);
  const activeQuest = getActiveQuest(game);
  const softLock = isSoftLockWarningActive(game);

  const handleQuestClick = () => {
    if (activeQuest.targetSiteId) {
      selectSite(activeQuest.targetSiteId);
    } else {
      setActiveScene(activeQuest.targetScene);
    }
  };

  return (
    <header className="pointer-events-auto z-30 shrink-0 px-2 pt-2 pb-1">
      {/* Sleek Floating Translucent Stats Row */}
      <div className="flex items-center justify-between gap-1">
        {/* Level */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-700/60 bg-slate-950/75 px-2 py-1 backdrop-blur-md">
          <Award className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-[11px] font-black text-white">Lv.{level}</span>
        </div>

        {/* Gold (kg) */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-700/60 bg-slate-950/75 px-2 py-1 backdrop-blur-md">
          <Gem className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="text-[11px] font-bold text-amber-300">
            {formatGoldKg(game.totalEarnedUsd)}
          </span>
        </div>

        {/* Cash + Passive Income */}
        <div
          data-hud-cash
          className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-700/60 bg-slate-950/75 px-2 py-1 backdrop-blur-md"
        >
          <Coins className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <div className="flex items-baseline gap-1 leading-none">
            <span className="text-xs font-black tracking-tight text-white">
              {formatMoney(game.cash)}
            </span>
            <span className="text-[9px] font-bold text-emerald-400">
              {formatRate(passiveRate)}
            </span>
            {boostRemainingSec > 0 && (
              <span className="inline-flex items-center rounded bg-amber-500/30 px-1 text-[8px] font-black text-amber-300">
                <Zap className="h-2 w-2" />
                2x
              </span>
            )}
          </div>
        </div>

        {/* Quests, Sound, Settings compact buttons */}
        <button
          type="button"
          onClick={() => setActiveModal(activeModal === 'quests' ? 'none' : 'quests')}
          aria-label="Vazifalar"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-950/75 text-amber-300 backdrop-blur-md active:scale-95"
        >
          <ClipboardList className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundEnabled ? "Ovozni o'chirish" : 'Ovozni yoqish'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-950/75 text-slate-300 backdrop-blur-md active:scale-95"
        >
          {soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5 text-amber-400" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 text-slate-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveModal(activeModal === 'settings' ? 'none' : 'settings')}
          aria-label="Sozlamalar"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-950/75 text-slate-300 backdrop-blur-md active:scale-95"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Ultra-slim Quest Strip */}
      <button
        type="button"
        onClick={handleQuestClick}
        className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-slate-950/70 px-2.5 py-1 text-left backdrop-blur-md transition active:scale-[0.99]"
      >
        <p className="truncate text-[10px] font-bold text-amber-200">
          ★ {activeQuest.titleUz}
        </p>
        <span className="flex shrink-0 items-center text-[10px] font-bold text-amber-300">
          O'tish
          <ChevronRight className="h-3 w-3" />
        </span>
      </button>

      {/* Soft-lock Emergency Banner */}
      {softLock && (
        <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-orange-500/60 bg-orange-950/85 px-2.5 py-1 backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-orange-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-orange-400" />
            <span>Mablag' kam! Xom kernni soting:</span>
          </div>
          <button
            type="button"
            onClick={() => sellRawCore()}
            className="shrink-0 rounded-md bg-orange-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 active:scale-95"
          >
            Sotish
          </button>
        </div>
      )}
    </header>
  );
}
