(() => {
  if (window.__PRERENDER__) return; // не добавлять снег в статический HTML при сборке
  const month = new Date().getMonth(); // 0 = январь
  if (![11, 0, 1].includes(month)) return; // декабрь, январь, февраль
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const start = () => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    let w, h, flakes, color, last = 0, checked = -1000;

    const makeFlake = () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2
    });

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = innerWidth;
      h = innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // меньше снежинок на телефонах
      flakes = Array.from({ length: Math.min(120, Math.round(w / 14)) }, makeFlake);
    };

    // На светлом фоне белый снег не виден, поэтому цвет зависит от темы
    const themeColor = () => {
      for (const el of [document.body, document.documentElement]) {
        const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
        if (!c || c[3] === '0') continue;
        const light = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 128;
        return light ? 'rgba(110,145,175,0.55)' : 'rgba(255,255,255,0.7)';
      }
      return 'rgba(110,145,175,0.55)';
    };

    const draw = (time) => {
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      if (time - checked > 500) {
        color = themeColor();
        checked = time;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      for (const f of flakes) {
        f.y += (14 + f.r * 14) * dt;
        f.x += Math.sin(time / 1500 + f.phase) * 12 * dt;
        if (f.y > h + 5) {
          f.y = -5;
          f.x = Math.random() * w;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(draw);
    };

    addEventListener('resize', resize);
    resize();
    requestAnimationFrame(draw);
  };

  if (document.body) start();
  else addEventListener('DOMContentLoaded', start);
})();