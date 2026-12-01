'use strict';
/* Seraph Geo R20.2 desktop-only official source context.
 * Warmup required: docs/transfer_packets/SERAPH_MASTER_WARM_HANDOFF.md
 * DOGAMI lidar project extents are NOT proof of pixel coverage, accuracy or contemporary terrain.
 * BLM MLRS PLSS-geocoded case polygons are NOT staked mining claim boundaries, title or collecting permissions.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const PATHS={
  lidar:{url:'./data/r20/dogami_lidar_completed_footprints_r20.geojson',
    digest:'4662d321bf9e54aef3f2cb85de567403d6954f95e367261b78b3739e603df059',
    schema:'SERAPH_GEO_R20_DOGAMI_COMPLETED_LIDAR_PROJECT_FOOTPRINTS_R0',count:29},
  claims:{url:'./data/r20/blm_mlrs_active_claim_screen_r20.geojson',
    digest:'833efadec36da650eebb5f1435622eaa9c0187c93680bec03a2d0c78ce6f672f',
    schema:'SERAPH_GEO_R20_BLM_MLRS_ACTIVE_CLAIM_GEOCODE_SCREEN_R0',count:1944}
 };
 const layers={lidar:{ready:false,error:null,records:[],enabled:false},
               claims:{ready:false,error:null,records:[],enabled:false}};
 const messages={lidar:'Verifying completed survey boundaries...',claims:'Verifying approximate active claim records...'};
 let lastInspection=null,showed={lidar:0,claims:0},lastClipAtZoom=null;
 let exactPointQueryCount=0;
 function el(tag,body,cls){
  const n=document.createElement(tag);if(body!==null&&body!==undefined)n.textContent=String(body);
  if(cls)n.className=cls;return n;
 }
 const status=()=>{const p=$('deskSourceStatus');if(!p)return;
  const l=layers.lidar,c=layers.claims;
  p.textContent='DOGAMI surveys: '+(l.ready?'29 county-clipped project areas verified':l.error?'BLOCKED '+l.error:'verifying')+
   ' · BLM MLRS: '+(c.ready?'1,944 county-clipped case records verified':c.error?'BLOCKED '+c.error:'verifying')+
   '. Snapshot is not live; check source portals before travel.';
 };
 async function readVerified(which){
  const info=PATHS[which];
  const r=await fetch(info.url,{cache:'no-store'});
  if(!r.ok)throw Error('source HTTP '+r.status);
  const raw=await r.arrayBuffer();
  if(!window.isSecureContext||!crypto.subtle)throw Error('secure SHA-256 required');
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)))
    .map(n=>n.toString(16).padStart(2,'0')).join('');
  if(sha!==info.digest)throw Error('source SHA-256 mismatch: '+which);
  const obj=JSON.parse(new TextDecoder().decode(raw));
  if(obj.type!=='FeatureCollection'||obj.properties?.schema!==info.schema||
     obj.features?.length!==info.count)throw Error('unexpected source record format');
  if(obj.features.some(f=>!['Polygon','MultiPolygon'].includes(f.geometry?.type)))
    throw Error('Unexpected source geometry');
  return obj;
 }
 function allRings(geo){
  if(!geo)return [];
  if(geo.type==='Polygon')return geo.coordinates||[];
  if(geo.type==='MultiPolygon')return (geo.coordinates||[]).flat();
  return [];
 }
 function extents(geo){
  const out=[180,90,-180,-90];
  for(const ring of allRings(geo))for(const x of ring){
   if(x.length>=2&&Number.isFinite(x[0])&&Number.isFinite(x[1])){
    out[0]=Math.min(out[0],x[0]);out[1]=Math.min(out[1],x[1]);
    out[2]=Math.max(out[2],x[0]);out[3]=Math.max(out[3],x[1]);
   }
  }
  return out;
 }
 function ringContains(pt,ring){
  let inside=false;
  const x=pt.lon,y=pt.lat;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const a=ring[i],b=ring[j];
   if(((a[1]>y)!==(b[1]>y))&&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]))inside=!inside;
  }
  return inside;
 }
 function polygonContains(pt,rings){return !!rings.length&&ringContains(pt,rings[0])&&!rings.slice(1).some(r=>ringContains(pt,r));}
 function contains(geo,pt){
  if(!geo)return false;
  if(geo.type==='Polygon')return polygonContains(pt,geo.coordinates);
  if(geo.type==='MultiPolygon')return geo.coordinates.some(p=>polygonContains(pt,p));
  return false;
 }
 async function startup(){
  await Promise.all(['lidar','claims'].map(async key=>{
   try{
    const o=await readVerified(key);
    layers[key].records=o.features.map(f=>({...f,bbox:extents(f.geometry)}));
    layers[key].ready=true;
    messages[key]='Verified '+o.features.length+' county-clipped records';
   }catch(e){
    layers[key].error=String(e);
    messages[key]='BLOCKED: '+String(e);
   }
   status();window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
  }));
  const note=$('deskSourceMethod');if(note)note.textContent=
   'Snapshots from official DOGAMI and BLM ArcGIS services, captured Nov 8, 2026 Pacific. This is a research index, not a live title, closure, trail-condition, or surveyed-claim service. Lidar projects overlap and raster coverage varies.';
 }
 function intersect(b,v){return b[0]<v[2]&&b[2]>v[0]&&b[1]<v[3]&&b[3]>v[1];}
 function fillBoundary(ctx,f,screenPoint,fill,stroke){
  const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  let segments=0;
  ctx.save();ctx.fillStyle=fill;ctx.strokeStyle=stroke;ctx.lineWidth=1.25;
  for(const poly of polygons){
   ctx.beginPath();
   for(const ring of poly){
    const safe=ring.length>7000?ring.filter((_,i)=>i%Math.ceil(ring.length/7000)===0):ring;
    if(safe.length<3)continue;
    for(let i=0;i<safe.length;i++){
     const pt=screenPoint(safe[i][1],safe[i][0]);
     if(i===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);
    }
    ctx.closePath();segments+=safe.length;
   }
   if(fill!=='none')ctx.fill('evenodd');
   ctx.stroke();
  }
  ctx.restore();
  return segments;
 }
 function render(ctx,{state,screenPoint,visibleBBox}){
  if(!state||!visibleBBox)return;
  const bbox=visibleBBox();
  if(!Array.isArray(bbox)||bbox.length!==4)return;
  showed={lidar:0,claims:0};
  if(layers.lidar.enabled&&layers.lidar.ready&&state.zoom>=8.6){
   let count=0;
   for(const f of layers.lidar.records){
    if(!intersect(f.bbox,bbox))continue;
    const year=f.properties?.year||0;
    const color=year>=2020?'rgba(40,146,153,.78)':year>=2015?'rgba(60,99,193,.75)':'rgba(68,92,108,.8)';
    fillBoundary(ctx,f,screenPoint,'rgba(53,160,165,.032)',color);count++;
   }
   showed.lidar=count;
  }
  if(layers.claims.enabled&&layers.claims.ready&&state.zoom>=11.3){
   let count=0;
   ctx.save();ctx.setLineDash([5,5]);
   for(const f of layers.claims.records){
    if(!intersect(f.bbox,bbox))continue;
    if(count>=400)break;
    fillBoundary(ctx,f,screenPoint,'rgba(179,39,140,.025)','rgba(179,39,140,.6)');
    count++;
   }
   ctx.restore();
   showed.claims=count;
  }
  const stat=$('deskOverlayStatus');
  if(stat){
   const s=state.zoom<11.3&&layers.claims.enabled?
    'MLRS claim outlines hidden below zoom 11.3 to avoid misleading overlaps.':
    showed.claims===400?'Showing at most 400 nearby approximated claims; zoom in for completeness.':'';
   // Avoid modifying the DOM on every animation frame if text is unchanged.
   const content='Survey polygons in view: '+showed.lidar+' · Claim geometries drawn: '+showed.claims+'. '+s;
   if(stat.textContent!==content)stat.textContent=content;
  }
 }
 function filteredAt(key,pt){
  return layers[key].ready?layers[key].records.filter(f=>
   pt.lon>=f.bbox[0]&&pt.lon<=f.bbox[2]&&pt.lat>=f.bbox[1]&&pt.lat<=f.bbox[3]&&contains(f.geometry,pt)):[];
 }
 function number(n){return Number.isFinite(n)?n.toLocaleString():'unknown';}
 function auditAt(lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<41.8||lat>43.3||lon<-124.7||lon>-122)return null;
  const pt={lat,lon};
  const lidar=filteredAt('lidar',pt).sort((a,b)=>(b.properties.year||0)-(a.properties.year||0));
  const claims=filteredAt('claims',pt);
  const obj={location:{lat,lon},lidar_ready:layers.lidar.ready,claims_ready:layers.claims.ready,
   lidar:lidar.map(f=>({...f.properties})),
   claims:claims.map(f=>({...f.properties})),
   claim_interpretation:'PLSS GEOCODED CASE SCREEN ONLY, NOT claim boundary or legal access determination',
   zero_claim_warning:'Zero intersecting mapped cases does not show an unclaimed site or lawful collecting ground.',
   imagery_note:'Project survey year is not proof a bare-earth raster pixel exists at the point or that buildings/paths remain unchanged.',
   source_age:'Snapshot 2026-11-08 Pacific; source services can update without notice.'};
  lastInspection=obj;
  if($('deskExportSourceReport'))$('deskExportSourceReport').disabled=false;
  if($('deskExportSourceGeoJSON'))$('deskExportSourceGeoJSON').disabled=false;
  const card=$('deskSourceDossier');if(card){
   card.replaceChildren();
   card.append(el('h3','Map-center evidence dossier'));
   card.append(el('p',lat.toFixed(5)+'°, '+lon.toFixed(5)+'° · source footprint overlap only','deskMuted'));
   card.append(el('h4','DOGAMI completed lidar projects'));
   if(!layers.lidar.ready)card.append(el('p','Lidar project data unavailable or failed verification. NO inferred coverage.','deskWarning'));
   else if(lidar.length===0)card.append(el('p','No completed project footprint in this snapshot. Raster coverage is UNKNOWN.','deskWarning'));
   else{
    card.append(el('p',lidar.length+' completed project area(s) intersect point. Newest listed first. Overlap is not per-pixel validation.','deskMuted'));
    for(const f of lidar.slice(0,9)){
     const p=f.properties;const detail=el('div',null,'deskSourceEntry');
     detail.append(el('strong',(p.project||'Unnamed survey')+' · '+(p.year||'year unknown')));
     detail.append(el('p','Acquisition: '+(p.acquisition||'unknown')+' · published project grid: '+(p.cell_size||'unspecified'),'deskMuted'));
     if(p.source_report){
      const a=el('a','Source report on Oregon DOGAMI',null);
      a.href=p.source_report;a.rel='noopener noreferrer';a.target='_blank';
      detail.append(a);
     }
     card.append(detail);
    }
    if(lidar.length>9)card.append(el('p','Additional overlapping projects omitted from display; all are still included in the count.','deskMuted'));
   }
   card.append(el('h4','BLM active mining claim case screening'));
   if(!layers.claims.ready)card.append(el('p','MLRS source unverified. Claim status UNKNOWN.','deskWarning'));
   else if(claims.length===0)card.append(el('p','No mapped MLRS active case intersects this point; NOT evidence of unclaimed land, available mineral rights or safe access.','deskWarning'));
   else{
    card.append(el('p',claims.length+' geocoded active case footprint(s) intersect point. These are PLSS mapping approximations, not claim monuments.','deskWarning'));
    for(const f of claims.slice(0,12)){
     const p=f.properties;
     card.append(el('p',(p.case_serial||'Case number unavailable')+
       ' · '+(p.claim_code==='384201'?'Placer':p.claim_code==='384101'?'Lode':'Other')+
       ' · quality-code '+(p.mapping_quality_code||'unknown'),'deskMuted'));
    }
   }
   const links=el('div',null,'deskSourceLinks');
   const a=el('a','Official BLM MLRS case research');a.href='https://mlrs.blm.gov/s/';a.target='_blank';a.rel='noopener noreferrer';
   const b=el('a','DOGAMI lidar viewer');b.href='https://www.oregon.gov/dogami/lidar/pages/index.aspx';b.target='_blank';b.rel='noopener noreferrer';
   links.append(a,b);card.append(links);
   card.append(el('p','NOT YET CHECKED: private parcel title, permitted right-of-way, current USFS closure orders, real-world gates, withdrawn mineral estate, wild/scenic restrictions, or available surface routes.','deskWarning'));
  }
  return obj;
 }
 async function queryExactLidar(){
  const checkbox=$('deskLidarPointConsent'),button=$('deskLidarPointQuery'),
        result=$('deskLidarPointResult');
  if(window.SERAPH_GEO_PUBLIC_PREVIEW===true||window.SERAPH_GEO_R13_LOCAL_UI_ONLY===true||!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
   if(result)result.textContent='Exact-point local DOGAMI comparison is unavailable in the public preview. No coordinates were sent.';
   if(checkbox)checkbox.checked=false;if(button)button.disabled=true;return false;
  }
  if(!checkbox?.checked){if(result)result.textContent='Explicit exact coordinate consent not enabled.';return false;}
  const point=window.SeraphGeoTest?.getState();
  if(!point||!Number.isFinite(point.lat)||!Number.isFinite(point.lon)){
   if(result)result.textContent='Map center unavailable.';return false;
  }
  if(button)button.disabled=true;
  if(result)result.textContent='Requesting exact-point bare-earth elevation from DOGAMI. The provider receives this coordinate only for this request.';
  try{
   exactPointQueryCount++;
   const res=await fetch('/api/lidar_point',{method:'POST',
    headers:{'Content-Type':'application/json','X-Seraph-Exact-Point-Consent':'explicit-user-click'},
    body:JSON.stringify({lat:point.lat,lon:point.lon,consent:true}),cache:'no-store'});
   const data=await res.json();
   if(!res.ok||data.schema!=='SERAPH_GEO_R20_DOGAMI_LIDAR_POINT_COMPARISON'){
    throw Error(data.error||'Remote elevation response unavailable');
   }
   if(result){
    result.replaceChildren();
    result.append(el('strong','DOGAMI bare earth: '+data.source_elevation_ft.toFixed(2)+' ft ('+
     data.source_elevation_m.toFixed(2)+' m)'));
    result.append(el('p','Offline USGS 30-meter: '+data.local_usgs_30m_elevation_m.toFixed(2)+
     ' m · Difference: '+data.difference_lidar_minus_30m_m.toFixed(2)+' m.','deskMuted'));
    result.append(el('p','This difference does not measure survey accuracy, does not identify obstacles, and cannot verify that a route exists. DOGAMI identify returns no acquisition year for the sampled pixel.','deskWarning'));
   }
   return data;
  }catch(e){
   if(result)result.textContent='Official point comparison unavailable: '+String(e)+
    '. No high-resolution result will be inferred.';
   return false;
  }finally{
   // Require a new, deliberate checkbox opt-in for each coordinate disclosure.
   if(checkbox)checkbox.checked=false;
   if(button)button.disabled=true;
  }
 }
 function downloadLocal(filename,content,type){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=filename;
  a.style.display='none';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function exportSourceDossier(kind){
  const d=lastInspection;
  if(!d)return false;
  const clean=v=>String(v===null||v===undefined?'Unknown':v).replace(/[\r\n\t]/g,' ').slice(0,240);
  const loc=d.location;
  if(kind==='geojson'){
   const feat={type:'Feature',geometry:{type:'Point',coordinates:[loc.lon,loc.lat]},
     properties:{classification:'RESEARCH_ONLY_NOT_RIGHT_OF_ENTRY',
      screen_asof:'2026-11-08 Pacific',
      completed_lidar_projects:d.lidar.map(x=>({project:clean(x.project),year:x.year,acquisition:clean(x.acquisition)})),
      mapped_active_claim_cases:d.claims.map(x=>clean(x.case_serial)),
      evidence:'DOGAMI completed project metadata and BLM geocoded case screening only',
      warning:'MLRS polygons are not surveyed claims; none shown does not mean unclaimed land; verify permissions and closures.'}};
   downloadLocal('seraph_geo_research_evidence_point.geojson',
     JSON.stringify({type:'FeatureCollection',features:[feat]},null,2)+'\n','application/geo+json');
   return true;
  }
  const lines=[
   '# Seraph Geo R20.2 — official source evidence dossier','',
   'Classification: **RESEARCH ONLY — NOT AN ACCESS PERMIT OR CLAIM BOUNDARY SURVEY**','',
   'Selected point (WGS84): '+loc.lat.toFixed(6)+', '+loc.lon.toFixed(6),
   'Source snapshot date: 2026-11-08 Pacific','',
   '## Completed DOGAMI lidar survey project footprints',
   'Source: https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/DOGAMI_Lidar_Project_Status/MapServer',
   'Project footprint intersections: '+d.lidar.length,
   ...(d.lidar.length?d.lidar.map(p=>'- '+clean(p.project)+' ('+clean(p.year)+'); acquisition '+clean(p.acquisition)+
      '; source grid '+clean(p.cell_size)+(p.source_report?'; '+p.source_report:'')):
      ['- No completed project intersection in local snapshot. High-resolution raster coverage is UNKNOWN.']),
   '',
   '## Mapped BLM MLRS active case screening',
   'Source: https://nlsdbpubgis.blm.gov/arcgis/rest/services/Mining_Claims/MiningClaims/MapServer/1',
   'Mapped intersecting active case geometries: '+d.claims.length,
   ...(d.claims.length?d.claims.map(p=>'- Case '+clean(p.case_serial)+'; code '+clean(p.claim_code)+
      '; PLSS mapping quality code '+clean(p.mapping_quality_code)):
      ['- No mapped intersection. This does NOT prove land is unclaimed or open to mineral entry.']),
   '',
   '## Unverified restrictions and decisions',
   '- Ownership and private parcel title: UNKNOWN',
   '- Mineral estate and claim monuments: UNKNOWN',
   '- Current Forest Service closures and motor vehicle restrictions: NOT VERIFIED',
   '- Gates, bridge conditions, protected areas, hazards and passability: NOT VERIFIED',
   '- Candidate footpaths, deer trails and high-value ore concentration: NOT ESTABLISHED',
   '- Survey vintage is not the same as the actual raster pixel capture year',
   '- User is responsible for independent permission research and field safety review',
   '','This document was created locally and includes the exact point. Do not distribute without reviewing its location/privacy sensitivity.',''
  ];
  downloadLocal('seraph_geo_research_source_dossier.md',lines.join('\n'),'text/markdown');
  return true;
 }
 window.SeraphGeoLaptopSourceIntelligence={
  render,auditAt,queryExactLidar,exportSourceDossier,
  getState:()=>({lidar:{ready:layers.lidar.ready,error:layers.lidar.error,count:layers.lidar.records.length,enabled:layers.lidar.enabled},
   claims:{ready:layers.claims.ready,error:layers.claims.error,count:layers.claims.records.length,enabled:layers.claims.enabled},
   shown:{...showed},lastInspected:!!lastInspection,exactPointQueries:exactPointQueryCount})
 };
 document.addEventListener('DOMContentLoaded',()=>{
  const a=$('deskLidarFootprints'),b=$('deskClaimFootprints');
  if(a)a.addEventListener('change',()=>{layers.lidar.enabled=a.checked;window.dispatchEvent(new Event('seraph-geo-r19-refresh'));});
  if(b)b.addEventListener('change',()=>{layers.claims.enabled=b.checked;window.dispatchEvent(new Event('seraph-geo-r19-refresh'));});
  const inspect=$('deskInspectCenter');
  if(inspect)inspect.addEventListener('click',()=>{
   const point=window.SeraphGeoTest?.getState();
   if(point)auditAt(point.lat,point.lon);
  });
  const pointOpt=$('deskLidarPointConsent'),pointBtn=$('deskLidarPointQuery');
  if(pointOpt)pointOpt.addEventListener('change',()=>{if(pointBtn)pointBtn.disabled=!pointOpt.checked;});
  if(pointBtn)pointBtn.addEventListener('click',queryExactLidar);
  const md=$('deskExportSourceReport'),geo=$('deskExportSourceGeoJSON');
  if(md)md.addEventListener('click',()=>exportSourceDossier('markdown'));
  if(geo)geo.addEventListener('click',()=>exportSourceDossier('geojson'));
  status();startup();
 });
})();
