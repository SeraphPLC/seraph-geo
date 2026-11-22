'use strict';
/* Seraph Geo R10 offline library: exact-source, user-triggered, additive CacheStorage.
 * NEVER deletes existing cached data; preserves R4-R9 source packs and all owner lanes.
 * Browser/OS can evict caches. No online map/imagery tiles silently downloaded.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const REGISTRY_URL='./offline_data/r10/offline_source_registry_r10.json';
 const SHA='79b4ac07276d55fd28a9bb131a0dfc9e71b118573d81a6c5496d4527f4d7bb35',BYTES=612465;
 const CACHE='seraph-geo-offline-r10-v1',COUNT=4042,TOTAL=379213133;
 const el=(t,v,c)=>{const e=document.createElement(t);if(v!==undefined)e.textContent=v;if(c)e.className=c;return e;};
 let registry=null,error=null,run=null,lastStatus='Ready to choose offline sources.',complete=new Set(),verifiedCount=0,progress=0,attempts=0;
 const pretty=n=>(Number(n)/1048576).toFixed(1)+' MiB';
 const status=s=>{lastStatus=s;const x=$('r10LibraryStatus');if(x)x.textContent=s;};
 const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
 async function readRegistry(){
  if(!isSecureContext||!crypto?.subtle)throw Error('Secure browser crypto is unavailable');
  const r=await fetch(REGISTRY_URL,{cache:'no-store'});if(!r.ok)throw Error('Offline source registry HTTP '+r.status);
  const bytes=await r.arrayBuffer();if(bytes.byteLength!==BYTES||await hash(bytes)!==SHA)throw Error('Offline source registry digest or bytes mismatch');
  const doc=JSON.parse(new TextDecoder().decode(bytes));
  if(doc.schema!=='SERAPH_GEO_R10_OFFLINE_SOURCE_REGISTRY'||doc.total_files!==COUNT||doc.total_bytes!==TOTAL||doc.packs?.length!==7)throw Error('Offline registry schema or total changed');
  const seen=new Set();
  let size=0,count=0;
  for(const pack of doc.packs){
   if(!pack.id||pack.files?.length!==pack.source_files||!Number.isSafeInteger(pack.bytes))throw Error('Invalid group record');
   let sub=0;
   for(const file of pack.files){
    const path=file.path;
    if(typeof path!=='string'||!/^\.\/(data|friendly_data|expansion_data|predictor_data|branch_assets|offline_data)\/[a-zA-Z0-9_./-]+$/.test(path)||
      path.includes('..')||seen.has(path)||typeof file.sha256!=='string'||!/^[a-f0-9]{64}$/.test(file.sha256)||
      !Number.isSafeInteger(file.bytes)||file.bytes<=0)throw Error('Malformed/duplicated local source path');
    seen.add(path);sub+=file.bytes;
   }
   if(sub!==pack.bytes)throw Error('Offline group byte accounting differs');
   size+=sub;count+=pack.files.length;
  }
  if(size!==TOTAL||count!==COUNT||seen.size!==COUNT)throw Error('Offline unique file count differs');
  return doc;
 }
 const cacheKey=path=>new URL(path,location.href).href;
 async function entries(cache){const keys=await cache.keys();return new Set(keys.map(r=>r.url));}
 async function preflight(files,cached){
  let missing=0;
  for(const f of files)if(!cached.has(cacheKey(f.path)))missing+=f.bytes;
  const estimate=await navigator.storage?.estimate?.();
  const available=Number.isFinite(estimate?.quota)&&Number.isFinite(estimate?.usage)?Math.max(0,estimate.quota-estimate.usage):null;
  if(available!==null&&missing>available-20971520)throw Error('Not enough browser cache quota headroom for '+pretty(missing)+' of new sources; save a smaller group. No files were discarded.');
  return {missing,available};
 }
 async function installGroup(group){
  if(!group||!registry||run)throw Error('Offline library not ready or already saving');
  if(!('caches' in window))throw Error('This browser does not support CacheStorage');
  const ctrl=new AbortController();
  run=ctrl;
  const label=group.name;
  let done=0,saved=0,checkedBytes=0;
  try{
   const cache=await caches.open(CACHE);
   const start=await entries(cache);
   await preflight(group.files,start);
   for(const f of group.files){
    if(ctrl.signal.aborted)throw Error('Paused by user — previously saved sources were kept');
    const url=cacheKey(f.path);
    let verified=false;
    if(start.has(url)){
     const r=await cache.match(url);
     if(r){const buf=await r.arrayBuffer();verified=buf.byteLength===f.bytes&&await hash(buf)===f.sha256;}
    }
    if(!verified){
     // Install-only bypass explicitly avoids doubling large source into the
     // default service-worker shell cache. Pack stores canonical clean URL.
     const source=await fetch(f.path+'?r10_cache_install=1',{cache:'no-store',signal:ctrl.signal});
     if(!source.ok)throw Error('File unavailable HTTP '+source.status+': '+f.path);
     const buf=await source.arrayBuffer();
     if(buf.byteLength!==f.bytes||await hash(buf)!==f.sha256)throw Error('FAILED SHA-256 integrity check; no bad source stored: '+f.path);
     const type=f.path.endsWith('.geojson')?'application/geo+json':f.path.endsWith('.json')?'application/json':f.path.endsWith('.png')?'image/png':f.path.endsWith('.jpg')?'image/jpeg':'application/octet-stream';
     await cache.put(url,new Response(buf,{headers:{'Content-Type':type}}));
     saved+=buf.byteLength;start.add(url);
    }
    checkedBytes+=f.bytes;done++;progress=done;
    if(done===group.files.length||done%7===0){
     status(label+': '+done+'/'+group.files.length+' SHA-verified · '+pretty(checkedBytes)+' checked · '+pretty(saved)+' newly saved');
     await new Promise(resolve=>setTimeout(resolve,0));
    }
   }
   complete.add(group.id);verifiedCount+=done;
   status(label+': complete — '+done+' source files and '+pretty(group.bytes)+' checked, saved for offline access while this browser retains them.');
   return true;
  }catch(e){
   status(label+': '+String(e.message||e).replace(/\.$/,'')+'. Saved prior files remain intact.');
   throw e;
  }finally{if(run===ctrl)run=null;refreshButtons();}
 }
 async function install(group){
  if(!registry||run)return false;
  const packs=group==='all'?registry.packs:[registry.packs.find(p=>p.id===group)].filter(Boolean);
  if(!packs.length)return false;
  const sz=packs.reduce((n,p)=>n+p.bytes,0);
  if(sz>24*1048576&&!window.confirm('Save '+pretty(sz)+' of verified public map/source files into this browser for offline use? This can take time and device space. Browser/OS storage may still evict it. No online basemap or aerial imagery will be downloaded.'))return false;
  attempts++;
  try{
   for(const p of packs)await installGroup(p);
   if(group==='all')status('All '+COUNT.toLocaleString()+' source files verified and saved. Browser storage still may be evicted by the OS.');
   await updateStorage();
   return true;
  }catch{return false;}
 }
 function stop(){if(run){run.abort();status('Stopping after the current file. All previously saved files remain available.');}}
 async function verifyGroup(id){
  const p=registry?.packs.find(x=>x.id===id);if(!p||run)return false;
  const cache=await caches.open(CACHE),existing=await entries(cache);
  let matched=0;
  for(const f of p.files){
   if(!existing.has(cacheKey(f.path)))continue;
   const r=await cache.match(cacheKey(f.path));if(!r)continue;
   const b=await r.arrayBuffer();
   if(b.byteLength===f.bytes&&await hash(b)===f.sha256)matched++;
  }
  const verified=matched===p.files.length;
  if(verified)complete.add(id);else complete.delete(id);
  status(p.name+': '+matched+'/'+p.source_files+' exact SHA-256 files currently verified in this device cache. '+(verified?'Offline pack complete.':'Use Save offline to repair/resume; no other data was deleted.'));
  return verified;
 }
 async function updateStorage(){
  const host=$('r10StorageState');if(!host)return;
  const est=await navigator.storage?.estimate?.();
  const free=Number.isFinite(est?.quota)&&Number.isFinite(est?.usage)?pretty(Math.max(0,est.quota-est.usage)):'not reported';
  const retained=typeof navigator.storage?.persisted==='function'?await navigator.storage.persisted().catch(()=>false):false;
  host.textContent='Estimated free browser storage: '+free+'. Persistent-storage permission: '+(retained?'granted':'not confirmed')+'. This is browser storage, separate from the MacBook files.';
 }
 function refreshButtons(){
  const busy=Boolean(run);
  for(const b of document.querySelectorAll('[data-r10-save]'))b.disabled=busy;
  const b=$('r10StopSave');if(b)b.disabled=!busy;
 }
 async function cachedSummary(){
  if(!registry)return;
  let urls=new Set();
  try{urls=await entries(await caches.open(CACHE));}catch{}
  for(const pack of registry.packs){
   const row=$('r10PackStatus_'+pack.id);if(!row)continue;
   const n=pack.files.reduce((c,f)=>c+Number(urls.has(cacheKey(f.path))),0);
   row.textContent=n+'/'+pack.source_files+' cached'+(complete.has(pack.id)?' · SHA verified this session':' · use Verify for integrity check');
  }
 }
 function build(){
  const pane=document.getElementById('r10OfflineMount');if(!pane)return;
  const root=el('section',undefined,'r10OfflineLibrary');root.id='r10OfflineLibrary';
  root.append(el('h2','Offline Library'),el('p','Choose which public geology, mineral, claim, road and terrain records to save on this device. The app serves these original source files from its own static archive; save selected groups into this browser to take them offline.','r10Aside'));
  const counter=el('p','4,042 source files · 361.6 MiB total, including a large optional building layer. This is NOT an offline copy of every online satellite or street tile.','r10Aside');root.append(counter);
  const actions=el('div',undefined,'r10OfflineActions');
  const all=el('button','Save every available source layer');all.type='button';all.dataset.r10Save='all';all.addEventListener('click',()=>void install('all'));
  const stopButton=el('button','Stop saving');stopButton.type='button';stopButton.id='r10StopSave';stopButton.disabled=true;stopButton.addEventListener('click',stop);
  const persist=el('button','Request durable offline storage');persist.type='button';persist.addEventListener('click',async()=>{
   const granted=await navigator.storage?.persist?.();status(granted?'Browser accepted durable-storage request. Some browser/OS policies can still clear data.':'Browser did not grant persistent storage; cached data may be evicted.');await updateStorage();
  });
  actions.append(all,stopButton,persist);root.append(actions);
  const statusNode=el('p',lastStatus,'r10OfflineStatus');statusNode.id='r10LibraryStatus';statusNode.setAttribute('role','status');root.append(statusNode);
  const storage=el('p',undefined,'r10Aside');storage.id='r10StorageState';root.append(storage);
  const list=el('div',undefined,'r10OfflineList');list.id='r10OfflineList';
  if(registry)for(const g of registry.packs){
   const row=el('div',undefined,'r10OfflinePack');
   const title=el('strong',g.name+' · '+pretty(g.bytes));
   row.append(title,el('p',g.summary,'r10Aside'));
   const count=el('p',g.source_files.toLocaleString()+' files · cache status not checked','r10PackCount');count.id='r10PackStatus_'+g.id;row.append(count);
   const controls=el('div',undefined,'r10OfflineActions');
   const btn=el('button','Save offline');btn.type='button';btn.dataset.r10Save=g.id;btn.addEventListener('click',()=>void install(g.id));
   const verify=el('button','Verify saved copy');verify.type='button';verify.dataset.r10Verify=g.id;verify.addEventListener('click',()=>void verifyGroup(g.id).then(cachedSummary));
   controls.append(btn,verify);row.append(controls);list.append(row);
  }else list.append(el('p','Offline source index could not be verified: '+error));
  root.append(list,el('p','Dates and mapped features are from archival datasets and may be stale. A saved claim map never proves current claim status, legal ownership, safe travel or mining rights.','r10Aside'));
  pane.append(root);
  refreshButtons();void cachedSummary().then(updateStorage);
 }
 async function init(){
  try{registry=await readRegistry();}catch(e){error=String(e);status('Offline index unavailable: '+error);}
  build();
 }
 window.SeraphGeoR10Offline={
  getState:()=>({ready:!!registry,error,totalFiles:registry?.total_files||0,totalBytes:registry?.total_bytes||0,
   packs:registry?.packs.map(x=>({id:x.id,files:x.source_files,bytes:x.bytes}))||[],cache:CACHE,
   running:Boolean(run),progress,complete:[...complete],status:lastStatus,attempts}),
  install,stop,verifyGroup,cachedSummary
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else void init();
})();
