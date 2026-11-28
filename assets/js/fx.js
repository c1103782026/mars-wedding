/* ============================================================
   像素粒子特效层：天气 / 点击爆点 / 撒花 / 飘心
   ============================================================ */
(function (global) {
  'use strict';

  var cv, ctx, W = 0, H = 0, dpr = 1;
  var weather = [];   // 常驻天气粒子
  var parts = [];     // 一次性粒子
  var season = 'spring';
  var running = false, paused = false, rafId = 0, lastTs = 0;

  var COLORS = {
    petal: ['#f9b6cf', '#f48fb1', '#ffd9e6', '#e87fa8'],
    leaf: ['#e08a2e', '#d9453b', '#f6c243', '#b5651d'],
    snow: ['#ffffff', '#e8f4ff', '#cfe6f5'],
    fire: ['#fff59a', '#f6e05e', '#fffbcc'],
    star: ['#f6c243', '#fff3b0', '#ffd54f', '#fff'],
    heart: ['#d9453b', '#f08bb0', '#ff6b81'],
    confetti: ['#f6c243', '#d9453b', '#5fa845', '#67c1e8', '#f08bb0', '#fff8e8']
  };

  function resize() {
    dpr = Math.min(global.devicePixelRatio || 1, 1.5);
    W = cv.width = Math.floor(innerWidth * dpr);
    H = cv.height = Math.floor(innerHeight * dpr);
    cv.style.width = innerWidth + 'px';
    cv.style.height = innerHeight + 'px';
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  function makeWeather() {
    weather.length = 0;
    var n = Math.min(46, Math.floor(innerWidth / 22));
    for (var i = 0; i < n; i++) weather.push(newWeatherParticle(true));
  }

  function newWeatherParticle(spread) {
    var p = {
      x: rnd(0, W),
      y: spread ? rnd(0, H) : -20 * dpr,
      s: rnd(3, 7) * dpr,
      vy: rnd(0.25, 0.9) * dpr,
      vx: rnd(-0.35, 0.35) * dpr,
      rot: rnd(0, 6.28),
      vr: rnd(-0.05, 0.05),
      sway: rnd(0.4, 1.6),
      t: rnd(0, 100)
    };
    if (season === 'spring') { p.c = pick(COLORS.petal); p.kind = 'petal'; }
    else if (season === 'summer') { p.c = pick(COLORS.fire); p.kind = 'fly'; p.vy = rnd(-0.25, 0.25) * dpr; }
    else if (season === 'fall') { p.c = pick(COLORS.leaf); p.kind = 'petal'; p.vy = rnd(0.5, 1.3) * dpr; }
    else { p.c = pick(COLORS.snow); p.kind = 'snow'; }
    return p;
  }

  function burst(x, y, kind, count) {
    var pal = COLORS[kind] || COLORS.star;
    var n = count || 12;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + rnd(-0.3, 0.3);
      var sp = rnd(1.4, 4.2) * dpr;
      parts.push({
        x: x * dpr, y: y * dpr,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8 * dpr,
        g: 0.09 * dpr, s: rnd(3, 7) * dpr, c: pick(pal),
        life: 1, decay: rnd(0.014, 0.03), kind: kind === 'heart' ? 'heart' : 'square'
      });
    }
  }

  function confetti(n) {
    n = n || 90;
    for (var i = 0; i < n; i++) {
      parts.push({
        x: rnd(0, W), y: rnd(-H * 0.3, 0),
        vx: rnd(-1, 1) * dpr, vy: rnd(1.5, 4.5) * dpr, g: 0.04 * dpr,
        s: rnd(4, 9) * dpr, c: pick(COLORS.confetti),
        life: 1, decay: 0.004, kind: 'square', rot: rnd(0, 6), vr: rnd(-.2, .2)
      });
    }
  }

  function floatHearts(x, y, n) {
    for (var i = 0; i < (n || 6); i++) {
      parts.push({
        x: x * dpr + rnd(-20, 20) * dpr, y: y * dpr,
        vx: rnd(-0.4, 0.4) * dpr, vy: rnd(-1.8, -0.9) * dpr, g: -0.008 * dpr,
        s: rnd(5, 10) * dpr, c: pick(COLORS.heart),
        life: 1, decay: 0.012, kind: 'heart'
      });
    }
  }

  function drawHeart(x, y, s, c) {
    ctx.fillStyle = c;
    var u = Math.max(1, s / 4);
    // 8x8 像素心形
    var grid = [
      '.11..11.',
      '11111111',
      '11111111',
      '11111111',
      '.111111.',
      '..1111..',
      '...11...',
      '........'
    ];
    for (var gy = 0; gy < 8; gy++) for (var gx = 0; gx < 8; gx++) {
      if (grid[gy][gx] === '1') ctx.fillRect(x + (gx - 4) * u, y + (gy - 4) * u, u, u);
    }
  }

  function drawPetal(p) {
    ctx.fillStyle = p.c;
    var u = p.s / 2;
    ctx.fillRect(p.x, p.y, u * 2, u);
    ctx.fillRect(p.x + u * 0.5, p.y - u, u, u);
    ctx.fillRect(p.x + u * 0.5, p.y + u, u, u);
  }

  function scheduleFrame() {
    if (!running || paused || document.hidden || rafId) return;
    rafId = requestAnimationFrame(frame);
  }

  function frame(ts) {
    rafId = 0;
    if (!running || paused || document.hidden) return;
    if (lastTs && ts - lastTs < 20) {
      scheduleFrame();
      return;
    }
    var scale = lastTs ? Math.min(2.4, Math.max(0.5, (ts - lastTs) / 16.67)) : 1;
    lastTs = ts;
    ctx.clearRect(0, 0, W, H);

    // 天气
    for (var i = 0; i < weather.length; i++) {
      var p = weather[i];
      p.t += 0.03 * scale;
      p.x += (p.vx + Math.sin(p.t) * p.sway * dpr * 0.35) * scale;
      p.y += p.vy * scale;
      if (p.kind === 'fly') {
        p.y += Math.sin(p.t * 1.7) * 0.6 * dpr * scale;
        ctx.globalAlpha = 0.5 + Math.sin(p.t * 4) * 0.5;
      } else ctx.globalAlpha = 0.85;

      if (p.kind === 'snow') { ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.s, p.s); }
      else if (p.kind === 'fly') { ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.s * 0.7, p.s * 0.7); }
      else drawPetal(p);

      if (p.y > H + 20 * dpr || p.x < -30 * dpr || p.x > W + 30 * dpr) weather[i] = newWeatherParticle(false);
    }
    ctx.globalAlpha = 1;

    // 一次性粒子
    for (var j = parts.length - 1; j >= 0; j--) {
      var q = parts[j];
      q.vy += q.g * scale; q.x += q.vx * scale; q.y += q.vy * scale; q.life -= q.decay * scale;
      if (q.rot != null) q.rot += q.vr * scale;
      if (q.life <= 0 || q.y > H + 40 * dpr) { parts.splice(j, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life));
      if (q.kind === 'heart') drawHeart(q.x, q.y, q.s * 1.6, q.c);
      else { ctx.fillStyle = q.c; ctx.fillRect(q.x, q.y, q.s, q.s); }
    }
    ctx.globalAlpha = 1;
    scheduleFrame();
  }

  function setSeason(s) { season = s; makeWeather(); }

  function setPaused(v) {
    paused = Boolean(v);
    if (paused) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      lastTs = 0;
    } else {
      lastTs = 0;
      scheduleFrame();
    }
  }

  function start(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    resize(); makeWeather();
    global.addEventListener('resize', function () { resize(); makeWeather(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        lastTs = 0;
      } else {
        lastTs = 0;
        scheduleFrame();
      }
    });
    if (!running) { running = true; scheduleFrame(); }
  }

  global.FX = {
    start: start, setSeason: setSeason, setPaused: setPaused,
    burst: burst, confetti: confetti, hearts: floatHearts
  };
})(window);
