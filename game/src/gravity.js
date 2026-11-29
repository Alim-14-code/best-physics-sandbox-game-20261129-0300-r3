/* gravity.js — ORBITWORKS custom N-body gravity engine.
 *
 * No external physics library: plain Newtonian gravity with softening,
 * fixed-timestep semi-implicit Euler integration, circle collision and a
 * trajectory predictor that re-uses the exact same step function so the
 * dotted preview the player sees is the path the probe will really fly.
 * Units: pixels, seconds, and an arbitrary mass unit. World is the
 * 1280 x 720 canvas; y grows downwards like the canvas.
 */
(function (global) {
  'use strict';

  // Gravitational constant, tuned so a 1500-mass planet bends a
  // ~100 px/s launch into a visible slingshot arc — strong enough that
  // mid-speed launches arc high over the planet instead of flying flat.
  var G = 700;
  // Softening squared: keeps acceleration finite at a body's centre so
  // the probe never gets slingshotted to infinity by a near miss.
  var SOFT2 = 900;
  // Fixed physics step: the loop accumulates real time and steps in
  // 1/120 s slices so the flight is identical on any display.
  var STEP = 1 / 120;
  // Hard speed cap so a deep black-hole dive cannot explode the numbers.
  var MAX_SPEED = 1400;

  // Acceleration felt at (x, y) from every gravity body in the list.
  // Bodies with mass 0 (rings, pads, stations) pull nothing.
  function accelAt(x, y, bodies, out) {
    var ax = 0, ay = 0;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b.mass) continue;
      var dx = b.x - x;
      var dy = b.y - y;
      var r2 = dx * dx + dy * dy + SOFT2;
      var inv = 1 / Math.sqrt(r2);
      var a = G * b.mass * inv * inv * inv;
      ax += dx * a;
      ay += dy * a;
    }
    out.x = ax;
    out.y = ay;
    return out;
  }

  // One fixed step of a free body (the probe, or any moving body).
  // Semi-implicit Euler: velocity first, then position — stable enough
  // for orbit work at 120 Hz and cheap enough to run hundreds of
  // prediction steps per frame.
  function stepBody(p, bodies, dt, tmp) {
    accelAt(p.x, p.y, bodies, tmp);
    p.vx += tmp.x * dt;
    p.vy += tmp.y * dt;
    var sp = Math.hypot(p.vx, p.vy);
    if (sp > MAX_SPEED) {
      p.vx *= MAX_SPEED / sp;
      p.vy *= MAX_SPEED / sp;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  // Circle collision: returns the body the point overlaps, or null.
  // probeR is the probe radius; bodies use their own radius.
  function hitBody(x, y, probeR, bodies) {
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      if (!b.solid) continue;
      var dx = x - b.x;
      var dy = y - b.y;
      var rr = b.r + probeR;
      if (dx * dx + dy * dy < rr * rr) return b;
    }
    return null;
  }

  // Is the probe inside the pad's landing zone and slow enough?
  // Returns 'land' (soft touchdown), 'crash' (too fast / wrong angle)
  // or null (not touching the pad at all).
  function landingCheck(p, pad) {
    if (!pad) return null;
    var dx = p.x - pad.x;
    var dy = p.y - pad.y;
    var rr = pad.r + 16;
    if (dx * dx + dy * dy >= rr * rr) return null;
    var speed = Math.hypot(p.vx, p.vy);
    // Come down onto the pad's glowing top, not sideways into its legs.
    var fallingOnto = p.vy > -20;
    if (speed <= pad.maxLandSpeed && fallingOnto) return 'land';
    return 'crash';
  }

  // Predict the probe's future path from a launch state.
  // Returns { points: [{x,y}...], hit: body|null, escaped: boolean }.
  // Dots are sampled every `sampleEvery` steps so the caller can draw
  // one dot per sample. Stops early on collision or on leaving the
  // world with a margin, so the dotted line never runs off-screen.
  function predictPath(start, bodies, opts) {
    var steps = opts.steps || 360;          // 3 s of flight at 120 Hz
    var sampleEvery = opts.sampleEvery || 4;
    var margin = opts.margin || 80;
    var p = { x: start.x, y: start.y, vx: start.vx, vy: start.vy };
    var tmp = { x: 0, y: 0 };
    var points = [];
    var hit = null;
    var escaped = false;
    for (var i = 0; i < steps; i++) {
      stepBody(p, bodies, STEP, tmp);
      if (i % sampleEvery === 0) points.push({ x: p.x, y: p.y });
      var b = hitBody(p.x, p.y, 8, bodies);
      if (b) { hit = b; break; }
      if (p.x < -margin || p.x > 1280 + margin || p.y < -margin || p.y > 720 + margin) {
        escaped = true;
        break;
      }
    }
    return { points: points, hit: hit, escaped: escaped };
  }

  // Circular-orbit speed for a body of `mass` at distance `r`.
  // Used to give sandbox planets believable starting velocities.
  function orbitSpeed(mass, r) {
    return Math.sqrt(G * mass / Math.max(r, 1));
  }

  global.OWGravity = {
    G: G,
    STEP: STEP,
    MAX_SPEED: MAX_SPEED,
    accelAt: accelAt,
    stepBody: stepBody,
    hitBody: hitBody,
    landingCheck: landingCheck,
    predictPath: predictPath,
    orbitSpeed: orbitSpeed
  };
})(typeof window !== 'undefined' ? window : globalThis);
