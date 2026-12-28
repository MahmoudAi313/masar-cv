/* ==========================================================================
   مسار CV — ندف ثلج بشكل ندفة حقيقية (نجمة سداسية) + لمسة شتوية موسمية
   - تعمل تلقائياً فقط حتى نهاية يوم 31 يناير 2027 بتوقيت القاهرة، ثم تتوقف
     وتُخفي الثيم الشتوي بالكامل دون أي تدخل يدوي.
   - canvas واحد خلف الكروت والنصوص، ندف مرسومة مسبقاً (sprites) لتبقى خفيفة
     على الموبايل، بلا أي مكتبة خارجية.
   - كل ندفة عمرها قصير: تظهر، تنزل بسرعة، وتتلاشى قبل ما توصل لآخر الشاشة.
   - لا يقرأ ولا يلمس أي شيء في الأداة، ويتوقف عند إخفاء التبويب أو طلب
     تقليل الحركة (مع الإبقاء على الهالة اللونية الهادئة خلال الموسم).
   ========================================================================== */
(() => {
  'use strict';

  const SEASON_END_MS = Date.parse('2027-01-31T23:59:59+02:00');
  const ACTIVE_CLASS = 'winter-active';
  const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
  const MAX_FPS = 30;
  const FRAME_MS = 1000 / MAX_FPS;
  const SNOW_COLOR = '#5aa9d9';
  const SPRITE_PX = 96;

  const inSeason = () => Date.now() <= SEASON_END_MS;
  const motionQuery = window.matchMedia ? window.matchMedia(REDUCE_QUERY) : null;
  const reducedMotion = () => !!(motionQuery && motionQuery.matches);

  let canvas = null;
  let ctx = null;
  let flakes = [];
  let sprites = [];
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

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /* ندفة سداسية مرسومة مرة واحدة على canvas صغير ثم تُنسخ وتُكبّر */
  function buildSprite(variant) {
    const sprite = document.createElement('canvas');
    sprite.width = SPRITE_PX;
    sprite.height = SPRITE_PX;
    const g = sprite.getContext('2d');
    if (!g) return null;

    const center = SPRITE_PX / 2;
    const radius = SPRITE_PX * 0.45;
    g.translate(center, center);
    g.strokeStyle = SNOW_COLOR;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = SPRITE_PX * 0.072;

    for (let i = 0; i < 6; i += 1) {
      g.save();
      g.rotate((i * Math.PI) / 3);

      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -radius);
      g.stroke();

      const branch = (at, len) => {
        const y = -radius * at;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(len * 0.87, y - len * 0.5);
        g.moveTo(0, y);
        g.lineTo(-len * 0.87, y - len * 0.5);
        g.stroke();
      };

      branch(0.6, radius * 0.28);
      if (variant >= 1) branch(0.85, radius * 0.18);
      g.restore();
    }

    if (variant === 2) {
      g.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (i * Math.PI) / 3 - Math.PI / 2;
        const px = Math.cos(angle) * radius * 0.2;
        const py = Math.sin(angle) * radius * 0.2;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
    }

    return sprite;
  }

  function buildSprites() {
    sprites = [];
    for (let variant = 0; variant < 3; variant += 1) {
      const sprite = buildSprite(variant);
      if (sprite) sprites.push(sprite);
    }
  }

  function flakeCount() {
    const area = width * height;
    if (width < 640) return clamp(Math.round(area / 20000), 12, 18);
    return clamp(Math.round(area / 22000), 24, 48);
  }

  function assign(f, seeded) {
    const roll = Math.random();
    let size;
    if (roll > 0.78) size = rand(20, 31);
    else if (roll > 0.42) size = rand(12, 18);
    else size = rand(7, 11);
    if (width < 640) size *= 0.85;

    f.size = size;
    f.x = rand(0, width);
    f.y = seeded ? rand(-20, height * 0.92) : rand(-height * 0.12, height * 0.62);
    f.speed = rand(38, 80) + size * 1.2;
    f.drift = rand(-14, 14);
    f.sway = rand(5, 16);
    f.swaySpeed = rand(0.35, 0.95);
    f.phase = rand(0, Math.PI * 2);
    f.rotation = rand(0, Math.PI * 2);
    f.spin = rand(-0.35, 0.35);
    f.life = rand(3.4, 6.4);
    f.alpha = rand(0.58, 0.88);
    f.sprite = sprites[(Math.random() * sprites.length) | 0] || null;
    // الندف الأولى تبدأ بأعمار مختلفة عشان الشاشة تبان مليانة من أول لحظة
    f.age = seeded ? rand(0.4, f.life * 0.7) : 0;
    return f;
  }

  function seed(count) {
    flakes = [];
    for (let i = 0; i < count; i += 1) flakes.push(assign({}, true));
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
    seed(flakeCount());
    draw(0);
  }

  function alphaOf(f) {
    const fadeIn = Math.min(1, f.age / 0.5);
    const fadeOut = Math.min(1, (f.life - f.age) / 1.1);
    const bottom = clamp((height * 0.9 - f.y) / 110, 0, 1);
    return Math.max(0, Math.min(fadeIn, fadeOut, bottom)) * f.alpha;
  }

  function draw(deltaSeconds) {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < flakes.length; i += 1) {
      const f = flakes[i];

      f.age += deltaSeconds;
      f.phase += f.swaySpeed * deltaSeconds;
      f.rotation += f.spin * deltaSeconds;
      f.y += f.speed * deltaSeconds;
      f.x += (f.drift + Math.sin(f.phase) * f.sway) * deltaSeconds;

      if (f.x < -40) f.x = width + 30;
      if (f.x > width + 40) f.x = -30;

      if (f.age >= f.life || f.y > height * 0.94) {
        assign(f, false);
        continue;
      }

      if (!f.sprite) continue;
      const alpha = alphaOf(f);
      if (alpha <= 0.01) continue;

      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rotation);
      ctx.drawImage(f.sprite, -f.size / 2, -f.size / 2, f.size, f.size);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    if (!sprites.length) buildSprites();
    if (!sprites.length) return;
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
