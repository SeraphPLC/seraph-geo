'use strict';
/* R14.3 official Oregon BLM/NHD sourced hydrology (source categories only).
 * Intermittent=seasonal; Ephemeral=storm-driven and often dry, NOT a proven ghost river.
 * Original clipped WGS84 coordinate vertices (no runtime geometry resampling).
 * Once checksum source verified, replaces duplicate OSM stream drawing; roads remain independent.
 */
(()=>{
 const MANIFEST='./data/r143/hydrography/manifest.json';
 const MAN_SHA='ae4166069ec8461a3557150386f183280dfbb9a05e298ec735d7e75ee3f8e2d0';
 const visible=Object.assign(Object.create(null),{
   Perennial:true,Intermittent:true,Ephemeral:true,'Not Applicable':true,Unknown:true
 });
 const colors={Perennial:'#197ac5',Intermittent:'#27bed1',Ephemeral:'#d5a75f','Not Applicable':'#709eb8',Unknown:'#d2bfd8'};
 const cache=new Map(),pending=new Set(),errors=[],failed=new Set();
 let loadedBytes=0,overview=null,overviewReady=false;
 let manifest=null,ready=false,draws=0,drawn=0,showInterrupted=true,maxMs=0;
 const refresh=()=>window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 const status=s=>{const e=document.getElementById('r143HydroStatus');if(e)e.textContent=s;};
 async function hash(b){if(!crypto?.subtle)throw Error('SHA-256 unavailable');
   return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
 }
 async function getJSON(url,sha,size){
  if(!/^\.\/data\/r143\/hydrography\/(manifest\.json|overview\.geojson|tile_\d\d_\d\d_[0-3](?:_[0-3])?\.geojson)$/.test(url))throw Error('Invalid packaged water source');
  const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Hydro data HTTP '+r.status);
  const b=await r.arrayBuffer();if(size!==undefined&&size!==b.byteLength)throw Error('Hydro byte count changed');
  if(await hash(b)!==sha)throw Error('Hydro digest mismatch');
  return JSON.parse(new TextDecoder().decode(b));
 }
 function bbox(g){
  const b=[180,90,-180,-90];
  function walk(c){
   if(!Array.isArray(c))return;
   if(c.length>=2&&typeof c[0]==='number'&&typeof c[1]==='number'){
    b[0]=Math.min(b[0],c[0]);b[1]=Math.min(b[1],c[1]);b[2]=Math.max(b[2],c[0]);b[3]=Math.max(b[3],c[1]);
   }else c.forEach(walk);
  }
  walk(g.coordinates);return b;
 }
 const overlaps=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
 async function init(){
  try{
   const m=await getJSON(MANIFEST,MAN_SHA);
   if(m.schema!=='SERAPH_GEO_R143_BLM_OR_NHD_HYDRO_FLOW_OFFLINE_R0'||
      !m.all_ids_unique||m.source_bbox_feature_count<150000||m.tile_count<10||
      m.county_fips.join(',')!=='41029,41033'||m.tile_count!==m.tiles.length)throw Error('Hydro authority/coverage mismatch');
   for(const t of m.tiles){
    if(!/^data\/r143\/hydrography\/tile_\d\d_\d\d_[0-3](?:_[0-3])?\.geojson$/.test(t.path)||t.bytes<60||
       !/^[a-f0-9]{64}$/.test(t.sha256)||!Array.isArray(t.bbox)||t.bbox.length!==4)throw Error('Invalid hydro tile');
   }
   manifest=m;ready=true;
   try{
     if(m.overview?.path!=='data/r143/hydrography/overview.geojson'||m.overview.count<50||m.overview.bytes<1000)
       throw Error('Hydro overview metadata invalid');
     const overviewData=await getJSON('./'+m.overview.path,m.overview.sha256,m.overview.bytes);
     if(overviewData.type!=='FeatureCollection'||overviewData.features?.length!==m.overview.count)
       throw Error('Hydro overview count mismatch');
     overview=overviewData.features.map(f=>({g:f.geometry,b:bbox(f.geometry),flow:String(f.properties?.f||'Unknown'),
       continuity:f.properties?.c||'Unknown',name:f.properties?.n||'',id:f.properties?.id}));
     overviewReady=true;
     window.SeraphGeoR143RoadStreams?.setVisible?.('streams',false);
   }catch(e){errors.push('Overview: '+String(e));}
   status('US federal source hydrography verified offline: '+Object.entries(m.clipped_category_counts).map(([k,v])=>k+' '+v.toLocaleString()).join(' · ')+'. Periodicity is historical mapping, NOT a live flow sensor.');
   refresh();
  }catch(e){errors.push(String(e));status('Official detailed hydrography unavailable: '+String(e)+'. OSM stream overview remains available.');refresh();}
 }
 async function tile(t){
  if(cache.has(t.path)){const old=cache.get(t.path);cache.delete(t.path);cache.set(t.path,old);return old;}
  if(pending.has(t.path)||failed.has(t.path)||pending.size>=(window.innerWidth<720?2:6))return null;
  pending.add(t.path);
  try{
   const j=await getJSON('./'+t.path,t.sha256,t.bytes);
   if(j.type!=='FeatureCollection'||j.features.length!==t.count)throw Error('Hydro tile count mismatch');
   const ff=j.features.map(f=>{
    const g=f.geometry,flow=String(f.properties?.f||'Unknown');
    if(!['LineString','MultiLineString'].includes(g?.type)||!Object.hasOwn(visible,flow))throw Error('Hydro geometry/class invalid');
    return{g,b:bbox(g),flow,continuity:f.properties?.c||'Unknown',name:f.properties?.n||'',id:f.properties?.id};
   });
   cache.set(t.path,ff);loadedBytes+=t.bytes;
   const budget=window.innerWidth<720?32*1024*1024:112*1024*1024;
   while(loadedBytes>budget&&cache.size>1){
     const oldest=cache.keys().next().value;
     const meta=manifest.tiles.find(m=>m.path===oldest);
     cache.delete(oldest);loadedBytes-=meta?.bytes||0;
   }
   refresh();
   return ff;
  }catch(e){errors.push(t.path+' '+String(e));failed.add(t.path);status('Hydro tile missing/invalid: '+t.path+'. Empty regions are NOT evidence of dry ground.');refresh();return null;}
  finally{pending.delete(t.path);}
 }
 function trace(ctx,g,sp,view){
  const lines=g.type==='LineString'?[g.coordinates]:g.coordinates;
  for(const line of lines){
   if(line.length<2)continue;
   ctx.beginPath();let started=false;
   for(const p of line){const q=sp(p[1],p[0]);if(!started){ctx.moveTo(q.x,q.y);started=true;}else ctx.lineTo(q.x,q.y);}
   if(started)ctx.stroke();
  }
 }
 function render(ctx,{state,screenPoint,visibleBBox}){
  drawn=0;if(!ready||!state?.width)return;
  const vb=visibleBBox(),z=state.zoom;
  const start=performance.now();
  const MAX_DRAW=z<10?6800:z<12?15000:60000;
  const overviewZoom=state.width<720?13.1:12.2;
  const useOverview=z<overviewZoom;
  const items=useOverview?overviewReady?[{features:overview}]:[]:manifest.tiles.filter(t=>overlaps(t.bbox,vb));
  for(const t of items){
   const features=useOverview?t.features:cache.get(t.path);
   if(!features){if(!useOverview)tile(t);continue;}
   if(!useOverview&&cache.has(t.path)){
     const same=cache.get(t.path);cache.delete(t.path);cache.set(t.path,same);
   }
   for(const f of features){
    if(drawn>=MAX_DRAW)break;
    if(!visible[f.flow]||!overlaps(f.b,vb))continue;
    if(z<10){
      // At overview zoom, skip only subpixel sources to preserve real geometry, not shift locations.
      const a=screenPoint(f.b[3],f.b[0]),b=screenPoint(f.b[1],f.b[2]);
      if(Math.hypot(b.x-a.x,b.y-a.y)<2.2)continue;
    }
    ctx.save();
    ctx.strokeStyle=colors[f.flow]||'#b7cad8';
    ctx.lineWidth=z>=15?f.flow==='Perennial'?2:1.25:z>=11?f.flow==='Perennial'?1.7:1.05:0.92;
    ctx.globalAlpha=z<10?.54:.83;
    if(f.flow==='Intermittent')ctx.setLineDash([7,4]);
    else if(f.flow==='Ephemeral')ctx.setLineDash([2.5,4.5]);
    else if(f.flow==='Unknown')ctx.setLineDash([3,6]);
    else ctx.setLineDash([]);
    trace(ctx,f.g,screenPoint,state);
    if(showInterrupted&&f.continuity==='Interrupted'){
      ctx.globalAlpha=.72;ctx.strokeStyle='#c48ca6';
      ctx.lineWidth=.8;ctx.setLineDash([4,7]);trace(ctx,f.g,screenPoint,state);
    }
    ctx.restore();drawn++;
   }
  }
  draws++;maxMs=Math.max(maxMs,performance.now()-start);
 }
 function setVisible(type,on){
  if(!Object.hasOwn(visible,type))return false;
  visible[type]=!!on;refresh();return true;
 }
 function setInterrupted(on){showInterrupted=!!on;refresh();return true;}
 window.SeraphGeoR143Hydro={init,render,setVisible,setInterrupted,
  getState:()=>({ready,overviewReady,overviewCount:overview?.length||0,visible:{...visible},showInterrupted,loaded:cache.size,cachedBytes:loadedBytes,total:manifest?.tile_count||0,
     pending:pending.size,failed:failed.size,drawn,draws,maxFrameMs:Math.round(maxMs),
     categories:manifest?.clipped_category_counts||null,errors:errors.slice(-8),
     exactSourceFlowCategories:true,confirmedAncientPaleochannels:0})};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else void init();
})();
