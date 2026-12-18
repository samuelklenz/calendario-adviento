// Mi Entreno: funciona sin conexión
const V='mientreno-v10';
const BASE=['/','/index.html','/anim.js','/posturas.js','/ejercicios.js','/mapa.js','/anim3d.js','/manifest.json','/icon.svg','/icon-192.png','/icon-512.png','/icon-180.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(BASE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.hostname.endsWith('supabase.co')||u.hostname==='wger.de')return; // los datos siempre van a la nube
  if(u.origin===location.origin&&u.pathname.startsWith('/modelos/')){ // personas 3D: se bajan una vez y se guardan
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(e.request,c))}return res})));return}
  if(e.request.mode==='navigate'||u.origin===location.origin){ // archivos de la app: primero internet, si no hay, los guardados
    e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('/'))));return}
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok&&u.hostname==='cdn.jsdelivr.net'){const c=res.clone();caches.open(V).then(x=>x.put(e.request,c))}return res})));
});
