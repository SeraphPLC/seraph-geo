/* Seraph Geo: source-bound historical fossil collections, not collecting sites.
 * PBDB 2026-11-19 snapshot: 18 collections / 99 described occurrences.
 * Coordinates are source-reported and may be generalized or estimated.
 */
'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const API=()=>window.SeraphGeoTest;
 const PATH='./data/r143/fossils_jackson_josephine_pbdb_20261119.geojson';
 const SOURCE_BYTES=25833;
 const SOURCE_SHA256='dfb845a5fbcff9c3556e229c0b56ed10013c36492e271a3504ff7a016ef20a7f';
 const KEY='sg-r143-pbdb-fossils-enabled';
 let ready=false,enabled=false,problem=null,features=[],visible=[],selected=null;
 const pins=new Map();
 const app=$('app'),map=$('map');
 if(!app||!map)return;
 const box=document.createElement('section');
 box.id='sgFossilDetails';box.className='sgFossilDetails hidden';
 box.setAttribute('role','dialog');box.setAttribute('aria-label','Fossil collection source details');
 app.append(box);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const redraw=()=>API()?.requestDraw?.();
 const notify=()=>window.dispatchEvent(new CustomEvent('seraph-geo-fossils-change',{
  detail:{ready,enabled,count:features.length,visibleCount:visible.length,problem}
 }));
 function paragraph(text){box.append(el('p',text));}
 function show(feature){
  if(!feature)return false;
  const p=feature.properties||{};
  selected=feature.id;box.replaceChildren();
  const head=el('div');head.className='sgFossilHead';
  const title=el('strong',p.name||feature.id),close=el('button','Close');
  close.type='button';close.addEventListener('click',()=>box.classList.add('hidden'));
  head.append(title,close);box.append(head);
  paragraph('PBDB fossil collection · '+(p.county||'Unknown')+' County, Oregon');
  paragraph('Reported age: '+(p.age_interval||'unspecified')+
   (Number.isFinite(p.early_age_ma)&&Number.isFinite(p.late_age_ma)?
    ' · '+p.early_age_ma+'–'+p.late_age_ma+' million years ago':''));
  if(p.formation)paragraph('Reported rock unit / formation: '+p.formation);
  paragraph('Occurrences represented: '+(p.occurrences?.length||0)+
   ' · PBDB reference '+(p.reference_id||'not supplied'));
  paragraph('Coordinate resolution: '+(p.geographic_resolution||'not supplied')+
   '. Source coordinates may be approximate, rounded or estimated.');
  const taxa=(p.occurrences||[]).slice(0,15);
  if(taxa.length){
   const h=el('strong','Documented fossil identifications');box.append(h);
   const list=el('ul');
   for(const row of taxa)list.append(el('li',row.identification||row.taxon||'Unspecified fossil'));
   box.append(list);
   if((p.occurrences||[]).length>taxa.length)paragraph('+'+(p.occurrences.length-taxa.length)+' additional PBDB occurrences; see original source.');
  }
  paragraph('Research reference only. A recorded locality is not a surveyed find spot, excavation permit, mineral claim or access authorization.');
  const link=el('a','Open original PBDB collection record');
  link.href=p.source_url||'https://paleobiodb.org/';link.target='_blank';link.rel='noopener noreferrer';box.append(link);
  const attribution=el('a','Source attribution, data changes and collecting cautions');
  attribution.href='./DATA_LICENSES.md';attribution.target='_blank';attribution.rel='noopener noreferrer';box.append(attribution);
  box.classList.remove('hidden');return true;
 }
 function render(ctx,{state,screenPoint}={}){
  visible=[];
  for(const pin of pins.values())pin.hidden=true;
  if(!ready||!enabled||!ctx||!state||!screenPoint||state.zoom<9)return;
  const m=map.getBoundingClientRect(),a=app.getBoundingClientRect();
  for(const f of features){
   const c=f.geometry.coordinates,pt=screenPoint(c[1],c[0]);
   if(pt.x< -20||pt.y< -20||pt.x>state.width+20||pt.y>state.height+20)continue;
   const pin=pins.get(f.id);
   // A stable, focusable source-record marker: never a moving cluster centroid.
   if(pin){
    pin.style.left=(m.left-a.left+pt.x)+'px';
    pin.style.top=(m.top-a.top+pt.y)+'px';
    pin.hidden=false;
   }
   visible.push({id:f.id,x:pt.x,y:pt.y,feature:f});
  }
 }
 function setEnabled(on){
  if(on&&!ready)return false;
  enabled=!!on;
  if(!enabled){visible=[];for(const pin of pins.values())pin.hidden=true;box.classList.add('hidden');}
  try{localStorage.setItem(KEY,enabled?'1':'0')}catch{}
  redraw();notify();return true;
 }
 map.addEventListener('click',e=>{
  if(!enabled||!ready)return;
  const r=map.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  let best=null,dist=15;
  for(const pin of visible){const d=Math.hypot(x-pin.x,y-pin.y);if(d<dist){dist=d;best=pin;}}
  if(!best)return;
  e.preventDefault();e.stopImmediatePropagation();show(best.feature);
 },true);
 window.addEventListener('seraph-geo-laptop-view-change',e=>{
  if(e.detail?.view==='clean')setEnabled(false);
 });
 async function load(){
  try{
   if(!window.isSecureContext||!crypto?.subtle)throw Error('Secure SHA-256 source verification unavailable');
   const response=await fetch(PATH);if(!response.ok)throw Error('PBDB fossil source HTTP '+response.status);
   const bytes=await response.arrayBuffer();
   if(bytes.byteLength!==SOURCE_BYTES)throw Error('PBDB fossil source byte length mismatch');
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   const sha=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
   if(sha!==SOURCE_SHA256)throw Error('PBDB fossil source SHA-256 mismatch');
   const data=JSON.parse(new TextDecoder().decode(bytes));
   if(data?.type!=='FeatureCollection'||data?.features?.length!==18||
      data?.metadata?.occurrence_count!==99)throw Error('PBDB fossil index record-count mismatch');
   for(const f of data.features){
    const p=f.properties,c=f.geometry?.coordinates;
    if(f.geometry?.type!=='Point'||!Array.isArray(c)||c.length!==2||
       !Number.isFinite(c[0])||!Number.isFinite(c[1])||
       !['Josephine','Jackson'].includes(p?.county)||p?.record_class!=='documented_pbdb_fossil_collection'||
       !/^col:[0-9]+$/.test(f.id)||!Array.isArray(p.occurrences)){
     throw Error('Invalid PBDB fossil coordinate or provenance');
    }
   }
   features=data.features;ready=true;
   for(const f of features){
    const pin=el('button','F');pin.id='sgFossilPin_'+f.id.replace(':','_');
    pin.type='button';pin.className='sgFossilPin';pin.hidden=true;
    pin.title='PBDB fossil collection: '+f.properties.name;
    pin.setAttribute('aria-label','Fossil record: '+f.properties.name+'. Open source details.');
    pin.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();show(f);});
    pins.set(f.id,pin);app.append(pin);
   }
   try{enabled=localStorage.getItem(KEY)==='1' &&
     window.SeraphGeoLaptopClarity?.getState?.().view!=='clean'}catch{}
  }catch(e){problem=String(e.message||e).slice(0,220);features=[];ready=false;enabled=false;}
  notify();redraw();
 }
 window.SeraphGeoFossils={render,setEnabled,openById:id=>show(features.find(f=>f.id===id)),
  getRecords:()=>features.map(f=>({id:f.id,name:f.properties.name,county:f.properties.county,
   age:f.properties.age_interval,formation:f.properties.formation,occurrences:f.properties.occurrences.length})),
  focusById:id=>{
   const f=features.find(row=>row.id===id),api=API();if(!ready||!f||!api)return false;
   if(!enabled&&!setEnabled(true))return false;
   const c=f.geometry.coordinates,view=api.getState();
   api.setView(c[1],c[0],Math.max(view.zoom,11.25));
   return show(f);
  },
  getState:()=>({ready,enabled,problem,records:features.length,occurrences:features.reduce((n,f)=>n+f.properties.occurrences.length,0),
   visible:visible.length,selected})};
 load();
})();
