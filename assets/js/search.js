// Search, our own (18/10/2026) instead of Ghost's sodo-search: the audio extracts are left out (they doubled every
// story), each result says what it is (brève and its mood, audio, essai, guide, livre), and every page loads 85 KB less.
// Opens from Ghost's {{search}} button ([data-ghost-search]) and the « / » key. The index comes from the Content API
// (the public key Portal already carries), fetched once, on the first opening.

const KINDS = { podcast: 'audio', essais: 'essai', guides: 'guide', livres: 'livre' };
const MOODS = ['dangoisse', 'de-coeur', 'de-rencontres', 'de-toilettes'];

const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'");
const esc = (s) => (s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function kindOf(post) {
    const slugs = (post.tags || []).map((t) => t.slug);
    for (const s of slugs) if (KINDS[s]) return KINDS[s];
    if (slugs.includes('breves')) {
        const mood = (post.tags || []).find((t) => MOODS.includes(t.slug));
        return mood ? 'brève ' + mood.name.toLowerCase() : 'brève';
    }
    return '';
}

export default function search() {
    const triggers = document.querySelectorAll('[data-ghost-search]');
    const portal = document.querySelector('script[data-key][data-api]');
    if (!triggers.length || !portal) return;
    const KEY = portal.dataset.key;
    const API = portal.dataset.api.replace(/\/?$/, '/');

    let index = null, loading = null, box, input, list, results = [], sel = -1, lastFocus = null;

    async function load() {
        if (index) return index;
        if (!loading) loading = (async () => {
            const out = [];
            for (let page = 1; page < 20; page++) {
                const url = API + 'posts/?key=' + KEY + '&limit=100&page=' + page +
                    '&fields=title,url,custom_excerpt,excerpt,visibility,published_at&include=tags' +
                    '&filter=' + encodeURIComponent('tag:-hash-extrait+tag:-hash-hidden');
                const res = await fetch(url);
                if (!res.ok) break;
                const data = await res.json();
                for (const p of data.posts) {
                    out.push({
                        title: p.title, url: p.url, kind: kindOf(p), locked: p.visibility === 'paid',
                        text: p.custom_excerpt || p.excerpt || '', date: p.published_at,
                        nt: norm(p.title), nx: norm(p.custom_excerpt || p.excerpt || ''),
                    });
                }
                if (!data.meta || !data.meta.pagination || !data.meta.pagination.next) break;
            }
            index = out;
            return out;
        })();
        return loading;
    }

    function build() {
        box = document.createElement('div');
        box.className = 'un-search';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', 'Rechercher');
        box.hidden = true;
        box.innerHTML =
            '<div class="un-search-panel">' +
            '<div class="un-search-bar">' +
            '<input class="un-search-input" type="search" placeholder="Un pays, une galère, un titre…" autocomplete="off" spellcheck="false" aria-label="Rechercher une histoire">' +
            '<button class="un-search-close" type="button" aria-label="Fermer">Fermer</button>' +
            '</div>' +
            '<ol class="un-search-list" role="listbox"></ol>' +
            '</div>';
        document.body.appendChild(box);
        input = box.querySelector('.un-search-input');
        list = box.querySelector('.un-search-list');
        box.querySelector('.un-search-close').addEventListener('click', close);
        box.addEventListener('click', (e) => { if (e.target === box) close(); });
        input.addEventListener('input', () => render(input.value));
        input.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!results.length) return;
                sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
                mark();
            } else if (e.key === 'Enter' && results.length) {
                e.preventDefault();
                window.location.href = results[Math.max(sel, 0)].url;
            }
        });
    }

    function mark() {
        list.querySelectorAll('.un-search-item').forEach((li, i) => li.classList.toggle('is-sel', i === sel));
        const cur = list.children[sel];
        if (cur) cur.scrollIntoView({ block: 'nearest' });
    }

    function render(q) {
        const n = norm(q.trim());
        sel = -1;
        if (!index) { list.innerHTML = '<li class="un-search-note">Un instant…</li>'; return; }
        if (n.length < 2) { results = []; list.innerHTML = '<li class="un-search-note">Tape au moins deux lettres.</li>'; return; }
        const words = n.split(/\s+/).filter(Boolean);
        results = index
            .map((p) => {
                let score = 0;
                for (const w of words) {
                    if (p.nt.startsWith(w)) score += 6;
                    else if (p.nt.includes(w)) score += 4;
                    else if (p.nx.includes(w)) score += 1;
                    else return null;                     // every word must match somewhere
                }
                if (p.kind === 'audio') score -= 0.5;      // a story before its own reading when both match
                return { p, score };
            })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score || (b.p.date || '').localeCompare(a.p.date || ''))
            .slice(0, 20)
            .map((r) => r.p);
        if (!results.length) { list.innerHTML = '<li class="un-search-note">Rien trouvé. Essaie un autre mot.</li>'; return; }
        list.innerHTML = results.map((p) =>
            '<li class="un-search-item" role="option"><a href="' + esc(p.url) + '">' +
            '<span class="un-search-kind">' + esc(p.kind) + (p.locked ? ' · club' : '') + '</span>' +
            '<span class="un-search-title">' + esc(p.title) + '</span>' +
            (p.text ? '<span class="un-search-text">' + esc(p.text.slice(0, 140)) + (p.text.length > 140 ? '…' : '') + '</span>' : '') +
            '</a></li>').join('');
    }

    async function open(e) {
        if (e) e.preventDefault();
        if (!box) build();
        lastFocus = document.activeElement;
        box.hidden = false;
        document.documentElement.classList.add('un-search-open');
        input.value = '';
        render('');
        input.focus();
        if (window.umami && window.umami.track) window.umami.track('search_open');
        await load().catch(() => null);
        render(input.value);
    }

    function close() {
        if (!box || box.hidden) return;
        box.hidden = true;
        document.documentElement.classList.remove('un-search-open');
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    triggers.forEach((t) => t.addEventListener('click', open));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '') || (e.target && e.target.isContentEditable);
        if (e.key === '/' && !typing && (!box || box.hidden)) open(e);
    });
}
