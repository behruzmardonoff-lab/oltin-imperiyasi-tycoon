import {
  AlertTriangle,
  Award,
  ChevronRight,
  Coins,
  Gem,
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
  const toggleSound = useGameStore((s) => s.toggleSound);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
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
    <header className="z-30 shrink-0 border-b border-slate-700/70 bg-slate-950/95 px-2.5 pt-2 pb-1.5 backdrop-blur-md">
      {/* Top Stats Row */}
      <div className="flex items-center justify-between gap-1.5">
        {/* Level Badge */}
        <div className="metallic-panel flex items-center gap-1.5 rounded-xl px-2 py-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
            <Award className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400">
              Daraja
            </p>
            <p className="text-xs font-extrabold text-white">{level}</p>
          </div>
        </div>

        {/* Gold (kg) */}
        <div className="metallic-panel flex items-center gap-1.5 rounded-xl px-2 py-1">
          <Gem className="h-4 w-4 shrink-0 text-amber-400" />
          <div className="leading-tight">
            <p className="text-[9px] font-medium uppercase tracking-wider text-slate-400">
              Oltin
            </p>
            <p className="text-xs font-bold text-amber-300">
              {formatGoldKg(game.totalEarnedUsd)}
            </p>
          </div>
        </div>

        {/* Cash + Passive Income */}
        <div
          data-hud-cash
          className="metallic-panel flex flex-1 items-center justify-between gap-1 rounded-xl px-2.5 py-1"
        >
          <div className="flex items-center gap-1.5">
            <Coins className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="leading-tight">
              <p className="text-sm font-black tracking-tight text-white">
                {formatMoney(game.cash)}
              </p>
              <p className="flex items-center gap-0.5 text-[10px] font-semibold text-emerald-400">
                {formatRate(passiveRate)}
                {boostRemainingSec > 0 && (
                  <span className="ml-1 inline-flex items-center rounded bg-amber-500/25 px-1 text-[9px] font-bold text-amber-300">
                    <Zap className="mr-0.5 h-2.5 w-2.5" />
                    2x
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Sound Toggle */}
        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundEnabled ? "Ovozni o'chirish" : 'Ovozni yoqish'}
          className="metallic-panel flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 active:scale-95"
        >
          {soundEnabled ? (
            <Volume2 className="h-4 w-4 text-amber-400" />
          ) : (
            <VolumeX className="h-4 w-4 text-slate-500" />
          )}
        </button>
      </div>

      {/* Slim Storyline Quest Banner */}
      <button
        type="button"
        onClick={handleQuestClick}
        className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-gradient-to-r from-amber-500/15 via-slate-900/90 to-slate-900/90 px-2.5 py-1.5 text-left transition active:scale-[0.99]"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold text-amber-300">
            {activeQuest.titleUz}
          </p>
        </div>
        <span className="flex shrink-0 items-center text-[10px] font-semibold text-amber-200/80">
          O'tish
          <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </button>

      {/* Soft-lock Emergency Banner (when cash too low for external lab) */}
      {softLock && (
        <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-orange-500/60 bg-orange-950/70 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-orange-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-orange-400" />
            <span>Mablag' kam! Xom kernni favqulodda soting:</span>
          </div>
          <button
            type="button"
            onClick={() => sellRawCore()}
            className="shrink-0 rounded-md bg-orange-500 px-2 py-1 text-[10px] font-bold text-slate-950 active:scale-95"
          >
            Sotish
          </button>
        </div>
      )}
    </header>
  );
}
