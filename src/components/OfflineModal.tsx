import { Clock, Coins, Pickaxe } from 'lucide-react';
import { useGameStore } from '@/store';
import { formatDurationUz, formatMoney, formatRate } from '@/utils/format';

export function OfflineModal() {
  const report = useGameStore((s) => s.offlineReport);
  const dismiss = useGameStore((s) => s.dismissOfflineReport);

  if (!report) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="gold-card w-full max-w-[360px] rounded-2xl p-5 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
          <Clock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-extrabold text-amber-300">
          Xush kelibsiz, Direktor!
        </h2>
        <p className="mt-1 text-xs text-slate-300">
          Siz yo'qligingizda oltin karyerlaringiz to'xtovsiz ishladi:
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-slate-700/70 bg-slate-950/70 p-3 text-left text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Oflayn vaqt:</span>
            <span className="font-bold text-slate-100">
              {formatDurationUz(report.cappedSeconds)}
              {report.wasCapped ? ' (8 soat limit)' : ''}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-slate-400">
              <Pickaxe className="h-3.5 w-3.5 text-amber-400" />
              Faol karyerlar:
            </span>
            <span className="font-bold text-white">
              {report.activeQuarryCount} ta ({formatRate(report.quarryIncomePerSec)})
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Samaradorlik:</span>
            <span className="font-bold text-emerald-400">
              {Math.round(report.efficiency * 100)}%
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 py-3 text-emerald-300">
          <Coins className="h-5 w-5" />
          <span className="text-2xl font-black">
            +{formatMoney(report.earnedCash)}
          </span>
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="mt-4 w-full rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-95"
        >
          Yig'ib olish
        </button>
      </div>
    </div>
  );
}
