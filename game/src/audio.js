/* audio.js — ORBITWORKS synthesized sound, WebAudio only.
 *
 * No audio files: every sound is built from oscillators and filtered
 * noise at runtime. The AudioContext is created lazily on the first
 * user gesture (browsers block audio before interaction), and a mute
 * toggle silences the master gain. Nothing here ever touches the
 * network.
 */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var thrustNodes = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch (e) {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq || 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  // A soft ambient drone that starts on first interaction and loops.
  function startAmbient() {
    if (!ensure() || muted || startAmbient._on) return;
    startAmbient._on = true;
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g = ctx.createGain();
    o1.type = 'sine'; o1.frequency.value = 55;
    o2.type = 'sine'; o2.frequency.value = 55.7;
    g.gain.value = 0.035;
    o1.connect(g); o2.connect(g);
    g.connect(master);
    o1.start(); o2.start();
  }

  var api = {
    unlock: function () { ensure(); startAmbient(); },
    isMuted: function () { return muted; },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    launch: function () { noise(0.5, 0.3, 900); tone(180, 0.45, 'sawtooth', 0.12, 520); },
    ring: function () { tone(880, 0.35, 'sine', 0.22); tone(1318, 0.5, 'sine', 0.14); },
    land: function () { tone(220, 0.3, 'triangle', 0.25, 110); noise(0.2, 0.15, 500); },
    crash: function () { noise(0.7, 0.4, 700); tone(90, 0.6, 'sawtooth', 0.25, 40); },
    click: function () { tone(660, 0.07, 'square', 0.08); },
    success: function () {
      var notes = [523, 659, 784, 1047];
      for (var i = 0; i < notes.length; i++) {
        (function (f, d) {
          setTimeout(function () { tone(f, 0.35, 'triangle', 0.2); }, d);
        })(notes[i], i * 110);
      }
    },
    thrustStart: function () {
      if (!ensure() || muted || thrustNodes) return;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var f = ctx.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.value = 70;
      f.type = 'lowpass';
      f.frequency.value = 400;
      g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.08);
      o.connect(f); f.connect(g); g.connect(master);
      o.start();
      thrustNodes = { o: o, g: g };
    },
    thrustStop: function () {
      if (!thrustNodes) return;
      var n = thrustNodes;
      thrustNodes = null;
      n.g.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.08);
      setTimeout(function () { try { n.o.stop(); } catch (e) {} }, 150);
    }
  };

  global.OWAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
