/* ============================================================
   婚礼信息配置 · 模板（占位内容，可安全提交到公开仓库）
   ------------------------------------------------------------
   使用方法：
     1. 复制本文件为同目录下的 config.js
        cp assets/js/config.example.js assets/js/config.js
     2. 打开 config.js，把下面的占位值换成你自己的信息
     3. config.js 已在 .gitignore 中，不会被提交 —— 你的隐私不会外泄

   字段说明见注释；留空的字段会自动隐藏对应文案。
   ============================================================ */
(function (global) {
  'use strict';

  global.SDW_CONFIG = {
    groom: '陈顺航',
    bride: '施诗',
    date: '2027/01/01 12:00:00',      // 倒计时目标（北京时间）
    dateText: '2027 年 1 月 1 日 · 星期五',
    timeText: '中午 12:00',
    dateNote: '元旦',
    place: '金凤南苑安置小区',
    address: '福建省莆田市仙游县金凤南苑安置小区',
    mapPlace: '福建省莆田市仙游县金凤南苑安置小区',
    parkingText: '',                  // 停车提示，如 '开车宾客请导航至：XX 停车场'
    hallText: '元旦婚礼 · 中午 12:00',
    onlineReplies: false,
    imageBase: 'assets/img/',
    musicFile: 'assets/audio/flowers-first-half.mp3',
    musicTitle: '《小镇里的花》· 婚礼器乐（前半首）',
    artVersion: 'pixel-34',
    album: [
      { file: 'window-veil.jpg', title: '窗前的头纱' },
      { file: 'petals.jpg', title: '花瓣落下时' },
      { file: 'tulip-portrait.jpg', title: '白色郁金香' },
      { file: 'hello.jpg', title: '一起挥挥手' },
      { file: 'red-curtain.jpg', title: '红幕对望' },
      { file: 'announcement.jpg', title: '我们官宣啦' }
    ]
  };
})(window);
