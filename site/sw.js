/* 玄枢 · 离线缓存（只缓存本站静态资源，不碰任何外部域名） */
var CACHE = "xuanshu-web-v093-he";
var ASSETS = [
  "./", "./index.html", "./manifest.webmanifest",
  "./assets/icon-192.png", "./assets/icon-512.png",
  "./data/jieqi.js",
  "./js/core.js", "./js/calendar.js", "./js/bazi.js", "./js/bazi_plus.js", "./js/jung8.js", "./js/cross.js", "./js/cog_core.js", "./js/rdee.js", "./js/device.js", "./js/rdee_scan.js", "./js/cog_app.js", "./js/batch_core.js", "./js/parallel.js", "./js/chart.worker.js", "./js/app.js",
  "./tools/batch.html"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      });
    })
  );
});

