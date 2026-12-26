const cache = 'ku-shell-v1'
const root = '/stempelkarte/'
const assets = ['card.css','app.js','Syncopate-Bold.ttf','logo.webp','team.webp','icon-192.png','icon-512.png','app.webmanifest']
self.addEventListener('install', e => e.waitUntil(caches.open(cache).then(c=>c.addAll(assets.map(f=>root+f)))))
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e=>{
  const u=new URL(e.request.url)
  if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(root)||u.pathname.startsWith(root+'api/')) return
  if(e.request.mode==='navigate') {
    e.respondWith(fetch(e.request).catch(()=>new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kassel United</title><h1>Kassel United</h1><p>Für deinen aktuellen QR-Code brauchst du eine Verbindung.</p><a href="">Erneut versuchen</a>',{headers:{'Content-Type':'text/html; charset=utf-8'}})))
  } else if(assets.includes(u.pathname.slice(root.length))) {
    e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))
  }
})
