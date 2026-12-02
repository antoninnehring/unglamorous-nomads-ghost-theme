// What else readers do, counted in Umami (signups: signupTracking.js; shares and claps: social.js;
// reading list: readlist.js; Kindle: ereader.js; /contribuer/: contribuer.js). Each event carries
// { placement, page_type } plus what was clicked:
//   <data-track> on a link           — e.g. trial_open (the 31-day trial), book_push_click (the author's book)
//   promo_card_click { to }          — a header card pasted in a post (the editor's book / offer snackbar)
//   file_download { file }           — EPUB / PDF / file cards
//   outbound { host }                — a link leaving the site (Amazon, Instagram…)
//   audio_play { kind }              — first play of an audio on the page (ecouter, extrait, podcast)
import track from './track';
import { placement, pageType } from './signupTracking';

function report(name, el, extra) {
  var data = { placement: placement(el), page_type: pageType() };
  for (var k in extra) data[k] = extra[k];
  track(name, data);
}

var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
function bare(h) { return h.replace(/^www\./, ''); }
function same(host) {               // the site itself, with or without www (and the local preview)
  return bare(host) === bare(location.hostname) || (LOCAL.test(host) && LOCAL.test(location.hostname));
}

export default function actionTracking() {
  document.addEventListener('click', function(e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (a.dataset.track) return report(a.dataset.track, a, { to: url.pathname });
    if (a.closest('.kg-header-card')) return report('promo_card_click', a, { to: url.pathname });
    if (a.hasAttribute('download') || a.closest('.kg-file-card') || /\.(epub|pdf|mobi|zip)$/i.test(url.pathname)) {
      return report('file_download', a, { file: url.pathname.split('/').pop() });
    }
    if (/^https?:$/.test(url.protocol) && !same(url.hostname)) report('outbound', a, { host: url.hostname });
  }, true);

  // media events don't bubble, but they do pass through the capture phase
  var played = new WeakSet();
  document.addEventListener('play', function(e) {
    var media = e.target;
    if (!(media instanceof HTMLMediaElement) || played.has(media)) return;
    played.add(media);
    var kind = media.closest('.ecoute') ? 'ecouter' : media.closest('.kg-audio-card') ? 'audio_card' : /extrait/i.test(media.currentSrc) ? 'extrait' : 'podcast';
    report('audio_play', media, { kind: kind, item_id: location.pathname });
  }, true);
}
