/*
 * Rabbit Run - host: canvas loop, HUD, overlays, input, best-score storage.
 */
(function () {
  'use strict';
  var RR = window.RabbitRunner, Art = window.RabbitArt, Sfx = window.RabbitAudio;
  var C = RR.CFG;
  var FONT = '"Helvetica Neue", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  var STORE_KEY = 'rabbit-run-best-v1';
  var CREATION_KEY = 'rabbit_run_best';

  // ---------------------------------------------------------------- storage
  function loadBest() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      var n = parseInt(raw, 10);
      return isFinite(n) && n > 0 ? n : 0;
    } catch (e) { return 0; }
  }

  var lsWorks = false;
  try {
    window.localStorage.setItem('__rr_probe', '1');
    window.localStorage.removeItem('__rr_probe');
    lsWorks = true;
  } catch (e) { lsWorks = false; }

  function saveBest(best) {
    if (lsWorks) {
      try { window.localStorage.setItem(STORE_KEY, String(best)); } catch (e) {}
    }
    // r1 Creation storage, when the page runs inside the r1 Creation host
    try {
      var cs = window.creationStorage;
      if (cs && cs.plain && typeof cs.plain.setItem === 'function') {
        var p = cs.plain.setItem(CREATION_KEY, window.btoa(JSON.stringify({ best: best })));
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------------- game
  var game = RR.createGame({
    best: loadBest(),
    onEvent: function (name) { Sfx.play(name); },
    onNewBest: function (best) { saveBest(best); }
  });

  // If localStorage is blocked (some webviews), try the r1 Creation storage once.
  if (!lsWorks) {
    try {
      var cs0 = window.creationStorage;
      if (cs0 && cs0.plain && typeof cs0.plain.getItem === 'function') {
        var pr = cs0.plain.getItem(CREATION_KEY);
        if (pr && typeof pr.then === 'function') {
          pr.then(function (raw) {
            if (!raw) return;
            var data = JSON.parse(window.atob(raw));
            if (data && data.best > game.best) game.best = data.best | 0;
          }).catch(function () {});
        }
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------------- DOM
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var fitEl = document.getElementById('fit');
  var stageEl = document.getElementById('stage');
  var menuEl = document.getElementById('menu');
  var overEl = document.getElementById('over');
  var menuBestEl = document.getElementById('menu-best');
  var overKickerEl = document.getElementById('over-kicker');
  var overScoreEl = document.getElementById('over-score');
  var overBestEl = document.getElementById('over-best');
  var overCarrotsEl = document.getElementById('over-carrots');
  var btnStart = document.getElementById('btn-start');
  var btnAgain = document.getElementById('btn-again');
  var px = 1, py = 1;

  function fit() {
    var vw = window.innerWidth || 240;
    var vh = window.innerHeight || 282;
    var scale = Math.min(vw / C.W, vh / C.H, 2.6);
    if (!(scale > 0)) scale = 1;
    fitEl.style.width = (C.W * scale) + 'px';
    fitEl.style.height = (C.H * scale) + 'px';
    stageEl.style.transform = 'scale(' + scale + ')';
    var dpr = window.devicePixelRatio || 1;
    var backing = Math.max(1, Math.min(3.5, scale * dpr));
    var bw = Math.round(C.W * backing), bh = Math.round(C.H * backing);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    px = bw / C.W;
    py = bh / C.H;
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();
  menuBestEl.textContent = String(game.best);

  // ------------------------------------------------------------------- HUD
  function drawCarrotIcon(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#3ec46d';
    ctx.beginPath(); ctx.ellipse(-2.2, -5.4, 1.5, 3.2, -0.55, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(2.2, -5.4, 1.5, 3.2, 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(-3.6, -3.2);
    ctx.quadraticCurveTo(-4.2, 2, 0, 7);
    ctx.quadraticCurveTo(4.2, 2, 3.6, -3.2);
    ctx.quadraticCurveTo(0, -1.6, -3.6, -3.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHud(g) {
    if (g.state !== 'playing') return;
    var grad = ctx.createLinearGradient(0, 0, 0, 50);
    grad.addColorStop(0, 'rgba(6,9,20,0.86)');
    grad.addColorStop(1, 'rgba(6,9,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, C.W, 50);

    ctx.textBaseline = 'alphabetic';
    // score
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.font = '600 25px ' + FONT;
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(6,9,20,0.9)';
    ctx.strokeText(String(g.score), 12, 33);
    ctx.fillStyle = '#fffaf3';
    ctx.fillText(String(g.score), 12, 33);
    ctx.font = '600 10.5px ' + FONT;
    ctx.fillStyle = '#c9beb2';
    ctx.fillText('score', 13, 13);

    // best
    ctx.textAlign = 'right';
    ctx.font = '600 12px ' + FONT;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(6,9,20,0.85)';
    var bestText = 'best ' + g.best;
    ctx.strokeText(bestText, 228, 19);
    ctx.fillStyle = '#fffaf3';
    ctx.fillText(bestText, 228, 19);

    // carrots
    var cText = 'x' + g.carrots;
    ctx.font = '600 15px ' + FONT;
    ctx.lineWidth = 3;
    ctx.strokeText(cText, 228, 37);
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(cText, 228, 37);
    var tw = ctx.measureText(cText).width;
    drawCarrotIcon(228 - tw - 8, 33);

    // level pips: speed stages
    var lvl = g.level;
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = i <= lvl ? '#ff4612' : 'rgba(255,250,243,0.22)';
      ctx.beginPath();
      ctx.arc(18 + i * 7, 42, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --------------------------------------------------------------- screens
  var shown = 'menu';
  function syncScreens() {
    if (game.state === shown) return;
    shown = game.state;
    menuEl.classList.toggle('hidden', shown !== 'menu');
    overEl.classList.toggle('hidden', shown !== 'over');
    if (shown === 'over') {
      overKickerEl.textContent = game.newBest ? 'new best!' : 'caught!';
      overKickerEl.classList.toggle('new', !!game.newBest);
      overScoreEl.textContent = String(game.score);
      overBestEl.textContent = String(game.best);
      overCarrotsEl.textContent = String(game.carrots);
      document.getElementById('over-carrot-word').textContent = game.carrots === 1 ? 'carrot' : 'carrots';
    }
    if (shown === 'menu') menuBestEl.textContent = String(game.best);
  }

  // ----------------------------------------------------------------- input
  function act(dir) {
    Sfx.unlock();
    game.action(dir);
  }

  btnStart.addEventListener('click', function (e) { e.stopPropagation(); act('start'); });
  btnAgain.addEventListener('click', function (e) { e.stopPropagation(); act('start'); });

  window.addEventListener('keydown', function (e) {
    var k = e.key;
    var dir = null;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';
    if (dir) {
      e.preventDefault();
      if (e.repeat) return;
      act(dir);
      return;
    }
    if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'r' || k === 'R') {
      e.preventDefault();
      if (e.repeat) return;
      if (game.state === 'menu' || game.state === 'over') act('start');
    }
  }, { passive: false });

  var THRESHOLD = 22;
  var tracking = false, swiped = false, sx = 0, sy = 0;

  function swipeStart(x, y) {
    tracking = true; swiped = false; sx = x; sy = y;
    Sfx.unlock();
  }
  function swipeMove(x, y) {
    if (!tracking || swiped) return;
    var dx = x - sx, dy = y - sy;
    if (Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;
    swiped = true;
    if (Math.abs(dx) >= Math.abs(dy)) act(dx > 0 ? 'right' : 'left');
    else act(dy > 0 ? 'down' : 'up');
  }
  function swipeEnd() {
    if (!tracking) return;
    tracking = false;
    if (!swiped) act('none'); // tap: start / restart (ignored while running)
  }

  if (window.PointerEvent) {
    window.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      swipeStart(e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', function (e) { swipeMove(e.clientX, e.clientY); });
    window.addEventListener('pointerup', function () { swipeEnd(); });
    window.addEventListener('pointercancel', function () { tracking = false; });
  } else {
    window.addEventListener('touchstart', function (e) {
      if (e.touches.length) swipeStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (e.touches.length) swipeMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener('touchend', function () { swipeEnd(); });
    window.addEventListener('touchcancel', function () { tracking = false; });
    window.addEventListener('mousedown', function (e) { swipeStart(e.clientX, e.clientY); });
    window.addEventListener('mousemove', function (e) { if (tracking) swipeMove(e.clientX, e.clientY); });
    window.addEventListener('mouseup', function () { swipeEnd(); });
  }

  // stop iOS/Android long-press menus and double-tap zoom inside the stage
  stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  stageEl.addEventListener('touchstart', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

  // ------------------------------------------------------------------ loop
  var lastTs = 0;
  document.addEventListener('visibilitychange', function () { lastTs = 0; });

  function frame(ts) {
    window.requestAnimationFrame(frame);
    if (!lastTs) { lastTs = ts; return; }
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    game.update(dt);
    syncScreens();

    ctx.setTransform(px, 0, 0, py, 0, 0);
    Art.drawFrame(ctx, game, ts / 1000);
    drawHud(game);
  }
  window.requestAnimationFrame(frame);

  // expose for browser smoke tests (read-only handle)
  window.__rabbitRun = game;
})();
