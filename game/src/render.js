/* render.js — ORBITWORKS canvas renderer.
 *
 * One job: draw the world. Deep-space vista (seeded starfield + nebula
 * clouds so screenshots are deterministic), glowing bodies with
 * atmospheres, orbit trails, the probe with its engine flame, the live
 * dotted trajectory prediction, ring sparkles and landing-pad glow.
 * Screen shake is a decaying offset applied to the whole scene.
 */
(function (global) {
  'use strict';

  var W = 1280, H = 720;

  // Deterministic starfield: mulberry32 so every load (and every
  // screenshot) shows the same sky for a given seed.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildStars(seed) {
    var rnd = mulberry32(seed);
    var stars = [];
    for (var i = 0; i < 260; i++) {
      stars.push({
        x: rnd() * W, y: rnd() * H,
        r: 0.4 + rnd() * 1.5,
        a: 0.35 + rnd() * 0.65,
        tw: rnd() * Math.PI * 2
      });
    }
    var nebulae = [];
    var cols = ['86,60,180', '40,90,160', '160,60,110', '30,120,110'];
    for (var j = 0; j < 5; j++) {
      nebulae.push({
        x: rnd() * W, y: rnd() * H,
        r: 180 + rnd() * 220,
        c: cols[j % cols.length]
      });
    }
    return { stars: stars, nebulae: nebulae };
  }

  function drawBackground(ctx, sky, time) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#050510');
    g.addColorStop(0.55, '#0a0a24');
    g.addColorStop(1, '#12082a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    for (var n = 0; n < sky.nebulae.length; n++) {
      var nb = sky.nebulae[n];
      var ng = ctx.createRadialGradient(nb.x, nb.y, 0, nb.x, nb.y, nb.r);
      ng.addColorStop(0, 'rgba(' + nb.c + ',0.16)');
      ng.addColorStop(1, 'rgba(' + nb.c + ',0)');
      ctx.fillStyle = ng;
      ctx.fillRect(nb.x - nb.r, nb.y - nb.r, nb.r * 2, nb.r * 2);
    }

    for (var i = 0; i < sky.stars.length; i++) {
      var s = sky.stars[i];
      var tw = 0.75 + 0.25 * Math.sin(time * 0.001 + s.tw);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = '#e8eeff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTrail(ctx, b) {
    if (!b.trail || b.trail.length < 2) return;
    ctx.save();
    ctx.lineWidth = 1.5;
    for (var i = 1; i < b.trail.length; i++) {
      ctx.globalAlpha = (i / b.trail.length) * 0.45;
      ctx.strokeStyle = b.glow;
      ctx.beginPath();
      ctx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y);
      ctx.lineTo(b.trail[i].x, b.trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBody(ctx, b, time) {
    ctx.save();
    if (b.type === 'blackhole') {
      // Accretion glow, then the event horizon itself.
      var ag = ctx.createRadialGradient(b.x, b.y, b.r * 0.4, b.x, b.y, b.r * 3.2);
      ag.addColorStop(0, 'rgba(199,125,255,0.55)');
      ag.addColorStop(0.45, 'rgba(120,60,220,0.22)');
      ag.addColorStop(1, 'rgba(120,60,220,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(216,180,254,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r * 2.4, b.r * 0.7, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = b.glow;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
    } else if (b.type === 'star') {
      var sg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 3);
      sg.addColorStop(0, 'rgba(255,243,176,0.95)');
      sg.addColorStop(0.25, 'rgba(255,209,102,0.55)');
      sg.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff7cc';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.85, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    } else {
      // Atmosphere halo, then the body, then surface shading.
      var at = ctx.createRadialGradient(b.x, b.y, b.r * 0.8, b.x, b.y, b.r * 1.9);
      at.addColorStop(0, b.atmo);
      at.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = at;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.9, 0, Math.PI * 2); ctx.fill();

      var bg = ctx.createRadialGradient(
        b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1,
        b.x, b.y, b.r);
      bg.addColorStop(0, b.glow);
      bg.addColorStop(0.55, b.color);
      bg.addColorStop(1, '#0b0b18');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();

      if (b.type === 'asteroid') {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.2, b.r * 0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(b.x + b.r * 0.35, b.y + b.r * 0.3, b.r * 0.25, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (b.ringed) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(-0.38);
        ctx.strokeStyle = 'rgba(230,220,255,0.75)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.9, b.r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, b.r * 2.15, b.r * 0.58, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawStation(ctx, st, time) {
    ctx.save();
    var pulse = 0.6 + 0.4 * Math.sin(time * 0.004);
    var g = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, st.r * 2);
    g.addColorStop(0, 'rgba(215,227,255,' + (0.35 * pulse) + ')');
    g.addColorStop(1, 'rgba(215,227,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a3550';
    ctx.strokeStyle = '#d7e3ff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d7e3ff';
    ctx.beginPath(); ctx.arc(st.x, st.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9fb4d8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(st.x - st.r - 8, st.y); ctx.lineTo(st.x - st.r + 4, st.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(st.x + st.r - 4, st.y); ctx.lineTo(st.x + st.r + 8, st.y); ctx.stroke();
    ctx.restore();
  }

  function drawPad(ctx, pad, time) {
    ctx.save();
    var pulse = 0.7 + 0.3 * Math.sin(time * 0.005);
    var g = ctx.createRadialGradient(pad.x, pad.y, 0, pad.x, pad.y, pad.r * 2.2);
    g.addColorStop(0, 'rgba(46,230,168,' + (0.4 * pulse) + ')');
    g.addColorStop(1, 'rgba(46,230,168,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pad.x, pad.y, pad.r * 2.2, 0, Math.PI * 2); ctx.fill();
    // Legs + glowing deck.
    ctx.strokeStyle = '#1d9e70';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pad.x - pad.r, pad.y + 6);
    ctx.lineTo(pad.x - pad.r - 8, pad.y + pad.r);
    ctx.moveTo(pad.x + pad.r, pad.y + 6);
    ctx.lineTo(pad.x + pad.r + 8, pad.y + pad.r);
    ctx.stroke();
    ctx.fillStyle = '#0f3d2c';
    ctx.strokeStyle = pad.glow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(pad.x, pad.y + 4, pad.r, 10, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = pad.glow;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAND HERE', pad.x, pad.y + pad.r + 16);
    ctx.restore();
  }

  function drawRing(ctx, ring, time) {
    if (ring.collected) {
      // Sparkle burst that fades after collection.
      if (ring.sparkle > 0) {
        ctx.save();
        ctx.globalAlpha = ring.sparkle;
        ctx.strokeStyle = '#ffe27a';
        ctx.lineWidth = 2;
        for (var i = 0; i < 8; i++) {
          var a = (i / 8) * Math.PI * 2 + time * 0.002;
          var r0 = 10 + (1 - ring.sparkle) * 26;
          ctx.beginPath();
          ctx.moveTo(ring.x + Math.cos(a) * r0, ring.y + Math.sin(a) * r0);
          ctx.lineTo(ring.x + Math.cos(a) * (r0 + 8), ring.y + Math.sin(a) * (r0 + 8));
          ctx.stroke();
        }
        ctx.restore();
      }
      return;
    }
    ctx.save();
    var pulse = 0.75 + 0.25 * Math.sin(time * 0.006 + ring.x);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#ffcf3d';
    ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath(); ctx.arc(ring.x, ring.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawProbe(ctx, probe, thrusting, time) {
    ctx.save();
    ctx.translate(probe.x, probe.y);
    var ang = Math.atan2(probe.vy, probe.vx);
    if (Math.hypot(probe.vx, probe.vy) < 5) ang = -Math.PI / 2;
    ctx.rotate(ang);
    if (thrusting) {
      var fl = 12 + Math.random() * 10;
      var fg = ctx.createLinearGradient(-8, 0, -8 - fl, 0);
      fg.addColorStop(0, 'rgba(255,220,120,0.95)');
      fg.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.lineTo(-8 - fl, 0);
      ctx.lineTo(-8, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a little dart with a glowing window.
    ctx.fillStyle = '#e8eefc';
    ctx.strokeStyle = '#7c93c4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#37e0ff';
    ctx.beginPath(); ctx.arc(3, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // The dotted trajectory prediction: fading dots along the path the
  // probe will fly, with a small marker where it ends (hit / escape).
  function drawPrediction(ctx, pred) {
    if (!pred || !pred.points || pred.points.length < 2) return;
    ctx.save();
    for (var i = 0; i < pred.points.length; i++) {
      var p = pred.points[i];
      var fade = 1 - (i / pred.points.length) * 0.7;
      ctx.globalAlpha = 0.35 + 0.6 * fade;
      ctx.fillStyle = i % 6 === 0 ? '#8affd1' : '#cfe8ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, i % 6 === 0 ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    var last = pred.points[pred.points.length - 1];
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = pred.hit ? '#ff6b6b' : '#8affd1';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(last.x, last.y, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Aim arrow + power meter while the player drags from the station.
  function drawAim(ctx, station, aim) {
    if (!aim || !aim.active) return;
    ctx.save();
    var dx = aim.x - station.x;
    var dy = aim.y - station.y;
    var len = Math.hypot(dx, dy);
    if (len < 8) { ctx.restore(); return; }
    var ux = dx / len, uy = dy / len;
    // Pull back opposite the drag: the probe launches away from the drag.
    var lx = station.x - ux * Math.min(len, 260);
    var ly = station.y - uy * Math.min(len, 260);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(station.x, station.y); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.setLineDash([]);
    // Power meter next to the station.
    var power = Math.min(len / 260, 1);
    var bw = 110, bh = 10;
    var bx = station.x + 30, by = station.y - 34;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = power < 0.5 ? '#2ee6a8' : power < 0.8 ? '#ffd166' : '#ff6b6b';
    ctx.fillRect(bx, by, bw * power, bh);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('POWER ' + Math.round(power * 100) + '%', bx, by - 6);
    ctx.restore();
  }

  // Ghost preview of the body the sandbox tool is about to place.
  function drawGhost(ctx, ghost) {
    if (!ghost) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ghost.color || '#ffffff';
    ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ghost.label || '', ghost.x, ghost.y - ghost.r - 8);
    ctx.restore();
  }

  // Floating score popup after a landing ("+850  ★★☆").
  function drawScorePopup(ctx, popup) {
    if (!popup || popup.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = popup.alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0b0b18';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(popup.text, popup.x + 2, popup.y + 2);
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(popup.text, popup.x, popup.y);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#8affd1';
    ctx.fillText(popup.sub, popup.x, popup.y + 30);
    ctx.restore();
  }

  // Full scene draw. `s` is the game state (see main.js).
  function draw(ctx, s, time) {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (s.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
    }
    drawBackground(ctx, s.sky, time);
    for (var i = 0; i < s.bodies.length; i++) drawTrail(ctx, s.bodies[i]);
    for (var j = 0; j < s.bodies.length; j++) drawBody(ctx, s.bodies[j], time);
    drawStation(ctx, s.station, time);
    drawPad(ctx, s.pad, time);
    for (var k = 0; k < s.rings.length; k++) drawRing(ctx, s.rings[k], time);
    if (s.phase === 'aim' || s.phase === 'sandbox-aim') {
      drawAim(ctx, s.station, s.aim);
      if (s.prediction) drawPrediction(ctx, s.prediction);
    } else if (s.phase === 'flight' && s.prediction) {
      drawPrediction(ctx, s.prediction);
    }
    if (s.probe.visible) drawProbe(ctx, s.probe, s.thrusting, time);
    drawGhost(ctx, s.ghost);
    // Particles (ring bursts, crash debris, landing dust).
    for (var m = 0; m < s.particles.length; m++) {
      var pt = s.particles[m];
      ctx.globalAlpha = Math.max(pt.life / pt.maxLife, 0);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawScorePopup(ctx, s.popup);
    ctx.restore();

    // Sandbox banner + level name, drawn in-canvas so screenshots keep it.
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(s.levelName, 16, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(s.levelHint, 16, 54);
    ctx.restore();
  }

  global.OWRender = {
    W: W, H: H,
    buildStars: buildStars,
    draw: draw
  };
})(typeof window !== 'undefined' ? window : globalThis);
