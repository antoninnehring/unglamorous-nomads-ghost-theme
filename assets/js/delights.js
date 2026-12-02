// Two small delights (the designer, 18/10/2026 — « don't make it over the top »):
//  - randomBreve: the die next to « Cette semaine » opens a brève at random (a short roll first)
//  - nextBreve:   an orange line on /breves/ counts down to Tuesday's brève (sent Tuesdays 04:00 UTC: 6 h in Paris in summer, 5 h in winter — the line never states the hour)
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function randomBreve() {
    document.querySelectorAll('[data-random-breve]').forEach((el) => {
        const urls = (el.getAttribute('data-urls') || '').split(/\s+/).filter(Boolean);
        if (!urls.length) return;
        el.addEventListener('click', (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;           // a new tab keeps the plain link (/breves/)
            e.preventDefault();
            const url = urls[Math.floor(Math.random() * urls.length)];
            if (window.umami && window.umami.track) window.umami.track('random_breve');
            if (calm()) { window.location.href = url; return; }
            el.classList.add('is-rolling');
            setTimeout(() => { window.location.href = url; }, 420);
        });
    });
}

function nextBreve() {
    const el = document.querySelector('[data-next-breve]');
    if (!el) return;
    const big = el.querySelector('.nb-when');
    function next(now) {
        const d = new Date(now);
        d.setUTCHours(4, 0, 0, 0);
        const add = (2 - d.getUTCDay() + 7) % 7;                      // 2 = Tuesday
        d.setUTCDate(d.getUTCDate() + add);
        if (d <= now) d.setUTCDate(d.getUTCDate() + 7);
        return d;
    }
    function tick() {
        const now = new Date();
        const tue = now.getUTCDay() === 2 && now.getUTCHours() >= 4 && now.getUTCHours() < 16;   // the morning it lands
        if (tue) { big.textContent = 'ce matin'; el.classList.add('is-today'); return; }
        const ms = next(now) - now;
        const m = Math.floor(ms / 60000), h = Math.floor(m / 60), j = Math.floor(h / 24);
        big.textContent = 'dans ' + (j > 0 ? j + ' j ' + (h % 24) + ' h' : h > 0 ? h + ' h ' + String(m % 60).padStart(2, '0') : Math.max(1, m) + ' min');
    }
    tick();
    setInterval(tick, 60000);
    el.hidden = false;
}

export default function delights() {
    randomBreve();
    nextBreve();
}
