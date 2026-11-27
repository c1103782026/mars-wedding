/* ============================================================
   可操作的像素角色（新郎带着新娘走） + 交互检测
   方向键 / WASD 移动，E / Enter / A 键交互
   ============================================================ */
(function (global) {
  'use strict';

  var W = 10, H = 14;

  function pad(rows) { return rows.map(function (r) { return (r + '..........').slice(0, W); }); }

  var DOWN0 = pad([
    '...hhhh...', '..hhhhhh..', '.hhhhhhhh.', '.hssssssh.', '.hse..esh.',
    '.hssssssh.', '..ssssss..', '...swws...', '..cccccc..', '.ccwwwwcc.',
    '.ccwffwcc.', '..cc..cc..', '..pp..pp..', '..oo..oo..'
  ]);
  var DOWN1 = DOWN0.slice(0, 12).concat(['...pppp...', '.oo....oo.']);

  var UP0 = pad([
    '...hhhh...', '..hhhhhh..', '.hhhhhhhh.', '.hhhhhhhh.', '.hhhhhhhh.',
    '.hhhhhhhh.', '..hhhhhh..', '...ssss...', '..cccccc..', '.cccccccc.',
    '.cccccccc.', '..cc..cc..', '..pp..pp..', '..oo..oo..'
  ]);
  var UP1 = UP0.slice(0, 12).concat(['...pppp...', '.oo....oo.']);

  var SIDE0 = pad([
    '...hhhh...', '..hhhhhh..', '.hhhhhhh..', '.hhsssss..', '.hhse.ss..',
    '.hhsssss..', '..ssssss..', '...sww....', '..cccccc..', '..cccwcc..',
    '..cccccc..', '...cc.c...', '...pp.p...', '...oo.oo..'
  ]);
  var SIDE1 = SIDE0.slice(0, 12).concat(['..pp..pp..', '.oo...oo..']);

  var PAL_GROOM = { h: '#241a12', s: '#f2c39a', e: '#231a10', g: '#c9a227', c: '#4a4a52', w: '#f7f3e8', f: '#f6c243', p: '#3b3b42', o: '#2a1b10' };
  var PAL_BRIDE = { h: '#1a1410', s: '#f7cfae', e: '#231a10', g: '#c9a227', c: '#fdfaf2', w: '#f3e6d0', f: '#f08bb0', p: '#fdfaf2', o: '#e7d3b6' };

  var cv, ctx, dpr = 1;
  var scale = 4;
  var groom = { x: 0, y: 0, dir: 'down', frame: 0, moving: false };
  var trail = [];
  var keys = {};
  var focusEl = null;
  var enabled = true;
  var frameRequest = 0;
  var lastStep = 0;
  var animT = 0;

  function resize() {
    dpr = Math.min(global.devicePixelRatio || 1, 2);
    cv.width = Math.floor(innerWidth * dpr);
    cv.height = Math.floor(innerHeight * dpr);
    cv.style.width = innerWidth + 'px';
    cv.style.height = innerHeight + 'px';
    ctx.imageSmoothingEnabled = false;
    scale = innerWidth < 640 ? 3 : 4;
    groom.x = Math.min(groom.x, innerWidth - 40);
    groom.y = Math.min(groom.y, innerHeight - 40);
  }

  // 默认出生点：水平居中、垂直落在城镇广场地面上（工具栏上方）
  function placeSpawn() {
    groom.x = innerWidth * 0.5 - W * scale / 2;
    groom.y = Math.max(40, Math.min(innerHeight - H * scale - 80, innerHeight * 0.72));
  }

  function drawChar(grid, x, y, pal, flip) {
    var s = scale * dpr;
    ctx.save();
    // 影子
    ctx.globalAlpha = .25; ctx.fillStyle = '#000';
    ctx.fillRect((x + 1) * dpr, (y + H * scale - 1) * dpr, (W - 2) * s, s * 0.8);
    ctx.globalAlpha = 1;
    if (flip) { ctx.translate((x * 2 + W * scale) * dpr, 0); ctx.scale(-1, 1); }
    for (var gy = 0; gy < H; gy++) {
      for (var gx = 0; gx < W; gx++) {
        var ch = grid[gy][gx];
        if (ch === '.') continue;
        var c = pal[ch]; if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect((x + gx * scale) * dpr, (y + gy * scale) * dpr, s, s);
      }
    }
    // 描边感：底部深线
    ctx.restore();
  }

  function gridFor(dir, frame) {
    if (dir === 'up') return frame ? UP1 : UP0;
    if (dir === 'down') return frame ? DOWN1 : DOWN0;
    return frame ? SIDE1 : SIDE0;
  }

  function rectOf(c) {
    return { left: c.x, top: c.y, right: c.x + W * scale, bottom: c.y + H * scale };
  }

  var HOT_SEL = '[data-go],.pf,.inv,#giftBox,.hall-shot img,.cp,#titleHeart';

  function checkInteract() {
    var r = rectOf(groom);
    var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    var best = null, bestD = 1e9;
    document.querySelectorAll(HOT_SEL).forEach(function (el) {
      if (!el.offsetParent && el.tagName !== 'IMG') return;
      var b = el.getBoundingClientRect();
      if (b.width === 0 || b.bottom < 0 || b.top > innerHeight) return;
      var ex = b.left + b.width / 2, ey = b.top + b.height / 2;
      var hit = !(r.right < b.left - 8 || r.left > b.right + 8 || r.bottom < b.top - 8 || r.top > b.bottom + 8);
      if (!hit) return;
      var d = Math.abs(cx - ex) + Math.abs(cy - ey);
      if (d < bestD) { bestD = d; best = el; }
    });
    if (best !== focusEl) {
      if (focusEl) focusEl.classList.remove('focus-hot');
      focusEl = best;
      if (focusEl) focusEl.classList.add('focus-hot');
    }

  }

  function interact() {
    if (focusEl) {
      focusEl.click();
      if (global.Chip) Chip.play('confirm');
      if (global.FX) {
        var b = focusEl.getBoundingClientRect();
        FX.burst(b.left + b.width / 2, b.top + b.height / 2, 'star', 10);
      }
      return true;
    }
    return false;
  }

  function loop(ts) {
    if (!enabled || !cv) { frameRequest = 0; return; }
    frameRequest = requestAnimationFrame(loop);
    ctx.clearRect(0, 0, cv.width, cv.height);

    var sp = innerWidth < 640 ? 2.4 : 3.1;
    var dx = 0, dy = 0;
    if (keys.left) dx -= sp;
    if (keys.right) dx += sp;
    if (keys.up) dy -= sp;
    if (keys.down) dy += sp;

    groom.moving = !!(dx || dy);
    if (groom.moving) {
      if (Math.abs(dx) > Math.abs(dy)) groom.dir = dx > 0 ? 'right' : 'left';
      else groom.dir = dy > 0 ? 'down' : 'up';
      groom.x = Math.max(2, Math.min(innerWidth - W * scale - 2, groom.x + dx));
      groom.y = Math.max(40, Math.min(innerHeight - H * scale - 6, groom.y + dy));
      animT += 1;
      if (animT % 9 === 0) groom.frame ^= 1;
      trail.push({ x: groom.x, y: groom.y, dir: groom.dir, frame: groom.frame });
      if (trail.length > 16) trail.shift();
      if (ts - lastStep > 300) {
        lastStep = ts;
        if (global.FX) FX.burst(groom.x + W * scale / 2, groom.y + H * scale, 'petal', 3);
      }
      checkInteract();
    } else {
      groom.frame = 0;
      if (animT % 40 === 0) checkInteract();
      animT++;
    }

    // 新娘：跟随轨迹
    var b = trail.length > 12 ? trail[0] : { x: groom.x + 26, y: groom.y, dir: groom.dir, frame: 0 };
    drawChar(gridFor(b.dir, b.frame), b.x, b.y, PAL_BRIDE, b.dir === 'left');
    drawChar(gridFor(groom.dir, groom.frame), groom.x, groom.y, PAL_GROOM, groom.dir === 'left');

    // 头顶爱心
    if (!groom.moving && Math.random() < 0.006 && global.FX) {
      FX.hearts(groom.x + W * scale / 2, groom.y, 2);
    }
  }

  var MAP = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right'
  };

  function bind() {
    addEventListener('keydown', function (e) {
      if (!enabled || e.target.closest('input, textarea, select, [role=dialog]')) return;
      var k = MAP[e.key];
      if (k) { keys[k] = true; e.preventDefault(); return; }
      if (e.key === 'Enter' && e.target.closest('#btnMusic')) return;
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') { if (interact()) e.preventDefault(); }
    });
    addEventListener('keyup', function (e) { var k = MAP[e.key]; if (k) keys[k] = false; });
    addEventListener('blur', function () { keys = {}; });
    addEventListener('resize', resize);

    // 虚拟摇杆
    var dpad = document.getElementById('dpad');
    if (dpad) {
      dpad.querySelectorAll('[data-dir]').forEach(function (btn) {
        var dir = btn.dataset.dir;
        var on = function (e) { e.preventDefault(); keys[dir] = true; };
        var off = function (e) { e.preventDefault(); keys[dir] = false; };
        btn.addEventListener('touchstart', on, { passive: false });
        btn.addEventListener('touchend', off);
        btn.addEventListener('touchcancel', off);
        btn.addEventListener('mousedown', on);
        btn.addEventListener('mouseup', off);
        btn.addEventListener('mouseleave', off);
      });
      dpad.querySelector('[data-key=a]').addEventListener('click', function (e) {
        e.preventDefault(); if (!interact() && global.Chip) Chip.play('click');
      });
      dpad.querySelector('[data-key=b]').addEventListener('click', function (e) {
        e.preventDefault();
        if (global.Game) Game.back();
      });
    }
  }

  function start() {
    cv = document.getElementById('player-canvas');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.id = 'player-canvas';
      cv.className = 'player-canvas';
      document.getElementById('game').appendChild(cv);
    }
    ctx = cv.getContext('2d');
    resize();
    placeSpawn();
    // 图片加载完成后布局可能变化，若小人还没动过则重新定位
    addEventListener('load', function () { if (!groom.moving) placeSpawn(); });
    bind();
    frameRequest = requestAnimationFrame(loop);
  }

  global.Player = {
    start: start,
    enable: function (v) {
      enabled = v;
      if (!v) {
        cancelAnimationFrame(frameRequest);
        frameRequest = 0;
        keys = {};
        if (focusEl) { focusEl.classList.remove('focus-hot'); focusEl = null; }
        if (ctx && cv) ctx.clearRect(0, 0, cv.width, cv.height);
      } else if (cv && !frameRequest) frameRequest = requestAnimationFrame(loop);
    },
    place: function (x, y) { groom.x = x; groom.y = y; trail.length = 0; },
    get pos() { return { x: groom.x, y: groom.y }; }
  };
})(window);
