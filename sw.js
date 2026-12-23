// 離線：第一次開啟時把下列檔案存進手機；之後沒有網路也能開。
// 改版時把 CACHE 的版本號一起改掉，舊的存檔會自動清掉。
const PREFIX='jingxing-chulu-';
const CACHE=PREFIX+'v1.3-1';
const CORE=["./", "manifest.webmanifest", "assets/icon-180.png", "assets/icon-192.png", "assets/icon-512.png"];
const FONT_HOSTS=['fonts.googleapis.com','fonts.gstatic.com'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const mine=r=>caches.open(CACHE).then(c=>c.match(r,{ignoreSearch:true}));
// iPhone 播放音檔時會分段要檔案（Range），要回給它對應的那一段
async function ranged(req,res){
  const m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||'');if(!m||!res)return res;
  const buf=await res.arrayBuffer(),size=buf.byteLength;
  let a=m[1]===''?size-(+m[2]):+m[1],b=m[1]===''?size-1:(m[2]===''?size-1:Math.min(+m[2],size-1));
  if(a<0)a=0;if(a>b||a>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  return new Response(buf.slice(a,b+1),{status:206,headers:{'Content-Type':res.headers.get('Content-Type')||'audio/mpeg','Content-Range':'bytes '+a+'-'+b+'/'+size,'Content-Length':String(b-a+1),'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  const same=u.origin===location.origin&&u.pathname.startsWith(new URL(self.registration.scope).pathname);
  if(!same&&!FONT_HOSTS.includes(u.hostname))return;
  if(u.pathname.endsWith('version.json'))return; // 檢查更新一定要問網路
  if(r.mode==='navigate'){
    // 網頁：有網路拿最新的（等 4 秒），沒網路用存檔
    const key=u.origin+u.pathname;
    const net=Promise.race([fetch(r),new Promise((_,no)=>setTimeout(no,4000))]).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(key,cp))}return res});
    e.respondWith(net.catch(()=>mine(key).then(m=>m||mine('./'))));
    return;
  }
  if(r.headers.get('range')){
    e.respondWith(mine(r.url).then(m=>m?ranged(r,m):fetch(r)));
    return;
  }
  // 其他檔案：先用存檔，背景再更新
  e.respondWith(mine(r).then(m=>{
    const net=fetch(r).then(res=>{if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res}).catch(()=>m);
    return m||net;
  }));
});
