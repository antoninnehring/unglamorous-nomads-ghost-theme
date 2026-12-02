// Books in 3D (three.js). Its own bundle (assets/built/book3d.js), loaded by index.js only on pages that
// show a book ([data-book3d]) and only where WebGL works and motion is welcome: everywhere else, and
// until the 3D is ready, the flat cover stays.
//
// The book, built like a real one: two cover boards with a little thickness and rounded corners on the
// fore-edge, a spine joining them, and a page block slightly smaller than the covers whose edges show.
// It rests turned toward the text beside it, and turns and drifts with the scroll. Nothing moves on its
// own: it only redraws when the page scrolls. It only renders while on screen and while something moves.
import {
  WebGLRenderer, Scene, PerspectiveCamera, BoxGeometry, Mesh, MeshStandardMaterial, Group, Shape,
  ExtrudeGeometry, CanvasTexture, AmbientLight, DirectionalLight, SRGBColorSpace, MathUtils
} from 'three';

var REST = { x: 0.1, y: 0.6 };                    // radians: a little from above, turned toward the text beside it
var DEPTH = 0.1;                                // whole book thickness, as a share of the width
var BOARD = 0.012;                                // one cover's thickness
var INSET = 0.016;                                // how far the pages sit inside the covers (top, bottom, fore-edge)
var R_FORE = 0.035, R_SPINE = 0.006;              // corner radii: rounded on the fore-edge, almost square at the spine

function pageTexture(vertical) {
  // page edges: warm paper with fine lines, one per sheet (vertical: lines across u, else across v)
  var c = document.createElement('canvas'); c.width = 256; c.height = 256;
  var g = c.getContext('2d');
  g.fillStyle = '#EFE7D9'; g.fillRect(0, 0, 256, 256);
  for (var i = 0; i < 256; i += 2) {
    g.fillStyle = 'rgba(110,90,70,' + (0.04 + Math.random() * 0.1) + ')';
    if (vertical) g.fillRect(i, 0, 1, 256); else g.fillRect(0, i, 256, 1);
  }
  var t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

function averageColor(img) {
  var c = document.createElement('canvas'); c.width = c.height = 8;
  var g = c.getContext('2d'); g.drawImage(img, 0, 0, 8, 8);
  var d = g.getImageData(0, 0, 8, 8).data, r = 0, gg = 0, b = 0;
  for (var i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  return [r / 64, gg / 64, b / 64];
}

function board(w, h, depth) {
  // a cover board: rounded corners on the fore-edge (+x), nearly square at the spine (-x)
  var x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2, rf = R_FORE, rs = R_SPINE;
  var sh = new Shape();
  sh.moveTo(x0 + rs, y0); sh.lineTo(x1 - rf, y0); sh.quadraticCurveTo(x1, y0, x1, y0 + rf);
  sh.lineTo(x1, y1 - rf); sh.quadraticCurveTo(x1, y1, x1 - rf, y1);
  sh.lineTo(x0 + rs, y1); sh.quadraticCurveTo(x0, y1, x0, y1 - rs);
  sh.lineTo(x0, y0 + rs); sh.quadraticCurveTo(x0, y0, x0 + rs, y0);
  var geo = new ExtrudeGeometry(sh, { depth: depth, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: depth * 0.25, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  // the faces' UVs from position, so the cover image maps edge to edge
  var pos = geo.attributes.position, uv = geo.attributes.uv;
  for (var i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - x0) / w, (pos.getY(i) - y0) / h);
  uv.needsUpdate = true;
  return geo;
}

function spineTexture(img) {
  // the spine: the cover's left edge, darker, with a lit fold near the front
  var c = document.createElement('canvas'); c.width = 64; c.height = 1024;
  var g = c.getContext('2d');
  g.drawImage(img, 0, 0, Math.max(4, img.naturalWidth * 0.03), img.naturalHeight, 0, 0, 64, 1024);
  g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, 0, 64, 1024);
  var grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.85, 'rgba(255,255,255,0.10)'); grad.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 1024);
  var t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

function coverTexture(img) {
  // the cover with the hinge crease a few % from the spine
  var w = Math.min(1600, img.naturalWidth), h = Math.round(w * img.naturalHeight / img.naturalWidth);
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  var g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  var grad = g.createLinearGradient(0, 0, w * 0.1, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.30)'); grad.addColorStop(0.3, 'rgba(0,0,0,0.06)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.12)'); grad.addColorStop(0.6, 'rgba(0,0,0,0.12)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w * 0.1, h);
  var t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

function mount(host) {
  var flat = host.querySelector('img:not(.book-push-author)');
  var src = host.getAttribute('data-book3d');
  if (!flat || !src) return;
  var img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = function() { build(host, flat, img); };
  img.src = src;
}

