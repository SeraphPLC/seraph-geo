/* R5 Explorer: all evidence at once, crystal shape catalog, map quests, OSM trails.
 * Warmup required: read Seraph master handoff before editing.
 * A high POI rank is a documentary follow-up PRIORITY, not ore probability.
 * Historic points, track lines and geometry do NOT grant physical access.
 */
'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const root=$('app'),base=$('map'),layers=document.querySelector('#drawer .panelContent');
 const API=window.SeraphGeoTest, GEO=window.SeraphGeoExplorerCore;
 if(!root||!base||!layers||!API||!GEO)return;
 const E=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text!==undefined&&text!==null)n.textContent=String(text);
  if(cls)n.className=cls;
  return n;
 };
 const safe=(name,defaultValue)=>{
  try{const v=JSON.parse(localStorage.getItem(name));return v===null?defaultValue:v;}catch{return defaultValue;}
 };
 const store=(name,v)=>{try{localStorage.setItem(name,JSON.stringify(v));return true;}catch{return false;}};
 const saveKey='sg-r5-explorer-prefs-v1',starKey='sg-r5-research-bookmarks-v1';
 // Anchored here, not in the same mutable JSON payloads. SHA-256 detects
 // mismatched/corrupted shipped data but cannot authenticate a compromised origin.
 const SOURCES=Object.freeze({
  './data/r5-research-pois.json':{bytes:105129,sha256:'d91a22c3e1570da5079050a4d550e3a2c42a3bfd1d476099570f056febf15497'},
  './data/r5-crystal-shapes-reference.json':{bytes:45136,sha256:'f644484eda39bef0ed67a00fea6e3b3850450062e574153170afd56c6c003f5e'},
  './data/r5-trails-regional.json':{bytes:3130858,sha256:'294d98f5c3f160bbf68d0b82772e2eb94e931e4c21e6b422bc5d6798de78e9eb'},
  './data/r5-forest-tracks-regional.json':{bytes:9774686,sha256:'c5baa06568e6950b9240891ee3605c5022e401d6d2972cee422ac99955bba465'}
 });
 const EXPLORER_CACHE='seraph-geo-explorer-r5-v1';
 async function verifiedFile(url){
  const record=SOURCES[url];
  if(!record)throw Error('Unrecognized explorer source URL');
  if(!window.isSecureContext||!crypto.subtle)throw Error('Secure origin SHA-256 required for source verification');
  const response=await fetch(url);
  if(!response.ok)throw Error('Source unavailable '+url);
  const raw=await response.arrayBuffer();
  if(raw.byteLength!==record.bytes)throw Error('Explorer source byte length mismatch '+url);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
  const sha=Array.from(bytes).map(n=>n.toString(16).padStart(2,'0')).join('');
  if(sha!==record.sha256)throw Error('Explorer source digest mismatch '+url);
  return {json:JSON.parse(new TextDecoder().decode(raw)),raw,url};
 }

 const pref=safe(saveKey,{});
 const state={mode:pref.mode==='focus'?'focus':'all',poi:pref.poi!==false,trail:pref.trail!==false,forest:pref.forest!==false,
   poiType:pref.poiType||'all',poiText:'',guideText:'',system:'all',habit:'all',
   poiData:null,catalog:null,trailIndex:null,forestIndex:null,sourceReady:false,roadsReady:false,roadsCachedOffline:false,
   modeRevision:0,error:'',networkRequests:0,pathError:'',snapshot:null,pathShown:{trail:0,forest:0},
   pathEligible:{trail:0,forest:0},representedPOIs:0,eligiblePOIs:0,hitPoints:[],redrawKey:'',scouted:new Set(safe(starKey,[]))};
 const section=E('section',undefined,'r5ExplorerPanel');section.id='r5ExplorerPanel';
 section.setAttribute('aria-label','Explore all crystal, mineral, POI, trail and forest-track layers');
 section.append(E('h3','Explore — All layers'));
 section.append(E('p','Turn on all evidenced map layers together, then pinch/zoom to inspect the place. Symbols cluster instead of silently hiding records. Research ranks and dots NEVER mean mineral grade, undisturbed ore or legal entry.','subtle'));
 const buttons=E('div',undefined,'r5ExplorerModes');
 const allButton=E('button','All evidence ON','secondary');allButton.type='button';allButton.id='r5AllEvidence';
 const focusButton=E('button','Focus view','secondary');focusButton.type='button';focusButton.id='r5FocusView';
 const overview=E('button','Regional overview','secondary');overview.type='button';overview.id='r5ExplorerOverview';
 buttons.append(allButton,focusButton,overview);section.append(buttons);
 const quick=E('button','ALL','r5QuickAll');quick.id='r5QuickAll';quick.type='button';
 quick.setAttribute('aria-label','Enable all geology, mineral, crystal, POI and trail evidence layers');
 const top=$('topbar');top.insertBefore(quick,$('layersBtn'));
 const selectRow=(id,values)=>{
  const select=E('select');select.id=id;
  for(const [v,label] of values){const o=E('option',label);o.value=v;select.append(o);}
  return select;
 };
 const switchRow=(id,text,checked)=>{
  const r=E('label',undefined,'switchrow');
  const t=E('input');t.type='checkbox';t.id=id;t.checked=checked;
  r.append(t,E('span',text));section.append(r);return t;
 };
 const poiToggle=switchRow('r5ExplorerPoiToggle','Quest-style research POIs (non-actionable)',state.poi);
 const trailsToggle=switchRow('r5ExplorerTrailToggle','OSM trails, footpaths and steps',state.trail);
 const forestToggle=switchRow('r5ExplorerForestToggle','OSM forest tracks / possible forestry access',state.forest);
 const onlineToggle=switchRow('r5ExplorerOnlineTiles','Allow external map imagery — ON by default, opt out any time',API.getOnlineTiles());
 const status=E('p','Reading source-backed POI, crystal shapes and trail archives…','subtle');status.id='r5ExplorerStatus';status.setAttribute('role','status');section.append(status);
 const warning=E('p','OFFLINE VECTOR-FIRST. Outside pilots, geology and directed hydrography are incomplete. A mapped forest track is not confirmed open, drivable or used for logging. A research waypoint is not a collection recommendation.','warning');section.append(warning);
 const gpsMsg=E('p','Your GPS remains local. External imagery is off by default; enable it only if sharing map-view coordinates with a tile service is acceptable.','subtle');section.append(gpsMsg);
 const quest=E('section',undefined,'r5QuestBoard');quest.id='r5QuestBoard';
 quest.append(E('h3','Research Quest Board'));
 quest.append(E('p','Source-backed investigation leads, styled like game POIs. Scores rank which historic evidence to inspect first, NOT concentration, market value or the probability of an undisturbed deposit.','subtle'));
 const psearch=E('input');psearch.type='search';psearch.id='r5ExplorerPoiSearch';psearch.placeholder='Search POI, crystal, creek or mineral';
 const ptype=selectRow('r5ExplorerPoiType',[['all','All POI types'],['documented_historical_source','Historical mineral records'],['mapped_stream_geology_screen','Stream / rock-contact leads'],['bookmarked','Research bookmarks']]);
 ptype.value=state.poiType;quest.append(psearch,ptype);
 const nearest=E('button','Nearest research POI to map center','secondary');nearest.id='r5ExplorerNearest';nearest.type='button';quest.append(nearest);
 const qlist=E('div',undefined,'r5QuestList');qlist.id='r5ExplorerPoiList';quest.append(qlist);
 const counts=E('p','No research POIs loaded','subtle');counts.id='r5ExplorerPoiCount';quest.append(counts);
 section.append(quest);
 const guide=E('section',undefined,'r5ShapeGuide');guide.id='r5ShapeGuide';
 guide.append(E('h3','100 crystal types, shapes & collectible stone references'));
 guide.append(E('p','Crystal structure, the way a crystal grows, and gem/rock variety are different concepts. This guide covers all 7 crystallographic systems, common habits and mineral varieties. The guide does NOT add invented source locations.','subtle'));
 const shapeSearch=E('input');shapeSearch.type='search';shapeSearch.id='r5CrystalShapeSearch';shapeSearch.placeholder='Geode, cluster, cubic, amethyst, orange…';
 const system=selectRow('r5CrystalSystem',[['all','All crystal systems']]);
 const habit=selectRow('r5CrystalHabitFilter',[['all','All crystal habits']]);
 const guideCount=E('p','Loading crystal shapes…','subtle');guideCount.id='r5ExplorerGuideCount';
 const shapeList=E('div',undefined,'r5ShapeList');shapeList.id='r5ExplorerShapeList';
 guide.append(shapeSearch,system,habit,guideCount,shapeList);section.append(guide);
 const trailInfo=E('section',undefined,'r5TrailTools');trailInfo.id='r5TrailTools';
 trailInfo.append(E('h3','Trails & forest tracks'));
 trailInfo.append(E('p','Based on OpenStreetMap way tags; forestry tracks may be old, blocked, private, impassable or unrelated to commercial logging. Inspect land-management restrictions before traveling.','subtle'));
 const nearestTrail=E('button','Inspect nearest mapped path / track','secondary');nearestTrail.id='r5ExplorerNearestTrail';nearestTrail.type='button';
 trailInfo.append(nearestTrail);section.append(trailInfo);
 layers.insertBefore(section,layers.firstChild);
 const canvases=[];
 for(const [id,klass] of [['r5ExplorerPaths','r5ExplorerPaths'],['r5ExplorerPoints','r5ExplorerPoints']]){
  const c=E('canvas',undefined,klass);c.id=id;c.setAttribute('aria-hidden','true');root.insertBefore(c,$('topbar'));
  canvases.push([c,c.getContext('2d')]);
 }
 const [paths,poiCanvas]=canvases;
 const info=E('section',undefined,'r5ExplorerCard hidden');info.id='r5ExplorerCard';info.setAttribute('role','dialog');info.setAttribute('aria-label','Atlas research POI details');root.append(info);
 const mapkey=E('div',undefined,'r5ExplorerMapKey hidden');mapkey.id='r5ExplorerMapKey';
 mapkey.setAttribute('role','status');root.append(mapkey);
 function hideCard(){info.classList.add('hidden');}
 function persist(){store(saveKey,{mode:state.mode,poi:state.poi,trail:state.trail,forest:state.forest,poiType:state.poiType});}
 function checkOther(id,yes){
  const e=$(id);if(!e||e.checked===yes)return false;
  e.checked=yes;e.dispatchEvent(new Event('change',{bubbles:true}));return true;
 }
 let applyingMode=false;
 function setMode(mode){
  const targetMode=mode==='all'?'all':'focus';
  applyingMode=true;
  try{
  state.mode=targetMode;
  if(state.mode==='all'){
   for(const id of ['miloToggle','geologyToggle','contactsToggle','r4ClaimsToggle','r4HalosToggle','r5CrystalEnable','r5CrystalOreEnable','r5CrystalHost','r5StreamBedrockEnable'])checkOther(id,true);
   checkOther('r4CandidatesToggle',false);
   window.SeraphGeoMineralFilter?.setSelected('all');
   const c=window.SeraphGeoCrystalStream;
   if(c){c.setCrystalType('all');c.setOre(true);c.setHost(true);c.setStreamScope('all');}
   poiToggle.checked=true;trailsToggle.checked=true;forestToggle.checked=true;
   state.poi=true;state.trail=true;state.forest=true;state.poiType='all';ptype.value='all';
  }else{
   for(const id of ['r5CrystalHost','r5CrystalOreEnable','r5StreamBedrockEnable','contactsToggle','r4HalosToggle'])checkOther(id,false);
   state.poi=true;state.trail=false;state.forest=false;
   poiToggle.checked=true;trailsToggle.checked=false;forestToggle.checked=false;
  }
  }finally{applyingMode=false;}
  state.mode=targetMode;
  // No bulk 63MB region-road opt-in or unverified claimability screen.
  state.modeRevision++;persist();updateControls();startPaths();redraw(true);
  window.dispatchEvent(new CustomEvent('seraph-geo-all-layer-mode',{detail:{mode:state.mode}}));
 }
 function updateControls(){
  allButton.setAttribute('aria-pressed',String(state.mode==='all'));
  focusButton.setAttribute('aria-pressed',String(state.mode==='focus'));
  quick.classList.toggle('active',state.mode==='all');
  quick.textContent=state.mode==='all'?'ALL ✓':'ALL';
 }
 allButton.addEventListener('click',()=>setMode('all'));
 focusButton.addEventListener('click',()=>setMode('focus'));
 quick.addEventListener('click',()=>setMode(state.mode==='all'?'focus':'all'));
 overview.addEventListener('click',()=>{API.setView(42.46,-123.34,9.2);redraw(true);});
 for(const [toggle,key] of [[poiToggle,'poi'],[trailsToggle,'trail'],[forestToggle,'forest']]){
  toggle.addEventListener('change',()=>{state[key]=toggle.checked;persist();startPaths();redraw(true);});
 }
 onlineToggle.addEventListener('change',()=>{
  const consent=API.setOnlineTiles(onlineToggle.checked);
  onlineToggle.checked=consent;
  status.textContent=consent?'External imagery enabled by default. Tile providers receive viewed map coordinates. Turn OFF to opt out; this choice persists.':'Private map mode: no third-party base tile requests from the map engine.';
 });
 psearch.addEventListener('input',()=>{state.poiText=psearch.value.toLowerCase().trim().slice(0,100);fillPOIs();redraw(true);});
 ptype.addEventListener('change',()=>{state.poiType=ptype.value;persist();fillPOIs();redraw(true);});
 shapeSearch.addEventListener('input',()=>{state.guideText=shapeSearch.value.toLowerCase().trim().slice(0,100);fillGuide();});
 system.addEventListener('change',fillGuide);
 habit.addEventListener('change',fillGuide);
 function eligiblePOIs(){
  if(!state.poiData)return[];
  return state.poiData.points.filter(p=>{
   if(state.poiType==='bookmarked'&&!state.scouted.has(p.id))return false;
   if(state.poiType!=='all'&&state.poiType!=='bookmarked'&&p.kind!==state.poiType)return false;
   if(state.poiText){
    const s=[p.name,p.commodities,(p.source_types||[]).join(' '),p.id,(p.bedrock_units||[]).join(' ')].join(' ').toLowerCase();
    if(!s.includes(state.poiText))return false;
   }
   return true;
  });
 }
 function entry(parent,p,withButton=true){
  const button=E('button',undefined,'r5ExplorerListItem');button.type='button';
  const color=p.kind==='mapped_stream_geology_screen'?'#b9f3df':'#f4d280';
  button.append(E('strong',(state.scouted.has(p.id)?'★ ':'✦ ')+p.name));
  const line=E('small',(p.kind==='mapped_stream_geology_screen'?'Stream / mapped rock contact':'DOGAMI historical source')+
    ' · priority '+p.research_priority+' (NOT %) · '+p.id);
  line.style.color=color;button.append(line);
  if(withButton)button.addEventListener('click',()=>openPOI(p.id,true));
  parent.append(button);return button;
 }
 function fillPOIs(){
  qlist.replaceChildren();
  const items=eligiblePOIs();items.slice(0,35).forEach(p=>entry(qlist,p));
  counts.textContent=items.length+' research targets match; showing '+Math.min(items.length,35)+' in list. '+state.scouted.size+' personal research bookmark(s); source concentration and access unverified.';
 }
 function fillGuide(){
  if(!state.catalog)return;
  const q=state.guideText,sys=system.value,hab=habit.value;
  const rows=state.catalog.specimens.filter(s=>{
   if(sys!=='all'&&s.crystal_system!==sys)return false;
   if(hab!=='all'&&s.habit!==hab)return false;
   if(q&&![s.name,s.family,s.habit,s.crystal_system,s.appearance].join(' ').toLowerCase().includes(q))return false;
   return true;
  });
  guideCount.textContent=rows.length+' of '+state.catalog.specimens.length+' appearance/specimen references. Family-source counts are NOT confirmation of the named variety or specimen.';
  shapeList.replaceChildren();
  for(const s of rows.slice(0,65)){
   const article=E('article',undefined,'r5ShapeEntry');
   article.append(E('strong',s.name),E('p',s.crystal_system+' · '+s.habit,'r5ShapeTag'),E('p',s.appearance,'subtle'));
   const count=E('p',s.family_source_record_count+' historic '+s.family+' family associations; 0 confirmed specimens of this named form.','subtle');article.append(count);
   if(s.family_source_record_count&&window.SeraphGeoCrystalStream?.getTypes().some(x=>x.id===s.family)){
    const b=E('button','Focus map: '+s.family+' family (not verified '+s.name+')','secondary');
    b.type='button';b.addEventListener('click',()=>{
     window.SeraphGeoCrystalStream.setCrystalType(s.family);
     checkOther('r5CrystalEnable',true);state.mode='focus';updateControls();persist();
     $('drawer').classList.add('hidden');$('backdrop').classList.add('hidden');redraw(true);
    });article.append(b);
   }
   shapeList.append(article);
  }
  if(rows.length>65)shapeList.append(E('p','Showing the first 65; refine by system, habit or text to see others.','subtle'));
 }
 function drawCanvas(canvas,ctx){
  const r=base.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';
  const w=Math.ceil(r.width*dpr),h=Math.ceil(r.height*dpr);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
  return [r.width,r.height];
 }
 function stylePath(ctx,type,v){
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.setLineDash(type==='trail'?[]:[6,4]);
  ctx.strokeStyle=type==='trail'?'rgba(27,123,85,.83)':'rgba(144,95,37,.85)';
  ctx.lineWidth=type==='trail'?v.zoom>=13?2.2:1.4:v.zoom>=13?2.8:1.7;
 }
 function drawWays(ctx,index,type,view,w,h){
  if(!index)return;
  const all=GEO.queryWays(index,view,w,h);
  state.pathEligible[type]=all.length;
  if(view.zoom<9.2)return;
  let rendered=0,labels=0;
  // All viewport way records are drawn, never source-order capped. At wide
  // zoom draw a generalized rendering of each way, retaining its endpoints.
  // The source line remains intact in the offline data; this is not routing.
  all.sort((a,b)=>(!!a.way.n)-(!!b.way.n)||a.i-b.i);
  const step=view.zoom<10?5:view.zoom<11.2?3:1;
  ctx.save();stylePath(ctx,type,view);
  if(view.zoom<10.5)ctx.globalAlpha=type==='forest'?.48:.55;
  for(const item of all){
   const way=item.way,coords=way.c||[];if(coords.length<2)continue;
   ctx.beginPath();
   for(let j=0;j<coords.length;j+=step){
    const pos=GEO.at(coords[j][0],coords[j][1],view,w,h);
    if(j===0)ctx.moveTo(pos.x,pos.y);else ctx.lineTo(pos.x,pos.y);
   }
   if((coords.length-1)%step){
    const last=coords[coords.length-1],pos=GEO.at(last[0],last[1],view,w,h);
    ctx.lineTo(pos.x,pos.y);
   }
   ctx.stroke();rendered++;
   if(view.zoom>=14.5&&way.n&&labels<18){
    const c=coords[Math.floor(coords.length/2)],a=GEO.at(c[0],c[1],view,w,h);
    if(a.x>=8&&a.x<w-8&&a.y>=8&&a.y<h-8){
     ctx.save();ctx.setLineDash([]);ctx.font='bold 10px system-ui';ctx.fillStyle=type==='trail'?'#115a40':'#81521d';
     ctx.strokeStyle='#f1f6ed';ctx.lineWidth=2.5;ctx.strokeText(way.n.slice(0,20),a.x,a.y);
     ctx.fillText(way.n.slice(0,20),a.x,a.y);ctx.restore();labels++;
    }
   }
  }
  ctx.restore();state.pathShown[type]=rendered;
 }
 function render(){
  const [w,h]=drawCanvas(paths[0],paths[1]);const [wp,hp]=drawCanvas(poiCanvas[0],poiCanvas[1]);
  const view=API.getState();
  state.pathEligible={trail:0,forest:0};state.pathShown={trail:0,forest:0};state.hitPoints=[];
  if(state.trail)drawWays(paths[1],state.trailIndex,'trail',view,w,h);
  if(state.forest)drawWays(paths[1],state.forestIndex,'forest',view,w,h);
  let groups={eligible:0,groups:[],represented:0};
  if(state.poi&&state.poiData){
   groups=GEO.groupPoints(eligiblePOIs(),view,wp,hp,view.zoom<10.8?49:0);
   const ctx=poiCanvas[1];ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
   for(const g of groups.groups){
    const bright=g.best?.kind==='mapped_stream_geology_screen'?'#a1efd8':'#f4d185',cluster=g.count>1;
    const rad=cluster?15:10;
    ctx.save();ctx.shadowColor=bright;ctx.shadowBlur=cluster?9:13;
    ctx.beginPath();ctx.arc(g.x,g.y,rad,0,Math.PI*2);
    ctx.fillStyle=cluster?'rgba(24,52,51,.90)':'rgba(36,52,45,.97)';
    ctx.strokeStyle=bright;ctx.lineWidth=2.5;ctx.fill();ctx.stroke();
    ctx.shadowBlur=0;ctx.fillStyle=bright;ctx.font=cluster?'bold 11px system-ui':'bold 18px system-ui';
    ctx.fillText(cluster?String(g.count):'✦',g.x,g.y+1);ctx.restore();
    state.hitPoints.push(g);
   }
   ctx.restore();
  }
  state.representedPOIs=groups.represented;state.eligiblePOIs=groups.eligible;
  mapkey.classList.toggle('hidden',!state.poi&&!state.trail&&!state.forest);
  mapkey.textContent='✦ '+groups.eligible+' POI records in '+groups.groups.length+' symbols'+
    ' · Trails '+state.pathShown.trail+'/'+state.pathEligible.trail+
    ' · Forest tracks '+state.pathShown.forest+'/'+state.pathEligible.forest+
    ' · locally mapped research only';
 }
 function redraw(force=false){
  const s=API.getState();
  const sig=[s.lat.toFixed(5),s.lon.toFixed(5),s.zoom.toFixed(3),base.clientWidth,base.clientHeight,state.mode,state.poi,state.trail,state.forest,state.poiType,state.poiText,state.sourceReady,state.roadsReady].join('|');
  if(force||sig!==state.redrawKey){state.redrawKey=sig;render();}
 }
 function closeOtherCards(){
  for(const id of ['detail','r5StreamPopup','r5UpstreamInfo','r4CandidateDetail'])$(id)?.classList.add('hidden');
 }
 function openPOI(id,center=true){
  const p=state.poiData?.points.find(x=>x.id===id);
  if(!p)return false;
  if(center){
   const zoom=Math.max(12.8,API.getState().zoom),map=$('map');
   const width=map?.clientWidth||0;
   // Place research X in the visible RIGHT map area when the left research
   // card opens. Otherwise the X is covered by its own pop-up on desktop.
   if(width>=720){
    const anchor=API.projection(p.coordinates[1],p.coordinates[0]);
    const px=Math.min(260,width*.27),scale=256*Math.pow(2,zoom);
    const center=API.inverse(anchor.x-px/scale,anchor.y);
    API.setView(center.lat,center.lon,zoom);
   }else API.setView(p.coordinates[1],p.coordinates[0],zoom);
  }
  closeOtherCards();info.replaceChildren();
  // Retain source-verified exact POI identity for downstream linked evidence.
  // Display-name matching is ambiguous for repeated unnamed stream contacts.
  info.dataset.seraphGeoPoiId=p.id;
  const head=E('div',undefined,'r5ExplorerCardHead');
  head.append(E('strong','✦ '+p.name));
  const x=E('button','Close');x.type='button';x.addEventListener('click',hideCard);head.append(x);info.append(head);
  info.append(E('p',(p.kind==='documented_historical_source'?'Historic mineral record':'Mapped stream/geology screen')+
    ' · Research priority '+p.research_priority+' / 100. NOT ore concentration, rarity, % chance or specimen value.','r5ExplorerHighlight'));
  const label=(title,value)=>{
   if(value===null||value===undefined||value==='')return;
   const row=E('p');row.append(E('strong',title+': '),document.createTextNode(String(value)));info.append(row);
  };
  label('Source record',p.milo_id||p.contact_index);
  label('Historical commodities',p.commodities);
  label('Source mineral associations',(p.source_types||[]).join(', '));
  label('Mapped bedrock',(p.bedrock_units||[]).join('; '));
  label('Priority method',p.priority_basis);
  label('Mapped BLM active-claim footprint intersections in 2026 snapshot',p.nearby_active_mapped_claims);
  info.append(E('p',p.nearby_active_mapped_claims?'WARNING: mapped active-claim footprint intersects this point (approximate geometry). No collection permission.':
   'No claim overlap in the historical mapped snapshot DOES NOT establish open mineral title, lawful access or permission.','warning'));
  info.append(E('p','Undisturbed deposit: UNKNOWN. High concentration/grade: UNMEASURED. Specimen pocket: UNVERIFIED. Trails may be blocked, privately controlled or unsafe. Research screen only.','warning'));
  info.append(E('p',p.uncertainty||'Location and geology need independent field verification.','subtle'));
  const actions=E('div',undefined,'r5ExplorerCardActions');
  const mark=E('button',state.scouted.has(p.id)?'★ Bookmarked':'☆ Bookmark research lead','secondary');mark.type='button';
  mark.addEventListener('click',()=>{
   if(state.scouted.has(p.id))state.scouted.delete(p.id);else state.scouted.add(p.id);
   store(starKey,[...state.scouted]);mark.textContent=state.scouted.has(p.id)?'★ Bookmarked':'☆ Bookmark research lead';
   fillPOIs();redraw(true);
  });actions.append(mark);
  if(p.milo_id){const mine=E('button','View DOGAMI source profile','secondary');mine.type='button';mine.addEventListener('click',()=>{
   hideCard();window.dispatchEvent(new CustomEvent('seraph-geo-open-milo-id',{detail:{milo_id:p.milo_id}}));
  });actions.append(mine);}
  if(p.contact_index!==undefined&&window.SeraphGeoDirectedUpstream?.isSnapped(p.contact_index)){
   const trace=E('button','Partial USGS upstream trace','secondary');trace.type='button';
   trace.addEventListener('click',()=>{hideCard();window.SeraphGeoDirectedUpstream.traceContact(p.contact_index,true);});actions.append(trace);
  }
  info.append(actions);
  // R14: source-specific looks, minimally appropriate tools and full local
  // dossier are separated from the original R5 quick POI screen. Both read
  // source IDs, never synthetic ore find coordinates.
  window.SeraphGeoR14FieldGuide?.renderForPOI?.(info,p);
  window.SeraphGeoR14Knowledge?.renderForPOI?.(info,p);
  window.SeraphGeoR14Directions?.chooseDestination?.(p.coordinates[1],p.coordinates[0],p.name);
  info.classList.remove('hidden');return true;
 }
 nearest.addEventListener('click',()=>{
  const s=API.getState(),cos=Math.cos(s.lat*Math.PI/180);
  let best=null,dist=Infinity;
  for(const p of eligiblePOIs()){
   const x=p.coordinates,metric=((x[0]-s.lon)*cos)**2+(x[1]-s.lat)**2;
   if(metric<dist){dist=metric;best=p;}
  }
  if(best)openPOI(best.id,true);else counts.textContent='No research POI matches this filter; select All POI types.';
 });
 function showWay(item,type,dist){
  info.replaceChildren();delete info.dataset.seraphGeoPoiId;closeOtherCards();
  const n=item.way.n||item.way.r||('OSM way '+item.way.i);
  const head=E('div',undefined,'r5ExplorerCardHead');
  head.append(E('strong',(type==='trail'?'Trail / footpath':'Forest or possible forestry track')+' · '+n));
  const close=E('button','Close');close.type='button';close.addEventListener('click',hideCard);head.append(close);info.append(head);
  info.append(E('p','Mapped OSM highway='+item.way.h+' · OSM ID '+item.way.i+'. Nearest map-center distance ≈ '+Math.round(dist)+' m; not road-walking distance.'));
  const detail=(x,v)=>{if(v)info.append(E('p',x+': '+v));};
  detail('Surface tag',item.way.s);detail('Access tag',item.way.a);detail('Motor-vehicle tag',item.way.m);
  info.append(E('p','Legal access, road closure, logging activity, vehicle passability, ownership and maintenance NOT VERIFIED. Do not assume public access or routing permission.','warning'));
  info.classList.remove('hidden');
 }
 nearestTrail.addEventListener('click',()=>{
  if(!state.roadsReady){status.textContent='Regional trails/forest track data not loaded yet.';return;}
  const s=API.getState(),q={...s,zoom:Math.max(12,s.zoom)},selected=[];
  if(state.trailIndex)selected.push(...GEO.queryWays(state.trailIndex,q,base.clientWidth,base.clientHeight).map(x=>({...x,type:'trail'})));
  if(state.forestIndex)selected.push(...GEO.queryWays(state.forestIndex,q,base.clientWidth,base.clientHeight).map(x=>({...x,type:'forest'})));
  if(!selected.length){status.textContent='No mapped trail/track near current map center. Zoom out or move toward mapped roads.';return;}
  let best=null,min=Infinity;
  for(const item of selected){
   const d=GEO.distanceToWayMeters([s.lon,s.lat],item.way);
   if(d<min){min=d;best=item;}
  }
  if(best)showWay(best,best.type,min);
 });
 base.addEventListener('click',ev=>{
  if(!state.poi||!state.sourceReady)return;
  if($('r4CandidatesToggle')?.checked)return;
  const r=base.getBoundingClientRect();
  const x=ev.clientX-r.left,y=ev.clientY-r.top;
  let best=null,dist=22;
  for(const group of state.hitPoints){
   const d=Math.hypot(group.x-x,group.y-y);
   if(d<dist){dist=d;best=group;}
  }
  if(!best)return;
  ev.stopImmediatePropagation();
  ev.preventDefault();
  if(best.count>1){
   API.setView(best.lat,best.lon,Math.max(13.3,API.getState().zoom+2));
   redraw(true);
  }else openPOI(best.best.id,false);
 },true);
 async function loadSources(){
  try{
   const [a,b]=await Promise.all(['./data/r5-research-pois.json','./data/r5-crystal-shapes-reference.json'].map(verifiedFile));
   const pois=a.json,catalog=b.json;
   if(pois.metadata.total_poi!==117||catalog.metadata.reference_entries!==100||catalog.metadata.system_count!==7||
       catalog.metadata.habits_count!==31)throw Error('Verified R5 explorer source shape/count mismatch');
   if(pois.points.some(p=>p.high_grade_verified||p.undisturbed!=='UNKNOWN'||p.legal_status!=='UNKNOWN_NO_ACCESS_GRANT'))
    throw Error('Unsafe POI confidence metadata: no high-grade, untouched, legal claim allowed');
   state.poiData=pois;state.catalog=catalog;state.sourceReady=true;
   for(const v of catalog.systems){const o=E('option',v.label);o.value=v.id;system.append(o);}
   for(const v of catalog.habits){const o=E('option',v.label);o.value=v.id;habit.append(o);}
   fillPOIs();fillGuide();updateStatus();redraw(true);
  }catch(e){state.error=String(e);status.textContent='Explorer POI/reference unavailable: '+state.error;}
 }
 let pathsStarted=false;
 async function startPaths(){
  if(pathsStarted||!(state.trail||state.forest))return;
  pathsStarted=true;
  try{
   // Both archives are license-attributed source-derived vectors, not a route.
   const endpoints=['./data/r5-trails-regional.json','./data/r5-forest-tracks-regional.json'];
   const received=[];
   // Process sequentially to avoid transiently duplicating both large payloads.
   let cache=null,cached=0;
   try{if('caches' in window)cache=await caches.open(EXPLORER_CACHE);}catch{}
   for(const url of endpoints){
    const asset=await verifiedFile(url);
    received.push(asset.json);
    if(cache){
     try{
      await cache.put(new Request(url),new Response(asset.raw,{headers:{'Content-Type':'application/json'}}));
      const readback=await cache.match(new Request(url));
      if(readback&&Number(readback.headers.get('content-length'))===SOURCES[url].bytes)cached++;
      else if(readback){
       const body=await readback.arrayBuffer();
       if(body.byteLength===SOURCES[url].bytes)cached++;
      }
     }catch(e){state.pathError='CacheStorage could not retain all trail vectors: '+String(e);}
    }
   }
   const [trails,forests]=received;
   if(trails.metadata.count!==12765||forests.metadata.count!==14814)throw Error('OSM trail/track source count mismatch');
   state.trailIndex=GEO.indexWays(trails.ways);
   state.forestIndex=GEO.indexWays(forests.ways);
   state.roadsReady=true;
   state.roadsCachedOffline=cached===2;
   updateStatus();redraw(true);
  }catch(e){state.pathError=String(e);pathsStarted=false;status.textContent='Trail/forest data unavailable or uncached offline: '+state.pathError;}
 }
 function updateStatus(){
  const baseSource=state.sourceReady?'117 POIs · 100 crystal references · 7 systems / 31 habits':'POI and crystal catalog loading';
  const trailSource=state.roadsReady?'12,765 trails and 14,814 tracks loaded; '+(state.roadsCachedOffline?'offline cache stored (physical iPhone retention NOT verified)':'offline cache unavailable or unverified'):'Trail and forest vectors loading or not installed';
  status.textContent=baseSource+'; '+trailSource+'. Existing R4/DOGAMI/BLM sources remain separate.';
 }
 window.addEventListener('online',()=>{if(!state.roadsReady&&state.pathError)startPaths();});
 window.addEventListener('resize',()=>redraw(true));
 window.addEventListener('seraph-geo-crystal-index-ready',()=>{if(state.mode==='all')setMode('all');});
 window.addEventListener('seraph-geo-crystal-ui-filter',e=>{
  const d=e.detail||{};
  if(!applyingMode&&state.mode==='all'&&(d.crystalType!=='all'||d.ore===false||d.host===false)){
   state.mode='focus';persist();updateControls();
  }
 });
 window.addEventListener('seraph-geo-mineral-filter-change',e=>{
  if(!applyingMode&&state.mode==='all'&&e.detail?.selected!=='all'){
   state.mode='focus';persist();updateControls();
  }
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)redraw(true);});
 setInterval(()=>{if(!document.hidden)redraw();},400);
 window.SeraphGeoExplorer={
  getState:()=>({mode:state.mode,sourceReady:state.sourceReady,roadsReady:state.roadsReady,poiRecords:state.poiData?.points.length||0,
   crystalReferences:state.catalog?.specimens.length||0,crystalSystems:state.catalog?.metadata.system_count||0,
   trailRecords:state.trailIndex?.ways.length||0,forestRecords:state.forestIndex?.ways.length||0,roadsCachedOffline:state.roadsCachedOffline,
   eligiblePOIs:state.eligiblePOIs,representedPOIs:state.representedPOIs,
   pathShown:{...state.pathShown},pathEligible:{...state.pathEligible},
   error:state.error,pathError:state.pathError,onlineTiles:API.getOnlineTiles(),bookmarks:state.scouted.size}),
  getPOIs:()=>state.poiData?.points.map(p=>({...p}))||[],
  getGuide:()=>state.catalog,
  openPOI,
  setMode,
  setPOIFilter:(v)=>{state.poiType=v;ptype.value=v;fillPOIs();redraw(true);},
  redraw:()=>redraw(true)
 };
 // Restore a locally saved regional research viewport, or start at a
 // useful county-scale overview: close-up default previously hid almost all
 // regional POIs. Neither field GPS nor home point is uploaded.
 const savedView=safe('sg-r5-explorer-camera-v1',null);
 if(savedView&&Number.isFinite(savedView.lat)&&Number.isFinite(savedView.lon)&&Number.isFinite(savedView.zoom)
    &&savedView.lat>=41.95&&savedView.lat<=43.12&&savedView.lon>=-124.22&&savedView.lon<=-122.05
    &&savedView.zoom>=9&&savedView.zoom<=18){
  API.setView(savedView.lat,savedView.lon,savedView.zoom);
 }else if(state.mode==='all'){
  API.setView(42.46,-123.34,9.8);
 }
 window.addEventListener('pagehide',()=>{
  const v=API.getState();
  if(!v.gps)store('sg-r5-explorer-camera-v1',{lat:v.lat,lon:v.lon,zoom:v.zoom});
 });
 updateControls();loadSources();
 if(state.mode==='all')setMode('all');
 else{poiToggle.checked=state.poi;trailsToggle.checked=state.trail;forestToggle.checked=state.forest;}
 startPaths();
})();
