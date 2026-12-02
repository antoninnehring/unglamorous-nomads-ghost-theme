// Comments (post.hbs): Ghost's comments app is a big script that builds its iframe where its
// <script> tag sits. The tag waits in a <template> and is put back, as a live script, once the
// section is within ~800px of the screen, so readers who never reach the end never pay for it.
export default function lazyComments() {
  var tpl = document.querySelector('template.gh-comments-later');
  if (!tpl) return;
  function load() {
    var frag = tpl.content.cloneNode(true);
    // scripts cloned from a template never run: each one is rebuilt with the same attributes
    frag.querySelectorAll('script').forEach(function(old) {
      var s = document.createElement('script');
      Array.prototype.forEach.call(old.attributes, function(a) { s.setAttribute(a.name, a.value); });
      s.text = old.text;
      old.replaceWith(s);
    });
    tpl.replaceWith(frag);
  }
  if (!('IntersectionObserver' in window) || location.hash.indexOf('#ghost-comments') === 0) { load(); return; }
  var io = new IntersectionObserver(function(entries) {
    if (entries[0].isIntersecting) { io.disconnect(); load(); }
  }, { rootMargin: '800px 0px' });
  io.observe(tpl.parentElement);
}
