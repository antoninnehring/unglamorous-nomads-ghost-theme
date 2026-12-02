// /contribuer/ — the contributor wizard. Answers build a draft shown at step 4. Picking a genre moves
// straight on (no reply in between, the designer 17/10/2026). Answers live in the link (#g=…&t=…&s=…), so "Copier le lien"
// really brings the reader back where they were. Nothing leaves the page: step 5 opens a pre-filled mailto:.
// Umami counts each step reached (contribuer-step, step=n) and the way picked at step 5
// (contribuer-way: vocal / ecrit / appel), to see where people drop off.
import track from './track';

// the gauge is in minutes of telling it at a bar (1 min to an hour), no longer in words (the designer, 17/10/2026)
function verdict(m) {
  if (m < 2)  return { say: "Un haïku de galère. Ça tient sur un ticket de bus, et c'est une brève.", fmt: 'brève' };
  if (m < 5)  return { say: "Le temps d'un café serré. Le format brève, pile.", fmt: 'brève' };
  if (m < 10) return { say: "Une brève qui a du coffre. La longueur préférée des lecteurs.", fmt: 'brève' };
  if (m < 20) return { say: "Là, ça prend de l'ampleur : on dirait un essai.", fmt: 'essai' };
  if (m < 40) return { say: "Ça ressemble à une nouvelle. On aime quand ça déborde.", fmt: 'nouvelle' };
  return { say: "Il y a un livre là-dedans. Deux sont déjà sortis ici, pourquoi pas le tien.", fmt: 'livre' };
}
function duration(m) { return m >= 60 ? '1 h' : '~' + m + ' min'; }

// a reply to what was actually written, not a compliment for anything
function readSentence(s) {
  var words = s.split(/\s+/).filter(Boolean).length;
  var low = s.toLowerCase();
  if (/toilette|chiott|caca|wc\b|latrine|pipi|diarrh|papier/.test(low)) return "On sent le vécu. Et l'odeur. Parfait.";
  if (/\?\s*$/.test(s)) return "Une histoire qui finit par une question, ça tient en haleine. Tu nous dois la réponse.";
  if (words <= 5) return "Court, sec, et on veut déjà la suite. C'est exactement comme ça qu'une brève commence.";
  if (words >= 45) return "Une phrase de fin de soirée, avec tout dedans. Il y a de la matière, beaucoup.";
  if (/!\s*$/.test(s)) return "Rien qu'avec le point d'exclamation, on y est. Il manque plus que le reste.";
  var lines = ["Rien que cette phrase, et on veut la suite.", "Ça, c'est une première ligne. Le reste suivra.", "On a lu pire en tête de brève. Et on a publié."];
  return lines[s.length % lines.length];
}

