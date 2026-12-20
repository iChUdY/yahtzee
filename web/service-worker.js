/* __CACHE_CONFIG__ */
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(async cache=>{
    await cache.addAll(PRECACHE.map(path=>new Request(path,{cache:'reload'})))
    await self.skipWaiting()
  }))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith(CACHE_PREFIX)&&key!==CACHE)await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const req=event.request,u=new URL(req.url),scope=new URL(self.registration.scope)
  if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return
  const rel=u.pathname.slice(scope.pathname.length)
  if(rel.startsWith('api/')||rel==='ws'||rel==='worker.js')return
  const asset=rel===''?'index.html':rel
  if(!PRECACHE.includes(asset))return
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE)
    const full=await cache.match(new URL(asset,scope).href)
    if(!full)return fetch(req)
    const range=req.headers.get('range')
    if(!range)return full
    const m=/^bytes=(\d*)-(\d*)$/.exec(range)
    const buffer=await full.arrayBuffer(), len=buffer.byteLength
    let start=m?.[1]?Number(m[1]):Math.max(0,len-Number(m?.[2]||0))
    let end=m?.[1]&&m[2]?Math.min(len-1,Number(m[2])):len-1
    const headers=new Headers({'Content-Range':'bytes */'+len,'Accept-Ranges':'bytes','Content-Type':full.headers.get('Content-Type')||'application/octet-stream'})
    if(!m||start>=len||start>end)return new Response(null,{status:416,headers})
    headers.set('Content-Range','bytes '+start+'-'+end+'/'+len)
    headers.set('Content-Length',String(end-start+1))
    return new Response(buffer.slice(start,end+1),{status:206,headers})
  })())
})
