// A new touriste lands back on THEIR story, unlocked, on any device — no thank-you page (the editor's urgent task 18/10;
// the designer, 22/10/2026). Ghost does the remembering: the email link carries the page the reader signed up from (r=),
// and with no welcome page on the free tier Ghost sends them back there with ?action=signup&success=true.
//  - on a story: default.hbs turns that into ?bienvenue=1 before Portal can show its own toast; here we show the
//    floating welcome card;
//  - on the On embarque page: see landingStory below.
function welcomeCard() {
    var card = document.createElement('aside');
    card.className = 'welcome-aboard';
    card.setAttribute('role', 'status');
    card.innerHTML =
        '<span class="wa-stamp" aria-hidden="true"><svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M108.9 74.1 Q108.8 80.7 104.2 85.1 L84.8 104.0 Q80.2 108.4 73.7 108.3 L46.3 107.9 Q39.9 107.8 35.0 103.4 L14.5 84.4 Q9.6 79.9 9.8 73.4 L10.7 45.4 Q10.9 38.8 15.5 34.5 L35.2 16.0 Q39.9 11.6 46.4 11.5 L74.1 10.8 Q80.6 10.6 85.2 15.3 L104.6 34.9 Q109.1 39.6 109.1 46.1 Z"/>' +
        '<rect x="37" y="43" width="46" height="34" rx="4"/><path d="M38.5 46 L60 62 L81.5 46"/></svg></span>' +
        '<span class="wa-text"><span class="wa-title">Bienvenue à bord&nbsp;!</span>' +
        '<span class="wa-lead">Te voilà touriste&nbsp;: la suite de cette histoire est à toi, et une nouvelle t’attend chaque mardi matin.</span></span>' +
        '<button type="button" class="wa-close" aria-label="Fermer">×</button>';
    document.body.appendChild(card);
    requestAnimationFrame(function() { requestAnimationFrame(function() { card.classList.add('is-in'); }); });
    var close = function() { card.classList.remove('is-in'); setTimeout(function() { card.remove(); }, 500); };
    card.querySelector('.wa-close').addEventListener('click', close);
    setTimeout(close, 14000);
}

// a story named in a link: its slug, or a full address of this site (the editor may paste either) — else null
function slugOf(v) {
    if (!v) return null;
    v = String(v).trim();
    try {
        if (/^https?:/i.test(v)) v = new URL(v).pathname;   // any address: the story is checked to exist below
        var parts = v.split('/').filter(Boolean);
        var slug = decodeURIComponent(parts[parts.length - 1] || '').toLowerCase();
        return /^[a-z0-9-]+$/.test(slug) ? slug : null;
    } catch (e) { return null; }
}

// a campaign page whose form is Ghost's Signup card (in the page's content): the story card goes just above it
function placeGift(card) {
    var signup = card && document.querySelector('.lp-hero-text .kg-signup-card');
    if (signup) signup.parentNode.insertBefore(card, signup);
}

// On embarque: which story the reader wants the end of — ?histoire= (from an ad or any link: wins), else the story
// they came from on this site, else none: no card, and the reader lands on the latest brève (the designer, 3/11/2026). The page's
// address then carries ?histoire=<slug>: Ghost puts that address in the signup email's link, so after the click the
// page forwards to the story (custom-embarquement.hbs), on any device. The card « Ton histoire à finir » shows it.
function landingStory(params) {
    var slug = slugOf(params.get('histoire'));
    if (!slug && !params.get('histoire')) {
        try {
            var r = document.referrer && new URL(document.referrer);
            var parts = r && r.origin === location.origin ? r.pathname.split('/').filter(Boolean) : [];
            if (parts.length === 1 && parts[0] !== location.pathname.split('/').filter(Boolean)[0]) slug = slugOf(parts[0]);
        } catch (e) {}
    }
    var setAddress = function(value) {
        if (value) params.set('histoire', value); else params.delete('histoire');
        var q = params.toString();
        history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
    };
    if (!slug) { if (params.get('histoire')) setAddress(null); return; }   // a name we can't read: the campaign story
    setAddress(slug);
    fetchStory(slug)
        .then(function(post) {
            if (!post) { setAddress(null); return; }                      // no such story (typo): the campaign story
            var card = document.querySelector('.lp-gift');
            if (!card) {
                card = document.createElement('div');   // not a link: the story comes after the address
                card.className = 'lp-gift no-print';
                var after = document.querySelector('.lp-hero-text .lp-text, .lp-hero-text .lp-campaign-lead') || document.querySelector('.lp-title');
                if (!after) return;
                after.insertAdjacentElement('afterend', card);
            }
            placeGift(card);
            // big: the story's own share card (a companion tool outside this repo), the regular one if its finer copy isn't made yet
            card.innerHTML = '<span class="lp-gift-k">Ton histoire à finir</span><span class="lp-gift-card"><img width="1200" height="630" decoding="async" alt=""></span>';
            var img = card.querySelector('img');
            img.alt = post.title;
            img.onerror = function() { if (!img.dataset.f) { img.dataset.f = '1'; img.src = img.src.replace('-fine.jpg', '.jpg'); } };
            img.src = location.origin + '/content/images/og/posts/' + slug + '-fine.jpg';
        })
        .catch(function() {});
}

