// Ouverture hors ligne. La page est toujours cherchée sur internet d'abord,
// et la copie gardée sur le téléphone ne sert que sans réseau (ou s'il est trop lent).
// Les données (dépenses, livrets) ne passent jamais ici : elles restent dans localStorage.
const CACHE = "mesdep-v1";
const LIBS = [
  "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
];
const HOTES = [
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
];
const PAGE = new URL("./", self.location).href;

async function majPage() {
  const r = await fetch(PAGE, { cache: "no-cache" });
  if (r.ok) await (await caches.open(CACHE)).put(PAGE, r.clone());
  return r;
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    (async () => {
      const r = await majPage();
      if (!r.ok) throw new Error("page indisponible");
      const c = await caches.open(CACHE);
      await Promise.allSettled(
        LIBS.map(async (u) => c.put(u, await fetch(u, { mode: "no-cors" }))),
      );
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith("mesdep-") && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (e) => {
  const q = e.request;
  if (q.method !== "GET") return;
  const u = new URL(q.url);
  if (q.mode === "navigate") {
    const p = u.origin + u.pathname;
    if (p !== PAGE && p !== PAGE + "index.html") return;
    const net = majPage();
    e.waitUntil(net.catch(() => {}));
    e.respondWith(
      (async () => {
        const garde = await (await caches.open(CACHE)).match(PAGE);
        if (!garde) return net;
        const lent = new Promise((ok) => setTimeout(ok, 3000));
        const r = await Promise.race([net.catch(() => null), lent]);
        return r && r.ok ? r : garde;
      })(),
    );
    return;
  }
  if (HOTES.includes(u.hostname))
    e.respondWith(
      (async () => {
        const c = await caches.open(CACHE);
        const garde = await c.match(q.url);
        if (garde) return garde;
        const r = await fetch(q);
        if (r.ok || r.type === "opaque")
          e.waitUntil(c.put(q.url, r.clone()).catch(() => {}));
        return r;
      })(),
    );
});
