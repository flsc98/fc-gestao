/* Service worker da FC TECH Gestão.
   Sempre busca a versão mais nova na internet; o que ficou guardado só é usado sem internet.
   Firebase e outros sites não passam por aqui (os dados têm a própria cópia offline). */
const CACHE = "fc-gestao-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const chave = url.origin + url.pathname;
  e.respondWith((async () => {
    try {
      const res = await fetch(req.mode === "navigate" ? req : new Request(req, { cache: "no-cache" }));
      if (res.ok && res.type === "basic" && !res.redirected) { const c = res.clone(); caches.open(CACHE).then(x => x.put(chave, c)).catch(() => {}); }
      return res;
    } catch (err) {
      const g = await caches.match(chave);
      if (g) return g;
      throw err;
    }
  })());
});
