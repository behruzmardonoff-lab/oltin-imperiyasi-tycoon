import {
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Send,
  Sparkles,
} from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import {
  balance,
  getExponentialCost,
  getExternalContractConfig,
  getOwnLabStats,
  getSiteConfig,
} from '@/core';
import { useGameStore } from '@/store';
import { formatMoney } from '@/utils/format';

export function LaboratoryScene() {
  const game = useGameStore((s) => s.game);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const selectExternalLabTier = useGameStore((s) => s.selectExternalLabTier);
  const setAutoPayExternal = useGameStore((s) => s.setAutoPayExternal);
  const submitExternalLabBatch = useGameStore((s) => s.submitExternalLabBatch);
  const buyOwnLab = useGameStore((s) => s.buyOwnLab);
  const upgradeOwnLab = useGameStore((s) => s.upgradeOwnLab);

  const lab = game.laboratory;
  const ownLabStats = getOwnLabStats(game);
  const selectedTier =
    getExternalContractConfig(lab.selectedExternalTierId) ??
    balance.laboratory.externalContracts[0];

  const batchPct = lab.activeBatch
    ? Math.min(
        100,
        Math.round((lab.activeBatch.progressSec / lab.activeBatch.cycleSec) * 100),
      )
    : 0;

  const ownLabUpgradeCost =
    lab.ownLab.owned && lab.ownLab.level < balance.laboratory.ownLab.upgrade.maxLevel
      ? getExponentialCost(
          balance.laboratory.ownLab.upgrade.baseCost,
          balance.laboratory.ownLab.upgrade.costMultiplier,
          lab.ownLab.level - 1,
        )
      : null;

  return (
    <div className="no-scrollbar flex h-full w-full flex-col gap-3 overflow-y-auto bg-slate-950 p-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveScene('world_map')}
          className="metallic-panel flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-200 active:scale-95"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
          Xarita
        </button>
        <div className="text-right">
          <h1 className="text-sm font-extrabold text-amber-300">
            2. Laboratoriya
          </h1>
          <p className="text-[10px] text-slate-400">
            {lab.ownLab.owned
              ? `Shaxsiy Assay Lab (Lv.${lab.ownLab.level})`
              : 'Tashqi Laboratoriya Shartnomalari'}
          </p>
        </div>
      </div>

      {/* Live Queue & Active Analysis Bar */}
      <div className="metallic-panel rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-sky-400" />
            <div>
              <p className="text-xs font-extrabold text-white">
                Navbatdagi konvertlar: {lab.envelopesInLab} dona
              </p>
              <p className="text-[10px] text-slate-400">
                {lab.activeBatch
                  ? `Tahlil ketmoqda (${lab.activeBatch.count} konvert)...`
                  : 'Tahlil kutish holatida'}
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-slate-800 px-2 py-1 text-xs font-black text-sky-300">
            {batchPct}%
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            style={{ width: `${batchPct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-100"
          />
        </div>
      </div>

      {/* BEFORE PURCHASE: External Lab Contracts + Prominent Golden Own Lab Card */}
      {!lab.ownLab.owned ? (
        <>
          <div className="metallic-panel rounded-2xl p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-white">
                Tashqi Shartnoma Tariflari
              </h2>
              <button
                type="button"
                onClick={() => setAutoPayExternal(!lab.autoPayExternal)}
                className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                  lab.autoPayExternal
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                Avto-to'lov: {lab.autoPayExternal ? 'YOQ' : "O'CH"}
              </button>
            </div>

            <div className="space-y-2">
              {balance.laboratory.externalContracts.map((tier) => {
                const isSelected = tier.id === selectedTier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => selectExternalLabTier(tier.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-2.5 text-left transition active:scale-[0.99] ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-slate-700/80 bg-slate-900/90'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-extrabold text-white">
                        {tier.nameUz}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-300">
                        {tier.batchSize} konvert • {tier.cycleSeconds}s • Aniqlik:{' '}
                        {Math.round(tier.accuracyRange.min * 100)}–
                        {Math.round(tier.accuracyRange.max * 100)}%
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-black text-amber-300">
                        {formatMoney(tier.feePerBatch)}
                      </p>
                      <p className="text-[9px] text-emerald-400">
                        {tier.payoutMultiplier}x to'lov
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={lab.envelopesInLab <= 0 || lab.activeBatch !== null}
              onClick={() => submitExternalLabBatch(selectedTier.id)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none active:scale-95"
            >
              <Send className="h-4 w-4" />
              Tahlilga yuborish ({formatMoney(selectedTier.feePerBatch)})
            </button>
          </div>

          {/* Prominent Golden Card to Purchase Own Assay Lab */}
          <div className="gold-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                  <Sparkles className="h-3 w-3" />
                  Bepul va avtomatik tahlil
                </span>
                <h2 className="mt-1.5 text-base font-extrabold text-white">
                  {balance.laboratory.ownLab.nameUz}
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  Tashqi shartnomalarga pul to'lashni to'xtating! O'z laboratoriyangiz
                  konvertlarni <strong className="text-emerald-300">$0</strong> ga,{' '}
                  {balance.laboratory.ownLab.baseCycleSeconds}s da va yuqori g/t aniqlikda
                  avtomatik tahlil qiladi.
                </p>
              </div>
              <img
                src={SPRITES.assayLab}
                alt="Shaxsiy Assay Laboratoriyasi"
                className="h-20 w-20 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
              />
            </div>

            <button
              type="button"
              onClick={() => buyOwnLab()}
              className="mt-3 w-full rounded-xl bg-amber-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30 active:scale-95"
            >
              Shaxsiy Lab sotib olish ({formatMoney(balance.laboratory.ownLab.purchaseCost)})
            </button>
          </div>
        </>
      ) : (
        /* AFTER PURCHASE: Automated Own Assay Lab Dashboard */
        <div className="gold-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img
                src={SPRITES.assayLab}
                alt="Shaxsiy Assay Laboratoriyasi"
                className={`h-16 w-16 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)] ${
                  lab.activeBatch ? 'sprite-work-hum' : ''
                }`}
              />
              <div>
                <p className="flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Avtomatik Assay Lab ($0 to'lov)
                </p>
                <h2 className="text-sm font-black text-white">
                  Daraja {lab.ownLab.level} / {balance.laboratory.ownLab.upgrade.maxLevel}
                </h2>
              </div>
            </div>
            <button
              type="button"
              disabled={ownLabUpgradeCost === null}
              onClick={() => upgradeOwnLab()}
              className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 disabled:bg-slate-800 disabled:text-slate-500 active:scale-95"
            >
              {ownLabUpgradeCost !== null
                ? `Kuchaytirish (${formatMoney(ownLabUpgradeCost)})`
                : 'MAX'}
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-950/75 p-2">
              <p className="text-[10px] text-slate-400">Aniqlik</p>
              <p className="text-xs font-black text-amber-300">
                {Math.round(ownLabStats.accuracyMin * 100)}–
                {Math.round(ownLabStats.accuracyMax * 100)}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/75 p-2">
              <p className="text-[10px] text-slate-400">Sikl tezligi</p>
              <p className="text-xs font-black text-emerald-400">
                {ownLabStats.cycleSeconds.toFixed(1)}s
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/75 p-2">
              <p className="text-[10px] text-slate-400">Partiya</p>
              <p className="text-xs font-black text-white">
                {ownLabStats.batchSize} konvert
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Recent g/t Assay Reports */}
      <div className="metallic-panel rounded-2xl p-3">
        <h3 className="text-xs font-extrabold text-slate-200">
          So'nggi Tahlil Hisobotlari (g/t)
        </h3>
        {lab.reports.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            Hali tahlil hisobotlari yo'q. Tayyor konvertlarni tahlilga yuboring.
          </p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {lab.reports.slice(0, 5).map((report) => {
              const siteName =
                getSiteConfig(report.siteId)?.nameUz ?? report.siteId;
              return (
                <div
                  key={report.id}
                  className="flex items-center justify-between rounded-xl bg-slate-950/80 px-2.5 py-2 text-[11px]"
                >
                  <div>
                    <p className="font-bold text-white">{siteName}</p>
                    <p className="text-[10px] text-slate-400">
                      {report.depthMeters.toFixed(0)}m • Ajratish:{' '}
                      {report.recoveryPercent.toFixed(1)}%
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-amber-300">
                      {report.gradeGt.toFixed(2)} g/t
                    </p>
                    <p className="text-[10px] font-bold text-emerald-400">
                      +{formatMoney(report.payoutUsd)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
