// Decrypts b/<path> from b/<path>.enc with the key the unlock page saved in IndexedDB.
const DB = 'llms-free-accuracy-ads', ST = 'k';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mp3: 'audio/mpeg',
  m4a: 'audio/mp4', wav: 'audio/wav', ttf: 'font/ttf', woff2: 'font/woff2', txt: 'text/plain' };
let KEY = null;
const getKey = () => KEY ? Promise.resolve(KEY) : new Promise((res) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onerror = () => res(null);
  r.onsuccess = () => { const g = r.result.transaction(ST).objectStore(ST).get('key'); g.onsuccess = () => res(KEY = g.result || null); g.onerror = () => res(null); };
});
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data === 'reset') KEY = null; });
self.addEventListener('fetch', (e) => {
  const scope = new URL(self.registration.scope), u = new URL(e.request.url);
  if (u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname + 'b/')) return;
  e.respondWith(serve(e.request, u, scope));
});
async function serve(req, u, scope) {
  const key = await getKey();
  if (!key) return req.mode === 'navigate' ? Response.redirect(scope.href, 302) : new Response('locked', { status: 403 });
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  const r = await fetch(encodeURI(p) + '.enc');
  if (!r.ok) return new Response('not found', { status: 404 });
  const buf = new Uint8Array(await r.arrayBuffer());
  let body;
  try { body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12))); }
  catch (err) { KEY = null; return req.mode === 'navigate' ? Response.redirect(scope.href, 302) : new Response('locked', { status: 403 }); }
  const type = TYPES[p.split('.').pop().toLowerCase()] || 'application/octet-stream';
  const range = req.headers.get('range'), m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m) {
    const size = body.length, a = m[1] ? +m[1] : size - +m[2], b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    return new Response(body.slice(a, b + 1), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': String(b - a + 1) } });
  }
  return new Response(body, { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(body.length) } });
}
