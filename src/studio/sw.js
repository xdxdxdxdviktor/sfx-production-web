/* SFX Studio service worker: phone notifications only (no offline caching, so the Studio is always fresh). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try{ d = e.data ? e.data.json() : {}; }catch(err){ d = {body: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(d.title || 'SFX Studio', {
    body: d.body || '', tag: d.tag || 'sfx', renotify: true,
    icon: new URL('../assets/img/icon-192.png', self.registration.scope).href,
    badge: new URL('../assets/img/icon-192.png', self.registration.scope).href,
    vibrate: [80, 40, 80], data: {url: new URL(d.url || './#/prehled', self.registration.scope).href}
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(list => {
    for(const c of list){ if(c.url.startsWith(self.registration.scope)){ c.focus(); return c.navigate(url); } }
    return self.clients.openWindow(url);
  }));
});
