import React, { useEffect, useRef } from 'react';

interface GlassHeartRibbonAnimationProps {
  size?: number;
  loop?: boolean;
  replayKey?: number;
}

interface Pt {
  x: number;
  y: number;
}

function cubicPoint(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function samplePath(segments: Array<[Pt, Pt, Pt, Pt]>, stepsPerSeg = 48): Pt[] {
  const pts: Pt[] = [];
  for (let s = 0; s < segments.length; s++) {
    const [p0, p1, p2, p3] = segments[s];
    for (let i = 0; i <= stepsPerSeg; i++) {
      if (s > 0 && i === 0) continue;
      pts.push(cubicPoint(p0, p1, p2, p3, i / stepsPerSeg));
    }
  }
  return pts;
}

export const GlassHeartRibbonAnimation: React.FC<GlassHeartRibbonAnimationProps> = ({
  size = 132,
  loop = true,
  replayKey = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Normalized 0..100 coordinate space -> scaled to `size`
    const sc = (p: Pt): Pt => ({ x: (p.x / 100) * size, y: (p.y / 100) * size });

    // Left ribbon: enters bottom-left, sweeps up left lobe, dips into center, streams down-left
    const leftPts = samplePath([
      [sc({ x: 34, y: 94 }), sc({ x: 20, y: 78 }), sc({ x: 12, y: 54 }), sc({ x: 15, y: 36 })],
      [sc({ x: 15, y: 36 }), sc({ x: 18, y: 18 }), sc({ x: 38, y: 14 }), sc({ x: 48, y: 28 })],
      [sc({ x: 48, y: 28 }), sc({ x: 54, y: 38 }), sc({ x: 50, y: 64 }), sc({ x: 38, y: 94 })],
    ]);

    // Right ribbon: enters bottom-right, sweeps up right lobe, dips into center, streams down-right
    const rightPts = samplePath([
      [sc({ x: 66, y: 94 }), sc({ x: 80, y: 78 }), sc({ x: 88, y: 54 }), sc({ x: 85, y: 36 })],
      [sc({ x: 85, y: 36 }), sc({ x: 82, y: 18 }), sc({ x: 62, y: 14 }), sc({ x: 52, y: 28 })],
      [sc({ x: 52, y: 28 }), sc({ x: 46, y: 38 }), sc({ x: 50, y: 64 }), sc({ x: 62, y: 94 })],
    ]);

    const drawRibbonSlice = (
      pts: Pt[],
      startFrac: number,
      endFrac: number,
      isRight: boolean,
      alphaMul: number
    ) => {
      const i0 = Math.max(0, Math.floor(startFrac * (pts.length - 1)));
      const i1 = Math.min(pts.length - 1, Math.ceil(endFrac * (pts.length - 1)));
      if (i1 - i0 < 2) return;

      const slice = pts.slice(i0, i1 + 1);
      const baseW = size * 0.095;

      ctx.save();
      ctx.globalAlpha = alphaMul;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Pass 1: Ambient glass glow
      ctx.beginPath();
      ctx.moveTo(slice[0].x, slice[0].y);
      for (let i = 1; i < slice.length; i++) ctx.lineTo(slice[i].x, slice[i].y);
      ctx.strokeStyle = isRight ? 'rgba(251, 146, 60, 0.24)' : 'rgba(226, 232, 240, 0.2)';
      ctx.lineWidth = baseW * 1.9;
      ctx.stroke();

      // Pass 2: Translucent glass body
      const grad = ctx.createLinearGradient(0, size * 0.15, size, size * 0.85);
      if (isRight) {
        grad.addColorStop(0, 'rgba(251, 113, 133, 0.72)');
        grad.addColorStop(0.55, 'rgba(249, 115, 22, 0.62)');
        grad.addColorStop(1, 'rgba(180, 83, 9, 0.42)');
      } else {
        grad.addColorStop(0, 'rgba(248, 250, 252, 0.72)');
        grad.addColorStop(0.55, 'rgba(161, 161, 170, 0.5)');
        grad.addColorStop(1, 'rgba(82, 82, 91, 0.35)');
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = baseW;
      ctx.stroke();

      // Pass 3: Crisp inner specular highlight
      ctx.strokeStyle = isRight ? 'rgba(255, 237, 213, 0.85)' : 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = Math.max(1.5, baseW * 0.22);
      ctx.stroke();

      ctx.restore();
    };

    const cycleMs = 3000;
    const startMs = performance.now();
    let rafId = 0;

    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    const tick = (now: number) => {
      const elapsed = now - startMs;
      const rawT = loop ? (elapsed % cycleMs) / cycleMs : Math.min(1, elapsed / cycleMs);

      ctx.clearRect(0, 0, size, size);

      // 0.00 -> 0.52: ribbons enter from bottom & form the heart
      // 0.52 -> 0.68: hold & glow as complete heart
      // 0.68 -> 0.96: tail streams out downward
      // 0.96 -> 1.00: brief clean pause
      let startFrac = 0;
      let endFrac = 0;
      let alpha = 1;

      if (rawT < 0.52) {
        endFrac = easeInOut(rawT / 0.52) * 0.82;
        startFrac = 0;
      } else if (rawT < 0.68) {
        const p = (rawT - 0.52) / 0.16;
        startFrac = p * 0.14;
        endFrac = 0.82 + p * 0.18;
      } else if (rawT < 0.96) {
        const p = easeInOut((rawT - 0.68) / 0.28);
        startFrac = 0.14 + p * 0.86;
        endFrac = 1;
        alpha = p > 0.7 ? Math.max(0, (1 - p) / 0.3) : 1;
      } else {
        alpha = 0;
      }

      if (alpha > 0.01) {
        drawRibbonSlice(leftPts, startFrac, endFrac, false, alpha);
        drawRibbonSlice(rightPts, startFrac, endFrac, true, alpha);
      }

      if (loop || rawT < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [size, loop, replayKey]);

  return <canvas ref={canvasRef} aria-hidden="true" className="block" />;
};
