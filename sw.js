// Sert l'app depuis le téléphone, puis la met à jour en arrière-plan pour l'ouverture suivante.
const CACHE = 'cave-v4';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'stockage.js', 'photos.js', 'garde.js', 'appellations.js',
  'polices/figtree.woff2', 'polices/newsreader.woff2',
  'images/rouge-1.jpg', 'images/rouge-2.jpg', 'images/rouge-3.jpg', 'images/blanc-1.jpg', 'images/rose-1.jpg',
  'images/effervescent-1.jpg', 'images/liquoreux-1.jpg', 'images/cave.jpg', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Le domaine peut héberger d'autres apps : on ne supprime que nos anciens caches.
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((n) => n.startsWith('cave-v') && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const garde = await c.match(e.request, { ignoreSearch: true });
    const reseau = fetch(e.request, { cache: 'no-cache' }).then((r) => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    });
    if (!garde) return reseau;
    e.waitUntil(reseau.catch(() => {}));
    return garde;
  }));
});
