import { useEffect, useRef } from 'react';
import { subscribeFx, type FxEvent, type ParticleKind } from '@/utils/fxBus';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  age: number;
  life: number;
  color: string;
  // Quadratic Bezier arc fields for flying gold coins
  startX?: number;
  startY?: number;
  ctrlX?: number;
  ctrlY?: number;
  targetX?: number;
  targetY?: number;
  spinPhase?: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  age: number;
  life: number;
}

interface CloudShadow {
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  vy: number;
  alpha: number;
}

interface FxCanvasProps {
  /** Enables ambient drifting cloud shadows on outdoor scenes (map / base yard). */
  showClouds?: boolean;
}

const MAX_PARTICLES = 240;

export function FxCanvas({ showClouds = false }: FxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showCloudsRef = useRef(showClouds);
  showCloudsRef.current = showClouds;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 390;
    let height = 844;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) {
      ro.observe(canvas.parentElement);
    }

    const particles: Particle[] = [];
    const texts: FloatingText[] = [];
    let flashAlpha = 0;
    let flashColor = 'rgba(251, 191, 36, 0.32)';

    const clouds: CloudShadow[] = [
      { x: 40, y: 180, rx: 115, ry: 48, vx: 11, vy: 2.5, alpha: 0.085 },
      { x: 260, y: 390, rx: 145, ry: 58, vx: 8.5, vy: 1.8, alpha: 0.07 },
      { x: -80, y: 560, rx: 125, ry: 50, vx: 13, vy: 2.2, alpha: 0.065 },
    ];

    const getHudCashTarget = (): { x: number; y: number } => {
      const parentRect = canvas.getBoundingClientRect();
      const targetEl = document.querySelector('[data-hud-cash]');
      if (targetEl) {
        const r = targetEl.getBoundingClientRect();
        return {
          x: r.left - parentRect.left + r.width * 0.35,
          y: r.top - parentRect.top + r.height * 0.5,
        };
      }
      return { x: width * 0.62, y: 32 };
    };

    const toLocal = (x: number, y: number, relative?: boolean) => {
      if (relative) {
        return { x: x * width, y: y * height };
      }
      const rect = canvas.getBoundingClientRect();
      return { x: x - rect.left, y: y - rect.top };
    };

    const spawnBurst = (
      kind: ParticleKind,
      lx: number,
      ly: number,
      count: number,
    ) => {
      const hudTarget = kind === 'coin' ? getHudCashTarget() : null;

      for (let i = 0; i < count; i++) {
        if (particles.length >= MAX_PARTICLES) {
          particles.shift();
        }
        const angle = Math.random() * Math.PI * 2;

        if (kind === 'spark') {
          const speed = 65 + Math.random() * 145;
          particles.push({
            kind,
            x: lx + (Math.random() - 0.5) * 10,
            y: ly + (Math.random() - 0.5) * 10,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 45,
            size: 1.8 + Math.random() * 2.2,
            alpha: 1,
            age: 0,
            life: 0.32 + Math.random() * 0.25,
            color: Math.random() > 0.35 ? '#fb923c' : '#fde047',
          });
        } else if (kind === 'mist') {
          const speed = 18 + Math.random() * 38;
          particles.push({
            kind,
            x: lx + (Math.random() - 0.5) * 16,
            y: ly + (Math.random() - 0.5) * 8,
            vx: Math.cos(angle) * speed,
            vy: -18 - Math.random() * 32,
            size: 4 + Math.random() * 6,
            alpha: 0.55,
            age: 0,
            life: 0.55 + Math.random() * 0.35,
            color: '#38bdf8',
          });
        } else if (kind === 'dust') {
          const speed = 16 + Math.random() * 44;
          particles.push({
            kind,
            x: lx + (Math.random() - 0.5) * 14,
            y: ly + (Math.random() - 0.5) * 8,
            vx: Math.cos(angle) * speed,
            vy: -12 - Math.random() * 30,
            size: 4.5 + Math.random() * 6.5,
            alpha: 0.6,
            age: 0,
            life: 0.5 + Math.random() * 0.35,
            color: Math.random() > 0.5 ? '#a16207' : '#d6b37c',
          });
        } else if (kind === 'gold') {
          const speed = 25 + Math.random() * 70;
          particles.push({
            kind,
            x: lx + (Math.random() - 0.5) * 18,
            y: ly + (Math.random() - 0.5) * 18,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 24,
            size: 3 + Math.random() * 3.5,
            alpha: 1,
            age: 0,
            life: 0.55 + Math.random() * 0.35,
            color: Math.random() > 0.4 ? '#fbbf24' : '#fef08a',
          });
        } else if (kind === 'coin' && hudTarget) {
          const sx = lx + (Math.random() - 0.5) * 20;
          const sy = ly + (Math.random() - 0.5) * 14;
          const spreadX = (Math.random() - 0.5) * 110;
          particles.push({
            kind,
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            size: 6.5 + Math.random() * 1.5,
            alpha: 1,
            age: -i * 0.045, // Slight staggered launch
            life: 0.68 + Math.random() * 0.16,
            color: '#f59e0b',
            startX: sx,
            startY: sy,
            ctrlX: (sx + hudTarget.x) * 0.5 + spreadX,
            ctrlY: Math.min(sy, hudTarget.y) - 45 - Math.random() * 55,
            targetX: hudTarget.x,
            targetY: hudTarget.y,
            spinPhase: Math.random() * Math.PI * 2,
          });
        }
      }
    };

    const handleEvent = (ev: FxEvent) => {
      if (ev.type === 'burst') {
        const { x, y } = toLocal(ev.x, ev.y, ev.relative);
        spawnBurst(ev.kind, x, y, ev.count ?? 10);
      } else if (ev.type === 'text') {
        const { x, y } = toLocal(ev.x, ev.y, ev.relative);
        texts.push({
          x,
          y,
          text: ev.text,
          color: ev.color ?? '#fbbf24',
          scale: ev.scale ?? 1,
          age: 0,
          life: 1.05,
        });
        if (texts.length > 24) texts.shift();
      } else if (ev.type === 'flash') {
        flashAlpha = 1;
        flashColor = ev.color ?? 'rgba(251, 191, 36, 0.32)';
      }
    };

    const unsubscribe = subscribeFx(handleEvent);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      // 1. Ambient Drifting Cloud Shadows (outdoor scenes)
      if (showCloudsRef.current) {
        for (const c of clouds) {
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          if (c.x - c.rx > width + 60) {
            c.x = -c.rx - 40;
            c.y = 120 + Math.random() * (height * 0.55);
          }
          ctx.save();
          ctx.fillStyle = `rgba(2, 6, 23, ${c.alpha})`;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, c.rx, c.ry, -0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Screen Golden Flash (depth completion / quarry unlock)
      if (flashAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        flashAlpha = Math.max(0, flashAlpha - dt * 2.6);
      }

      // 3. Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age < 0) continue; // Staggered coin not yet launched
        if (p.age >= p.life) {
          // Small gold sparkle when coin lands in HUD Cash counter
          if (p.kind === 'coin' && p.targetX !== undefined && p.targetY !== undefined) {
            spawnBurst('gold', p.targetX, p.targetY, 3);
          }
          particles.splice(i, 1);
          continue;
        }

        const progress = p.age / p.life;

        if (
          p.kind === 'coin' &&
          p.startX !== undefined &&
          p.startY !== undefined &&
          p.ctrlX !== undefined &&
          p.ctrlY !== undefined &&
          p.targetX !== undefined &&
          p.targetY !== undefined
        ) {
          // Ease-in-out quadratic Bezier toward Top HUD Cash
          const ease =
            progress < 0.5
              ? 2 * progress * progress
              : 1 - Math.pow(-2 * progress + 2, 2) / 2;
          const inv = 1 - ease;
          p.x = inv * inv * p.startX + 2 * inv * ease * p.ctrlX + ease * ease * p.targetX;
          p.y = inv * inv * p.startY + 2 * inv * ease * p.ctrlY + ease * ease * p.targetY;

          const spin = Math.max(0.28, Math.abs(Math.cos(p.age * 16 + (p.spinPhase ?? 0))));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * spin, p.size, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          continue;
        }

        // Standard physics particles
        if (p.kind === 'spark') {
          p.vy += 320 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.save();
          ctx.globalAlpha = 1 - progress;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'dust' || p.kind === 'mist') {
          p.vx *= 0.96;
          p.vy *= 0.96;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const radius = p.size * (0.7 + progress * 1.15);
          ctx.save();
          ctx.globalAlpha = p.alpha * (1 - progress);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'gold') {
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const r = p.size * (1 - progress * 0.45);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = 1 - progress;
          ctx.fillStyle = p.color;
          // 4-point star sparkle
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.5);
          ctx.lineTo(r * 0.4, -r * 0.4);
          ctx.lineTo(r * 1.5, 0);
          ctx.lineTo(r * 0.4, r * 0.4);
          ctx.lineTo(0, r * 1.5);
          ctx.lineTo(-r * 0.4, r * 0.4);
          ctx.lineTo(-r * 1.5, 0);
          ctx.lineTo(-r * 0.4, -r * 0.4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // 4. Floating Pop-Up Text
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.age += dt;
        if (t.age >= t.life) {
          texts.splice(i, 1);
          continue;
        }
        const progress = t.age / t.life;
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const popScale =
          progress < 0.14
            ? 0.65 + (progress / 0.14) * 0.5
            : progress < 0.28
              ? 1.15 - ((progress - 0.14) / 0.14) * 0.15
              : 1;
        const alpha = progress > 0.6 ? 1 - (progress - 0.6) / 0.4 : 1;
        const drawY = t.y - easeOut * 44;

        ctx.save();
        ctx.translate(t.x, drawY);
        ctx.scale(popScale * t.scale, popScale * t.scale);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = '800 13px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      unsubscribe();
      ro?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 h-full w-full"
    />
  );
}
