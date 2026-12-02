// Installable app + push notifications for new stories (ported from globule-v2).
// The service worker (assets/sw.js) shows the pushes; the notifications service (/notifications/api, a companion service outside this repo) stores the subscriptions and sends one per new post (Ghost webhook).
// Two quiet buttons in the footer: "Installer l'appli" (under the account links) and the notifications
// (under the socials); the feedback is one line of text under each (#pwa-install-hint, #pwa-notif-hint),
// never a pop-up.

var NOTIF_API = '/notifications';

function isIOS() { return /iP(hone|ad|od)/.test(navigator.userAgent); }
function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
function hint(id, text) {
  var el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
}

// ── install ──
var deferredPrompt = null;
window.addEventListener('beforeinstallprompt', function(e) { e.preventDefault(); deferredPrompt = e; });
window.addEventListener('appinstalled', function() {
  deferredPrompt = null;
  var btn = document.getElementById('pwa-install-btn');
  if (btn) btn.hidden = true;
});

function initInstall() {
  var btn = document.getElementById('pwa-install-btn');
  if (!btn) return;
  if (isStandalone()) { btn.hidden = true; return; }
  btn.addEventListener('click', function(e) {
    e.preventDefault();
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function(r) {
        deferredPrompt = null;
        if (r.outcome === 'accepted') hint('pwa-install-hint', 'C’est fait : l’appli s’installe.');
      }).catch(function() {});
      return;
    }
    if (isIOS()) hint('pwa-install-hint', 'Sur iPhone : touche Partager en bas de Safari, puis « Sur l’écran d’accueil ».');
    else if (/Android/.test(navigator.userAgent)) hint('pwa-install-hint', 'Sur Android : ouvre le menu ⋮ du navigateur, puis « Installer l’application ».');
    else hint('pwa-install-hint', 'Dans le menu de ton navigateur : « Installer » ou « Ajouter à l’écran d’accueil ».');
  });
}

// ── push ──
function urlBase64ToUint8Array(s) {
  var padding = '='.repeat((4 - s.length % 4) % 4);
  var raw = atob((s + padding).replace(/-/g, '+').replace(/_/g, '/'));
  var arr = new Uint8Array(raw.length);
  for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function subscribe() {
  return fetch(NOTIF_API + '/api/vapid-public')
    .then(function(r) { if (!r.ok) throw new Error('service'); return r.json(); })
    .then(function(k) {
      return navigator.serviceWorker.ready.then(function(reg) {
        return reg.pushManager.getSubscription().then(function(sub) {
          return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(k.publicKey) });
        });
      });
    })
    .then(function(sub) {
      return fetch(NOTIF_API + '/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
    })
    .then(function(r) { return r.ok; })
    .catch(function() { return false; });
}

function initNotifications() {
  var btn = document.getElementById('pwa-notif-btn');
  if (!btn) return;
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var label = btn.querySelector('span') || btn;
  var on = function() { label.textContent = 'Notifications activées'; btn.setAttribute('aria-pressed', 'true'); };
  if (supported && Notification.permission === 'granted') subscribe().then(function(ok) { if (ok) on(); });   // keeps the server's list fresh

  btn.addEventListener('click', function(e) {
    e.preventDefault();
    if (isIOS() && !isStandalone()) { hint('pwa-notif-hint', 'Sur iPhone, les notifications passent par l’appli : installe-la d’abord (Partager → « Sur l’écran d’accueil »), puis active-les depuis l’appli.'); return; }
    if (!supported) { hint('pwa-notif-hint', 'Ton navigateur ne gère pas les notifications.'); return; }
    if (Notification.permission === 'denied') { hint('pwa-notif-hint', 'Les notifications sont bloquées pour ce site : tu peux les réactiver dans les réglages de ton navigateur (le cadenas à côté de l’adresse).'); return; }
    Notification.requestPermission().then(function(p) {
      if (p !== 'granted') { hint('pwa-notif-hint', 'Pas de notifications, pas de souci.'); return; }
      subscribe().then(function(ok) {
        if (ok) { on(); hint('pwa-notif-hint', 'Tu recevras une notification à chaque nouvelle histoire. Rien d’autre.'); }
        else hint('pwa-notif-hint', 'L’inscription n’a pas marché, réessaie dans un instant ?');
      });
    });
  });
}

export default function pwa() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/assets/sw.js').catch(function() {});
  initInstall();
  initNotifications();
}
