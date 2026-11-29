/* ui.js — ORBITWORKS DOM interface: toolbar, HUD, overlays.
 *
 * One job: keep the HTML chrome around the canvas in sync with the
 * game state. The canvas draws the world; this file owns the toolbar
 * buttons, the HUD readouts (level, fuel, rings, score), the level
 * picker, the help overlay and the toast line. It never draws the game.
 */
(function (global) {
  'use strict';

  var TOOLS = [
    { id: 'aim', label: '🎯 Aim', title: 'Aim & launch the probe (drag from the station)' },
    { id: 'planet', label: '🪐 Planet', title: 'Place a planet (click the sky)' },
    { id: 'star', label: '⭐ Star', title: 'Place a star' },
    { id: 'blackhole', label: '🕳️ Black hole', title: 'Place a black hole — huge pull, do not touch' },
    { id: 'asteroid', label: '☄️ Asteroids', title: 'Scatter an asteroid field' },
    { id: 'ring', label: '💫 Ring', title: 'Place a stardust ring to collect' },
    { id: 'pad', label: '🛬 Pad', title: 'Move the landing pad' },
    { id: 'move', label: '✋ Move', title: 'Drag bodies around' },
    { id: 'delete', label: '🗑️ Delete', title: 'Click a body to remove it' }
  ];

  function el(id) { return document.getElementById(id); }

  function fmtTime(sec) {
    if (!sec) return '—';
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return (m > 0 ? m + ':' + (s < 10 ? '0' : '') + s : s + 's');
  }

  function starsText(n) {
    var out = '';
    for (var i = 0; i < 3; i++) out += i < n ? '★' : '☆';
    return out;
  }

  // Build the toolbar buttons once; `cb.onTool(id)` fires on select.
  function buildToolbar(cb) {
    var bar = el('toolbar');
    bar.innerHTML = '';
    TOOLS.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'tool';
      b.id = 'tool-' + t.id;
      b.textContent = t.label;
      b.title = t.title;
      b.addEventListener('click', function () {
        cb.onTool(t.id);
        if (window.OWAudio) window.OWAudio.click();
      });
      bar.appendChild(b);
    });
  }

  function buildLevelSelect(cb, count) {
    var sel = el('level-select');
    sel.innerHTML = '';
    for (var i = 0; i < count; i++) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = 'Level ' + (i + 1);
      sel.appendChild(o);
    }
    var sb = document.createElement('option');
    sb.value = 'sandbox';
    sb.textContent = '★ Free Sandbox';
    sel.appendChild(sb);
    sel.addEventListener('change', function () {
      cb.onLevel(sel.value);
    });
  }

  // Wire every control. `cb` carries the game actions; `s` is state.
  function init(s, cb) {
    buildToolbar(cb);
    buildLevelSelect(cb, s.levelCount);

    el('btn-launch').addEventListener('click', function () { cb.onLaunch(); });
    el('btn-reset').addEventListener('click', function () { cb.onReset(); });
    el('btn-sandbox').addEventListener('click', function () { cb.onLevel('sandbox'); });
    el('btn-help').addEventListener('click', function () { toggleHelp(true); });
    el('help-close').addEventListener('click', function () { toggleHelp(false); });
    el('btn-mute').addEventListener('click', function () {
      var m = window.OWAudio ? window.OWAudio.toggleMute() : false;
      el('btn-mute').textContent = m ? '🔇 Muted' : '🔊 Sound';
    });
    el('mass-slider').addEventListener('input', function (e) {
      cb.onMass(Number(e.target.value));
      el('mass-value').textContent = Number(e.target.value).toLocaleString('en-US');
    });
    el('overlay-close').addEventListener('click', function () {
      el('overlay').classList.add('hidden');
      cb.onOverlayClose();
    });
    el('overlay-retry').addEventListener('click', function () {
      el('overlay').classList.add('hidden');
      cb.onReset();
    });
    el('overlay-next').addEventListener('click', function () {
      el('overlay').classList.add('hidden');
      cb.onNextLevel();
    });
  }

  function toggleHelp(show) {
    el('help').classList.toggle('hidden', !show);
  }

  function setToolActive(id) {
    var btns = document.querySelectorAll('#toolbar .tool');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].id === 'tool-' + id);
    }
  }

  // Keep the level picker showing the level actually loaded.
  function syncLevel(value) {
    var sel = el('level-select');
    if (sel) sel.value = value;
  }

  // Refresh every HUD readout from state. Cheap: called each frame.
  function updateHUD(s) {
    el('hud-level').textContent = s.sandbox ? 'Free Sandbox' : ('Level ' + s.levelIndex + ' — ' + s.levelName);
    el('hud-fuel').textContent = '⛽ Fuel ' + Math.max(0, Math.round(s.fuel)) + '%';
    el('hud-fuel').style.color = s.fuel < 25 ? '#ff6b6b' : '#e8eefc';
    el('hud-rings').textContent = '💫 Rings ' + s.ringsGot + '/' + s.ringsTotal;
    el('hud-score').textContent = '⭐ Score ' + s.score;
    el('hud-time').textContent = '⏱ ' + fmtTime(s.elapsed);
    el('hud-phase').textContent = s.phaseLabel;
    var launch = el('btn-launch');
    launch.disabled = !(s.phase === 'aim' || s.phase === 'sandbox-aim');
    launch.textContent = s.phase === 'flight' ? '🚀 Flying…' : '🚀 Launch';
  }

  function toast(msg) {
    var t = el('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }

  // Big centre overlay for level-complete / crash / game-over.
  function showOverlay(kind, title, body, stars) {
    var ov = el('overlay');
    el('overlay-title').textContent = title;
    el('overlay-body').textContent = body;
    el('overlay-stars').textContent = stars ? starsText(stars) : '';
    el('overlay-next').classList.toggle('hidden', kind !== 'success');
    el('overlay-retry').classList.toggle('hidden', kind === 'success');
    ov.classList.remove('hidden');
  }

  function hideOverlay() { el('overlay').classList.add('hidden'); }

  global.OWUI = {
    init: init,
    updateHUD: updateHUD,
    setToolActive: setToolActive,
    syncLevel: syncLevel,
    toggleHelp: toggleHelp,
    toast: toast,
    showOverlay: showOverlay,
    hideOverlay: hideOverlay
  };
})(typeof window !== 'undefined' ? window : globalThis);
