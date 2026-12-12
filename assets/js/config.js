/* ============================================================
   婚礼请柬公开配置，宾客可随网页读取。
   guestRsvpEndpoint 填请柬回执服务地址。飞书凭证保存在服务端。
   ============================================================ */
(function () {
  'use strict';

  var events = {
    wedding: {
      eventName: '婚礼',
      eventLabel: '元旦婚礼',
      invitationIntro: '在新年的第一天，我们将开启共同的下一章。',
      invitationLead: '谨邀您来见证',
      date: '2027/01/01 12:00:00',
      dateText: '2027 年 1 月 1 日 · 星期五',
      timeText: '中午 12:00',
      dateNote: '元旦',
      place: '金凤桥安置房',
      address: '福建省仙游县金凤桥安置小区',
      guestRsvpEndpoint: 'https://mars-wedding-rsvp.pages.dev/api/guest-rsvp'
    },
    homecoming: {
      eventName: '回门宴',
      eventLabel: '回门宴',
      invitationIntro: '新婚回门，我们在福清备了喜酒，等亲友们来团聚。',
      invitationLead: '诚邀您出席',
      date: '2027/01/02 18:00:00',
      dateText: '2027 年 1 月 2 日 · 星期六',
      timeText: '晚上 18:00',
      dateNote: '',
      place: '融泰大酒楼',
      sharePlace: '福清融泰大酒楼',
      address: '福清市龙田镇融泰大酒楼',
      guestRsvpEndpoint: 'https://mars-wedding-rsvp.pages.dev/api/homecoming-rsvp'
    }
  };

  var shared = {
    groom: '陈顺航',
    bride: '施诗',
    parkingText: '',                  // 停车提示，如 '开车宾客请导航至：XX 停车场'
    onlineReplies: false,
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
  function invitation(eventId) {
    var cfg = Object.assign({ eventId: eventId }, shared, events[eventId]);
    cfg.address = cfg.address || cfg.place;
    cfg.mapPlace = cfg.address;
    cfg.hallText = cfg.eventLabel + ' · ' + cfg.timeText;
    cfg.shareTitle = cfg.groom + '❤️' + cfg.bride + '的' + cfg.eventName + '邀请';
    cfg.shareDescription = cfg.dateText + '，' + cfg.timeText + '。我们在' + (cfg.sharePlace || cfg.place) + '等你来喝喜酒。';
    return cfg;
  }

  if (typeof window === 'undefined') {
    // 静态生成器与浏览器使用同一份场次资料。
    module.exports = Object.fromEntries(Object.keys(events).map(id => [id, invitation(id)]));
  } else {
    window.SDW_CONFIG = invitation(document.documentElement.getAttribute('data-event') || 'wedding');
  }
})();
