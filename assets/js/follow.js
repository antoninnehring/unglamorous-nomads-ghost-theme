// « Suivre <auteur> » (partials/follow-author.hbs, server: a companion tool outside this repo). the designer, 29/10/2026.
// A member: the button reads the follows once (GET /notifications/api/follow) and switches them (POST { author, on }).
// A visitor: the email goes to the server; a new address follows at once and comes back signed in (?suivi=<author>);
// an address we know gets Ghost's own sign-in email (the form is a Ghost signin form), and the follow is remembered
// here so it's done when the reader comes back signed in, on whatever page the link opens.

var API = '/notifications/api/follow';
var KEY = 'unglam-follow';

function post(body) {
    return fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function(r) { return r.ok ? r.json() : null; });
}
function show(following) {
    document.querySelectorAll('[data-follow]').forEach(function(box) {
        var on = following.indexOf(box.dataset.follow) !== -1;
        box.classList.toggle('is-following', on);
        var b = box.querySelector('[data-follow-toggle]');
        if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}
function track(name) { if (window.umami && window.umami.track) window.umami.track(name); }

function forMember(boxes) {
    var pending = null;
    try { pending = localStorage.getItem(KEY); localStorage.removeItem(KEY); } catch (e) {}
    var start = pending ? post({ author: pending, on: true }).then(function(d) { if (d) track('follow_after_signin'); return d; })
        : fetch(API, { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.json() : null; });
    start.then(function(d) { if (d && d.following) show(d.following); });
    boxes.forEach(function(box) {
        var b = box.querySelector('[data-follow-toggle]');
        if (!b) return;
        b.addEventListener('click', function() {
            var on = !box.classList.contains('is-following');
            b.disabled = true;
            post({ author: box.dataset.follow, on: on }).then(function(d) {
                b.disabled = false;
                if (d && d.following) { show(d.following); track(on ? 'follow' : 'unfollow'); }
            }).catch(function() { b.disabled = false; });
        });
    });
}

function forVisitor() {
    document.addEventListener('submit', function(e) {
        var form = e.target;
        if (!form.matches || !form.matches('form[data-follow-form]') || form.dataset.fallback === '1') return;
        e.preventDefault(); e.stopImmediatePropagation();
        var box = form.closest('[data-follow]');
        var email = (form.querySelector('[data-members-email]') || {}).value || '';
        if (!/^\S+@\S+\.\S+$/.test(email)) { form.classList.add('error'); return; }
        form.classList.remove('error'); form.classList.add('loading');
        var fallback = function() {                       // Ghost's sign-in email; the follow waits for the return
            try { localStorage.setItem(KEY, box.dataset.follow); } catch (err) {}
            form.classList.remove('loading');
            form.dataset.fallback = '1';
            if (form.requestSubmit) form.requestSubmit(); else form.submit();
        };
        post({ author: box.dataset.follow, email: email, website: (form.querySelector('.lp-hp') || {}).value || '', from: location.pathname })
            .then(function(d) {
                if (d && d.mode === 'instant' && d.url) { track('follow_instant'); location.href = d.url; }
                else fallback();
            })
            .catch(fallback);
    }, true);
}

export default function follow() {
    var boxes = document.querySelectorAll('[data-follow]');
    var member = document.body.hasAttribute('data-member');
    var params = new URLSearchParams(location.search);
    var just = params.get('suivi');
    if (just) {                                           // back from the instant follow: say it, then tidy the address
        document.body.classList.add('fa-just');
        params.delete('suivi');
        var q = params.toString();
        history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
    }
    var pending = null;
    try { pending = localStorage.getItem(KEY); } catch (e) {}
    if (member && (boxes.length || pending)) forMember(boxes);
    else if (boxes.length) forVisitor();
}
