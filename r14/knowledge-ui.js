'use strict';
/* Seraph Geo R14: local original-source research dossiers, up to 8K characters
 * per selected location, with evidence-separated categories. No new sampling
 * or claimability inference; original source documents are linked, not scraped.
 */
(()=>{
 const MANIFEST='./r14/source/knowledge_manifest_r14.json';
 const SOURCE_MANIFEST_SHA='3984bd5a908fff788d95c56d7e54826dbd9cef529d6f0c82446de6952b41d5dd',MANIFEST_BYTES=2397;
 const FILE_PREFIX='./r14/source/';
 const $=id=>document.getElementById(id),E=(type,content,cls)=>{
  const el=document.createElement(type);if(content!==undefined)el.textContent=String(content);
  if(cls)el.className=cls;return el;
 };
 const cache={},pending={},errors=[];
 let manifest=null,ready=false,renderCount=0,loadedRecords=0,capped=0;
 function hash(buf){return crypto.subtle.digest('SHA-256',buf).then(v=>[...new Uint8Array(v)].map(a=>a.toString(16).padStart(2,'0')).join(''));}
 async function fetchPinned(path,exact){
  if(!isSecureContext||!crypto?.subtle)throw Error('Source verification requires secure local browser');
  if(!path.startsWith('r14/source/'))throw Error('Unrecognized knowledge path');
  const response=await fetch('./'+path,{cache:'no-store'});
  if(!response.ok)throw Error('Local research record HTTP '+response.status);
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength!==exact.bytes||await hash(bytes)!==exact.sha256)throw Error('Local knowledge source SHA mismatch '+path);
  return JSON.parse(new TextDecoder().decode(bytes));
 }
 async function startup(){
  try{
   const bytes=await (await fetch(MANIFEST,{cache:'no-store'})).arrayBuffer();
   if(bytes.byteLength!==MANIFEST_BYTES||await hash(bytes)!==SOURCE_MANIFEST_SHA)throw Error('Knowledge manifest SHA mismatch');
   const j=JSON.parse(new TextDecoder().decode(bytes));
   if(j.schema!=='SERAPH_GEO_R14_FIELD_KNOWLEDGE_MANIFEST_V1'||j.max_chars_per_location!==8000||j.total_location_entries!==3271)
    throw Error('Source catalog identity/count did not match');
   manifest=j;ready=true;
  }catch(e){errors.push(String(e));}
 }
 async function shard(kind){
  if(!ready)throw Error('Knowledge manifest is not verified');
  const path='r14/source/'+(kind==='source'?'original_source_library_r14.json':'dossiers_'+kind+'_r14.json');
  if(!manifest.files[path])throw Error('Knowledge source not allowlisted');
  if(cache[kind])return cache[kind];
  if(!pending[kind])pending[kind]=fetchPinned(path,manifest.files[path]).then(x=>{
   if(kind!=='source'&&(x.schema!=='SERAPH_GEO_R14_LOCATION_DOSSIERS_V1'||x.record_count!==manifest.counts[kind]))
    throw Error('Unexpected research location count for '+kind);
   cache[kind]=x;loadedRecords+=Object.keys(x.records||{}).length;return x;
  }).catch(e=>{errors.push(String(e));throw e;}).finally(()=>{delete pending[kind];});
  return pending[kind];
 }
 function textrow(label,value){
  if(value===null||value===undefined||value===''||(Array.isArray(value)&&!value.length))return null;
  const p=E('p',undefined,'r14DossierRow');p.append(E('strong',label+': '));
  const actual=Array.isArray(value)?value.join('; '):typeof value==='object'?JSON.stringify(value):String(value);
  p.append(document.createTextNode(actual));return p;
 }
 function addRows(container,rows){
  for(const [label,value] of rows){const p=textrow(label,value);if(p)container.append(p);}
 }
 function subsection(title,body,open=false){
  const box=E('details',undefined,'r14DossierSection');box.open=!!open;box.append(E('summary',title));
  addRows(box,body);return box;
 }
 function sourceDocs(root,records){
  const target=E('details',undefined,'r14DossierSection');target.append(E('summary','Original source libraries and documentation'));
  const ul=E('ul');
  const listed=new Set();
  for(const s of records){
   const link=records.find(x=>x.id===s.id);
   if(!link||listed.has(link.id))continue;
   listed.add(link.id);
   const li=E('li'),a=E('a',link.title+' ('+(link.publisher||'original publisher')+')');
   a.href=link.url;a.rel='noopener noreferrer';a.target='_blank';
   const note=E('small',' — '+String(link.offline||'online original document reference'));
   li.append(a,note);ul.append(li);
  }
  target.append(ul);root.append(target);
 }
 function dossierTextCap(section,limit){
  // Excludes its separate field guide and buttons; work from independent
  // source records, never from speculative generated text.
  let text=section.textContent||'';
  if(text.length<=limit)return;
  for(const box of [...section.querySelectorAll('.r14DossierSection')].reverse()){
   if(text.length<=limit)break;
   const size=box.textContent.length;
   box.remove();text=section.textContent;
   capped++;
  }
  if(text.length>limit){
   const before=section.querySelector('.r14DossierSummary');
   if(before&&before.textContent.length>220)before.textContent=before.textContent.slice(0,220)+'…';
  }
  const note=E('small','Dossier view '+Math.min(limit,section.textContent.length).toLocaleString()+
    ' / '+limit.toLocaleString()+' character budget. Detailed raw sources stay in the downloadable library.','r14DossierLength');
  section.append(note);
 }
 function dateLabel(s){
  return s?.individual_record_date_verified?s.individual_record_established_at:
   'Not supplied or verified; snapshot '+(s?.dataset_downloaded_utc||'unknown')+' is NOT the claim or mine establishment date';
 }
 function display(record){
  const source=record.source_record||{},road=record.nearest_osm_road,water=record.nearest_osm_waterway,
   geo=record.mapped_geology||{},type=record.kind;
  const wrap=E('section',undefined,'r14Dossier');wrap.id='r14Dossier';wrap.dataset.recordId=record.id;
  wrap.append(E('h3','Location research dossier'));
  wrap.append(E('p',record.name+' • '+type+' • original source & map evidence','r14DossierSummary'));
  const callout=E('p','Original-source field dossier, not a verified discovery, current ownership determination, accessible route, or sampling authorization.','r14DossierCaveat');
  wrap.append(callout);
  const claims=record.active_mapped_blm_case_hits||0,withdrawals=record.withdrawal_screen_hits||0;
  if(claims||withdrawals)wrap.append(E('p',
    'Mapped BLM screen: '+claims+' approximate active-claim case intersection(s), '+withdrawals+
    ' withdrawal-screen intersection(s). Do not infer public collecting rights.','r14DossierAlert'));
  addRows(wrap,[['Map coordinates (WGS84)',record.lat.toFixed(6)+', '+record.lon.toFixed(6)],
   ['Evidence classification',record.record_details?.historical_note||record.record_details?.hypothesis_or_history],
   ['Original source',source.publisher+' — '+source.publication],
   ['Original publication year',source.publication_year??'Not established'],
   ['Individual mine/claim established',dateLabel(source)]]);
  const o=record.original_fields||{};
  wrap.append(subsection('Recorded minerals and historical documents',[
   ['Historical commodities',o.Commodity||o.commodities],
   ['Other ore/material mentions',o.OreMaterial||o.CommoditiesProduced],
   ['Map candidate materials (hypotheses only)',o.atlasHypotheses||o.commonNames],
   ['Report type/deposit',o.DepositType||o.Type||o.source_types],
   ['Original source ID',o.MILO_ID||o.milo_id||o.OBJECTID||record.id],
   ['District',o.MiningDistrict],
   ['Topo 1:24,000 map',o.TopoMap24k],
   ['Historical cited reference',o.FullReference1],
   ['Source observation note',o.uncertainty||o.note||o.priority_basis]
  ],true));
  wrap.append(subsection('Mapped bedrock, lithology, and geologic setting',[
   ['DOGAMI mapped unit',geo.MapUnitName||geo.MapUnit],
   ['Unit lithology',geo.ThematicLithology],
   ['Geologic age (NOT claim filing date)',geo.ThematicAge],
   ['Formation',geo.ThematicFormation],
   ['OGDC-8 source identifier',geo.DataSourceID],
   ['Map feature display confidence',geo.IdentityConfidence],
   ['Geology limitations',record.mapped_geology_note],
   ['Source bedrock association',o.bedrock_units||o.setting]
  ],true));
  wrap.append(subsection('Hydrology, terrain, and historical context',[
   ['Closest mapped OSM waterway',water?.name||water?.type||'No local mapped waterway found within search radius'],
   ['Waterway type',water?.type],
   ['Approx. straight-line water distance (m)',water?.straight_line_distance_m],
   ['Nearby historical MILO records within 5 km',record.historical_milo_records_within_5km],
   ['Original atlas nearby MILO notes',o.miloRecords5km||o.miloTopCommodities],
   ['Terrain evidence', 'Offline USGS topography covers this regional map; no field LiDAR ground-truth, current hazard assessment or hydraulic connection inferred'],
   ['Interpretive warning','Nearby stream and rock units are not evidence that a deposit is exposed or recoverable']
  ]));
  wrap.append(subsection('Roads, trail access, and navigation',[
   ['Nearest mapped OSM road or track',road?.name||road?.type||'No local road found within search radius'],
   ['OSM road category',road?.type],
   ['OSM surface',road?.surface],
   ['OSM mapped access restriction',road?.access||'Not provided; UNKNOWN'],
   ['Motor vehicle attribute',road?.motor_vehicle||'Not recorded; UNKNOWN'],
   ['Straight-line distance to mapped road (m)',road?.straight_line_distance_m],
   ['Road reference',road?.reference],
   ['Original atlas straight-line road distance',o.roadDistanceM],
   ['Access reality',record.land_access],
   ['Limitations',record.road_source_note]
  ]));
  wrap.append(subsection('Claim / mineral estate / restrictions',[
   ['Mapped BLM active case intersections',claims],
   ['Case serials in local archival screen',record.active_case_serials],
   ['BLM withdrawal-screen intersections',withdrawals],
   ['Withdrawals',record.withdrawal_names],
   ['Claim geometry limits',record.claim_source_note],
   ['Access clearance','Not provided; no collecting authorization inferred, even when the snapshot shows no mapped claim'],
   ['Source review date',record.as_of]
  ]));
  wrap.append(subsection('Original dataset and provenance',[
   ['Source record type',type],
   ['Dataset acquired',source.dataset_downloaded_utc],
   ['Source feature ID',record.id],
   ['Associated OGDC-8 geometry',record.mapped_geology_ref],
   ['MILO record count is not ore concentration','Research frequency reflects reporting, not precious-metal abundance'],
   ['Full accuracy disclaimer','Historical source coordinates, general road geometry, mined-land maps, and simplifications are not location surveys']
  ]));
  const nav=E('div',undefined,'r14DossierActions');
  const preview=E('button','Directions inside Seraph Geo');preview.type='button';preview.addEventListener('click',()=>window.SeraphGeoR14Directions?.chooseDestination?.(record.lat,record.lon,record.name));
  const google=E('button','Google Maps (online)');google.type='button';google.addEventListener('click',()=>window.SeraphGeoR14Directions?.openGoogleMaps?.(record.lat,record.lon));
  const save=E('button','Save location dossier');save.type='button';save.addEventListener('click',()=>{
   // Export a single source-grounded, <=8000-character report, no GPS origin.
   const title=record.name.replace(/[^a-z0-9]+/gi,'_').slice(0,45)||'location';
   const text=wrap.textContent.slice(0,8000);
   const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
   const a=E('a');a.href=url;a.download='SeraphGeo_'+title+'_dossier.txt';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  nav.append(preview,google,save);wrap.append(nav);
  dossierTextCap(wrap,8000);
  return wrap;
 }
 function renderAsync(root,kind,id){
  const key=kind==='poi'?'poi':kind==='milo'?'milo':'atlas';
  const previous=root.querySelector('#r14Dossier');previous?.remove();
  const placeholder=E('p','Loading verified local research dossier…','r14DossierLoading');
  root.append(placeholder);
  (async()=>{
   try{
    if(!ready){for(let i=0;i<100&&!ready;i++)await new Promise(ok=>setTimeout(ok,90));}
    if(!ready)throw Error(errors.join(', ')||'Manifest missing');
    const [sh,docs]=await Promise.all([shard(key),shard('source')]);
    const record=sh.records[id];if(!record)throw Error('No exact source-backed record for '+key+':'+id);
    // A user switching POIs must not receive stale asynchronous details.
    if(!root.isConnected||!placeholder.isConnected||root.dataset.r14ResearchKey!==key+':'+id)return;
    placeholder.remove();
    const out=display(record);
    if(docs.entries?.length){
     const details=E('details',undefined,'r14DossierSection');details.append(E('summary','Open official original documents and GIS sources'));
     const ul=E('ul');
     for(const obj of docs.entries){
      const li=E('li'),link=E('a',obj.title+' — '+String(obj.offline||'online reference'));
      link.href=obj.url;link.rel='noopener noreferrer';link.target='_blank';
      li.append(link);ul.append(li);
     }
     details.append(ul);out.append(details);
     dossierTextCap(out,8000);
    }
    root.append(out);renderCount++;
   }catch(e){errors.push(String(e));placeholder.textContent='Research dossier unavailable: '+String(e)+'. Original map sources remain available.';}
  })();
 }
 function renderForPOI(root,poi){
  const key=String(poi.id);root.dataset.r14ResearchKey='poi:'+key;
  renderAsync(root,'poi',key);return true;
 }
 function renderForDetail(root,type,props,item){
  if(type==='unit'||type==='saved')return false;
  const id=type==='milo'?String(props.MILO_ID||''):type==='site'?String(props.id||''):'';
  if(!id)return false;
  const kind=type==='milo'?'milo':'atlas';
  root.dataset.r14ResearchKey=kind+':'+id;renderAsync(root,kind,id);return true;
 }
 window.SeraphGeoR14Knowledge={
  getState:()=>({ready,error:errors.slice(),loadedRecords,renderCount,capped,sourceCount:manifest?.total_location_entries||0,maxCharacters:8000,cachedShards:Object.keys(cache)}),
  renderForPOI,renderForDetail,
  getRecord:async(kind,id)=>(await shard(kind)).records[id]||null,
  getOriginalSources:async()=>(await shard('source')).entries
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startup,{once:true});
 else startup();
})();
