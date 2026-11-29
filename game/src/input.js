/* input.js — ORBITWORKS pointer + keyboard input.
 *
 * One job: turn raw DOM events into game actions. All game logic lives
 * in main.js; this file only translates coordinates and keys and calls
 * the handler object it is given. Mouse and touch share one code path
 * through Pointer Events. Canvas coordinates come from the element's
 * bounding box so the 1280 x 720 world maps 1:1 at native size.
 */
(function (global) {
  'use strict';

  // Keys the player can hold for thruster steering during flight.
  var THRUST_KEYS = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right'
  };

  function canvasPos(canvas, e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (1280 / rect.width),
      y: (e.clientY - rect.top) * (720 / rect.height)
    };
  }

  // h = handler object with: aimStart(x,y), aimMove(x,y), aimEnd(),
  // pointerMove(x,y), pointerDown(x,y), pointerUp(x,y),
  // keyAction(code) for one-shot keys, and a `keys` set it can poll
  // for held thrust keys.
  function attach(canvas, h) {
    var keys = {};
    h.keys = keys;
    var pointerDown = false;

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      pointerDown = true;
      var p = canvasPos(canvas, e);
      if (h.pointerDown) h.pointerDown(p.x, p.y);
      if (h.aimStart) h.aimStart(p.x, p.y);
    });

    canvas.addEventListener('pointermove', function (e) {
      var p = canvasPos(canvas, e);
      if (h.pointerMove) h.pointerMove(p.x, p.y);
      if (pointerDown && h.aimMove) h.aimMove(p.x, p.y);
    });

    function endPointer(e) {
      if (!pointerDown) return;
      pointerDown = false;
      var p = e ? canvasPos(canvas, e) : { x: 0, y: 0 };
      if (h.pointerUp) h.pointerUp(p.x, p.y);
      if (h.aimEnd) h.aimEnd(p.x, p.y);
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', function () { endPointer(null); });

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      var dir = THRUST_KEYS[e.code];
      if (dir) {
        keys[dir] = true;
        e.preventDefault();
        return;
      }
      if (h.keyAction) h.keyAction(e.code);
    });

    window.addEventListener('keyup', function (e) {
      var dir = THRUST_KEYS[e.code];
      if (dir) keys[dir] = false;
    });

    window.addEventListener('blur', function () {
      for (var k in keys) keys[k] = false;
      pointerDown = false;
    });
  }

  global.OWInput = { attach: attach };
})(typeof window !== 'undefined' ? window : globalThis);
