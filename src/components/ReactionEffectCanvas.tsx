import React, { useEffect, useRef } from 'react';

interface ReactionEffectCanvasProps {
  reaction: '🔥' | '😂' | '❤️';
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
  kind: 'ember' | 'confetti' | 'heart' | 'spark';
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
    const duration = reaction === '🔥' ? 2150 : reaction === '❤️' ? 2250 : 2500;
    let lastTime = startTime;
    let rafId = 0;

    const initConfetti = () => {
      const originX = w * 0.75;
      const originY = h * 0.84;
      const colors = ['#fde047', '#fb7185', '#38bdf8', '#a78bfa', '#ffffff', '#fb923c'];
      for (let i = 0; i < 46; i++) {
        const angle = -Math.PI * (0.28 + Math.random() * 0.62);
        const speed = 120 + Math.random() * 170;
        particles.push({
          x: originX + (Math.random() - 0.5) * 18,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 4.5,
          life: 0,
          maxLife: 1.65 + Math.random() * 0.6,
          kind: 'confetti',
          color: colors[Math.floor(Math.random() * colors.length)],
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 9,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    };

    const initHearts = () => {
      const colors = ['#fb7185', '#f43f5e', '#fda4af', '#fef08a'];
      for (let i = 0; i < 28; i++) {
        const fromButton = i < 16;
        const px = fromButton ? w * (0.55 + Math.random() * 0.14) : w * (0.12 + Math.random() * 0.76);
        const py = fromButton ? h * 0.84 : h * (0.45 + Math.random() * 0.45);
        const isSpark = i % 3 === 0;
        particles.push({
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 34,
          vy: -(42 + Math.random() * 64),
          size: isSpark ? 2 + Math.random() * 2.2 : 5 + Math.random() * 5,
          life: -Math.random() * 0.35,
          maxLife: 1.45 + Math.random() * 0.55,
          kind: isSpark ? 'spark' : 'heart',
          color: colors[Math.floor(Math.random() * colors.length)],
          angle: (Math.random() - 0.5) * 0.35,
          spin: (Math.random() - 0.5) * 1.2,
          wobblePhase: Math.random() * Math.PI * 2,
        });
      }
    };

    if (reaction === '😂') initConfetti();
    if (reaction === '❤️') initHearts();

    const drawMiniHeart = (cx: number, cy: number, s: number, rot: number, alpha: number, color: string) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(s * 0.55, -s * 0.25, s * 1.1, s * 0.35, 0, s * 1.05);
      ctx.bezierCurveTo(-s * 1.1, s * 0.35, -s * 0.55, -s * 0.25, 0, s * 0.35);
      ctx.fill();
      ctx.restore();
    };

    const drawCornerBurn = (elapsed: number, dt: number) => {
      // Burn sweeps diagonally from bottom-right corner (w, h) to top-left (0, 0)
      const sweepT = Math.min(1, elapsed / 1550);
      const fadeOut = elapsed > 1550 ? Math.max(0, 1 - (elapsed - 1550) / 600) : 1;
      const easeSweep = 1 - Math.pow(1 - sweepT, 2);
      const maxDiag = Math.hypot(w, h) * 1.15;
      const frontDist = 26 + easeSweep * maxDiag;

      // Burn line equation: distance from (w, h) projected along unit diagonal (-w, -h)/hypot
      const ux = -w / Math.hypot(w, h);
      const uy = -h / Math.hypot(w, h);
      // Perpendicular vector
      const px = -uy;
      const py = ux;

      // Build jagged burning edge points extending well beyond all 4 corners
      const steps = 44;
      const span = Math.hypot(w, h) * 2.2;
      const edgePts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const s = (i / steps - 0.5) * span;
        const wobble =
          Math.sin(i * 0.85 + elapsed * 0.015) * 8 +
          Math.cos(i * 1.65 - elapsed * 0.022) * 4.5;
        const d = frontDist + wobble;
        edgePts.push({
          x: w + ux * d + px * s,
          y: h + uy * d + py * s,
        });
      }

      // 1. Rich dark charred-fire background behind the burn edge (closed cleanly toward bottom-right)
      const backOffset = span;
      ctx.save();
      ctx.globalAlpha = fadeOut;
      ctx.beginPath();
      ctx.moveTo(edgePts[0].x, edgePts[0].y);
      for (let i = 1; i < edgePts.length; i++) {
        ctx.lineTo(edgePts[i].x, edgePts[i].y);
      }
      ctx.lineTo(edgePts[edgePts.length - 1].x - ux * backOffset, edgePts[edgePts.length - 1].y - uy * backOffset);
      ctx.lineTo(edgePts[0].x - ux * backOffset, edgePts[0].y - uy * backOffset);
      ctx.closePath();

      const washGrad = ctx.createLinearGradient(
        w + ux * Math.max(0, frontDist - 150),
        h + uy * Math.max(0, frontDist - 150),
        w + ux * frontDist,
        h + uy * frontDist
      );
      washGrad.addColorStop(0, 'rgba(18, 6, 4, 0.86)');
      washGrad.addColorStop(0.45, 'rgba(84, 22, 8, 0.82)');
      washGrad.addColorStop(0.8, 'rgba(194, 65, 12, 0.72)');
      washGrad.addColorStop(0.95, 'rgba(249, 115, 22, 0.78)');
      washGrad.addColorStop(1, 'rgba(254, 240, 138, 0.92)');
      ctx.fillStyle = washGrad;
      ctx.fill();

      // 2. Glowing molten burn line right along edgePts
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.moveTo(edgePts[0].x, edgePts[0].y);
      for (let i = 1; i < edgePts.length; i++) {
        ctx.lineTo(edgePts[i].x, edgePts[i].y);
      }
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.78)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // 3. Spawn crisp sparks right along the visible portion of the burn edge
      if (elapsed < 1650) {
        const visiblePts = edgePts.filter((pt) => pt.x >= -10 && pt.x <= w + 10 && pt.y >= -10 && pt.y <= h + 10);
        if (visiblePts.length > 0) {
          const sparkCount = Math.ceil(dt * 52);
          const sparkColors = ['#fef08a', '#fbbf24', '#fb923c', '#f97316'];
          for (let i = 0; i < sparkCount; i++) {
            const pt = visiblePts[Math.floor(Math.random() * visiblePts.length)];
            particles.push({
              x: pt.x + (Math.random() - 0.5) * 6,
              y: pt.y + (Math.random() - 0.5) * 6,
              vx: (Math.random() - 0.65) * 32,
              vy: -(32 + Math.random() * 58),
              size: 1.3 + Math.random() * 2,
              life: 0,
              maxLife: 0.4 + Math.random() * 0.45,
              kind: 'ember',
              color: sparkColors[Math.floor(Math.random() * sparkColors.length)],
              angle: 0,
              spin: 0,
              wobblePhase: Math.random() * Math.PI * 2,
            });
          }
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now - startTime;

      ctx.clearRect(0, 0, w, h);

      if (reaction === '🔥') {
        drawCornerBurn(elapsed, dt);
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
          p.x += (p.vx + Math.sin(p.life * 16 + p.wobblePhase) * 14) * dt;
          p.y += p.vy * dt;
          const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - t * 0.45), 0, Math.PI * 2);
          ctx.fill();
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
          p.vy += 145 * dt;
          p.vx *= 0.988;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          const alpha = t < 0.72 ? 0.95 : Math.max(0, (1 - t) / 0.28);

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          const tilt = Math.cos(p.life * 9 + p.wobblePhase);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.28 * tilt, p.size, Math.max(1.5, Math.abs(p.size * 0.55 * tilt)));
          ctx.restore();
        }
      } else if (reaction === '❤️') {
        const pulse = elapsed < 650 ? elapsed / 650 : Math.max(0, 1 - (elapsed - 650) / 1400);
        if (pulse > 0.01) {
          const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 8, w * 0.5, h * 0.48, w * 0.65);
          glow.addColorStop(0, `rgba(244, 63, 94, ${0.26 * pulse})`);
          glow.addColorStop(0.6, `rgba(251, 113, 133, ${0.12 * pulse})`);
          glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, w, h);
        }
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life < 0) continue;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const t = p.life / p.maxLife;
          p.x += (p.vx + Math.sin(p.life * 6 + p.wobblePhase) * 16) * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
          if (p.kind === 'spark') {
            ctx.save();
            ctx.globalAlpha = alpha * 0.9;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            drawMiniHeart(p.x, p.y, p.size, p.angle, alpha * 0.9, p.color);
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
