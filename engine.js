/*
 * Rabbit Run - pure game logic (no DOM, no timers).
 * Works as a browser global (window.RabbitRunner) and as a Node module.
 * Logical screen is always 240x282 (rabbit r1 portrait screen).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RabbitRunner = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CFG = {
    W: 240,
    H: 282,
    HORIZON: 76,
    PLAYER_Y: 228,      // screen y of the runner's feet on the ground
    CX: 120,            // centre x
    LANE_W: 62,         // lane spacing at the runner's depth
    TRACK_HALF: 100,    // track half width at the runner's depth
    CAM: 150,           // projection constant (smaller = stronger depth)
    SPAWN_Z: 520,       // depth at which new rows appear
    PLAYER_DEPTH: 8,
    PLAYER_W: 21,
    STAND_H: 56,
    SLIDE_H: 32,
    SLIDE_TIME: 0.46,
    JUMP_V: 480,
    GRAVITY: 1500,
    LANE_RATE: 11,      // lanes per second while tweening
    BASE_SPEED: 170,    // world px per second
    MAX_SPEED: 300,
    ACCEL: 3.3,         // px/s added per second of run time (top speed at ~39s)
    SCORE_PER_PX: 0.075,
    FIRST_GAP: 600,     // px before the first row
    OVER_LOCK: 0.30,    // seconds before a swipe restarts after a crash
    LOW_H: 30,
    LOW_LEN: 20,
    LOW_HALF: 24,
    HIGH_GAP: 36,       // slide-under obstacle starts this high
    HIGH_TOP: 120,
    HIGH_LEN: 26,
    HIGH_HALF: 27,
    BLOCK_TOP: 118,
    BLOCK_LEN: 96,
    BLOCK_HALF: 24,
    LANE_HIT: 0.66,
    CARROT_LANE_HIT: 0.6,
    CARROT_LOW: 41,     // carrot centre height (normal run collects it)
    CARROT_HIGH: 74,    // carrot centre height (only a jump collects it)
    CARROT_VALUE: 15,
    CARROT_BIG_VALUE: 25,
    MAX_STEP: 1 / 60
  };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function approach(v, target, maxStep) {
    if (v < target) return Math.min(target, v + maxStep);
    if (v > target) return Math.max(target, v - maxStep);
    return v;
  }

  function speedFor(time) {
    return Math.min(CFG.MAX_SPEED, CFG.BASE_SPEED + time * CFG.ACCEL);
  }

  function levelFor(time) {
    return Math.min(5, Math.floor(time / 14));
  }

  function project(z) {
    var inv = CFG.CAM / (CFG.CAM + Math.max(0, z));
    return { inv: inv, y: CFG.HORIZON + (CFG.PLAYER_Y - CFG.HORIZON) * inv };
  }

  function createGame(options) {
    var opts = options || {};
    var rng = mulberry32((opts.seed == null ? (Date.now() & 0x7fffffff) : opts.seed) >>> 0);

    var g = {
      cfg: CFG,
      state: 'menu',        // 'menu' | 'playing' | 'over'
      seed: opts.seed == null ? 0 : (opts.seed >>> 0),
      best: Math.max(0, opts.best | 0),
      newBest: false,
      time: 0,              // seconds this run
      animTime: 0,          // clock for idle/menu animation
      speed: CFG.BASE_SPEED,
      distance: 0,          // world px travelled this run
      scoreFloat: 0,
      scoreBonus: 0,        // points from carrots
      carrots: 0,
      lane: 1,              // 0 left, 1 centre, 2 right
      lanePos: 1,           // continuous lane position while tweening
      y: 0,                 // runner height above ground, px
      vy: 0,
      grounded: true,
      slideTimer: 0,
      jumpBuffer: 0,
      pHeight: CFG.STAND_H,
      obstacles: [],
      floaters: [],
      spawnCountdown: CFG.FIRST_GAP,
      lastSpawnKind: '',
      shake: 0,
      overCooldown: 0,
      deathKind: '',
      events: [],           // consumed by the host for sound
      onEvent: typeof opts.onEvent === 'function' ? opts.onEvent : null
    };

    function emit(name, detail) {
      g.events.push({ name: name, detail: detail || null });
      if (g.events.length > 32) g.events.shift();
      if (g.onEvent) { try { g.onEvent(name, detail || null); } catch (e) { /* sound must never break play */ } }
    }

    Object.defineProperty(g, 'score', {
      get: function () { return Math.floor(g.scoreFloat) + g.scoreBonus; }
    });
    Object.defineProperty(g, 'level', {
      get: function () { return levelFor(g.time); }
    });
    Object.defineProperty(g, 'meters', {
      get: function () { return Math.floor(g.distance / 60); }
    });

    function resetRun(seed) {
      g.seed = (seed == null ? (opts.seed == null ? (Date.now() & 0x7fffffff) : opts.seed) : seed) >>> 0;
      rng = mulberry32(g.seed);
      g.newBest = false;
      g.time = 0;
      g.speed = CFG.BASE_SPEED;
      g.distance = 0;
      g.scoreFloat = 0;
      g.scoreBonus = 0;
      g.carrots = 0;
      g.lane = 1;
      g.lanePos = 1;
      g.y = 0;
      g.vy = 0;
      g.grounded = true;
      g.slideTimer = 0;
      g.jumpBuffer = 0;
      g.pHeight = CFG.STAND_H;
      g.obstacles = [];
      g.floaters = [];
      g.spawnCountdown = CFG.FIRST_GAP;
      g.lastSpawnKind = '';
      g.shake = 0;
      g.overCooldown = 0;
      g.deathKind = '';
      g.events = [];
    }

    function start(seed) {
      resetRun(seed);
      g.state = 'playing';
      emit('start');
    }

    function doJump() {
      if (g.y <= 0.01) {
        g.y = 0.01;
        g.vy = CFG.JUMP_V;
        g.grounded = false;
        g.slideTimer = 0;
        g.jumpBuffer = 0;
        emit('jump');
      }
    }

    // ------------------------------------------------------------------ input
    function action(dir) {
      if (g.state === 'menu') { start(); return 'start'; }
      if (g.state === 'over') {
        if (g.overCooldown <= 0) { start(); return 'restart'; }
        return 'locked';
      }
      // playing
      if (dir === 'left') {
        if (g.lane > 0) { g.lane -= 1; emit('move', 'left'); }
        return 'left';
      }
      if (dir === 'right') {
        if (g.lane < 2) { g.lane += 1; emit('move', 'right'); }
        return 'right';
      }
      if (dir === 'up') {
        if (g.y <= 0.01 && g.vy <= 0) doJump();
        else g.jumpBuffer = 0.2;
        return 'up';
      }
      if (dir === 'down') {
        if (g.y > 0.01 || g.vy > 0) {
          g.vy = Math.min(g.vy, -560);
          g.jumpBuffer = 0;
          emit('dive');
        } else {
          g.slideTimer = CFG.SLIDE_TIME;
          emit('slide');
        }
        return 'down';
      }
      return 'none';
    }

    // --------------------------------------------------------------- patterns
    var PAIR_WEIGHTS = [
      ['low', 'low'], ['low', 'high'], ['high', 'high'],
      ['block', 'low'], ['block', 'high'], ['block', 'block']
    ];
    var SINGLE_KINDS = ['low', 'low', 'high', 'high', 'block', 'block'];

    function pick(arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

    function shuffledLanes() {
      var lanes = [0, 1, 2];
      for (var i = 2; i > 0; i--) {
        var j = Math.floor(rng() * (i + 1));
        var t = lanes[i]; lanes[i] = lanes[j]; lanes[j] = t;
      }
      return lanes;
    }

    function spawnRow(z) {
      var level = levelFor(g.time);
      var lanes = [null, null, null];
      var kind;
      var pairChance = [0, 0.30, 0.42, 0.45, 0.48, 0.50][level];
      var fullChance = [0, 0, 0, 0.10, 0.12, 0.14][level];
      var r = rng();

      if (r < fullChance) {
        var slide = rng() < 0.5;
        lanes = [slide ? 'high' : 'low', slide ? 'high' : 'low', slide ? 'high' : 'low'];
        kind = slide ? 'fullSlide' : 'fullJump';
      } else if (r < fullChance + pairChance) {
        var order = shuffledLanes();
        var combo = pick(PAIR_WEIGHTS);
        if (rng() < 0.5) combo = [combo[1], combo[0]];
        lanes[order[0]] = combo[0];
        lanes[order[1]] = combo[1];
        kind = 'pair';
      } else {
        lanes[Math.floor(rng() * 3)] = pick(SINGLE_KINDS);
        kind = 'single';
      }
      // never repeat the exact same row twice in a row (keeps patterns varied)
      var sig = lanes.join(',');
      if (sig === g.lastSpawnKind && kind === 'single') {
        lanes = [null, null, null];
        lanes[Math.floor(rng() * 3)] = pick(SINGLE_KINDS);
      }
      g.lastSpawnKind = lanes.join(',');

      var free = [];
      for (var i = 0; i < 3; i++) {
        if (!lanes[i]) free.push(i);
        else {
          var o = {
            kind: lanes[i],
            lane: i,
            z: z,
            len: lanes[i] === 'low' ? CFG.LOW_LEN : lanes[i] === 'high' ? CFG.HIGH_LEN : CFG.BLOCK_LEN,
            half: lanes[i] === 'low' ? CFG.LOW_HALF : lanes[i] === 'high' ? CFG.HIGH_HALF : CFG.BLOCK_HALF,
            yBot: lanes[i] === 'low' ? 0 : lanes[i] === 'high' ? CFG.HIGH_GAP : 0,
            yTop: lanes[i] === 'low' ? CFG.LOW_H : lanes[i] === 'high' ? CFG.HIGH_TOP : CFG.BLOCK_TOP
          };
          g.obstacles.push(o);
        }
      }

      // Carrots: a line in a free lane, or a high-value carrot above a jumpable crate.
      if (kind === 'fullJump') {
        for (var j = 0; j < 3; j++) {
          if (rng() < 0.55) {
            g.obstacles.push({ kind: 'carrot', lane: j, z: z, len: 12, half: 10,
              y: CFG.CARROT_HIGH, value: CFG.CARROT_BIG_VALUE, taken: false });
          }
        }
      } else if (free.length) {
        var hasLow = lanes.indexOf('low') >= 0;
        if (hasLow && rng() < 0.4) {
          var lowLane = lanes.indexOf('low');
          g.obstacles.push({ kind: 'carrot', lane: lowLane, z: z, len: 12, half: 10,
            y: CFG.CARROT_HIGH, value: CFG.CARROT_BIG_VALUE, taken: false });
        }
        if (rng() < 0.82) {
          var lane = pick(free);
          var count = 1 + (rng() < 0.45 ? 1 : 0) + (rng() < 0.28 ? 1 : 0);
          for (var n = 0; n < count; n++) {
            g.obstacles.push({ kind: 'carrot', lane: lane, z: z + 40 + n * 28, len: 12, half: 10,
              y: CFG.CARROT_LOW, value: CFG.CARROT_VALUE, taken: false });
          }
        }
      }
      return { kind: kind, lanes: lanes };
    }

    function gapFor(speed) {
      var level = levelFor(g.time);
      var base = 195 + speed * 0.34;
      var jitter = 0.9 + rng() * 0.25;
      return base * jitter * (1 - 0.025 * level);
    }

    // ------------------------------------------------------------------ update
    function addFloater(text, lane, y) {
      g.floaters.push({ text: text, lane: lane, y: y, life: 0.75, max: 0.75 });
    }

    function endRun(obstacle) {
      g.state = 'over';
      g.overCooldown = CFG.OVER_LOCK;
      g.shake = 0.4;
      g.deathKind = obstacle ? obstacle.kind : 'hit';
      g.jumpBuffer = 0;
      g.y = 0; g.vy = 0; g.grounded = true;
      var finalScore = g.score;
      if (finalScore > g.best) {
        g.best = finalScore;
        g.newBest = true;
        if (typeof opts.onNewBest === 'function') { try { opts.onNewBest(g.best); } catch (e) {} }
      }
      emit('hit');
      if (typeof opts.onOver === 'function') {
        try {
          opts.onOver({ score: finalScore, best: g.best, newBest: g.newBest, carrots: g.carrots, meters: g.meters, kind: g.deathKind });
        } catch (e) {}
      }
    }

    function step(dt) {
      // ---- menu / over animations
      g.animTime += dt;
      if (g.shake > 0) g.shake = Math.max(0, g.shake - dt);
      for (var f = g.floaters.length - 1; f >= 0; f--) {
        g.floaters[f].life -= dt;
        if (g.floaters[f].life <= 0) g.floaters.splice(f, 1);
      }
      if (g.state === 'over') {
        if (g.overCooldown > 0) g.overCooldown = Math.max(0, g.overCooldown - dt);
        return;
      }
      if (g.state !== 'playing') return;

      g.time += dt;
      g.speed = speedFor(g.time);
      g.distance += g.speed * dt;
      g.scoreFloat += g.speed * dt * CFG.SCORE_PER_PX;

      // lane tween
      g.lanePos = approach(g.lanePos, g.lane, CFG.LANE_RATE * dt);

      // jump / fall
      if (g.jumpBuffer > 0) g.jumpBuffer = Math.max(0, g.jumpBuffer - dt);
      if (g.y > 0 || g.vy > 0) {
        g.vy -= CFG.GRAVITY * dt;
        g.y += g.vy * dt;
        if (g.y <= 0) {
          g.y = 0; g.vy = 0; g.grounded = true;
          if (g.jumpBuffer > 0) doJump();
        } else {
          g.grounded = false;
        }
      }
      if (g.slideTimer > 0) g.slideTimer = Math.max(0, g.slideTimer - dt);
      g.pHeight = (g.slideTimer > 0 && g.y <= 0.01) ? CFG.SLIDE_H : CFG.STAND_H;

      // advance world
      var i, o;
      for (i = 0; i < g.obstacles.length; i++) g.obstacles[i].z -= g.speed * dt;

      // collisions (player sits at z = 0)
      var pBot = g.y;
      var pTop = g.y + g.pHeight;
      var pzHalf = CFG.PLAYER_DEPTH / 2;
      for (i = g.obstacles.length - 1; i >= 0; i--) {
        o = g.obstacles[i];
        if (o.taken) continue;
        if (Math.abs(o.z) > o.len / 2 + pzHalf) continue;
        var laneDiff = Math.abs(g.lanePos - o.lane);
        if (o.kind === 'carrot') {
          if (laneDiff > CFG.CARROT_LANE_HIT) continue;
          if (pTop > o.y - 14 && pBot < o.y + 14) {
            o.taken = true;
            g.carrots += 1;
            g.scoreBonus += o.value;
            addFloater('+' + o.value, o.lane, o.y + 18);
            emit('coin', o.value);
            g.obstacles.splice(i, 1);
          }
          continue;
        }
        if (laneDiff > CFG.LANE_HIT) continue;
        if (pTop > o.yBot + 1.5 && pBot < o.yTop - 1.5) {
          endRun(o);
          return;
        }
      }

      // spawn rows
      g.spawnCountdown -= g.speed * dt;
      while (g.spawnCountdown <= 0) {
        var z = CFG.SPAWN_Z + g.spawnCountdown; // carry overshoot so spacing stays even
        spawnRow(z);
        g.spawnCountdown += gapFor(g.speed);
      }

      // cull passed objects
      for (i = g.obstacles.length - 1; i >= 0; i--) {
        if (g.obstacles[i].z < -70) g.obstacles.splice(i, 1);
      }
    }

    g.start = start;
    g.action = action;
    g.spawnRow = spawnRow;

    g.update = function (dt) {
      if (!(dt > 0)) return;
      // fixed-size sub steps so fast objects never tunnel through the runner
      if (dt > 0.25) dt = 0.25;
      var remaining = dt;
      while (remaining > 1e-9) {
        var s = Math.min(CFG.MAX_STEP, remaining);
        var before = g.state;
        step(s);
        remaining -= s;
        if (g.state === 'over' && before === 'playing') break;
      }
    };

    g.snapshot = function () {
      return {
        state: g.state, seed: g.seed, time: g.time, speed: g.speed, distance: g.distance,
        score: g.score, best: g.best, newBest: g.newBest, carrots: g.carrots,
        lane: g.lane, lanePos: g.lanePos, y: g.y, vy: g.vy, grounded: g.grounded,
        sliding: g.slideTimer > 0, pHeight: g.pHeight, overCooldown: g.overCooldown,
        deathKind: g.deathKind, level: g.level,
        obstacles: g.obstacles.map(function (o) {
          return { kind: o.kind, lane: o.lane, z: o.z, y: o.y == null ? null : o.y, value: o.value == null ? null : o.value };
        })
      };
    };

    return g;
  }

  return {
    CFG: CFG,
    createGame: createGame,
    speedFor: speedFor,
    levelFor: levelFor,
    project: project,
    mulberry32: mulberry32
  };
});
