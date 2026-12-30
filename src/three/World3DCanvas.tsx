import { useEffect, useRef, useState } from 'react';
import { Lock, Pickaxe, Wrench } from 'lucide-react';
import { balance, getSiteQuarryIncomePerSec } from '@/core';
import { useGameStore } from '@/store';
import { formatRate } from '@/utils/format';
import { WorldScene, type ProjectedLabel } from './WorldScene';
import type { BaseSubStation, InteractTarget } from './worldLayout';

interface World3DCanvasProps {
  onSelectTarget: (target: InteractTarget) => void;
  focusRequest: {
    scene: 'world_map' | 'field_site' | 'processing_base' | 'laboratory' | 'kontora';
    siteId?: string | null;
    seq: number;
  };
  onBaseSubSelect?: (sub: BaseSubStation) => void;
}

export function World3DCanvas({
  onSelectTarget,
  focusRequest,
  onBaseSubSelect,
}: World3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const labelElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const onSelectRef = useRef(onSelectTarget);
  const onBaseSubRef = useRef(onBaseSubSelect);
  const [webglError, setWebglError] = useState<string | null>(null);

  onSelectRef.current = onSelectTarget;
  onBaseSubRef.current = onBaseSubSelect;

  const game = useGameStore((s) => s.game);
  const boostRemainingSec = useGameStore((s) => s.boostRemainingSec);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let world: WorldScene | null = null;
    try {
      world = new WorldScene(
        el,
        () => useGameStore.getState().game,
        (target) => {
          if (target.kind === 'base' && target.sub && onBaseSubRef.current) {
            onBaseSubRef.current(target.sub);
          }
          onSelectRef.current(target);
        },
        (labels: ProjectedLabel[]) => {
          for (const lbl of labels) {
            const btn = labelElsRef.current.get(lbl.id);
            if (!btn) continue;
            if (!lbl.visible) {
              btn.style.opacity = '0';
              btn.style.pointerEvents = 'none';
            } else {
              btn.style.opacity = '1';
              btn.style.pointerEvents = 'auto';
              btn.style.transform = `translate3d(${lbl.x.toFixed(1)}px, ${lbl.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        },
      );
      sceneRef.current = world;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL initialization failed');
      return;
    }

    const observer = new ResizeObserver(() => {
      world?.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      world?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Trigger smooth 3D camera fly-to whenever navigation/selection changes
  useEffect(() => {
    sceneRef.current?.focusScene(focusRequest.scene, focusRequest.siteId);
  }, [focusRequest.scene, focusRequest.siteId, focusRequest.seq]);

  const registerLabelEl = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) {
      labelElsRef.current.set(id, el);
    } else {
      labelElsRef.current.delete(id);
    }
  };

  const baseNeedsRepair = game.coreCutting.broken || game.crushing.broken;

  return (
    <div className="relative h-full w-full overflow-hidden bg-sky-200">
      {/* Live 60 FPS Three.js WebGL Viewport */}
      <div ref={containerRef} className="h-full w-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 p-6 text-center">
          <div className="rounded-2xl border border-amber-500/40 bg-slate-900 p-4 text-xs text-slate-200">
            <p className="font-bold text-amber-300">3D WebGL yuklanmadi</p>
            <p className="mt-1 text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* Lightweight 3D-Projected Floating World Badges (non-obtrusive, tap-friendly) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* 6 Field Sites */}
        {balance.worldMapSites.map((cfg) => {
          const st = game.sites[cfg.id];
          if (!st) return null;
          const isQuarry = st.status === 'quarry_active';
          const isLocked = st.status === 'locked';
          const isDrilling = st.status === 'drilling' && st.assignedRigCount > 0;
          const quarryRate =
            getSiteQuarryIncomePerSec(game, cfg.id) * (boostRemainingSec > 0 ? 2 : 1);

          return (
            <button
              key={cfg.id}
              ref={registerLabelEl(cfg.id)}
              type="button"
              onClick={() => onSelectTarget({ kind: 'site', siteId: cfg.id })}
              style={{ opacity: 0 }}
              className={`absolute top-0 left-0 flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-extrabold shadow-md backdrop-blur-sm transition-colors active:scale-95 ${
                isQuarry
                  ? 'border-amber-300/90 bg-amber-950/80 text-amber-200'
                  : isDrilling
                    ? 'border-emerald-400/80 bg-slate-950/80 text-emerald-300'
                    : isLocked
                      ? 'border-slate-500/70 bg-slate-950/75 text-slate-300'
                      : 'border-sky-400/80 bg-slate-950/80 text-sky-200'
              }`}
            >
              {isLocked && <Lock className="h-2.5 w-2.5 text-slate-400" />}
              {isQuarry && <Pickaxe className="h-2.5 w-2.5 text-amber-400" />}
              <span>{cfg.nameUz}</span>
              {isQuarry && (
                <span className="ml-0.5 text-[9px] text-emerald-300">
                  {formatRate(quarryRate)}
                </span>
              )}
              {isDrilling && (
                <span className="ml-0.5 text-[9px] text-amber-300">
                  {Math.min(100, Math.round((st.drilledMeters / cfg.targetDepthMeters) * 100))}%
                </span>
              )}
            </button>
          );
        })}

        {/* City Hub 1: Processing Base */}
        <button
          ref={registerLabelEl('hub_base')}
          type="button"
          onClick={() => onSelectTarget({ kind: 'base' })}
          style={{ opacity: 0 }}
          className={`absolute top-0 left-0 flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold shadow-md backdrop-blur-sm active:scale-95 ${
            baseNeedsRepair
              ? 'repair-glow border-orange-300 bg-orange-500/95 text-slate-950'
              : 'border-amber-400/80 bg-slate-950/80 text-amber-200'
          }`}
        >
          {baseNeedsRepair && <Wrench className="h-2.5 w-2.5" />}
          <span>1. Baza</span>
        </button>

        {/* City Hub 2: Assay Lab */}
        <button
          ref={registerLabelEl('hub_lab')}
          type="button"
          onClick={() => onSelectTarget({ kind: 'lab' })}
          style={{ opacity: 0 }}
          className="absolute top-0 left-0 flex items-center gap-1 whitespace-nowrap rounded-full border border-sky-400/80 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-200 shadow-md backdrop-blur-sm active:scale-95"
        >
          <span>2. Lab</span>
          {game.laboratory.envelopesInLab > 0 && (
            <span className="rounded-full bg-amber-400 px-1 text-[9px] font-black text-slate-950">
              {game.laboratory.envelopesInLab}
            </span>
          )}
        </button>

        {/* City Hub 3: Kontora HQ */}
        <button
          ref={registerLabelEl('hub_kontora')}
          type="button"
          onClick={() => onSelectTarget({ kind: 'kontora' })}
          style={{ opacity: 0 }}
          className="absolute top-0 left-0 flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-400/80 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200 shadow-md backdrop-blur-sm active:scale-95"
        >
          <span>3. Kontora</span>
        </button>
      </div>
    </div>
  );
}
