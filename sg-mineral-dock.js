'use strict';
/* Seraph Geo web: right-side direct material controls. Public-source data only.
 * No GPS collection, current claim determination, ore concentration or prospecting
 * probability is inferred from these switches or the source record count.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const filter=window.SeraphGeoMineralFilter;
 if(!$('desktopWorkbench')||!filter?.getExactOptions)return;
 const options=filter.getExactOptions(),ids=new Set(options.map(o=>o.id));
 const KEY='seraph-geo-web-materials-v1',HIDE_KEY='seraph-geo-web-right-panel-hidden-v1';
 const shaMilo='2f27e9d0ec3a938a85d64cda609e2b51f0d1a0a0a88150cbd660e0567aca96e1';
 const shaAtlas='804e8c00403193886458ec10e5430d1ac0e122fde8ac4205e5c0b2ed63fb5d84';
 const create=(tag,text,css)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(css)n.className=css;return n;};
 let selected=new Set(),rows=new Map(),records=[],atlas=[],ready=false,problem='',collapsed=false,countsCache=null,ownFilterChange=false,waypointScope=null,writingWaypoints=false;
 try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(a))selected=new Set(a.filter(x=>ids.has(x)));}catch{}
 try{collapsed=localStorage.getItem(HIDE_KEY)==='1';}catch{}
 const root=create('aside',null,'sgMineralDock');root.id='sgMineralDock';
 root.setAttribute('aria-label','Map views and mineral selector');
 root.setAttribute('role','region');
 const head=create('div',null,'sgDockHead');
 head.append(create('div',null,'sgDockTitle'));
 head.firstChild.append(create('strong','Map & minerals'),create('small','Josephine + Jackson counties'));
 const fold=create('button',null,'sgDockFold');fold.type='button';fold.id='sgDockFold';
 head.append(fold);root.append(head);
 const contents=create('div',null,'sgDockContents');
 const viewTitle=create('h3','Map view');
 const modes=create('div',null,'sgDockModes');
 const viewChoices=[['clean','Clean'],['minerals','Minerals'],['routes','Paths'],['geology','Rocks'],['satellite','Aerial']];
 const modeButtons=new Map();
 for(const [id,label] of viewChoices){
  const b=create('button',label,'sgDockMode');
  b.type='button';b.dataset.clarityView=id;
  b.setAttribute('aria-pressed','false');
  b.addEventListener('click',()=>window.SeraphGeoLaptopClarity?.setView(id,true));
  modes.append(b);modeButtons.set(id,b);
 }
 contents.append(viewTitle,modes);
 const aerial=create('p',null,'sgDockAerial');aerial.id='sgDockAerial';
 aerial.textContent='Aerial imagery uses external providers. Enable it explicitly in Layers to share the viewed map area.';
 contents.append(aerial);
 // Paleontology is a distinct sourced layer, not a DOGAMI mineral commodity.
 const fossilSection=create('section',null,'sgDockFossils');
 const fossilLabel=create('label');
 const fossilToggle=create('input');fossilToggle.id='sgFossilToggle';fossilToggle.type='checkbox';fossilToggle.disabled=true;
 fossilToggle.setAttribute('aria-label','Show documented fossil collection records');
 fossilLabel.append(fossilToggle,create('strong','Fossil records · PBDB'));
 const fossilStatus=create('small','Verifying fossil source records…','sgFossilSource');
 fossilStatus.id='sgFossilStatus';
 const fossilChoice=create('select');fossilChoice.id='sgFossilSiteChoice';
 fossilChoice.setAttribute('aria-label','Browse documented fossil collection sites');
 fossilChoice.disabled=true;
 const fossilPlaceholder=create('option','Browse individual fossil records…');fossilPlaceholder.value='';
 fossilChoice.append(fossilPlaceholder);
 fossilSection.append(fossilLabel,fossilStatus,fossilChoice);contents.append(fossilSection);
 const mineralHead=create('div',null,'sgDockSectionHead');
 mineralHead.append(create('h3','Show these minerals'));
 const search=create('input');search.type='search';search.id='sgMineralSearch';search.placeholder='Find a mineral…';
 search.setAttribute('aria-label','Find a mineral in this selector');
 contents.append(mineralHead,search,create('p','Exact mineral choices replace the legacy commodity-family filter; other map layers stay as chosen.','sgDockCaution'));
 const list=create('div',null,'sgDockList');list.id='sgDockList';list.setAttribute('aria-label','Reported minerals and rockhounding leads');
 let lastGroup=null;
 for(const item of options){
  if(item.group!==lastGroup){const h=create('h4',item.group,'sgDockGroupName');h.dataset.group=item.group;list.append(h);lastGroup=item.group;}
  const label=create('label',null,'sgDockItem');label.dataset.material=item.id;
  const input=create('input');input.type='checkbox';input.value=item.id;input.checked=selected.has(item.id)&&view()==='minerals';
  input.setAttribute('aria-label','Show '+item.label+' locations');
  const content=create('span',null,'sgDockItemText');
  content.append(create('strong',item.label));
  const count=create('small','Verifying records…');count.dataset.countFor=item.id;count.id='sgCount_'+item.id;
   input.disabled=true;input.setAttribute('aria-describedby',count.id+' sgDockCaution');
  content.append(count);label.append(input,content);
  input.addEventListener('change',()=>choose(item.id,input.checked));
  rows.set(item.id,{input,label,count});
  list.append(label);
 }
 contents.append(list);
 const actions=create('div',null,'sgDockActions');
 const all=create('button','All historical','sgDockAction');
 all.type='button';all.id='sgDockShowAll';
 all.addEventListener('click',()=>{
  if(!ready){status();return;}
  const previous=new Set(selected);
  selected.clear();
  if(window.SeraphGeoLaptopClarity?.setView?.('minerals',true,{preserveLayers:true})!==true){
   selected=previous;syncRows();status();return;
  }
  save();syncRows();status();notifySelection();
 });
 const clear=create('button','Clear minerals','sgDockAction sgDockClear');
 clear.type='button';clear.id='sgDockClear';
 clear.addEventListener('click',()=>{
  if(!ready){status();return;}
  selected.clear();clearMineralLayer();save();syncRows();status();notifySelection();
 });
 actions.append(all,clear);contents.append(actions);
 const controls=create('div',null,'sgDockJump');
 const find=create('button','Research sites');
 find.type='button';find.addEventListener('click',()=>window.SeraphGeoLaptop?.chooseTab('explore'));
 const layers=create('button','Advanced layers');
 layers.type='button';layers.addEventListener('click',()=>window.SeraphGeoLaptop?.chooseTab('layers'));
 controls.append(find,layers);contents.append(controls);
 const state=create('p','Choose a mineral to display only matching sources.','sgDockStatus');
 state.id='sgDockStatus';state.setAttribute('role','status');
 contents.append(state);
 const caution=create('p','Record count is not ore grade or abundance. Purple map markers represent earlier atlas hypotheses, not confirmed deposits. An old mine record is not current access or claim permission.','sgDockCaution');
  caution.id='sgDockCaution';contents.append(caution);
 root.append(contents);
 $('app').append(root);
 function save(){try{localStorage.setItem(KEY,JSON.stringify([...selected]));}catch{}}
 function setChecked(id,value){
  const e=$(id);if(!e||e.checked===!!value)return;
  e.checked=!!value;e.dispatchEvent(new Event('change',{bubbles:true}));
 }
 // The legacy app can dispatch a saved MILO-on state after this module
 // initializes. Until the exact source SHA checks complete, reject every
 // attempt to re-enable historical or hypothesis markers.
 for(const id of ['miloToggle','stopsToggle']){
  const element=$(id);
  element?.addEventListener('change',()=>{
   if(!ready&&element.checked)setChecked(id,false);
  });
 }
 function view(){return window.SeraphGeoLaptopClarity?.getState()?.view||'clean';}
 function syncFossils(){
  const fs=window.SeraphGeoFossils?.getState?.();
  fossilToggle.disabled=!fs?.ready;
  fossilToggle.checked=!!fs?.enabled;
  fossilChoice.disabled=!fs?.ready;
  if(fs?.ready&&fossilChoice.options.length===1){
   const rows=window.SeraphGeoFossils?.getRecords?.()||[];
   for(const row of rows.slice().sort((a,b)=>a.county.localeCompare(b.county)||a.name.localeCompare(b.name))){
    const opt=create('option',row.county+' · '+row.name+' ('+row.age+')');
    opt.value=row.id;fossilChoice.append(opt);
   }
  }
  fossilStatus.textContent=fs?.ready?
   fs.records+' documented collection sites · '+fs.occurrences+
     ' fossil occurrences. Coordinates may be estimated. Not an access permit.':
   fs?.problem?'Fossil source unavailable: '+fs.problem:'Verifying PBDB fossil source…';
 }
 fossilToggle.addEventListener('change',()=>{
  const fossils=window.SeraphGeoFossils,requested=fossilToggle.checked;
  if(!fossils?.getState?.().ready){syncFossils();return;}
  if(fossils.setEnabled(requested)!==true){syncFossils();return;}
  syncFossils();
 });
 fossilChoice.addEventListener('change',()=>{
  const id=fossilChoice.value;if(!id)return;
  if(window.SeraphGeoFossils?.focusById?.(id)!==true){syncFossils();return;}
  syncFossils();
 });
 window.addEventListener('seraph-geo-fossils-change',syncFossils);
 syncFossils();
 function setExact(materials,activate){
  ownFilterChange=true;
  try{return filter.setExactMaterials(materials,activate);}
  finally{ownFilterChange=false;}
 }
 function effectiveSelected(){
  return ready&&$('miloToggle')?.checked?filter.getExactMaterials():[];
 }
 function matchesAtlas(feature){
  const active=effectiveSelected();
  return !active.length||active.some(id=>filter.matchesExactAtlas(feature,id));
 }
 function notifySelection(){
  window.dispatchEvent(new CustomEvent('seraph-geo-mineral-dock-change',{
   detail:{activeView:view(),materials:[...selected],visible:effectiveSelected().length>0}
  }));
 }
 function writeWaypoints(on){
  writingWaypoints=true;
  try{setChecked('stopsToggle',on);}finally{writingWaypoints=false;}
 }
 function releaseWaypoints(restore=true){
  if(waypointScope!==null&&restore)writeWaypoints(waypointScope);
  waypointScope=null;
 }
 function clearMineralLayer(){
  setChecked('miloToggle',false);
  releaseWaypoints();
  setExact([],false);
 }
 function countAtlasSelected(){return ready&&selected.size?atlas.filter(matchesAtlas).length:0;}
 function renderCounts(){
  for(const item of options){
   const entry=rows.get(item.id);
   if(!entry)continue;
   if(!ready){entry.count.textContent=problem?'Source count unavailable':'Verifying source counts…';entry.input.disabled=true;continue;}
   const {official,leads}=countsCache[item.id];
   entry.input.disabled=false;
   entry.input.setAttribute('aria-label',
    official===0&&leads>0?'Show '+item.label+' atlas research leads, no DOGAMI occurrence recorded':
    'Show '+item.label+' historical records'+(leads?' and atlas research leads':''));
   entry.count.textContent=official.toLocaleString()+' records'+(leads?' · '+leads+' leads':'');
   entry.label.title=leads?'Includes '+leads+' earlier atlas research waypoint(s), not confirmed occurrences':'DOGAMI historical mineral mentions, not graded samples';
   entry.label.dataset.empty=official===0&&leads===0?'true':'false';
  }
 }
 function syncRows(){
  const active=new Set(effectiveSelected());
  for(const [id,row] of rows){
   row.input.checked=active.has(id);
   row.label.dataset.saved=selected.has(id)&&!active.has(id)?'true':'false';
  }
 }
 function status(){
  const which=view();
  for(const [id,b] of modeButtons)b.setAttribute('aria-pressed',String(id===which));
  aerial.hidden=which!=='satellite'||!!window.SeraphGeoTest?.getOnlineTiles();
  const active=effectiveSelected();
  const names=active.map(id=>options.find(o=>o.id===id)?.label||id);
   if(problem){state.textContent='Mineral source verification failed: '+problem+'. Material selection is disabled.';return;}
   if(!ready){state.textContent='Verifying public source records before enabling mineral selections…';return;}
  if(!$('miloToggle')?.checked)
   state.textContent='No historical mineral markers selected. Your other map layers stay as chosen. Select a mineral or All historical.';
  else if(!active.length)
   state.textContent=filter.getActiveFamilies().length?'Showing selected historical commodity families. Other map layers are unchanged.':'The source contains 3,131 historical DOGAMI records. Markers appear at supported zoom and within view.';
  else if(!ready)
   state.textContent=names.join(' + ')+': filtering source records; waypoint counts loading.';
  else {
   const n=records.filter(f=>active.some(id=>filter.matchesExactFeature(f,id))).length;
   const a=countAtlasSelected();
   state.textContent=names.length>4
    ?names.length+' selected mineral types: '+n.toLocaleString()+' official records'+(a?' + '+a+' research leads':'')+'.'
    :names.join(' + ')+': '+n.toLocaleString()+' official records'+(a?' + '+a+' atlas research leads':'')+'.'+(!n&&a?' Leads are unverified hypotheses.':'');
   if([...selected].some(id=>options.find(o=>o.id===id)?.tags?.includes('radioactive')))
    state.textContent+=' RADIOACTIVE MATERIAL: Historical map references only; not a collecting or handling recommendation.';
  }
 }
 function syncResearchWaypoints(){
  if(!ready)return;
  if(!effectiveSelected().length){releaseWaypoints();return;}
  if(waypointScope===null)waypointScope=!!$('stopsToggle')?.checked;
  writeWaypoints(waypointScope||countAtlasSelected()>0);
 }
 function applyCurrent(){
  if(!ready){
   setExact([...selected],false);
   setChecked('miloToggle',false);setChecked('stopsToggle',false);
   status();return;
  }
  if(view()==='minerals'){
   setExact([...selected],true);
   setChecked('miloToggle',true);
   syncResearchWaypoints();
  }else{
   releaseWaypoints(false);
   setExact([...selected],false);
  }
  syncRows();status();
 }
 function setMaterials(materials,on){
  if(!ready||!Array.isArray(materials)||materials.some(id=>!ids.has(id))){syncRows();status();return false;}
  const previous=new Set(selected),active=effectiveSelected(),next=new Set(active);
  for(const id of materials){if(on)next.add(id);else next.delete(id);}
  if(next.size===active.length&&active.every(id=>next.has(id))){syncRows();status();return true;}
  selected=next;
  if(next.size){
   const applied=window.SeraphGeoLaptopClarity?.setView?.('minerals',true,{preserveLayers:true});
   if(applied!==true){
    selected=previous;syncRows();status();
    state.textContent='Selection not applied. Required claim screening is unavailable.';
    return false;
   }
  }else{
   clearMineralLayer();
  }
  save();syncRows();status();notifySelection();
  return true;
 }
 function choose(id,on){return setMaterials([id],on);}
 fold.addEventListener('click',()=>{collapsed=!collapsed;foldState();});
 function foldState(){
  root.classList.toggle('sgDockCollapsed',collapsed);
  fold.textContent=collapsed?'Show':'Hide';
  fold.setAttribute('aria-expanded',String(!collapsed));
  fold.setAttribute('aria-controls','sgDockContents');
  try{localStorage.setItem(HIDE_KEY,collapsed?'1':'0');}catch{}
 }
 contents.id='sgDockContents';foldState();
 search.addEventListener('input',()=>{
  const q=search.value.toLowerCase().trim();
  for(const item of options)rows.get(item.id).label.hidden=!!q&&
   ![item.label,item.group,item.searchTerms||'',...(item.tags||[])].join(' ').toLowerCase().includes(q);
  for(const h of list.querySelectorAll('h4')){
   h.hidden=![...rows.values()].some(x=>x.label.previousElementSibling===h&&!x.label.hidden);
   const group=h.dataset.group;
   h.hidden=!options.some(x=>x.group===group&&!rows.get(x.id).label.hidden);
  }
 });
 const detail=$('detail');
 if(detail)new MutationObserver(()=>{
  if(!detail.classList.contains('hidden')&&!collapsed){collapsed=true;foldState();}
 }).observe(detail,{attributes:true,attributeFilter:['class']});
 window.addEventListener('seraph-geo-laptop-view-change',applyCurrent);
 window.addEventListener('seraph-geo-mineral-filter-change',()=>{
  if(!ownFilterChange&&ready){selected=new Set(filter.getExactMaterials());save();if(!effectiveSelected().length)releaseWaypoints();}
  syncRows();status();
 });
 $('miloToggle')?.addEventListener('change',()=>{if(ready&&!$('miloToggle').checked)releaseWaypoints();syncRows();status();notifySelection();});
 $('stopsToggle')?.addEventListener('change',()=>{if(!writingWaypoints&&waypointScope!==null)waypointScope=!!$('stopsToggle').checked;});
 async function verifiedJSON(path,expected,count){
  const resp=await fetch(path,{cache:'no-store'});if(!resp.ok)throw Error(path+' HTTP '+resp.status);
  const bytes=await resp.arrayBuffer();
  const actual=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==expected)throw Error(path+' source SHA mismatch');
  const o=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(o.features)||o.features.length!==count)throw Error(path+' source count mismatch');
  return o.features;
 }
 async function load(){
  try{
   const [a,b]=await Promise.all([
    verifiedJSON('./data/milo4_josephine_jackson_source.geojson',shaMilo,3131),
    verifiedJSON('./data/atlas.geojson',shaAtlas,23)
   ]);
   records=a;atlas=b;ready=true;problem='';
   countsCache=Object.fromEntries(options.map(item=>[item.id,{
    official:records.reduce((n,f)=>n+(filter.matchesExactFeature(f,item.id)?1:0),0),
    leads:atlas.reduce((n,f)=>n+(filter.matchesExactAtlas(f,item.id)?1:0),0)
   }]));
   renderCounts();applyCurrent();
  }catch(e){
   problem=String(e);ready=false;countsCache=null;
   setChecked('miloToggle',false);setChecked('stopsToggle',false);
   renderCounts();status();
  }
 }
 window.SeraphGeoMineralDock={
  matchesAtlas,choose,setMaterials,showAll:()=>all.click(),clear:()=>clear.click(),
  hasSelected:()=>effectiveSelected().length>0,
  getState:()=>({selected:[...selected],visibleSelected:effectiveSelected(),view:view(),ready,
   counts:ready?Object.fromEntries(options.map(x=>[x.id,{
    official:countsCache[x.id].official,research:countsCache[x.id].leads}])):null,
   visibleResearch:countAtlasSelected(),fossils:window.SeraphGeoFossils?.getState?.()||null,collapsed,problem})
 };
 applyCurrent();syncRows();renderCounts();void load();
})();