function build(host, flat, img) {
  var aspect = img.naturalHeight / img.naturalWidth;
  var canvas = document.createElement('canvas');
  canvas.className = 'book3d-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  var renderer;
  try { renderer = new WebGLRenderer({ canvas: canvas, alpha: true, antialias: true }); }
  catch (e) { return; }                                     // no WebGL: the flat cover stays
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  var scene = new Scene();
  var camera = new PerspectiveCamera(18, 1, 0.1, 50);       // long lens: gentle perspective
  var avg = averageColor(img);
  var edgeCol = (Math.round(avg[0] * 0.55) << 16) | (Math.round(avg[1] * 0.55) << 8) | Math.round(avg[2] * 0.55);
  var coverMat = new MeshStandardMaterial({ map: coverTexture(img), roughness: 0.55 });
  var edgeMat = new MeshStandardMaterial({ color: edgeCol, roughness: 0.7 });          // the boards' cut edges
  var insideMat = new MeshStandardMaterial({ color: 0xf2ebe0, roughness: 0.9 });       // the inside of a cover
  var backMat = new MeshStandardMaterial({ color: edgeCol, roughness: 0.75 });
  var spineMat = new MeshStandardMaterial({ map: spineTexture(img), roughness: 0.7 });
  var pagesSide = new MeshStandardMaterial({ map: pageTexture(true), roughness: 0.95 });   // fore-edge: lines along the height
  var pagesTop = new MeshStandardMaterial({ map: pageTexture(false), roughness: 0.95 });   // top and bottom: lines along the width
  var plain = new MeshStandardMaterial({ color: 0xefe7d9, roughness: 0.95 });

  var W1 = 1, H1 = aspect, T = DEPTH;
  var book = new Group();
  // ExtrudeGeometry groups: 0 = the two flat faces, 1 = the sides
  var front = new Mesh(board(W1, H1, BOARD), [coverMat, edgeMat]);
  front.position.z = T / 2 - BOARD / 2;
  var back = new Mesh(board(W1, H1, BOARD), [backMat, edgeMat]);
  back.position.z = -T / 2 + BOARD / 2;
  // the pages: smaller than the covers, tucked against the spine
  var pw = W1 - BOARD - INSET, ph = H1 - 2 * INSET, pd = T - 2 * BOARD - 0.002;
  var pages = new Mesh(new BoxGeometry(pw, ph, pd), [pagesSide, plain, pagesTop, pagesTop, insideMat, insideMat]);
  pages.position.x = -W1 / 2 + BOARD + pw / 2;
  // the spine: a board across the whole thickness
  var spine = new Mesh(new BoxGeometry(BOARD, H1, T), [edgeMat, spineMat, edgeMat, edgeMat, edgeMat, edgeMat]);
  spine.position.x = -W1 / 2 + BOARD / 2;
  book.add(front, back, pages, spine);
  scene.add(book);
  scene.add(new AmbientLight(0xffffff, 1.6));
  var key = new DirectionalLight(0xfff4e6, 1.9); key.position.set(1.6, 2.4, 3.2);   // from the front right: the page edges catch the light scene.add(key);
  var fill = new DirectionalLight(0xffffff, 0.6); fill.position.set(-2.5, -0.5, 2); scene.add(fill);

  // the canvas sits over the flat cover, with room around it for the turn
  host.classList.add('has-book3d');
  host.appendChild(canvas);
  var PAD = 0.18;
  function size() {
    var w = flat.offsetWidth, h = flat.offsetHeight;
    if (!w || !h) return;
    var cw = Math.round(w * (1 + 2 * PAD)), ch = Math.round(h * (1 + 2 * PAD));
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    canvas.style.left = (flat.offsetLeft - w * PAD) + 'px'; canvas.style.top = (flat.offsetTop - h * PAD) + 'px';
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    // frame the book: its height fills the flat cover's height at rest
    var dist = (aspect * 0.5 * (1 + 2 * PAD)) / Math.tan(MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 0, dist);
    camera.updateProjectionMatrix();
    dirty = true;
  }

  // face to face with its text: a book on the left turns toward the right (spine forward), a book on
  // the right toward the left (page edges forward)
  var zone = host.closest('.book-push, .lv-book') || host;
  function side() {
    if (host.dataset.book3dDir) return +host.dataset.book3dDir;   // set by the template (the home's two tossed books stand back to back)
    var hr = host.getBoundingClientRect(), zr = zone.getBoundingClientRect();
    return (hr.left + hr.width / 2) <= (zr.left + zr.width / 2) ? 1 : -1;
  }
  var dir = side();
  // the book push already has its own scroll parallax (bookParallax.js): no second one there
  var scrollPar = !host.closest('.book-push');
  var visible = false, dirty = true, raf = 0, t0 = performance.now();
  function frame(now) {
    raf = 0;
    // parallax: drifts against the scroll as it crosses the screen (-1 entering at the bottom, +1 leaving at the top)
    var r = host.getBoundingClientRect(), vh = window.innerHeight;
    var p = MathUtils.clamp(((vh / 2) - (r.top + r.height / 2)) / ((vh + r.height) / 2), -1, 1);
    book.position.y = scrollPar ? p * 0.06 : 0;
    book.position.x = -dir * p * 0.025;                     // and slides a touch sideways, toward its text
    // the scroll turns it on all three axes: it swings round a little as it crosses the screen, tips from
    // above to below, and leans (rolls) the way it's turned
    book.rotation.set(REST.x - p * 0.14, dir * (REST.y - p * 0.22), -dir * p * 0.09);   // the roll: it leans as it passes
    // follow the flat cover's own motion (the book push's scroll parallax moves it)
    if (flat.style.transform) canvas.style.transform = flat.style.transform;
    renderer.render(scene, camera);
    if (!flat.classList.contains('book3d-hidden')) {                                    // first frame drawn: swap
      flat.classList.add('book3d-hidden');
      canvas.classList.add('is-ready');                                                 // fades in (livres.css)
    }
    // nothing moves on its own: one frame per scroll event is enough
  }
  function wake() { if (visible && !raf) raf = requestAnimationFrame(frame); }

  window.addEventListener('scroll', wake, { passive: true });

  new IntersectionObserver(function(es) {
    visible = es[0].isIntersecting;
    if (visible) { dir = side(); size(); wake(); }
  }, { rootMargin: '100px' }).observe(host);
  window.addEventListener('resize', function() { dir = side(); size(); });
  size();
}

window.book3d = function() {
  document.querySelectorAll('[data-book3d]').forEach(mount);
};
window.book3d();
