'use strict';
/* R14.3: Verified offline BLM Oregon surface status; NOT land title, claim rights, safe access.
 * WGS84 source polygons clipped to 2025 Census county boundaries; no simplification.
 * Every category is an independent lens; original legacy SMA fallback remains untouched.
 * Warmup: docs/transfer_packets/SERAPH_MASTER_WARM_HANDOFF.md
 */
(()=>{
 const MANIFEST='./data/r143/landstatus/manifest.json';
 const MAN_SHA='7547fdac2aabc88585c7140577497d09553c0e2f04589595383d92a4c799306c';
 const $=id=>document.getElementById(id);
 const colors={BLM:'#edae3d',USFS:'#3f9e68',PV:'#888e94',BIA:'#9869ad',NPS:'#a68bd3',
   ST:'#579fd1',STF:'#499b83',STL:'#77a1c7',STP:'#7ba6ca',LG:'#818d92',
   WATER:'#3289cb',BR:'#7caeb7',COE:'#6a9daf',DOD:'#b9808e',UND:'#bdc5ca'};
 const publicOther=new Set(['BIA','NPS','ST','STF','STL','STP','LG','BR','COE','DOD','WATER']);
 const select=Object.assign(Object.create(null),{BLM:true,USFS:true,PV:true,OTHER:true,UND:false});
 const cache=new Map(),pending=new Set(),failed=new Set(),errors=[];
 let manifest=null,ready=false,enabled=true,opacity=0.66,draws=0,shown=0;
 let lastMessage='';
 function status(msg){lastMessage=msg;const e=$('r143BLMStatus');if(e)e.textContent=msg;}
 function trigger(){window.dispatchEvent(new Event('seraph-geo-r19-refresh'));}
 async function digest(b){if(!crypto?.subtle)throw Error('Cannot verify land data without SHA-256');
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(v=>v.toString(16).padStart(2,'0')).join('');
 }
 async function verifiedFetch(path,sha,bytes){
  if(!/^\.\/data\/r143\/landstatus\/(manifest\.json|cell_\d\d_\d\d\.geojson)$/.test(path))throw Error('Untrusted land path');
  const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Land file unavailable HTTP '+r.status);
  const b=await r.arrayBuffer();
  if(bytes!==undefined&&b.byteLength!==bytes)throw Error('Land byte count mismatch');
  if(await digest(b)!==sha)throw Error('Land SHA mismatch');
  return JSON.parse(new TextDecoder().decode(b));
 }
 function bbox(g){
  const b=[180,90,-180,-90];
  function walk(a){
   if(!Array.isArray(a))return;
   if(a.length>=2&&typeof a[0]==='number'&&typeof a[1]==='number'){
    b[0]=Math.min(b[0],a[0]);b[1]=Math.min(b[1],a[1]);b[2]=Math.max(b[2],a[0]);b[3]=Math.max(b[3],a[1]);
   } else for(const x of a)walk(x);
  }
  walk(g.coordinates);return b;
 }
 function overlaps(a,b){return a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];}
 function display(s){return s==='BLM'?select.BLM:s==='USFS'?select.USFS:s==='PV'?select.PV:s==='UND'?select.UND:publicOther.has(s)?select.OTHER:false;}
 function color(s){return colors[s]||'#bfc5c9';}
 async function init(){
  try{
   const m=await verifiedFetch(MANIFEST,MAN_SHA);
   if(m.schema!=='SERAPH_GEO_R143_BLM_ORWA_OWNERSHIP_POLY_OFFLINE_R0'||
    m.tile_count<20||m.tiles.length!==m.tile_count||m.county_fips.join(',')!=='41029,41033')
      throw Error('Land manifest authority/coverage mismatch');
   for(const t of m.tiles){
    if(!/^data\/r143\/landstatus\/cell_\d\d_\d\d\.geojson$/.test(t.path)||!Array.isArray(t.bbox)||
       !Number.isInteger(t.count)||t.count<=0||!Number.isInteger(t.bytes)||t.bytes<=100||
       !/^[a-f0-9]{64}$/.test(t.sha256))throw Error('Unsafe tile metadata');
   }
   manifest=m;ready=true;
   status('Detailed official Oregon surface status READY · categories independent · NOT parcel title, mineral rights or collecting permission.');
   trigger();
  }catch(e){errors.push(String(e));status('Detailed land status unverified: '+String(e)+'. Old approximate map remains the fallback.');trigger();}
 }
 async function get(t){
  if(cache.has(t.path))return cache.get(t.path);
  if(pending.has(t.path)||failed.has(t.path)||pending.size>=6)return null;
  pending.add(t.path);
  try{
   const f=await verifiedFetch('./'+t.path,t.sha256,t.bytes);
   if(f.type!=='FeatureCollection'||f.features?.length!==t.count)throw Error('Land count changed');
   const entries=f.features.map(x=>{
    const s=String(x.properties?.s||'UND'),id=x.properties?.id;
    if(!['Polygon','MultiPolygon'].includes(x.geometry?.type)||!Number.isInteger(id))throw Error('Untrusted polygon record');
    return{g:x.geometry,s,id,b:bbox(x.geometry)};
   });
   cache.set(t.path,entries);trigger();
   return entries;
  }catch(e){failed.add(t.path);errors.push(t.path+' '+String(e));status('Land tile unavailable: '+t.path+'. Unavailable ground remains UNKNOWN.');trigger();return null;}
  finally{pending.delete(t.path);}
 }
 function drawPolygon(ctx,geom,sp){
  const groups=geom.type==='Polygon'?[geom.coordinates]:geom.coordinates;
  ctx.beginPath();
  for(const poly of groups){
   for(const ring of poly){
    let first=true;
    for(const c of ring){const q=sp(c[1],c[0]);if(first){ctx.moveTo(q.x,q.y);first=false;}else ctx.lineTo(q.x,q.y);}
    if(!first)ctx.closePath();
   }
  }
  ctx.fill('evenodd');
  ctx.stroke();
 }
 function render(ctx,{state,screenPoint,visibleBBox}){
  shown=0;if(!enabled||!ready||!state?.width)return;
  const vb=visibleBBox();
  for(const t of manifest.tiles){
   if(!overlaps(t.bbox,vb))continue;
   const entries=cache.get(t.path);
   if(!entries){get(t);continue;}
   for(const o of entries){
    if(!display(o.s)||!overlaps(o.b,vb))continue;
    const c=color(o.s);ctx.save();
    ctx.globalAlpha=opacity*(state.zoom>=13?.25:.16);
    ctx.fillStyle=c;ctx.strokeStyle=c;
    ctx.lineWidth=state.zoom>=13?.80:.55;
    if(state.zoom<10){
      const p=screenPoint(o.b[3],o.b[0]),q=screenPoint(o.b[1],o.b[2]);
      if(Math.abs(q.x-p.x)*Math.abs(q.y-p.y)<1) {ctx.restore();continue;}
    }
    drawPolygon(ctx,o.g,screenPoint);
    ctx.restore();shown++;
   }
  }
  draws++;
 }
 function setCategory(code,on){
  if(!Object.hasOwn(select,code))return false;
  select[code]=!!on;trigger();return true;
 }
 function setOpacity(x){
  const v=Number(x);if(!Number.isFinite(v))return false;
  opacity=Math.max(.05,Math.min(1,v));trigger();return true;
 }
 function pointInRing(lon,lat,ring){
  let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const a=ring[i],b=ring[j];
   if((a[1]>lat)!==(b[1]>lat) && lon<(b[0]-a[0])*(lat-a[1])/(b[1]-a[1])+a[0])yes=!yes;
  }return yes;
 }
 function contains(lon,lat,g){
  const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
  return polys.some(r=>r.length&&pointInRing(lon,lat,r[0])&&!r.slice(1).some(h=>pointInRing(lon,lat,h)));
 }
 async function inspect(lat,lon){
  if(!ready)return{status:'UNVERIFIED'};
  // Shared 0.25-degree cell edges may belong to 2-4 checksum-verified tiles.
  // Selecting only the FIRST intersecting tile falsely declared all such
  // source-covered points UNKNOWN. Intersect all candidates before answering.
  const tiles=manifest.tiles.filter(t=>lon>=t.bbox[0]&&lon<=t.bbox[2]&&lat>=t.bbox[1]&&lat<=t.bbox[3]);
  if(!tiles.length)return{status:'OUTSIDE_DETAILED_COUNTY_COVERAGE'};
  const all=await Promise.all(tiles.map(t=>get(t)));
  if(all.some(entries=>!entries))return{status:'PENDING_OR_TILE_FAILURE'};
  const byId=new Map();
  for(const entries of all)
    for(const x of entries)
      if(x.b[0]<=lon&&x.b[2]>=lon&&x.b[1]<=lat&&x.b[3]>=lat&&contains(lon,lat,x.g))
        byId.set(x.id,x);
  const hits=[...byId.values()];
  return{status:hits.length?'MAPPED_CONTEXT':'UNKNOWN_NOT_PROVEN',
     categories:[...new Set(hits.map(h=>h.s))],sourceIds:hits.map(x=>x.id).slice(0,12),
     warning:'Surface mapping category only. Not a private deed, mineral title, permission to enter or real-time land status.'};
 }
 window.SeraphGeoR143LandStatus={init,render,inspect,setCategory,setOpacity,
   getState:()=>({ready,enabled,selected:{...select},opacity,loaded:cache.size,total:manifest?.tile_count||0,pending:pending.size,failed:failed.size,shown,draws,errors:errors.slice(-6),message:lastMessage,source:manifest?.source||null})};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else void init();
})();
