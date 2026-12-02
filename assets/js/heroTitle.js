// Article hero title: as big as it can be. post.hbs fits it inline right after the title, before the
// first paint (window.unFitTitle: the largest size, up to 180px, where no word spills past the
// title's width and the whole title stays within a height budget). Here it is refitted once the
// web fonts are in and on width changes, and dither.js is told the layout moved.
export default function heroTitle() {
  var t = document.querySelector('.gh-post-hero .gh-title');
  if (!t || !window.unFitTitle) return;
  function fit() {
    window.unFitTitle(t);
    window.dispatchEvent(new Event('herolayout'));      // dither.js redraws the fade from the new layout
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  var timer, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;              // phones fire resize on scroll (URL bar)
    lastW = window.innerWidth; clearTimeout(timer); timer = setTimeout(fit, 150);
  });
}
