import confetti from 'canvas-confetti';

function getHeartShapes() {
  try {
    if (typeof confetti.shapeFromText === 'function') {
      return [
        confetti.shapeFromText({ text: '❤️', scalar: 2.2 }),
        confetti.shapeFromText({ text: '🩷', scalar: 2.0 }),
        confetti.shapeFromText({ text: '💖', scalar: 2.2 }),
        confetti.shapeFromText({ text: '💜', scalar: 1.9 }),
        confetti.shapeFromText({ text: '💙', scalar: 1.9 }),
        confetti.shapeFromText({ text: '💛', scalar: 1.9 }),
      ];
    }
  } catch {
    // fallback to default shapes if shapeFromText is unavailable
  }
  return undefined;
}

export function fireHeartsExplosion() {
  const shapes = getHeartShapes();
  const base = {
    zIndex: 9999,
    shapes,
    scalar: shapes ? 2.1 : 1.3,
    colors: ['#ff2d55', '#ff6b8b', '#a855f7', '#3b82f6', '#f59e0b', '#ec4899'],
  };

  // Initial burst from bottom center & sides
  confetti({
    ...base,
    particleCount: 38,
    angle: 90,
    spread: 110,
    startVelocity: 48,
    gravity: 0.75,
    ticks: 130,
    origin: { x: 0.5, y: 0.92 },
  });

  setTimeout(() => {
    confetti({
      ...base,
      particleCount: 24,
      angle: 65,
      spread: 75,
      startVelocity: 42,
      gravity: 0.8,
      ticks: 120,
      origin: { x: 0.15, y: 0.85 },
    });
    confetti({
      ...base,
      particleCount: 24,
      angle: 115,
      spread: 75,
      startVelocity: 42,
      gravity: 0.8,
      ticks: 120,
      origin: { x: 0.85, y: 0.85 },
    });
  }, 180);
}

export function fireRevealConfetti() {
  fireHeartsExplosion();

  const duration = 2.0 * 1000;
  const animationEnd = Date.now() + duration;

  const defaults = {
    startVelocity: 28,
    spread: 360,
    ticks: 60,
    zIndex: 9999,
    colors: ['#ff2d55', '#f8eff3', '#d98aab', '#ffd1dc', '#ffffff', '#e578a5'],
  };

  const interval: any = setInterval(() => {
    const timeLeft = animationEnd - Date.now();
    if (timeLeft <= 0) {
      return clearInterval(interval);
    }
    const particleCount = 36 * (timeLeft / duration);
    confetti({ ...defaults, particleCount, origin: { x: 0.2, y: 0.65 } });
    confetti({ ...defaults, particleCount, origin: { x: 0.8, y: 0.65 } });
  }, 260);
}

export function fireSparkleHeart() {
  fireHeartsExplosion();
}

export function fireSuperMatchHearts() {
  const shapes = getHeartShapes();
  const base = {
    zIndex: 9999,
    shapes,
    scalar: shapes ? 2.4 : 1.5,
    colors: ['#ff2d55', '#ff6b8b', '#a855f7', '#3b82f6', '#f59e0b', '#ec4899'],
  };

  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      confetti({
        ...base,
        particleCount: 45,
        angle: 90,
        spread: 130,
        startVelocity: 52,
        gravity: 0.7,
        ticks: 150,
        origin: { x: 0.2 + i * 0.2, y: 0.9 },
      });
    }, i * 160);
  }
}