export default function contribuer() {
  var root = document.querySelector('.cw');
  if (!root) return;

  var steps = root.querySelectorAll('.cw-step');
  var bar = root.querySelector('.cw-progress-bar');
  var back = root.querySelector('.cw-back');
  var countN = root.querySelector('.cw-count-n');
  var live = root.querySelector('.cw-live');
  var answers = { cat: '', label: '', minutes: 5, sentence: '' };
  var current = 1;
  var reached = {};

  function say(t) { if (live) live.textContent = t; }
  function save() {
    var p = new URLSearchParams();
    if (answers.cat) p.set('g', answers.cat);
    if (answers.minutes !== 5) p.set('t', answers.minutes);
    if (answers.sentence) p.set('s', answers.sentence);
    history.replaceState(null, '', location.pathname + (p.toString() ? '#' + p.toString() : ''));
  }
  function show(n) {
    current = n;
    steps.forEach(function(s) { s.classList.toggle('is-active', +s.dataset.step === n); });
    bar.style.width = (n / steps.length * 100) + '%';
    countN.textContent = n;
    back.hidden = n === 1;
    if (n === 5) buildMail();
    if (!reached[n]) { reached[n] = true; track('contribuer-step', { step: n }); }   // once per step per visit
    window.scrollTo({ top: 0 });
    var h = root.querySelector('.cw-step.is-active .cw-title');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function sub(step, name) {
    step.querySelectorAll('.cw-sub').forEach(function(s) { s.classList.toggle('is-active', s.dataset.sub === name); });
  }

  root.addEventListener('click', function(e) {
    var go = e.target.closest('[data-go]');
    if (go) { show(+go.dataset.go); return; }
    var sg = e.target.closest('[data-sub-go]');
    if (sg) { sub(sg.closest('.cw-step'), sg.dataset.subGo); return; }
  });
  back.addEventListener('click', function() { if (current > 1) show(current - 1); });

  // 2 — a genre (a brève category or a longer format): it stays lit, then straight to the next step
  var step2 = root.querySelector('[data-step="2"]');
  function pick(g) {
    step2.querySelectorAll('.cw-genre').forEach(function(x) { x.classList.toggle('is-picked', x === g); x.setAttribute('aria-pressed', x === g); });
    answers.cat = g.dataset.cat; answers.label = g.dataset.label;
    save();
  }
  step2.addEventListener('click', function(e) {
    var g = e.target.closest('.cw-genre');
    if (!g) return;
    pick(g);
    setTimeout(function() { show(3); }, 220);   // the pick shows for a beat
  });

  // 3 — the gauge: the number, a verdict and the format it would become
  var range = root.querySelector('.cw-range');
  var words = root.querySelector('.cw-words');
  var verdictEl = root.querySelector('.cw-verdict');
  function gauge(announce) {
    var v = +range.value;
    answers.minutes = v;
    words.textContent = duration(v);
    range.style.setProperty('--fill', ((v - range.min) / (range.max - range.min) * 100) + '%');
    var r = verdict(v);
    if (verdictEl.textContent !== r.say) { verdictEl.textContent = r.say; if (announce) say(r.say); }
    save();
  }
  range.addEventListener('input', function() { gauge(true); });

  // 4 — one sentence, then the draft brève
  var text = root.querySelector('.cw-text');
  var card = root.querySelector('.cw-card');
  function draft() {
    var r = readSentence(answers.sentence);
    root.querySelector('.cw-react-4').textContent = r;
    card.dataset.cat = answers.cat;
    card.querySelector('.cw-card-chip').textContent = answers.label || 'brève';
    card.querySelector('.cw-card-title').textContent = answers.sentence;
    card.querySelector('.cw-card-meta').textContent = 'Par toi · ' + duration(answers.minutes) + ' à raconter';   // the chip already says what it is
    card.classList.remove('is-stamped'); void card.offsetWidth; card.classList.add('is-stamped');
    say(r);
  }
  root.querySelector('.cw-send').addEventListener('click', function() {
    if (!text.value.trim()) { text.focus(); text.classList.add('is-empty'); setTimeout(function() { text.classList.remove('is-empty'); }, 600); return; }
    answers.sentence = text.value.trim().replace(/\s+/g, ' ');
    save(); draft();
    sub(text.closest('.cw-step'), 'sent');
  });

  // 5 — pre-filled emails
  var email = root.dataset.email;
  function buildMail() {
    var body = [
      'Bonjour,', '',
      "J'ai une histoire" + (answers.label ? ' (' + answers.label + ')' : '') + ', environ ' + duration(answers.minutes).replace('~', '') + ' à raconter.',
      answers.sentence ? '\nEn une phrase : ' + answers.sentence : '',
      '', 'La voici :', '', ''
    ].join('\n');
    root.querySelector('.cw-mail').href = 'mailto:' + email + '?subject=' + encodeURIComponent('Mon histoire') + '&body=' + encodeURIComponent(body);
    var wa = root.querySelector('.cw-whatsapp');
    if (wa) wa.href = 'https://wa.me/' + wa.dataset.number + '?text=' + encodeURIComponent("Bonjour, j'ai une histoire" + (answers.label ? ' (' + answers.label + ')' : '') + '. Je te l\'envoie en vocal.' + (answers.sentence ? '\nEn une phrase : ' + answers.sentence : ''));
    var waCall = root.querySelector('.cw-wa-call');
    if (waCall) waCall.href = 'https://wa.me/' + waCall.dataset.number + '?text=' + encodeURIComponent("Bonjour Margaux, j'aimerais raconter mon histoire autour d'un café." + (answers.sentence ? '\nEn une phrase : ' + answers.sentence : ''));
    var call = root.querySelector('.cw-mail-call');
    if (call) call.href = 'mailto:' + email + '?subject=' + encodeURIComponent('Un café avec Margaux') + '&body=' + encodeURIComponent('Bonjour Margaux,\n\nJe voudrais raconter mon histoire de vive voix.' + (answers.sentence ? '\nEn une phrase : ' + answers.sentence : '') + '\n\nMes disponibilités :\n');
  }

  var copy = root.querySelector('.cw-copy');
  copy.addEventListener('click', function() {
    save();
    var done = function() { copy.textContent = 'Lien copié'; setTimeout(function() { copy.textContent = 'Copier le lien'; }, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(done, done); else done();
  });

  // back from a copied link: restore the answers and open where the reader left off
  var p = new URLSearchParams(location.hash.slice(1));
  if (p.get('s')) answers.sentence = p.get('s');   // first: every save() below rewrites the link from answers
  if (p.get('t')) range.value = p.get('t');
  gauge(false);
  var g0 = p.get('g') && step2.querySelector('.cw-genre[data-cat="' + p.get('g') + '"]');
  if (g0) pick(g0);
  if (p.get('s')) { text.value = p.get('s'); answers.sentence = p.get('s'); draft(); sub(text.closest('.cw-step'), 'sent'); }
  if (p.get('s')) show(5); else if (g0) show(3);
}

// the way picked at the last step (event delegation: the WhatsApp buttons exist only once the number is set)
document.addEventListener('click', function(e) {
  var a = e.target.closest && e.target.closest('.cw-ways a');
  if (!a) return;
  var way = a.classList.contains('cw-whatsapp') ? 'vocal' : a.classList.contains('cw-mail') ? 'ecrit' : 'appel';
  track('contribuer-way', { way: way });
});
