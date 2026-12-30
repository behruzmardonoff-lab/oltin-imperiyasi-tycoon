import { useEffect, useRef, type MouseEvent } from 'react';
import {
  ArrowLeft,
  Compass,
  Drill,
  FileBarChart2,
  Lock,
  Minus,
  Pickaxe,
  Plus,
  Sparkles,
} from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import {
  balance,
  getAvailableRigCount,
  getDrillingSpeedMetersPerSec,
  getExponentialCost,
  getSiteConfig,
  getSiteQuarryIncomePerSec,
} from '@/core';
import { useGameStore } from '@/store';
import { formatMoney, formatRate } from '@/utils/format';
import { emitBurst, emitFloatingText, emitGoldenFlash } from '@/utils/fxBus';

export function FieldSiteScene() {
  const game = useGameStore((s) => s.game);
  const selectedSiteId = useGameStore((s) => s.selectedSiteId);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const buySite = useGameStore((s) => s.buySite);
  const startSurvey = useGameStore((s) => s.startSurvey);
  const assignRig = useGameStore((s) => s.assignRig);
  const unassignRig = useGameStore((s) => s.unassignRig);
  const buyDrillingRig = useGameStore((s) => s.buyDrillingRig);
  const upgradeDrillingRigSpeed = useGameStore((s) => s.upgradeDrillingRigSpeed);
  const openGoldQuarry = useGameStore((s) => s.openGoldQuarry);

  const rigSpriteRef = useRef<HTMLDivElement | null>(null);
  const prevCoresRef = useRef<number>(0);
  const prevCompletedRef = useRef<boolean>(false);

  const siteId = selectedSiteId ?? balance.startingState.openSiteId;
  const siteCfg = getSiteConfig(siteId) ?? balance.worldMapSites[0];
  const site = game.sites[siteCfg.id];

  const isActivelyDrilling =
    Boolean(site) && site.status === 'drilling' && site.assignedRigCount > 0;
  const isDepthComplete =
    Boolean(site) && site.drilledMeters >= siteCfg.targetDepthMeters;

  // Continuous dirt/rock & water mist particles while drilling rig piston runs
  useEffect(() => {
    if (!isActivelyDrilling) return;
    const timer = setInterval(() => {
      const box = rigSpriteRef.current?.getBoundingClientRect();
      if (!box) return;
      const cx = box.left + box.width * 0.5;
      const cy = box.top + box.height * 0.78;
      emitBurst('dust', cx, cy, 4);
      emitBurst('mist', cx, cy - 4, 2);
    }, 340);
    return () => clearInterval(timer);
  }, [isActivelyDrilling]);

  // Emit +1 kern floating text when a new raw core is produced at this site
  useEffect(() => {
    if (!site) return;
    if (site.rawCoresAtSite > prevCoresRef.current) {
      const box = rigSpriteRef.current?.getBoundingClientRect();
      if (box) {
        emitFloatingText(
          '+1 kern',
          box.left + box.width * 0.5,
          box.top + 6,
          '#fbbf24',
          1,
        );
      }
    }
    prevCoresRef.current = site.rawCoresAtSite;
  }, [site?.rawCoresAtSite, site]);

  // Golden flash burst when drilling reaches targetDepthMeters
  useEffect(() => {
    if (isDepthComplete && !prevCompletedRef.current) {
      emitGoldenFlash();
      const box = rigSpriteRef.current?.getBoundingClientRect();
      if (box) {
        const cx = box.left + box.width * 0.5;
        const cy = box.top + box.height * 0.5;
        emitBurst('gold', cx, cy, 18);
        emitFloatingText('Chuqurlik 100% ★', cx, cy - 12, '#fde047', 1.15);
      }
    }
    prevCompletedRef.current = isDepthComplete;
  }, [isDepthComplete]);

  if (!site) return null;

  const availableRigs = getAvailableRigCount(game);
  const drillSpeed = getDrillingSpeedMetersPerSec(game);
  const depthPct = Math.min(
    100,
    Math.round((site.drilledMeters / siteCfg.targetDepthMeters) * 100),
  );
  const surveyPct = Math.min(
    100,
    Math.round((site.surveyProgressSec / siteCfg.surveySeconds) * 100),
  );

  const nextRigCost =
    game.rigs.totalOwned < balance.drillingRigs.maxCount
      ? balance.drillingRigs.purchaseCosts[game.rigs.totalOwned]
      : null;

  const rigSpeedUpgradeCost =
    game.rigs.speedLevel < balance.drillingRigs.speedUpgrade.maxLevel
      ? getExponentialCost(
          balance.drillingRigs.speedUpgrade.baseCost,
          balance.drillingRigs.speedUpgrade.costMultiplier,
          game.rigs.speedLevel,
        )
      : null;

  const canOpenQuarry =
    site.status !== 'quarry_active' &&
    site.drilledMeters >= siteCfg.targetDepthMeters &&
    site.latestAssayReport !== null;

  const quarryIncome = getSiteQuarryIncomePerSec(game, siteCfg.id);

  const handleOpenQuarry = (e: MouseEvent) => {
    const res = openGoldQuarry(siteCfg.id);
    if (res.ok) {
      emitGoldenFlash();
      emitBurst('gold', e.clientX, e.clientY, 20);
      emitBurst('coin', e.clientX, e.clientY, 8);
      emitFloatingText('KARER OCHILDI! ★', e.clientX, e.clientY - 18, '#fde047', 1.25);
    }
  };

  return (
    <div className="no-scrollbar flex h-full w-full flex-col gap-3 overflow-y-auto bg-slate-950 p-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveScene('world_map')}
          className="metallic-panel flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-200 active:scale-95"
        >
          <ArrowLeft className="h-4 w-4 text-amber-400" />
          Xarita
        </button>
        <div className="text-right">
          <h1 className="text-base font-extrabold text-amber-300">
            {siteCfg.nameUz}
          </h1>
          <p className="text-[11px] text-slate-400">{siteCfg.regionUz}</p>
        </div>
      </div>

      {/* Site Hero Card with 2.5D Isometric Sprite & Live Piston Drill */}
      <div className="gold-card rounded-2xl p-3.5">
        <div className="flex items-center gap-3">
          <div
            ref={rigSpriteRef}
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-amber-500/30 bg-slate-950/60 p-1.5"
          >
            <img
              src={
                site.status === 'quarry_active'
                  ? SPRITES.goldQuarry
                  : SPRITES.drillingRig
              }
              alt={siteCfg.nameUz}
              className={`h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)] ${
                site.status === 'locked'
                  ? 'sprite-broken'
                  : isActivelyDrilling
                    ? 'piston-drill'
                    : ''
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
              Maqsadli chuqurlik
            </p>
            <p className="text-lg font-black text-white">
              {site.drilledMeters.toFixed(1)}m / {siteCfg.targetDepthMeters}m
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-amber-300">
              Kutilayotgan: {siteCfg.gradeRangeGt.min}–{siteCfg.gradeRangeGt.max} g/t
            </p>
          </div>
        </div>

        {site.isRichVein && (
          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200">
            <Sparkles className="h-3 w-3 text-amber-400" />
            Boy tomir aniqlandi! (1.45x g/t)
          </div>
        )}

        {/* Depth Progress Bar */}
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-[10px] font-semibold text-slate-300">
            <span>Burg'ulash jarayoni</span>
            <span>{depthPct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              style={{ width: `${depthPct}%` }}
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-150"
            />
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-300">
          <span>Uchastkadagi xom kernlar:</span>
          <span className="font-bold text-amber-300">
            {site.rawCoresAtSite} quti
          </span>
        </div>
      </div>

      {/* State 1: Locked -> Buy Site */}
      {site.status === 'locked' && (
        <div className="metallic-panel rounded-2xl p-4 text-center">
          <Lock className="mx-auto h-7 w-7 text-slate-400" />
          <h2 className="mt-2 text-sm font-extrabold text-white">
            Ushbu hudud hali qulflangan
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Geologik qidiruv litsenziyasini sotib oling va yangi oltin konini oching.
          </p>
          <button
            type="button"
            onClick={() => buySite(siteCfg.id)}
            className="mt-3 w-full rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-95"
          >
            Hududni sotib olish ({formatMoney(siteCfg.purchaseCost)})
          </button>
        </div>
      )}

      {/* State 2: Purchased -> Run Survey */}
      {site.status === 'purchased' && (
        <div className="metallic-panel rounded-2xl p-4">
          <div className="flex items-center gap-2 text-sky-300">
            <Compass className="h-5 w-5" />
            <h2 className="text-sm font-extrabold">Geologik razvedka</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Burg'ulashni boshlashdan oldin geologlar qatlamni skanerlashi kerak (
            {siteCfg.surveySeconds}s).
          </p>
          <button
            type="button"
            onClick={() => startSurvey(siteCfg.id)}
            className="mt-3 w-full rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 active:scale-95"
          >
            Razvedkani boshlash ({formatMoney(siteCfg.surveyCost)})
          </button>
        </div>
      )}

      {/* State 3: Surveying */}
      {site.status === 'surveying' && (
        <div className="metallic-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span className="flex items-center gap-1.5">
              <Compass className="h-4 w-4 animate-spin" />
              Geologik razvedka ketmoqda...
            </span>
            <span>{surveyPct}%</span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              style={{ width: `${surveyPct}%` }}
              className="h-full rounded-full bg-amber-400 transition-all duration-150"
            />
          </div>
        </div>
      )}

      {/* State 4: Surveyed / Drilling -> Rig Assignment & Fleet Upgrades */}
      {(site.status === 'surveyed' || site.status === 'drilling') && (
        <div className="metallic-panel rounded-2xl p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Drill className="h-5 w-5 text-amber-400" />
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  Burg'ulash uskunalari
                </h2>
                <p className="text-[11px] text-slate-400">
                  Tezlik: {(drillSpeed * Math.max(1, site.assignedRigCount)).toFixed(2)} m/s • Bo'sh: {availableRigs}/{game.rigs.totalOwned}
                </p>
              </div>
            </div>
            <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-black text-amber-300">
              {site.assignedRigCount} ta faol
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={site.assignedRigCount <= 0}
              onClick={() => unassignRig(siteCfg.id)}
              className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800/90 py-2.5 text-xs font-bold text-slate-200 disabled:opacity-40 active:scale-95"
            >
              <Minus className="h-4 w-4" />
              Bo'shatish
            </button>
            <button
              type="button"
              disabled={availableRigs <= 0}
              onClick={() => assignRig(siteCfg.id)}
              className="flex items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-40 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Uskuna biriktirish
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2.5">
            <button
              type="button"
              disabled={nextRigCost === null}
              onClick={() => buyDrillingRig()}
              className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-2 py-2 text-[11px] font-bold text-amber-200 disabled:opacity-40 active:scale-95"
            >
              {nextRigCost !== null
                ? `+1 Uskuna (${formatMoney(nextRigCost)})`
                : 'Maks. uskuna'}
            </button>
            <button
              type="button"
              disabled={rigSpeedUpgradeCost === null}
              onClick={() => upgradeDrillingRigSpeed()}
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2 py-2 text-[11px] font-bold text-emerald-200 disabled:opacity-40 active:scale-95"
            >
              {rigSpeedUpgradeCost !== null
                ? `Tezlik Lv.${game.rigs.speedLevel + 1} (${formatMoney(rigSpeedUpgradeCost)})`
                : 'Tezlik MAX'}
            </button>
          </div>
        </div>
      )}

      {/* Gold Reserve Assay Report Card */}
      <div className="metallic-panel rounded-2xl p-3.5">
        <div className="flex items-center gap-2 text-amber-300">
          <FileBarChart2 className="h-4 w-4" />
          <h2 className="text-sm font-extrabold">Oltin zaxirasi hisoboti (g/t)</h2>
        </div>

        {site.latestAssayReport ? (
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/90 p-2">
              <p className="text-[10px] text-slate-400">Oltin tarkibi</p>
              <p className="text-sm font-black text-amber-300">
                {site.latestAssayReport.gradeGt.toFixed(2)} g/t
              </p>
            </div>
            <div className="rounded-xl bg-slate-900/90 p-2">
              <p className="text-[10px] text-slate-400">Ajratib olish</p>
              <p className="text-sm font-black text-emerald-400">
                {site.latestAssayReport.recoveryPercent.toFixed(1)}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-900/90 p-2">
              <p className="text-[10px] text-slate-400">Chuqurlik</p>
              <p className="text-sm font-black text-white">
                {site.latestAssayReport.depthMeters.toFixed(0)}m
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400">
            Hali tahlil hisoboti yo'q. Kernlarni Bazada qayta ishlab, Laboratoriyaga yuboring.
          </p>
        )}
      </div>

      {/* Quarry Conversion / Active Quarry Card */}
      {site.status === 'quarry_active' ? (
        <div className="gold-card rounded-2xl p-4 text-center">
          <Pickaxe className="mx-auto h-7 w-7 text-amber-400" />
          <h2 className="mt-1 text-base font-extrabold text-amber-300">
            Oltin Karyeri Faol!
          </h2>
          <p className="mt-1 text-2xl font-black text-emerald-400">
            {formatRate(quarryIncome)}
          </p>
          <p className="mt-1 text-[11px] text-slate-300">
            Doimiy passiv daromad (oflayn rejimda ham 8 soatgacha ishlaydi).
          </p>
        </div>
      ) : (
        site.status !== 'locked' && (
          <div className="metallic-panel rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">Oltin Karyerini ochish</span>
              <span className="font-bold text-emerald-400">
                ~{formatRate(siteCfg.baseQuarryIncomePerSec)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Talab: {siteCfg.targetDepthMeters}m burg'ulash + Laboratoriya g/t hisoboti.
            </p>
            <button
              type="button"
              disabled={!canOpenQuarry}
              onClick={handleOpenQuarry}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none active:scale-95"
            >
              <Pickaxe className="h-4 w-4" />
              Karer ochish ({formatMoney(siteCfg.quarryOpenCost)})
            </button>
          </div>
        )
      )}
    </div>
  );
}
