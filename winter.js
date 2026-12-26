/* ==========================================================================
   مسار CV — ندف ثلج خفيفة
   canvas واحد، عدد ندف محدود، بلا أي مكتبة خارجية. لا يقرأ ولا يلمس أي شيء
   في الأداة (رفع الملف، الفحص، النتيجة). يتوقف عند إخفاء التبويب أو عند طلب
   المستخدم تقليل الحركة (prefers-reduced-motion)، ويرسم على 30 إطارًا/ثانية
   كحد أقصى حتى لا يستهلك بطارية الموبايل.
   ========================================================================== */
(() => {
  'use strict';

  const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
  const MAX_FPS = 30;
  const SNOW_COLOR = '#9dc4dc';
  const FRAME_MS = 1000 / MAX_FPS;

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

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function flakeCount() {
    // كثافة معتدلة: تزيد مع مساحة الشاشة وتقل على الموبايل.
    const area = width * height;
    const target = Math.round(area / 19000);
    const max = width < 640 ? 34 : 70;
    return Math.max(width < 640 ? 20 : 28, Math.min(max, target));
  }

  function makeFlake(seeded) {
    return {
      x: rand(0, width),
      // عند البداية نوزّع الندف على طول الشاشة بدل ما تبدأ كلها من فوق
      y: seeded ? rand(0, height) : rand(-height * 0.25, -8),
      r: rand(1, 2.5),
      speed: rand(9, 26), // بكسل/ثانية: بطيئة
      drift: rand(-9, 9),
      alpha: rand(0.32, 0.72),
      phase: rand(0, Math.PI * 2),
      sway: rand(0.15, 0.5),
      swaySpeed: rand(0.25, 0.7),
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

      // إعادة الندفة لأعلى الشاشة لما تخرج من تحت
      if (f.y - f.r > height) {
        f.y = rand(-20, -4);
        f.x = rand(0, width);
        f.r = rand(1, 2.5);
        f.speed = rand(9, 26);
        f.alpha = rand(0.32, 0.72);
      }
      if (f.x < -12) f.x = width + 10;
      if (f.x > width + 12) f.x = -10;

      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      // لون أزرق فاتح بارد: الندفة البيضاء تختفي على خلفية الموقع الفاتحة
      ctx.fillStyle = SNOW_COLOR;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    if (!running) return;
    rafId = window.requestAnimationFrame(tick);
    const elapsed = lastTime ? now - lastTime : FRAME_MS;
    lastTime = now;
    if (now - lastFrame < FRAME_MS) return; // حد أقصى 30 إطارًا/ثانية
    lastFrame = now;
    // لو التبويب رجع بعد توقف طويل، لا نقفز بالندف لمسافة كبيرة
    draw(Math.min(elapsed, 120) / 1000);
  }

  function start() {
    if (running || reducedMotion()) return;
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
    document.body.appendChild(canvas);
    resize();
  }

  function unmount() {
    stop();
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    ctx = null;
    flakes = [];
  }

  function sync() {
    if (reducedMotion()) {
      unmount();
      return;
    }
    mount();
    if (!canvas) return;
    if (document.hidden) stop();
    else start();
  }

  document.addEventListener('visibilitychange', () => {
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
