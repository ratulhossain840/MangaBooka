// FILE: ambient.js
// PATH: client/src/utils/ambient.js (রিপোতে client/src/utils ফোল্ডারের ভেতরে — নতুন ফাইল)
// কাজ: ব্যাকগ্রাউন্ডের লাইভ অ্যানিমেশন: বাতাসে দুলে ঘুরে ঘুরে পড়া সাকুরার পাপড়ি (৩ গভীরতা, ঘোরা ও উল্টে যাওয়া) + জোনাকির মতো মিটমিট আলো।
// একটি মাত্র ছোট canvas-এ আঁকে (বড় CSS স্তর নয়), তাই ফোনে হালকা। নিজে ফ্রেমের গতি মেপে ধীর হলে:
//   ১) কণার সংখ্যা কমায়  ২) ৩০ ফ্রেম/সেকেন্ডে নামে  ৩) তাতেও ধীর হলে পুরো বন্ধ করে onLite() ডাকে (সাইট হালকা মোডে যায়)।
// ট্যাব লুকানো থাকলে থেমে থাকে। কোনো প্যাকেজ লাগে না।
// ডিবাগ: ঠিকানার শেষে ?perf=1 দিলে বাঁ নিচে FPS দেখায়।

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- স্প্রাইট (একবার আগে থেকে এঁকে রাখা ছবি; প্রতি ফ্রেমে শুধু বসানো হয়) ----------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function petalSprite(r, dpr, top, bottom) {
  const size = Math.ceil(r * 2.3);
  const c = makeCanvas(size * dpr, size * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.translate(size / 2, size / 2);
  g.beginPath();
  g.moveTo(0, -r * 0.72);
  g.bezierCurveTo(r * 0.25, -r * 1.05, r * 0.95, -r * 0.8, r * 0.75, -r * 0.1);
  g.bezierCurveTo(r * 0.6, r * 0.5, r * 0.2, r * 0.85, 0, r);
  g.bezierCurveTo(-r * 0.2, r * 0.85, -r * 0.6, r * 0.5, -r * 0.75, -r * 0.1);
  g.bezierCurveTo(-r * 0.95, -r * 0.8, -r * 0.25, -r * 1.05, 0, -r * 0.72);
  g.closePath();
  const grad = g.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.shadowColor = 'rgba(255, 120, 170, 0.55)';
  g.shadowBlur = r * 0.5;
  g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  g.lineWidth = Math.max(0.6, r * 0.07);
  g.beginPath();
  g.moveTo(0, -r * 0.35);
  g.lineTo(0, r * 0.6);
  g.stroke();
  return { img: c, size };
}

function glowSprite(r, dpr, rgb) {
  const size = Math.ceil(r * 2);
  const c = makeCanvas(size * dpr, size * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${rgb}, 1)`);
  grad.addColorStop(0.25, `rgba(${rgb}, 0.55)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return { img: c, size };
}

// ---------- মূল ফাংশন ----------
export function startAmbient(canvas, opts = {}) {
  const { lowEnd = false, debug = false, onLite } = opts;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { stop() {} };

  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const dpr = Math.min(window.devicePixelRatio || 1, small ? 1 : 1.5);

  let W = 0;
  let H = 0;
  const fit = (reset) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // ঠিকানার বার ওঠানামা করলে canvas বারবার বদলাবে না: শুধু চওড়া বদলালে বা উচ্চতা বাড়লে
    if (!reset && w === W && h <= H) return;
    if (w !== W) H = 0;
    W = w;
    H = Math.max(H, h, 400);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
  };
  fit(true);

  // স্প্রাইট: পাপড়ি ৩ গভীরতা × ২ রঙ, আলো ৩ রঙ
  const depths = [0.45, 0.72, 1];
  const petalSprites = depths.map((d) => {
    const r = 4.2 + d * 5.8;
    return [petalSprite(r, dpr, 'rgba(255, 236, 244, 1)', 'rgba(255, 150, 190, 1)'), petalSprite(r, dpr, 'rgba(255, 205, 225, 1)', 'rgba(240, 100, 160, 1)')];
  });
  const glows = [glowSprite(26, dpr, '150, 120, 255'), glowSprite(26, dpr, '90, 210, 255'), glowSprite(26, dpr, '255, 140, 190')];

  let petalMax = lowEnd ? 12 : small ? 22 : 40;
  let glowMax = lowEnd ? 5 : small ? 9 : 16;
  let petalN = petalMax;
  let glowN = glowMax;

  const petals = Array.from({ length: petalMax }, () => {
    const di = Math.floor(Math.random() * 3);
    const d = depths[di];
    return {
      x: rand(0, W),
      y: rand(-20, H),
      di,
      v: rand(0.8, 1.2) * (16 + d * 38), // নামার গতি (px/সেকেন্ড)
      sway: rand(10, 28) * (0.6 + d * 0.5),
      sf: rand(0.5, 1.3),
      ph: rand(0, TAU),
      rot: rand(0, TAU),
      vr: rand(-1.4, 1.4),
      flip: rand(0, TAU),
      fs: rand(1.1, 2.6),
      a: 0.42 + d * 0.5,
      col: Math.random() < 0.6 ? 0 : 1,
    };
  });
  const motes = Array.from({ length: glowMax }, () => ({
    x: rand(0, W),
    y: rand(0, H),
    vx: rand(-6, 6),
    vy: rand(-10, -2),
    ph: rand(0, TAU),
    tw: rand(0.6, 1.8),
    s: rand(0.35, 1),
    c: Math.floor(Math.random() * 3),
  }));

  // ---------- ফ্রেম ----------
  let raf = 0;
  let last = 0;
  let minGap = 15; // ms; ৩০fps এ নামলে ৩৩
  let capped = false;
  let t0 = performance.now();
  let samples = [];
  let warm = 0;
  let stopped = false;
  let fpsText = null;
  let fpsAcc = 0;
  let fpsN = 0;
  let fpsAt = 0;

  if (debug) {
    fpsText = document.createElement('div');
    fpsText.style.cssText = 'position:fixed;left:6px;bottom:96px;z-index:9999;font:11px/1.3 monospace;color:#9f9;background:rgba(0,0,0,.7);padding:3px 6px;border-radius:6px;pointer-events:none';
    document.body.appendChild(fpsText);
  }

  function degrade(avg) {
    if (petalN > 8 || glowN > 3) {
      petalN = Math.max(8, Math.floor(petalN * 0.7));
      glowN = Math.max(3, Math.floor(glowN * 0.7));
    } else if (!capped) {
      capped = true;
      minGap = 31;
    } else {
      stop();
      if (onLite) onLite(avg);
    }
  }

  function frame(ts) {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) {
      last = 0;
      return;
    }
    if (!last) {
      last = ts;
      return;
    }
    const gap = ts - last;
    if (gap < minGap) return;
    last = ts;
    const dt = Math.min(gap, 64) / 1000;
    const t = (ts - t0) / 1000;

    // ফ্রেমের গতি মাপা (প্রথম ২০ ফ্রেম ও ২০০ms এর বেশি লাফ বাদ)
    if (warm < 20) warm++;
    else if (gap < 200) {
      samples.push(gap);
      if (samples.length >= 45) {
        const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
        samples = [];
        const target = capped ? 33.4 : 16.7;
        if (avg > target * 1.5) degrade(avg);
      }
    }

    const wind = Math.sin(t * 0.23) * 0.6 + Math.sin(t * 0.61 + 1.3) * 0.3 + 0.25; // ধীর ঝোড়ো হাওয়া

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // জোনাকির আলো (যোগ হয়ে উজ্জ্বল)
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < glowN; i++) {
      const m = motes[i];
      m.vx += rand(-8, 8) * dt;
      m.vy += rand(-6, 6) * dt;
      m.vx = Math.max(-14, Math.min(14, m.vx));
      m.vy = Math.max(-16, Math.min(8, m.vy));
      m.x += (m.vx + wind * 6) * dt;
      m.y += m.vy * dt;
      if (m.x < -30) m.x = W + 20;
      else if (m.x > W + 30) m.x = -20;
      if (m.y < -30) m.y = H + 20;
      else if (m.y > H + 30) m.y = -20;
      const tw = 0.5 + 0.5 * Math.sin(t * m.tw + m.ph);
      const g = glows[m.c];
      const sz = g.size * (0.5 + m.s * 0.5);
      ctx.globalAlpha = 0.1 + 0.55 * tw * tw;
      ctx.setTransform(dpr, 0, 0, dpr, m.x * dpr, m.y * dpr);
      ctx.drawImage(g.img, -sz / 2, -sz / 2, sz, sz);
    }
    ctx.globalCompositeOperation = 'source-over';

    // পাপড়ি
    for (let i = 0; i < petalN; i++) {
      const p = petals[i];
      p.y += p.v * dt;
      p.x += (wind * 34 * (0.4 + depths[p.di]) + Math.cos(t * p.sf + p.ph) * p.sway * p.sf * 0.5) * dt;
      p.rot += p.vr * dt;
      p.flip += p.fs * dt;
      if (p.y > H + 24 || p.x < -40 || p.x > W + 40) {
        p.y = rand(-50, -12);
        p.x = rand(-20, W + 20);
      }
      const fy = Math.cos(p.flip);
      const sy = 0.22 + 0.78 * Math.abs(fy); // উল্টে যাওয়ার ভান
      const cr = Math.cos(p.rot);
      const sr = Math.sin(p.rot);
      const sp = petalSprites[p.di][p.col];
      ctx.globalAlpha = p.a * (0.62 + 0.38 * Math.abs(fy));
      ctx.setTransform(dpr * cr, dpr * sr, -dpr * sr * sy, dpr * cr * sy, p.x * dpr, p.y * dpr);
      ctx.drawImage(sp.img, -sp.size / 2, -sp.size / 2, sp.size, sp.size);
    }
    ctx.globalAlpha = 1;

    if (fpsText) {
      fpsAcc += gap;
      fpsN++;
      if (ts - fpsAt > 600) {
        fpsAt = ts;
        fpsText.textContent = `fps ${(1000 / (fpsAcc / fpsN)).toFixed(0)} | পাপড়ি ${petalN} আলো ${glowN}${capped ? ' | ৩০fps সীমা' : ''}`;
        fpsAcc = 0;
        fpsN = 0;
      }
    }
  }

  let rt = 0;
  const onResize = () => {
    clearTimeout(rt);
    rt = setTimeout(() => fit(false), 200);
  };
  const onVis = () => {
    last = 0;
  };
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(frame);

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    clearTimeout(rt);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVis);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fpsText) fpsText.remove();
  }

  return { stop };
  }
