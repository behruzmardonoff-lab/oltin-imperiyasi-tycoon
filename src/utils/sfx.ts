export type SfxKind = 'tap' | 'repair' | 'upgrade' | 'goldDiscovery';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  endFreq?: number,
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Lightweight Web Audio API synthesized SFX (zero external audio files).
 * Respects the HUD mute toggle passed via `enabled`.
 */
export function playSfx(kind: SfxKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (kind) {
      case 'tap':
        playTone(ctx, 520, 0, 0.055, 'triangle', 0.06, 360);
        break;
      case 'repair':
        // Metallic wrench clank + rising power-up chime
        playTone(ctx, 220, 0, 0.09, 'sawtooth', 0.07, 160);
        playTone(ctx, 440, 0.08, 0.12, 'triangle', 0.08, 660);
        playTone(ctx, 660, 0.18, 0.16, 'sine', 0.09, 880);
        break;
      case 'upgrade':
        // Crisp two-note emerald confirmation chime
        playTone(ctx, 523.25, 0, 0.08, 'triangle', 0.08);
        playTone(ctx, 783.99, 0.07, 0.14, 'triangle', 0.09);
        break;
      case 'goldDiscovery':
        // Sparkling gold arpeggio (C5 -> E5 -> G5 -> C6)
        playTone(ctx, 523.25, 0, 0.11, 'sine', 0.09);
        playTone(ctx, 659.25, 0.08, 0.11, 'sine', 0.09);
        playTone(ctx, 783.99, 0.16, 0.13, 'sine', 0.1);
        playTone(ctx, 1046.5, 0.24, 0.24, 'triangle', 0.11);
        break;
    }
  } catch {
    // Gracefully ignore audio errors in restricted WebViews/headless browsers
  }
}
