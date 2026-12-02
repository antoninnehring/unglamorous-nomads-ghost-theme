// "Écouter" player on a brève (partials/ecouter.hbs).
// Takes the full reading when Ghost gave it to us (the reader has access), else the extract,
// and plays it in a small custom player: play/pause, scrubbable progress, time, who reads.

import { markRead } from './readMarks';

function fmt(s) {
  if (!isFinite(s) || s < 0) s = 0;
  var m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + (r < 10 ? '0' : '') + r;
}

// the length Ghost stored in the audio card, in seconds
function storedLength(tpl) {
  var d = tpl && tpl.content.querySelector('.kg-audio-duration');
  var s = d ? parseFloat(d.textContent) : NaN;
  return isFinite(s) && s > 0 ? s : NaN;
}

function audioIn(tpl) {
  if (!tpl) return null;
  var a = tpl.content.querySelector('audio[src], audio source[src]');
  if (!a) return null;
  return a.getAttribute('src');
}

export default function ecouter() {
  var box = document.querySelector('.ecoute');
  if (!box) return;
  // candidates found by slug must be a real variant of this brève's slug (partials/ecouter.hbs)
  var brief = location.pathname.replace(/^\/|\/$/g, '');
  var ok = function(t) {
    if (t.dataset.by !== 'slug') return true;                       // found by title: the title matched
    var sl = t.dataset.slug || '';
    var rest = sl.slice(brief.length);                             // -podcast, -podcast-extrait, -2, -2-podcast, -podcast-2…
    return sl.indexOf(brief + '-') === 0 && rest !== '' && /^(-\d+)?(-podcast)?(-extrait)?(-\d+)?$/.test(rest);
  };
  var pick = function(kind) {
    return Array.prototype.filter.call(box.querySelectorAll('.ecoute-src[data-kind="' + kind + '"]'), ok)[0] || null;
  };
  var full = pick('full');
  var ext = pick('extrait');
  var src = audioIn(full), isFull = !!src;
  if (!src) src = audioIn(ext);

  // The audio pasted inside the brève's text, the old way (2025: Illumination, Lada Niva… have no <brève>-podcast
  // posts). The player takes it, and the card in the text is hidden — also when episode posts exist, where it is the
  // same recording a second time. Display only: the post itself is not touched (launch, 11/10/2026).
  var pasted = document.querySelector('.gh-content .kg-audio-card');
  var pastedEl = pasted && pasted.querySelector('audio[src], audio source[src]');
  var pastedSrc = pastedEl ? pastedEl.getAttribute('src') : null;
  var lifted = false;
  if (!src && pastedSrc) {
    src = pastedSrc; lifted = true;
    isFull = !/extrait|[-_ .]ext[-_ .]/i.test(pastedSrc + ' ' + (pasted.textContent || ''));
  }
  if (!src) return;                                   // no audio for this brève: nothing shows
  if (pasted) pasted.hidden = true;

  var reader = lifted ? '' : (isFull ? full : ext).dataset.reader;
  // nothing is fetched before a press: with preload="metadata" the browser pulled the whole mp3
  // (a full reading is tens of MB) on every visit. The length shown meanwhile is the card's.
  var audio = new Audio();
  audio.preload = 'none';
  audio.src = src;
  var total = lifted ? (function() {
    var d = pasted.querySelector('.kg-audio-duration'), v = d ? parseFloat(d.textContent) : NaN;
    return isFinite(v) && v > 0 ? v : NaN;
  })() : storedLength(isFull ? full : ext);
  function length() { return isFinite(audio.duration) && audio.duration > 0 ? audio.duration : total; }
  var pending = null;                                  // a seek made before the file was opened

  var btn = box.querySelector('.ecoute-play');
  var track = box.querySelector('.ecoute-track');
  var fill = box.querySelector('.ecoute-fill');
  var meta = box.querySelector('.ecoute-meta');
  var note = box.querySelector('.ecoute-note');
  var label = isFull ? 'Écouter l’histoire' : 'Écouter l’extrait';
  btn.setAttribute('aria-label', label);
  if (!isFull) { note.hidden = false; box.classList.add('is-extrait'); }

  function paintMeta() {
    var who = reader ? 'Lu par ' + reader + ' · ' : '';
    var kind = isFull ? '' : 'Extrait · ';
    var time = audio.currentTime > 0 ? fmt(audio.currentTime) + ' / ' + fmt(length()) : fmt(length());
    meta.textContent = who + kind + (isFinite(length()) ? time : '');
  }
  function paintProgress() {
    var p = pending !== null ? pending : (length() ? audio.currentTime / length() : 0);
    fill.style.transform = 'scaleX(' + p + ')';
    track.setAttribute('aria-valuenow', Math.round(p * 100));
    track.setAttribute('aria-valuetext', fmt(p * length()) + ' sur ' + fmt(length()));
  }

  audio.addEventListener('loadedmetadata', function() {
    if (pending !== null) { audio.currentTime = pending * audio.duration; pending = null; }
    paintMeta();
  });
  audio.addEventListener('timeupdate', function() {
    paintMeta(); paintProgress();
    // most of the full reading heard: the story counts as read (readMarks.js); the extract doesn't
    if (isFull && audio.duration && audio.currentTime / audio.duration >= 0.85) markRead(location.pathname.replace(/^\/|\/$/g, ''));
  });
  audio.addEventListener('play', function() { box.classList.add('is-playing'); btn.setAttribute('aria-label', 'Pause'); });
  audio.addEventListener('pause', function() { box.classList.remove('is-playing'); btn.setAttribute('aria-label', label); });
  audio.addEventListener('ended', function() { audio.currentTime = 0; paintProgress(); });

  btn.addEventListener('click', function() { if (audio.paused) audio.play(); else audio.pause(); });

  function seek(clientX) {
    var r = track.getBoundingClientRect();
    var p = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    if (audio.duration) audio.currentTime = p * audio.duration;
    else pending = p;                                  // applied once the file opens
    paintProgress();
  }
  var dragging = false;
  track.addEventListener('pointerdown', function(e) { dragging = true; track.setPointerCapture(e.pointerId); seek(e.clientX); });
  track.addEventListener('pointermove', function(e) { if (dragging) seek(e.clientX); });
  track.addEventListener('pointerup', function() { dragging = false; });
  track.addEventListener('keydown', function(e) {
    if (e.key === ' ' || e.key === 'Enter') { btn.click(); e.preventDefault(); return; }
    if (!audio.duration) return;
    if (e.key === 'ArrowRight') { audio.currentTime = Math.min(audio.duration, audio.currentTime + 10); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { audio.currentTime = Math.max(0, audio.currentTime - 10); e.preventDefault(); }
  });

  paintMeta();
  box.hidden = false;
  window.dispatchEvent(new Event('herolayout'));      // the player moved the page: dither.js redraws the hero fade
}
