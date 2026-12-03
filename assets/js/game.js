/* ============================================================
   主逻辑 · 星露谷婚礼请柬
   
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 配置 ----------------
     assets/js/config.js 随请柬公开。模板缺少个人配置时使用以下示例值。 */
  var CFG = global.SDW_CONFIG || {
    groom: '新郎',
    bride: '新娘',
    date: '2027/01/01 12:00:00',
    dateText: '2027 年 1 月 1 日 · 星期五',
    timeText: '中午 12:00',
    dateNote: '',
    place: '酒店名称（宴会厅）',
    address: '酒店详细地址',
    mapPlace: '酒店名称',
    parkingText: '',
    hallText: '婚礼 · 中午 12:00',
    onlineReplies: false
  };
  var eventName = CFG.eventName || '婚礼';

  // 婚礼日期统一从配置解析，源码里不留任何真实日期
  var WEDDING_DATE = (function () {
    var raw = String(CFG.date || '');
    // 配置中的钟点固定为北京时间，不受宾客设备的时区影响。
    if (/^\d{4}[-/]\d{2}[-/]\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) {
      raw = raw.replace(/\//g, '-').replace(' ', 'T') + '+08:00';
    }
    var d = new Date(raw);
    return isNaN(d.getTime()) ? new Date() : d;
  })();
  // 通过 UTC 读出北京时间的年月日和钟点，不依赖访客设备的时区。
  function beijingCalendar(instant) {
    return new Date(instant.getTime() + 8 * 3600 * 1000);
  }
  var WEDDING_LOCAL = beijingCalendar(WEDDING_DATE);
  var WEDDING_DAY = WEDDING_LOCAL.getUTCDate();
  var WEDDING_TIME = CFG.timeText ||
    ('0' + WEDDING_LOCAL.getUTCHours()).slice(-2) + ':' + ('0' + WEDDING_LOCAL.getUTCMinutes()).slice(-2);

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------------- 图片路径：真图优先，缺失时自动回退示例图 ----------------
     定制照片放 assets/img/，模板示例图放 assets/img.example/。
     启动时探测一次：有真图用真图，没有就自动切示例图 ——
     这样别人 clone 下来「打开就能看到完整画面」，不会满屏裂图。 */
  var IMG_BASE = 'assets/img/';
  var WEBP_OK = (function () {
    try {
      var c = document.createElement('canvas');
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  })();
  function imgPath(rel) {
    var versioned = rel.indexOf('/') === -1 || rel.indexOf('thumbs/') !== -1 || rel.indexOf('mobile/') === 0 || rel.indexOf('webp/') === 0 || rel.indexOf('album/') === 0 || rel.indexOf('bonus/') === 0;
    var version = CFG.artVersion && versioned ? '?v=' + encodeURIComponent(CFG.artVersion) : '';
    return IMG_BASE + rel + version;
  }

  function displayImage(rel) {
    var small = CFG.mobileImages && CFG.mobileImages[rel];
    if (small && matchMedia('(max-width: 760px)').matches) return imgPath(small);
    if (WEBP_OK) {
      var webp = CFG.webpImages && CFG.webpImages[rel];
      if (webp) return imgPath(webp);
      if ((rel.indexOf('album/') === 0 || rel.indexOf('bonus/') === 0) && rel.indexOf('album/thumbs/') !== 0 && rel.slice(-4) === '.jpg') {
        var slash = rel.indexOf('/');
        return imgPath(rel.slice(0, slash + 1) + 'webp/' + rel.slice(slash + 1, -4) + '.webp');
      }
    }
    return imgPath(rel);
  }

  var photoPromises = Object.create(null);
  var decodedPhotos = Object.create(null);
  var bgQueue = [];
  var activeBgLoads = 0;
  var activeHighLoads = 0;
  var MAX_BG_LOADS = 2;

  function resolveUrl(url) {
    try { return new URL(url, document.baseURI).href; } catch (e) { return url; }
  }
  function getDecodedPhoto(url) {
    return url ? decodedPhotos[resolveUrl(url)] : null;
  }
  function pumpBgQueue() {
    if (activeHighLoads > 0) return;
    while (activeBgLoads < MAX_BG_LOADS && bgQueue.length) {
      var job = bgQueue.shift();
      if (!job || job.started) continue;
      job.start();
    }
  }
  function preloadPhoto(url, high) {
    if (!url) return Promise.resolve(null);
    var key = resolveUrl(url);
    if (decodedPhotos[key]) return Promise.resolve(decodedPhotos[key]);
    var existing = photoPromises[key];
    if (existing) {
      if (high && existing._promote) existing._promote();
      return existing;
    }
    var job = { started: false, isHigh: Boolean(high) };
    var promoteFn = null;
    var p = new Promise(function (resolve) {
      function run() {
        if (job.started) return;
        job.started = true;
        if (job.isHigh) activeHighLoads++;
        else activeBgLoads++;
        var img = new Image();
        img.decoding = 'async';
        if ('fetchPriority' in img) img.fetchPriority = job.isHigh ? 'high' : 'low';
        function settle(ok) {
          if (job.isHigh) activeHighLoads = Math.max(0, activeHighLoads - 1);
          else activeBgLoads = Math.max(0, activeBgLoads - 1);
          if (ok) decodedPhotos[key] = img;
          else delete photoPromises[key];
          pumpBgQueue();
          resolve(ok ? img : null);
        }
        img.onload = function () {
          if (img.decode) img.decode().then(function () { settle(true); }, function () { settle(true); });
          else settle(true);
        };
        img.onerror = function () { settle(false); };
        img.src = key;
      }
      job.start = run;
      promoteFn = function () {
        if (job.isHigh) return;
        job.isHigh = true;
        if (!job.started) run();
      };
      if (job.isHigh) run();
      else {
        bgQueue.push(job);
        pumpBgQueue();
      }
    });
    p._promote = promoteFn;
    photoPromises[key] = p;
    return p;
  }

  function pickImageBase(cb) {
    // 已打包的请柬可直接从文件打开，采用配置中的图片目录。
    if (CFG.imageBase) { IMG_BASE = CFG.imageBase; cb(); return; }
    var settled = false;
    function done(base) { if (settled) return; settled = true; IMG_BASE = base; cb(); }
    // 用 fetch 而不是 new Image()：<img> 加载失败会在控制台留下红色 404，
    // 而 fetch 拿到 404 只是普通响应，不会污染控制台（无真图是预期内的情况）。
    try {
      fetch('assets/img/town.jpg', { method: 'HEAD' })
        .then(function (r) { done(r.ok ? 'assets/img/' : 'assets/img.example/'); })
        .catch(function () { done('assets/img.example/'); });   // file:// 等场景
    } catch (e) { done('assets/img.example/'); }
    setTimeout(function () { done(IMG_BASE); }, 2500);   // 兜底：探测超时就维持默认
  }

  function applySceneBg(el, high) {
    var rel = el.getAttribute('data-bg');
    if (!rel) return Promise.resolve(null);
    var absUrl = resolveUrl(displayImage(rel));
    var artwork = "url('" + absUrl + "')";
    if (!el.dataset.preview) {
      return preloadPhoto(absUrl, high).then(function (ok) {
        if (ok) { el.style.backgroundImage = artwork; el.classList.add('bg-ready'); }
        return ok;
      });
    }
    el.style.setProperty('--scene-art', artwork);
    el.style.setProperty('--scene-preview', "url('" + el.dataset.preview + "')");
    return preloadPhoto(absUrl, high).then(function (ok) {
      if (ok) el.classList.add('bg-ready');
      return ok;
    });
  }

  // 把 index.html 里的 data-img / data-bg 占位替换成真实路径
  function applyImages() {
    var saveData = navigator.connection && navigator.connection.saveData;
    var activeSceneEl = $('.scene.is-active');
    $$('img[data-img]').forEach(function (el) {
      var url = displayImage(el.getAttribute('data-img'));
      if (!el.getAttribute('src')) {
        if (el.closest('.scene') === activeSceneEl) el.src = url;
        else preloadPhoto(url, false).then(function (decoded) { if (decoded) el.src = url; });
        return;
      }
      // 大屏使用原图；请求失败时继续保留页面自带的头像。
      if (matchMedia('(min-width: 761px)').matches && !saveData) {
        preloadPhoto(url, false).then(function (decoded) { if (decoded) el.src = url; });
      }
    });
    $$('[data-bg]').forEach(function (el) {
      var parentScene = el.closest('.scene');
      var isVisibleNow = !parentScene || parentScene === activeSceneEl;
      applySceneBg(el, isVisibleNow);
    });
    var og = document.querySelector('meta[property="og:image"]');
    if (og && !/^https?:\/\//i.test(og.content)) {
      og.setAttribute('content', new URL(imgPath('wedding.jpg'), document.baseURI).href);
    }
  }

  var state = {
    scene: 'title',
    gold: 0,
    season: 'spring',
    seasonIdx: 0,
    night: false,
    items: {},
    fish: 0,
    ach: {}
  };
  var SEASONS = [
    { key: 'spring', name: '春', icon: '🌸' },
    { key: 'summer', name: '夏', icon: '🌻' },
    { key: 'fall', name: '秋', icon: '🍁' },
    { key: 'winter', name: '冬', icon: '❄️' }
  ];

  /* ---------------- 文案数据 ---------------- */
  var TALK = {
    groom: [
      '嘿！欢迎来到我们的像素小镇。',
      '新的一年，我要和' + CFG.bride + '一起开启新的存档。',
      (WEDDING_LOCAL.getUTCMonth() + 1) + ' 月 ' + WEDDING_DAY + ' 日，' + WEDDING_TIME + '，' + CFG.place + ' —— 期待和你见面！'
    ],
    bride: [
      '呀，被你发现了～我正在给花环加最后一朵郁金香。',
      '谢谢你来到这里，愿新的一年和每一个你都有好事发生。',
      eventName + '那天，把笑容和祝福带来，就是最好的礼物！'
    ],
    npc: [
      '「镇长刘易斯」：这场' + eventName + '，是火星镇今年最热闹的事！',
      '「皮埃尔」：喜糖我这儿有优惠，只对' + eventName + '客人开放哦。',
      '「威利」：我钓了条传说之鱼，当作贺礼放进汤里了。',
      '「艾米丽」：他们的好感度，早就满十颗心啦～'
    ]
  };

  var hasPhotoAlbum = Array.isArray(CFG.album) && CFG.album.length > 0;
  var ITEMS = hasPhotoAlbum ? CFG.album.map(function (photo) {
    return {
      img: 'album/' + photo.file,
      thumb: 'album/thumbs/' + photo.file,
      lab: photo.title
    };
  }) : [
    { img: 'town.jpg', lab: '火星镇' },
    { img: 'hall.jpg', lab: '婚礼礼堂' }
  ];

  var GIFTS = [
    '钓到一条【传说之鱼】—— 象征你会遇到超难得的好运！',
    '挖到一颗【彩虹贝壳】—— 未来一年桃花与财运双开！',
    '收获一株【甜豌豆】—— 甜蜜值 +100，请转赠给你喜欢的人。',
    '获得【女王的果冻】—— 今年所有的努力都会有回报。',
    '拾到一枚【古董】—— 你会遇到一段值得珍藏很久的关系。',
    '摘到【春季野花】—— 新的开始正在路上，别急。',
    '得到【咖啡】—— 精力 +50，明天会比今天更有劲儿。',
    '发现【星之果实】—— 大吉！许下的愿望有 99% 会实现。',
    '收到【南瓜派】—— 会有人在你不知道的时候偷偷关心你。',
    '获得【幸运戒指】—— 出门捡钱的那种运气，用三天。',
    '钓上一只【旧靴子】—— 别急，下一杆就是好运（真的）。',
    '得到【彩虹玉】—— 财源广进，红包收不停。'
  ];

  var BLESSINGS = [
    '愿你们往后的每一天，都比今天更相爱。',
    '愿柴米油盐里，也藏着说不完的甜。',
    '愿你们吵完架，还是想牵对方的手。',
    '愿岁月慢一点，让你们多陪彼此久一点。',
    '愿你们互为归宿，也互为最好的朋友。',
    '愿余生风雨有人挡，欢喜有人共享。',
    '愿你们的家，永远亮着一盏等彼此的灯。',
    // '愿孩子像他，笑起来像你，或者反过来。',
    '愿你们老去时，还能一起晒着太阳说年轻事。',
    '愿好运常敲门，红包收不停，烦恼绕道走。',
    '星露谷永远会有下一个春天，你也是。',
    '愿你们走到哪，都是别人眼里的神仙眷侣。',
    '愿这一生，有人懂你的奇奇怪怪，陪你可可爱爱。',
    '愿三餐四季，皆有彼此；山川湖海，皆成回忆。',
    '愿你们的爱，经得起平淡，也接得住浪漫。',
    '愿所有等待都值得，所有奔赴都有回应。',
    '愿你们把寻常日子，过成别人羡慕的故事。'
  ];

  /* ---------------- Toast / 成就 ---------------- */
  function toast(msg, icon) {
    var wrap = $('#toastWrap');
    var d = document.createElement('div');
    d.className = 'toast';
    d.innerHTML = '<span>' + (icon || '✨') + '</span><span>' + msg + '</span>';
    wrap.appendChild(d);
    setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); }, 4000);
    return d;
  }
  function achieve(name, formerName) {
    if (state.ach[name] || (formerName && state.ach[formerName])) return;
    state.ach[name] = 1;
    Chip.play('achieve');
    FX.confetti(70);
    toast('获得成就「' + name + '」', '🏆');
    addGold(50);
  }
  var lastBless = -1;
  function showBlessing() {
    var i;
    do { i = (Math.random() * BLESSINGS.length) | 0; } while (BLESSINGS.length > 1 && i === lastBless);
    lastBless = i;
    FX.confetti(80);
    Chip.play('achieve');
    modal('💝 一份祝福送达', '<p class="bless">' + BLESSINGS[i] + '</p>');
  }
  function addGold(n) {
    state.gold += n;
    var el = $('#hudGold');
    el.textContent = state.gold;
    el.parentNode.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
      { duration: 280 }
    );
    Chip.play('coin');
    saveState();
  }

  /* ---------------- 对话系统 ---------------- */
  var dlg = { queue: [], typing: false, timer: null, full: '', idx: 0 };
  function say(lines, who) {
    var faces = { groom: 'groom.jpg', bride: 'bride.jpg', npc: 'town.jpg' };
    var names = { groom: CFG.groom, bride: CFG.bride, npc: '火星镇村民' };
    var face = faces[who] || faces.groom;
    var portrait = $('.title-couple img[data-img="' + face + '"]');
    $('#dlgFace').src = (portrait ? portrait.src : $('.title-town').dataset.preview) || displayImage(face);
    $('#dlgName').textContent = names[who] || '？？？';
    dlg.queue = [].concat(lines);
    $('#dialogue').classList.add('show');
    nextLine();
  }
  function nextLine() {
    if (dlg.timer) clearInterval(dlg.timer);
    if (!dlg.queue.length) { $('#dialogue').classList.remove('show'); return; }
    dlg.full = dlg.queue.shift(); dlg.idx = 0; dlg.typing = true;
    var el = $('#dlgText'); el.textContent = '';
    $('#dlgNext').style.visibility = 'hidden';
    dlg.timer = setInterval(function () {
      el.textContent = dlg.full.slice(0, ++dlg.idx);
      if (dlg.idx % 2 === 0) Chip.play('text');
      if (dlg.idx >= dlg.full.length) {
        clearInterval(dlg.timer); dlg.typing = false;
        $('#dlgNext').style.visibility = 'visible';
      }
    }, 42);
  }
  function dlgAdvance() {
    if (dlg.typing) {
      clearInterval(dlg.timer); dlg.typing = false;
      $('#dlgText').textContent = dlg.full;
      $('#dlgNext').style.visibility = 'visible';
    } else { Chip.play('click'); nextLine(); }
  }

  /* ---------------- 弹窗 ---------------- */
  function restoreModalPanel() {
    var panel = $('#modalBody > [data-modal-panel]');
    if (!panel) return;
    if (panel.id === 'fishGame' && fish.on) {
      fish.on = false;
      cancelAnimationFrame(fish.raf);
      $('#btnFish').textContent = '抛竿';
    }
    $('#panelStash').appendChild(panel);
  }
  function syncFxState() {
    if (!global.FX || !FX.setPaused) return;
    FX.setPaused(document.body.classList.contains('modal-open') || (state.scene === 'album' && hasPhotoAlbum));
  }

  function modal(title, content) {
    restoreModalPanel();
    $('#modal').classList.remove('gallery-open');
    $('#modalTitle').textContent = title;
    if (typeof content === 'string') $('#modalBody').innerHTML = content;
    else $('#modalBody').replaceChildren(content);
    document.body.classList.add('modal-open');
    $('#modal').classList.add('show');
    syncFxState();
    PixIcon.mount($('#modalBody'));
    Chip.play('open');
  }
  function closeModal() {
    restoreModalPanel();
    document.body.classList.remove('modal-open');
    $('#modal').classList.remove('show', 'gallery-open');
    syncFxState();
    Chip.play('cancel');
  }

  function warmAlbumPhotos(list, start, count) {
    if (navigator.connection && navigator.connection.saveData) return;
    for (var offset = 0; offset < Math.min(count, list.length); offset++) {
      var item = list[(start + offset) % list.length];
      if (item) preloadPhoto(displayImage(item.img), false);
    }
  }

  // 图鉴画廊：点开图片后可左右切换查看
  function albumModal(list, idx, opts) {
    restoreModalPanel();
    opts = opts || {};
    var cur = idx;
    var paintToken = 0;
    var body = $('#modalBody');
    body.innerHTML = '<div class="gal">' +
      '<div class="gal-stage"><img class="gal-img" alt=""><span class="gal-loading" aria-hidden="true">载入中…</span></div>' +
      '<button class="gal-btn gal-prev" type="button" aria-label="上一张">◀</button>' +
      '<button class="gal-btn gal-next" type="button" aria-label="下一张">▶</button>' +
      '</div>';
    var stage = $('.gal-stage', body);
    var stageImg = $('.gal-img', stage);
    var isWeddingAlbum = hasPhotoAlbum && list === ITEMS;
    stageImg.classList.toggle('wedding-photo', isWeddingAlbum);

    function showPhoto(src, alt) {
      stageImg.alt = alt;
      if (stageImg.src !== src) stageImg.src = src;
    }

    function warmNeighbors(centerIdx) {
      var nextItem = list[(centerIdx + 1) % list.length];
      var prevItem = list[(centerIdx - 1 + list.length) % list.length];
      if (nextItem) preloadPhoto(displayImage(nextItem.img), false);
      if (prevItem && prevItem !== nextItem) preloadPhoto(displayImage(prevItem.img), false);
    }

    function paint() {
      var it = list[cur];
      if (!it) return;
      var token = ++paintToken;
      if (opts.onView) opts.onView(cur);
      $('#modalTitle').textContent = it.lab + ' · ' + (cur + 1) + ' / ' + list.length;
      var fullUrl = resolveUrl(displayImage(it.img));
      var ready = getDecodedPhoto(fullUrl);
      if (ready) {
        stage.classList.remove('is-loading');
        showPhoto(ready.src, it.lab);
        warmNeighbors(cur);
        return;
      }
      // 隐藏插画缩略图与原图同比例，可先行平滑预览；婚纱卡片为方形裁剪，避免尺寸闪跳先展示加载态
      if (!isWeddingAlbum && it.thumb) showPhoto(resolveUrl(imgPath(it.thumb)), it.lab);
      else { stageImg.removeAttribute('src'); stageImg.alt = ''; }
      stage.classList.add('is-loading');
      preloadPhoto(fullUrl, true).then(function (decoded) {
        if (token !== paintToken) return;
        stage.classList.remove('is-loading');
        if (decoded) showPhoto(decoded.src, it.lab);
        else showPhoto(fullUrl, it.lab);
        warmNeighbors(cur);
      });
    }
    $('.gal-prev', body).addEventListener('click', function () {
      cur = (cur - 1 + list.length) % list.length; paint();
    });
    $('.gal-next', body).addEventListener('click', function () {
      cur = (cur + 1) % list.length; paint();
    });
    paint();
    document.body.classList.add('modal-open');
    $('#modal').classList.add('show', 'gallery-open');
    syncFxState();
    Chip.play('open');
  }

  /* ---------------- 场景路由 ---------------- */
  function go(scene, silent) {
    var scenes = $$('.scene');
    scene = scene || 'title';
    if (scene !== 'title' && !scenes.some(function (el) { return el.dataset.scene === scene; })) {
      scene = 'title';
      history.replaceState(null, '', '#title');
    }
    if (!silent) Chip.play('confirm');
    state.scene = scene;
    if (scene === 'title') {
      $('#screen-title').classList.add('is-active');
      $('#world').classList.remove('is-active');
      scenes.forEach(function (s) { s.classList.remove('is-active'); });
    } else {
      $('#screen-title').classList.remove('is-active');
      $('#world').classList.add('is-active');
      scenes.forEach(function (s) {
        s.classList.toggle('is-active', s.dataset.scene === scene);
        if (s.dataset.scene === scene) s.scrollTop = 0;
      });
    }
    $$('.slot').forEach(function (b) {
      var active = b.dataset.go === scene;
      b.classList.toggle('on', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    $('#game').classList.toggle('in-album', scene === 'album' && hasPhotoAlbum);
    syncFxState();
    if (scene !== 'title' && imagePathsReady) {
      var targetSceneEl = scenes.find(function (el) { return el.dataset.scene === scene; });
      if (targetSceneEl) {
        var bgEl = $('.scene-bg[data-bg]', targetSceneEl);
        if (bgEl && !bgEl.classList.contains('bg-ready')) applySceneBg(bgEl, true);
        $$('img[data-img]', targetSceneEl).forEach(function (imgEl) {
          if (!imgEl.getAttribute('src')) {
            var imgUrl = displayImage(imgEl.getAttribute('data-img'));
            preloadPhoto(imgUrl, true).then(function (decoded) {
              imgEl.src = decoded ? decoded.src : imgUrl;
            });
          }
        });
      }
    }
    if (scene === 'album') {
      if (imagePathsReady && !$('#inventory').firstElementChild) renderInventory();
      warmAlbumPhotos(ITEMS, 0, ITEMS.length);
      if (viewedAllItems()) warmAlbumPhotos(HIDDEN_LIST, 0, HIDDEN_LIST.length);
    }
    if (scene === 'board') renderBoard();
    if (scene === 'quest') { tickCountdown(true); renderRsvp(); }
    $('#hud').classList.add('show');
    $('#toolbar').classList.add('show');
    if (scene !== 'title' || location.hash) location.hash = scene;
  }
  function back() { go('title'); }

  /* ---------------- 倒计时 ---------------- */
  var target = WEDDING_DATE;
  var startRef = new Date(target.getTime() - 90 * 86400000); // 进度条起点：婚礼前 90 天
  var prevCd = { d: '', h: '', m: '', s: '', w: '', tip: '' };
  function setTextCached(el, key, cache, val) {
    if (cache[key] === val) return;
    cache[key] = val;
    el.textContent = val;
  }
  function tickCountdown(force) {
    if (!force && state.scene !== 'quest') return;
    var now = new Date();
    var d = target - now;
    if (d < 0) {
      setTextCached($('#cdD'), 'd', prevCd, '00');
      setTextCached($('#cdH'), 'h', prevCd, '00');
      setTextCached($('#cdM'), 'm', prevCd, '00');
      setTextCached($('#cdS'), 's', prevCd, '00');
      setTextCached($('#cdTip'), 'tip', prevCd, '今天就是好日子 —— 我们在' + CFG.place + '等你！');
      if (prevCd.w !== '100%') { prevCd.w = '100%'; $('#cdBar').style.width = '100%'; }
      return;
    }
    var s = Math.floor(d / 1000);
    var dd = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600),
      mm = Math.floor(s % 3600 / 60), ss = s % 60;
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    setTextCached($('#cdD'), 'd', prevCd, p2(dd));
    setTextCached($('#cdH'), 'h', prevCd, p2(hh));
    setTextCached($('#cdM'), 'm', prevCd, p2(mm));
    setTextCached($('#cdS'), 's', prevCd, p2(ss));
    var total = target - startRef, done = now - startRef;
    var w = Math.max(2, Math.min(100, done / total * 100)).toFixed(1) + '%';
    if (prevCd.w !== w) { prevCd.w = w; $('#cdBar').style.width = w; }
  }

  /* ---------------- HUD 时钟 ---------------- */
  var prevClk = { time: '', deg: '', season: '', week: '' };
  function tickClock() {
    var now = beijingCalendar(new Date());
    var h = now.getUTCHours(), m = now.getUTCMinutes();
    var ap = h < 12 ? 'am' : 'pm';
    var h12 = h % 12 || 12;
    var tStr = h12 + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
    setTextCached($('#hcTime'), 'time', prevClk, tStr);
    var deg = 'rotate(' + (-90 + ((h * 60 + m) % 720) / 720 * 180) + 'deg)';
    if (prevClk.deg !== deg) { prevClk.deg = deg; $('#hcHand').style.transform = deg; }
    var wk = ['日', '一', '二', '三', '四', '五', '六'][now.getUTCDay()];
    setTextCached($('#hcSeason'), 'season', prevClk, (now.getUTCMonth() + 1) + '月' + now.getUTCDate() + '日');
    setTextCached($('#hcWeek'), 'week', prevClk, now.getUTCFullYear() + '年 · 星期' + wk);
  }

  /* ---------------- 季节 / 昼夜 ---------------- */
  function setSeason(idx, silent) {
    state.seasonIdx = (idx + 4) % 4;
    var s = SEASONS[state.seasonIdx];
    state.season = s.key;
    document.body.className = document.body.className.replace(/season-\w+/, 'season-' + s.key);
    $('#btnSeason').textContent = s.icon;
    FX.setSeason(s.key);
    // 首次设置季节时静默，手动切换时给出提示。
    if (!silent) {
      toast('季节切换：' + s.name + '天 ' + s.icon, s.icon);
      Chip.play('open');
    }
  }
  function toggleNight(v) {
    state.night = v == null ? !state.night : v;
    document.body.classList.toggle('night', state.night);
    $('#btnNight').textContent = state.night ? '🌙' : '🌞';
  }

  /* ---------------- 渲染：背包图鉴 ---------------- */
  // 金币 / 图鉴 / 成就 本地缓存（localStorage 跨微信重建 webview 保留，刷新也不丢）
  var STATE_KEY = 'sdv-wedding-state-v1';
  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ gold: state.gold, items: state.items, ach: state.ach }));
    } catch (e) {}
  }
  function loadState() {
    try {
      var s = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (s && typeof s === 'object') {
        if (typeof s.gold === 'number') state.gold = s.gold;
        if (s.items && typeof s.items === 'object') state.items = s.items;
        if (s.ach && typeof s.ach === 'object') state.ach = s.ach;
      }
    } catch (e) {}
  }
  var HIDDEN_LIST = [
    { img: 'bonus/forever.jpg', lab: '永远在一起' },
    { img: 'bonus/ending.jpg', lab: '隐藏结局' },
    { img: 'bonus/rose.jpg', lab: '玫瑰时刻' }
  ];
  if (hasPhotoAlbum) HIDDEN_LIST.forEach(function (it) { it.thumb = 'thumbs/' + it.img; });
  // 查看一张图鉴：累计已查看、给金币，集齐则解锁隐藏图片
  function itemKey(i) { return hasPhotoAlbum ? ITEMS[i].img : i; }
  function viewedAllItems() {
    return ITEMS.every(function (_, i) { return Boolean(state.items[itemKey(i)]); });
  }
  function viewItem(i) {
    var key = itemKey(i);
    if (state.items[key]) return;
    state.items[key] = 1; addGold(10);
    if (viewedAllItems()) unlockHidden();
  }
  function unlockHidden() {
    achieve('图鉴大师');
    var box = $('#inventory');
    $$('.inv.locked', box).forEach(function (l, k) {
      var h = HIDDEN_LIST[k] || HIDDEN_LIST[0];
      l.classList.remove('locked');
      l.disabled = false;
      l.removeAttribute('title');
      l.innerHTML = '<img loading="eager" decoding="async" src="' + imgPath(h.thumb || h.img) + '" alt=""><span class="inv-lab">' + h.lab + '</span>';
      l.addEventListener('click', function () { albumModal(HIDDEN_LIST, k); });
    });
    warmAlbumPhotos(HIDDEN_LIST, 0, HIDDEN_LIST.length);
  }
  function renderInventory() {
    var box = $('#inventory');
    box.classList.toggle('photo-album', hasPhotoAlbum);
    if (hasPhotoAlbum) $('#albumHint').textContent = '点开合照即可翻页，看完 ' + ITEMS.length + ' 张可解锁小镇插画。';
    box.innerHTML = ITEMS.map(function (it, i) {
      var loading = it.thumb ? 'eager' : 'lazy';
      return '<button class="inv" type="button" data-i="' + i + '"><img loading="' + loading + '" decoding="async" src="' +
        esc(imgPath(it.thumb || it.img)) + '" alt=""><span class="inv-lab">' + esc(it.lab) + '</span></button>';
    }).join('') + HIDDEN_LIST.map(function () {
      return '<button class="inv bonus locked" type="button" disabled title="小镇插画尚未解锁">?</button>';
    }).join('');
    $$('.inv[data-i]', box).forEach(function (el) {
      el.addEventListener('click', function () {
        // 通过画廊打开，并在每次查看（含左右切换）时累计解锁进度
        albumModal(ITEMS, +el.dataset.i, { onView: viewItem });
      });
    });
    // 还原：若此前已集齐图鉴，重新进入时直接恢复隐藏图片解锁
    if (viewedAllItems()) unlockHidden();
  }

  /* ---------------- 礼物盒 ---------------- */
  function openGift() {
    var box = $('#giftBox');
    if (box.classList.contains('shake')) return;
    box.classList.add('shake');
    Chip.play('open');
    setTimeout(function () {
      box.classList.remove('shake');
      if (state.scene !== 'album' || $('#modal').classList.contains('show')) return;
      var g = GIFTS[(Math.random() * GIFTS.length) | 0];
      modal('🎁 小镇的礼物', '<p class="bless">' + esc(g) + '</p>');
      var b = box.getBoundingClientRect();
      FX.burst(b.left + b.width / 2, b.top + b.height / 2, 'star', 22);
      addGold(8);
      achieve('开箱幸运儿');
    }, 460);
  }

  /* ---------------- 留言板（写入服务器文件，人人可见，支持增删） ---------------- */
  var LSKEY = 'sdv-wedding-wishes-v1';
  function loadWishesLocal() {
    try { return JSON.parse(localStorage.getItem(LSKEY) || '[]'); } catch (e) { return []; }
  }
  function saveWishesLocal(list) {
    try { localStorage.setItem(LSKEY, JSON.stringify(list.slice(-60))); } catch (e) { }
  }
  // 读取：优先服务器，失败回退本地浏览器
  function fetchWishes(cb) {
    fetch('api/wishes', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { if (d && d.ok) cb(d.list || [], true); else throw 0; })
      .catch(function () { cb(loadWishesLocal(), false); });
  }
  function renderBoard() {
    if (CFG.onlineReplies === false) return;
    fetchWishes(function (list) {
      var box = $('#board');
      if (!list.length) {
        box.innerHTML = '<div class="note-empty">木板上还空着 —— 来当第一个留下祝福的村民吧 📌</div>';
        return;
      }
      box.innerHTML = list.slice().reverse().map(function (w) {
        var id = esc(w.id || '');
        return '<div class="note" data-id="' + id + '">' +
          (location.search.indexOf('dev=') >= 0 ? '<button class="note-del" title="撕下留言" data-del="' + id + '">✕</button>' : '') +
          '<i></i><b>' + esc(w.n) + '</b>' + esc(w.t) + '</div>';
      }).join('');
    });
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function addWish() {
    var n = $('#wishName').value.trim() || '神秘村民';
    var t = $('#wishText').value.trim();
    if (!t) { Chip.play('error'); toast('先写点祝福再钉上去呀～', '✏️'); return; }
    $('#wishText').value = '';
    Chip.play('confirm'); addGold(15);
    toast('祝福已钉在公告板上！', '📌');
    FX.confetti(50);
    achieve('公告板留名');
    // 写入服务器；若服务器不可用则回退到本地浏览器
    fetch('api/wishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ n: n, t: t })
    })
      .then(function (r) { if (!r.ok) throw 0; renderBoard(); })
      .catch(function () {
        var list = loadWishesLocal();
        list.push({ id: 'local-' + Date.now(), n: n, t: t, ts: Date.now() });
        saveWishesLocal(list); renderBoard();
      });
  }
  function deleteWish(id) {
    fetch('api/wishes/' + encodeURIComponent(id), { method: 'DELETE' })
      .then(function (r) { if (!r.ok) throw 0; renderBoard(); })
      .catch(function () {
        var list = loadWishesLocal().filter(function (x) { return x.id !== id; });
        saveWishesLocal(list); renderBoard();
      });
  }

  /* ---------------- 任务日志：日历 + 出席回复 ---------------- */
  function renderCalendar() {
    var grid = $('#calGrid'); if (!grid) return;
    // 年月与「戴戒指的那天」都从配置解析，源码不写死日期
    var y = WEDDING_LOCAL.getUTCFullYear(), m = WEDDING_LOCAL.getUTCMonth();
    var first = new Date(y, m, 1).getDay();
    var days = new Date(y, m + 1, 0).getDate();
    var html = '';
    for (var i = 0; i < first; i++) html += '<span class="cal-cell empty"></span>';
    for (var d = 1; d <= days; d++) {
      html += '<span class="cal-cell' + (d === WEDDING_DAY ? ' wed' : '') + '">' + d + (d === WEDDING_DAY ? '<i>💍</i>' : '') + '</span>';
    }
    grid.innerHTML = html;
    var head = $('#calHead'); if (head) head.textContent = y + ' 年 ' + (m + 1) + ' 月';
  }

  var RSVP_LS = 'sdv-wedding-rsvp-v1';
  function loadRsvpLocal() { try { return JSON.parse(localStorage.getItem(RSVP_LS) || 'null'); } catch (e) { return null; } }
  function saveRsvpLocal(o) { try { localStorage.setItem(RSVP_LS, JSON.stringify(o)); } catch (e) {} }

  function renderRsvp() {
    if (CFG.onlineReplies === false) return;
    fetch('api/rsvp', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        var s = $('#rsvpStat');
        if (s && d && d.ok) s.innerHTML = '已收到 <b>' + (d.total || 0) + '</b> 份回复 · 预计 <b>' + (d.people || 0) + '</b> 人出席（' + (d.families || 0) + ' 个家庭）';
      })
      .catch(function () { var s = $('#rsvpStat'); if (s) s.textContent = '统计暂时读取不到，稍后再来看看～'; });
    var me = loadRsvpLocal();
    if (me) {
      if ($('#rsvpName')) $('#rsvpName').value = me.name || '';
      if ($('#rsvpPhone')) $('#rsvpPhone').value = me.phone || '';
      if ($('#rsvpCount')) $('#rsvpCount').value = me.count || 1;
      if ($('#rsvpNote')) $('#rsvpNote').value = me.note || '';
      var att = $('#rsvpForm') && $('#rsvpForm').querySelector('input[name=att][value="' + (me.attending ? '1' : '0') + '"]');
      if (att) att.checked = true;
      var done = $('#rsvpDone'); if (done) done.hidden = false;
    }
  }

  function openRsvp() {
    modal('出席回复 · RSVP',
      '<div class="rsvp-stat" id="rsvpStat">读取回复中…</div>' +
      '<form class="rsvp-form" id="rsvpForm" autocomplete="off">' +
      '<label>称呼 / 家庭名 *<input type="text" id="rsvpName" maxlength="12" placeholder="如：亲友家" required></label>' +
      '<label>手机号（用于修改，选填）<input type="tel" inputmode="numeric" id="rsvpPhone" maxlength="20" placeholder="方便新郎联系确认"></label>' +
      '<div class="rsvp-radio"><span>是否出席：</span>' +
      '<label><input type="radio" name="att" value="1" checked> 出席</label>' +
      '<label><input type="radio" name="att" value="0"> 不出席</label></div>' +
      '<label>出席人数 *<input type="number" id="rsvpCount" min="1" max="50" value="1" required></label>' +
      '<label>备注（选填）<textarea id="rsvpNote" maxlength="80" rows="2" placeholder="带小孩几岁、忌口、停车需求…"></textarea></label>' +
      '<button type="submit" class="wood-btn" id="btnRsvpSubmit">提交回复</button>' +
      '<div class="rsvp-done" id="rsvpDone" hidden>已投递 · 可再次提交修改</div>' +
      '</form>');
    var f = $('#rsvpForm'); if (f) f.addEventListener('submit', submitRsvp);
    renderRsvp();
  }

  function submitRsvp(e) {
    e.preventDefault();
    var name = ($('#rsvpName').value || '').trim();
    var phone = ($('#rsvpPhone').value || '').trim();
    var attending = $('#rsvpForm').querySelector('input[name=att]:checked').value === '1';
    var count = parseInt($('#rsvpCount').value, 10) || 1;
    var note = ($('#rsvpNote').value || '').trim();
    if (!name) { toast('请填写称呼 / 家庭名', '✏️'); return; }
    if (attending && count < 1) { toast('出席人数至少 1 人', '✏️'); return; }
    var payload = { name: name, phone: phone, attending: attending, count: attending ? count : 0, note: note };
    fetch('api/rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function () {
        saveRsvpLocal(payload);
        var done = $('#rsvpDone'); if (done) done.hidden = false;
        Chip.play('confirm'); addGold(10);
        toast(attending ? '回复已送达，' + eventName + '见！💒' : '已收到，遗憾不能来也谢谢你还惦记～', '💌');
        renderRsvp();
      })
      .catch(function () { toast('提交失败，稍后再试', '⚠️'); });
  }

  /* ---------------- 钓鱼小游戏 ---------------- */
  var fish = { on: false, x: 0, v: 1.1, zone: 0, raf: 0 };
  function fishFrame() {
    if (!fish.on) return;
    fish.x += fish.v;
    if (fish.x > 100) { fish.x = 100; fish.v *= -1; }
    if (fish.x < 0) { fish.x = 0; fish.v *= -1; }
    $('#fishCursor').style.left = fish.x + '%';
    fish.raf = requestAnimationFrame(fishFrame);
  }
  function moveZone() {
    fish.zone = Math.random() * 74;
    $('#fishZone').style.left = fish.zone + '%';
  }
  function fishToggle() {
    if (!fish.on) {
      fish.on = true; fish.v = 1.0 + Math.random() * 0.8;
      moveZone(); fishFrame();
      $('#btnFish').textContent = '收杆';
      Chip.play('splash');
      return;
    }
    fish.on = false; cancelAnimationFrame(fish.raf);
    $('#btnFish').textContent = '抛竿';
    var hit = fish.x >= fish.zone && fish.x <= fish.zone + 26;
    if (hit) {
      state.fish++;
      $('#fishScore').textContent = state.fish;
      Chip.play('coin'); addGold(12);
      var b = $('#fishBar').getBoundingClientRect();
      FX.burst(b.left + b.width * fish.x / 100, b.top + 16, 'star', 16);
      toast('钓到了！渔获 ' + state.fish + ' / 3', '🐟');
      if (state.fish >= 3) {
        achieve('火星镇钓鱼达人', '鹈鹕镇钓鱼达人');
        FX.confetti(100);
        showBlessing();
        state.fish = 0;
        $('#fishScore').textContent = '0';
        toast('钓满 3 条，祝福到手！再来一局还能再领一份～', '💝');
      }
    } else {
      Chip.play('error');
      toast('跑掉了…再来一次！', '💦');
    }
  }

  /* ---------------- 实用功能 ---------------- */
  function copyAddr() {
    var txt = CFG.groom + ' & ' + CFG.bride + ' ' + eventName + '\n' + CFG.dateText + ' ' + WEDDING_TIME + '\n' + CFG.address;
    var done = function () { Chip.play('confirm'); toast('地址已复制，发给同行的朋友吧！', '📋'); addGold(5); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { modal(eventName + '地址', '<p>' + esc(txt).replace(/\n/g, '<br>') + '</p>'); }
      ta.remove();
    }
  }
  function openMap() {
    var q = encodeURIComponent(CFG.mapPlace);
    modal('打开地图导航', '<p>请选择你常用的地图：</p>' +
      '<p style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">' +
      '<a class="wood-btn sm" target="_blank" rel="noopener" href="https://uri.amap.com/search?keyword=' + q + '&src=wedding&callnative=1">高德地图</a>' +
      '<a class="wood-btn sm" target="_blank" rel="noopener" href="https://map.baidu.com/search/' + q + '">百度地图</a>' +
      '<a class="wood-btn sm" target="_blank" rel="noopener" href="https://maps.apple.com/?q=' + q + '">苹果地图</a>' +
      '</p><p style="font-size:13px;text-align:center">地址：' + CFG.address + '</p>');
  }
  function downloadICS() {
    // Date 已表示准确时刻，直接转 UTC，不能再次减 8 小时。
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var toICS = function (d) {
      return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    };
    var dt = toICS(WEDDING_DATE);
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StardewWedding//CN',
      'BEGIN:VEVENT', 'UID:' + Date.now() + '@stardew.wedding',
      'DTSTAMP:' + toICS(new Date()), 'DTSTART:' + dt,
      'SUMMARY:' + CFG.groom + ' & ' + CFG.bride + ' ' + eventName,
      'LOCATION:' + CFG.address,
      'DESCRIPTION:' + WEDDING_TIME + '，记得带上好胃口和祝福！',
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:明天是' + eventName + '！', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'wedding-' + WEDDING_LOCAL.getUTCFullYear() + '-' + p2(WEDDING_LOCAL.getUTCMonth() + 1) + '-' + p2(WEDDING_DAY) + '.ics';
    a.click();
    Chip.play('confirm');
    toast('日历提醒已生成，别忘了赴宴哦！', '🗓');
    addGold(5);
  }
  var invitedGuest = (new URLSearchParams(location.search).get('to') || '').trim();
  // 婚礼沿用已发回执的键。回门宴的键也与任意带 ?to 的旧请柬互不重叠。
  var homecoming = CFG.eventId === 'homecoming';
  var guestNameKey = homecoming ? 'sdv-homecoming-guest' : 'sdv-guest';
  var guestReplyKey = (homecoming ? 'mars-homecoming-guest-reply-v1' : 'mars-guest-reply-v1') +
    (invitedGuest ? ':' + invitedGuest : '');
  var guestReply = {};
  var guestUsesDatabase = false;
  var guestSnapshotKey = ['state', guestReplyKey];
  var editingReceipt = null;
  var sendingGuestReply = false;
  var rejectedGuestReply = null;

  function renderGuestAction() {
    if (guestReply.confirmed) $('#guestName').textContent = guestReply.confirmed.name;
    var label = guestReply.confirmed ? '修改出席信息' : '填写姓名和人数';
    if (guestReply.pending) label = '继续提交回执';
    if (sendingGuestReply) label = '正在登记…';
    var buttonText = $('#guestButtonText');
    if (buttonText.textContent !== label) buttonText.textContent = label;
    $('#btnGuest').disabled = sendingGuestReply;
  }

  function localGuestReply() {
    try {
      var stored = JSON.parse(localStorage.getItem(guestReplyKey));
      return stored && typeof stored === 'object' ? stored : {};
    } catch (e) { return null; }
  }
  function refreshGuestReply() {
    if (!guestUsesDatabase) guestReply = localGuestReply() || guestReply;
    renderGuestAction();
  }
  async function loadGuestReply() {
    try {
      var snapshot = await guestDatabase(guestSnapshotKey);
      if (snapshot) { guestUsesDatabase = true; guestReply = snapshot; }
    } catch (e) {}
    refreshGuestReply();
  }
  function sameGuestState(left, right) {
    var a = left.confirmed || {}, b = right.confirmed || {};
    return (left.pending || {}).requestId === (right.pending || {}).requestId &&
      a.receipt === b.receipt && a.name === b.name && a.count === b.count;
  }
  async function keepGuestReply(next, expected) {
    // 持有 Web Locks 时同步比较并写入 localStorage，其余情况在同一个数据库事务中完成。
    if (!guestUsesDatabase && navigator.locks) {
      var local = localGuestReply();
      if (local && !sameGuestState(local, expected)) { guestReply = local; return 'changed'; }
      try {
        localStorage.setItem(guestReplyKey, JSON.stringify(next));
        guestReply = next;
        return 'saved';
      } catch (e) {}
    }
    var applied = false;
    try {
      guestReply = await guestDatabase(guestSnapshotKey, function (stored) {
        var current = stored || localGuestReply() || {};
        applied = sameGuestState(current, expected);
        return applied ? next : current;
      });
    } catch (e) { return 'unavailable'; }
    guestUsesDatabase = true;
    if (!applied) return 'changed';
    try { localStorage.setItem(guestReplyKey, JSON.stringify(next)); } catch (e) {}
    return 'saved';
  }
  async function askGuest() {
    if (sendingGuestReply) return;
    if (CFG.guestRsvpEndpoint && !$('#guestConnection')) {
      var hint = document.createElement('link');
      hint.id = 'guestConnection';
      hint.rel = 'preconnect';
      hint.crossOrigin = 'anonymous';
      hint.href = new URL(CFG.guestRsvpEndpoint, document.baseURI).origin;
      document.head.appendChild(hint);
    }
    await loadGuestReply();
    if (sendingGuestReply) return;
    editingReceipt = guestReply.confirmed ? guestReply.confirmed.receipt : null;
    var form = $('#guestReply');
    var previous = guestReply.pending || rejectedGuestReply || guestReply.confirmed;
    if (previous) {
      $('#gName').value = previous.name;
      $('#gCount').value = previous.count;
    } else if (!$('#gName').value) {
      var addressee = $('#guestName').textContent;
      $('#gName').value = addressee === '旅行者' ? '' : addressee;
    }
    // 先确认可能已送达的首次回执，再凭回执修改，避免同一户被重复统计。
    var confirmingFirstReply = Boolean(guestReply.pending && !guestReply.confirmed);
    $('#gName').readOnly = $('#gCount').readOnly = confirmingFirstReply;
    var editing = Boolean(guestReply.confirmed);
    $('#gOk').textContent = guestReply.pending ? '继续提交' : editing ? '保存修改' : '提交回执';
    $('#guestReplyStatus').textContent = guestReply.pending ? '回执待确认，姓名和人数已保留。' :
      rejectedGuestReply ? '请核对姓名和人数后重新提交。' : '';
    if (!CFG.guestRsvpEndpoint) $('#guestReplyStatus').textContent = '在线回执尚未开放。';
    $('#gOk').disabled = !CFG.guestRsvpEndpoint;
    modal(editing ? '修改出席信息' : '出席回执', form);
    (confirmingFirstReply ? $('#gOk') : $('#gName')).focus();
  }

  function newReplyId() {
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = Array.from(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }

  // 旧版预留编号仍使用字符串键，完整回执使用独立的数组键。
  async function guestDatabase(key, update) {
    var db = await new Promise(function (resolve, reject) {
      var open = indexedDB.open('mars-wedding-rsvp', 1);
      open.onupgradeneeded = function () { open.result.createObjectStore('firstReplies'); };
      open.onsuccess = function () { resolve(open.result); };
      open.onerror = open.onblocked = function () {
        open.onsuccess = function () { open.result.close(); };
        reject(new Error('storage unavailable'));
      };
    });
    try {
      return await new Promise(function (resolve, reject) {
        var tx = db.transaction('firstReplies', update ? 'readwrite' : 'readonly');
        var store = tx.objectStore('firstReplies');
        var read = store.get(key), result;
        read.onsuccess = function () {
          result = update ? update(read.result) : read.result;
          if (result === read.result) return;
          if (result === undefined) store.delete(key);
          else store.put(result, key);
        };
        tx.oncomplete = function () { resolve(result); };
        tx.onabort = function () { reject(new Error('storage unavailable')); };
      });
    } finally { db.close(); }
  }

  function submitGuestReply(event) {
    event.preventDefault();
    if (sendingGuestReply || !CFG.guestRsvpEndpoint) return;
    var name = $('#gName').value.trim(), count = Number($('#gCount').value);
    if (!name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name) || !Number.isSafeInteger(count) || count < 1) {
      $('#guestReplyStatus').textContent = '请检查姓名，出席人数须为至少 1 人的整数。';
      return;
    }
    deliverGuestReply(name, count, editingReceipt, null);
  }

  // 仅补发宾客点过提交的首次登记。服务端会按编号找回同一行，修改人数由宾客发起。
  async function resumeGuestReply() {
    if (!entered || sendingGuestReply || !CFG.guestRsvpEndpoint || document.hidden) return;
    await loadGuestReply();
    if (sendingGuestReply || navigator.onLine === false || $('#modalBody > #guestReply')) return;
    var pending = guestReply.pending;
    if (pending && pending.requestId && !guestReply.confirmed) {
      deliverGuestReply(pending.name, pending.count, null, pending.requestId);
    }
  }

  function reportGuestIssue(message) {
    $('#guestReplyStatus').textContent = message;
    if (!$('#modalBody > #guestReply')) guestToast(message);
  }

  function guestToast(message) {
    var previous = $('#guestNotice');
    if (previous) previous.remove();
    toast(message, '💌').id = 'guestNotice';
  }

  function withGuestStateLock(update) {
    return navigator.locks ? navigator.locks.request('prepare:' + guestReplyKey, update) : update();
  }

  async function deliverGuestReply(name, count, expectedReceipt, resumeId) {
    sendingGuestReply = true;
    renderGuestAction();
    $('#gOk').disabled = true;
    $('#gName').readOnly = $('#gCount').readOnly = true;
    $('#guestReplyStatus').textContent = '正在提交…';
    try {
      var prepare = function () { return prepareGuestReply(name, count, expectedReceipt, resumeId); };
      var payload = await withGuestStateLock(prepare);
      if (!payload) return;
      if (!resumeId && $('#modalBody > #guestReply')) {
        closeModal();
        if (navigator.onLine !== false) guestToast('正在登记，可以继续浏览。');
      }
      if (navigator.onLine === false) {
        reportGuestIssue(payload.receipt ? '网络未连接，联网后可继续提交。' : '回执已保存，联网后继续登记。');
        return;
      }
      // 等待另一页的网络请求只占用发送锁，宾客已经可以继续浏览。
      var send = function () { return sendGuestReply(payload); };
      if (navigator.locks) await navigator.locks.request(guestReplyKey, send);
      else if (payload.receipt) await sendLegacyGuestEdit(payload);
      else await send();
    } catch (e) {
      reportGuestIssue('回执待确认，可在邀请函中继续提交。');
    } finally {
      sendingGuestReply = false;
      renderGuestAction();
      $('#gOk').disabled = false;
      $('#gName').readOnly = $('#gCount').readOnly = Boolean(guestReply.pending && !guestReply.confirmed);
    }
  }

  async function prepareGuestReply(name, count, expectedReceipt, resumeId, rechecked) {
    await loadGuestReply();
    var before = guestReply, prior = before.confirmed, pending = before.pending, status = $('#guestReplyStatus');
    // 等待另一页的锁期间，这一份回执可能已确认或换成了新请求。
    if (resumeId && (prior || !pending || pending.requestId !== resumeId)) return;
    // 另一个标签页已完成登记。本页应先展示那份回执，然后才允许修改。
    if (prior && prior.receipt !== expectedReceipt) {
      if (prior.name === name && prior.count === count && !pending) {
        if ($('#modalBody > #guestReply')) closeModal();
        guestToast('已登记 ' + count + ' 人，' + eventName + '见！');
        return;
      }
      editingReceipt = prior.receipt;
      $('#gName').value = prior.name;
      $('#gCount').value = prior.count;
      $('#gOk').textContent = '保存修改';
      status.textContent = '这份回执已登记，可以核对后修改。';
      return;
    }
    if (prior && !pending && prior.name === name && prior.count === count) {
      rejectedGuestReply = null;
      if ($('#modalBody > #guestReply')) closeModal();
      guestToast('出席信息没有改动。');
      return;
    }
    if (pending && !prior && (pending.name !== name || pending.count !== count)) {
      $('#gName').value = pending.name;
      $('#gCount').value = pending.count;
      status.textContent = '姓名和人数已保留，可以继续提交。';
      return;
    }
    if (!pending || pending.name !== name || pending.count !== count) {
      var candidate = { name: name, count: count, requestId: newReplyId() };
      pending = candidate;
      if (!prior) {
        try { pending = await guestDatabase(guestReplyKey, function (existing) { return existing || candidate; }); }
        catch (e) {
          if (!navigator.locks) { reportGuestIssue('当前浏览器无法保存回执，请使用系统浏览器重新打开请柬。'); return; }
        }
      }
      var next = prior ? { confirmed: prior, pending: pending } : { pending: pending };
      var stored = await keepGuestReply(next, before);
      if (stored === 'changed') {
        if (!rechecked) return prepareGuestReply(name, count, expectedReceipt, resumeId, true);
        reportGuestIssue('另一页刚更新了出席信息，请核对后再提交。');
        return;
      }
      if (stored === 'unavailable') {
        reportGuestIssue('当前浏览器无法保存回执，请使用系统浏览器重新打开请柬。');
        return;
      }
    }
    if (!prior && (name !== pending.name || count !== pending.count)) {
      $('#gName').value = pending.name;
      $('#gCount').value = pending.count;
      status.textContent = '另一页已开始登记，请先确认这份回执。';
      return;
    }
    var payload = { name: name, count: count, requestId: pending.requestId };
    if (prior) payload.receipt = prior.receipt;
    rejectedGuestReply = null;
    return payload;
  }

  // 旧微信的两个页面也必须按序修改同一行。租约覆盖单次请求超时，页面退出后可被接替。
  async function sendLegacyGuestEdit(payload) {
    var key = ['sending-edit', guestReplyKey, payload.receipt], owner = newReplyId();
    async function claim() {
      var lock = await guestDatabase(key, function (held) {
        if (held && held.owner !== owner && held.until > Date.now()) return held;
        return { owner: owner, until: Date.now() + 30000 };
      });
      return lock.owner === owner;
    }
    while (!await claim()) {
      await new Promise(function (resolve) { setTimeout(resolve, 500); });
      await loadGuestReply();
      if (!guestReply.pending || guestReply.pending.requestId !== payload.requestId) return;
    }
    try { await sendGuestReply(payload, claim); }
    finally {
      try { await guestDatabase(key, function (held) { return held && held.owner !== owner ? held : undefined; }); }
      catch (e) { /* 存储暂不可用时由租约到期释放。 */ }
    }
  }

  async function sendGuestReply(payload, renew) {
    await loadGuestReply();
    if (!guestReply.pending || guestReply.pending.requestId !== payload.requestId) {
      var saved = guestReply.confirmed;
      if (!guestReply.pending && saved && saved.name === payload.name && saved.count === payload.count) {
        guestToast('已登记 ' + payload.count + ' 人，' + eventName + '见！');
      }
      return;
    }
    var receipt, unavailable = false;
    try { receipt = await postGuestReply(payload, renew); }
    catch (e) { unavailable = true; }
    await withGuestStateLock(function () { return finishGuestReply(payload, receipt, unavailable); });
  }

  async function finishGuestReply(payload, receipt, unavailable) {
    await loadGuestReply();
    var before = guestReply;
    if (!before.pending || before.pending.requestId !== payload.requestId) return;
    if (unavailable) { reportGuestIssue('回执待确认，可在邀请函中继续提交。'); return; }
    if (!receipt) {
      if (!payload.receipt) {
        try {
          await guestDatabase(guestReplyKey, function (saved) {
            if (saved && saved.requestId !== payload.requestId) return saved;
          });
        } catch (e) { if (!navigator.locks) throw e; }
      }
      var previous = before.confirmed;
      var cleared = await keepGuestReply(previous ? { confirmed: previous } : {}, before);
      if (cleared === 'changed') return;
      if (cleared === 'unavailable') { reportGuestIssue('回执待确认，请稍后再试。'); return; }
      rejectedGuestReply = before.pending;
      reportGuestIssue('请核对姓名和人数后重新提交。');
      return;
    }
    var confirmed = { confirmed: { name: payload.name, count: payload.count, receipt: receipt } };
    var saved = await keepGuestReply(confirmed, before);
    if (saved === 'changed') return;
    if (saved === 'unavailable') guestReply = confirmed;
    if (!invitedGuest) {
      try { localStorage.setItem(guestNameKey, payload.name); } catch (e) {}
    }
    if ($('#modalBody > #guestReply')) closeModal();
    guestToast('已登记 ' + payload.count + ' 人，' + eventName + '见！');
    if (!payload.receipt) achieve('专属请柬');
  }

  async function postGuestReply(payload, renew) {
    var body = JSON.stringify(payload);
    for (var attempt = 0; ; attempt++) {
      if (attempt && payload.receipt) {
        await loadGuestReply();
        if (!guestReply.pending || guestReply.pending.requestId !== payload.requestId) {
          throw new Error('superseded');
        }
      }
      if (renew && !await renew()) throw new Error('superseded');
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 12500);
      var response = null;
      try {
        response = await fetch(CFG.guestRsvpEndpoint, {
          method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json' }, body: body,
          signal: controller.signal, cache: 'no-store', keepalive: !payload.receipt
        });
        if (response.status === 400) return null;
        if (response.ok) {
          var result = await response.json();
          if (result.ok === true && typeof result.receipt === 'string' && result.receipt) return result.receipt;
        }
      } catch (error) {
        if (navigator.onLine === false) throw error;
      } finally {
        clearTimeout(timeout);
      }
      var permanent = response && response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
      if (permanent || attempt === 2) throw new Error('unconfirmed');
      await new Promise(function (resolve) { setTimeout(resolve, 500 * Math.pow(2, attempt) + Math.random() * 600); });
    }
  }

  function showMusicState() {
    var button = $('#btnMusic');
    var requested = Chip.musicRequested;
    button.classList.toggle('off', !Chip.musicOn);
    button.setAttribute('aria-pressed', String(requested));
    button.title = !requested ? '播放背景音乐' : Chip.musicOn ? '静音' : '音乐缓冲中，点按静音';
    button.setAttribute('aria-label', button.title + ' · ' + Chip.musicTitle);
  }

  /* ---------------- 绑定 ---------------- */
  function bind() {
    // 章节跳转
    document.addEventListener('click', function (e) {
      if (!$('#musicPrompt').hidden || !$('#boot').hidden) return;
      if (e.target.closest('.modal') || e.target.closest('input,textarea,select')) return;
      var goEl = e.target.closest('[data-go]');
      if (goEl) { go(goEl.dataset.go); return; }
      var talkEl = e.target.closest('[data-talk]');
      if (talkEl) { say(TALK[talkEl.dataset.talk], talkEl.dataset.talk); Chip.play('open'); addGold(6); return; }
    });

    // 全局点击特效
    document.addEventListener('pointerdown', function (e) {
      if (!$('#musicPrompt').hidden || !$('#boot').hidden || e.target.closest('#musicPrompt, #btnMusic')) return;
      Chip.resume();
      // 弹窗 / 表单内：不播点击音、不放粒子，避免误触其它功能、干扰手机号输入
      if (e.target.closest('.modal') || e.target.closest('input,textarea,select,label')) return;
      var kinds = ['star', 'petal', 'heart'];
      FX.burst(e.clientX, e.clientY, kinds[(Math.random() * kinds.length) | 0], 9);
      if (!e.target.closest('button,a,.pf,.inv')) Chip.play('hover');
    });

    // hover 音效
    $$('.wood-btn,.slot,.mini-btn').forEach(function (b) {
      b.addEventListener('mouseenter', function () { Chip.play('hover'); });
    });

    // 标题界面：任意处进入
    $('#screen-title').addEventListener('click', function (e) {
      if (e.target.closest('.wood-btn')) return;
      if (e.target.closest('#titleHeart')) {
        FX.hearts(innerWidth / 2, innerHeight / 2, 14); Chip.play('heart'); addGold(2); return;
      }
      if (e.target.closest('.cp')) {
        var who = e.target.closest('.cp-bride') ? 'bride' : 'groom';
        say(TALK[who], who); return;
      }
      go('invite');
    });

    // 对话框
    $('#dialogue').addEventListener('click', dlgAdvance);

    // 键盘
    addEventListener('keydown', function (e) {
      if (!$('#musicPrompt').hidden || !$('#boot').hidden) return;
      if (e.key === 'Escape') { closeModal(); $('#dialogue').classList.remove('show'); return; }
      // 输入框内或弹窗打开时，禁用数字/字母快捷键，避免输手机号误触功能栏
      if (e.target.closest('input,textarea,select') || $('#modal').classList.contains('show')) return;
      if (/^[1-5]$/.test(e.key)) {
        var slot = $$('.slot')[+e.key - 1];
        if (slot) slot.click();
        return;
      }
      if (e.key === ' ' && e.target.closest('#btnMusic')) return;
      if (e.key === ' ') {
        e.preventDefault();
        if ($('#dialogue').classList.contains('show')) { dlgAdvance(); return; }
        
        if (state.scene === 'title') go('invite');
        return;
      }
      if (e.key === 'm' || e.key === 'M') $('#btnMusic').click();
      if (e.key === 'f' || e.key === 'F') $('#btnFull').click();
    });

    // HUD 工具
    $('#btnSeason').addEventListener('click', function () { setSeason(state.seasonIdx + 1); });
    $('#btnNight').addEventListener('click', function () { toggleNight(); Chip.play('click'); });
    global.addEventListener('weddingmusicchange', showMusicState);
    $('#btnMusic').addEventListener('click', function () {
      Chip.musicToggle();
    });
    // 摇杆开关（移动端）：召唤/收起像素小人与方向键
    $('#btnPad').addEventListener('click', function () {
      var on = document.body.classList.toggle('pad-on');
      this.classList.toggle('off', !on);
      Player.enable(on);
      Chip.play(on ? 'open' : 'click');
      if (on) toast('轻触方向盘移动小人', '🕹');
    });
    $('#btnFull').addEventListener('click', function () {
      Chip.play('click');
      try {
        if (!document.fullscreenElement) {
          var el = document.documentElement;
          var fn = el.requestFullscreen || el.webkitRequestFullscreen;
          if (fn) { var p = fn.call(el); if (p && p.catch) p.catch(function () { }); }
        } else {
          var ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) ex.call(document);
        }
      } catch (e) { }
    });

    // 功能按钮
    $('#btnCopyAddr').addEventListener('click', copyAddr);
    $('#btnMap').addEventListener('click', openMap);
    $('#btnICS').addEventListener('click', downloadICS);
    $('#btnGuest').addEventListener('click', askGuest);
    $('#guestReply').addEventListener('submit', submitGuestReply);
    $('#btnWish').addEventListener('click', addWish);
    var rb = $('#btnRsvp'); if (rb) rb.addEventListener('click', openRsvp);
    $('#board').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del && location.search.indexOf('dev=') >= 0) { Chip.play('cancel'); deleteWish(del.getAttribute('data-del')); }
    });
    $('#btnOpenFish').addEventListener('click', function () { modal('🎣 钓起幸福', $('#fishGame')); });
    $('#btnGuestbook').addEventListener('click', function () { modal('宾客留言', $('#guestBook')); });
    $('#btnFish').addEventListener('click', fishToggle);
    $('#fishBar').addEventListener('click', fishToggle);   // 手机无空格键，直接点色条收杆
    $('#giftBox').addEventListener('click', openGift);
    $('#btnRestart').addEventListener('click', function () { go('title'); FX.confetti(60); });
    $('#modalX').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', function (e) { if (e.target === this) closeModal(); });
    $('.hall-shot img').addEventListener('click', function () {
      var src = displayImage('hall.jpg');
      preloadPhoto(src);
      modal('像素婚礼插画', '<img class="hall-modal-img" decoding="async" src="' + src + '" alt="像素婚礼场景示意"><p>小镇场景示意，非实际婚宴场地照片</p>');
    });


    // 立绘点击
    $$('.pf').forEach(function (el) {
      el.addEventListener('click', function () {
        var b = el.getBoundingClientRect();
        FX.hearts(b.left + b.width / 2, b.top + 40, 6);
      });
    });

    // 随机村民搭话
    setInterval(function () {
      if (state.scene !== 'title' && !$('#dialogue').classList.contains('show') && Math.random() < 0.22) {
        say([TALK.npc[(Math.random() * TALK.npc.length) | 0]], 'npc');
      }
    }, 26000);

    // 浏览器前进/后退 & 分享链接直达章节
    addEventListener('hashchange', function () {
      var scene = location.hash.slice(1);
      if (scene !== state.scene) go(scene, true);
    });
  }

  /* ---------------- 启动 ---------------- */
  function startGame() {
    try { bind(); } catch (e) { console.error('[wedding] bind 出错：', e); }
    showMusicState();
    loadState();
    $('#hudGold').textContent = state.gold;
    try {
      PixIcon.mount($('#game'));
      FX.start($('#fx-canvas'));
      // 游戏中的春季从三月开始，开场跟随婚礼月份。
      var monthsSinceMarch = (WEDDING_LOCAL.getUTCMonth() + 10) % 12;
      setSeason(Math.floor(monthsSinceMarch / 3), true);
      renderBoard(); renderCalendar();
      Player.start();

      var saved = null;
      try { saved = localStorage.getItem(guestNameKey); } catch (e) {}
      if (invitedGuest || saved) $('#guestName').textContent = invitedGuest || saved;
      refreshGuestReply();
      addEventListener('storage', function (event) {
        if (event.key === guestReplyKey || event.key === null) loadGuestReply();
      });
      function refreshTime() {
        tickCountdown();
        tickClock();
      }
      function resumeOnReturn() {
        if (document.hidden) return;
        refreshTime();
        if (entered && !Chip.muted) Chip.musicStart();
        resumeGuestReply();
      }
      refreshTime();
      setInterval(refreshTime, 1000);
      addEventListener('pageshow', resumeOnReturn);
      addEventListener('online', resumeGuestReply);
      document.addEventListener('visibilitychange', resumeOnReturn);
      injectPersonalInfo();

      state.touch = matchMedia('(hover:none)').matches || 'ontouchstart' in window || innerWidth < 720;
      Player.enable(false);
      $('#dpad').classList.add('show');
    } catch (e) {
      console.error('[wedding] boot 初始化出错（已兜底继续）：', e);
    }
    go(location.hash.slice(1), true);
  }

  var entered = false, imagePathsReady = false;
  function boot() {
    // 已发出的回门宴链接继续打开同一份请柬，保留专属称呼和当前章节。
    var canonical = document.querySelector('link[rel="canonical"]');
    if (homecoming && canonical) {
      var target = new URL(canonical.href);
      if (new URL('.', target).href === new URL('.', location.href).href && target.pathname !== location.pathname) {
        history.replaceState(history.state, '', target.pathname + location.search + location.hash);
      }
    }
    var splash = $('#boot'), entry = $('#musicPrompt'), game = $('#game');
    var playButton = $('#musicPlay'), feedback = $('#musicEntryStatus');
    var waiting = false, waitTimer, attempt = 0;
    // 兼容尚未实现 inert 的微信内核。
    function blockEarlyInteraction(event) {
      if (entered) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'focusin') (playButton.disabled ? $('#musicMute') : playButton).focus();
    }
    if (!('inert' in game)) {
      game.addEventListener('click', blockEarlyInteraction, true);
      game.addEventListener('focusin', blockEarlyInteraction, true);
    }
    pickImageBase(function () {
      applyImages();
      imagePathsReady = true;
      if (state.scene === 'album' && !$('#inventory').firstElementChild) renderInventory();
      if (entered) warmSceneAssets();
    });

    function warmSceneAssets() {
      if (!imagePathsReady || (navigator.connection && navigator.connection.saveData)) return;
      var run = global.requestIdleCallback || function (cb) { setTimeout(cb, 600); };
      run(function () {
        ['wedding.jpg', 'hall.jpg', 'thanks.jpg'].forEach(function (name) {
          preloadPhoto(displayImage(name), false);
        });
        warmAlbumPhotos(ITEMS, 0, 3);
      });
    }

    function finishEntry() {
      if (entered) return;
      entered = true;
      waiting = false;
      clearTimeout(waitTimer);
      global.removeEventListener('weddingmusicchange', enterWhenPlaying);
      entry.hidden = true;
      game.removeAttribute('inert');
      game.removeAttribute('aria-hidden');
      game.focus();
      resumeGuestReply();
      warmSceneAssets();
    }
    function enterWhenPlaying() {
      if (waiting && Chip.musicOn) finishEntry();
    }
    function offerRetry() {
      if (entered || !waiting) return;
      clearTimeout(waitTimer);
      playButton.disabled = false;
      feedback.textContent = '可以再点一次播放，或先静音浏览。';
    }
    playButton.addEventListener('click', function () {
      var thisAttempt = ++attempt;
      waiting = true;
      playButton.disabled = true;
      feedback.hidden = false;
      feedback.textContent = '正在载入音乐…';
      clearTimeout(waitTimer);
      waitTimer = setTimeout(offerRetry, 6500);
      // 必须在真实点击的调用栈内请求媒体播放。
      Promise.resolve(Chip.setMuted(false)).then(function (started) {
        if (thisAttempt !== attempt || entered) return;
        if (started) enterWhenPlaying();
        else playButton.disabled = false;
      });
    });
    $('#musicMute').addEventListener('click', function () { waiting = false; Chip.setMuted(true); finishEntry(); });
    global.addEventListener('weddingmusicchange', enterWhenPlaying);

    function startIntro() {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', startIntro);
      removeEventListener('pageshow', startIntro);
      startGame();
      splash.hidden = true;
      entry.hidden = false;
      $(Chip.muted ? '#musicMute' : '#musicPlay').focus();
    }
    document.addEventListener('visibilitychange', startIntro);
    addEventListener('pageshow', startIntro);
    startIntro();

    PixIcon.mount(entry);
  }

  function injectPersonalInfo() {
    $$('[data-name]').forEach(function (el) {
      var v = CFG[el.getAttribute('data-name')];
      if (v != null) el.textContent = v + (el.getAttribute('data-suffix') || '');
    });
    $$('img[data-alt]').forEach(function (el) {
      var v = CFG[el.getAttribute('data-alt')];
      if (v != null) el.alt = v;
    });
    $$('[data-place-em]').forEach(function (el) {
      var em = CFG.parkingText ? '<em>（' + CFG.parkingText + '）</em>' : '';
      el.innerHTML = CFG.place + em;
    });
    $$('[data-date-text]').forEach(function (el) {
      el.innerHTML = CFG.dateText + (CFG.dateNote ? '<em>' + CFG.dateNote + '</em>' : '');
    });
    $$('[data-time-text]').forEach(function (el) { el.textContent = WEDDING_TIME; });
    $$('[data-address]').forEach(function (el) { el.textContent = CFG.address; });
    $('#btnGuestbook').hidden = CFG.onlineReplies === false;
    if (CFG.onlineReplies === false) $('#btnRsvp').hidden = true;
  }

  global.Game = { go: go, back: back, toast: toast, say: say, modal: modal, state: state };
  document.addEventListener('DOMContentLoaded', boot);
})(window);
