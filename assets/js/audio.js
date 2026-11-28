/* ============================================================
   请柬配乐播放器、像素交互音效与模板试听旋律
   ============================================================ */
(function (global) {
  'use strict';

  var AC = global.AudioContext || global.webkitAudioContext;
  var ctx = null, master = null, musicGain = null, sfxGain = null;
  var musicFilter = null, reverb = null, reverbFb = null, reverbWet = null;
  var musicLoop = null, musicSource = null;
  var musicOffset = 0, musicStartedAt = 0;
  var MUSIC_LEVEL = 0.64;
  var muteKey = 'mars-wedding-muted-v1';
  var muted = false;
  try { muted = localStorage.getItem(muteKey) === 'yes'; } catch (e) {}
  var config = global.SDW_CONFIG || {};
  var track = config.musicFile ? (document.getElementById('weddingMusic') || new Audio()) : null;
  var trackPlaying = false, sourcesExhausted = false;
  var opening = document.getElementById('musicOpening');
  if (opening && opening.dataset.track !== config.musicFile) opening = null;
  var openingDecoded, streamHeard = false, streamAligned = false;
  var requested = false, retryAfter = 0, bridgeTried = false, boundaryTimer;
  var retryTimer, retryDelay = 3500;
  var resumeAt = null, lastStreamPosition = 0, stallTimer;
  if (track) {
    track.preload = opening && AC ? 'none' : 'auto';
    track.loop = true;
    track.volume = MUSIC_LEVEL;
    if (config.musicStreamFile && track.canPlayType('audio/mp4; codecs="mp4a.40.2"')) {
      var streamSource = document.createElement('source');
      streamSource.type = 'audio/mp4';
      streamSource.src = config.musicStreamFile;
      track.appendChild(streamSource);
      var originalSource = document.createElement('source');
      originalSource.src = config.musicFile;
      originalSource.addEventListener('error', function () {
        sourcesExhausted = true;
        setTrackPlaying(false);
        recoverRecording();
      });
      track.appendChild(originalSource);
    } else {
      track.src = config.musicFile;
    }
    track.addEventListener('playing', function () {
      if (muted || !requested || track.paused) return;
      clearTimeout(stallTimer);
      trackPlaying = true;
      takeOverFromOpening();
    });
    track.addEventListener('loadedmetadata', function () {
      if (resumeAt === null) return;
      if (resumeAt >= track.duration - 0.15) { resumeAt = null; return; }
      try { track.currentTime = resumeAt; } catch (e) {}
    });
    track.addEventListener('timeupdate', function () {
      if (streamHeard && !track.paused && !track.seeking && track.readyState >= 2) {
        lastStreamPosition = track.currentTime;
      }
    });
    ['progress', 'canplaythrough', 'seeked', 'timeupdate'].forEach(function (event) {
      track.addEventListener(event, function () {
        if (trackPlaying && !streamHeard && musicSource && track.readyState >= 3) takeOverFromOpening();
      });
    });
    ['pause', 'waiting', 'ended', 'error'].forEach(function (event) {
      track.addEventListener(event, function () { setTrackPlaying(false); });
    });
    track.addEventListener('error', recoverRecording);
    track.addEventListener('waiting', function () {
      if (!streamHeard || !requested || muted) return;
      clearTimeout(stallTimer);
      stallTimer = setTimeout(function () {
        if (!streamHeard || !requested || muted || document.hidden || track.paused || track.readyState >= 3) return;
        recoverRecording();
        track.load();
        musicStart();
      }, 6500);
    });
  }
  function notifyMusicState() {
    global.dispatchEvent(new Event('weddingmusicchange'));
  }
  function setTrackPlaying(playing) {
    trackPlaying = playing;
    notifyMusicState();
  }

  function recoverRecording() {
    clearTimeout(stallTimer);
    streamAligned = false;
    if (streamHeard) {
      resumeAt = track.currentTime > 0 ? track.currentTime : lastStreamPosition;
      streamHeard = false;
      if (requested && !muted && !document.hidden) { resume(); playOpening(); }
    }
    scheduleStreamRetry();
  }

  function takeOverFromOpening() {
    if (!requested || muted || track.paused || track.seeking) return;
    if (musicSource && ctx.state === 'running' && !streamAligned) {
      var position = resumeAt === null ? loopPosition() : resumeAt;
      if (resumeAt !== null && !track.seekable.length && Math.abs(track.currentTime - position) > 0.5) {
        position = loopPosition();
      }
      // 弱网下先攒够几秒，再交给完整录音，以免刚切换就卡住。
      var ranges = track.buffered;
      var ready = ranges.length === 0 && track.readyState === 4;
      var bufferEnd = Math.min(position + 6, track.duration || Infinity) - 0.05;
      for (var i = 0; i < ranges.length; i++) {
        if (ranges.start(i) <= position + 0.1 && ranges.end(i) >= bufferEnd) ready = true;
      }
      if (!ready) return;
      if (Math.abs(track.currentTime - position) > 0.18) {
        var seekable = track.seekable;
        var canSeek = false;
        for (var j = 0; j < seekable.length; j++) {
          if (seekable.start(j) <= position && seekable.end(j) >= position) canSeek = true;
        }
        if (!canSeek) {
          // 有些静态服务器不支持分段请求，在前奏下一次回到开头时接入。
          track.pause();
          try { track.currentTime = 0; } catch (e) {}
          boundaryTimer = setTimeout(function () {
            boundaryTimer = null;
            if (!requested || muted || document.hidden) return;
            streamAligned = true;
            musicStart();
          }, (musicLoop.duration - loopPosition()) * 1000);
          return;
        }
        streamAligned = true;
        try { track.currentTime = position; } catch (e) { /* 某些内核只支持从头播放。 */ }
        if (track.seeking) return;
      }
    }
    streamHeard = true;
    resumeAt = null;
    retryDelay = 3500;
    clearTimeout(retryTimer);
    retryTimer = null;
    stopMusicLoop();
    track.muted = false;
    setTrackPlaying(true);
  }

  var NOTES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

  function freq(name) {
    if (!name || name === '-') return 0;
    var m = /^([A-G]#?)(\d)$/.exec(name);
    if (!m) return 0;
    var n = NOTES[m[1]] + (parseInt(m[2], 10) + 1) * 12;
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  function init() {
    if (ctx || !AC) return;
    ctx = new AC();
    ctx.onstatechange = notifyMusicState;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(track ? ctx.destination : master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.5; sfxGain.connect(master);
    // 八音盒的高音经低通柔化，再加入少许回声。
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass'; musicFilter.frequency.value = 2600; musicFilter.Q.value = 0.4;
    musicFilter.connect(musicGain);
    reverb = ctx.createDelay(1.0); reverb.delayTime.value = 0.225;
    reverbFb = ctx.createGain(); reverbFb.gain.value = 0.34;
    reverbWet = ctx.createGain(); reverbWet.gain.value = 0.20;
    reverb.connect(reverbFb); reverbFb.connect(reverb);
    reverb.connect(reverbWet); reverbWet.connect(musicGain);
    musicFilter.connect(reverb);
  }

  function resume() {
    if (muted) return;
    try {
      init();
      if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
        var resumed = ctx.resume();
        if (resumed) resumed.catch(function () {});
      }
    } catch (e) { /* 音频设备不可用时，仍可浏览请柬。 */ }
  }

  /** 单音 */
  function tone(o) {
    init(); if (!ctx) return;
    var t0 = o.at || ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(o.f2, 1), t0 + (o.dur || 0.1));
    var vol = o.vol == null ? 0.3 : o.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
    osc.connect(g); g.connect(sfxGain);
    osc.start(t0); osc.stop(t0 + (o.dur || 0.1) + 0.02);
    return osc;
  }

  /** 噪声（用于水花 / 沙沙） */
  function noise(dur, vol) {
    init(); if (!ctx) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400;
    var g = ctx.createGain(); g.gain.value = vol || 0.22;
    src.connect(f); f.connect(g); g.connect(sfxGain); src.start();
  }

  var SFX = {
    click: function () { tone({ f: 620, dur: 0.06, type: 'square', vol: 0.22 }); },
    hover: function () { tone({ f: 880, dur: 0.04, type: 'triangle', vol: 0.12 }); },
    confirm: function () {
      init(); var t = ctx.currentTime;
      tone({ f: 523, dur: 0.08, at: t });
      tone({ f: 784, dur: 0.12, at: t + 0.07 });
    },
    cancel: function () { tone({ f: 300, f2: 150, dur: 0.14, type: 'square', vol: 0.24 }); },
    coin: function () {
      init(); var t = ctx.currentTime;
      tone({ f: 988, dur: 0.06, at: t, vol: 0.22 });
      tone({ f: 1319, dur: 0.16, at: t + 0.06, vol: 0.2 });
    },
    heart: function () {
      init(); var t = ctx.currentTime;
      tone({ f: 659, dur: 0.09, at: t, type: 'triangle', vol: 0.26 });
      tone({ f: 880, dur: 0.14, at: t + 0.08, type: 'triangle', vol: 0.22 });
    },
    open: function () {
      init(); var t = ctx.currentTime;
      [523, 659, 784, 1046].forEach(function (f, i) {
        tone({ f: f, dur: 0.1, at: t + i * 0.06, type: 'square', vol: 0.2 });
      });
    },
    achieve: function () {
      init(); var t = ctx.currentTime;
      [523, 659, 784, 1046, 1319].forEach(function (f, i) {
        tone({ f: f, dur: 0.14, at: t + i * 0.08, type: 'square', vol: 0.24 });
        tone({ f: f / 2, dur: 0.14, at: t + i * 0.08, type: 'triangle', vol: 0.14 });
      });
    },
    splash: function () { noise(0.28, 0.2); tone({ f: 420, f2: 180, dur: 0.18, type: 'sine', vol: 0.16 }); },
    text: function () { tone({ f: 1200 + Math.random() * 200, dur: 0.02, type: 'square', vol: 0.05 }); },
    error: function () { tone({ f: 180, dur: 0.2, type: 'sawtooth', vol: 0.2 }); }
  };

  function play(name) { if (muted) return; resume(); if (ctx && SFX[name]) try { SFX[name](); } catch (e) { } }

  /* 华晨宇《小镇里的花》· 像素八音盒
     模板缺省的短试听旋律。私人版通过 config.musicFile 提供完整编配。
     作曲、原唱：华晨宇。参考：https://music.163.com/song?id=2006472438 */
  // 每个小节四拍。旋律里的数字以四分音符为一拍，短横线表示休止。
  var BGM = {
    title: '《小镇里的花》· 像素八音盒',
    bpm: 100,
    bars: [
      { chord: 'Csm', melody: [['C#5', 1], ['G#4', 1], ['C#5', 1], ['D#5', 0.5], ['E5', 0.5]] },
      { chord: 'A',   melody: [['A4', 2], ['B4', 1], ['G#4', 1]] },
      { chord: 'A',   melody: [['A4', 1], ['G#4', 1], ['C#5', 1], ['D#5', 1]] },
      { chord: 'E',   melody: [['E5', 2], ['-', 1], ['G#4', 0.5], ['B4', 0.5]] },

      { chord: 'E',   melody: [['D#5', 0.5], ['E5', 2.5], ['C#5', 0.5], ['B4', 0.5]] },
      { chord: 'Csm', melody: [['G#4', 1], ['B4', 1], ['-', 0.5], ['C#5', 0.5], ['D#5', 0.5], ['C#5', 0.5]] },
      { chord: 'A',   melody: [['C#5', 1.75], ['B4', 2.25]] },
      { chord: 'Fsm', melody: [['-', 1], ['C#5', 1], ['G#4', 1], ['F#4', 1]] },

      { chord: 'E',   melody: [['G#4', 2.5], ['-', 0.5], ['F#4', 0.5], ['G#4', 0.5]] },
      { chord: 'B',   melody: [['B4', 1], ['G#4', 1], ['B4', 1], ['C#5', 0.5], ['B4', 0.5]] },
      { chord: 'A',   melody: [['C#5', 1.5], ['B4', 0.5], ['G#4', 1], ['F#4', 1]] },
      { chord: 'E',   melody: [['E5', 1.5], ['B4', 0.5], ['G#4', 1], ['-', 1]] }
    ]
  };

  // 低音与三颗拨弦音按从低到高排列，给主旋律留出空间。
  var VOICINGS = {
    E:   ['E3', 'B3', 'E4', 'G#4'],
    A:   ['A2', 'E3', 'C#4', 'E4'],
    B:   ['B2', 'F#3', 'B3', 'D#4'],
    Csm: ['C#3', 'G#3', 'B3', 'E4'],
    Fsm: ['F#2', 'C#3', 'A3', 'C#4']
  };

  // 用音符在本机合成一遍。浏览器负责按采样点循环，切换章节时音乐可以连续播放。
  function makeMusicLoop() {
    var beat = 60 / BGM.bpm;
    var rate = 24000;
    var loop = ctx.createBuffer(1, Math.round(BGM.bars.length * 4 * beat * rate), rate);
    var samples = loop.getChannelData(0);

    function pluck(at, note, duration, level, brightness) {
      if (note === '-') return;
      var start = Math.round(at * rate);
      var count = Math.min(Math.round(duration * rate), samples.length - start);
      var radians = 2 * Math.PI * freq(note) / rate;
      for (var i = 0; i < count; i++) {
        var t = i / rate;
        var phase = radians * i;
        var edge = Math.min(1, t / 0.009, (count - i) / (rate * 0.075));
        var body = Math.sin(phase) * Math.exp(-1.9 * t);
        var chime = (Math.sin(2 * phase) + 0.32 * Math.sin(3.01 * phase)) * Math.exp(-6 * t);
        samples[start + i] += level * edge * (body + brightness * chime);
      }
    }

    BGM.bars.forEach(function (bar, index) {
      var start = index * 4 * beat;
      var chord = VOICINGS[bar.chord];
      pluck(start, chord[0], beat * 2.5, 0.21, 0.12);
      pluck(start + beat * 0.75, chord[1], beat * 1.4, 0.12, 0.20);
      pluck(start + beat * 1.5, chord[2], beat * 1.6, 0.12, 0.22);
      pluck(start + beat * 2.5, chord[3], beat * 1.5, 0.10, 0.25);
      var at = start;
      bar.melody.forEach(function (note) {
        var length = note[1] * beat;
        pluck(at, note[0], length * 0.96, 0.53, 0.38);
        at += length;
      });
    });
    return loop;
  }

  function decodeOpening(decoder) {
    return new Promise(function (resolve, reject) {
      var encoded = atob(opening.textContent.trim());
      var bytes = Uint8Array.from(encoded, function (ch) { return ch.charCodeAt(0); });
      var decoding = decoder.decodeAudioData(bytes.buffer, resolve, reject);
      if (decoding) decoding.catch(reject);
    });
  }

  // 在选择框出现时静默准备前奏。离线解码无需开启扬声器或下载完整音频。
  var OfflineAC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
  if (track && opening && AC && OfflineAC) {
    try {
      decodeOpening(new OfflineAC(1, 1, 22050)).then(function (buffer) {
        if (!musicLoop) musicLoop = buffer;
      }, function () {});
    } catch (e) { /* 旧内核在首次点击时解码。 */ }
  }

  function startOpening(buffer) {
    if (!buffer || muted || !requested || streamHeard || musicSource) return;
    musicLoop = buffer;
    track.muted = true;
    startMusicLoop();
    notifyMusicState();
  }

  function playOpening() {
    if (!opening || streamHeard || musicSource || !ctx) return;
    if (musicLoop) { startOpening(musicLoop); return; }
    // 用户点得比预解码更快，或旧内核仅允许手势内解码时，立即使用现场的音频上下文。
    if (!openingDecoded) {
      openingDecoded = decodeOpening(ctx).catch(function () { openingDecoded = null; });
    }
    openingDecoded.then(startOpening);
  }

  function musicStart() {
    if (muted) return false;
    requested = true;
    resume();
    try {
      if (!track) return startMusicLoop();
      if (boundaryTimer != null) return true;
      if (trackPlaying && !track.paused && !track.muted) return true;
      playOpening();
      if (track.error || sourcesExhausted || track.networkState === track.NETWORK_NO_SOURCE) {
        sourcesExhausted = false;
        track.load();
      }
      var playback = track.play();
      if (playback) return playback.then(function () { return !muted && !track.paused; }, function (error) {
        if (track.paused) setTrackPlaying(false);
        if (requested && !muted && !bridgeTried && error && error.name === 'NotAllowedError' &&
            global.WeixinJSBridge && typeof global.WeixinJSBridge.invoke === 'function') {
          bridgeTried = true;
          try { global.WeixinJSBridge.invoke('getNetworkType', {}, retryStream); } catch (e) {}
        }
        return false;
      });
      // 旧版内核由 playing 事件通知真实播放状态。
      return trackPlaying;
    } catch (e) { return false; }
  }

  function startMusicLoop() {
    resume();
    if (!ctx || musicSource) return Boolean(musicSource);
    if (!musicLoop) musicLoop = makeMusicLoop();
    var now = ctx.currentTime;
    var source = ctx.createBufferSource();
    source.buffer = musicLoop;
    source.loop = true;
    source.connect(track ? musicGain : musicFilter);
    source.onended = function () { source.disconnect(); };
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(0, now);
    musicGain.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + 0.045);
    source.start(now, musicOffset);
    musicStartedAt = now;
    musicSource = source;
    return true;
  }

  function loopPosition() {
    return (musicOffset + ctx.currentTime - musicStartedAt) % musicLoop.duration;
  }

  function stopMusicLoop() {
    if (!musicSource) return;
    var now = ctx.currentTime;
    musicOffset = loopPosition();
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(musicGain.gain.value, now);
    musicGain.gain.linearRampToValueAtTime(0, now + 0.035);
    musicSource.stop(track ? now : now + 0.035);
    musicSource = null;
  }

  function musicStop() {
    requested = false;
    clearTimeout(boundaryTimer);
    boundaryTimer = null;
    clearTimeout(retryTimer);
    retryTimer = null;
    retryDelay = 3500;
    clearTimeout(stallTimer);
    if (track) {
      track.muted = true;
      track.pause();
      trackPlaying = false;
      if (!streamHeard) streamAligned = false;
    }
    stopMusicLoop();
  }

  function setMuted(value) {
    muted = value;
    bridgeTried = false;
    try {
      if (muted) localStorage.setItem(muteKey, 'yes');
      else localStorage.removeItem(muteKey);
    } catch (e) {}
    if (master) master.gain.value = muted ? 0 : 0.5;
    if (muted) musicStop();
    var started = !muted && musicStart();
    notifyMusicState();
    return started;
  }

  function musicRequested() {
    return !muted && requested;
  }

  function musicToggle() {
    var requested = musicRequested();
    setMuted(requested);
    return !requested;
  }

  function scheduleStreamRetry() {
    if (!requested || muted || streamHeard || retryTimer != null || navigator.onLine === false) return;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      retryStream();
    }, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 60000);
  }

  function retryStream() {
    if (!track || !requested || muted || document.hidden || navigator.onLine === false) return;
    resume();
    if (!track.error && !sourcesExhausted && !track.paused) return;
    if (Date.now() < retryAfter) { scheduleStreamRetry(); return; }
    retryAfter = Date.now() + 3000;
    musicStart();
  }
  global.addEventListener('online', function () {
    if (!requested || muted || document.hidden) return;
    retryAfter = 0;
    if (track && !streamHeard) { track.load(); musicStart(); }
    else retryStream();
  });
  document.addEventListener('WeixinJSBridgeReady', retryStream);
  document.addEventListener('click', function (event) {
    if (!event.target.closest('#musicPrompt, #btnMusic')) retryStream();
  });

  global.Chip = {
    play: play, resume: resume,
    musicStart: musicStart, musicStop: musicStop, musicToggle: musicToggle, setMuted: setMuted,
    get muted() { return muted; },
    get musicRequested() { return musicRequested(); },
    musicTitle: track ? (config.musicTitle || '配乐') : BGM.title,
    get musicOn() {
      return !muted && Boolean((track && trackPlaying && !track.paused && !track.muted) ||
        (musicSource && ctx.state === 'running'));
    }
  };
})(window);
