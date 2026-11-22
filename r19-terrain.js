'use strict';
/* R19: USGS 3DEP public-domain offline elevation derivative, county-mask and digest guarded.
   30m-class DEM is NOT a track, grade survey, safe-route estimate or field confirmation. */
(()=>{
  const MAN_URL='./data/r19/terrain/terrain_r19_manifest.json';
  const PACK_URL='./data/r19/terrain/terrain_r19.bin';
  const MAN_SHA='bb816820e37b7fbb41aa7da45e9232d65c688acdb17b2486d142e5d4ebae3500';
  const PACK_SHA='75b49fbf326d056bc7a9f269e3ff465db8f314b7f8a95e74c8e44416df7f9cac';
  const W=256, MAX_IMAGES=96;
  let manifest=null,pack=null,verified=false,error=null;
  let mode='hillshade',decoded=new Map(),pending=new Set(),failed=new Set();
  const status=t=>{const e=document.getElementById('r19TerrainStatus');if(e)e.textContent=t;};
  async function digest(buf){
    if(!window.isSecureContext||!globalThis.crypto?.subtle)throw Error('Secure digest unavailable');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf))).map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function checkedFetch(url,sha){
    const r=await fetch(url,{cache:'no-store'});
    if(!r.ok)throw Error('Offline dataset fetch failed '+r.status);
    const b=await r.arrayBuffer();
    if(await digest(b)!==sha)throw Error('Terrain integrity mismatch');
    return b;
  }
  function refresh(){window.dispatchEvent(new Event('seraph-geo-r19-refresh'));}
  async function init(){
    try{
      const bytes=await checkedFetch(MAN_URL,MAN_SHA);
      const data=JSON.parse(new TextDecoder().decode(bytes));
      if(data.schema!=='SERAPH_GEO_R19_3DEP_1ARC_TERRAIN_PACK'||data.tile_count!==380||
         data.total_bytes<1000000||data.pack_sha256!==PACK_SHA||Object.keys(data.files||{}).length!==760||
         data.terrain_coverage_status!=='COVERAGE_CHECK_PASS')throw Error('Terrain manifest unexpected');
      const body=await checkedFetch(PACK_URL,PACK_SHA);
      if(body.byteLength!==data.total_bytes)throw Error('Terrain pack size invalid');
      for(const [key,m] of Object.entries(data.files)){
        if(!/^(hillshade|slope)\/(8|9|10|11|12)\/\d+\/\d+$/.test(key)||
           !Number.isSafeInteger(m.offset)||!Number.isSafeInteger(m.bytes)||
           m.offset<0||m.bytes<16||m.offset+m.bytes>body.byteLength)throw Error('Terrain tile bounds invalid');
      }
      manifest=data;pack=body;verified=true;
      status('USGS 3DEP 30m-class countywide relief and slope screen VERIFIED offline. Zoomed-in steepness is not trail-grade or hazard certification.');
      refresh();
    }catch(e){error=String(e);status('Terrain overlay unavailable or unverified: '+error);refresh();}
  }
  function modeChange(v){
    if(!['none','hillshade','slope','both'].includes(v))return false;
    mode=v;
    const sel=document.getElementById('r19TerrainMode');if(sel)sel.value=v;
    refresh();return true;
  }
  async function decodeTile(key){
    if(!verified||decoded.has(key)||pending.has(key)||failed.has(key)||pending.size>=10)return;
    const row=manifest.files[key];if(!row)return;
    pending.add(key);
    try{
      const bytes=new Uint8Array(pack,row.offset,row.bytes);
      // Pack and manifest have both been verified; zero individual bytes are fetched externally.
      const blob=new Blob([bytes],{type:'image/png'});
      let image;
      if(typeof createImageBitmap==='function')image=await createImageBitmap(blob);
      else{
        const url=URL.createObjectURL(blob);
        try{image=await new Promise((resolve,reject)=>{
          const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('PNG decode failure'));img.src=url;
        });}finally{URL.revokeObjectURL(url);}
      }
      if(image.width!==256||image.height!==256)throw Error('Incorrect tile dimensions');
      decoded.set(key,image);
      while(decoded.size>MAX_IMAGES){
        const oldest=decoded.keys().next().value,old=decoded.get(oldest);
        if(typeof old?.close==='function')old.close();
        decoded.delete(oldest);
      }
      refresh();
    }catch(e){failed.add(key);error=String(e);status('Terrain tile error: '+error+'. Layer PARTIAL, do not interpret missing tile as flat ground.');}
    finally{pending.delete(key);}
  }
  function projection(lat,lon){
    const lt=Math.min(85.0511,Math.max(-85.0511,lat))*Math.PI/180;
    return {x:(lon+180)/360,y:(1-Math.log(Math.tan(lt)+1/Math.cos(lt))/Math.PI)/2};
  }
  function render(ctx,{state}){
    if(!verified||mode==='none'||!state?.width||!state?.height)return;
    const z=Math.max(8,Math.min(12,Math.floor(state.zoom)));
    const n=2**z,scale=W*2**(state.zoom-z),center=projection(state.lat,state.lon);
    const w=state.width,h=state.height;
    const x0=Math.floor(center.x*n-w/(2*scale))-1, x1=Math.ceil(center.x*n+w/(2*scale))+1;
    const y0=Math.max(0,Math.floor(center.y*n-h/(2*scale))-1);
    const y1=Math.min(n-1,Math.ceil(center.y*n+h/(2*scale))+1);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const xx=((x%n)+n)%n;
      const sx=(x-center.x*n)*scale+w/2,sy=(y-center.y*n)*scale+h/2;
      if(sx>w||sy>h||sx+scale<0||sy+scale<0)continue;
      for(const layer of mode==='both'?['hillshade','slope']:[mode]){
        const key=layer+'/'+z+'/'+xx+'/'+y;
        if(!manifest.files[key])continue;
        const image=decoded.get(key);
        if(!image){decodeTile(key);continue;}
        decoded.delete(key);decoded.set(key,image);
        ctx.save();
        ctx.globalAlpha=mode==='both'?(layer==='hillshade'?.52:.50):layer==='hillshade'?.73:.82;
        ctx.drawImage(image,sx,sy,scale+.8,scale+.8);
        ctx.restore();
      }
    }
  }
  window.SeraphGeoR19Terrain={
    render,setMode:modeChange,getState:()=>({verified,mode,error,pending:pending.size,decoded:decoded.size,failed:failed.size,tiles:manifest?.tile_count||0,source:'USGS 3DEP 1 arc-second; visually resampled'})
  };
  window.addEventListener('DOMContentLoaded',()=>{
    const sel=document.getElementById('r19TerrainMode');
    if(sel){sel.value=mode;sel.addEventListener('change',()=>modeChange(sel.value));}
    init();
  });
})();
