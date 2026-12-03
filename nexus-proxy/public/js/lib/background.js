// Animierter Netzwerk-Hintergrund ("Nexus"): treibende Knoten, die sich bei Nähe verbinden.
// Pausiert bei verdecktem Tab, abgeschalteten Animationen und prefers-reduced-motion.
import { accentRgb, accent2Rgb } from './theme.js';

export function startBackground(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0;
  let h = 0;
  let dpr = 1;
  let nodes = [];
  let raf = 0;
  let running = false;
  let colorA = [139, 92, 246];
  let colorB = [59, 130, 246];
  const pointer = { x: -9999, y: -9999 };

  const animationsOn = () => !document.documentElement.hasAttribute('data-anim') && !reduce.matches;

  function readColors() {
    colorA = accentRgb();
    colorB = accent2Rgb();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(90, Math.max(22, (w * h) / 22000)));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      r: 1 + Math.random() * 1.6,
      t: Math.random(),
    }));
    draw(false);
  }

  function draw(step = true) {
    ctx.clearRect(0, 0, w, h);
    const linkDist = Math.min(170, Math.max(110, w / 9));
    const [ar, ag, ab] = colorA;
    const [br, bg, bb] = colorB;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (step) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < -20) n.x = w + 20;
        else if (n.x > w + 20) n.x = -20;
        if (n.y < -20) n.y = h + 20;
        else if (n.y > h + 20) n.y = -20;
        const dx = n.x - pointer.x;
        const dy = n.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 22000) {
          const f = (1 - d2 / 22000) * 0.5;
          n.x += (dx / Math.sqrt(d2 || 1)) * f;
          n.y += (dy / Math.sqrt(d2 || 1)) * f;
        }
      }
      for (let j = i + 1; j < nodes.length; j++) {
        const m = nodes[j];
        const dx = n.x - m.x;
        const dy = n.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d < linkDist) {
          const a = (1 - d / linkDist) * 0.32;
          ctx.strokeStyle = `rgba(${ar},${ag},${ab},${a})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
        }
      }
    }
    for (const n of nodes) {
      const mix = n.t;
      ctx.fillStyle = `rgba(${Math.round(ar + (br - ar) * mix)},${Math.round(ag + (bg - ag) * mix)},${Math.round(ab + (bb - ab) * mix)},0.85)`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function loop() {
    draw(true);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (running || document.hidden || !animationsOn()) return;
    running = true;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function sync() {
    if (animationsOn() && !document.hidden) start();
    else {
      stop();
      draw(false);
    }
  }

  readColors();
  resize();
  sync();
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  });
  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }, { passive: true });
  window.addEventListener('pointerleave', () => {
    pointer.x = -9999;
    pointer.y = -9999;
  });
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  window.addEventListener('nexus:theme', () => {
    readColors();
    sync();
  });
}
