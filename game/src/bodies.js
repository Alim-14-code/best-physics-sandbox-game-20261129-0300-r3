/* bodies.js — ORBITWORKS body factory and trail bookkeeping.
 *
 * Every thing in the world is a plain object. Gravity bodies (planet,
 * star, black hole, asteroid) have mass and are solid; gameplay objects
 * (stardust ring, landing pad, launch station) have mass 0 and are not
 * solid, so the probe can fly through a ring and rest on a pad.
 * Moving bodies keep a fading orbit trail of past positions.
 */
(function (global) {
  'use strict';

  var TRAIL_LEN = 120; // points, one pushed every 6th physics step ≈ 6 s of trail

  var PALETTES = {
    planet: [
      { body: '#3f8cff', glow: '#7db4ff', atmo: 'rgba(90,160,255,0.35)' },
      { body: '#ff7a59', glow: '#ffb199', atmo: 'rgba(255,122,89,0.35)' },
      { body: '#37c978', glow: '#7ce8a8', atmo: 'rgba(55,201,120,0.35)' },
      { body: '#b678f0', glow: '#d3a9ff', atmo: 'rgba(182,120,240,0.35)' },
      { body: '#f0b429', glow: '#ffd97a', atmo: 'rgba(240,180,41,0.35)' }
    ]
  };

  var _uid = 0;
  function nextId() { return ++_uid; }

  function base(type, x, y, r) {
    return {
      id: nextId(),
      type: type,
      x: x, y: y,
      vx: 0, vy: 0,
      r: r,
      mass: 0,
      solid: false,
      fixed: true,      // true: bolted to the sky; false: drifts under gravity
      trail: [],
      color: '#ffffff',
      glow: '#ffffff',
      atmo: 'rgba(255,255,255,0.2)',
      ringed: false,    // gas-giant ring, drawn tilted
      label: ''
    };
  }

  // A planet: the workhorse gravity body. `palette` picks its colours.
  function makePlanet(x, y, r, mass, opts) {
    opts = opts || {};
    var b = base('planet', x, y, r);
    b.mass = mass;
    b.solid = true;
    var pal = PALETTES.planet[opts.palette || 0];
    b.color = pal.body;
    b.glow = pal.glow;
    b.atmo = pal.atmo;
    b.ringed = !!opts.ringed;
    b.fixed = opts.fixed !== false;
    if (opts.vx) b.vx = opts.vx;
    if (opts.vy) b.vy = opts.vy;
    b.label = opts.label || 'Planet';
    return b;
  }

  // A star: hot, bright, heavy. Same gravity rules, hotter colours.
  function makeStar(x, y, r, mass, opts) {
    opts = opts || {};
    var b = base('star', x, y, r);
    b.mass = mass;
    b.solid = true;
    b.color = '#ffd166';
    b.glow = '#fff3b0';
    b.atmo = 'rgba(255,190,80,0.45)';
    b.fixed = opts.fixed !== false;
    if (opts.vx) b.vx = opts.vx;
    if (opts.vy) b.vy = opts.vy;
    b.label = opts.label || 'Star';
    return b;
  }

  // A black hole: huge pull, small event horizon. Touching the horizon
  // swallows the probe — no landing, no bounce.
  function makeBlackHole(x, y, r, mass, opts) {
    opts = opts || {};
    var b = base('blackhole', x, y, r);
    b.mass = mass;
    b.solid = true;
    b.color = '#0a0a12';
    b.glow = '#c77dff';
    b.atmo = 'rgba(160,90,255,0.5)';
    b.fixed = opts.fixed !== false;
    if (opts.vx) b.vx = opts.vx;
    if (opts.vy) b.vy = opts.vy;
    b.label = opts.label || 'Black hole';
    return b;
  }

  // A drifting rock: small mass, solid, free-floating by default.
  function makeAsteroid(x, y, r, opts) {
    opts = opts || {};
    var b = base('asteroid', x, y, r);
    b.mass = opts.mass || 60;
    b.solid = true;
    b.color = '#8d7d6b';
    b.glow = '#b8a894';
    b.atmo = 'rgba(141,125,107,0.25)';
    b.fixed = false;
    if (opts.vx) b.vx = opts.vx;
    if (opts.vy) b.vy = opts.vy;
    b.spin = Math.random() * Math.PI * 2;
    b.label = 'Asteroid';
    return b;
  }

  // A stardust ring: fly through it to collect it. No mass, no solid.
  function makeRing(x, y, opts) {
    opts = opts || {};
    var b = base('ring', x, y, 24);
    b.collected = false;
    b.sparkle = 0; // counts down after collection for the burst effect
    b.label = 'Stardust ring';
    return b;
  }

  // A landing pad: the goal. Soft touchdown (speed <= maxLandSpeed,
  // coming down onto the pad) wins the level; anything else is a crash.
  function makePad(x, y, opts) {
    opts = opts || {};
    var b = base('pad', x, y, 30);
    b.maxLandSpeed = opts.maxLandSpeed || 130;
    b.color = '#2ee6a8';
    b.glow = '#8affd1';
    b.atmo = 'rgba(46,230,168,0.3)';
    b.label = 'Landing pad';
    return b;
  }

  // A launch station: where the probe starts and the player aims from.
  function makeStation(x, y, opts) {
    opts = opts || {};
    var b = base('station', x, y, 22);
    b.color = '#9fb4d8';
    b.glow = '#d7e3ff';
    b.atmo = 'rgba(160,180,216,0.3)';
    b.label = 'Launch station';
    return b;
  }

  // Push the body's current position onto its trail, capped at length.
  function pushTrail(b) {
    if (b.fixed) return;
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > TRAIL_LEN) b.trail.shift();
  }

  // An asteroid field: a loose cluster of rocks on slow drift.
  function makeAsteroidField(cx, cy, count, spread) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var d = Math.random() * spread;
      var r = 7 + Math.random() * 9;
      out.push(makeAsteroid(
        cx + Math.cos(a) * d,
        cy + Math.sin(a) * d,
        r,
        { vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14 }
      ));
    }
    return out;
  }

  global.OWBodies = {
    makePlanet: makePlanet,
    makeStar: makeStar,
    makeBlackHole: makeBlackHole,
    makeAsteroid: makeAsteroid,
    makeAsteroidField: makeAsteroidField,
    makeRing: makeRing,
    makePad: makePad,
    makeStation: makeStation,
    pushTrail: pushTrail,
    TRAIL_LEN: TRAIL_LEN
  };
})(typeof window !== 'undefined' ? window : globalThis);
