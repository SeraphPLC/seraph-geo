'use strict';
/* Seraph Geo laptop-only independently selectable layers, with explicit meanings.
 * No new remote imagery consent, no storage of personal coordinates, no claimability labeling.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const container=$('deskTabLayers');
 if(!container)return;
 const make=(tag,title,cls)=>{
  const e=document.createElement(tag);if(title!==null&&title!==undefined)e.textContent=title;
  if(cls)e.className=cls;return e;
 };
 const FLAGS=[
  {group:'Basemap & relief',items:[
   ['offlineRelief','Offline 30-meter hillshade','Terrain visibility, no exact hazard prediction'],
   ['slopeScreen','30-meter slope coloring','Yellow / orange / red steepness screen'],
   ['onlineImagery','Allow external aerial tiles this session','Optional: sends viewed tile bounds to imagery providers'],
  ]},
  {group:'Geology & minerals',items:[
   ['geologyToggle','Mapped rock units','DOGAMI mapped lithology colors'],
   ['contactsToggle','Faults and geologic contacts','Structural boundaries; not a mineral discovery'],
   ['miloToggle','Historical mineral record dots','DOGAMI MILO sites; color means reported commodity'],
   ['deskMapMatches','Current Find-filter matches','Numbered teal clusters follow your search and filters'],
   ['r5ExplorerPoiToggle','Research POIs','Gold-rim historical leads; teal-rim mapped stream/contact leads'],
   ['r5CrystalEnable','Crystal-association records','Not confirmed crystal pockets or specimen clusters'],
   ['r5CrystalOreEnable','Ore-association research hints','Speculative host context, not grade or quantity'],
   ['r5StreamBedrockEnable','Upstream bedrock hypotheses','Unverified geologic screening, no site access'],
  ]},
  {group:'Access & map features',items:[
   ['r19RoadToggle','Mapped USFS vehicle roads','MVUM inventory; season/access not verified'],
   ['r19TrailToggle','Mapped USFS trails','Trail condition and legal entry unverified'],
   ['r5ExplorerTrailToggle','OpenStreetMap footpaths','User-contributed paths; may be private or absent'],
   ['r5ExplorerForestToggle','OpenStreetMap forestry tracks','Tracks do not establish motor-vehicle permission'],
   ['roadOverview','OSM road and stream overview','Black roadlines and blue waterways; separate from USFS'],
   ['buildingsToggle','Historic building outlines','DOGAMI snapshots; structures may have changed'],
   ['stopsToggle','17 illustrative research waypoints','Planning points, NOT validated collecting areas'],
   ['zonesToggle','Illustrative influence areas','Interpretive graphics, NOT geological reserves'],
  ]},
  {group:'BLM mineral-entry research',items:[
   ['blmManaged','BLM-administered surface (amber)','Candidate areas to investigate, NEVER certified claimable'],
   ['blmWithdrawn','BLM recorded withdrawal cases (red outline)','Flag to check the legal effect of each withdrawal'],
   ['blmClaims','BLM MLRS mapped active-claim cases (magenta)','PLSS approximations; not actual claim boundaries'],
   ['r19SMAToggle','All federal agency management classes','Administrative screening, NOT title or collecting rights'],
  ]},
  {group:'Terrain & source projects',items:[
   ['deskLidarFootprints','Completed lidar projects by year','Survey footprint ≠ per-pixel lidar coverage'],
   ['deskClaimFootprints','Original MLRS source overlay','Same mapped cases as BLM claims above'],
   ['deskCompareToggle','Satellite comparison window','Uses third-party imagery only with consent'],
  ]}
 ];
 const rows=new Map();
 const OSM_ROAD_PREF_KEY='sg-r8-osm-road-overview-v1';
 function preferenceNote(message){
  const node=$('deskLayerPrefStatus');
  if(node){node.textContent=message||'';node.hidden=!message;}
 }
 function persistOSMChoice(on){
  let prior=null,priorKnown=false;
  try{prior=localStorage.getItem(OSM_ROAD_PREF_KEY);priorKnown=true;}catch{}
  try{
   const expected=on?'on':'off';
   localStorage.setItem(OSM_ROAD_PREF_KEY,expected);
   if(localStorage.getItem(OSM_ROAD_PREF_KEY)!==expected)throw Error('OSM preference readback mismatch');
   preferenceNote('');
   return true;
  }catch(e){
   let unchanged=false;
   try{unchanged=priorKnown&&localStorage.getItem(OSM_ROAD_PREF_KEY)===prior;}catch{}
   preferenceNote(unchanged
    ?'OSM road preference was not saved; the prior stored setting was verified unchanged.'
    :'OSM road preference save could not be verified; the saved value may have changed. Check your layer settings after storage recovers.');
   return false;
  }
 }
 function stateOf(id){
  if(id==='offlineRelief')return $('r19TerrainMode')?.value==='hillshade';
  if(id==='slopeScreen')return $('r19TerrainMode')?.value==='slope';
  if(id==='onlineImagery')return !!(window.SeraphGeoMapAPI||window.SeraphGeoTest)?.getOnlineTiles?.();
  if(id==='blmManaged')return !!window.SeraphGeoLaptopClaimResearch?.getState().visible.blm;
  if(id==='blmWithdrawn')return !!window.SeraphGeoLaptopClaimResearch?.getState().visible.withdrawals;
  if(id==='blmClaims')return !!window.SeraphGeoLaptopClaimResearch?.getState().visible.claims;
  if(id==='roadOverview')return document.body.classList.contains('geo-laptop-osm-on');
  return !!$(id)?.checked;
 }
 function apply(id,on){
  if(id==='offlineRelief'||id==='slopeScreen'){
   const old=$('r19TerrainMode');
   if(!old)return false;
   if(on){old.value=id==='offlineRelief'?'hillshade':'slope';}
   else if(old.value===(id==='offlineRelief'?'hillshade':'slope'))old.value='none';
   old.dispatchEvent(new Event('change',{bubbles:true}));
   return true;
  }
  if(id==='onlineImagery'){
   // Consent is controlled by the actual map API. A settings checkbox can
   // become stale when another map panel changes online tiles directly.
   // Never treat an unchecked proxy as proof that network consent is OFF.
   const api=window.SeraphGeoMapAPI||window.SeraphGeoTest;
   if(typeof api?.getOnlineTiles!=='function'||typeof api?.setOnlineTiles!=='function')return false;
   if(!!api.getOnlineTiles()!==!!on)api.setOnlineTiles(!!on);
   const e=$('deskConsent');
   if(e){e.checked=!!api.getOnlineTiles();e.dispatchEvent(new Event('change',{bubbles:true}));}
   const explorer=$('r5ExplorerOnlineTiles');
   if(explorer)explorer.checked=!!api.getOnlineTiles();
   return !!api.getOnlineTiles()===!!on;
  }
  if(id==='blmManaged'||id==='blmWithdrawn'||id==='blmClaims'){
   return window.SeraphGeoLaptopClaimResearch?.setLayer(id==='blmManaged'?'blm':id==='blmWithdrawn'?'withdrawals':'claims',on);
  }
  if(id==='roadOverview'){
   // All programmatic resets are transient. Only the actual human layer
   // checkbox and the explicit Roads & Trails quick lens persist preferences.
   document.body.classList.toggle('geo-laptop-osm-on',on);
   return true;
  }
  const original=$(id);
  if(!original||original.type!=='checkbox')return false;
  if(original.checked!==on){
   original.checked=on;original.dispatchEvent(new Event('change',{bubbles:true}));
  }
  return true;
 }
 function sync(){
  for(const [id,checkbox] of rows){
   const on=stateOf(id);
   if(checkbox.checked!==on)checkbox.checked=on;
  }
  const head=$('deskLayerCounts');
  const n=[...rows.keys()].filter(k=>stateOf(k)).length;
  if(head)head.textContent=n+' optional overlays selected. A clean map shows fewest markers.';
 }
 function groupPanel(group){
  const section=make('section',null,'deskLayerGroup');
  const title=make('h3',group.group);section.append(title);
  for(const [id,label,detail] of group.items){
   const row=make('label',null,'deskLayerRow');
   const box=make('input');box.type='checkbox';box.dataset.layer=id;
   box.checked=stateOf(id);
   box.setAttribute('aria-label','Show '+label);
   const words=make('span',null,'deskLayerWords');
   words.append(make('strong',label),make('small',detail));
   row.append(box,words);
   box.addEventListener('change',event=>{
    const changed=apply(id,box.checked);
    // A synthetic proxy change is a transient UI sync, not user consent.
    // Only a genuine input action may write a durable layer preference.
    if(event.isTrusted&&changed&&id==='roadOverview')persistOSMChoice(box.checked);
    if(event.isTrusted&&changed&&(id==='r19RoadToggle'||id==='r19TrailToggle'))
     window.SeraphGeoR19Access?.persistUserChoice?.(id,box.checked);
    sync();
   });
   rows.set(id,box);section.append(row);
  }
  return section;
 }
 function clearOptional({preserveContext=false}={}){
  const protectedClaims=new Set(['blmClaims','blmWithdrawn','deskClaimFootprints']);
  // Preserve geographic reference layers when presets or mineral filters change.
  // External tiles are a privacy/consent control, NOT offline geography.
  // A preset switch must opt out rather than silently keep online imagery.
  const context=new Set(['offlineRelief','slopeScreen','roadOverview',
   'r19RoadToggle','r19TrailToggle','r5ExplorerTrailToggle','r5ExplorerForestToggle']);
  const failures=[];let changed=0;
  for(const group of FLAGS)for(const [id] of group.items){
   if(protectedClaims.has(id)||(preserveContext&&context.has(id)))continue;
   try{if(stateOf(id)){apply(id,false);changed++;}}
   catch(e){failures.push(id+': '+String(e).slice(0,120));}
  }
  for(const id of ['r4HalosToggle','r4CandidatesToggle']){
   try{
    const box=$(id);if(box?.type==='checkbox'&&box.checked){
     box.checked=false;box.dispatchEvent(new Event('change',{bubbles:true}));changed++;
    }
   }catch(e){failures.push(id+': '+String(e).slice(0,120));}
  }
  const disable=(name,fn)=>{try{fn();}catch(e){failures.push(name+': '+String(e).slice(0,120));}};
  for(const type of ['BLM','USFS','PV','OTHER','UND'])
   disable('land/'+type,()=>window.SeraphGeoR143LandStatus?.setCategory?.(type,false));
  for(const type of ['Perennial','Intermittent','Ephemeral','Not Applicable','Unknown'])
   disable('hydro/'+type,()=>window.SeraphGeoR143Hydro?.setVisible?.(type,false));
  disable('interrupted',()=>window.SeraphGeoR143Hydro?.setInterrupted?.(false));
  disable('faults',()=>window.SeraphGeoTest?.setGeoLineVisible?.('faults',false));
  const lidar=$('r19LidarMode');
  if(lidar&&lidar.value!=='none')disable('lidar',()=>{
   lidar.value='none';lidar.dispatchEvent(new Event('change',{bubbles:true}));
  });
  // Preserve the exact published MLRS claim screen; R13 decides whether R4
  // should be a fallback, and suppresses duplicate historical outlines.
  disable('claims',()=>window.SeraphGeoR13Claims?.setEnabled?.(true));
  for(const group of FLAGS)for(const [id] of group.items){
   if(protectedClaims.has(id)||(preserveContext&&context.has(id)))continue;
   try{if(stateOf(id))failures.push(id+': still on');}
   catch(e){failures.push(id+': status '+String(e).slice(0,120));}
  }
  const supervision=window.SeraphGeoR13Claims?.getState?.();
  const legal=window.SeraphGeoLaptopClaimResearch?.getState?.();
  const claimsPreserved=supervision?.desired===true&&legal?.visible?.claims===true;
  if(!claimsPreserved)failures.push('Mandatory MLRS claims screen is not confirmed on');
  sync();
  return{changed,claimsPreserved,ok:failures.length===0,failures};
 }
 function setup(){
  const older=[...container.children];
  const intro=make('div',null,'deskLayerCatalog');
  const heading=make('h2','Choose exactly which layers appear');
  const subtitle=make('p','Everything below is optional; activate only the features needed for your current question.','deskMuted');
  intro.append(heading,subtitle);
  const bar=make('div',null,'deskLayerCatalogHead');
  const count=make('span','Loading layer switches…');count.id='deskLayerCounts';
  const off=make('button','Hide all overlays','deskGhost');off.type='button';
  off.id='deskHideAllLayers';
  off.addEventListener('click',()=>{
   clearOptional();
   window.SeraphGeoLaptopClarity?.setView('clean',true);
  });
  const legend=make('button','See complete legend','deskGhost');legend.type='button';
  legend.addEventListener('click',()=>window.SeraphGeoLaptop?.chooseTab('legend'));
  bar.append(count,off,legend);intro.append(bar);
  const prefStatus=make('p','','deskWarning');prefStatus.id='deskLayerPrefStatus';
  prefStatus.setAttribute('role','status');prefStatus.setAttribute('aria-live','polite');
  prefStatus.hidden=true;intro.append(prefStatus);
  for(const group of FLAGS)intro.append(groupPanel(group));
  const sourceWarn=make('p',
   'BLM surface management + no mapped active claim + no mapped withdrawal does NOT prove mineral-entry eligibility. No site in this app is certified claimable. Inspect the selected location and verify BLM title plats, MLRS case files, withdrawals, and current access before staking.','deskWarning');
  intro.append(sourceWarn);
  const blmStatus=make('p','Verifying county BLM and withdrawal records…','deskMuted');blmStatus.id='deskBLMResearchStatus';
  intro.append(blmStatus);
  const inspect=make('button','Inspect BLM claim status at map center','deskAction');
  inspect.type='button';inspect.addEventListener('click',()=>{
   const pos=window.SeraphGeoTest?.getState();
   const result=$('deskBLMResearchInspect');
   if(!pos||!window.SeraphGeoLaptopClaimResearch){result.textContent='Screening not available';return;}
   const s=window.SeraphGeoLaptopClaimResearch.assess(pos.lat,pos.lon);
   result.replaceChildren();
   result.append(make('strong','Claimability: NOT CERTIFIED'));
   result.append(make('p','BLM mapped surface: '+(s.blm?'YES, generalized agency polygon':'NOT ESTABLISHED')+
    ' · mapped MLRS claims intersecting: '+s.claims.length+
    ' · withdrawal cases intersecting: '+s.withdrawals.length));
   result.append(make('p',s.note,'deskMuted'));
  });intro.append(inspect);
  const answer=make('div','Select a point or use the Access planner to inspect mapped land and claim records.','deskBLMResearchInspect');
  answer.id='deskBLMResearchInspect';intro.append(answer);
  const advanced=make('details',null,'deskLayerAdvanced');
  const summary=make('summary','Advanced original layer controls (source menus)');
  advanced.append(summary);
  const content=make('div',null,'deskLegacyLayerControls');
  for(const element of older)content.append(element);
  advanced.append(content);
  container.append(intro,advanced);
  sync();
  const onChange=e=>{if(e.target?.tagName==='INPUT')setTimeout(sync,0);};
  document.addEventListener('change',onChange);
  window.addEventListener('seraph-geo-laptop-view-change',()=>setTimeout(sync,0));
  let interval=setInterval(()=>{if(!document.hidden)sync();},1500);
  window.addEventListener('pagehide',()=>clearInterval(interval));
 }
 window.SeraphGeoLaptopLayerCatalog={
  getState:()=>({switches:rows.size,on:[...rows.keys()].filter(stateOf)}),
  getDefinitions:()=>FLAGS.flatMap(group=>group.items.map(([id,label,detail])=>({id,label,detail,group:group.group}))),
  isOn:stateOf,
  toggle:apply,sync,clearOptional
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
})();
