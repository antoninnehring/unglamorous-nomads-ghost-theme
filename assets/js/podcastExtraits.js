// Podcast lists (homepage extracts, /tag/podcast/): one shared player, play/pause per episode.
// On /tag/podcast/ a member also gets the player bar (.pc-player): previous / next, a seek bar,
// the current title, the next episode starting by itself, and the phone's lock-screen controls.

function clock(s) {
  if (!isFinite(s) || s < 0) return '0:00';
  s = Math.round(s);
  var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
}

export default function podcastExtraits() {
  var all = document.querySelectorAll('.hp-extrait');
  if (!all.length) return;

  var audio = new Audio();
  audio.preload = 'none';
  var current = null;
  var list = [];                                   // playable episodes, in page order

  var player = document.querySelector('.pc-player');
  var bar = player && {
    title: player.querySelector('.pc-player-title'),
    toggle: player.querySelector('.pc-player-toggle'),
    prev: player.querySelector('.pc-player-prev'),
    next: player.querySelector('.pc-player-next'),
    range: player.querySelector('.pc-player-range'),
    now: player.querySelector('.pc-player-now'),
    dur: player.querySelector('.pc-player-dur')
  };
  var seeking = false;

  function setState(ep, playing) {
    ep.classList.toggle('is-playing', playing);
    ep.querySelector('.hp-extrait-play').setAttribute('aria-label', playing ? 'Pause' : 'Écouter');
    if (player) {
      player.dataset.state = playing ? 'playing' : (current ? 'paused' : 'idle');
      bar.toggle.setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
    }
  }

  function titleOf(ep) {
    var a = ep.querySelector('.hp-extrait-title');
    return a ? a.textContent.trim() : '';
  }

  function load(ep) {
    if (current === ep) return;
    if (current) {
      setState(current, false);
      current.style.setProperty('--progress', '0');
    }
    current = ep;
    audio.src = ep.__src;
    if (player) {
      bar.title.textContent = titleOf(ep);
      bar.range.value = 0;
      bar.now.textContent = '0:00';
      bar.dur.textContent = ep.__dur ? clock(ep.__dur) : '0:00';
      bar.prev.disabled = list.indexOf(ep) <= 0;
      bar.next.disabled = list.indexOf(ep) >= list.length - 1;
    }
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: titleOf(ep), artist: 'The Unglamorous Nomads', album: 'Les brèves, à écouter' });
    }
  }

  function play(ep) { load(ep); audio.play(); }
  function step(d) {
    var i = list.indexOf(current) + d;
    if (i >= 0 && i < list.length) play(list[i]);
  }

  // the player bar drives the member list (the one below the hero), not the homepage extracts
  var scope = player ? document.querySelectorAll('.pc-episode-list .hp-extrait') : all;
  all.forEach(function(ep) {
    // The audio URL lives in the post's audio card, rendered inside a <template>
    var tpl = ep.querySelector('template');
    var source = tpl && tpl.content.querySelector('audio[src]');
    if (!source) {
      ep.hidden = true;
      return;
    }
    ep.__src = source.getAttribute('src');
    if (Array.prototype.indexOf.call(scope, ep) > -1) list.push(ep);

    // the length Ghost stored in the audio card (seconds). Never measured from the file: reading an
    // mp3's metadata made the browser download the whole extract (up to 2.8 MB each, 11 MB on /tag/podcast/)
    var dur = ep.querySelector('.hp-extrait-dur');
    var stored = tpl.content.querySelector('.kg-audio-duration');
    var secs = stored ? parseFloat(stored.textContent) : NaN;
    if (dur && isFinite(secs) && secs > 0) {
      ep.__dur = secs;
      dur.textContent = ' · ' + clock(secs);
    }

    ep.querySelector('.hp-extrait-play').addEventListener('click', function() {
      if (current === ep && !audio.paused) { audio.pause(); return; }
      play(ep);
    });
  });

  audio.addEventListener('play', function() { if (current) setState(current, true); });
  audio.addEventListener('pause', function() { if (current) setState(current, false); });
  audio.addEventListener('ended', function() {
    if (current) current.style.setProperty('--progress', '0');
    if (player) step(1);                            // members: the next episode starts by itself
  });
  audio.addEventListener('loadedmetadata', function() {
    if (player && isFinite(audio.duration)) bar.dur.textContent = clock(audio.duration);
  });
  audio.addEventListener('timeupdate', function() {
    if (!current || !audio.duration) return;
    var p = audio.currentTime / audio.duration;
    current.style.setProperty('--progress', String(p));
    if (player && !seeking) {
      bar.range.value = Math.round(p * 1000);
      bar.range.style.setProperty('--progress', (p * 100).toFixed(2) + '%');
      bar.now.textContent = clock(audio.currentTime);
    }
  });

  if (player) {
    bar.prev.disabled = true;
    bar.toggle.addEventListener('click', function() {
      if (!current) { if (list.length) play(list[0]); return; }   // nothing chosen yet: the latest
      if (audio.paused) audio.play(); else audio.pause();
    });
    bar.prev.addEventListener('click', function() {
      if (audio.currentTime > 5) { audio.currentTime = 0; return; }   // like any player: first back to the start
      step(-1);
    });
    bar.next.addEventListener('click', function() { if (current) step(1); else if (list.length) play(list[0]); });
    bar.range.addEventListener('input', function() {
      seeking = true;
      var p = bar.range.value / 1000;
      bar.range.style.setProperty('--progress', (p * 100).toFixed(2) + '%');
      if (audio.duration) bar.now.textContent = clock(p * audio.duration);
    });
    bar.range.addEventListener('change', function() {
      if (audio.duration) audio.currentTime = (bar.range.value / 1000) * audio.duration;
      seeking = false;
    });
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('previoustrack', function() { step(-1); });
      navigator.mediaSession.setActionHandler('nexttrack', function() { step(1); });
      navigator.mediaSession.setActionHandler('play', function() { audio.play(); });
      navigator.mediaSession.setActionHandler('pause', function() { audio.pause(); });
    }
  }
}
