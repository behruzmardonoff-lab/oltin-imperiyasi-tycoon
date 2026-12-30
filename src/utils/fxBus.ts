export type ParticleKind = 'spark' | 'mist' | 'dust' | 'gold' | 'coin';

export interface ParticleBurstEvent {
  type: 'burst';
  kind: ParticleKind;
  /** Viewport clientX or container-relative X (when relative=true) */
  x: number;
  /** Viewport clientY or container-relative Y (when relative=true) */
  y: number;
  count?: number;
  relative?: boolean;
}

export interface FloatingTextEvent {
  type: 'text';
  x: number;
  y: number;
  text: string;
  color?: string;
  scale?: number;
  relative?: boolean;
}

export interface ScreenFlashEvent {
  type: 'flash';
  color?: string;
}

export type FxEvent = ParticleBurstEvent | FloatingTextEvent | ScreenFlashEvent;

type FxListener = (event: FxEvent) => void;

const listeners = new Set<FxListener>();

export function subscribeFx(listener: FxListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitFx(event: FxEvent): void {
  for (const listener of listeners) {
    listener(event);
  }
}

export function emitBurst(
  kind: ParticleKind,
  x: number,
  y: number,
  count: number = 10,
  relative: boolean = false,
): void {
  emitFx({ type: 'burst', kind, x, y, count, relative });
}

export function emitFloatingText(
  text: string,
  x: number,
  y: number,
  color: string = '#fbbf24',
  scale: number = 1,
  relative: boolean = false,
): void {
  emitFx({ type: 'text', text, x, y, color, scale, relative });
}

export function emitGoldenFlash(): void {
  emitFx({ type: 'flash', color: 'rgba(251, 191, 36, 0.32)' });
}
