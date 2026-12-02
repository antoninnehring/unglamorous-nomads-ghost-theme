// Dark/Light theme: follows the visitor's local time (dark 20:00–07:00).
// The toggle overrides it until the next switch time, then the clock takes over again.
// First paint is handled inline in default.hbs with the same rule.

var DARK_FROM = 20, DARK_UNTIL = 7;

function autoTheme(d) {
  var h = d.getHours();
  return (h >= DARK_FROM || h < DARK_UNTIL) ? 'dark' : 'light';
}

// next 07:00 or 20:00, whichever comes first
function nextSwitch(d) {
  var n = new Date(d);
  n.setMinutes(0, 0, 0);
  var h = d.getHours();
  if (h < DARK_UNTIL) n.setHours(DARK_UNTIL);
  else if (h < DARK_FROM) n.setHours(DARK_FROM);
  else { n.setDate(n.getDate() + 1); n.setHours(DARK_UNTIL); }
  return n;
}

function apply(theme) {
  var html = document.documentElement;
  if (theme === 'dark') html.setAttribute('data-theme', 'dark');
  else html.removeAttribute('data-theme');
}

function overridden() {
  try { return +localStorage.getItem('themeUntil') > Date.now(); } catch (e) { return false; }
}

export default function themeToggle() {
  // switch live when the clock crosses 07:00 / 20:00 with the page open
  (function schedule() {
    var now = new Date();
    setTimeout(function() {
      if (!overridden()) apply(autoTheme(new Date()));
      schedule();
    }, nextSwitch(now) - now + 1000);
  })();

  var btn = document.getElementById('theme-toggle');
  if (!btn) return;

  btn.addEventListener('click', function() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      localStorage.setItem('theme', next);
      localStorage.setItem('themeUntil', String(+nextSwitch(new Date())));
    } catch (e) {}
  });
}
