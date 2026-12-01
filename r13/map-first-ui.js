'use strict';
/* Seraph Geo R13 — reversible Map First layout, floating-panel minimization,
 * independent horizontal & vertical popup scrolling.
 * Does not delete nodes, change map layers, GPS permissions or research filters.
 * Independent portable code for R20 test lane and later R12 integration.
 */
(()=>{
 const KEY='sg-r13-map-first-v1';
 const $=id=>document.getElementById(id),E=(t,text,cls)=>{let a=document.createElement(t);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a;};
 const CANDIDATES=[
  ['deskLegendPopover','What you are viewing'],['deskCompare','Satellite comparison'],
  ['easyLegend','Map key'],['easyInfoCard','Map details'],['easySpotCard','Mapped evidence'],
  ['ff7Now','Map status'],['ff7Hint','Research hint'],['ff7Context','Research command'],
  ['r5ExplorerMapKey','POI map key'],['r5ExplorerCard','Research POI detail'],
  ['r4Legend','Mineral key'],['r4CandidateDetail','Claim screen'],
  ['topStatus','Map status'],['easyPanel','Explore controls'],
  ['r12ZonesCard','Oregon zones'],['r12ClaimCard','Claim boundaries'],['r12StatewideClaimsSub','Statewide mapped claims'],
  ['r12LidarCard','LiDAR options'],['r12ExportCard','Avenza export'],
  ['r12StickyCard','Sticky lenses'],['r10OfflineLibrary','Offline sources'],['r10HistoryCard','Claim dates']
 ];
 const targets=new Map(),minimized=new Map(),errors=[];
 let mapOnly=false,restoreCount=0,minimizeCount=0,dock=null,button=null;
 try{mapOnly=localStorage.getItem(KEY)==='on';}catch{}
 function hidden(el){
  if(!el||el.hidden||el.classList.contains('hidden')||el.classList.contains('deskHidden')||el.classList.contains('r13Minimized'))return true;
  const s=getComputedStyle(el);
  return s.display==='none'||s.visibility==='hidden';
 }
 function minimize(id){
  const record=targets.get(id);if(!record||minimized.has(id)||hidden(record.el))return false;
  const el=record.el;
  const item={wasHidden:el.hidden,hadHidden:el.classList.contains('hidden'),hadDesk:el.classList.contains('deskHidden'),scrollX:el.scrollLeft,scrollY:el.scrollTop};
  const content=el.querySelector('#easyInfoContent,#easySpotContent,.panelContent,.r5ExplorerCard,.deskCompareMap');
  if(content){item.content=content;item.contentX=content.scrollLeft;item.contentY=content.scrollTop;}
  el.classList.add('r13Minimized');
  const chip=E('button','Restore '+record.label,'r13Restore');chip.type='button';chip.dataset.r13Restore=id;chip.setAttribute('aria-label','Restore '+record.label);
  chip.addEventListener('click',()=>restore(id));dock?.append(chip);
  item.chip=chip;minimized.set(id,item);minimizeCount++;
  dock?.classList.toggle('visible',minimized.size>0);
  return true;
 }
 function restore(id){
  const record=targets.get(id),item=minimized.get(id);
  if(!record||!item)return false;
  record.el.classList.remove('r13Minimized');
  record.el.hidden=item.wasHidden;
  if(!item.hadHidden)record.el.classList.remove('hidden');
  if(!item.hadDesk)record.el.classList.remove('deskHidden');
  record.el.scrollLeft=item.scrollX;record.el.scrollTop=item.scrollY;
  if(item.content){item.content.scrollLeft=item.contentX;item.content.scrollTop=item.contentY;}
  item.chip.remove();minimized.delete(id);restoreCount++;
  dock?.classList.toggle('visible',minimized.size>0);
  return true;
 }
 function register(id,label){
  if(targets.has(id))return false;
  const el=$(id);if(!el||el.id==='app'||el.id==='map')return false;
  const r=el.getBoundingClientRect();
  if(el.contains($('map')))return false;
  const head=el.querySelector(':scope > .deskLegendPopoverTop,:scope > .deskCompareHead,:scope > .r5ExplorerCardHead,:scope > .easyHeader,:scope > .easySpotHeader,:scope > h1,:scope > h2,:scope > h3,:scope > strong');
  const control=E('button','−','r13Minimize');control.type='button';
  control.dataset.r13Minimize=id;control.setAttribute('aria-label','Minimize '+label);control.title='Minimize '+label;
  control.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();minimize(id);});
  if(head){head.append(control);}
  else{
   const mini=E('div',undefined,'r13WindowBar');mini.append(E('strong',label),control);
   el.prepend(mini);
  }
  el.classList.add('r13Window');targets.set(id,{el,label});return true;
 }
 function discoverNamedView(){
  // Deliberately heuristic: R12's 'You are Viewing' title may be generated
  // dynamically. Never minimize the entire application or the map canvas.
  const heads=[...document.querySelectorAll('h1,h2,h3,strong,[role="heading"]')];
  for(const h of heads){
   const t=(h.textContent||'').trim();
   if(!/^(you (are|'re) view(ing)?|what you.re seeing)(\b|:)/i.test(t))continue;
   const panel=h.closest('section,aside,[role="dialog"],[role="region"],.panel,.card');
   if(!panel||panel.id==='app'||panel.contains($('map')))continue;
   const id=panel.id||('r13GeneratedView'+targets.size);
   if(!panel.id)panel.id=id;
   register(id,'You are Viewing');
  }
 }
 function scan(){
  for(const [id,label] of CANDIDATES)register(id,label);
  discoverNamedView();
 }
 function changeMapOnly(on){
  mapOnly=!!on;document.body.classList.toggle('r13MapOnly',mapOnly);
  if(button){button.textContent=mapOnly?'Restore panels':'Hide panels';button.setAttribute('aria-pressed',String(mapOnly));}
  try{localStorage.setItem(KEY,mapOnly?'on':'off');}catch{}
  // Desktop sidebar width changes require a fresh map canvas resize pass.
  window.dispatchEvent(new Event('resize'));
  window.SeraphGeoR13Glow?.render?.();
  return mapOnly;
 }
 function build(){
  const app=$('app');if(!app)return;
  dock=E('nav',undefined,'r13RestoreDock');dock.id='r13RestoreDock';dock.setAttribute('aria-label','Minimized map panels');app.append(dock);
  button=E('button',undefined,'r13MapOnlyButton');button.type='button';button.id='r13MapOnlyButton';
  button.setAttribute('aria-label','Toggle map-only display without changing research layers');
  button.addEventListener('click',()=>changeMapOnly(!mapOnly));app.append(button);
  scan();changeMapOnly(mapOnly);
  const timer=setInterval(scan,1800);window.addEventListener('pagehide',()=>clearInterval(timer));
  window.addEventListener('keydown',ev=>{
   if(ev.key==='Escape'&&mapOnly&&!(ev.target instanceof HTMLInputElement||ev.target instanceof HTMLTextAreaElement))changeMapOnly(false);
  });
 }
 window.SeraphGeoR13MapFirst={getState:()=>({mapOnly,registered:[...targets.keys()],minimized:[...minimized.keys()],minimizeCount,restoreCount,errors:errors.slice()}),
  changeMapOnly,minimize,restore,scan};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else build();
})();
