/* ==========================================================================
   مسار CV — ندف ثلج خفيفة + لمسة شتوية موسمية
   - تعمل تلقائياً فقط حتى نهاية يوم 31 يناير 2027 بتوقيت القاهرة، ثم تتوقف
     وتُخفي الثيم الشتوي بالكامل دون أي تدخل يدوي.
   - canvas واحد خلف الكروت والنصوص، عدد ندف محدود، بلا أي مكتبة خارجية.
   - لا يقرأ ولا يلمس أي شيء في الأداة، ويتوقف عند إخفاء التبويب أو طلب
     تقليل الحركة (مع الإبقاء على الهالة اللونية الهادئة خلال الموسم).
   ========================================================================== */
(() => {
  'use strict';

  const SEASON_END_MS = Date.parse('2027-01-31T23:59:59+02:00');
  const ACTIVE_CLASS = 'winter-active';
  const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
  const MAX_FPS = 30;
  const SNOW_COLOR = '#8cb9d4';
  const FRAME_MS = 1000 / MAX_FPS;

  const inSeason = () => Date.now() <= SEASON_END_MS;
  const motionQuery = window.matchMedia ? window.matchMedia(REDUCE_QUERY) : null;
  const reducedMotion = () => !!(motionQuery && motionQuery.matches);

  let canvas = null;
  let ctx = null;
  let flakes = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let lastFrame = 0;
  let lastTime = 0;
  let running = false;
  let resizeTimer = 0;
  let expiryTimer = 0;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function flakeCount() {
    const area = width * height;
    const target = Math.round(area / 20000);
    const max = width < 640 ? 30 : 62;
    return Math.max(width < 640 ? 18 : 26, Math.min(max, target));
  }

  function makeFlake(seeded) {
    return {
      x: rand(0, width),
      y: seeded ? rand(0, height) : rand(-height * 0.25, -8),
      r: rand(1.1, 2.7),
      speed: rand(8, 22),
      drift: rand(-8, 8),
      alpha: rand(0.28, 0.62),
      phase: rand(0, Math.PI * 2),
      sway: rand(0.15, 0.45),
      swaySpeed: rand(0.22, 0.65),
    };
  }

  function seed(count, seeded) {
    flakes = [];
    for (let i = 0; i < count; i += 1) flakes.push(makeFlake(seeded));
  }

  function resize() {
    if (!canvas || !ctx) return;
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed(flakeCount(), true);
    draw(0);
  }

  function draw(deltaSeconds) {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < flakes.length; i += 1) {
      const f = flakes[i];
      f.phase += f.swaySpeed * deltaSeconds;
      f.y += f.speed * deltaSeconds;
      f.x += (f.drift + Math.sin(f.phase) * f.sway * 10) * deltaSeconds;

      if (f.y - f.r > height) {
        f.y = rand(-20, -4);
        f.x = rand(0, width);
        f.r = rand(1.1, 2.7);
        f.speed = rand(8, 22);
        f.alpha = rand(0.28, 0.62);
      }
      if (f.x < -12) f.x = width + 10;
      if (f.x > width + 12) f.x = -10;

      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = SNOW_COLOR;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    if (!running) return;
    if (!inSeason()) {
      disableAll();
      return;
    }
    rafId = window.requestAnimationFrame(tick);
    const elapsed = lastTime ? now - lastTime : FRAME_MS;
    lastTime = now;
    if (now - lastFrame < FRAME_MS) return;
    lastFrame = now;
    draw(Math.min(elapsed, 120) / 1000);
  }

  function start() {
    if (running || reducedMotion() || !inSeason()) return;
    if (!canvas) return;
    running = true;
    lastFrame = 0;
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function mount() {
    if (canvas || !document.body) return;
    canvas = document.createElement('canvas');
    canvas.className = 'snow-layer';
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas = null;
      return;
    }
    // الإدراج في بداية body مع z-index: 0 يضمن بقاء الندف خلف الكروت والنصوص
    document.body.insertBefore(canvas, document.body.firstChild);
    resize();
  }

  function unmount() {
    stop();
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    ctx = null;
    flakes = [];
  }

  function disableAll() {
    if (expiryTimer) window.clearTimeout(expiryTimer);
    expiryTimer = 0;
    document.documentElement.classList.remove(ACTIVE_CLASS);
    unmount();
  }

  function sync() {
    if (!inSeason()) {
      disableAll();
      return;
    }
    document.documentElement.classList.add(ACTIVE_CLASS);
    if (reducedMotion()) {
      unmount();
      return;
    }
    mount();
    if (!canvas) return;
    if (document.hidden) stop();
    else start();

    // جدولة إيقاف تلقائي لو الصفحة مفتوحة وقت نهاية الموسم (بحد أقصى آمن لـ setTimeout)
    const msLeft = SEASON_END_MS - Date.now();
    if (msLeft > 0 && msLeft < 2147483000 && !expiryTimer) {
      expiryTimer = window.setTimeout(disableAll, msLeft + 500);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!inSeason()) {
      disableAll();
      return;
    }
    if (document.hidden) stop();
    else if (canvas) start();
  });

  window.addEventListener('resize', () => {
    if (!canvas) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 180);
  });

  if (motionQuery) {
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', sync);
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(sync);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sync, { once: true });
  } else {
    sync();
  }
})();
