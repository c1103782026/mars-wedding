/* ============================================================
   主逻辑 · 星露谷婚礼请柬
   
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 配置 ----------------
     真实姓名 / 酒店 / 地址 / 日期统一放在 assets/js/config.js
     （该文件已在 .gitignore 中，不会进 Git 仓库）。
     若没有 config.js（例如刚 clone 的模板仓库），用下面的占位值兜底，
     保证仓库开箱可跑、且不含任何真实个人信息。 */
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
     真实照片放 assets/img/（含肖像，不进 Git 仓库）；
     仓库自带一套同名的示例图 assets/img.example/。
     启动时探测一次：有真图用真图，没有就自动切示例图 ——
     这样别人 clone 下来「打开就能看到完整画面」，不会满屏裂图。 */
  var IMG_BASE = 'assets/img/';
  function imgPath(rel) {
    var version = CFG.artVersion && rel.indexOf('/') === -1 ? '?v=' + encodeURIComponent(CFG.artVersion) : '';
    return IMG_BASE + rel + version;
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

  // 把 index.html 里的 data-img / data-bg 占位替换成真实路径
  function applyImages() {
    $$('img[data-img]').forEach(function (el) {
      el.src = imgPath(el.getAttribute('data-img'));
    });
    $$('[data-bg]').forEach(function (el) {
      el.style.backgroundImage = "url('" + imgPath(el.getAttribute('data-bg')) + "')";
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
      '婚礼那天，把笑容和祝福带来，就是最好的礼物！'
    ],
    npc: [
      '「镇长刘易斯」：这场婚礼，是火星镇今年最热闹的事！',
      '「皮埃尔」：喜糖我这儿有优惠，只对婚礼客人开放哦。',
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
    $('#dlgFace').src = imgPath(faces[who] || faces.groom);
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
  function modal(title, content) {
    restoreModalPanel();
    $('#modal').classList.remove('gallery-open');
    $('#modalTitle').textContent = title;
    if (typeof content === 'string') $('#modalBody').innerHTML = content;
    else $('#modalBody').replaceChildren(content);
    $('#modal').classList.add('show');
    PixIcon.mount($('#modalBody'));
    Chip.play('open');
  }
  function closeModal() {
    restoreModalPanel();
    $('#modal').classList.remove('show', 'gallery-open');
    Chip.play('cancel');
  }

  // 图鉴画廊：点开图片后可左右切换查看
  function albumModal(list, idx, opts) {
    restoreModalPanel();
    opts = opts || {};
    var cur = idx;
    var body = $('#modalBody');
    body.innerHTML = '<div class="gal">' +
      '<img alt="">' +
      '<button class="gal-btn gal-prev" type="button" aria-label="上一张">◀</button>' +
      '<button class="gal-btn gal-next" type="button" aria-label="下一张">▶</button>' +
      '</div>';
    var photo = $('.gal img', body);

    function paint() {
      var it = list[cur];
      if (!it) return;
      if (opts.onView) opts.onView(cur);
      $('#modalTitle').textContent = it.lab + ' · ' + (cur + 1) + ' / ' + list.length;
      photo.alt = it.lab;
      photo.classList.toggle('wedding-photo', Boolean(it.thumb));
      photo.src = imgPath(it.img);
    }
    $('.gal-prev', body).addEventListener('click', function () {
      cur = (cur - 1 + list.length) % list.length; paint();
    });
    $('.gal-next', body).addEventListener('click', function () {
      cur = (cur + 1) % list.length; paint();
    });
    paint();
    $('#modal').classList.add('show', 'gallery-open');
    Chip.play('open');
  }

  /* ---------------- 场景路由 ---------------- */
  function go(scene, silent) {
    var scenes = $$('.scene');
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
    if (scene === 'board') renderBoard();
    if (scene === 'quest') renderRsvp();
    $('#hud').classList.add('show');
    $('#toolbar').classList.add('show');
    location.hash = scene;
  }
  function back() { go('title'); }

  /* ---------------- 倒计时 ---------------- */
  var target = WEDDING_DATE;
  var startRef = new Date(target.getTime() - 90 * 86400000); // 进度条起点：婚礼前 90 天
  function tickCountdown() {
    var now = new Date();
    var d = target - now;
    if (d < 0) {
      $('#cdD').textContent = '00'; $('#cdH').textContent = '00';
      $('#cdM').textContent = '00'; $('#cdS').textContent = '00';
      $('#cdTip').textContent = '今天就是好日子 —— 我们在' + CFG.place + '等你！';
      $('#cdBar').style.width = '100%';
      return;
    }
    var s = Math.floor(d / 1000);
    var dd = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600),
      mm = Math.floor(s % 3600 / 60), ss = s % 60;
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    $('#cdD').textContent = p2(dd); $('#cdH').textContent = p2(hh);
    $('#cdM').textContent = p2(mm); $('#cdS').textContent = p2(ss);
    var total = target - startRef, done = now - startRef;
    $('#cdBar').style.width = Math.max(2, Math.min(100, done / total * 100)).toFixed(1) + '%';
  }

  /* ---------------- HUD 时钟 ---------------- */
  function tickClock() {
    var now = beijingCalendar(new Date());
    var h = now.getUTCHours(), m = now.getUTCMinutes();
    var ap = h < 12 ? 'am' : 'pm';
    var h12 = h % 12 || 12;
    $('#hcTime').textContent = h12 + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
    var deg = -90 + ((h * 60 + m) % 720) / 720 * 180;
    $('#hcHand').style.transform = 'rotate(' + deg + 'deg)';
    var wk = ['日', '一', '二', '三', '四', '五', '六'][now.getUTCDay()];
    $('#hcSeason').textContent = (now.getUTCMonth() + 1) + '月' + now.getUTCDate() + '日';
    $('#hcWeek').textContent = now.getUTCFullYear() + '年 · 星期' + wk;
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
    { img: 'farm.jpg', lab: '永远在一起' },
    { img: 'wedding.jpg', lab: '隐藏结局' },
    { img: 'thanks.jpg', lab: '玫瑰时刻' }
  ];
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
      l.innerHTML = '<img src="' + imgPath(h.img) + '" alt=""><span class="inv-lab">' + h.lab + '</span>';
      l.addEventListener('click', function () { albumModal(HIDDEN_LIST, k); });
    });
  }
  function renderInventory() {
    var box = $('#inventory');
    box.classList.toggle('photo-album', hasPhotoAlbum);
    if (hasPhotoAlbum) $('#albumHint').textContent = '点开合照即可翻页，看完 ' + ITEMS.length + ' 张可解锁小镇插画。';
    box.innerHTML = ITEMS.map(function (it, i) {
      return '<button class="inv" type="button" data-i="' + i + '"><img loading="lazy" decoding="async" src="' +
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
        toast(attending ? '回复已送达，婚礼见！💒' : '已收到，遗憾不能来也谢谢你还惦记～', '💌');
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
    var txt = CFG.groom + ' & ' + CFG.bride + ' 婚礼\n' + CFG.dateText + ' ' + WEDDING_TIME + '\n' + CFG.address;
    var done = function () { Chip.play('confirm'); toast('地址已复制，发给同行的朋友吧！', '📋'); addGold(5); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { modal('婚礼地址', '<p>' + esc(txt).replace(/\n/g, '<br>') + '</p>'); }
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
      'SUMMARY:' + CFG.groom + ' & ' + CFG.bride + ' 婚礼',
      'LOCATION:' + CFG.address,
      'DESCRIPTION:' + WEDDING_TIME + '，记得带上好胃口和祝福！',
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:明天是婚礼！', 'END:VALARM',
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
  function askGuest() {
    modal('写下你的名字', '<p>把名字写上，请柬就是专属你的啦：</p>' +
      '<input id="gName" class="pix-input" maxlength="12" placeholder="例如：小明" value="' +
      esc($('#guestName').textContent === '旅行者' ? '' : $('#guestName').textContent) + '">' +
      '<button class="wood-btn sm" id="gOk">✔ 就是我</button>');
    setTimeout(function () {
      var inp = $('#gName'); inp.focus();
      var ok = function () {
        var v = inp.value.trim();
        if (v) {
          $('#guestName').textContent = v;
          try { localStorage.setItem('sdv-guest', v); } catch (e) { }
          closeModal(); toast('欢迎来到火星镇，' + v + '！', '🎊');
          FX.confetti(60); addGold(20); achieve('专属请柬');
        } else Chip.play('error');
      };
      $('#gOk').addEventListener('click', ok);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok(); });
    }, 60);
  }

  function showMusicState() {
    var button = $('#btnMusic');
    var playing = Chip.musicOn;
    button.classList.toggle('off', !playing);
    button.setAttribute('aria-pressed', String(playing));
    button.title = playing ? '静音' : '播放背景音乐';
    button.setAttribute('aria-label', button.title + ' · ' + Chip.musicTitle);
    $('#musicPrompt').hidden = Chip.muted || playing;
  }

  /* ---------------- 绑定 ---------------- */
  function bind() {
    // 章节跳转
    document.addEventListener('click', function (e) {
      if (e.target.closest('.modal') || e.target.closest('input,textarea,select')) return;
      var goEl = e.target.closest('[data-go]');
      if (goEl) { go(goEl.dataset.go); return; }
      var talkEl = e.target.closest('[data-talk]');
      if (talkEl) { say(TALK[talkEl.dataset.talk], talkEl.dataset.talk); Chip.play('open'); addGold(6); return; }
    });

    // 全局点击特效
    document.addEventListener('pointerdown', function (e) {
      if (e.target.closest('#musicPrompt, #btnMusic')) return;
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
      if (e.key === 'Escape') { closeModal(); $('#dialogue').classList.remove('show'); return; }
      // 输入框内或弹窗打开时，禁用数字/字母快捷键，避免输手机号误触功能栏
      if (e.target.closest('input,textarea,select') || $('#modal').classList.contains('show')) return;
      if (/^[1-5]$/.test(e.key)) {
        var slot = $$('.slot')[+e.key - 1];
        if (slot) slot.click();
        return;
      }
      if (e.key === ' ' && e.target.closest('#btnMusic, #musicPrompt')) return;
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
      Chip.setMuted(Chip.musicOn);
    });
    $('#musicPlay').addEventListener('click', function () { Chip.setMuted(false); });
    $('#musicMute').addEventListener('click', function () { Chip.setMuted(true); });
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
      modal('像素婚礼插画', '<img src="' + imgPath('hall.jpg') + '"><p>小镇场景示意，非实际婚宴场地照片</p>');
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
  function boot() {
    // 先把事件绑定好：即便后续初始化出错，导航/关闭等交互仍可用（不受可见性影响）
    try { bind(); } catch (e) { console.error('[wedding] bind 出错：', e); }

    // 真正启动：初始化 + 隐藏开场遮罩。仅在页面真正可见时执行，
    // 避开微信后台预渲染（hidden 时 innerWidth=0 / requestAnimationFrame 不跑 / setTimeout 异常）
    // 导致进度条被吃掉或画布 0 尺寸的问题。
    var started = false;
    function start() {
      if (started) return;
      started = true;

      tryDefaultMusic();
      loadState();
      try { $('#hudGold').textContent = state.gold; } catch (e) {}

      var isTouch = matchMedia('(hover:none)').matches || 'ontouchstart' in window || innerWidth < 720;
      try {
        PixIcon.mount(document);
        FX.start($('#fx-canvas'));
        // 游戏中的春季从三月开始，开场跟随婚礼月份。
        var monthsSinceMarch = (WEDDING_LOCAL.getUTCMonth() + 10) % 12;
        setSeason(Math.floor(monthsSinceMarch / 3), true);
        // 先探测图片目录（真图 → 仓库示例图），再渲染依赖图片的部分；
        // 探测只需几十毫秒，此时开机遮罩还在，用户无感知。
        pickImageBase(function () { applyImages(); renderInventory(); });
        renderBoard(); renderCalendar();
        Player.start();

        // 恢复名字 / URL 参数
        var q = new URLSearchParams(location.search).get('to');
        var saved = null;
        try { saved = localStorage.getItem('sdv-guest'); } catch (e) { }
        if (q || saved) $('#guestName').textContent = q || saved;

        function refreshTime() {
          tickCountdown();
          tickClock();
        }
        refreshTime();
        setInterval(refreshTime, 1000);
        addEventListener('pageshow', refreshTime);
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') {
            refreshTime();
            tryDefaultMusic();
          }
        });
        injectPersonalInfo();

        state.touch = isTouch;
        Player.enable(false);
        $('#dpad').classList.add('show');

      } catch (e) {
        console.error('[wedding] boot 初始化出错（已兜底继续）：', e);
      }

      // 无论如何都要隐藏开场遮罩，避免卡在进度条页面
      setTimeout(function () {
        try {
          var b = $('#boot');
          if (b) { b.classList.add('hide'); setTimeout(function () { if (b) b.style.display = 'none'; }, 700); }
          go(location.hash.slice(1), true);
        } catch (e2) {
          console.error('[wedding] 场景跳转出错（强制显示页面）：', e2);
          var b2 = $('#boot'); if (b2) b2.style.display = 'none';
        }

      }, 2200);
    }

    showMusicState();
    function tryDefaultMusic() {
      if (document.hidden || Chip.muted || Chip.musicOn) return;
      Chip.musicStart();
      showMusicState();
    }
    function startMusicOnGesture(e) {
      if (!e.isTrusted) return;
      if (e.type === 'keydown' && (e.altKey || e.metaKey || e.ctrlKey || ['Tab', 'Shift', 'Alt', 'Meta', 'Control'].indexOf(e.key) !== -1)) return;
      if (e.target.closest('#btnMusic, #musicPrompt') || (e.type === 'keydown' && e.key.toLowerCase() === 'm')) return;
      tryDefaultMusic();
    }
    document.addEventListener('WeixinJSBridgeReady', tryDefaultMusic);
    addEventListener('click', startMusicOnGesture, true);
    addEventListener('keydown', startMusicOnGesture, true);

    // 关键：仅在页面真正可见时才启动 boot。
    // 微信后台预渲染/冷启时为 hidden，需等 visibilitychange 变 visible 再跑；
    // pageshow(persisted) 覆盖 bfcache 恢复；3s 兜底避免极端情况永久不启动。
    if (document.visibilityState === 'visible') {
      start();
    } else {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') start();
      });
      setTimeout(function () { if (document.visibilityState === 'visible') start(); }, 3000);
    }
    addEventListener('pageshow', function (e) { if (e.persisted) start(); });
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
    // 婚礼日期：源码里只放占位，真实日期由 config.js 注入（便于开源脱敏）
    $$('[data-date-text]').forEach(function (el) {
      el.innerHTML = CFG.dateText + (CFG.dateNote ? '<em>' + CFG.dateNote + '</em>' : '');
    });
    $$('[data-time-text]').forEach(function (el) { el.textContent = WEDDING_TIME; });
    $$('[data-address]').forEach(function (el) { el.textContent = CFG.address; });
    $('#btnGuestbook').hidden = CFG.onlineReplies === false;
    if (CFG.onlineReplies === false) $('#btnRsvp').hidden = true;
    var t = CFG.groom + '❤️' + CFG.bride + '的婚礼邀请';
    var desc = CFG.dateText + '，' + WEDDING_TIME + '。我们在' + CFG.place + '等你来喝喜酒。';
    document.title = t;
    var m = $('#metaDesc'); if (m) m.setAttribute('content', desc);
    m = $('#ogTitle'); if (m) m.setAttribute('content', t);
    m = $('#ogDesc'); if (m) m.setAttribute('content', desc);
  }

  global.Game = { go: go, back: back, toast: toast, say: say, modal: modal, state: state };
  document.addEventListener('DOMContentLoaded', boot);
})(window);
