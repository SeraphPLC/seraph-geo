'use strict';
(()=>{
  const panel=document.querySelector('#drawer .panelContent');
  if(!panel)return;
  const area=document.createElement('section');
  const title=document.createElement('h3');
  title.textContent='R5 Southwest Oregon offline pack (experimental)';
  const explain=document.createElement('p');
  explain.className='subtle';
  explain.textContent='Optional 63 MiB of OSM road/water vectors. This does not include complete offline topography, county-wide bedrock, or guaranteed iPhone cache retention.';
  const status=document.createElement('p');
  status.className='subtle';status.id='r5PackStatus';status.setAttribute('role','status');
  status.textContent='Regional cache not yet verified.';
  const button=document.createElement('button');
  button.type='button';button.className='secondary';
  button.textContent='Verify and save Southwest Oregon pack';
  area.append(title,explain,status,button);panel.append(area);
  const CACHE='seraph-geo-region-r5-v1';
  const sha256=async ab=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ab))).map(x=>x.toString(16).padStart(2,'0')).join('');
  async function manifest(){
    const r=await fetch('./data/r5-region-manifest.json');
    if(!r.ok)throw Error('Package manifest unavailable');
    const m=await r.json();
    if(m.pack_id!=='seraph-geo-sw-oregon-r5-v1'||m.files.length!==2)throw Error('Unexpected manifest');
    return m;
  }
  async function check(m){
    const cache=await caches.open(CACHE);
    for(const f of m.files){
      const r=await cache.match(f.url);
      if(!r)return false;
      const bytes=await r.arrayBuffer();
      if(bytes.byteLength!==f.bytes||await sha256(bytes)!==f.sha256)return false;
    }
    return true;
  }
  async function install(){
    button.disabled=true;
    try{
      if(!window.isSecureContext||!crypto.subtle||!('caches' in window))throw Error('Secure browser CacheStorage unavailable');
      const m=await manifest();
      const total=m.files.reduce((v,f)=>v+f.bytes,0);
      const estimate=await navigator.storage?.estimate?.();
      if(estimate&&Number.isFinite(estimate.quota)&&Number.isFinite(estimate.usage)&&estimate.quota-estimate.usage<total*2+20971520)
        throw Error('Insufficient estimated browser quota headroom; no download started');
      const cache=await caches.open(CACHE);
      for(let i=0;i<m.files.length;i++){
        const f=m.files[i];
        if(!f.url.startsWith('./data/osm_sw_oregon_'))throw Error('Unexpected file path');
        status.textContent='Verifying '+(i+1)+' of '+m.files.length+' regional files';
        const prev=await cache.match(f.url);
        let bytes=prev?await prev.arrayBuffer():null;
        if(!bytes||bytes.byteLength!==f.bytes||await sha256(bytes)!==f.sha256){
          const r=await fetch(f.url,{cache:'no-store'});
          if(!r.ok)throw Error('Download HTTP '+r.status);
          bytes=await r.arrayBuffer();
          if(bytes.byteLength!==f.bytes||await sha256(bytes)!==f.sha256)throw Error('Failed integrity check: '+f.url);
          await cache.put(f.url,new Response(bytes,{headers:{'Content-Type':'application/geo+json'}}));
        }
      }
      if(!await check(m))throw Error('Offline cache readback mismatch');
      status.textContent='Regional vectors SHA-verified in browser cache. Offline topo, full regional geology and iPhone retention still unverified.';
    }catch(e){status.textContent='Offline pack NOT verified: '+e.message;}
    finally{button.disabled=false;}
  }
  button.addEventListener('click',install);
  (async()=>{try{if(!window.isSecureContext||!crypto.subtle)return;const m=await manifest();if(await check(m))status.textContent='Regional OSM vector cache SHA-verified. Topographic map still incomplete.';}catch(e){status.textContent='Regional cache not verified: '+e.message;}})();
  window.SeraphGeoPackTest={check,install,manifest,verifyCache:async()=>check(await manifest())};
})();
