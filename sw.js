/* Homestead's alert helper. Alerts arrive empty; this asks Homestead what's new with the
   device's own sign-in key, then shows it. Nothing private is stored in this file. */
function db() {
  return new Promise(function (res, rej) {
    var r = indexedDB.open('homestead', 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
    r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
  });
}
function get(k) { return db().then(function (d) { return new Promise(function (res) { var q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(undefined); }; }); }); }
function put(k, v) { return db().then(function (d) { return new Promise(function (res) { var tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = res; }); }); }

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  e.waitUntil((async function () {
    var items = [];
    try {
      var cfg = await get('cfg'), since = (await get('since')) || 0;
      if (cfg && cfg.key) {
        var r = await fetch(cfg.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: 'pushInbox', args: [since], k: cfg.key }), redirect: 'follow' });
        var j = await r.json();
        if (j && j.ok && Array.isArray(j.result)) items = j.result;
        if (items.length) await put('since', items[items.length - 1].at);
      }
    } catch (err) {}
    if (!items.length) items = [{ id: 'homestead', title: 'Homestead', body: 'Something new is waiting for you.', open: '' }];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      await self.registration.showNotification(it.title || 'Homestead', { body: it.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: it.id || 'homestead', data: { open: it.open || '' } });
    }
  })());
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var open = (e.notification.data && e.notification.data.open) || '';
  var url = self.registration.scope + (open ? '#open=' + encodeURIComponent(open) : '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (ws) {
    for (var i = 0; i < ws.length; i++) { if ('focus' in ws[i]) { if (open) ws[i].postMessage({ open: open }); return ws[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
