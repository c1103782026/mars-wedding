/* ============================================================
   婚礼请柬公开配置，宾客可随网页读取。
   guestRsvpEndpoint 填请柬回执服务地址。飞书凭证保存在服务端。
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
    guestRsvpEndpoint: 'https://mars-wedding-rsvp.pages.dev/api/guest-rsvp',
    imageBase: 'assets/img/',
    mobileImages: { 'town.jpg': 'mobile/town.webp', 'wedding.jpg': 'mobile/wedding.webp', 'hall.jpg': 'mobile/hall.webp', 'thanks.jpg': 'mobile/thanks.webp' },
    webpImages: { 'town.jpg': 'webp/town.webp', 'wedding.jpg': 'webp/wedding.webp', 'hall.jpg': 'webp/hall.webp', 'thanks.jpg': 'webp/thanks.webp', 'farm.jpg': 'webp/farm.webp' },
    musicFile: 'assets/audio/sunrise-pocket.mp3',
    musicStreamFile: 'assets/audio/sunrise-pocket.m4a?v=d509cf6b',
    musicTitle: '《走，一起去看日出吧》· 口袋里的日出',
    artVersion: 'pixel-37',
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
