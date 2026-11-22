'use strict';
/* R20.4 private laptop mineral entry STATUS SCREEN, not claimable-land certification.
 * Exact polygons from BLM SMA regional snapshot, MLRS PLSS mapped active claims, official withdrawal cases.
 * Source mosaics are independent; no-mapped-claims != unclaimed != open-to-mineral-entry.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const SOURCES={
  withdrawals:{url:'./data/r20/blm_or_withdrawals_screen_r204.geojson',
    sha:'6961192d860f7e77988278024ecb5fbeb9a0fb271315b4e8dbbe19e16d404b94',count:304},
  claims:{url:'./data/r20/blm_mlrs_active_claim_screen_r20.geojson',
    sha:'833efadec36da650eebb5f1435622eaa9c0187c93680bec03a2d0c78ce6f672f',count:1944},
  josephine:{url:'./data/r19/access/sma/blm_sma_josephine.geojson',count:5},
  jackson:{url:'./data/r19/access/sma/blm_sma_jackson.geojson',count:8}
 };
 const BLM_PREF_KEY='sg-r14-2-blm-surface-default-on-v1';
 const blmPreference=(()=>{try{return localStorage.getItem(BLM_PREF_KEY)!=='off';}catch{return true;}})();
 let datasets={blm:[],withdrawals:[],claims:[]},errors=[],ready=false,
  visible={blm:blmPreference,withdrawals:true,claims:true},shown={blm:0,withdrawals:0};
 const ringIn=(p,ring)=>{
  let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const a=ring[i],b=ring[j];
   if((a[1]>p.lat)!==(b[1]>p.lat)&&p.lon<(b[0]-a[0])*(p.lat-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }return inside;
 };
 const contains=(g,p)=>{
  if(!g)return false;
  const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
  return polys.some(rings=>rings.length&&ringIn(p,rings[0])&&!rings.slice(1).some(h=>ringIn(p,h)));
 };
 function envelope(g){
  let a=[180,90,-180,-90];
  const walk=x=>{
   if(!Array.isArray(x))return;
   if(x.length>=2&&Number.isFinite(x[0])&&Number.isFinite(x[1])){
    a[0]=Math.min(a[0],x[0]);a[1]=Math.min(a[1],x[1]);
    a[2]=Math.max(a[2],x[0]);a[3]=Math.max(a[3],x[1]);
   }else for(const k of x)walk(k);
  };
  walk(g?.coordinates);return a;
 }
 function indexed(f){return {geometry:f.geometry,properties:f.properties||{},bbox:envelope(f.geometry)};}
 async function digest(raw){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)))
    .map(n=>n.toString(16).padStart(2,'0')).join('');
 }
 async function loadFile(meta,expectedHash){
  const response=await fetch(meta.url,{cache:'no-store'});if(!response.ok)throw Error('Source HTTP '+response.status);
  const raw=await response.arrayBuffer();if(await digest(raw)!==expectedHash)throw Error('Source SHA-256 mismatch');
  const j=JSON.parse(new TextDecoder().decode(raw));
  if(j.type!=='FeatureCollection'||j.features?.length!==meta.count)throw Error('Source count mismatch');
  return j.features.map(indexed);
 }
 async function startup(){
  try{
   if(!window.isSecureContext||!crypto.subtle)throw Error('Secure digest support required');
   const manifestRaw=await(await fetch('./data/r19/access/sma/blm_sma_r19_manifest.json',{cache:'no-store'})).arrayBuffer();
   if(await digest(manifestRaw)!=='48db7a4859f7c1ef0114c9a719e630090047b387cd7770ae1c96450009faab02')throw Error('SMA manifest invalid');
   const m=JSON.parse(new TextDecoder().decode(manifestRaw));
   if(m.schema!=='SERAPH_GEO_R19_BLM_SMA_BOUNDARY_SCREENING')throw Error('SMA schema changed');
   const [a,b,c,d]=await Promise.all([
    loadFile(SOURCES.josephine,m.counties.Josephine.sha256),
    loadFile(SOURCES.jackson,m.counties.Jackson.sha256),
    loadFile(SOURCES.withdrawals,SOURCES.withdrawals.sha),
    loadFile(SOURCES.claims,SOURCES.claims.sha)
   ]);
   datasets.blm=[...a,...b].filter(f=>f.properties.ADMIN_AGENCY_CODE==='BLM');
   datasets.withdrawals=c;datasets.claims=d;
   if(datasets.blm.length!==2)throw Error('Unexpected BLM agency count');
   ready=true;
   const el=$('deskBLMResearchStatus');
   if(el)el.textContent='Verified BLM management areas, 304 withdrawal case footprints and 1,944 mapped active-claim case geometries. No claimable parcel has been certified.';
  }catch(e){
   ready=false;errors.push(String(e));
   const el=$('deskBLMResearchStatus');
   if(el)el.textContent='BLM entry screening unavailable: '+String(e)+'; NO unverified area may be marked claimable.';
  }
  window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 }
 function pointRecords(key,p){
  if(!ready)return[];
  return datasets[key].filter(f=>p.lon>=f.bbox[0]&&p.lon<=f.bbox[2]&&p.lat>=f.bbox[1]&&p.lat<=f.bbox[3]&&contains(f.geometry,p));
 }
 function assess(lat,lon){
  const p={lat,lon};
  if(!ready)return {status:'UNKNOWN_SOURCE_UNVERIFIED',color:'gray',blm:false,claims:[],withdrawals:[],note:'BLM evidence files not verified; cannot assess mineral availability.'};
  const managed=pointRecords('blm',p);
  const claims=pointRecords('claims',p).map(f=>({
   case_serial:f.properties.case_serial,claim_code:f.properties.claim_code,mapping_quality:f.properties.mapping_quality_code
  }));
  const withdrawals=pointRecords('withdrawals',p).map(f=>({
   case:f.properties.CSE_NR,name:f.properties.WDL_NAME,mineral_seg_code:f.properties.MIN_SEG,
   surface_seg_code:f.properties.SURFACE_SEG,disposition_code:f.properties.CASE_DISP
  }));
  let status='NOT_ESTABLISHED';
  if(managed.length&&claims.length)status='BLM_MANAGED_APPROX_CLAIM_OVERLAP';
  else if(managed.length&&withdrawals.length)status='BLM_MANAGED_WITHDRAWAL_REVIEW';
  else if(managed.length)status='BLM_MANAGED_UNVERIFIED_MINERAL_ENTRY';
  else if(claims.length||withdrawals.length)status='OUTSIDE_BLM_SMA_WITH_CASE_FLAGS';
  return {status,blm:managed.length>0,claims,withdrawals,
   published_screen:'2026-11-08 research snapshots; live records and ground monuments must be rechecked',
   mineral_entry:'NOT CERTIFIED',
   note:'A BLM surface-management designation does not establish federally owned locatable minerals, current mineral-entry status, absence of prior claims, claim monuments, or route permission.'};
 }
 function overlap(a,b){return a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];}
 function geometry(ctx,feature,project,fill,stroke,dashed,emphasizeBLM=false,zoom=0){
  const ge=feature.geometry;
  const ps=ge.type==='Polygon'?[ge.coordinates]:ge.coordinates;
  ctx.save();ctx.fillStyle=fill;ctx.strokeStyle=emphasizeBLM?'rgba(15,39,33,.94)':stroke;ctx.lineWidth=emphasizeBLM?4.3:1.35;
  if(dashed)ctx.setLineDash([5,6]);
  let segments=0;
  for(const poly of ps){
   ctx.beginPath();
   let loX=Infinity,loY=Infinity,hiX=-Infinity,hiY=-Infinity;
   for(const ring of poly){
    if(!ring.length)continue;
    // Map-space clipping is performed by selecting only polygons whose bounding boxes overlap the viewport.
    for(let i=0;i<ring.length;i++){
     const pt=project(ring[i][1],ring[i][0]);
     loX=Math.min(loX,pt.x);loY=Math.min(loY,pt.y);
     hiX=Math.max(hiX,pt.x);hiY=Math.max(hiY,pt.y);
     if(i===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);
    }
    ctx.closePath();segments+=ring.length;
   }
   if(fill!=='none')ctx.fill('evenodd');
   // Deconflict: at regional scales, thousands of tiny generalized SMA
   // rectangles formed a bright screen-wide grid over geology, POIs and
   // claim warnings. Keep the amber surface wash but draw perimeter lines
   // only for major readable patches. On zoomed field maps, show individual
   // source parcel-screen outlines again. No polygons are discarded.
   const outline=!emphasizeBLM||zoom>=12.2||
     ((hiX-loX)>=110&&(hiY-loY)>=95);
   if(outline)ctx.stroke();
   if(outline&&emphasizeBLM){
    // Crisp dual outline: dark exterior separates the agency perimeter
    // from lithology, then amber inner stroke marks BLM administration.
    ctx.strokeStyle=stroke;ctx.lineWidth=2.25;ctx.setLineDash([]);ctx.stroke();
   }
  }
  ctx.restore();return segments;
 }
 function render(ctx,{state,screenPoint,visibleBBox}){
  shown={blm:0,withdrawals:0};
  if(!ready||!state||state.zoom<9.0)return;
  const view=visibleBBox();
  if(visible.blm&&!window.SeraphGeoR143LandStatus?.getState?.().ready){
   for(const f of datasets.blm){
    if(!overlap(f.bbox,view))continue;
    geometry(ctx,f,screenPoint,'rgba(243,189,76,.15)','rgba(255,217,104,.97)',false,true,state.zoom);
    shown.blm++;
   }
  }
  if(visible.withdrawals){
   let n=0;
   for(const f of datasets.withdrawals){
    if(!overlap(f.bbox,view))continue;
    if(n>=250)break;
    geometry(ctx,f,screenPoint,'rgba(175,55,48,.10)','rgba(188,58,54,.67)',true);
    n++;
   }shown.withdrawals=n;
  }
 }
 function setLayer(name,flag){
  if(!Object.hasOwn(visible,name))return false;
  if(name==='claims'&&!flag)return false; // Operator mandate: claims screening always ON.
  visible[name]=!!flag;
  if(name==='blm'){
   try{localStorage.setItem(BLM_PREF_KEY,visible.blm?'on':'off');}catch{}
   window.dispatchEvent(new CustomEvent('seraph-geo-r14-2-blm-change',{
    detail:{enabled:visible.blm,sourceReady:ready,areas:datasets.blm.length}
   }));
  }
  if(name==='claims'){
   const box=$('deskClaimFootprints');
   if(box&&box.checked!==visible.claims){box.checked=visible.claims;box.dispatchEvent(new Event('change',{bubbles:true}));}
  }
  window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
  return true;
 }
 window.SeraphGeoLaptopClaimResearch={
  assess,setLayer,render,
  getState:()=>({ready,errors:errors.slice(),visible:{...visible},shown:{...shown},
    blmAreas:datasets.blm.length,withdrawalCases:datasets.withdrawals.length,claimCases:datasets.claims.length,
    certifiedClaimableParcels:0,defaultBLMSurfaceVisible:blmPreference,blmDisplaySource:'R19 regional SMA generalized BLM administration, not surveyed title'})
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startup,{once:true});
 else startup();
})();