// a story the reader asked for, remembered on this device for the welcome page (the email may come back later)
function remember(slug) { try { localStorage.setItem('unglam-story', JSON.stringify({ s: slug, t: Date.now() })); } catch (e) {} }
function remembered() {
    try { var r = JSON.parse(localStorage.getItem('unglam-story') || 'null'); return r && Date.now() - r.t < 14 * 864e5 ? r.s : null; } catch (e) { return null; }
}
function contentApi() {
    var portal = document.querySelector('script[data-key][data-api]');
    return portal ? { base: portal.dataset.api.replace(/\/?$/, '/'), key: portal.dataset.key } : null;
}
function fetchStory(slug) {
    var c = contentApi();
    if (!c) return Promise.resolve(null);
    return fetch(c.base + 'posts/slug/' + slug + '/?key=' + c.key + '&fields=title,url,feature_image')
        .then(function(res) { return res.ok ? res.json() : null; })
        .then(function(d) { return d && d.posts && d.posts[0] || null; }).catch(function() { return null; });
}

// On embarque, instant boarding (a companion tool outside this repo): a new address gets an account and is signed in at once, landing on
// the full story with the welcome card; the « Bienvenue à bord » email follows. An address that already has an
// account (or any failure) goes the usual way: Ghost's own form sends its email link.
function instantBoarding() {
    document.addEventListener('submit', function(e) {
        var form = e.target;
        if (!form.matches || !form.matches('[data-landing] form[data-members-form="signup"]') || form.dataset.fallback === '1') return;
        e.preventDefault(); e.stopImmediatePropagation();
        var email = (form.querySelector('[data-members-email]') || {}).value || '';
        var hp = (form.querySelector('.lp-hp') || {}).value || '';
        var slug = new URLSearchParams(location.search).get('histoire') || '';
        if (slug) remember(slug);
        form.classList.add('loading');
        var fallback = function() {
            form.classList.remove('loading');
            form.dataset.fallback = '1';
            if (form.requestSubmit) form.requestSubmit(); else form.submit();
        };
        fetch('/notifications/api/embark', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: email, histoire: slug, website: hp, page: (document.querySelector('[data-campaign]') || {}).dataset ? document.querySelector('[data-campaign]').dataset.campaign : '' }) })
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(d) {
                if (d && d.mode === 'instant' && d.url) {
                    if (window.umami && window.umami.track) window.umami.track('embark_instant');
                    location.href = d.url;
                } else fallback();
            })
            .catch(fallback);
    }, true);
}

// the welcome page's « Premier trajet »: the reader's own story when we know it
function welcomeStub() {
    var stub = document.querySelector('[data-welcome-stub]');
    if (!stub) return;
    var own = slugOf(new URLSearchParams(location.search).get('histoire')) || remembered();
    // no story of the reader's own: the first story the editor links in the page's text (the editor, 29/10/2026), else the latest brève
    var picked = null;
    if (!own) {
        var a = Array.prototype.find.call(document.querySelectorAll('.wb-note-body a[href]'), function(l) {
            return l.host === location.host && slugOf(l.pathname);
        });
        picked = a && slugOf(a.pathname);
    }
    var slug = own || picked;
    if (!slug) return;
    fetchStory(slug).then(function(post) {
        if (!post) return;
        stub.href = post.url;
        var t = stub.querySelector('.wb-gift-title'); if (t) t.textContent = post.title;
        var b = stub.querySelector('.wb-gift-btn'); if (b && own) b.textContent = 'Reprendre ta lecture';
        var media = stub.querySelector('.wb-gift-media');
        if (post.feature_image && /\/content\/images\//.test(post.feature_image)) {
            if (!media) { media = document.createElement('span'); media.className = 'wb-gift-media'; stub.insertBefore(media, stub.firstChild); }
            media.innerHTML = '<img class="ds-photocard-img" alt="" src="' + post.feature_image.replace('/content/images/', '/content/images/size/w600/') + '">';
        } else if (media) media.remove();
    });
}

export default function signupReturn() {
    var params = new URLSearchParams(location.search);
    if (params.get('bienvenue') === '1') {
        params.delete('bienvenue');
        var q = params.toString();
        history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
        welcomeCard();
    }
    if (document.querySelector('[data-landing]')) {
        // Ghost's Signup card comes with an English placeholder (« jamie@example.com »): ours instead
        document.querySelectorAll('[data-landing] .kg-signup-card-input').forEach(function(i) { i.placeholder = 'adresse@email.com'; });
        placeGift(document.querySelector('.lp-gift')); landingStory(params); instantBoarding();
    }
    welcomeStub();
    // a signup started on a story (the paywall's button, a form): remember it for the welcome page
    if (document.body.classList.contains('post-template')) {
        document.addEventListener('click', function(e) {
            if (e.target.closest && e.target.closest('[data-portal^="signup"], a[href*="#/portal/signup"]')) remember(location.pathname.split('/').filter(Boolean).pop());
        }, true);
        document.addEventListener('submit', function(e) {
            if (e.target.matches && e.target.matches('form[data-members-form="signup"]')) remember(location.pathname.split('/').filter(Boolean).pop());
        }, true);
    }
}
