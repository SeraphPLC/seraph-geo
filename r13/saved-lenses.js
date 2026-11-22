'use strict';
/* R13 Classic Exploration: all native layers individually selectable and
 * deliberate named search presets. Zero hidden network permission grants.
 * No source data is deleted when hiding a lens. Saved presets are local only.
 */
(()=>{
 const $=id=>document.getElementById(id),CAT=()=>window.SeraphGeoLaptopLayerCatalog;
 const KEY='sg-r13-saved-research-screens-v1';
 const E=(tag,txt,cl)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cl)x.className=cl;return x;};
 const EXTRAS=[
  {id:'r4HalosToggle',label:'Classic reported-mineral glows',detail:'Visual overlap only, not resource density',group:'Classic research display'},
  {id:'r13ResearchGlow',label:'Research hotspot intensity',detail:'117 source-ranked POIs, not mineral probability',group:'Classic research display'},
  {id:'r5CrystalHost',label:'Crystal host-rock associations',detail:'Screening hypotheses, not confirmed pockets',group:'Classic research display'},
  {id:'r5CrystalShowStreams',label:'Mapped stream context',detail:'Unverified hydraulic relationship',group:'Classic research display'},
  {id:'r4CandidatesToggle',label:'Historical claim screening leads',detail:'NOT legally available or safe land',group:'Research screening'},
  {id:'r4ClaimsToggle',label:'Legacy BLM claim outlines',detail:'Fallback when upgraded MLRS source unavailable',group:'Research screening'}
 ];
 const SAFE_EXCLUDES=new Set(['onlineImagery','deskCompareToggle']);
 const AVAILABLE=['all','gold','pgm','silver','gem','copper','nickel','chromium','tungsten','manganese','other-metal','industrial','unclassified'];
 const reservedIDs=new Set(['r13ResearchGlow','blmClaims','blmWithdrawn','r4ClaimsToggle']);
 let presets=[],selected='',lastSaved='',busy=false,statusText='Select any combination of lenses. Save a named search only when you want to.',errors=[],changes=0;
 function status(t){statusText=t;const x=$('r13LensStatus');if(x)x.textContent=t;}
 function catalog(){const base=CAT()?.getDefinitions?.()||[];
  return [...base,...EXTRAS.filter(x=>!base.some(y=>y.id===x.id))];
 }
 const isOn=id=>{
  if(id==='r13ResearchGlow')return !!window.SeraphGeoR13Glow?.getState?.().visible;
  if(id==='r4ClaimsToggle')return !!$('r4ClaimsToggle')?.checked;
  return CAT()?.isOn?.(id)??!!$(id)?.checked;
 };
 const set=id=>{
  if(id==='r13ResearchGlow')return true;
  return !!CAT()?.getDefinitions?.().some(x=>x.id===id)||EXTRAS.some(x=>x.id===id);
 };
 async function apply(id,on,{manual=false}={}){
  if(!set(id))return false;
  if(id==='r13ResearchGlow')return window.SeraphGeoR13Glow?.setVisible?.(!!on)===true;
  if(id==='blmClaims'||id==='blmWithdrawn'){
   if(id==='blmClaims'&&!on)return true; // Claims always ON; preset cannot remove it.
   const key=id==='blmClaims'?'claims':'withdrawals',source=window.SeraphGeoLaptopClaimResearch;
   if(!source?.getState?.().ready){status('MLRS claim/withdrawal evidence not verified; source not changed.');return false;}
   const ok=source.setLayer(key,!!on);
   if(id==='blmClaims')window.SeraphGeoR13Claims?.setEnabled?.(!!on);
   return ok===true;
  }
  if(SAFE_EXCLUDES.has(id)&&on&&!manual){
   status('Network-based imagery/comparison is never enabled by a saved search; open its original consent control.');
   return false;
  }
  const target=$(id);
  if(EXTRAS.some(x=>x.id===id)&&target?.type==='checkbox'){
   if(target.checked!==!!on){target.checked=!!on;target.dispatchEvent(new Event('change',{bubbles:true}));}
   return true;
  }
  return CAT()?.toggle?.(id,!!on)===true;
 }
 function read(){
  try{
   const p=JSON.parse(localStorage.getItem(KEY)||'[]');
   if(!Array.isArray(p))return [];
   const ids=new Set(catalog().map(x=>x.id));
   return p.filter(x=>x&&typeof x.name==='string'&&x.name.length<=56&&Array.isArray(x.layers)&&x.layers.length<=80&&
       x.layers.every(s=>typeof s==='string'&&ids.has(s))&&AVAILABLE.includes(x.mineral||'all'))
      .slice(0,16).map(x=>({name:x.name,layers:[...new Set(x.layers)],mineral:x.mineral||'all',
       poiType:String(x.poiType||'all'),poiSearch:String(x.poiSearch||'').slice(0,90),families:Array.isArray(x.families)?x.families.filter(f=>AVAILABLE.includes(f)).slice(0,12):undefined,saved:String(x.saved||'')}));
  }catch{return [];}
 }
 function persist(){try{localStorage.setItem(KEY,JSON.stringify(presets));return true;}catch{status('Local storage full: search could not be saved.');return false;}}
 function snapshot(){
  const current=catalog().filter(x=>isOn(x.id)).map(x=>x.id).filter(id=>!SAFE_EXCLUDES.has(id));
  return {layers:current,mineral:window.SeraphGeoMineralFilter?.getSelected?.()||'all',families:window.SeraphGeoMineralFilter?.getActiveFamilies?.()||[],
   poiType:$('r5ExplorerPoiType')?.value||'all',poiSearch:$('r5ExplorerPoiSearch')?.value||'',
   saved:new Date().toISOString()};
 }
 function save(){
  const inp=$('r13SaveName'),name=(inp?.value||'').trim().slice(0,56);
  if(!name){status('Give this search a name first.');return false;}
  const point=snapshot();const index=presets.findIndex(p=>p.name.toLowerCase()===name.toLowerCase());
  const record={name,...point};
  if(index>=0)presets.splice(index,1,record);
  else if(presets.length>=16){status('Maximum 16 saved searches. Delete an unused search to continue.');return false;}
  else presets.push(record);
  if(!persist())return false;
  lastSaved=name;changes++;renderSaved();status('Saved '+name+' on this device: '+record.layers.length+' local lens choices and active mineral/POI filters. No private map coordinates stored.');
  return true;
 }
 let task=Promise.resolve();
 function serial(fn){
  const next=task.then(fn,fn);task=next.catch(e=>{errors.push(String(e));});
  return next;
 }
 async function load(name){
  if(busy)return false;
  const profile=presets.find(x=>x.name===name);if(!profile)return false;
  busy=true;const before=snapshot();
  try{
   const all=catalog(),desired=new Set(profile.layers);
   // Apply only changed selections, do not rewrite or re-fetch untouched layers.
   // The native layer registry handles its original source redraw functions.
   for(const item of all){
    if(SAFE_EXCLUDES.has(item.id))continue;
    const on=desired.has(item.id);if(isOn(item.id)===on)continue;
    if(!(await apply(item.id,on)))throw Error('Unavailable lens: '+item.label);
    await Promise.resolve();
   }
   if(profile.families)window.SeraphGeoMineralFilter?.setActiveFamilies?.(profile.families);else window.SeraphGeoMineralFilter?.setSelected?.(profile.mineral);
   window.SeraphGeoExplorer?.setPOIFilter?.(profile.poiType);
   const input=$('r5ExplorerPoiSearch');if(input){input.value=profile.poiSearch;input.dispatchEvent(new Event('input',{bubbles:true}));}
   CAT()?.sync?.();changes++;renderAll();status('Loaded saved research screen "'+name+'". Local network permissions remain unchanged.');return true;
  }catch(e){
   errors.push(String(e));status('Unable to fully restore "'+name+'": '+String(e.message||e)+'. Existing data unchanged.');
   // Do not call a global clarity preset (which would reset research settings).
   // Restore the previous independent visibility state when possible.
   for(const item of catalog())if(!SAFE_EXCLUDES.has(item.id)&&isOn(item.id)!==before.layers.includes(item.id))await apply(item.id,before.layers.includes(item.id)).catch(()=>{});
   window.SeraphGeoMineralFilter?.setActiveFamilies?.(before.families||[]);
   CAT()?.sync?.();return false;
  }finally{busy=false;}
 }
 function remove(name){
  const n=presets.findIndex(x=>x.name===name);if(n<0)return false;
  presets.splice(n,1);persist();changes++;renderSaved();
  status('Deleted only the saved search "'+name+'". Map source files and original data are retained.');return true;
 }
 function renderSaved(){
  const select=$('r13SavedSearch');if(!select)return;
  const old=select.value;select.replaceChildren(E('option','Choose saved search…'));
  select.firstChild.value='';
  for(const p of presets){const o=E('option',p.name);o.value=p.name;select.append(o);}
  select.value=presets.some(p=>p.name===old)?old:'';
  $('r13SavedCount').textContent=presets.length+' saved on this device';
 }
 function renderAll(){
  const holder=$('r13AllLenses');if(!holder)return;holder.replaceChildren();
  let current='';
  for(const item of catalog()){
   if(current!==item.group){current=item.group;holder.append(E('h4',current));}
   const row=E('label',undefined,'r13LensRow'),input=E('input');input.type='checkbox';input.dataset.lens=item.id;
   input.checked=!!isOn(item.id);
   input.addEventListener('change',()=>{
    if(busy){input.checked=!input.checked;return;}
    // Per-lens interaction is explicit. Network access remains guarded by original UI.
    serial(async()=>{
     const expected=input.checked;const ok=await apply(item.id,expected,{manual:true});
     if(!ok){input.checked=!!isOn(item.id);status('Lens unavailable or consent required: '+item.label);}
     else{changes++;CAT()?.sync?.();status('Showing '+catalog().filter(x=>isOn(x.id)).length+' selected layers. Every lens remains independently selectable.');}
     renderAll();
    });
   });
   const desc=E('span',undefined,'r13LensWords');desc.append(E('strong',item.label),E('small',item.detail));
   row.append(input,desc);holder.append(row);
  }
  const count=$('r13LensCount');if(count)count.textContent=catalog().filter(x=>isOn(x.id)).length+' / '+catalog().length+' lenses on';
 }
 function build(){
  const panel=$('deskTabLayers'),app=$('app');if(!panel||!app)return;
  const box=E('section',undefined,'r13LensBox');box.id='r13LensBox';
  box.append(E('h2','Classic map · All lenses'));
  box.append(E('p','Keep the glowing POIs and earlier map controls. Turn any scientific or access lens on independently. Nothing is removed by hiding a layer.','r13Muted'));
  const top=E('div',undefined,'r13QuickActions');
  const glow=E('button','✦ POI glow', 'r13QuickGlow');glow.type='button';glow.addEventListener('click',()=>{void apply('r13ResearchGlow',!isOn('r13ResearchGlow')).then(renderAll);});
  const show=E('button','Show all local evidence');show.type='button';show.id='r13AllEvidence';show.addEventListener('click',()=>{
   // Preserve the original R5 one-click all-evidence experience. It knows how
   // to reconcile the source controls and is less thrashy than N independent clicks.
   window.SeraphGeoExplorer?.setMode?.('all');
   window.SeraphGeoR13Claims?.setEnabled?.(true);
   renderAll();status('Classic All Evidence enabled, with mapped claim/withdrawal warnings ON.');
  });
  const restore=E('button','Show 2-county claim boxes');restore.type='button';restore.addEventListener('click',()=>{
   window.SeraphGeoR13Claims?.setEnabled?.(true);renderAll();
  });
  top.append(glow,show,restore);box.append(top);
  const count=E('p','Checking source-backed options…','r13LensCount');count.id='r13LensCount';box.append(count);
  const picker=E('div',undefined,'r13AllLenses');picker.id='r13AllLenses';box.append(picker);
  const savePanel=E('section',undefined,'r13SavePanel');savePanel.append(E('h3','Save this research search'));
  savePanel.append(E('p','Saved locally, only when you press Save. Includes lens visibility, commodity family and POI filter; excludes personal GPS/home coordinates and online-service permissions.','r13Muted'));
  const inp=E('input');inp.id='r13SaveName';inp.type='text';inp.maxLength=56;inp.placeholder='Name: Gold + Crystal Ridge';inp.setAttribute('aria-label','Saved research screen name');
  const saveBtn=E('button','Save current search');saveBtn.id='r13SaveNow';saveBtn.type='button';saveBtn.addEventListener('click',save);
  const saved=E('select');saved.id='r13SavedSearch';saved.setAttribute('aria-label','Choose an existing saved research screen');
  const savedCount=E('p','0 saved','r13Muted');savedCount.id='r13SavedCount';
  const loadBtn=E('button','Load selected search');loadBtn.id='r13LoadSaved';loadBtn.type='button';loadBtn.addEventListener('click',()=>serial(()=>load(saved.value)));
  const deleteBtn=E('button','Delete selected preset');deleteBtn.id='r13DeleteSaved';deleteBtn.type='button';deleteBtn.addEventListener('click',()=>remove(saved.value));
  const actions=E('div',undefined,'r13QuickActions');actions.append(saveBtn,loadBtn,deleteBtn);
  savePanel.append(inp,actions,saved,savedCount);box.append(savePanel);
  const note=E('p','Claim boxes are source-approximate BLM case polygons. Withdrawals are warnings; neither is a complete live prohibition map. Unknown or unmapped status does not authorize collection.','r13Caveat');box.append(note);
  const statusNode=E('p',statusText,'r13LensStatus');statusNode.id='r13LensStatus';statusNode.setAttribute('role','status');box.append(statusNode);
  panel.prepend(box);
  // Always accessible map overlay button. The native left Layers tab stays
  // the full list; no huge floating panel needed over the map.
  const shortcut=E('button','Lenses','r13MapLensesButton');shortcut.type='button';shortcut.id='r13MapLensesButton';
  shortcut.addEventListener('click',()=>{
   window.SeraphGeoR13MapFirst?.changeMapOnly(false);
   window.SeraphGeoLaptop?.chooseTab?.('layers');
   box.scrollIntoView({block:'start'});
  });app.append(shortcut);
  presets=read();renderSaved();renderAll();
  const t=setInterval(()=>{if(!document.hidden&&!busy)renderAll();},2200);
  window.addEventListener('pagehide',()=>clearInterval(t));
 }
 window.SeraphGeoR13Saved={
  getState:()=>({presets:presets.map(v=>({...v,layers:v.layers.slice()})),selected:catalog().filter(x=>isOn(x.id)).map(x=>x.id),
    lensCount:catalog().length,busy,errors:errors.slice(),changes,status:statusText}),
  save,load:name=>serial(()=>load(name)),remove,toggle:(id,on)=>serial(()=>apply(id,on,{manual:true})),renderAll,
  capture:snapshot
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else build();
})();
