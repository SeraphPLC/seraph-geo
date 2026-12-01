'use strict';
/* Seraph Geo R14.3 additive map Layer Mixer.
 * Independent layer switches keep all source data and chosen overlays present.
 * Aerial imagery enabled by default by operator; persistent opt-out/no hidden external map queries when OFF.
 * No automatic GPS prompts, location upload, or legal-access inferences.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const el=(tag,text,cl)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cl)e.className=cl;return e;};
 const groups=[];
 let root=null,count=null,readiness=null,progress=null,inspectText=null,safetyStrip=null,safetyText=null,safetyOff=null,refreshes=0,operations=0,failures=[],live=[];
 const get=()=>window.SeraphGeoTest;
 const land=()=>window.SeraphGeoR143LandStatus;
 const hydro=()=>window.SeraphGeoR143Hydro;
 const rock=()=>window.SeraphGeoMineralFilter;
 const roads=()=>window.SeraphGeoR143RoadStreams;
 const lidar=()=>window.SeraphGeoR19Lidar;
 const cat=()=>window.SeraphGeoLaptopLayers;
 const tracks=()=>window.SeraphGeoR13Claims;
 function message(text){if(progress)progress.textContent=text;}
 function group(name,desc){
  const part=el('fieldset');part.className='r143LayerGroup';const leg=el('legend',name);part.append(leg);
  if(desc)part.append(el('p',desc,'r143Help'));root.append(part);return part;
 }
 function row(parent,id,label,desc,read,write,{locked=false}={}){
  const wrap=el('label');wrap.className='r143MixerRow';
  const x=el('input');x.type='checkbox';x.id='r143_'+id;
  if(locked)x.disabled=true;
  const words=el('span');words.append(el('strong',label));
  if(desc)words.append(el('small',desc));
  wrap.append(x,words);parent.append(wrap);
  const update=()=>{try{x.checked=!!read()}catch{ x.checked=false}};
  x.addEventListener('change',event=>{
   if(locked){update();return;}
   try{
    const ok=write(!!x.checked,{user:event.isTrusted});
    if(ok===false){update();message('Layer unavailable. Original map data stays intact.');}
    else {operations++;message(label+' '+(x.checked?'ON':'OFF')+' — other layers unchanged.');}
   }catch(e){failures.push(String(e));update();message('Layer was not changed: '+String(e));}
   refresh();
  });
  live.push(update);
  return x;
 }
 function baseSwitch(parent){
  const wrap=el('div');wrap.className='r143MixerSelect';
  const l=el('label','Basemap (choose one background)');l.htmlFor='r143Base';
  const select=el('select');select.id='r143Base';
  for(const [id,label] of [['topo-saved','USGS topo · saved offline'],['aerial','Aerial imagery'],['topo','USGS topographic (online)'],['street','OpenStreetMap streets']]){
   const o=el('option',label);o.value=id;select.append(o);
  }
  select.addEventListener('change',()=>{
   const orig=$('baseSelect');if(!orig)return;
   orig.value=select.value;orig.dispatchEvent(new Event('change',{bubbles:true}));
   select.value=orig.value;
   message(select.value==='topo-saved'&&!get()?.getOnlineTiles?.()?'Saved offline background retained; enable online imagery before selecting an online map.':'Background changed; all geologic and land overlays stay selected.');
  });
  live.push(()=>{const orig=$('baseSelect');if(orig&&select.value!==orig.value)select.value=orig.value;});
  wrap.append(l,select);parent.append(wrap);
 }
 function terrainSwitch(parent){
  const wrap=el('div');wrap.className='r143MixerSelect';
  const l=el('label','Offline terrain (30m source)');l.htmlFor='r143Terrain';
  const s=el('select');s.id='r143Terrain';
  for(const [v,label] of [['both','Hillshade + slope together'],['hillshade','Hillshade only'],['slope','Slope only'],['none','Terrain off']]){
   const o=el('option',label);o.value=v;s.append(o);
  }
  s.addEventListener('change',()=>{
   if(window.SeraphGeoR19Terrain?.setMode?.(s.value)===false){message('Terrain pack not ready.');return;}
   const main=$('r19TerrainMode');if(main)main.value=s.value;
   const desk=$('deskTerrain');if(desk)desk.value=s.value;
   message('Offline terrain '+s.value+' — external aerial background remains available.');
  });
  live.push(()=>{const m=window.SeraphGeoR19Terrain?.getState?.().mode||'hillshade';if(s.value!==m)s.value=m;});
  wrap.append(l,s);parent.append(wrap);
 }
 function existingCheckbox(id,value){
  const input=$(id);if(!input)return false;
  if(input.checked!==!!value){input.checked=!!value;input.dispatchEvent(new Event('change',{bubbles:true}));}
  return true;
 }
 function existingRead(id){return !!$(id)?.checked;}
 function currentState(){return get()?.getState?.()||{};}
 function build(){
  const container=$('drawer')?.querySelector('.panelContent');if(!container)return;
  root=el('section');root.className='r143LayerMixer';root.id='r143LayerMixer';
  root.setAttribute('aria-label','Multiple active map lenses');
  const title=el('div');title.className='r143Title';
  title.append(el('h3','Layer Mixer · Combine everything'));
  count=el('p','Loading independent layers…','r143Count');count.id='r143ActiveCount';title.append(count);
  root.append(title);
  root.append(el('p','Keep as many lenses ON as you want. Only the basemap is exclusive; aerial, terrain, faults, roads, dry-flow channels, land status and mining-claim screening can overlap.','r143Intro'));

  let g=group('Map background & privacy','External imagery starts OFF on every page load. Opting in shares viewed map coordinates with tile providers. Switch OFF to restore offline USGS topography and terrain.');
  row(g,'tiles','Allow external aerial/map tiles','OFF every page load; an explicit ON choice is limited to the current page. Offline mode sends no external map tile requests.',
   ()=>get()?.getOnlineTiles?.()===true,
   on=>{get()?.setOnlineTiles?.(on);const e=$('r5ExplorerOnlineTiles');if(e)e.checked=on;const d=$('deskConsent');if(d)d.checked=on;return true;});
  baseSwitch(g);
  terrainSwitch(g);
  row(g,'dogami_bare','DOGAMI LiDAR · bare earth','Online high-resolution shaded ground where covered; collection date and accuracy vary.',
   ()=>lidar()?.getState?.().activeModes?.includes('bare-earth'),
   on=>lidar()?.toggleMode?.('bare-earth',on)===true);
  row(g,'dogami_canopy','DOGAMI LiDAR · canopy','Online canopy/first-return visualization; different from bare-earth terrain.',
   ()=>lidar()?.getState?.().activeModes?.includes('canopy'),
   on=>lidar()?.toggleMode?.('canopy',on)===true);
  row(g,'dogami_slope','DOGAMI LiDAR · detailed slope','Online slope overlay, available with bare-earth and canopy simultaneously.',
   ()=>lidar()?.getState?.().activeModes?.includes('slope-detail'),
   on=>lidar()?.toggleMode?.('slope-detail',on)===true);

  g=group('Mining cases & land status','Colors distinguish management categories, not mineral ownership or collecting permission.');
  row(g,'claims','MLRS mining-claim screening — ALWAYS ON','1,944 mapped case geometries (approximate PLSS footprints); red withdrawals remain visible.',
    ()=>true,()=>false,{locked:true});
  row(g,'blm','BLM administered surface','Amber, detailed county-clipped 2026 official Oregon management records; not a title survey.',
    ()=>land()?.getState?.().selected?.BLM??false,on=>land()?.setCategory?.('BLM',on)===true);
  row(g,'usfs','US Forest Service surface','Green: often explains uncolored mountain ridges in old map.',
    ()=>land()?.getState?.().selected?.USFS??false,on=>land()?.setCategory?.('USFS',on)===true);
  row(g,'private','Private-status mapping','Gray; public surface dataset status, not verified private deed.',
    ()=>land()?.getState?.().selected?.PV??false,on=>land()?.setCategory?.('PV',on)===true);
  row(g,'other','Other public/state categories','State, parks, water, Corps, reclamation, local and tribal/BIA categories.',
    ()=>land()?.getState?.().selected?.OTHER??false,on=>land()?.setCategory?.('OTHER',on)===true);
  row(g,'unknown','Undetermined records','Unmapped/uncategorized ground stays UNKNOWN, never automatically labeled private.',
    ()=>land()?.getState?.().selected?.UND??false,on=>land()?.setCategory?.('UND',on)===true);
  const alpha=el('div');alpha.className='r143MixerSelect';
  const label=el('label','Land overlay opacity');label.htmlFor='r143LandOpacity';alpha.append(label);
  const range=el('input');range.type='range';range.min='10';range.max='100';range.step='5';range.value='65';range.id='r143LandOpacity';
  range.addEventListener('input',()=>land()?.setOpacity?.(Number(range.value)/100));alpha.append(range);g.append(alpha);

  g=group('Roads, current & dry waterways','All flow categories can remain ON together; a seasonal or dry-looking drainage is not automatically an ancient riverbed.');
  row(g,'road','Mapped roads, tracks & trails','OSM orientation + available official USFS route overlays; not route passability.',
    ()=>roads()?.getState?.().roads??false,on=>roads()?.setVisible?.('roads',on)===true);
  row(g,'usfsroads','USFS designated motor routes','MVUM segment inventory. Gate and seasonal closures require verification.',
    ()=>existingRead('r19RoadToggle'),(on,{user=false}={})=>{
      const ok=existingCheckbox('r19RoadToggle',on);
      if(user&&ok)window.SeraphGeoR19Access?.persistUserChoice?.('r19RoadToggle',on);
      return ok;
    });
  row(g,'usfstrails','USFS trail inventory','Historic designated route segments. Some may be closed or unmaintained.',
    ()=>existingRead('r19TrailToggle'),(on,{user=false}={})=>{
      const ok=existingCheckbox('r19TrailToggle',on);
      if(user&&ok)window.SeraphGeoR19Access?.persistUserChoice?.('r19TrailToggle',on);
      return ok;
    });
  row(g,'perennial','Mapped perennial rivers & streams','Usually year-round; not a live flow sensor.',
    ()=>hydro()?.getState?.().visible?.Perennial??false,on=>hydro()?.setVisible?.('Perennial',on)===true);
  row(g,'intermittent','Seasonal / intermittent channels','Water normally appears only during part of the year.',
    ()=>hydro()?.getState?.().visible?.Intermittent??false,on=>hydro()?.setVisible?.('Intermittent',on)===true);
  row(g,'ephemeral','Ephemeral / usually-dry channels','Storm-flow gullies, draws and drainage corridors. Often dry; not proven paleorivers.',
    ()=>hydro()?.getState?.().visible?.Ephemeral??false,on=>hydro()?.setVisible?.('Ephemeral',on)===true);
  row(g,'artificial','Canals, ditches & artificial paths','Mapped engineered waterways; flow periodicity may be inapplicable.',
    ()=>hydro()?.getState?.().visible?.['Not Applicable']??false,on=>hydro()?.setVisible?.('Not Applicable',on)===true);
  row(g,'unknownwater','Other mapped / unclassified waterways','Show hydrology with unknown flow duration rather than silently hiding it.',
    ()=>hydro()?.getState?.().visible?.Unknown??false,on=>hydro()?.setVisible?.('Unknown',on)===true);
  row(g,'interrupted','Interrupted or partly mapped channels','Special outline for channels with broken or undefined continuity, NOT proof of abandonment.',
    ()=>hydro()?.getState?.().showInterrupted??false,on=>hydro()?.setInterrupted?.(on)===true);

  g=group('Rock layers & mineral research','Select Gold and Crystal/Gem families at the same time; source records may report more than one material.');
  row(g,'faults','Geologic fault traces','DOGAMI mapped faults only; concealed/approximate traces remain uncertain.',
    ()=>get()?.getState?.().faults??false,on=>get()?.setGeoLineVisible?.('faults',on)===true);
  row(g,'contacts','Geologic contacts','Mapped formation boundaries, not presumed fault traces.',
    ()=>get()?.getState?.().contacts??false,on=>existingCheckbox('contactsToggle',on));
  row(g,'rockunits','Mapped rock units','DOGAMI source lithology; not assay/ore classification.',
    ()=>existingRead('geologyToggle'),on=>existingCheckbox('geologyToggle',on));
  row(g,'gold','Gold mineral lens','Can stay on alongside Crystals/Agates.',
    ()=>window.SeraphGeoR142Quick?.getState?.().active?.gold??(rock()?.hasFamily?.('gold')===true),
    on=>window.SeraphGeoMineralDock?window.SeraphGeoR142Quick?.toggle?.('gold',on)===true:rock()?.toggleFamily?.('gold',on)===true);
  row(g,'gems','Crystals & agates lens','Historical gem/rock crystal family references, not confirmed specimens.',
    ()=>window.SeraphGeoR142Quick?.getState?.().active?.gems??(rock()?.hasFamily?.('gem')===true),
    on=>{if(window.SeraphGeoMineralDock)return window.SeraphGeoR142Quick?.toggle?.('gems',on)===true;
      const ok=rock()?.toggleFamily?.('gem',on)===true;
      if(ok&&on)existingCheckbox('r5CrystalEnable',true);return ok;});
  row(g,'milo','All historical mineral occurrences','DOGAMI MILO-4 records, separate from grouped mineral lens selection.',
    ()=>existingRead('miloToggle'),on=>existingCheckbox('miloToggle',on));

  readiness=el('p','Verifying source packs…','r143Readiness');readiness.id='r143Readiness';readiness.setAttribute('role','status');
  root.append(readiness);
  progress=el('p','Layer choices are independent and locally controlled.','r143Progress');
  progress.id='r143Progress';progress.setAttribute('role','status');root.append(progress);
  const inspect=el('div');inspect.className='r143Inspect';
  const b=el('button','Inspect map-center land category');b.type='button';b.className='secondary';
  inspectText=el('p','Surface mapping is only a planning screen; always verify current agency records.','r143Help');
  b.addEventListener('click',async()=>{
    const state=currentState(),api=land();
    if(!api||!Number.isFinite(state.lat))return message('Map center not ready.');
    inspectText.textContent='Checking packaged official land category at displayed map center…';
    const answer=await api.inspect(state.lat,state.lon);
    inspectText.textContent='Map center: '+String(answer.status)+' · Categories: '+(answer.categories||[]).join(', ')+
       ' · source ID(s): '+(answer.sourceIds||[]).join(', ')+'. NOT a legal title or access determination.';
  });
  inspect.append(b,inspectText);root.append(inspect);
  container.prepend(root);
  // Persistent viewport disclosure: default-ON imagery can reveal viewed and
  // saved-home centered map cells before the Layer Mixer is opened.
  const host=$('app');
  if(host){
    safetyStrip=el('aside');safetyStrip.id='r143SafetyStrip';
    safetyStrip.setAttribute('aria-label','Map privacy and source limitations');
    safetyStrip.setAttribute('role','note');
    safetyText=el('span','BLM/claims are mapping screens, not property or mineral rights.','r143SafetyText');
    safetyOff=el('button','Tiles OFF','r143SafetyOff');safetyOff.id='r143SafetyOff';
    safetyOff.type='button';safetyOff.setAttribute('aria-label','Disable further external map tile requests and persist this preference');
    safetyOff.addEventListener('click',()=>{
      get()?.setOnlineTiles?.(false);
      const control=$('r5ExplorerOnlineTiles');if(control)control.checked=false;
      const desktop=$('deskConsent');if(desktop)desktop.checked=false;
      message('External tile requests OFF; preference saved. Local GIS and claims stay on.');refresh();
    });
    safetyStrip.append(safetyText,safetyOff);
    host.append(safetyStrip);
  }

  const mapTools=$('mapTools');
  if(mapTools){
    const button=el('button','Layers +','mapTool r143MapButton');
    button.id='r143MapButton';button.type='button';button.setAttribute('aria-label','Open combined multi-layer map controls');
    button.addEventListener('click',()=>{const drawer=$('drawer');
      if(drawer?.classList.contains('hidden'))$('layersBtn')?.click();
      root.scrollIntoView({block:'start',behavior:'smooth'});
    });mapTools.append(button);
  }
  const strip=$('desktopWorkbench')?.querySelector('.deskViewButtons');
  if(strip){
    const b=el('button','Mix Layers');b.type='button';b.className='r143DesktopButton';b.id='r143DesktopButton';
    b.addEventListener('click',()=>{window.SeraphGeoLaptop?.chooseTab?.('layers');root?.scrollIntoView({block:'start'});});
    strip.append(b);
  }
  refresh();
  const timer=setInterval(()=>{if(!document.hidden)refresh();},1700);
  window.addEventListener('pagehide',()=>clearInterval(timer));
  for(const evt of ['seraph-geo-r19-refresh','seraph-geo-mineral-filter-change','seraph-geo-mineral-dock-change','seraph-geo-r143-tiles-change','seraph-geo-laptop-view-change','seraph-geo-r14-2-blm-change']){
    window.addEventListener(evt,()=>refresh());
  }
 }
 function refresh(){
  if(!root)return;
  refreshes++;
  for(const fn of live){try{fn();}catch(e){failures.push(String(e));}}
  const all=root.querySelectorAll('input[type=checkbox]'),active=[...all].filter(e=>e.checked);
  if(count)count.textContent=active.length+' of '+all.length+' independent switches ON; Claims locked ON.';
  const a=land()?.getState?.()||{},h=hydro()?.getState?.()||{},online=get()?.getOnlineTiles?.();
  if(safetyText){
    const privacy=online?'Aerial ON: map tile providers receive viewed coordinates.':'External tiles OFF: offline GIS remains available.';
    const overviewLimit=window.innerWidth<720?13.1:12.2;
    const detail=currentState().zoom<overviewLimit?'Waterways overview: only 631 of 139,947 source flowlines shown; zoom in for details.':'Detailed hydro loads progressively; blank/loading is not proven absence.';
    const failed=(a.failed||0)+(h.failed||0);
    const missingNotice=failed?' WARNING: '+failed+' land/water cell(s) failed verification. Blank does not mean clear.':'';
    safetyText.textContent=privacy+' MLRS case lines approximate/staleness unverified; 2026 BLM surface is not mineral title. '+detail+missingNotice;
  }
  if(safetyOff)safetyOff.hidden=!online;
  if(readiness)readiness.textContent='BLM detail: '+(a.ready?a.loaded+'/'+a.total+' cells verified':a.errors?.length?'SOURCE ERROR':'loading')+
   ' · Hydrology: '+(h.ready?h.loaded+'/'+h.total+' cells verified':h.errors?.length?'SOURCE ERROR':'loading')+
   ' · Imagery '+(online?'ALLOWED':'OFF')+(navigator.onLine?'':' · Offline, no external tile requests');
 }
 window.SeraphGeoR143LayerMixer={getState:()=>({ready:!!root,active:[...root?.querySelectorAll('input[type=checkbox]')||[]].filter(e=>e.checked).map(e=>e.id),
    count:root?.querySelectorAll('input[type=checkbox]').length||0,operations,refreshes,errors:failures.slice(-5)}),refresh};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else build();
})();
