// This cache contains public app code only. Operational data is never cached
// by this worker: the signed-in app manages its own local copy and draft queue.
const CACHE = "proar-shell-offline-day-v9";
const SHELL_CACHE_PREFIX = "proar-shell-";
const SURFACES = new Set(["/", "/mobile"]);
const ASSET = /^\/(?:_next\/static\/|brand\/|(?:manifest(?:-system)?\.webmanifest|icon-192\.png|icon-512\.png|proar-logo\.png)$)/;
const NAVIGATION_TIMEOUT = 4500;

function knownAsset(url) {
  return url.origin === self.location.origin && ASSET.test(url.pathname);
}

async function prepareShell(path) {
  const cache = await caches.open(CACHE);
  const response = await fetch(path, {cache:"no-store", credentials:"omit", redirect:"error"});
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) throw new Error("App shell unavailable");
  const html = await response.clone().text();
  const assets = [...new Set([...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(match => {
    try { return new URL(match[1].replace(/&amp;/g, "&"), self.location.origin); } catch { return null; }
  }).filter(url => url && knownAsset(url)).map(url => url.href))];
  if (!assets.some(asset => new URL(asset).pathname.startsWith("/_next/static/"))) throw new Error("App assets missing");
  for (let i = 0; i < assets.length; i += 5) await Promise.all(assets.slice(i,i+5).map(async url => {
    if (await cache.match(url)) return;
    const asset = await fetch(url, {redirect:"error"});
    if (!asset.ok) throw new Error("App assets incomplete");
    await cache.put(url,asset);
  }));
  // Keep the previous usable HTML until the new version's assets are in place.
  await cache.put(path,response);
}

async function previousShellCaches() {
  return (await caches.keys()).filter(key => key !== CACHE && key.startsWith(SHELL_CACHE_PREFIX)).reverse();
}

async function cachedShellAsset(request) {
  const current = await (await caches.open(CACHE)).match(request);
  if (current) return current;
  for (const key of await previousShellCaches()) {
    const backup = await caches.open(key);
    if (!(await backup.match("/")) && !(await backup.match("/mobile"))) continue;
    const saved = await backup.match(request);
    if (saved) return saved;
  }
  return undefined;
}

async function pruneShellCaches() {
  const previous=await previousShellCaches();
  const preserve=new Set();
  // Retain at most one usable previous package per surface. A failed update
  // must not evict the only fully prepared version, including its JS and CSS.
  for (const path of SURFACES) {
    for (const key of previous) {
      if (await (await caches.open(key)).match(path)) { preserve.add(key); break; }
    }
  }
  await Promise.all(previous.filter(key=>!preserve.has(key)).map(key=>caches.delete(key)));
}

self.addEventListener("install", event => event.waitUntil(
  Promise.allSettled([...SURFACES].map(prepareShell)).then(() => self.skipWaiting())
));
self.addEventListener("activate", event => event.waitUntil((async () => {
  await pruneShellCaches();
  const cache = await caches.open(CACHE);
  for (const request of await cache.keys()) {
    const url = new URL(request.url);
    if (!knownAsset(url) && !(url.origin === self.location.origin && SURFACES.has(url.pathname) && !url.search)) await cache.delete(request);
  }
  await self.clients.claim();
})()));
self.addEventListener("message", event => {
  if (event.data === "SKIP_WAITING") return void self.skipWaiting();
  const type=event.data?.type;
  const path = type === "PREPARE_SYSTEM_SHELL" || type === "CHECK_SYSTEM_SHELL" ? "/" : type === "PREPARE_MOBILE_SHELL" || type === "CHECK_MOBILE_SHELL" ? "/mobile" : null;
  if (!path) return;
  if(type === "CHECK_MOBILE_SHELL" || type === "CHECK_SYSTEM_SHELL"){
    event.waitUntil(cachedShellAsset(path).then(local=>event.ports[0]?.postMessage({ok:Boolean(local)}),()=>event.ports[0]?.postMessage({ok:false})));
    return;
  }
  event.waitUntil(prepareShell(path).then(() => event.ports[0]?.postMessage({ok:true})).catch(async () => {
    const local=await cachedShellAsset(path).catch(()=>null);
    event.ports[0]?.postMessage({ok:Boolean(local)});
  }));
});

async function navigate(request, path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),NAVIGATION_TIMEOUT);
  let response;
  try {
    response = await fetch(request, {cache:"no-store", signal:controller.signal});
    if (response.status < 500) return response;
  } catch {} finally { clearTimeout(timer); }
  return (await cachedShellAsset(path)) || response || Response.error();
}

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate" && SURFACES.has(url.pathname)) {
    event.respondWith(navigate(event.request,url.pathname));
    return;
  }
  if (!knownAsset(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cachedShellAsset(event.request);
    if (saved && url.pathname.startsWith("/_next/static/")) return saved;
    try {
      const response = await fetch(event.request);
      if (response.ok && !response.redirected) await cache.put(event.request,response.clone()).catch(() => {});
      return response;
    } catch { return saved || Response.error(); }
  })());
});

// Push messages contain no customer information. Never cache authenticated data.
self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("ProAR • Atendimento",{body:"Nova mensagem no WhatsApp ou e-mail. Abra a Central para conferir.",icon:"/icon-192.png",badge:"/icon-192.png",tag:"proar-inbox",renotify:true,data:{kind:"proar-inbox"}}));
});
self.addEventListener("notificationclick", event => {
  if(event.notification.data?.kind!=="proar-inbox")return;
  event.notification.close();
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const target=clients.find(client=>{const url=new URL(client.url);return url.origin===self.location.origin&&url.pathname==="/atendimento";});
    if(target)return target.focus();
    return self.clients.openWindow("/atendimento");
  })());
});
