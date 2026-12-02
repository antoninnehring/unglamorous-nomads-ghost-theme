// Club Explorateur CTA: the numbers rise and count up the first time they come into view.

export default function explorateur() {
  var list = document.querySelector('.xp-numbers');
  if (!list || !('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var nums = list.querySelectorAll('.xp-num[data-to]');
  list.classList.add('is-waiting');
  nums.forEach(function(n) { n.textContent = '0'; });

  function count(el, delay) {
    var to = +el.dataset.to, start = null, dur = 1200 + Math.min(to, 150) * 4;
    setTimeout(function() {
      requestAnimationFrame(function step(t) {
        if (start === null) start = t;
        var p = Math.min(1, (t - start) / dur);
        p = 1 - Math.pow(1 - p, 3);              // ease-out
        el.textContent = Math.round(to * p);
        if (p < 1) requestAnimationFrame(step);
      });
    }, delay);
  }

  var io = new IntersectionObserver(function(entries) {
    if (!entries[0].isIntersecting) return;
    io.disconnect();
    list.classList.remove('is-waiting');
    nums.forEach(function(n, i) { count(n, i * 80); });
  }, { threshold: 0.35 });
  io.observe(list);
}
