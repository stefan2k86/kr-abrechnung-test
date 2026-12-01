// Service Worker: App-Shell + Bibliotheken offline verfügbar halten.
// Haupt- und Test-App teilen sich die Web-Adresse: eigener Cache-Name je Pfad
// (gleiche Regel wie in js/speicher.js).
const KENNUNG = /\/kr-abrechnung-test(\/|$)/.test(self.location.pathname) ? 'kr-abrechnung-test' : 'kr-abrechnung';
const CACHE = `${KENNUNG}-v15`;
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './manifest.webmanifest',
  './assets/fonts/roboto-latin.woff2',
  './assets/fonts/roboto-latin-ext.woff2',
  './assets/fonts/robotoslab-latin.woff2',
  './assets/fonts/robotoslab-latin-ext.woff2',
  './assets/logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './js/app.js',
  './js/dom.js',
  './js/speicher.js',
  './js/state.js',
  './js/archiv.js',
  './js/rates.js',
  './js/calc.js',
  './js/import-csv.js',
  './js/import-meldeergebnis.js',
  './js/signature.js',
  './js/pdf-export.js',
  './js/views/personen-tabelle.js',
  './js/views/view-start.js',
  './js/views/view-veranstaltung.js',
  './js/views/view-personen.js',
  './js/views/view-pruefen.js',
  './js/views/view-auszahlung.js',
  './js/views/view-export.js',
  './lib/pdf.min.mjs',
  './lib/pdf.worker.min.mjs',
  './lib/pdf-lib.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    // Nur eigene alte Stände löschen, nie die der anderen Instanz.
    caches.keys().then((keys) => Promise.all(keys
      .filter((k) => k.startsWith(`${KENNUNG}-v`) && k !== CACHE)
      .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // Nur im eigenen Cache suchen, damit keine fremden oder alten Stände ausgeliefert werden.
  e.respondWith(
    caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && new URL(req.url).origin === location.origin) c.put(req, res.clone());
      return res;
    }).catch(() => c.match('./index.html'))))
  );
});
