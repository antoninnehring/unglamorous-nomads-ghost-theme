// Book pages (post.hbs › .bk-choice, the editor 07/10/2026): subscribe, or buy this book alone.
// The « buy alone » option is not written in the theme: it is the Stripe payment link pasted in the post
// (a button to buy.stripe.com). Its button is lifted into the choice block at the top — and repeated at the
// paywall, where the wish to read on is strongest — with its own label, the price shown « · 0,80 € ».
// If the buy price is within 5 cents of the monthly price, the block says so (« Pour un centime de plus… »).
// Explorers (.bk-epub): the EPUB file card of the post becomes a « Télécharger l'EPUB » button.
function money(s) {
  var m = /(\d+)(?:[,.](\d{1,2}))?\s*€/.exec(s || '');
  return m ? parseFloat(m[1] + '.' + (m[2] || '0')) : NaN;
}

export default function bookChoice() {
  var choice = document.querySelector('.bk-choice');
  var epub = document.querySelector('.bk-epub');
  var content = document.querySelector('.gh-content');
  if (!content || (!choice && !epub)) return;

  if (epub) {
    var file = content.querySelector('.kg-file-card a[href]');
    if (file) { epub.href = file.href; epub.setAttribute('download', ''); epub.hidden = false; }
    return;
  }

  var link = content.querySelector('a[href*="buy.stripe.com"]');
  if (!link) return;
  var label = (link.textContent || '').trim().replace(/\s*\(([^)]*€[^)]*)\)\s*$/, ' · $1');
  var buy = choice.querySelector('.bk-buy');
  buy.href = link.href;
  buy.textContent = label || 'Acheter ce livre';
  if (buy.dataset.meta) {                  // « EPUB · 12 juil. 2026 », small, under the label
    var meta = document.createElement('small');
    meta.className = 'bk-buy-meta';
    meta.textContent = buy.dataset.meta;
    buy.appendChild(meta);
  }
  buy.hidden = false;
  var or = choice.querySelector('.bk-or'); if (or) or.hidden = false;
  // the pasted button is now redundant (and sat under the paywall's fade, where nobody saw it)
  var card = link.closest('.kg-button-card, .kg-card, p');
  if (card && card.parentNode === content) card.remove();

  var note = choice.querySelector('.bk-choice-note');
  var monthly = note ? parseInt(note.dataset.monthly, 10) / 100 : NaN;
  var unit = money(label);
  if (isFinite(monthly) && isFinite(unit) && monthly - unit >= 0 && monthly - unit <= 0.05) {
    choice.querySelector('.bk-penny').hidden = false;
  }

  // the same choice at the paywall, next to the club
  var pw = document.querySelector('.pw-actions');
  if (pw && !pw.querySelector('.pw-buy')) {
    var b = buy.cloneNode(true);
    b.classList.add('pw-buy');
    pw.appendChild(b);
  }
}
