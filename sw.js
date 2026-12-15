// sw.js - keeps the app files on the phone so it opens with no internet
const CACHE = "yash-billing-v6";
const FILES = ["./", "index.html", "bill.html", "quotation.html", "customers.html", "customer.html", "products.html", "expenses.html", "investment.html",  "report.html", "settings.html", "pay.html", "style.css", "store.js",
               "render.js", "manifest.json", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))));
});
// Online: always get the newest file. Offline: use the saved copy.
self.addEventListener("fetch", e => {
  e.respondWith(
     fetch(e.request)
       .then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
       .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
