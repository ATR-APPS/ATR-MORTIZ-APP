// Abre al instante y sin conexión. Los archivos con huella no cambian nunca; la
// página se pide siempre a la red y la copia sólo sirve de respaldo.
const CAJA = "mortiz-app-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
    const {request} = e;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;

    if (request.mode === "navigate") {
        e.respondWith((async () => {
            const caja = await caches.open(CAJA);
            try {
                const r = await fetch(request, {signal: AbortSignal.timeout(4000)});
                if (r.ok) {
                    await caja.put(self.registration.scope, r.clone());
                    e.waitUntil(limpiar(caja, r.clone()));
                }
                return r;
            } catch {
                return (await caja.match(self.registration.scope)) || Response.error();
            }
        })());
        return;
    }
    if (url.pathname.includes("/assets/")) {
        e.respondWith((async () => {
            const caja = await caches.open(CAJA);
            const guardado = await caja.match(request);
            if (guardado) return guardado;
            const r = await fetch(request);
            if (r.ok) await caja.put(request, r.clone());
            return r;
        })());
    }
});

// Al llegar una versión nueva se quitan los archivos de versiones viejas.
async function limpiar(caja, pagina) {
    const marca = (await pagina.text()).match(/assets\/index-[^"]+\.js/)?.[0];
    const anterior = await (await caja.match("version"))?.text();
    if (!marca || marca === anterior) return;
    for (const r of await caja.keys()) if (r.url.includes("/assets/") && !r.url.endsWith(marca)) await caja.delete(r);
    await caja.put("version", new Response(marca));
}
