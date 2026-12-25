/*
 * Rabbit Run - canvas art. Pure Canvas 2D vector drawing, no image assets.
 * Logical canvas is 240x282. All shapes are drawn in scene units.
 */
(function (global) {
  'use strict';
  var RR = global.RabbitRunner;
  var C = RR.CFG;

  var COL = {
    sky: '#0a0d1c', star: '#e9eefc', moon: '#f6ecd2', moonDim: '#e3d6b4',
    hillFar: '#131a36', hillNear: '#1b2547',
    ground: '#0f1428', track: '#1f2948', trackLight: 'rgba(255,255,255,0.035)',
    dash: 'rgba(255,255,255,0.30)', curb: '#2b3760', post: '#2d3c67', lamp: '#ffd98a',
    accent: '#ff4612', accentDark: '#a52a09', cream: '#fffaf3', creamDim: '#d6c7b8', pink: '#ffa9bd',
    ink: '#0b0f1e', slate: '#34426f', slateLight: '#4d5f96', slateDark: '#263257'
  };

  var FONT = '"Helvetica Neue", Helvetica, Arial, "Segoe UI", Roboto, sans-serif';

  // deterministic star field for the night sky
  var STARS = [];
  (function () {
    var rnd = RR.mulberry32(1337);
    for (var i = 0; i < 24; i++) {
      STARS.push({ x: 4 + rnd() * 232, y: 4 + rnd() * 70, r: 0.45 + rnd() * 0.8, sp: 0.6 + rnd() * 2.2, ph: rnd() * 6.28 });
    }
  })();

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function laneX(laneFrac, inv) { return C.CX + laneFrac * C.LANE_W * inv; }

  // ------------------------------------------------------------------- sky
  function drawSky(ctx, t) {
    ctx.fillStyle = COL.sky;
    ctx.fillRect(0, 0, C.W, C.H);

    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      ctx.globalAlpha = 0.35 + 0.4 * Math.sin(t * s.sp + s.ph);
      ctx.fillStyle = COL.star;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // moon (kept clear of the top-left score and top-right best/carrot HUD)
    ctx.fillStyle = COL.moon;
    ctx.beginPath();
    ctx.arc(146, 42, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COL.moonDim;
    ctx.beginPath(); ctx.arc(141, 38, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(151, 47, 2.0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(149, 36, 1.5, 0, Math.PI * 2); ctx.fill();

    // rolling hills
    ctx.fillStyle = COL.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, C.HORIZON + 1);
    ctx.lineTo(0, 84);
    ctx.quadraticCurveTo(28, 68, 62, 83);
    ctx.quadraticCurveTo(98, 62, 132, 82);
    ctx.quadraticCurveTo(168, 70, 204, 85);
    ctx.quadraticCurveTo(226, 78, 240, 83);
    ctx.lineTo(240, C.HORIZON + 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COL.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, C.HORIZON + 1);
    ctx.lineTo(0, 90);
    ctx.quadraticCurveTo(36, 82, 72, 90);
    ctx.quadraticCurveTo(112, 80, 150, 91);
    ctx.quadraticCurveTo(196, 84, 240, 90);
    ctx.lineTo(240, C.HORIZON + 1);
    ctx.closePath();
    ctx.fill();
  }

  // ----------------------------------------------------------------- track
  function drawTrack(ctx, scroll) {
    ctx.fillStyle = COL.ground;
    ctx.fillRect(0, C.HORIZON, C.W, C.H - C.HORIZON);

    // warm horizon line
    ctx.fillStyle = 'rgba(255,70,18,0.62)';
    ctx.fillRect(0, C.HORIZON - 1.5, C.W, 3);

    var bottomInv = (C.H - C.HORIZON) / (C.PLAYER_Y - C.HORIZON);
    var edge = C.TRACK_HALF * bottomInv * 1.12;

    // running surface
    ctx.fillStyle = COL.track;
    ctx.beginPath();
    ctx.moveTo(C.CX, C.HORIZON);
    ctx.lineTo(C.CX + edge, C.H);
    ctx.lineTo(C.CX - edge, C.H);
    ctx.closePath();
    ctx.fill();

    // subtle centre-lane highlight
    ctx.fillStyle = COL.trackLight;
    ctx.beginPath();
    ctx.moveTo(C.CX, C.HORIZON);
    ctx.lineTo(laneX(0.5, bottomInv), C.H);
    ctx.lineTo(laneX(-0.5, bottomInv), C.H);
    ctx.closePath();
    ctx.fill();

    // curbs
    ctx.fillStyle = COL.curb;
    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(C.CX, C.HORIZON);
      ctx.lineTo(laneX(s * (C.TRACK_HALF + 8) / C.LANE_W, bottomInv), C.H);
      ctx.lineTo(laneX(s * C.TRACK_HALF / C.LANE_W, bottomInv), C.H);
      ctx.closePath();
      ctx.fill();
    }

    // scrolling lane dashes
    var spacing = 104, dashLen = 44;
    var offset = scroll % spacing;
    ctx.fillStyle = COL.dash;
    for (var d = -1; d <= 1; d += 2) {
      var frac = d * 0.5;
      for (var k = 0; k < 8; k++) {
        var z1 = k * spacing - offset;
        var z2 = z1 + dashLen;
        if (z2 < -25) continue;
        if (z1 < -25) z1 = -25;
        var p1 = RR.project(z1), p2 = RR.project(z2);
        var w1 = 1.7 * p1.inv, w2 = 1.7 * p2.inv;
        var x1 = laneX(frac, p1.inv), x2 = laneX(frac, p2.inv);
        ctx.beginPath();
        ctx.moveTo(x1 - w1, p1.y); ctx.lineTo(x1 + w1, p1.y);
        ctx.lineTo(x2 + w2, p2.y); ctx.lineTo(x2 - w2, p2.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawLamps(ctx, scroll) {
    var spacing = 210;
    var first = Math.ceil((scroll - 20) / spacing);
    for (var k = first; k < first + 5; k++) {
      var z = k * spacing - scroll;
      if (z > C.SPAWN_Z) break;
      if (z < -15) continue;
      var p = RR.project(z);
      if (p.inv < 0.07) continue;
      var side = (k % 2 === 0) ? -1 : 1;
      var frac = side * (C.TRACK_HALF + 16) / C.LANE_W;
      var x = laneX(frac, p.inv);
      var base = p.y;
      var top = base - 86 * p.inv;
      ctx.strokeStyle = COL.post;
      ctx.lineWidth = Math.max(1, 3.4 * p.inv);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, top); ctx.stroke();
      var inward = -side * 7 * p.inv;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + inward, top); ctx.stroke();
      var lx = x + inward, ly = top + 3 * p.inv;
      ctx.fillStyle = 'rgba(255,217,138,0.22)';
      ctx.beginPath(); ctx.arc(lx, ly, 7 * p.inv, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.lamp;
      ctx.beginPath(); ctx.arc(lx, ly, 3.0 * p.inv, 0, Math.PI * 2); ctx.fill();
    }
  }

  // -------------------------------------------------------------- obstacles
  function drawObstacles(ctx, g, t) {
    if (!g.obstacles.length) return;
    var list = g.obstacles.slice().sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.z > C.SPAWN_Z + 70) continue;
      if (o.kind === 'carrot') drawCarrot(ctx, o, t);
      else drawObstacle(ctx, o);
    }
  }

  function fillQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  function drawObstacle(ctx, o) {
    var zF = Math.max(-40, o.z - o.len / 2);
    var zB = o.z + o.len / 2;
    var pF = RR.project(zF), pB = RR.project(zB);
    var inv = pF.inv, invB = pB.inv;
    var xF = laneX(o.lane - 1, inv), xB = laneX(o.lane - 1, invB);
    var wF = o.half * inv, wB = o.half * invB;
    var stroke = Math.max(1, 1.6 * inv);
    ctx.lineJoin = 'round';

    if (o.kind === 'low') {
      // jump-over barricade: cream top, vermilion/cream diagonal stripes
      var yTopF = pF.y - o.yTop * inv, yTopB = pB.y - o.yTop * invB;
      fillQuad(ctx, xF - wF, yTopF, xB - wB, yTopB, xB + wB, yTopB, xF + wF, yTopF, COL.creamDim);
      var hF = o.yTop * inv;
      ctx.save();
      ctx.beginPath(); ctx.rect(xF - wF, yTopF, wF * 2, hF); ctx.clip();
      ctx.fillStyle = COL.accent;
      ctx.fillRect(xF - wF, yTopF, wF * 2, hF);
      ctx.fillStyle = COL.cream;
      var stripeW = Math.max(4, hF * 0.42);
      for (var sx = xF - wF - hF; sx < xF + wF + hF; sx += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(sx, yTopF + hF); ctx.lineTo(sx + stripeW, yTopF + hF);
        ctx.lineTo(sx + stripeW + hF, yTopF); ctx.lineTo(sx + hF, yTopF);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = COL.ink; ctx.lineWidth = stroke;
      ctx.strokeRect(xF - wF, yTopF, wF * 2, hF);
      return;
    }

    if (o.kind === 'high') {
      // slide-under gate: solid header sign with a down chevron, thin legs, open bottom
      var hb = 82; // bottom of the solid header
      var yHeadTopF = pF.y - o.yTop * inv, yHeadBotF = pF.y - hb * inv;
      var yHeadTopB = pB.y - o.yTop * invB;
      fillQuad(ctx, xF - wF, yHeadTopF, xB - wB, yHeadTopB, xB + wB, yHeadTopB, xF + wF, yHeadTopF, COL.slateLight);

      var legW = Math.max(1.6, 4.2 * inv);
      var yFootTop = pF.y - (hb - 4) * inv;
      var yLegBot = pF.y - o.yBot * inv;
      ctx.fillStyle = COL.slate;
      ctx.fillRect(xF - wF, yFootTop, legW, yLegBot - yFootTop);
      ctx.fillRect(xF + wF - legW, yFootTop, legW, yLegBot - yFootTop);
      ctx.fillStyle = COL.slateDark;
      ctx.fillRect(xF - wF, yLegBot - 4.2 * inv, wF * 2, 4.6 * inv);

      var hh = yHeadBotF - yHeadTopF;
      ctx.fillStyle = COL.slate;
      ctx.fillRect(xF - wF, yHeadTopF, wF * 2, hh);
      ctx.fillStyle = COL.accent;
      ctx.fillRect(xF - wF, yHeadBotF - hh * 0.30, wF * 2, hh * 0.30);

      if (wF > 9) {
        var cxm = xF, cym = yHeadTopF + hh * 0.33, cw = Math.min(wF * 0.42, 9 * inv), ch = hh * 0.3;
        ctx.strokeStyle = COL.cream;
        ctx.lineWidth = Math.max(1.4, 2.4 * inv);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cxm - cw, cym - ch * 0.5); ctx.lineTo(cxm, cym + ch * 0.5); ctx.lineTo(cxm + cw, cym - ch * 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = COL.ink; ctx.lineWidth = stroke;
      ctx.strokeRect(xF - wF, yHeadTopF, wF * 2, hh);
      return;
    }

    // block: tall crate tower with accent cross-brace, blocked lane
    var yTf = pF.y - o.yTop * inv, yTb = pB.y - o.yTop * invB;
    fillQuad(ctx, xF - wF, yTf, xB - wB, yTb, xB + wB, yTb, xF + wF, yTf, COL.slateLight);
    var hB = o.yTop * inv;
    ctx.save();
    ctx.beginPath(); ctx.rect(xF - wF, yTf, wF * 2, hB); ctx.clip();
    ctx.fillStyle = COL.slate;
    ctx.fillRect(xF - wF, yTf, wF * 2, hB);
    ctx.fillStyle = COL.cream;
    ctx.fillRect(xF - wF, yTf, wF * 2, Math.max(2, hB * 0.075));
    ctx.strokeStyle = 'rgba(11,15,30,0.35)';
    ctx.lineWidth = Math.max(1, 1.3 * inv);
    ctx.beginPath();
    ctx.moveTo(xF - wF, yTf + hB * 0.55); ctx.lineTo(xF + wF, yTf + hB * 0.55);
    ctx.stroke();
    ctx.strokeStyle = COL.accent;
    ctx.lineWidth = Math.max(2, wF * 0.15);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(xF - wF, yTf + hB * 0.20); ctx.lineTo(xF + wF, yTf + hB * 0.92);
    ctx.moveTo(xF + wF, yTf + hB * 0.20); ctx.lineTo(xF - wF, yTf + hB * 0.92);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = COL.ink; ctx.lineWidth = stroke;
    ctx.strokeRect(xF - wF, yTf, wF * 2, hB);
  }

  function drawCarrot(ctx, o, t) {
    if (o.z < -45) return;
    var p = RR.project(Math.max(-30, o.z));
    if (p.inv < 0.08) return;
    var big = o.value > C.CARROT_VALUE;
    var x = laneX(o.lane - 1, p.inv);
    var bob = Math.sin(t * 4.2 + o.z * 0.04) * 2.2 * p.inv;
    var cy = p.y - o.y * p.inv + bob;
    var s = p.inv * (big ? 1.02 : 0.86);

    ctx.save();
    ctx.translate(x, cy);
    if (big) {
      ctx.fillStyle = 'rgba(255,210,80,0.20)';
      ctx.beginPath(); ctx.arc(0, 0, 20 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.rotate(Math.sin(t * 3.1 + o.z * 0.03) * 0.14);
    ctx.scale(s, s);

    // leaves
    ctx.fillStyle = '#3ec46d';
    ctx.beginPath(); ctx.ellipse(-4.5, -11.5, 3.2, 7, -0.62, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.5, -11.5, 3.2, 7, 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -13, 3.4, 8, 0, 0, Math.PI * 2); ctx.fill();

    // body
    ctx.fillStyle = big ? '#ffd23f' : '#ff7a1a';
    ctx.strokeStyle = big ? '#8a5a00' : '#7a2c05';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -7.5);
    ctx.quadraticCurveTo(-8.5, 2, 0, 14);
    ctx.quadraticCurveTo(8.5, 2, 7, -7.5);
    ctx.quadraticCurveTo(0, -4.5, -7, -7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // shine
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.6, -4.5);
    ctx.quadraticCurveTo(-4.6, -1, -2.4, 1.2);
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ rabbit
  function drawEar(ctx, bx, by, ang, len, wid) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);
    ctx.fillStyle = COL.cream; ctx.strokeStyle = COL.creamDim; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(0, -len / 2, wid / 2, len / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COL.pink;
    ctx.beginPath(); ctx.ellipse(0, -len / 2 - 1.6, wid / 2 - 1.8, len / 2 - 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawPlayer(ctx, g, t) {
    var x = laneX(g.lanePos - 1, 1);
    var air = g.y > 0.01;
    var over = g.state === 'over';
    var sliding = !over && !air && g.slideTimer > 0;
    var pose = over ? 'over' : sliding ? 'slide' : air ? 'air' : (g.state === 'playing' ? 'run' : 'idle');
    var phase = g.state === 'playing' ? g.distance * 0.085 : t * 3.0;

    // shadow
    var lift = Math.min(1, g.y / 110);
    ctx.save();
    ctx.globalAlpha = 0.36 * (1 - lift * 0.75);
    ctx.fillStyle = '#04060d';
    ctx.beginPath();
    ctx.ellipse(x, C.PLAYER_Y + 3, 18 - lift * 5, 4.6 - lift * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var tilt = clamp((g.lane - g.lanePos) * 0.36, -0.26, 0.26);
    ctx.save();
    ctx.translate(x, C.PLAYER_Y - g.y);
    ctx.rotate(tilt + (pose === 'slide' ? 0.08 : 0));
    if (pose === 'slide') ctx.scale(1.16, 0.56);
    else if (pose === 'air') ctx.scale(0.97, 1.05);
    else if (pose === 'over') ctx.scale(1.05, 0.9);
    if (pose === 'run') ctx.translate(0, -Math.abs(Math.sin(phase)) * 2.0);

    // feet
    var lLift = 0, rLift = 0;
    if (pose === 'run') { lLift = Math.max(0, Math.sin(phase)) * 6; rLift = Math.max(0, -Math.sin(phase)) * 6; }
    else if (pose === 'air') { lLift = 5; rLift = 2; }
    ctx.fillStyle = COL.cream; ctx.strokeStyle = COL.creamDim; ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.ellipse(-6.4, -4.6 - lLift, 5.1, 6.0, -0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(6.4, -4.6 - rLift, 5.1, 6.0, 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // arms
    var hLx = -15.5, hLy = -23, hRx = 15.5, hRy = -23;
    if (pose === 'run') { hLy = -23 - 5 * Math.sin(phase); hRy = -23 + 5 * Math.sin(phase); }
    else if (pose === 'air') { hLx = -16.5; hLy = -39; hRx = 16.5; hRy = -39; }
    else if (pose === 'slide') { hLx = -16; hLy = -20; hRx = 16; hRy = -20; }
    else if (pose === 'over') { hLx = -14.5; hLy = -15; hRx = 14.5; hRy = -15; }
    ctx.lineCap = 'round';
    ctx.strokeStyle = COL.creamDim; ctx.lineWidth = 8.2;
    ctx.beginPath(); ctx.moveTo(-12, -32); ctx.lineTo(hLx, hLy); ctx.moveTo(12, -32); ctx.lineTo(hRx, hRy); ctx.stroke();
    ctx.strokeStyle = COL.cream; ctx.lineWidth = 6.0;
    ctx.beginPath(); ctx.moveTo(-12, -32); ctx.lineTo(hLx, hLy); ctx.moveTo(12, -32); ctx.lineTo(hRx, hRy); ctx.stroke();

    // hoodie body
    ctx.fillStyle = COL.accent; ctx.strokeStyle = COL.accentDark; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(0, -26, 13.2, 15.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // hoodie hem shade
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.ellipse(0, -15.5, 10.2, 4.2, 0, 0, Math.PI * 2); ctx.fill();
    // tail puff
    ctx.fillStyle = COL.cream; ctx.strokeStyle = COL.creamDim; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(0, -13.2, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // hood collar
    ctx.fillStyle = '#ffe7d2';
    ctx.beginPath(); ctx.ellipse(0, -38.2, 10.2, 4.0, 0, 0, Math.PI * 2); ctx.fill();

    // ears
    var flap = pose === 'run' ? Math.sin(phase) * 0.08 : (pose === 'idle' ? Math.sin(t * 2.2) * 0.05 : 0);
    var aL, aR;
    if (pose === 'slide') { aL = -1.12; aR = -0.82; }
    else if (pose === 'over') { aL = -0.92; aR = 0.92; }
    else if (pose === 'air') { aL = -0.30; aR = 0.30; }
    else { aL = -0.20 + flap; aR = 0.20 + flap; }
    drawEar(ctx, -5.6, -50.5, aL, 23, 8.6);
    drawEar(ctx, 5.6, -50.5, aR, 23, 8.6);

    // head
    ctx.fillStyle = COL.cream; ctx.strokeStyle = COL.creamDim; ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.ellipse(0, -45, 13.4, 12.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // face, turned three-quarters so the rabbit still reads from behind
    if (pose === 'over') {
      ctx.strokeStyle = '#141826'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(5.0, -48.2); ctx.lineTo(9.2, -44.6);
      ctx.moveTo(9.2, -48.2); ctx.lineTo(5.0, -44.6);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#141826';
      ctx.beginPath(); ctx.arc(7.4, -46.4, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(8.2, -47.2, 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = COL.pink;
    ctx.beginPath(); ctx.ellipse(11.6, -42.0, 2.3, 1.9, 0.2, 0, Math.PI * 2); ctx.fill();

    ctx.restore();

    // lane-change speed streaks
    var shift = g.lane - g.lanePos;
    if (g.state === 'playing' && Math.abs(shift) > 0.12) {
      var dir = shift > 0 ? -1 : 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,250,243,0.45)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (var i = 0; i < 2; i++) {
        var sy = C.PLAYER_Y - 26 - i * 16;
        var sx = x + dir * (26 + i * 5);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + dir * 10, sy);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawFloaters(ctx, g) {
    for (var i = 0; i < g.floaters.length; i++) {
      var f = g.floaters[i];
      var k = f.life / f.max;
      var x = laneX(f.lane - 1, 1);
      var y = C.PLAYER_Y - f.y - (1 - k) * 24;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.font = '700 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10,13,28,0.85)';
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(f.text, x, y);
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ frame
  function drawFrame(ctx, g, t) {
    var shake = g.shake > 0 ? g.shake : 0;
    ctx.save();
    if (shake > 0) ctx.translate(Math.sin(t * 97) * 5 * shake, Math.cos(t * 83) * 4 * shake);

    var scroll = g.distance + (g.state === 'menu' ? g.animTime * 150 : 0);
    drawSky(ctx, t);
    drawTrack(ctx, scroll);
    drawLamps(ctx, scroll);
    drawObstacles(ctx, g, t);
    drawPlayer(ctx, g, t);
    drawFloaters(ctx, g);

    ctx.restore();
  }

  global.RabbitArt = { drawFrame: drawFrame, COL: COL };
})(typeof window !== 'undefined' ? window : globalThis);
