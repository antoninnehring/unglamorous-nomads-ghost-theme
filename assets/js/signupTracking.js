// Which spot brings the signups? Every free signup form and every Ghost popup link to signup / the
// paid plans reports to Umami, with where it sits on the page:
//   signup_submit, signup_success   — inline email forms (Ghost flags the form "success")
//   signup_open, plans_open         — links that open Ghost's popup on signup / on the plans
// Each event carries { placement, page_type } — in Umami › Events, by event name, then by property.
import track from './track';
var PLACES = [
  ['.lp-hero', 'landing'],
  ['.gh-mid-cta', 'mid_card'],
  ['.pw', 'paywall'],
  ['.nl-cta', 'end_card'],
  ['.xp', 'club_card'],
  ['.hp-signup', 'home_signup'],
  ['.br-sub-form, .br-head', 'breves_hero'],
  ['.ecoute', 'audio_player'],
  ['.club-note', 'club_note'],
  ['.gh-article-info, .post-actions', 'post_actions'],
  ['.gh-readlist-page', 'reading_list'],
  ['.gh-head', 'header'],
  ['.gh-foot', 'footer']
];

export function placement(el) {
  for (var i = 0; i < PLACES.length; i++) if (el.closest(PLACES[i][0])) return PLACES[i][1];
  return 'other';
}
export function pageType() {
  var b = document.body.classList;
  return b.contains('home-template') ? 'home' : b.contains('post-template') ? 'post' : b.contains('page-template') ? 'page' : b.contains('tag-template') ? 'tag' : 'other';
}
function report(name, el) {
  track(name, { placement: placement(el), page_type: pageType() });
}

export default function signupTracking() {
  if (document.body.dataset.member) return;                       // members: nothing to sign up for
  document.querySelectorAll('form[data-members-form="signup"]').forEach(function(form) {
    form.addEventListener('submit', function() { report('signup_submit', form); });
    new MutationObserver(function(m, obs) {
      if (form.classList.contains('success')) { report('signup_success', form); obs.disconnect(); }
    }).observe(form, { attributes: true, attributeFilter: ['class'] });
  });
  document.addEventListener('click', function(e) {
    var a = e.target.closest && e.target.closest('a[data-portal], a[href*="#/portal"]');
    if (!a) return;
    var to = a.getAttribute('data-portal') || ((a.getAttribute('href') || '').split('#/portal')[1] || '').replace(/^\//, '');
    if (/^signup/.test(to) || to === '') report('signup_open', a);   // a bare #/portal opens signup for visitors
    else if (/plans/.test(to)) report('plans_open', a);
  }, true);
}
