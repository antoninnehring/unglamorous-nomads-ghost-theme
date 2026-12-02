// Free members: how many stories they have really read (readMarks.js: reached the end, with time spent
// on it), in this browser. The end-of-story club card (partials/newsletter-cta.hbs) then says how many —
// "Déjà 7 histoires lues", above "Envie de tout lire ?" — once there are a few to count.
import { readStories } from './readMarks';
import track from './track';

var FROM = 3;          // below that, the plain eyebrow reads better than "Déjà 2 histoires lues"

export default function readsCount() {
  if (!document.body.dataset.member) return;
  var n = Object.keys(readStories()).length;
  var count = document.querySelector('[data-reads-count]');
  function paint() { if (count && n >= FROM) count.textContent = 'Tu as déjà lu ' + n + ' histoires'; }
  paint();
  document.addEventListener('story:read', function() { n++; paint(); });   // finished here, the card below says so
  var btn = document.querySelector('[data-nudge]');
  if (btn) btn.addEventListener('click', function() {
    track('club_nudge_click', { reads: n });
  });
}
