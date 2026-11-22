'use strict';
/* R13 optional portable on-device CacheStorage packs of original local-only GIS.
 * Does not fetch any external URL or delete old sources/caches.
 * Mobile persistence is NEVER assumed without that device's own readback.
 */
(()=>{
 const MANIFEST='./r13/source/local_data_packages_r13.json',
 BYTES=3827,SHA='686f39f06ca02ea25933ede67542becf29ea2dd4f8575abe28d1f493d2309e34',
 CACHE='seraph-r13-pinned-local-offline-v1';
 const $=id=>document.getElementById(id),E=(t,txt,cl)=>{const x=document.createElement(t);if(txt!==undefined)x.textContent=txt;if(cl)x.className=cl;return x;};
 let manifest=null,ready=false,busy=false,errors=[],progress='',cachedBytes=0,verifiedFiles=0,packs=new Set();
 const fmt=x=>(x/1048576).toFixed(1)+' MiB';
 async function checksum(raw){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
 }
 async function load(){
  if(!isSecureContext||!crypto?.subtle||!('caches'in window))throw Error('Local offline verification/CacheStorage unsupported');
  const resp=await fetch(MANIFEST,{cache:'no-store'});if(!resp.ok)throw Error('Local pack manifest HTTP '+resp.status);
  const b=await resp.arrayBuffer();
  if(b.byteLength!==BYTES||await checksum(b)!==SHA)throw Error('Offline bundle manifest failed integrity check');
  const m=JSON.parse(new TextDecoder().decode(b));
  if(m.schema!=='SERAPH_GEO_R13_VERIFIED_LOCAL_PACKS_V1')throw Error('Unexpected bundle type');
  if(Object.keys(m.packages||{}).sort().join(',')!=='essential,regional')throw Error('Unexpected offline source packages');
  for(const pkg of Object.values(m.packages)){
   if(!Array.isArray(pkg.files)||pkg.files.length!==10||pkg.files.reduce((n,x)=>n+x.bytes,0)!==pkg.bytes)throw Error('Unexpected verified package manifest');
   for(const item of pkg.files){
    if(!item.url.startsWith('./data/')&&!item.url.startsWith('./r13/source/'))throw Error('External URL in local pack');
    if(!/^[0-9a-f]{64}$/.test(item.sha256)||!Number.isSafeInteger(item.bytes)||item.bytes<300)throw Error('Bad source checksum metadata');
   }
  }
  return m;
 }
 function status(s){progress=s;const label=$('r13OfflineStatus');if(label)label.textContent=s;}
 async function pack(name){
  if(busy||!ready||!manifest?.packages[name])return false;
  busy=true;errors=[];
  const list=manifest.packages[name].files;
  const storage=await navigator.storage?.estimate?.().catch(()=>null);
  if(name==='regional'&&storage&&Number.isFinite(storage.quota)&&Number.isFinite(storage.usage) &&
    storage.quota-storage.usage<manifest.packages[name].bytes*1.3){
   busy=false;status('Device has insufficient estimated storage for the '+fmt(manifest.packages[name].bytes)+' regional pack. Nothing deleted.');return false;
  }
  let n=0;
  try{
   const cache=await caches.open(CACHE);
   for(const item of list){
    status('Caching '+name+' local source '+(n+1)+'/'+list.length+' · '+item.url.split('/').at(-1));
    const url=new URL(item.url,location.href);
    if(url.origin!==location.origin)throw Error('External data URL not permitted');
    const resp=await fetch(url,{cache:'no-store'});
    if(!resp.ok)throw Error('Local source not available '+item.url+' HTTP '+resp.status);
    const bytes=await resp.arrayBuffer();
    if(bytes.byteLength!==item.bytes||await checksum(bytes)!==item.sha256)throw Error('Source digest/size rejected '+item.url);
    const type=resp.headers.get('Content-Type')||'application/octet-stream';
    await cache.put(url.href,new Response(bytes,{headers:{'Content-Type':type,'X-Seraph-Source-SHA':item.sha256}}));
    const read=await cache.match(url.href);if(!read)throw Error('No browser cache readback for '+item.url);
    const again=await read.arrayBuffer();
    if(again.byteLength!==item.bytes||await checksum(again)!==item.sha256)throw Error('Browser CacheStorage readback digest mismatch '+item.url);
    cachedBytes+=item.bytes;verifiedFiles++;n++;
   }
   packs.add(name);status('Locally cached and SHA-verified '+name+': '+n+' sources / '+fmt(manifest.packages[name].bytes)+
      '. Browser may evict data later. Physical iPhone/offline acceptance is unverified.');return true;
  }catch(e){errors.push(String(e));status('Offline pack failed at '+n+'/'+list.length+': '+String(e).slice(0,125)+
    '. Earlier successfully verified files retained. Original app source unchanged.');return false;}
  finally{busy=false;}
 }
 function build(){
  const parent=$('deskTabLayers')||$('desktopWorkbench');if(!parent)return;
  const box=E('section',undefined,'r13OfflineBox');box.id='r13OfflineBox';
  box.append(E('h3','Keep the maps on this device'),E('p','The Studio already holds the original local GIS archives. Optionally cache those same verified files inside this browser for offline use; does not add cloud map traffic.','r13Muted'));
  const controls=E('div',undefined,'r13QuickActions');
  for(const [k,label] of [['essential','Cache essential map sources · 9.3 MiB'],['regional','Cache detailed geology / roads · 85.8 MiB']]){
   const b=E('button',label);b.type='button';b.disabled=!ready;b.dataset.pack=k;
   b.addEventListener('click',()=>void pack(k));controls.append(b);
  }
  box.append(controls);
  const text=E('p','Verifying local cache source catalog…','r13LensStatus');text.id='r13OfflineStatus';text.setAttribute('role','status');box.append(text);
  const note=E('p','A 2026 source download date is not a LiDAR flight date, claim location date or current road/access status. Phone storage limits and offline retention must be tested on the device itself.','r13Caveat');
  box.append(note);
  const lens=$('r13LensBox');if(lens)lens.append(box);else parent.prepend(box);
 }
 async function init(){
  try{manifest=await load();ready=true;}catch(e){errors.push(String(e));}
  build();for(const b of document.querySelectorAll('[data-pack]'))b.disabled=!ready;
  status(ready?'Source registry verified: '+fmt(manifest.packages.essential.bytes)+' essential + '+
    fmt(manifest.packages.regional.bytes)+' detailed. Cache either pack explicitly.':
    'Offline pack source verification failed; not caching. '+errors.join('; '));
 }
 window.SeraphGeoR13Offline={getState:()=>({ready,busy,progress,errors:errors.slice(),cachedBytes,verifiedFiles,
  packages:[...packs],totalLocalBytes:manifest?Object.values(manifest.packages).reduce((n,p)=>n+p.bytes,0):0,
  nativeMobileOfflineValidated:false}),pack};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else void init();
})();
