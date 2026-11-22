/* R5 crystal evidence emphasis and natural-stream/geologic-contact research screen.
 * Source-only visual evidence: NO directed upstream trace, confirmed source release,
 * specimen availability, assay grade, access or mining right is inferred.
 */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),host=$('app'),base=$('map'),pane=document.querySelector('#drawer .panelContent');
 if(!host||!base||!pane||!window.SeraphGeoTest)return;
 const API=window.SeraphGeoTest;
 const key='sg-r5-crystal-stream-prefs';
 let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
 const state={
  crystal:saved.crystal!==false,crystalType:typeof saved.crystalType==='string'?saved.crystalType:'all',
  host:saved.host===true,ore:saved.ore===true,stream:saved.stream!==false,streamScope:saved.streamScope==='all'?'all':'crystal',streamQuery:'',
  index:null,milo:null,screen:null,ready:false,signature:'',
  visibleCrystal:[],visibleStream:[],allCrystal:[],notice:null,error:null
 };
 const E=(tag,text,cls)=>{
  const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);
  if(cls)n.className=cls;return n;
 };
 const section=E('section',undefined,'r5CrystalPanel');section.id='r5CrystalPanel';
 section.setAttribute('aria-label','Crystal and stream bedrock screening layers');
 section.append(E('h3','Crystal & stream-source research'));
 section.append(E('p','Crystal symbols are based on DOGAMI source labels, not collectible crystal verification. Stream markers are map contact intersections, NOT proven upstream sources.','subtle'));
 const switchRow=(id,label,value)=>{
  const line=E('label',undefined,'switchrow'),input=E('input');input.type='checkbox';input.id=id;input.checked=value;
  line.append(input,E('span',label));section.append(line);return input;
 };
 const crystalToggle=switchRow('r5CrystalEnable','Crystal and gem evidence · diamond markers',state.crystal);
 const selectLabel=E('label','Crystal / gem type','fieldLabel');selectLabel.htmlFor='r5CrystalType';section.append(selectLabel);
 const selector=E('select');selector.id='r5CrystalType';selector.setAttribute('aria-label','Filter crystal or gem source records');
 section.append(selector);
 const typeDescription=E('p','Select a mineral for general crystal habit and physical appearance.','subtle');
 typeDescription.id='r5CrystalHabit';section.append(typeDescription);
 const hostToggle=switchRow('r5CrystalHost','Also show quartz-vein / pegmatite host clues (unverified)',state.host);
 const oreToggle=switchRow('r5CrystalOreEnable','Include sulfide, oxide and other crystalline ORE minerals (crystal form unverified)',state.ore);
 const note=E('p',undefined,'subtle');note.id='r5CrystalStatus';note.setAttribute('role','status');note.textContent='Reading local historical crystal and gem source index...';section.append(note);
 const crystalLegend=E('div',undefined,'r5CrystalLegend');
 for(const t of [
  ['◆','DOGAMI commodity names a mineral/gem; form not necessarily confirmed'],
  ['◇','Mineral named in source ore material; crystal habit unknown'],
  ['○','Geologic vein / pegmatite association only; no crystal recorded']
 ]){
  const r=E('p');r.append(E('strong',t[0]+' '),document.createTextNode(t[1]));crystalLegend.append(r);
 }
 section.append(crystalLegend);
 const jumpCrystal=E('button','Jump to nearest crystal/mineral record from map center','secondary r5CrystalJump');jumpCrystal.type='button';section.append(jumpCrystal);
 section.append(E('h4','Stream and mapped bedrock contacts'));
 const streamToggle=switchRow('r5StreamBedrockEnable','Show stream / geologic-contact research points',state.stream);
 const streamLabel=E('label','Show screened contact crossings','fieldLabel');streamLabel.htmlFor='r5StreamBedrockScope';section.append(streamLabel);
 const streamScope=E('select');streamScope.id='r5StreamBedrockScope';streamScope.setAttribute('aria-label','Select type of mapped stream bedrock crossing');
 for(const [v,label] of [['crystal','Crystal-host rock context (narrow)'],['all','All mapped bedrock-contact crossings']]){
  const opt=E('option',label);opt.value=v;streamScope.append(opt);
 }
 streamScope.value=state.streamScope;section.append(streamScope);
 const streamQuery=E('input');streamQuery.type='search';streamQuery.id='r5StreamNameSearch';
 streamQuery.placeholder='Filter creek/river name (optional)';streamQuery.setAttribute('aria-label','Search mapped stream name');
 section.append(streamQuery);
 const jumpStream=E('button','Jump to nearest screened stream/contact from map center','secondary r5CrystalJump');
 jumpStream.type='button';section.append(jumpStream);
 const streamInfo=E('p','Nearby mapped bedrock at a stream contact is not proof of exposed bedrock or released minerals. Without a validated elevation model and directed stream network, upstream/downstream is unknown.','warning');section.append(streamInfo);
 const streamStatus=E('p','Reading existing stream/contact GIS snapshots...','subtle');streamStatus.id='r5StreamBedrockStatus';streamStatus.setAttribute('role','status');section.append(streamStatus);
 const src=E('p',undefined,'subtle');
 for(const [label,url] of [['DOGAMI geology','https://www.oregon.gov/dogami/geologicmap/Pages/index.aspx'],
                             ['DOGAMI mineral sources','https://www.oregon.gov/dogami/milo/Pages/index.aspx'],
                             ['OSM attribution','https://www.openstreetmap.org/copyright']]){
   const a=E('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';src.append(a,document.createTextNode(' · '));
 }
 section.append(src);
 // Insert directly below the main MILO layer entry, but not inside its label.
 const parent=$('miloToggle')?.closest('label');
 if(parent)parent.insertAdjacentElement('afterend',section);else pane.append(section);
 const canvas=E('canvas');canvas.id='r5CrystalStreamOverlay';canvas.className='r5CrystalStreamOverlay';
 canvas.setAttribute('aria-hidden','true');host.insertBefore(canvas,$('topbar'));const ctx=canvas.getContext('2d');
 const keyPanel=E('div',undefined,'r5CrystalMapKey');keyPanel.id='r5CrystalMapKey';
 keyPanel.setAttribute('role','status');
 keyPanel.textContent='◆ Crystal / stream geology screening';host.append(keyPanel);
 const popup=E('section',undefined,'r5StreamPopup hidden');popup.id='r5StreamPopup';
 popup.setAttribute('role','dialog');popup.setAttribute('aria-label','Mapped stream and geologic contact information');
 host.append(popup);
 const closed=()=>popup.classList.add('hidden');
 function persist(){try{localStorage.setItem(key,JSON.stringify({
  crystal:state.crystal,crystalType:state.crystalType,host:state.host,ore:state.ore,
  stream:state.stream,streamScope:state.streamScope}));}catch{}}
 function typeRecord(r){return r?.types?.includes(state.crystalType)||state.crystalType==='all';}
 function oreIds(){return new Set((state.index?.types||[]).filter(t=>t.ore_mineral===true).map(t=>t.id));}
 function visibleMineralTypes(r){
  if(!r||!typeRecord(r))return [];
  const ore=oreIds();
  return r.types.filter(id=>(state.crystalType==='all'||id===state.crystalType)&&
   (state.ore||!ore.has(id)||state.crystalType===id));
 }
 function matchingCrystal(r){return !!r&&(r.tier<=2||state.host)&&visibleMineralTypes(r).length>0;}
 function matchingStream(f){
  const scope=state.streamScope==='all'||f.properties?.crystal_host_context===true;
  const q=state.streamQuery.trim().toLowerCase();
  return scope&&(!q||String(f.properties?.waterway_name||'').toLowerCase().includes(q));
 }
 const fontColor=(color)=>{const c=color.replace('#','');if(c.length!==6)return'#fff';
  const rgb=[0,2,4].map(i=>parseInt(c.slice(i,i+2),16));return(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)>150?'#14352c':'#fff';};
 function project(lat,lon,view,width,height){
  const a=API.projection(lat,lon),c=API.projection(view.lat,view.lon);let dx=a.x-c.x;
  if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  const world=256*Math.pow(2,view.zoom);
  return {x:width/2+dx*world,y:height/2+(a.y-c.y)*world};
 }
 function sizeCanvas(){
  const r=base.getBoundingClientRect(),hostRect=host.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,2.2);
  // Crystal and stream markers use the base map's local pixel coordinates.
  canvas.style.left=(r.left-hostRect.left)+'px';canvas.style.top=(r.top-hostRect.top)+'px';
  canvas.style.right='auto';canvas.style.bottom='auto';
  canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';
  const w=Math.ceil(r.width*dpr),h=Math.ceil(r.height*dpr);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return {w:r.width,h:r.height};
 }
 const colors={};
 function render(){
  const r=sizeCanvas();ctx.clearRect(0,0,r.w,r.h);
  state.visibleCrystal=[];state.visibleStream=[];
  if(!state.ready)return;
  const view=API.getState();
  const inView=(p,pad)=>p.x>=-pad&&p.y>=-pad&&p.x<=r.w+pad&&p.y<=r.h+pad;
  // Never truncate the source set at an arbitrary 350/250. Every record
  // inside the viewport is either its own symbol or represented in a cluster.
  // Zooming in progressively reveals individually inspectable source points.
  state.representedCrystal=0;state.representedStream=0;
  const paintGroups=(items,kind)=>{
   const clustered=view.zoom<13.4,cell=kind==='crystal'?43:38,g=new Map();
   for(const item of items){
    const at=project(item.lat,item.lon,view,r.w,r.h);
    if(!inView(at,18))continue;
    const key=clustered?(Math.floor(at.x/cell)+':'+Math.floor(at.y/cell)):item.id;
    let bucket=g.get(key);
    if(!bucket){bucket={sumX:0,sumY:0,sumLon:0,sumLat:0,members:[],best:null};g.set(key,bucket);}
    bucket.sumX+=at.x;bucket.sumY+=at.y;bucket.sumLon+=item.lon;bucket.sumLat+=item.lat;
    bucket.members.push(item);
    if(!bucket.best||(item.rank||0)>(bucket.best.rank||0))bucket.best=item;
   }
   let represented=0;
   for(const b of g.values()){
    const n=b.members.length,x=b.sumX/n,y=b.sumY/n,lat=b.sumLat/n,lon=b.sumLon/n;
    represented+=n;
    const best=b.best;ctx.save();
    if(n>1){
     ctx.beginPath();ctx.arc(x,y,Math.max(12,Math.min(18,12+Math.log2(n)*1.5)),0,Math.PI*2);
     ctx.fillStyle=kind==='crystal'?'#224039':'#2f4631';
     ctx.strokeStyle=best.color||'#dbf6db';ctx.lineWidth=2.6;ctx.fill();ctx.stroke();
     ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
     ctx.fillStyle='#f8fff4';ctx.fillText(n>999?'999+':String(n),x,y+1);
    }else if(kind==='crystal'){
     const rad=best.tier===1?8:best.tier===2?7:5;
     ctx.translate(x,y);ctx.beginPath();
     ctx.moveTo(0,-rad);ctx.lineTo(rad,0);ctx.lineTo(0,rad);ctx.lineTo(-rad,0);ctx.closePath();
     ctx.lineWidth=best.tier===1?2.5:2;
     ctx.strokeStyle=best.tier===1?'#122922':best.color;
     ctx.fillStyle=best.tier===1?best.color:best.tier===2?'rgba(10,33,44,.38)':'rgba(18,42,42,.22)';
     ctx.fill();ctx.stroke();
    }else{
     ctx.beginPath();ctx.rect(x-4,y-4,8,8);
     ctx.fillStyle=best.hint?'#e9cf83':'#d5aa65';ctx.strokeStyle='#233d39';ctx.lineWidth=1.5;
     ctx.fill();ctx.stroke();
    }
    ctx.restore();
    const candidate={x,y,lat,lon,count:n,cluster:n>1,members:b.members};
    if(kind==='crystal'){
     candidate.id=n===1?best.id:null;candidate.tier=best.tier;candidate.type=best.type;
     state.visibleCrystal.push(candidate);
    }else{
     candidate.f=n===1?best.f:null;
     state.visibleStream.push(candidate);
    }
   }
   return represented;
  };
  if(state.crystal&&view.zoom>=8.5){
   const candidates=[];
   for(const f of state.allCrystal){
    const entry=state.index.by_milo_id[f.properties.MILO_ID];
    if(!matchingCrystal(entry))continue;
    const [lon,lat]=f.geometry.coordinates,tier=entry.tier;
    const type=visibleMineralTypes(entry)[0]||entry.types[0];
    candidates.push({id:f.properties.MILO_ID,lon,lat,tier,type,color:colors[type]||'#a8dbdf',rank:4-tier});
   }
   state.representedCrystal=paintGroups(candidates,'crystal');
  }
  if(state.stream&&view.zoom>=8.5){
   const candidates=[];
   let index=0;
   for(const f of state.screen.features){
    if(!matchingStream(f)){index++;continue;}
    const [lon,lat]=f.geometry.coordinates;
    candidates.push({id:'contact-'+index,lon,lat,f,hint:!!f.properties.crystal_host_context,color:f.properties.crystal_host_context?'#e9cf83':'#d5aa65',rank:f.properties.crystal_host_context?2:1});
    index++;
   }
   state.representedStream=paintGroups(candidates,'stream');
  }
  const crystalShown=state.crystal?state.visibleCrystal.length:0;
  const streamShown=state.stream?state.visibleStream.length:0;
  keyPanel.classList.toggle('hidden',!state.crystal&&!state.stream);
  keyPanel.textContent='◆ '+state.representedCrystal+' crystal-source records in '+crystalShown+' symbols · ◼ '+state.representedStream+' screened stream contacts in '+streamShown+' symbols · unverified';
 }
 function update(force=false){
  if(!state.ready)return;
  const view=API.getState();
  const sig=[view.lat.toFixed(6),view.lon.toFixed(6),view.zoom.toFixed(3),base.clientWidth,base.clientHeight,
   state.crystal,state.crystalType,state.host,state.ore,state.stream,state.streamScope,state.streamQuery].join('|');
  if(force||sig!==state.signature){state.signature=sig;render();}
 }
 function updateStatus(){
  if(!state.ready)return;
  const selectedType=state.index.types.find(t=>t.id===state.crystalType);
  typeDescription.textContent=selectedType?selectedType.form:
    'All documented crystal/gem materials and optionally ore minerals. Select one type for its usual shape and physical appearance. A mapped occurrence never establishes specimen size or collectible quality.';
  const matches=state.allCrystal.filter(f=>matchingCrystal(state.index.by_milo_id[f.properties.MILO_ID]));
  note.textContent=matches.length+' of '+state.allCrystal.length+' historical mineral/gem records match '+(state.crystalType==='all'?'enabled types':state.crystalType)+
    '. ◆ named commodity · ◇ ore-mineral mention · ○ vein/pegmatite host only. None proves collectible crystals.';
  const screened=state.screen.features.filter(matchingStream);
  streamStatus.textContent=screened.length+' mapped stream/contact candidate points in the pilot'+
   (state.streamScope==='crystal'?' with suggestive host lithology':' across eligible bedrock units')+
   '. Upstream flow and exposed bedrock NOT VERIFIED.';
 }
 function change(){persist();updateStatus();state.signature='';update(true);}
 function notifyUserFilter(){
  window.dispatchEvent(new CustomEvent('seraph-geo-crystal-ui-filter',{
   detail:{crystalType:state.crystalType,host:state.host,ore:state.ore}
  }));
 }
 const types=()=>state.index?.types||[];
 function fillTypes(){
  selector.replaceChildren();
  for(const t of [{id:'all',label:'All crystal and gem categories'},...types()]){
   const opt=E('option',t.label);opt.value=t.id;
   const count=t.id==='all'?state.allCrystal.length:state.allCrystal.filter(f=>state.index.by_milo_id[f.properties.MILO_ID].types.includes(t.id)).length;
   opt.textContent=t.label+' ('+count+' records'+(t.ore_mineral?' · ore mineral':'')+')';selector.append(opt);
   if(t.id!=='all')colors[t.id]=t.color;
  }
  if(![...selector.options].some(x=>x.value===state.crystalType))state.crystalType='all';
  selector.value=state.crystalType;streamScope.value=state.streamScope;
 }
 crystalToggle.addEventListener('change',()=>{state.crystal=crystalToggle.checked;change();});
 hostToggle.addEventListener('change',()=>{state.host=hostToggle.checked;change();notifyUserFilter();});
 oreToggle.addEventListener('change',()=>{state.ore=oreToggle.checked;change();notifyUserFilter();});
 streamToggle.addEventListener('change',()=>{state.stream=streamToggle.checked;change();});
 streamScope.addEventListener('change',()=>{state.streamScope=streamScope.value;change();});
 streamQuery.addEventListener('input',()=>{state.streamQuery=streamQuery.value.trim().slice(0,100);change();});
 function closestFromView(items,coordinateFn){
  const center=API.getState();const cosine=Math.cos(center.lat*Math.PI/180);
  let best=null,dmin=Infinity;
  for(const item of items){
   const at=coordinateFn(item);if(!at)continue;
   const d=Math.pow((at[0]-center.lon)*cosine,2)+Math.pow(at[1]-center.lat,2);
   if(d<dmin){dmin=d;best={item,lon:at[0],lat:at[1]};}
  }
  return best;
 }
 jumpCrystal.addEventListener('click',()=>{
  if(!state.ready)return;
  const opts=state.allCrystal.filter(f=>matchingCrystal(state.index.by_milo_id[f.properties.MILO_ID]));
  const nearest=closestFromView(opts,f=>f.geometry?.coordinates);
  if(!nearest){note.textContent='No mapped MILO records match this crystal filter; no location has been invented.';return;}
  API.setView(nearest.lat,nearest.lon,14.5);update(true);
 });
 jumpStream.addEventListener('click',()=>{
  if(!state.ready)return;
  const opts=state.screen.features.filter(matchingStream);
  const nearest=closestFromView(opts,f=>f.geometry?.coordinates);
  if(!nearest){streamStatus.textContent='No matching source-mapped stream/contact crossing. Try a broader filter.';return;}
  API.setView(nearest.lat,nearest.lon,14.4);update(true);popupStream(nearest.item);
 });
 selector.addEventListener('change',()=>{state.crystalType=selector.value;if(!state.crystal){crystalToggle.checked=true;state.crystal=true;}change();notifyUserFilter();});
 // A compact inline map button cycles crystals directly, no desktop-only controls.
 const cycle=E('button','✧','mapTool r5CrystalCycle');cycle.type='button';cycle.id='r5CrystalCycle';
 cycle.title='Next crystal/gem type';cycle.setAttribute('aria-label','Cycle crystal and gem types');
 $('mapTools').append(cycle);
 cycle.addEventListener('click',()=>{
  if(!state.ready)return;
  const ids=['all',...types().map(t=>t.id)];
  state.crystalType=ids[(ids.indexOf(state.crystalType)+1)%ids.length];selector.value=state.crystalType;
  crystalToggle.checked=true;state.crystal=true;change();notifyUserFilter();
 });
 function popupStream(f){
  popup.replaceChildren();
  const p=f.properties||{};
  const hdr=E('div',undefined,'r5StreamHead');
  const title=E('strong',p.waterway_name||'Mapped natural waterway');
  const close=E('button','Close');close.type='button';close.addEventListener('click',closed);
  hdr.append(title,close);popup.append(hdr);
  popup.append(E('p','RESEARCH SCREEN ONLY — NOT A VERIFIED CRYSTAL RELEASE OR UPSTREAM SOURCE','warning'));
  const line=(name,val)=>{if(val===undefined||val===null)return;
   const n=E('p');n.append(E('strong',name+': '),document.createTextNode(String(val)));popup.append(n);};
  line('Intersection','Mapped DOGAMI geologic contact across an OSM '+(p.waterway_type||'waterway'));
  line('Bedrock lithologies',(p.bedrock_lithologies||[]).join(', ')||'Unspecified');
  line('Mapped units',(p.bedrock_units||[]).join('; ')||'Unspecified');
  line('Crystal host hint',p.crystal_host_context?'Suggestive lithology ONLY; no crystal observed':'No specific crystal host indicator');
  line('OGDC-8 contact ID',p.contact_source_record_id||'Unspecified');
  line('OSM waterway ID',p.waterway_osm_way_id||'Unspecified');
  const coords=f.geometry.coordinates||[];
  if(coords.length>=2)line('Screened contact coordinates',coords[1].toFixed(5)+', '+coords[0].toFixed(5));
  const contactIndex=state.screen?.features.indexOf(f)??-1;
  const connected=contactIndex>=0&&window.SeraphGeoDirectedUpstream?.isSnapped(contactIndex);
  if(connected){
    const trace=E('button','Show partial directed USGS upstream trace','secondary r5CrystalJump');
    trace.type='button';
    trace.addEventListener('click',()=>{
      popup.classList.add('hidden');
      window.dispatchEvent(new CustomEvent('seraph-geo-upstream-request',{detail:{contact_index:contactIndex}}));
    });
    popup.append(trace);
  }else{
    popup.append(E('p','No qualifying USGS directed-flowline snap within 75 m of this mapped contact in the current bounded pilot. Upstream route UNKNOWN.','subtle'));
  }
  popup.append(E('p','A full watershed still needs a validated and conditioned elevation model; a USGS directed partial network trace may be available in the bounded pilot. The crossing may be buried beneath stream gravel or inaccurately mapped. Legal access, waterway restrictions, mining claims and collecting rights are unknown.','warning'));
  popup.classList.remove('hidden');
 }
 base.addEventListener('click',e=>{
  if($('r4CandidatesToggle')?.checked)return;
  if(!state.ready)return;
  const x=e.offsetX,y=e.offsetY;
  let best=null,dist=14;
  if(state.crystal){
   for(const c of state.visibleCrystal){
    const d=Math.hypot(c.x-x,c.y-y);
    if(d<dist){dist=d;best={kind:'crystal',v:c};}
   }
  }
  if(state.stream){
   for(const c of state.visibleStream){
    const d=Math.hypot(c.x-x,c.y-y);
    if(d<dist){dist=d;best={kind:'stream',v:c};}
   }
  }
  if(best?.v?.cluster){
   API.setView(best.v.lat,best.v.lon,Math.min(16,Math.max(13.6,API.getState().zoom+1.9)));
   update(true);
  }else if(best?.kind==='stream')popupStream(best.v.f);
  else if(best?.kind==='crystal')window.dispatchEvent(new CustomEvent('seraph-geo-open-milo-id',{detail:{milo_id:best.v.id}}));
 });
 const load=async()=>{
  try{
   const requests=await Promise.all([
    fetch('./data/r5-crystal-interest.json'),
    fetch('./data/r5-stream-bedrock-contact-screening.geojson'),
    fetch('./data/milo4_josephine_jackson_source.geojson')
   ]);
   if(!requests.every(x=>x.ok))throw Error('Offline crystal / stream index missing');
   const [crystal,screen,milo]=await Promise.all(requests.map(x=>x.json()));
   if(crystal.metadata.source_record_count!==3131||screen.metadata.original_contact_records!==2096||milo.features.length!==3131)
    throw Error('Source identity/count validation failed');
   if(crystal.metadata.matched_milo_count!==Object.keys(crystal.by_milo_id).length)throw Error('Crystal index mismatch');
   if(screen.metadata.screened_mapped_bedrock_contact_crossings!==screen.features.length)throw Error('Screened contact count mismatch');
   state.index=crystal;state.screen=screen;state.milo=milo;
   state.allCrystal=milo.features.filter(f=>!!crystal.by_milo_id[f.properties.MILO_ID]);state.ready=true;
   fillTypes();updateStatus();update(true);
   window.dispatchEvent(new Event('seraph-geo-crystal-index-ready'));
  }catch(e){state.error=String(e);note.textContent='Crystal layer unavailable: '+String(e);
   streamStatus.textContent='Bedrock screening layer unavailable: '+String(e);}
 };
 window.addEventListener('resize',()=>update(true));
 window.addEventListener('seraph-geo-mineral-filter-change',()=>update(true));
 setInterval(()=>update(),500);
 load();
 window.SeraphGeoCrystalStream={
  getState:()=>({ready:state.ready,crystal:state.crystal,crystalType:state.crystalType,host:state.host,ore:state.ore,
   stream:state.stream,streamScope:state.streamScope,streamQuery:state.streamQuery,crystalRecords:state.allCrystal.length,
   eligibleCrystal:state.allCrystal.filter(f=>matchingCrystal(state.index?.by_milo_id[f.properties.MILO_ID])).length,
   crossingRecords:state.screen?.features.length||0,visibleCrystal:state.visibleCrystal.length,
   visibleStream:state.visibleStream.length,representedCrystal:state.representedCrystal||0,representedStream:state.representedStream||0,error:state.error}),
  getCrystalEvidence:id=>state.index?.by_milo_id[id]||null,
  setCrystalType:id=>{if(id!=='all'&&!types().some(t=>t.id===id))return false;
   state.crystalType=id;selector.value=id;state.crystal=true;crystalToggle.checked=true;change();notifyUserFilter();return true;},
  setHost:val=>{state.host=!!val;hostToggle.checked=state.host;change();notifyUserFilter();},
  setOre:val=>{state.ore=!!val;oreToggle.checked=state.ore;change();notifyUserFilter();},
  setStreamScope:val=>{if(!['all','crystal'].includes(val))return false;state.streamScope=val;streamScope.value=val;change();return true;},
  setStreamQuery:q=>{state.streamQuery=String(q||'').slice(0,100);streamQuery.value=state.streamQuery;change();},
  getScreenPoint:i=>state.screen?.features[i]||null,
  getTypes:()=>types().map(x=>({id:x.id,label:x.label,color:x.color})),
  redraw:()=>update(true)
 };
})();
