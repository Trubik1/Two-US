import React, { useEffect, useRef } from 'react';

interface ReactionEffectCanvasProps {
  reaction: '🔥' | '😂' | '🥺';
  burstKey: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  kind: 'flame' | 'ember' | 'confetti' | 'star' | 'orb';
  color: string;
  angle: number;
  spin: number;
  wobblePhase: number;
}

export const ReactionEffectCanvas: React.FC<ReactionEffectCanvasProps> = ({ reaction, burstKey }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parent.clientWidth || 340;
    const h = parent.clientHeight || 180;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const particles: Particle[] = [];
    const startTime = performance.now();
    const duration = reaction === '🔥' ? 1800 : 1650;
    let lastTime = startTime;
    let rafId = 0;

    const spawnFire = (elapsed: number, dt: number) => {
      const progress = Math.min(1, elapsed / 1250);
      if (elapsed > 1450) return;

      // Flame front sweeps organically from bottom-right (🔥 button) across the entire card
      const originX = w * 0.88;
      const originY = h * 0.85;
      const frontX = originX - progress * (w * 0.98);
      const spreadY = h * (0.32 + progress * 0.78);

      const count = Math.ceil(dt * 95);
      for (let i = 0; i < count; i++) {
        const t = Math.random();
        const px = frontX + t * (originX - frontX + 26);
        const edgeFactor = 1 - Math.abs(px - (frontX + originX) * 0.5) / (w * 0.65);
        const py = originY - Math.random() * spreadY * Math.max(0.25, edgeFactor) + (Math.random() - 0.5) * 18;
        const isEmber = Math.random() < 0.28;
        const flameColors = ['#fff7ed', '#fde047', '#fb923c', '#f97316', '#ea580c'];
        particles.push({
          x: Math.max(4, Math.min(w - 4, px)),
          y: Math.max(8, Math.min(h - 6, py)),
          vx: (Math.random() - 0.65) * 28,
          vy: -(38 + Math.random() * 68),
          size: isEmber ? 1.5 + Math.random() * 2.2 : 9 + Math.random() * 14,
          life: 0,
          maxLife: isEmber ? 0.55 + Math.random() * 0.45 : 0.38 + Math.random() * 0.34,
          kind: isEmber ? 'ember' : 'flame',
          color: flameColors[Math.floor(Math.random() * flameColors.length)],
          angle: (Math.random() - 0.5) * 0.4,
          spin: (Math.random() - 0.5) * 2,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    };

    const initConfetti = () => {
      const originX = w * 0.75;
      const originY = h * 0.84;
      const colors = ['#fde047', '#fb7185', '#38bdf8', '#a78bfa', '#ffffff', '#fb923c'];
      for (let i = 0; i < 42; i++) {
        const angle = -Math.PI * (0.28 + Math.random() * 0.62);
        const speed = 130 + Math.random() * 190;
        particles.push({
          x: originX + (Math.random() - 0.5) * 18,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 4.5,
          life: 0,
          maxLife: 1.05 + Math.random() * 0.5,
          kind: 'confetti',
          color: colors[Math.floor(Math.random() * colors.length)],
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 11,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    };

    const initSoftMist = () => {
      const originX = w * 0.81;
      const originY = h * 0.84;
      const orbColors = ['rgba(167,139,250,0.45)', 'rgba(125,211,252,0.4)', 'rgba(240,171,252,0.35)'];
      for (let i = 0; i < 24; i++) {
        const isOrb = i < 10;
        const spreadAngle = -Math.PI * (0.2 + Math.random() * 0.75);
        const speed = isOrb ? 45 + Math.random() * 55 : 55 + Math.random() * 85;
        particles.push({
          x: originX + (Math.random() - 0.5) * 24,
          y: originY,
          vx: Math.cos(spreadAngle) * speed,
          vy: Math.sin(spreadAngle) * speed,
          size: isOrb ? 14 + Math.random() * 18 : 3 + Math.random() * 4.5,
          life: 0,
          maxLife: 1.15 + Math.random() * 0.45,
          kind: isOrb ? 'orb' : 'star',
          color: isOrb ? orbColors[i % orbColors.length] : '#e0f2fe',
          angle: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 2,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    };

    if (reaction === '😂') initConfetti();
    if (reaction === '🥺') initSoftMist();

    const drawStar = (cx: number, cy: number, r: number, alpha: number, color: string) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a + Math.PI / 4) * (r * 0.32), cy + Math.sin(a + Math.PI / 4) * (r * 0.32));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now - startTime;

      ctx.clearRect(0, 0, w, h);

      if (reaction === '🔥') {
        spawnFire(elapsed, dt);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const t = p.life / p.maxLife;
          p.x += (p.vx + Math.sin(p.life * 14 + p.wobblePhase) * 18) * dt;
          p.y += p.vy * dt;

          const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
          if (p.kind === 'ember') {
            ctx.globalAlpha = alpha * 0.95;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, Math.PI * 2);
            ctx.fill();
          } else {
            const r = p.size * (1 - t * 0.45);
            const grad = ctx.createRadialGradient(p.x, p.y + r * 0.25, r * 0.1, p.x, p.y, r);
            grad.addColorStop(0, `rgba(255, 247, 214, ${alpha * 0.68})`);
            grad.addColorStop(0.45, `rgba(249, 115, 22, ${alpha * 0.42})`);
            grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, r * 0.72, r * 1.15, p.angle, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      } else if (reaction === '😂') {
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const t = p.life / p.maxLife;
          p.vy += 240 * dt;
          p.vx *= 0.985;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          const alpha = t < 0.7 ? 0.95 : Math.max(0, (1 - t) / 0.3);

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          const tilt = Math.cos(p.life * 10 + p.wobblePhase);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.28 * tilt, p.size, Math.max(1.5, Math.abs(p.size * 0.55 * tilt)));
          ctx.restore();
        }
      } else if (reaction === '🥺') {
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const t = p.life / p.maxLife;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.97;
          p.vy *= 0.97;
          const alpha = t < 0.25 ? t / 0.25 : Math.max(0, (1 - t) / 0.75);

          if (p.kind === 'orb') {
            ctx.save();
            ctx.globalAlpha = alpha * 0.85;
            const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
            grad.addColorStop(0, p.color);
            grad.addColorStop(1, 'rgba(167,139,250,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            drawStar(p.x, p.y, p.size * (0.7 + 0.3 * Math.sin(p.life * 8)), alpha, p.color);
          }
        }
      }

      if (elapsed < duration || particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reaction, burstKey]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden="true"
    />
  );
};
