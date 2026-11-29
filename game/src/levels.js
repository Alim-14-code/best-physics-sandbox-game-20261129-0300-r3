/* levels.js — ORBITWORKS level data: 4 built-in levels + sandbox.
 *
 * Each level is built fresh by a function (new body objects every time)
 * so Reset and replay never share mutated state. Coordinates are canvas
 * pixels in the 1280 x 720 world. Masses are tuned against gravity.js
 * (G = 700): a 1500-mass planet bends a ~100 px/s launch into a real
 * slingshot arc, and orbit speeds sit well inside the 40–150 px/s
 * launch range so every level is finishable by aiming, not by luck.
 */
(function (global) {
  'use strict';

  var B = global.OWBodies;
  var G = global.OWGravity;

  // Level 1 — one gentle planet, rings arced over it, pad on the far
  // side. Teaches: drag to aim, watch the dotted line bend, land soft.
  function level1() {
    return {
      id: 1,
      name: 'First Light',
      hint: 'Drag from the station to aim. Bend your path over the planet, sweep up the rings, then land softly on the glowing pad.',
      fuel: 100,
      parTime: 45,
      station: B.makeStation(140, 600),
      pad: B.makePad(1140, 600),
      rings: [
        B.makeRing(430, 250),
        B.makeRing(640, 185),
        B.makeRing(850, 250)
      ],
      bodies: [
        B.makePlanet(640, 360, 46, 1500, { palette: 0 })
      ]
    };
  }

  // Level 2 — a big ringed giant in the middle. The rings thread
  // around it, so the slingshot has to skim close without touching.
  function level2() {
    return {
      id: 2,
      name: 'Ringed Giant',
      hint: 'Skim the giant: close enough to bend, far enough to live. Thread the rings around its waist, then climb to the pad.',
      fuel: 100,
      parTime: 60,
      station: B.makeStation(120, 620),
      pad: B.makePad(1150, 140),
      rings: [
        B.makeRing(470, 290),
        B.makeRing(640, 205),
        B.makeRing(810, 290),
        B.makeRing(905, 470)
      ],
      bodies: [
        B.makePlanet(640, 380, 72, 2600, { palette: 1, ringed: true }),
        B.makePlanet(250, 180, 26, 700, { palette: 3 }),
        B.makePlanet(1030, 560, 26, 700, { palette: 2 })
      ]
    };
  }

  // Level 3 — two suns pulling in opposite directions. The corridor
  // between them is the only calm lane; the rings mark it.
  function level3() {
    return {
      id: 3,
      name: 'Twin Suns',
      hint: 'Two suns, one calm lane between them. Thread the rings down the middle and ride the balance point to the far pad.',
      fuel: 120,
      parTime: 75,
      station: B.makeStation(120, 600),
      pad: B.makePad(1160, 130),
      rings: [
        B.makeRing(560, 250),
        B.makeRing(640, 360),
        B.makeRing(720, 470),
        B.makeRing(950, 300)
      ],
      bodies: [
        B.makeStar(430, 300, 40, 2200),
        B.makeStar(850, 420, 40, 2200),
        B.makePlanet(640, 130, 24, 600, { palette: 4 })
      ]
    };
  }

  // Level 4 — a black hole in the middle. Rings orbit the maw itself;
  // speed is survival, and the pad waits in the far corner.
  function level4() {
    return {
      id: 4,
      name: 'The Maw',
      hint: 'The maw eats the slow. Keep your speed up, steal the rings from its orbit, and do not fall in.',
      fuel: 120,
      parTime: 90,
      station: B.makeStation(120, 620),
      pad: B.makePad(1160, 120),
      rings: [
        B.makeRing(640, 175),
        B.makeRing(825, 360),
        B.makeRing(640, 545),
        B.makeRing(455, 360)
      ],
      bodies: [
        B.makeBlackHole(640, 360, 26, 5200),
        B.makePlanet(300, 160, 28, 800, { palette: 2 }),
        B.makePlanet(980, 570, 28, 800, { palette: 0 })
      ]
    };
  }

  // Free sandbox: one star with two planets already in stable orbit
  // (their starting velocities are true circular-orbit speeds), plus a
  // drifting asteroid field, a pad and spare rings to play with.
  function sandboxPreset() {
    var starMass = 2000;
    var starX = 640, starY = 360;
    var v1 = G.orbitSpeed(starMass, 240);
    var v2 = G.orbitSpeed(starMass, 250);
    var bodies = [
      B.makeStar(starX, starY, 46, starMass),
      B.makePlanet(400, 360, 30, 900, { palette: 0, fixed: false, vy: -v1 }),
      B.makePlanet(890, 360, 34, 1100, { palette: 1, fixed: false, vy: v2, ringed: true })
    ];
    var rocks = B.makeAsteroidField(640, 620, 8, 120);
    for (var i = 0; i < rocks.length; i++) bodies.push(rocks[i]);
    return {
      id: 0,
      name: 'Free Sandbox',
      hint: 'Build your own system. Place bodies from the toolbar, drag them around, change their mass, then launch the probe and watch it fly.',
      fuel: 200,
      parTime: 0,
      station: B.makeStation(120, 620),
      pad: B.makePad(1150, 140),
      rings: [B.makeRing(640, 200), B.makeRing(900, 500)],
      bodies: bodies
    };
  }

  var LEVELS = [level1, level2, level3, level4];

  global.OWLevels = {
    LEVELS: LEVELS,
    count: LEVELS.length,
    build: function (index) { return LEVELS[index](); },
    sandboxPreset: sandboxPreset
  };
})(typeof window !== 'undefined' ? window : globalThis);
