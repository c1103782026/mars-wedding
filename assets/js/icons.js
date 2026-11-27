/* ============================================================
   像素图标引擎 —— 用字符矩阵绘制 16bit 风格图标
   ============================================================ */
(function (global) {
  'use strict';

  var PAL = {
    '.': null,
    K: '#3b2a1a', // 深棕黑
    W: '#fff8e8', // 白
    E: '#f3e0b8', // 米
    F: '#c9a86a', // 浅棕
    M: '#8b5a2b', // 木
    R: '#d9453b', // 红
    r: '#8f231b', // 暗红
    P: '#f08bb0', // 粉
    p: '#c25a83', // 暗粉
    Y: '#f6c243', // 金
    O: '#e08a2e', // 橙
    G: '#5fa845', // 绿
    g: '#3f7a2c', // 暗绿
    B: '#67c1e8', // 蓝
    C: '#d8f2ff', // 淡蓝/钻
    S: '#9aa7b0'  // 灰
  };

  var ICONS = {
    /* 信封 · 邀请函 */
    envelope: [
      '..........',
      '.EEEEEEEE.',
      '.EFEEEEFE.',
      '.EEFEEFEE.',
      '.EEEFFEEE.',
      '.EEEEEEEE.',
      '.EEERrEEE.',
      '.EEERREEE.',
      '.EEEEEEEE.',
      '..........'
    ],
    /* 日历 */
    calendar: [
      '..........',
      '..K....K..',
      '.KKKKKKKK.',
      '.RRRRRRRR.',
      '.WWWWWWWW.',
      '.WKWKWKWW.',
      '.WWWWWWWW.',
      '.WKWKWRWW.',
      '.KKKKKKKK.',
      '..........'
    ],
    /* 爱心 */
    heart: [
      '..........',
      '..RR..RR..',
      '.RWRRRRRR.',
      '.RWRRRRRR.',
      '.RRRRRRRR.',
      '..RRRRRR..',
      '...RRRR...',
      '....RR....',
      '..........',
      '..........'
    ],
    /* 相机 */
    camera: [
      '..........',
      '...KKK....',
      '.KKKKKKKK.',
      '.KSSSSSSK.',
      '.KSKKKKSK.',
      '.KSKBCKSK.',
      '.KSKKKKSK.',
      '.KSSSSSSK.',
      '.KKKKKKKK.',
      '..........'
    ],
    /* 礼物盒 */
    gift: [
      '..........',
      '...R..R...',
      '..RRRRRR..',
      '.YYYYYYYY.',
      '.YOYRRYOY.',
      '.YYYRRYYY.',
      '.YOYRRYOY.',
      '.YYYRRYYY.',
      '.KKKKKKKK.',
      '..........'
    ],
    /* 戒指 */
    ring: [
      '....C.....',
      '...CWC....',
      '....C.....',
      '..YYYYYY..',
      '.YY....YY.',
      '.Y......Y.',
      '.Y......Y.',
      '.YY....YY.',
      '..YYYYYY..',
      '..........'
    ],
    /* 地图 */
    map: [
      '..........',
      '.EEEEEEEE.',
      '.EGGEEGGE.',
      '.EGGEEGGE.',
      '.EEERrEEE.',
      '.EERRRREE.',
      '.EEERrEEE.',
      '.EGGEEGGE.',
      '.EEEEEEEE.',
      '..........'
    ],
    /* 音符 · 留言 */
    note: [
      '..........',
      '......KKK.',
      '......KKK.',
      '.....KK.K.',
      '.....KK...',
      '.KKKKK....',
      'KKKKKK....',
      'KKKKK.....',
      '.KKK......',
      '..........'
    ],
    /* 星星 */
    star: [
      '....Y.....',
      '....YY....',
      '...YWYY...',
      'YYYYWYYYYY',
      '.YYYWYYYY.',
      '..YYYYYY..',
      '..YYYYYY..',
      '.YYY..YYY.',
      '.YY....YY.',
      '..........'
    ],
    /* 花 */
    flower: [
      '..........',
      '...PPP....',
      '..PPPPP...',
      '.PPYYYPP..',
      '..PPPPP...',
      '...PPP....',
      '....g.....',
      '...Gg.....',
      '....gG....',
      '....g.....'
    ],
    /* 南瓜（成就） */
    pumpkin: [
      '..........',
      '....gg....',
      '..OOOOOO..',
      '.OOKOOKOO.',
      '.OOOOOOOO.',
      '.OOKKKKOO.',
      '.OOOKKOOO.',
      '..OOOOOO..',
      '..........',
      '..........'
    ]
  };

  /** 生成 canvas 元素 */
  function make(name, scale) {
    var grid = ICONS[name] || ICONS.star;
    var s = scale || 4;
    var w = grid[0].length, h = grid.length;
    var cv = document.createElement('canvas');
    cv.width = w * s; cv.height = h * s;
    var ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var c = PAL[grid[y][x]];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
    return cv;
  }

  /** 把页面上所有 [data-icon] 渲染出来 */
  function mount(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      if (el.dataset.iconDone) return;
      el.dataset.iconDone = '1';
      el.appendChild(make(el.dataset.icon, 6));
    });
  }

  global.PixIcon = { make: make, mount: mount, list: Object.keys(ICONS) };
})(window);
