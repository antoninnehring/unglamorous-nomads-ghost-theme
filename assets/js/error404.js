// 404: pointer parallax on the scene, and soap bubbles leaving the editor's wand.
// Parallax: the pointer position (-1…1 from the stage centre), eased, is written as --px / --py on the stage;
// errors.css turns it into a small shift per layer (sky inside the numbers, numbers, the editor in front).
// Bubbles: a canvas over the whole section. They are blown from the wand ring, drift left and up,
// get pushed away by the cursor (or a finger) and pop on a click / tap. Nothing runs off screen.

export default function error404() {
  var stage = document.querySelector('.e404-stage');
  if (!stage) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var section = stage.closest('.e404');
  var canvas = section.querySelector('.e404-bubbles');
  var figure = stage.querySelector('.e404-figure');
  var ctx = canvas.getContext('2d');

  // wand ring in the cutout, as a fraction of the image (404-figure.webp)
  var WAND = { x: 0.07, y: 0.224 };
  var MAX = 36;
  var REPEL = 130;        // px, cursor reach

  var dpr = 1, W = 0, H = 0, scale = 1;
  var pointer = { x: -9999, y: -9999, tx: 0, ty: 0, ex: 0, ey: 0, active: false };
  var bubbles = [], pops = [];
  var visible = true, running = false, last = 0, nextBlow = 0;

  // the film needs more colour on the cream page than on the dark one, where white already shows
  var film;
  function readTheme() {
    var m = getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [255, 255, 255];
    var light = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) > 128;
    film = light ? { l1: 62, a1: 0.42, l2: 58, a2: 0.6 } : { l1: 78, a1: 0.32, l2: 85, a2: 0.5 };
  }
  readTheme();
  new MutationObserver(readTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = section.clientWidth; H = section.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.max(0.45, stage.clientWidth / 1100);
  }

  function wandPoint() {
    var s = section.getBoundingClientRect(), f = figure.getBoundingClientRect();
    return { x: f.left - s.left + f.width * WAND.x, y: f.top - s.top + f.height * WAND.y };
  }

  function blow(n) {
    var w = wandPoint();
    for (var i = 0; i < n && bubbles.length < MAX; i++) {
      var r = (5 + Math.random() * Math.random() * 26) * scale;
      bubbles.push({
        x: w.x + (Math.random() - 0.5) * 8 * scale, y: w.y + (Math.random() - 0.5) * 8 * scale,
        vx: -(0.5 + Math.random() * 1.1) * scale, vy: -(0.05 + Math.random() * 0.35) * scale,
        r: r, grow: 0, age: 0, life: 9 + Math.random() * 9,
        phase: Math.random() * 6.28, hue: Math.random() * 360
      });
    }
  }

  function pop(b) {
    pops.push({ x: b.x, y: b.y, r: b.r, t: 0 });
    b.dead = true;
  }

  function drawBubble(b) {
    var r = b.r * b.grow, x = b.x, y = b.y;
    var fade = Math.min(1, b.age * 2) * Math.min(1, (b.life - b.age) / 1.5);
    if (r < 0.5 || fade <= 0) return;
    ctx.globalAlpha = fade;
    // thin film: clear centre, colour on the rim, shifting with age
    var h = (b.hue + b.age * 40) % 360;
    var g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.87, 'hsla(' + h + ',85%,' + film.l1 + '%,' + film.a1 + ')');
    g.addColorStop(0.95, 'hsla(' + ((h + 120) % 360) + ',85%,' + film.l2 + '%,' + film.a2 + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    // window highlight, top left
    var hx = x - r * 0.38, hy = y - r * 0.4;
    var s = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.32);
    s.addColorStop(0, 'rgba(255,255,255,0.9)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s;
    ctx.beginPath(); ctx.arc(hx, hy, r * 0.32, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPop(p) {
    var k = p.t / 0.35, a = 1 - k;
    ctx.globalAlpha = a * 0.8;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (var i = 0; i < 8; i++) {
      var ang = i * 0.785 + p.r, d = p.r * (0.8 + k * 0.9);
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(ang) * d, p.y + Math.sin(ang) * d, Math.max(0.6, 1.8 * scale * a), 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!visible) { running = false; return; }
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    var step = dt * 60;

    // parallax: ease towards the pointer, back to centre when it leaves
    var tx = pointer.active ? pointer.tx : 0, ty = pointer.active ? pointer.ty : 0;
    pointer.ex += (tx - pointer.ex) * Math.min(1, dt * 4);
    pointer.ey += (ty - pointer.ey) * Math.min(1, dt * 4);
    stage.style.setProperty('--px', pointer.ex.toFixed(4));
    stage.style.setProperty('--py', pointer.ey.toFixed(4));

    if (now > nextBlow) {                         // little bursts, like someone blowing
      blow(2 + Math.floor(Math.random() * 3));
      nextBlow = now + 900 + Math.random() * 1400;
    }

    ctx.clearRect(0, 0, W, H);
    for (var i = bubbles.length - 1; i >= 0; i--) {
      var b = bubbles[i];
      b.age += dt;
      b.grow = Math.min(1, b.grow + dt * 2.5);
      // drift + wobble, a touch of lift, air drag
      b.vx += Math.sin(b.age * 1.7 + b.phase) * 0.006 * scale * step;
      b.vy += (Math.cos(b.age * 1.3 + b.phase) * 0.006 - 0.0015) * scale * step;
      // the cursor pushes them away
      var dx = b.x - pointer.x, dy = b.y - pointer.y, d = Math.sqrt(dx * dx + dy * dy);
      var reach = REPEL * scale + b.r;
      if (d < reach && d > 0.1) {
        var f = (1 - d / reach) * 0.9 * step;
        b.vx += dx / d * f; b.vy += dy / d * f;
      }
      b.vx *= Math.pow(0.985, step); b.vy *= Math.pow(0.985, step);
      var v = Math.sqrt(b.vx * b.vx + b.vy * b.vy), vmax = 6 * scale;
      if (v > vmax) { b.vx *= vmax / v; b.vy *= vmax / v; }
      b.x += b.vx * step; b.y += b.vy * step;
      if (b.age > b.life && !b.dead) pop(b);
      if (b.x < -b.r || b.y < -b.r || b.x > W + b.r || b.y > H + b.r) b.dead = true;
      if (b.dead) { bubbles.splice(i, 1); continue; }
      drawBubble(b);
    }
    for (var j = pops.length - 1; j >= 0; j--) {
      pops[j].t += dt;
      if (pops[j].t > 0.35) { pops.splice(j, 1); continue; }
      drawPop(pops[j]);
    }
  }

  function start() {
    if (running || !visible) return;
    running = true; last = 0;
    requestAnimationFrame(frame);
  }

  function onMove(e) {
    var s = section.getBoundingClientRect(), r = stage.getBoundingClientRect();
    pointer.x = e.clientX - s.left; pointer.y = e.clientY - s.top;
    pointer.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
    pointer.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
    pointer.active = true;
  }
  function onLeave() { pointer.active = false; pointer.x = pointer.y = -9999; }
  function onDown(e) {
    onMove(e);
    for (var i = 0; i < bubbles.length; i++) {
      var b = bubbles[i], dx = b.x - pointer.x, dy = b.y - pointer.y;
      if (dx * dx + dy * dy < (b.r + 10) * (b.r + 10)) pop(b);
    }
    if (e.pointerType !== 'mouse') setTimeout(onLeave, 400);   // a finger lifts: stop pushing
  }

  section.addEventListener('pointermove', onMove);
  section.addEventListener('pointerleave', onLeave);
  section.addEventListener('pointerdown', onDown);
  window.addEventListener('resize', resize);
  if (figure.complete) resize(); else figure.addEventListener('load', resize);
  resize();

  new IntersectionObserver(function(entries) {
    visible = entries[0].isIntersecting;
    if (visible) start();
  }).observe(stage);
  document.addEventListener('visibilitychange', function() {
    visible = !document.hidden;
    if (visible) start();
  });

  // a first breath once she has stepped in
  setTimeout(function() { blow(5); }, 900);
  nextBlow = performance.now() + 2200;
  start();
}
