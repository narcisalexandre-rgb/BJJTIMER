// CDK BJJ PRO - service worker (hors-ligne)
// Changez ce numéro à chaque nouvelle version pour forcer la mise à jour.
const VERSION = "cdkbjj-v1.3.0";
const CORE = ["./", "index.html", "manifest.json", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];
// Sons perso optionnels : mis en cache s'ils existent (aucune erreur sinon)
const OPTIONAL = ["audio/top.mp3", "audio/clackers.mp3", "audio/horn.mp3", "audio/breath.mp3"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    await Promise.all(OPTIONAL.map(async (u) => {
      try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) await cache.put(u, r); } catch {}
    }));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Safari demande les médias par plages (Range) : on les sert depuis le cache
async function rangeResponse(req, res) {
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
  const start = m && m[1] ? parseInt(m[1], 10) : 0;
  const end = m && m[2] ? Math.min(parseInt(m[2], 10), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
      "Content-Length": String(end - start + 1)
    }
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (req.headers.has("range")) {
      if (hit) return rangeResponse(req, hit);
      return fetch(req);
    }
    // Cache d'abord (rapide + hors-ligne), mise à jour en arrière-plan
    const refresh = fetch(req).then((r) => { if (r && r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(refresh); return hit; }
    const net = await refresh;
    return net || (req.mode === "navigate" ? (await cache.match("index.html")) : Response.error());
  })());
});
