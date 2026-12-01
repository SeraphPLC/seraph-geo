'use strict';
/* Seraph Geo R20.3 - laptop-only quiet map presets and a source-accurate full legend.
 * Current layers are hidden by default, not deleted. Does NOT modify mobile index.
 * Warmup: docs/transfer_packets/SERAPH_MASTER_WARM_HANDOFF.md
 */
(()=>{
 const $=id=>document.getElementById(id);
 if(!$('desktopWorkbench')||!window.SeraphGeoTest)return;
 const API=window.SeraphGeoTest,storageKey='seraph-geo-r203-laptop-map-view';
 const validViews=new Set(['clean','minerals','routes','geology','satellite']);
 let view='clean',legendOpen=false,activeLayers=[],lastLegendSignature='';
 const make=(tag,s,cls)=>{
  const e=document.createElement(tag);
  if(s!==null&&s!==undefined)e.textContent=String(s);
  if(cls)e.className=cls;return e;
 };
 const value=id=>$(id)?.checked===undefined?$(id)?.value:$(id)?.checked;
 function check(id,enabled){
  const e=$(id);if(!e||e.checked===!!enabled)return;
  e.checked=!!enabled;e.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function select(id,v){
  const e=$(id);if(!e||e.value===v)return;
  e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function viewButtons(){
  for(const b of document.querySelectorAll('[data-clarity-view]')){
   b.setAttribute('aria-pressed',String(b.dataset.clarityView===view));
  }
 }
 function aerialWarning(){
  let note=$('deskAerialNotice');
  if(!note){
   note=make('p',null,'deskAerialNotice');note.id='deskAerialNotice';
   const anchor=$('desktopWorkbench').querySelector('.deskViewStrip');
   anchor?.append(note);
  }
  const prompt=view==='satellite'&&!API.getOnlineTiles();
  note.classList.toggle('deskHidden',!prompt);
  if(prompt){
   note.replaceChildren();
   note.append(make('span','Aerial imagery is disabled in settings. You can enable external tiles; viewed map coordinates will be shared with the tile provider.'));
   const go=make('button','Open Layers to opt in');go.type='button';
   go.addEventListener('click',()=>window.SeraphGeoLaptop.chooseTab('layers'));
   note.append(go);
  }
 }
  function applyView(id,save=true,{preserveLayers=false}={}){
   if(!validViews.has(id))return false;
   if(preserveLayers){
    if(id!=='minerals')return false;
    const claims=window.SeraphGeoR13Claims?.getState?.();
    const legal=window.SeraphGeoLaptopClaimResearch?.getState?.();
    if(claims?.desired!==true||legal?.visible?.claims!==true)return false;
    view=id;document.body.dataset.geoLaptopView=id;
    if(save)try{localStorage.setItem(storageKey,id);}catch{}
    viewButtons();aerialWarning();lastLegendSignature='';updateLegend(true);
    window.dispatchEvent(new CustomEvent('seraph-geo-laptop-view-change',{detail:{view:id,preserveLayers:true}}));
    return true;
   }
   const previous=view;
   view=id;document.body.dataset.geoLaptopView=id;
   // If clearing fails, do not mislabel a cluttered map as Clean.
   // A map preset may clear optional interpretation, not topography or roads.
   const clearing=window.SeraphGeoLaptopLayerCatalog?.clearOptional?.({preserveContext:true});
   if(clearing?.ok===false){
    view=previous;document.body.dataset.geoLaptopView=previous;
    const event=new CustomEvent('seraph-geo-preset-failed',{detail:{requested:id,errors:clearing.failures}});
    window.dispatchEvent(event);
    return false;
   }
   // Leaving a consented external basemap after consent is revoked must not
   // retain an aerial/street/tile base with no raster: restore the saved topo.
   if(id!=='satellite'&&!API.getOnlineTiles()&&
      ['aerial','topo','street'].includes($('baseSelect')?.value)){
    select('baseSelect','topo-saved');
    if($('r19TerrainMode')?.value==='none')select('r19TerrainMode','hillshade');
   }
   if(id==='clean'){
    select('baseSelect','topo-saved');select('r19TerrainMode','hillshade');
   }else if(id==='minerals'){
    check('miloToggle',true);
   }else if(id==='routes'){
    // Roads default ON at startup, but entering Paths must not reverse an
    // explicit Roads & Trails OFF or separately configured road preference.
   }else if(id==='geology'){
    check('geologyToggle',true);check('contactsToggle',true);
    API.setGeoLineVisible?.('faults',true);
   }else if(id==='satellite'){
    select('baseSelect','aerial');
   }
   // Do not force all presets back to the same Find tab.
   // Aerial opt-in never happens without explicit consent.
   if(save)try{localStorage.setItem(storageKey,id);}catch{}
   viewButtons();aerialWarning();lastLegendSignature='';
   updateLegend(true);
   window.dispatchEvent(new CustomEvent('seraph-geo-laptop-view-change',{detail:{view:id}}));
   return true;
  }
 // All color values below are copied from these exact R20.2D source renderers.
 const sectionList=[
  {name:'Elevation & backgrounds',description:'Terrain shading and imagery do not prove passability or surface obstacles.',items:[
    ['box','#b6c7c0','Gray relief','30m USGS bare-earth hillshade: light/dark reflects illumination, not risk'],
    ['box','#f0b637','Yellow slope','Approx. 10°–20° (30m DEM calculation)'],
    ['box','#f17d2c','Orange slope','Approx. 20°–30° (30m DEM calculation)'],
    ['box','#b42f28','Red slope','Approx. ≥30° (30m DEM calculation)'],
    ['hatched','#b0bdc4','Aerial imagery','Visible only with third-party tile consent; image dates vary'],
  ]},
  {name:'Geology · DOGAMI OGDC-8',description:'Transparent fills are rock-unit display groups. Fault traces are not mineral deposits.',items:[
    ['box','#368a61','Serpentinite / ultramafic rock','Green'],
    ['box','#5b8598','Mafic / basaltic rock','Blue-gray'],
    ['box','#aa84a7','Metamorphic rock','Purple'],
    ['box','#d8c6c7','Limestone / marble','Pale rose'],
    ['box','#c8b178','Sediments / alluvium','Sand/tan'],
    ['box','#c9a06c','Felsic / granitic rock','Orange-tan'],
    ['box','#9f9a77','Intermediate / andesitic rock','Olive-gray'],
    ['box','#7c8e7f','Other mapped lithologies','Muted green-gray'],
    ['line','#772c24','Fault trace','Dark reddish line'],
    ['line','#1e3538','Geologic contact','Thin slate line'],
    ['dashed','#772c24','Concealed mapped fault','Dashed trace'],
  ]},
  {name:'Mineral points · DOGAMI historical records',description:'Marker colors indicate the FIRST prioritized reported commodity family in multi-commodity records. They do not identify the most valuable mineral, deposit size, specimen type, market price or claimability.',items:[]},
  {name:'Paths, structures & water',description:'Mapped features may be stale, blocked, private, or closed. None grants right of entry.',items:[
    ['line','#1b56a5','USFS motor-vehicle road','Blue · MVUM inventory; check opening rules'],
    ['line','#218042','USFS system trail','Green · published NFS trail inventory'],
    ['line','#2f8b74','OSM footpath / track','User-contributed line; route status unverified'],
    ['line','#378fbc','Stream / watercourse','Blue mapped line; crossings unverified'],
    ['line','#ac3517','Historical building outline','Brick red; may be incomplete/outdated'],
    ['dashed','#ef9a39','Hypothetical transect','Orange dashed line; NOT a walking route'],
  ]},
  {name:'Research POIs · what the map symbols mean',description:'POI = Point of Interest: a location selected for follow-up because of historic records or mapped stream/rock contacts. It is NOT a confirmed specimen pocket, ore grade, discovery, or right of access. The number inside a marker is how many research POI points are clustered at that zoom, NOT mineral content.',items:[
    ['num','#f4d185','Gold-ring research marker','DOGAMI historical-source lead; number = grouped POI count'],
    ['num','#a1efd8','Teal-ring research marker','Stream/bedrock/contact research lead; number = grouped POI count'],
    ['diamond','#e6d59b','Single POI star','One documentary candidate; research priority score is a triage order 0–100, NOT a 0–100% deposit likelihood'],
  ]},
  {name:'Research layers & administrative screening',description:'The items below are evidence overlays, not ore predictions or legal conclusions.',items:[
    ['dot','#247f6a','Filtered DOGAMI sites','Teal circles · list search results, cluster number is record count'],
    ['num','#d4bd75','Research POI clusters','Number in dark circle is documentary candidate count'],
    ['diamond','#8dccb5','Crystal or host clue','Research association, not a confirmed crystal pocket'],
    ['line','#289299','Completed lidar survey · 2020+','Turquoise outline; year is project metadata'],
    ['line','#3c63c1','Completed lidar survey · 2015–19','Indigo outline; raster-pixel age unverified'],
    ['line','#445c6c','Completed lidar survey · older','Slate outline'],
    ['dashed','#b3278c','BLM active mining-case screen','Magenta dashed PLSS approximation; NOT claim boundary'],
    ['hatched','#c2af79','BLM management context','Administrative outlines, NOT private title'],
    ['dashed','#ddab34','BLM surface-managed area','Amber: investigate mineral-entry status; no certified claimability'],
    ['dashed','#bc3a36','BLM withdrawal-case screening','Red: check official legal effect, public-domain mineral estate and applicable withdrawal'],
  ]}
 ];
 function sourceMineralRows(){
  const g=window.SeraphGeoMineralFilter?.groups||[];
  const target=sectionList.find(s=>s.name.startsWith('Mineral points'));
  target.items=g.map(x=>['dot',x.color,x.label,'Reported commodity display family']);
  target.items.unshift(['num','#f5d185','Grouped historical sites','A numbered cluster means multiple source records near one displayed location']);
 }
 function legendRow(type,color,label,detail){
  const r=make('div',null,'legendRow');
  const dot=make('i',type==='num'?'3':null,'legendSample '+type);
  dot.setAttribute('aria-hidden','true');
  dot.style.setProperty('--swatch',color);
  if(!['line','dashed','dot','diamond','num','hatched'].includes(type))dot.style.backgroundColor=color;
  const span=make('span',null);span.append(make('span',label,'legendTitle'));
  if(detail)span.append(make('span',' — '+detail,'legendDetail'));
  r.append(dot,span);
  return r;
 }
 function activeLegendItems(){
  const rows=[];
  const yes=id=>$(id)?.checked===true;
  const terrain=$('r19TerrainMode')?.value;
  if(terrain==='hillshade')rows.push(['box','#b6c7c0','Gray terrain shading','30m relief, not trail-grade']);
  if(terrain==='slope')rows.push(['box','#f17d2c','Yellow / orange / red','30m steepness estimates']);
  if($('baseSelect')?.value==='aerial'&&API.getOnlineTiles())rows.push(['hatched','#b2b6ba','USGS aerial imagery','provider sees map-view bounds']);
  const access=window.SeraphGeoLaptopAccess?.getState();
  if(access?.target){
    rows.push(['dot','#ba5644','Map approach A → B','Two selected positions; NOT verified travel rights']);
    if(access.resultStatuses?.[access.selected]&&access.selected!=='none'){
      rows.push(['line',access.selected==='vehicle'?'#2b72d1':access.selected==='foot'?'#269a72':'#159bb5',
      access.selected==='vehicle'?'Vehicle network screen':access.selected==='foot'?'Footpath network screen':'Mapped river-only screen',
      'Source line only; conditions, legal access and remaining gaps UNKNOWN']);
    }
  }
  if(yes('deskMapMatches'))rows.push(['dot','#247f6a','Matching historical records','Numbers show clustered source sites']);
  if(yes('miloToggle'))rows.push(['dot','#ffcf3c','Historical mineral markers','Color = display commodity category']);
  if(yes('geologyToggle'))rows.push(['box','#368a61','Rock-unit colors','Mapped lithology categories']);
  if(yes('contactsToggle'))rows.push(['line','#772c24','Faults & contacts','Geological boundaries']);
  if(view==='routes')rows.push(['line','#3e4647','OSM roads / blue waterways','Regional orientation-only snapshot']);
  if(yes('r19RoadToggle'))rows.push(['line','#1b56a5','USFS roads','Designation does not equal current opening']);
  if(yes('r19TrailToggle'))rows.push(['line','#218042','USFS trails','Published inventory only']);
  if(yes('r5ExplorerTrailToggle')||yes('r5ExplorerForestToggle'))rows.push(['line','#2f8b74','OSM paths or tracks','Passability unverified']);
  if(yes('buildingsToggle'))rows.push(['line','#ac3517','Historic buildings','Outlines may be stale']);
  if(yes('r5ExplorerPoiToggle'))rows.push(['num','#d4bd75','Research POI clusters','Numbers = grouped leads']);
  if(yes('r5CrystalEnable'))rows.push(['diamond','#8dccb5','Crystal indicators','Documentary association only']);
  // Historical heatmap grid removed from the rendered map and legend (source archive retained).
  if(yes('deskLidarFootprints'))rows.push(['line','#289299','Completed lidar surveys','Outline color = survey year']);
  if(yes('deskClaimFootprints'))rows.push(['dashed','#b3278c','Mapped BLM mining cases','Approximate PLSS geometry']);
  const blm=window.SeraphGeoLaptopClaimResearch?.getState()?.visible||{};
  if(blm.blm)rows.push(['dashed','#ddab34','BLM surface management','Claimability not certified']);
  if(blm.withdrawals)rows.push(['dashed','#bc3a36','Withdrawal-case screening','Legal effect not determined']);
  if(blm.claims&&!yes('deskClaimFootprints'))rows.push(['dashed','#b3278c','Mapped active mining cases','PLSS approximations']);
  if(yes('r19SMAToggle'))rows.push(['hatched','#c2af79','Agency management','Administrative boundary, not title']);
  if(yes('r4ClaimsToggle'))rows.push(['hatched','#9161ad','Legacy claim screen','Not an official land-title survey']);
  if(yes('r5CrystalOreEnable')||yes('r5StreamBedrockEnable'))rows.push(['diamond','#d5aa65','Hypothesis candidates','Not measured ore']);
  return rows;
 }
 function createFullLegend(){
  sourceMineralRows();
  const node=$('deskLegendCatalog');node.replaceChildren();
  for(const group of sectionList){
    const region=make('section',null,'deskLegendGroup');
    const head=make('h3',group.name);
    head.append(make('span','REFERENCE'));
    region.append(head,make('p',group.description));
    for(const item of group.items)region.append(legendRow(...item));
    node.append(region);
  }
 }
 function updateLegend(force=false){
  const items=activeLegendItems(),sig=JSON.stringify(items);
  if(!force&&sig===lastLegendSignature)return;
  lastLegendSignature=sig;activeLayers=items.map(x=>x[2]);
  const compact=$('deskLegendCompact');compact.replaceChildren();
  if(items.length===0)compact.append(make('p','No active interpretation overlays; the base map is shown alone.','deskMuted'));
  else for(const entry of items.slice(0,8))compact.append(legendRow(...entry));
  if(items.length>8)compact.append(make('p','+'+(items.length-8)+' more enabled layers. Use the full legend.','deskMuted'));
  const count=$('deskLegendCount');
  if(count)count.textContent=items.length<=1?'Clean map':items.length+' shown';
  const now=$('deskLegendNow');now.replaceChildren();
  now.append(make('strong',items.length+' visible map layer'+(items.length===1?'':'s')));
  now.append(make('p',items.length?items.map(x=>x[2]).join(' · '):
   'No enabled research layers. Use one of the map-view presets to add just the information you need.','deskMuted'));
 }
 function toggleLegend(open){
  legendOpen=!!open;
  $('deskLegendPopover').classList.toggle('deskHidden',!legendOpen);
  $('deskLegendToggle').setAttribute('aria-expanded',String(legendOpen));
  if(legendOpen)updateLegend(true);
 }
 function init(){
  createFullLegend();
  for(const button of document.querySelectorAll('[data-clarity-view]')){
    button.addEventListener('click',()=>applyView(button.dataset.clarityView,true));
  }
  $('deskLegendToggle').addEventListener('click',()=>toggleLegend(!legendOpen));
  $('deskLegendClose').addEventListener('click',()=>toggleLegend(false));
  $('deskLegendFull').addEventListener('click',()=>{
    toggleLegend(false);window.SeraphGeoLaptop?.chooseTab('legend');
    $('desktopWorkbench').querySelector('.deskScroll').scrollTop=0;
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&legendOpen)toggleLegend(false);});
  document.addEventListener('click',e=>{
    if(legendOpen&&!$('deskLegendDock').contains(e.target))toggleLegend(false);
  });
  $('deskConsent')?.addEventListener('change',()=>{
    if(view==='satellite'){
      if(API.getOnlineTiles()){
        select('baseSelect','aerial'); // Retain the separately selected terrain layer.
      }else{select('baseSelect','topo-saved');select('r19TerrainMode','hillshade');}
      aerialWarning();updateLegend(true);
    }
  });
  window.addEventListener('seraph-geo-laptop-filter-update',()=>updateLegend(true));
  // Start each new page session with a clean USGS topo map, even if the
  // previous session ended in Satellite or another preset. Manual choices
  // remain available in-session; preserve mandatory claim screening.
  applyView('clean',false);
  // Refresh the late-bound legend after other DOMContentLoaded handlers.
  // Never re-enable roads here: that would undo a user's explicitly saved
  // Roads & Trails OFF when the Paths view restores on page reload.
  setTimeout(()=>{updateLegend(true);},120);
  let interval=setInterval(()=>{if(!document.hidden)updateLegend();},900);
  window.addEventListener('pagehide',()=>{clearInterval(interval);});
 }
 window.SeraphGeoLaptopClarity={
  setView:applyView,
  getState:()=>({view,legendOpen,activeLayers:activeLayers.slice(),mode:window.SeraphGeoExplorer?.getState().mode,
    filters:window.SeraphGeoLaptop?.getState()?.filteredRecords,online:API.getOnlineTiles()})
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();
