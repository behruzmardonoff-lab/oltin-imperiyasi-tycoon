import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Package,
  RotateCcw,
  Save,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { balance } from '@/core';
import { useGameStore } from '@/store';
import { getStoryQuests } from '@/utils/quests';

export function GameModals() {
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const game = useGameStore((s) => s.game);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const saveToStorage = useGameStore((s) => s.saveToStorage);
  const pushToast = useGameStore((s) => s.pushToast);
  const resetGame = useGameStore((s) => s.resetGame);
  const sellRawCore = useGameStore((s) => s.sellRawCore);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const selectSite = useGameStore((s) => s.selectSite);

  const [confirmReset, setConfirmReset] = useState(false);

  if (activeModal === 'none') return null;

  if (activeModal === 'quests') {
    const quests = getStoryQuests(game);
    return (
      <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/75 p-3 pb-20 backdrop-blur-sm">
        <div className="metallic-panel flex max-h-[75dvh] w-full max-w-[406px] flex-col rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-amber-300">
                Boshlang'ich Vazifalar
              </h2>
              <p className="text-[11px] text-slate-400">
                Bankrot kompaniyani Oltin Imperiyasiga aylantiring
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="rounded-lg bg-slate-800 p-1.5 text-slate-300 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="no-scrollbar space-y-2 overflow-y-auto pr-0.5">
            {quests.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  if (q.targetSiteId) {
                    selectSite(q.targetSiteId);
                  } else {
                    setActiveScene(q.targetScene);
                  }
                }}
                className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition active:scale-[0.99] ${
                  q.completed
                    ? 'border-emerald-500/35 bg-emerald-950/30'
                    : 'border-slate-700/80 bg-slate-900/90'
                }`}
              >
                {q.completed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-xs font-bold ${
                      q.completed
                        ? 'text-emerald-300 line-through'
                        : 'text-slate-100'
                    }`}
                  >
                    {q.titleUz}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">{q.hintUz}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Settings Modal
  const totalRawCores =
    game.warehouse.rawCores +
    Object.values(game.sites).reduce((s, site) => s + site.rawCoresAtSite, 0);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/75 p-3 pb-20 backdrop-blur-sm">
      <div className="metallic-panel w-full max-w-[406px] rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-amber-300">Sozlamalar</h2>
          <button
            type="button"
            onClick={() => {
              setConfirmReset(false);
              setActiveModal('none');
            }}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {/* Sound */}
          <button
            type="button"
            onClick={toggleSound}
            className="flex w-full items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-3 text-xs font-bold text-slate-100 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-amber-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" />
              )}
              Ovoz effektlari
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] ${
                soundEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {soundEnabled ? 'Yoqilgan' : "O'chirilgan"}
            </span>
          </button>

          {/* Manual Save */}
          <button
            type="button"
            onClick={() => {
              const saved = saveToStorage();
              pushToast(
                saved ? "O'yin saqlandi!" : "Saqlashda xatolik yuz berdi.",
                saved ? 'success' : 'error',
              );
            }}
            className="flex w-full items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-3 text-xs font-bold text-slate-100 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <Save className="h-4 w-4 text-emerald-400" />
              Hozir saqlash (Avto: 10s)
            </span>
            <span className="text-[10px] text-slate-400">localStorage</span>
          </button>

          {/* Emergency Raw Core Sell */}
          <button
            type="button"
            disabled={totalRawCores === 0}
            onClick={() => sellRawCore()}
            className="flex w-full items-center justify-between rounded-xl border border-orange-500/40 bg-orange-950/30 px-3.5 py-3 text-xs font-bold text-orange-200 disabled:opacity-45 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <Package className="h-4 w-4 text-orange-400" />
              Favqulodda xom kern sotish ({totalRawCores} dona)
            </span>
            <span className="text-[10px] text-orange-300">
              ${balance.softLockProtection.emergencyRawCoreSellPrice}/dona
            </span>
          </button>

          {/* Reset Game */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-950/30 px-3.5 py-3 text-xs font-bold text-red-300 active:scale-[0.99]"
            >
              <RotateCcw className="h-4 w-4" />
              O'yinni boshidan boshlash
            </button>
          ) : (
            <div className="rounded-xl border border-red-500/60 bg-red-950/50 p-3 text-center">
              <p className="text-xs font-bold text-red-200">
                Barcha yutuqlar o'chiriladi. Tasdiqlaysizmi?
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg bg-slate-800 py-2 text-xs font-bold text-slate-200"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    resetGame();
                  }}
                  className="rounded-lg bg-red-600 py-2 text-xs font-bold text-white"
                >
                  Ha, boshlash
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
