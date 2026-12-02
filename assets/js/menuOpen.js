// Phone menu: a real button that says whether the menu is open, closes on Escape
// and when a link in it is followed.
export default function menuOpen() {
    const burger = document.querySelector('.gh-burger');
    if (!burger) return;
    const set = function (open) {
        document.body.classList.toggle('gh-head-open', open);
        burger.setAttribute('aria-expanded', String(open));
        burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    };
    burger.addEventListener('click', function () {
        set(!document.body.classList.contains('gh-head-open'));
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && document.body.classList.contains('gh-head-open')) { set(false); burger.focus(); }
    });
    document.querySelectorAll('.gh-head-menu a').forEach(function (a) {
        a.addEventListener('click', function () { set(false); });
    });
}
