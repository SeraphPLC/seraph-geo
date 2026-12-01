'use strict';
/* Seraph Geo R14.2 — One-tap five favorites + first-class BLM surface notice.
 * Original 33 source-backed lenses remain individually selectable.
 * BLM surface management (SMA) is NOT title, unclaimed minerals, public
 * right of access, or permission to explore/extract. Claim-case polygons
 * remain separate from BLM agency administration polygons.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const E=(tag,content,cls)=>{
  const el=document.createElement(tag);if(content!==undefined)el.textContent=content;
  if(cls)el.className=cls;return el;
 };
 const S=()=>window.SeraphGeoLaptopClaimResearch;
 const C=()=>window.SeraphGeoLaptopLayerCatalog;
 const M=()=>window.SeraphGeoMineralFilter;
 const R=()=>window.SeraphGeoR13Claims;
 const roads=['r19RoadToggle','r19TrailToggle','roadOverview'];
 const ROAD_KEY='sg-r14-2-road-trail-preset-v1';
 const OSM_ROAD_PREF_KEY='sg-r8-osm-road-overview-v1';
 const USFS_ROAD_PREF_KEY='sg-r9-usfs-roads-v1';
 const USFS_TRAIL_PREF_KEY='sg-r9-usfs-trails-v1';
 const keys=['gold','gems','blm','claims','paths'];
 const labels={
  gold:'Gold',gems:'Crystals & Agates',blm:'BLM Land',
  claims:'Claims / Restrictions',paths:'Roads & Trails'
 };
 let ready=false,changes=0,errors=[],buttons=[],keyRoot=null,legendOpen=false,mapDock=null,quickButton=null;
 let preferenceSaved=true,preferenceInconsistent=false,preferenceUnreadable=false,liveLayerRestored=true;
 function gemIds(){
  return M()?.getExactOptions?.().filter(x=>x.group==='Rockhounding'&&
   !['fossils','meteorites','obsidian','petrified-wood'].includes(x.id)).map(x=>x.id)||[];
 }
 function source(){
  const s=S()?.getState?.(),r=R()?.getState?.(),m=M(),dock=window.SeraphGeoMineralDock?.getState?.();
  const onMap=$('miloToggle')?.checked===true;
  const exact=dock?.ready===true?dock.visibleSelected||[]:m?.getExactMaterials?.()||[];
  const families=m?.getActiveFamilies?.()||[];
  const gems=gemIds(),mappedGems=exact.filter(id=>gems.includes(id));
  const crystals=!!C()?.isOn?.('r5CrystalEnable');
  return {s,r,ready:!!s?.ready,visible:window.SeraphGeoR143LandStatus?.getState?.().ready?
    window.SeraphGeoR143LandStatus.getState().selected.BLM:!!s?.visible?.blm,
   claims:!!r?.desired,claimsReady:!!r?.ready,
   road:C()?.isOn?.('r19RoadToggle')===true&&C()?.isOn?.('r19TrailToggle')===true,
   gold:onMap&&(exact.includes('gold')||families.includes('gold')),
   gem:(onMap&&(mappedGems.length>0||families.includes('gem')))||crystals,
   gemPartial:dock?.ready===true&&onMap&&mappedGems.length>0&&mappedGems.length<gems.length,
   dockReady:!!dock?.ready};
 }
 function on(k){
  const a=source();
  if(k==='gold')return a.gold;
  if(k==='gems')return a.gem;
  if(k==='blm')return a.visible;
  if(k==='claims')return a.claims;
  if(k==='paths')return a.road;
  return false;
 }
 function status(s){
  const target=$('sg142QuickStatus');if(target)target.textContent=s;
 }
 function persistRoadPreset(flag){
  preferenceInconsistent=false;preferenceUnreadable=false;
  const keys=[ROAD_KEY,OSM_ROAD_PREF_KEY,USFS_ROAD_PREF_KEY,USFS_TRAIL_PREF_KEY];
  let prior=null,writesStarted=false;
  try{
   prior=keys.map(key=>localStorage.getItem(key));
   const value=flag?'on':'off';
   for(const key of keys){writesStarted=true;localStorage.setItem(key,value);}
   for(const key of keys)if(localStorage.getItem(key)!==value)throw Error('Storage readback mismatch');
   return true;
  }catch(e){
   errors.push('Road preset not saved: '+String(e));
   if(!writesStarted){
    // No mutation attempted: prior values could not be read. Do not label
    // this as a failed rollback or falsely promise old values were verified.
    preferenceUnreadable=true;
    return false;
   }
   // Multiple localStorage keys are NOT an atomic transaction. Try to
   // restore every prior value, then verify; an unrepairable partial tuple
   // must be disclosed rather than mislabeled as a session-only change.
   let restored=!!prior;
   if(prior)for(let i=0;i<keys.length;i++){
    try{if(prior[i]===null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],prior[i]);}
    catch(re){restored=false;errors.push('Preference rollback failed: '+String(re));}
   }
   if(prior)for(let i=0;i<keys.length;i++){
    try{if(localStorage.getItem(keys[i])!==prior[i])restored=false;}
    catch(re){restored=false;errors.push('Preference rollback readback failed: '+String(re));}
   }
   preferenceInconsistent=!restored;
   if(preferenceInconsistent)errors.push('SAVED_ROAD_PREFERENCES_MAY_BE_INCONSISTENT');
   return false;
  }
 }
 function setRoads(flag,{persist=true}={}){
  const c=C();liveLayerRestored=true;if(!c)return false;
  const original=Object.fromEntries(roads.map(id=>[id,c.isOn(id)]));
  for(const id of roads){
   let changed=true;
   try{if(c.isOn(id)!==!!flag)changed=c.toggle(id,!!flag)===true;}
   catch(e){errors.push('Road layer toggle failed: '+String(e));changed=false;}
   if(!changed){
    // Best-effort live UI restoration, with read-after-write verification.
    // Do not imply a failed compensation retained the original state.
    for(const old of roads){
     try{
      if(c.isOn(old)!==original[old]&&c.toggle(old,original[old])!==true)
       liveLayerRestored=false;
     }catch(e){liveLayerRestored=false;errors.push('Road layer rollback failed: '+String(e));}
    }
    for(const old of roads){
     try{if(c.isOn(old)!==original[old])liveLayerRestored=false;}
     catch(e){liveLayerRestored=false;errors.push('Road layer verification failed: '+String(e));}
    }
    if(!liveLayerRestored)errors.push('VISIBLE_ROAD_LAYERS_MAY_BE_INCONSISTENT');
    return false;
   }
  }
  if(persist)preferenceSaved=persistRoadPreset(flag);
  return true;
 }
 function change(key,flag){
  if(!keys.includes(key))return false;
  try{
   let ok=false;
   if(key==='gold'||key==='gems'){
    const dock=window.SeraphGeoMineralDock;
    if(dock){
     if(!dock.getState?.().ready){status('Mineral sources still verifying. No change applied.');return false;}
     const family=key==='gold'?'gold':'gem';
     if(!flag&&M()?.hasFamily?.(family))ok=M()?.toggleFamily?.(family,false)===true;
     else ok=dock.setMaterials(key==='gold'?['gold']:gemIds(),!!flag)===true;
    }else{
     ok=M()?.toggleFamily?.(key==='gold'?'gold':'gem',!!flag)===true;
    }
    if(ok&&key==='gems'&&C()?.isOn?.('r5CrystalEnable')!==!!flag)
     ok=C()?.toggle?.('r5CrystalEnable',!!flag)===true;
   }else if(key==='blm'){
    if(window.SeraphGeoR143LandStatus?.getState?.().ready){
     ok=window.SeraphGeoR143LandStatus.setCategory('BLM',!!flag);
    }else if(S()?.getState?.().ready){
     ok=S()?.setLayer?.('blm',!!flag)===true;
    }else {status('BLM source not verified; surface status UNKNOWN.');return false;}
   }else if(key==='claims'){
    if(!R()?.getState?.().ready){
     status('Mapped claim source is not verified; no legal access inference.');return false;
    }
    ok=R()?.setEnabled?.(!!flag)===true;
   }else if(key==='paths'){
    ok=setRoads(!!flag);
   }
   if(ok){
    changes++;
    const msg=key==='gold'||key==='gems'
     ?labels[key]+(flag?' sources enabled.':' sources disabled.')+
       ' The right-hand mineral checkboxes show effective map selection.'
     :labels[key]+(flag?' ON':' OFF')+'. GIS source files have not been removed.'+
       (key==='paths'&&!preferenceSaved?
         preferenceUnreadable?' Saved road settings could not be read; no preference write was attempted. Previous saved values are unverified.':
         preferenceInconsistent?' WARNING: saved road settings may be inconsistent after a storage failure. Recheck settings after storage recovers.':
         ' Road preference write failed but original saved values were verified restored. Current change is session-only.':'');
    status(msg);
    C()?.sync?.();window.SeraphGeoR13Saved?.renderAll?.();
   }else if(key==='paths'&&!liveLayerRestored)
    status('Roads & Trails could not restore all live controls; visible road layers may be inconsistent. Check the current layer switches.');
   else status('This lens could not change; original source settings retained.');
   refresh();return ok;
  }catch(e){errors.push(String(e));status('Lens not changed: '+String(e));refresh();return false;}
 }
 function setIndicator(s){
  if(!keyRoot)return;
  const enabled=!!s.visible,verified=window.SeraphGeoR143LandStatus?.getState?.().ready||!!s.s?.ready;
  const chip=$('sg142BlmChip'),text=$('sg142BlmLabel'),swatch=$('sg142BlmSwatch');
  chip?.setAttribute('aria-pressed',String(enabled));
  chip?.setAttribute('aria-label',verified
   ?'BLM-administered surface approximate boundaries '+(enabled?'on':'off')+'. Click to toggle.'
   :'BLM land source not verified. Click for status.');
  if(text)text.textContent='BLM surface · '+(!verified?'VERIFYING':enabled?'ON':'OFF');
  if(swatch)swatch.style.opacity=enabled?'1':'.34';
  const ver=$('sg142BlmVerify');
  if(ver)ver.textContent=!verified?'Agency boundary evidence not verified — BLM status unknown.':
    window.SeraphGeoR143LandStatus?.getState?.().ready?'Detailed county-clipped Oregon land-status polygons; management only, NOT title/collecting permission.':'2 generalized regional polygons; not survey-grade.';
 }
 function refresh(){
  const src=source();
  for(const btn of buttons){
   const key=btn.dataset.sg142Key,selected=on(key);
   const partial=key==='gems'&&src.gemPartial;
   btn.setAttribute('aria-pressed',partial?'mixed':String(selected));
   btn.dataset.active=partial?'partial':selected?'on':'off';
   btn.textContent=key==='claims'?'Claims · ALWAYS ON':
    labels[key]+' · '+(partial?'SOME':selected?'ON':'OFF');
  }
  setIndicator(src);
 }
 function createButton(key){
  const el=E('button',key==='claims'?'Claims · ALWAYS ON':labels[key],'sg142QuickButton');
  el.type='button';el.dataset.sg142Key=key;
  el.setAttribute('aria-pressed','false');
  el.setAttribute('aria-label',labels[key]+' research lens');
  el.addEventListener('click',()=>key==='claims'?status('Mapped claims remain ON as requested; use the ? button for limits.'):change(key,!on(key)));
  buttons.push(el);
  return el;
 }
 function quickPanel(mode='panel'){
  const mini=mode!=='panel';
  const panel=E('section',undefined,mini?'sg142MapQuickPanel':'sg142QuickPanel');
  panel.id=mode==='map'?'sg142MapQuickDock':mode==='layers'?'sg142LayersQuickPanel':'sg142QuickPanel';
  panel.hidden=mode==='map';
  panel.append(E(mini?'h3':'h2','Five quick lenses'));
  const note=E('p',mini?'Tap to toggle; source warnings always apply.':
   'Most-requested exploration views. Gold and Crystals & Agates now use the same mineral selection as the right-hand panel; independent layers remain available under Layers.','sg142Muted');
  panel.append(note);
  const grid=E('div',undefined,'sg142QuickGrid');
  for(const key of keys)grid.append(createButton(key));
  panel.append(grid);
  if(!mini){
   const row=E('p','BLM surface starts ON and is drawn with bold amber outlines. Magenta = source-approximate mining claim cases; red = withdrawal-screen records. Neither confirms ownership, public entry or permission to collect.','sg142Warning');
   panel.append(row);
   const stat=E('p','Ready to select lenses.','sg142QuickStatus');stat.id='sg142QuickStatus';stat.setAttribute('role','status');panel.append(stat);
  }
  return panel;
 }
 function legend(){
  const widget=E('section',undefined,'sg142BLMWidget');widget.id='sg142BLMWidget';
  const button=E('button',undefined,'sg142BLMButton');button.type='button';
  button.id='sg142BlmChip';button.setAttribute('aria-pressed','true');
  const sw=E('i',undefined,'sg142Amber');sw.id='sg142BlmSwatch';sw.setAttribute('aria-hidden','true');
  const txt=E('span','BLM surface · VERIFYING');txt.id='sg142BlmLabel';button.append(sw,txt);
  button.addEventListener('click',()=>{
   const x=source();
   if(!x.s?.ready){legendOpen=true;expand();return;}
   change('blm',!x.s.visible.blm);
  });
  const info=E('button','?','sg142BLMInfo');info.id='sg142BLMInfo';info.type='button';info.setAttribute('aria-label','Explain BLM surface and claim outlines');
  info.setAttribute('aria-expanded','false');
  info.addEventListener('click',()=>{legendOpen=!legendOpen;expand();});
  widget.append(button,info);
  const details=E('div',undefined,'sg142BLMLegend');details.id='sg142BLMLegend';details.hidden=true;
  const rows=[
   ['sg142Amber','AMBER outline and wash: approximate BLM-administered surface'],
   ['sg142Magenta','MAGENTA boxes: mapped active mining-claim case screening'],
   ['sg142Red','RED: recorded withdrawal case, review actual legal restrictions'],
   ['sg142Unknown','NO COLOR: administrative or mineral-entry status UNKNOWN']
  ];
  for(const [style,text] of rows){
   const line=E('p',undefined,'sg142LegendRow'),square=E('i',undefined,style);
   square.setAttribute('aria-hidden','true');line.append(square,E('span',text));details.append(line);
  }
  const evidence=E('small','BLM source verification pending.');evidence.id='sg142BlmVerify';
  details.append(evidence);
  details.append(E('p','BLM administrative surface does not prove federal mineral ownership, claim-free land, lawful entry, passable roads, or collecting rights. Confirm current BLM plats/MLRS, rights and closures.','sg142Risk'));
  widget.append(details);return widget;
 }
 function expand(){
  if(legendOpen&&mapDock){
   mapDock.hidden=true;
   quickButton?.setAttribute('aria-expanded','false');
  }
  const el=$('sg142BLMLegend'),info=$('sg142BLMInfo');
  if(el)el.hidden=!legendOpen;
  info?.setAttribute('aria-expanded',String(legendOpen));
 }
 function build(){
  const app=$('app'),explore=$('deskTabExplore'),layers=$('deskTabLayers');
  if(!app||!explore||!layers)return;
  explore.prepend(quickPanel());
  layers.prepend(quickPanel('layers')); // same five controls, but no duplicate ID
  // A small map-only launcher reveals the same five options without a huge
  // always-on toolbar covering POIs or active claim boundaries.
  const shortcut=E('button','5 Lenses','sg142MapQuickButton');shortcut.id='sg142MapQuickButton';
  shortcut.type='button';shortcut.setAttribute('aria-expanded','false');
  shortcut.setAttribute('aria-controls','sg142MapQuickDock');
  const dock=quickPanel('map');mapDock=dock;quickButton=shortcut;
  shortcut.addEventListener('click',()=>{
   if(dock.hidden){legendOpen=false;expand();dock.hidden=false;}
   else dock.hidden=true;
   shortcut.setAttribute('aria-expanded',String(!dock.hidden));refresh();
  });
  app.append(shortcut,dock);
  // Expanded utility panels are mutually exclusive, preventing overlapping
  // floating menus. Closing a panel never clears selected lenses or data.
  $('sg-build-pill')?.addEventListener('click',()=>{
   dock.hidden=true;shortcut.setAttribute('aria-expanded','false');
   legendOpen=false;expand();
  });
  keyRoot=legend();app.append(keyRoot);
  const persisted=(()=>{try{return localStorage.getItem(ROAD_KEY)}catch{return null}})();
  const osmPref=(()=>{try{return localStorage.getItem(OSM_ROAD_PREF_KEY)}catch{return null}})();
  const usfsRoadPref=(()=>{try{return localStorage.getItem(USFS_ROAD_PREF_KEY)}catch{return null}})();
  const usfsTrailPref=(()=>{try{return localStorage.getItem(USFS_TRAIL_PREF_KEY)}catch{return null}})();
  // Default roads ON; preserve both the Roads & Trails preset and a separately
  // selected Advanced Layers OSM preview OFF, without disabling USFS roads.
  // Aggregate choice controls USFS roads/trails. A newer independent OSM
  // checkbox choice controls only the OSM overview; restore it last even
  // when the aggregate preset is OFF. Quick-lens clicks persist both keys.
  setRoads(persisted!=='off',{persist:false});
  // Independent human choices outrank an older aggregate preset on reload.
  if(usfsRoadPref==='off'||usfsRoadPref==='on')C()?.toggle?.('r19RoadToggle',usfsRoadPref==='on');
  if(usfsTrailPref==='off'||usfsTrailPref==='on')C()?.toggle?.('r19TrailToggle',usfsTrailPref==='on');
  if(osmPref==='off'||osmPref==='on')C()?.toggle?.('roadOverview',osmPref==='on');
  ready=true;refresh();
  for(const evt of ['seraph-geo-r14-2-blm-change','seraph-geo-r19-refresh',
    'seraph-geo-mineral-filter-change','seraph-geo-mineral-dock-change','seraph-geo-laptop-view-change']){
   window.addEventListener(evt,refresh);
  }
  const timer=setInterval(()=>{if(!document.hidden)refresh()},1700);
  window.addEventListener('pagehide',()=>clearInterval(timer));
 }
 window.SeraphGeoR142Quick={
  getState:()=>({ready,changes,errors:errors.slice(),source:source(),
   active:Object.fromEntries(keys.map(k=>[k,on(k)])),keys:keys.slice(),
   blmDefaultRequested:true,legendOpen,selectedMaterial:M()?.getSelected?.()||'unavailable'}),
  toggle:(key,onFlag)=>change(key,onFlag),
  refresh,
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});
 else build();
})();
