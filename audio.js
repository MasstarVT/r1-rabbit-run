/*
 * Rabbit Run - tiny WebAudio sound effects. No files, no dependencies.
 * The audio context is created on the first tap/key press; every call is guarded
 * so a device without working audio still plays the game silently.
 */
(function (global) {
  'use strict';
  var ctx = null;

  function ensure() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }

  function unlock() {
    var c = ensure();
    if (c && c.state === 'suspended') {
      try { c.resume(); } catch (e) {}
    }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    var c = ensure();
    if (!c) return;
    try {
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }

  function noise(dur, vol) {
    var c = ensure();
    if (!c) return;
    try {
      var len = Math.floor(c.sampleRate * dur);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var s = c.createBufferSource();
      s.buffer = buf;
      var g = c.createGain();
      g.gain.value = vol || 0.12;
      s.connect(g);
      g.connect(c.destination);
      s.start();
    } catch (e) {}
  }

  function play(name) {
    if (!ensure()) return;
    switch (name) {
      case 'jump': tone(300, 0.13, 'square', 0.04, 620); break;
      case 'dive': tone(360, 0.1, 'triangle', 0.04, 160); break;
      case 'slide': tone(240, 0.14, 'triangle', 0.055, 120); break;
      case 'move': tone(520, 0.045, 'triangle', 0.03, 600); break;
      case 'coin': tone(880, 0.07, 'square', 0.035, 1320); tone(1320, 0.09, 'square', 0.028, 1760, 0.06); break;
      case 'hit': noise(0.3, 0.15); tone(180, 0.3, 'sawtooth', 0.055, 55); break;
      case 'start': tone(392, 0.09, 'triangle', 0.035, 523); tone(523, 0.12, 'triangle', 0.035, 784, 0.08); break;
      default: break;
    }
  }

  global.RabbitAudio = { unlock: unlock, play: play };
})(typeof window !== 'undefined' ? window : globalThis);
