import confetti from 'canvas-confetti';

export function fireRevealConfetti() {
  const duration = 2.5 * 1000;
  const animationEnd = Date.now() + duration;

  const defaults = {
    startVelocity: 30,
    spread: 360,
    ticks: 60,
    zIndex: 9999,
    colors: ['#c4457b', '#f8eff3', '#d98aab', '#ffd1dc', '#ffffff', '#e578a5'],
  };

  const interval: any = setInterval(() => {
    const timeLeft = animationEnd - Date.now();

    if (timeLeft <= 0) {
      return clearInterval(interval);
    }

    const particleCount = 50 * (timeLeft / duration);

    // Left cannon
    confetti({
      ...defaults,
      particleCount,
      origin: { x: 0.2, y: 0.65 },
    });

    // Right cannon
    confetti({
      ...defaults,
      particleCount,
      origin: { x: 0.8, y: 0.65 },
    });
  }, 250);
}

export function fireSparkleHeart() {
  confetti({
    particleCount: 40,
    spread: 60,
    origin: { y: 0.7 },
    colors: ['#c4457b', '#d98aab', '#ffffff'],
    scalar: 1.2,
  });
}
