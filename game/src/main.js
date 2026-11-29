/* main.js — ORBITWORKS game state, loop and rules.
 *
 * One job: own the game. Phases: aim -> flight -> landed / crashed /
 * success. Sandbox mode reuses the same loop with build tools instead
 * of a fixed level. Physics steps run on a fixed 1/120 s clock; the
 * renderer draws whatever state holds. `?shot=` modes (cover, build,
 * success, sandbox) pre-stage deterministic scenes for screenshots and
 * set window.__shotReady when the first frames are drawn.
 */
(function () {
  'use strict';

  var G = window.OWGravity;
  var B = window.OWBodies;
  var LV = window.OWLevels;
  var R = window.OWRender;
  var UI = window.OWUI;
  var Audio = window.OWAudio;

  var W = 1280, H = 720;
  var PROBE_R = 8;
  var MAX_LAUNCH = 150;   // px/s at full power — near orbital speed, so gravity truly bends the flight
  var AIM_MAX_DRAG = 260; // px of pull-back for full power
  var THRUST = 260;       // px/s^2 while steering
  var FUEL_DRAIN = 25;    // % per second of thrust

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var params = new URLSearchParams(location.search);
  var seed = parseInt(params.get('seed') || '7', 10) || 7;
  var shot = params.get('shot') || '';

  // ---- state -------------------------------------------------------
  var s = {
    phase: 'aim',            // aim | flight | landed | crashed | success | sandbox-aim
    phaseLabel: 'Aim — drag from the station',
    sandbox: false,
    levelIndex: 1,           // 1-based for the HUD
    levelName: '',
    levelHint: '',
    levelCount: LV.count,
    station: null,
    pad: null,
    rings: [],
    bodies: [],
    probe: { x: 0, y: 0, vx: 0, vy: 0, visible: true },
    fuel: 100,
    score: 0,
    ringsGot: 0,
    ringsTotal: 0,
    elapsed: 0,
    shake: 0,
    particles: [],
    popup: null,
    prediction: null,
    aim: { active: false, x: 0, y: 0 },
    tool: 'aim',
    mass: 1500,
    ghost: null,
    sky: R.buildStars(seed),
    keys: {},
    dragBody: null,
    stepCount: 0,
    hold: false, // screenshot staging: freeze physics on the staged moment
    lastTime: 0,
    acc: 0,
    frames: 0
  };

  // ---- helpers -----------------------------------------------------
  function burst(x, y, color, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = (0.3 + Math.random() * 0.7) * speed;
      s.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        r: 1.5 + Math.random() * 2.5,
        color: color,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2
      });
    }
  }

  function allBodies() {
    // Gravity sees planets/stars/black holes/asteroids only.
    return s.bodies;
  }

  function launchVelocity() {
    var dx = s.station.x - s.aim.x;
    var dy = s.station.y - s.aim.y;
    var len = Math.hypot(dx, dy);
    if (len < 8) return { vx: 0, vy: 0, power: 0 };
    var power = Math.min(len / AIM_MAX_DRAG, 1);
    var sp = power * MAX_LAUNCH;
    return { vx: (dx / len) * sp, vy: (dy / len) * sp, power: power };
  }

  function updatePrediction() {
    var lv = launchVelocity();
    if (lv.power <= 0) { s.prediction = null; return; }
    s.prediction = G.predictPath(
      { x: s.station.x, y: s.station.y, vx: lv.vx, vy: lv.vy },
      allBodies(), { steps: 1440, sampleEvery: 8 }); // 12 s of flight, one dot per 8 steps
  }

  function updateFlightPrediction() {
    s.prediction = G.predictPath(
      { x: s.probe.x, y: s.probe.y, vx: s.probe.vx, vy: s.probe.vy },
      allBodies(), { steps: 1200, sampleEvery: 8 });
  }

  // ---- level loading ------------------------------------------------
  function loadLevel(index) {
    var data = LV.build(index);
    applyLevelData(data, false, index + 1);
  }

  function loadSandbox() {
    applyLevelData(LV.sandboxPreset(), true, 0);
  }

  function applyLevelData(data, sandbox, levelIndex) {
    s.sandbox = sandbox;
    s.levelIndex = levelIndex;
    s.levelName = (sandbox ? '★ ' : 'Level ' + levelIndex + ' · ') + data.name;
    s.levelHint = data.hint;
    s.station = data.station;
    s.pad = data.pad;
    s.rings = data.rings;
    s.bodies = data.bodies;
    s.ringsTotal = data.rings.length;
    s.ringsGot = 0;
    s.score = 0;
    s.fuel = data.fuel;
    s.elapsed = 0;
    s.particles = [];
    s.popup = null;
    s.shake = 0;
    s.parTime = data.parTime;
    s.hold = false;
    resetProbeToStation();
    s.phase = sandbox ? 'sandbox-aim' : 'aim';
    s.phaseLabel = sandbox ? 'Sandbox — build, then drag to launch' : 'Aim — drag from the station';
    // A default aim so the dotted prediction is visible immediately.
    s.aim = { active: true, x: s.station.x - 95, y: s.station.y + 65 };
    updatePrediction();
    UI.syncLevel(sandbox ? 'sandbox' : String(levelIndex - 1));
    UI.hideOverlay();
    UI.updateHUD(s);
  }

  function resetProbeToStation() {
    s.probe.x = s.station.x;
    s.probe.y = s.station.y;
    s.probe.vx = 0;
    s.probe.vy = 0;
    s.probe.visible = true;
    s.thrusting = false;
    Audio.thrustStop();
  }

  function reset() {
    if (s.sandbox) loadSandbox();
    else loadLevel(s.levelIndex - 1);
    UI.toast('Level reset — drag from the station to aim.');
  }

  // ---- launch / flight ----------------------------------------------
  function launch() {
    var lv = launchVelocity();
    if (lv.power <= 0.05) {
      UI.toast('Drag further from the station for more power.');
      return;
    }
    s.probe.vx = lv.vx;
    s.probe.vy = lv.vy;
    s.phase = 'flight';
    s.phaseLabel = 'Flying — steer with WASD / arrow keys';
    s.aim.active = false;
    Audio.unlock();
    Audio.launch();
    updateFlightPrediction();
  }

  function collectRings() {
    for (var i = 0; i < s.rings.length; i++) {
      var r = s.rings[i];
      if (r.collected) continue;
      var dx = s.probe.x - r.x;
      var dy = s.probe.y - r.y;
      if (dx * dx + dy * dy < 40 * 40) {
        r.collected = true;
        r.sparkle = 1;
        s.ringsGot++;
        s.score += 150;
        burst(r.x, r.y, '#ffe27a', 14, 90);
        Audio.ring();
        UI.toast('Stardust ring collected! ' + s.ringsGot + '/' + s.ringsTotal);
      }
    }
  }

  function finishSuccess() {
    s.phase = 'success';
    s.phaseLabel = 'Landed! Level complete';
    var timeBonus = s.parTime > 0 ? Math.max(0, Math.round((s.parTime - s.elapsed) * 10)) : 0;
    var fuelBonus = Math.round(s.fuel) * 3;
    var total = 1000 + timeBonus + fuelBonus;
    s.score += total;
    var stars = 1;
    if (s.ringsGot === s.ringsTotal && s.fuel >= 25) stars = 2;
    if (s.ringsGot === s.ringsTotal && s.fuel >= 50 && (s.parTime === 0 || s.elapsed <= s.parTime)) stars = 3;
    s.popup = {
      text: '+' + total + '  ' + (stars === 3 ? '★★★' : stars === 2 ? '★★☆' : '★☆☆'),
      sub: s.ringsGot + '/' + s.ringsTotal + ' rings · ' + Math.round(s.fuel) + '% fuel left',
      x: s.pad.x, y: s.pad.y - 70, alpha: 1
    };
    burst(s.pad.x, s.pad.y, '#2ee6a8', 26, 130);
    burst(s.pad.x, s.pad.y, '#ffe27a', 18, 90);
    Audio.land();
    Audio.success();
    var last = s.levelIndex >= LV.count;
    UI.showOverlay('success',
      'Level complete!',
      'You landed on the pad with ' + s.ringsGot + '/' + s.ringsTotal + ' rings and ' +
      Math.round(s.fuel) + '% fuel left. Score ' + s.score + '.' +
      (last ? ' That was the last level — try the Free Sandbox next!' : ''),
      stars);
  }

  function crash(reason, body) {
    s.phase = 'crashed';
    s.phaseLabel = 'Crashed — ' + reason;
    s.shake = 16;
    s.probe.visible = false;
    burst(s.probe.x, s.probe.y, '#ff6b6b', 30, 160);
    burst(s.probe.x, s.probe.y, '#e8eefc', 16, 110);
    Audio.thrustStop();
    Audio.crash();
    var msg = reason === 'blackhole' ? 'Swallowed by the black hole.'
      : reason === 'lost' ? 'Lost in deep space.'
      : 'You hit ' + (body ? body.label : 'a body') + ' too hard.';
    UI.showOverlay('crash', 'Crashed!', msg + ' Rings kept: ' + s.ringsGot + '/' + s.ringsTotal + '. Try a different line — the dotted preview shows the real path.', 0);
  }

  // One fixed physics step (1/120 s). When s.hold is set (screenshot
  // staging) the scene is frozen exactly as staged: no motion, no
  // crash, no collection — the shot shows the staged moment.
  function physicsStep(dt) {
    if (s.hold) return;
    s.stepCount++;
    var tmp = { x: 0, y: 0 };
    // Moving bodies drift under the same gravity.
    for (var i = 0; i < s.bodies.length; i++) {
      var b = s.bodies[i];
      if (b.fixed) continue;
      G.stepBody(b, s.bodies, dt, tmp);
      if (s.stepCount % 6 === 0) B.pushTrail(b);
      // Keep drifters inside the world with a soft bounce.
      if (b.x < 20 || b.x > W - 20) { b.vx *= -0.8; b.x = Math.max(20, Math.min(W - 20, b.x)); }
      if (b.y < 20 || b.y > H - 20) { b.vy *= -0.8; b.y = Math.max(20, Math.min(H - 20, b.y)); }
    }
    if (s.phase !== 'flight') return;

    // Thruster steering: hold a direction, spend fuel.
    var kx = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
    var ky = (s.keys.down ? 1 : 0) - (s.keys.up ? 1 : 0);
    s.thrusting = false;
    if ((kx !== 0 || ky !== 0) && s.fuel > 0) {
      var kl = Math.hypot(kx, ky);
      s.probe.vx += (kx / kl) * THRUST * dt;
      s.probe.vy += (ky / kl) * THRUST * dt;
      s.fuel = Math.max(0, s.fuel - FUEL_DRAIN * dt);
      s.thrusting = true;
      Audio.thrustStart();
    } else {
      Audio.thrustStop();
    }

    G.stepBody(s.probe, s.bodies, dt, tmp);
    s.elapsed += dt;

    collectRings();

    // Landing check first: the pad is not solid, so check before bodies.
    var land = G.landingCheck(s.probe, s.pad);
    if (land === 'land') { finishSuccess(); return; }
    if (land === 'crash') { crash('pad', s.pad); return; }

    var hit = G.hitBody(s.probe.x, s.probe.y, PROBE_R, s.bodies);
    if (hit) {
      crash(hit.type === 'blackhole' ? 'blackhole' : 'body', hit);
      return;
    }
    if (s.probe.x < -120 || s.probe.x > W + 120 || s.probe.y < -120 || s.probe.y > H + 120) {
      crash('lost', null);
      return;
    }
    // Refresh the in-flight prediction a few times a second.
    if (s.frames % 20 === 0) updateFlightPrediction();
  }

  // ---- sandbox tools -------------------------------------------------
  function bodyAt(x, y) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < s.bodies.length; i++) {
      var b = s.bodies[i];
      var d = Math.hypot(x - b.x, y - b.y) - b.r;
      if (d < bestD) { bestD = d; best = b; }
    }
    if (best && bestD < 12) return best;
    return null;
  }

  function placeAt(x, y) {
    var tool = s.tool;
    if (tool === 'planet') {
      s.bodies.push(B.makePlanet(x, y, 34, s.mass, { palette: (s.bodies.length) % 5 }));
    } else if (tool === 'star') {
      s.bodies.push(B.makeStar(x, y, 36, Math.max(s.mass * 1.4, 2000)));
    } else if (tool === 'blackhole') {
      s.bodies.push(B.makeBlackHole(x, y, 24, Math.max(s.mass * 3, 4000)));
    } else if (tool === 'asteroid') {
      var rocks = B.makeAsteroidField(x, y, 7, 90);
      for (var i = 0; i < rocks.length; i++) s.bodies.push(rocks[i]);
    } else if (tool === 'ring') {
      s.rings.push(B.makeRing(x, y));
      s.ringsTotal = s.rings.length;
    } else if (tool === 'pad') {
      s.pad.x = x; s.pad.y = y;
    }
    Audio.click();
    updatePrediction();
    UI.updateHUD(s);
  }

  function ghostFor(x, y) {
    var tool = s.tool;
    if (tool === 'planet') return { x: x, y: y, r: 34, color: '#3f8cff', label: 'Planet · mass ' + Math.round(s.mass) };
    if (tool === 'star') return { x: x, y: y, r: 36, color: '#ffd166', label: 'Star' };
    if (tool === 'blackhole') return { x: x, y: y, r: 24, color: '#c77dff', label: 'Black hole' };
    if (tool === 'asteroid') return { x: x, y: y, r: 60, color: '#8d7d6b', label: 'Asteroid field' };
    if (tool === 'ring') return { x: x, y: y, r: 24, color: '#ffe27a', label: 'Stardust ring' };
    if (tool === 'pad') return { x: x, y: y, r: 30, color: '#2ee6a8', label: 'Landing pad' };
    return null;
  }

  // ---- input handlers --------------------------------------------------
  function nearStation(x, y) {
    return Math.hypot(x - s.station.x, y - s.station.y) < 70;
  }

  var handler = {
    keys: s.keys,
    pointerDown: function (x, y) {
      Audio.unlock();
      if (s.phase === 'aim' || s.phase === 'sandbox-aim') {
        if (s.tool === 'move') {
          s.dragBody = bodyAt(x, y);
          return;
        }
        if (s.tool === 'delete') {
          var b = bodyAt(x, y);
          if (b) {
            s.bodies.splice(s.bodies.indexOf(b), 1);
            UI.toast(b.label + ' removed.');
            updatePrediction();
          }
          return;
        }
        if (s.tool !== 'aim') { placeAt(x, y); return; }
        if (nearStation(x, y)) {
          s.aim.active = true;
          s.aim.x = x; s.aim.y = y;
          updatePrediction();
        }
      }
    },
    pointerMove: function (x, y) {
      if (s.dragBody) {
        s.dragBody.x = x;
        s.dragBody.y = y;
        s.dragBody.vx = 0;
        s.dragBody.vy = 0;
        updatePrediction();
        return;
      }
      if ((s.phase === 'aim' || s.phase === 'sandbox-aim') && s.tool !== 'aim') {
        s.ghost = ghostFor(x, y);
      } else {
        s.ghost = null;
      }
    },
    pointerUp: function () {
      s.dragBody = null;
    },
    aimStart: function (x, y) {
      if ((s.phase === 'aim' || s.phase === 'sandbox-aim') && s.tool === 'aim' && nearStation(x, y)) {
        s.aim.active = true;
        s.aim.x = x; s.aim.y = y;
        updatePrediction();
      }
    },
    aimMove: function (x, y) {
      if (s.aim.active && (s.phase === 'aim' || s.phase === 'sandbox-aim') && s.tool === 'aim') {
        s.aim.x = x; s.aim.y = y;
        updatePrediction();
      }
    },
    aimEnd: function () {
      if (s.aim.active && (s.phase === 'aim' || s.phase === 'sandbox-aim') && s.tool === 'aim') {
        s.aim.active = false;
        launch();
      }
    },
    keyAction: function (code) {
      if (code === 'KeyR') reset();
      else if (code === 'KeyM') {
        var m = Audio.toggleMute();
        document.getElementById('btn-mute').textContent = m ? '🔇 Muted' : '🔊 Sound';
      } else if (code === 'KeyH') UI.toggleHelp(true);
      else if (code === 'Escape') UI.toggleHelp(false);
      else if (code === 'Space' && (s.phase === 'aim' || s.phase === 'sandbox-aim')) {
        launch();
      }
    }
  };

  // ---- UI callbacks ----------------------------------------------------
  var uiCallbacks = {
    onTool: function (id) {
      s.tool = id;
      s.ghost = null;
      UI.setToolActive(id);
      if (id !== 'aim') {
        UI.toast('Sandbox tool: ' + id + ' — click the sky to place it. Mass slider sets gravity strength.');
      }
      if (id === 'aim' && (s.phase === 'aim' || s.phase === 'sandbox-aim')) updatePrediction();
    },
    onLaunch: function () { if (s.phase === 'aim' || s.phase === 'sandbox-aim') launch(); },
    onReset: reset,
    onLevel: function (v) {
      if (v === 'sandbox') loadSandbox();
      else loadLevel(parseInt(v, 10));
      UI.setToolActive('aim');
      s.tool = 'aim';
    },
    onMass: function (v) { s.mass = v; },
    onOverlayClose: function () {},
    onNextLevel: function () {
      if (s.levelIndex >= LV.count) loadSandbox();
      else loadLevel(s.levelIndex);
    }
  };

  // ---- shot staging (deterministic scenes for screenshots) ------------
  function stageShot(name) {
    if (name === 'cover') {
      // Level 2: probe mid-slingshot around the ringed giant, dotted
      // predicted path curving past it, toolbar visible. Frozen so the
      // staged moment cannot fly on and crash before the screenshot.
      loadLevel(1);
      s.probe.x = 400; s.probe.y = 210;
      s.probe.vx = 115; s.probe.vy = 0;
      s.phase = 'flight';
      s.phaseLabel = 'Flying — steer with WASD / arrow keys';
      s.elapsed = 6.2;
      s.hold = true;
      updateFlightPrediction();
    } else if (name === 'build') {
      // Sandbox with placed planets + ghost preview of a new planet.
      loadSandbox();
      s.tool = 'planet';
      s.ghost = { x: 880, y: 300, r: 34, color: '#3f8cff', label: 'Planet · mass 1,500' };
      UI.setToolActive('planet');
      s.bodies.push(B.makePlanet(300, 180, 30, 1200, { palette: 2 }));
      s.bodies.push(B.makePlanet(1000, 480, 26, 900, { palette: 4 }));
      s.phase = 'sandbox-aim';
    } else if (name === 'success') {
      // Level 1 finished: probe on the pad, all rings collected,
      // score popup showing — no DOM overlay in the shot.
      loadLevel(0);
      for (var i = 0; i < s.rings.length; i++) { s.rings[i].collected = true; s.rings[i].sparkle = 0.8; }
      s.ringsGot = s.rings.length;
      s.probe.x = s.pad.x; s.probe.y = s.pad.y - 2;
      s.probe.vx = 0; s.probe.vy = 0;
      s.phase = 'success';
      s.phaseLabel = 'Landed! Level complete';
      s.fuel = 62;
      s.elapsed = 28.4;
      s.score = 1450;
      s.popup = { text: '+1,480  ★★★', sub: '3/3 rings · 62% fuel left', x: s.pad.x, y: s.pad.y - 70, alpha: 1 };
      UI.hideOverlay();
    } else if (name === 'sandbox') {
      // Big multi-planet sandbox: pre-simulate the orbiting pair so
      // long orbit trails are visible, probe mid-flight with prediction.
      loadSandbox();
      var tmp = { x: 0, y: 0 };
      for (var k = 0; k < 60 * 8; k++) {
        for (var j = 0; j < s.bodies.length; j++) {
          var b = s.bodies[j];
          if (b.fixed) continue;
          G.stepBody(b, s.bodies, G.STEP, tmp);
          if (k % 6 === 0) B.pushTrail(b);
        }
      }
      s.probe.x = 250; s.probe.y = 600;
      s.probe.vx = 95; s.probe.vy = -25;
      s.phase = 'flight';
      s.phaseLabel = 'Flying — steer with WASD / arrow keys';
      s.elapsed = 4.1;
      s.ringsGot = 1;
      s.rings[0].collected = true;
      s.score = 150;
      s.hold = true;
      updateFlightPrediction();
    }
  }

  // ---- main loop --------------------------------------------------------
  function frame(t) {
    requestAnimationFrame(frame);
    var dt = Math.min((t - s.lastTime) / 1000 || 0, 0.1);
    s.lastTime = t;
    s.frames++;
    s.acc += dt;
    var guard = 0;
    while (s.acc >= G.STEP && guard < 40) {
      physicsStep(G.STEP);
      s.acc -= G.STEP;
      guard++;
    }
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 26);
    for (var i = s.particles.length - 1; i >= 0; i--) {
      var p = s.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) s.particles.splice(i, 1);
    }
    for (var j = 0; j < s.rings.length; j++) {
      if (s.rings[j].sparkle > 0) s.rings[j].sparkle = Math.max(0, s.rings[j].sparkle - dt * 1.4);
    }
    if (s.popup && s.popup.alpha > 0) s.popup.alpha = Math.max(0, s.popup.alpha - dt * 0.25);
    R.draw(ctx, s, t);
    UI.updateHUD(s);
    if (shot && s.frames === 3) window.__shotReady = true;
  }

  // ---- boot ---------------------------------------------------------------
  window.OWInput.attach(canvas, handler);
  UI.init(s, uiCallbacks);
  UI.setToolActive('aim');
  loadLevel(0);
  if (shot) stageShot(shot);
  window.__OW = s; // exposed for debugging / screenshot drivers
  requestAnimationFrame(frame);
})();
