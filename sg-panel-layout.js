'use strict';
/* Seraph Geo R14.3.1 candidate: reversible desktop panel management.
 * UI-only: no modification of map data, claim screening, GPS, or layer prefs.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const KEY='sg-r1431-left-panel-collapsed-v1';
 const COMPACT_KEY='sg-r1431-safety-compact-v1';
 const store=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
 const saved=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const state={left:false,right:false,details:false,safetyCompact:false};
 let leftButton=null,detailRestore=null,detail=null;
 function resizeMap(){window.dispatchEvent(new Event('resize'));}
 function setLeft(on,persist=true){
  state.left=!!on;
  document.body.classList.toggle('sgLeftCollapsed',state.left);
  if(leftButton){
   leftButton.textContent=state.left?'›':'‹';
   leftButton.title=state.left?'Expand research window':'Collapse research window';
   leftButton.setAttribute('aria-label',leftButton.title);
   leftButton.setAttribute('aria-expanded',String(!state.left));
  }
  if(persist)store(KEY,state.left?'1':'0');
  resizeMap();return state.left;
 }
 function setDetail(on){
  if(!detail||!detailRestore)return false;
  state.details=!!on;
  detail.classList.toggle('sgPanelSuspended',state.details);
  detailRestore.hidden=!state.details;
  detailRestore.setAttribute('aria-expanded',String(!state.details));
  return true;
 }
 function init(){
  const app=$('app');if(!app)return;
  const desk=$('desktopWorkbench');
  if(desk){
   const header=desk.querySelector('.deskHeader');
   if(header){
    leftButton=make('button','‹','sgLeftToggle');leftButton.id='sgLeftToggle';
    leftButton.type='button';leftButton.setAttribute('aria-controls','desktopWorkbench');
    leftButton.addEventListener('click',()=>setLeft(!state.left));
    header.append(leftButton);
    const old=saved(KEY);
    setLeft(old===null?window.innerWidth<970:old==='1',false);
   }
  }
  const dock=$('sgMineralDock');
  if(dock){
   const sync=()=>{state.right=dock.classList.contains('sgDockCollapsed');document.body.classList.toggle('sgRightCollapsed',state.right);};
   new MutationObserver(sync).observe(dock,{attributes:true,attributeFilter:['class']});sync();
  }else document.body.classList.add('sgNoRightDock');

  // The R13 controller already minimizes many floating research cards and
  // the satellite comparison; do not install a competing control on those.
  const registered=new Set(window.SeraphGeoR13MapFirst?.getState?.().registered||[]);
  detail=$('detail');
  if(detail&&!registered.has('detail')){
   const head=detail.querySelector('.sheethead');
   if(head){
    const button=make('button','−','sgPanelMinimize');
    button.type='button';button.setAttribute('aria-label','Minimize site details');
    button.title='Minimize site details without losing the record';
    const close=$('closeDetail');head.insertBefore(button,close||null);
    const bar=make('nav',undefined,'sgPanelRestoreBar');bar.id='sgPanelRestoreBar';
    bar.setAttribute('aria-label','Collapsed research windows');
    detailRestore=make('button','Restore site details','sgPanelRestore');
    detailRestore.type='button';detailRestore.hidden=true;
    detailRestore.setAttribute('aria-controls','detail');
    detailRestore.addEventListener('click',()=>setDetail(false));
    bar.append(detailRestore);app.append(bar);
    button.addEventListener('click',()=>setDetail(true));
    new MutationObserver(()=>{
     if(detail.classList.contains('hidden')&&state.details)setDetail(false);
    }).observe(detail,{attributes:true,attributeFilter:['class']});
    const content=$('detailBody');
    if(content)new MutationObserver(()=>{if(state.details)setDetail(false);}).observe(content,{childList:true});
   }
  }
  const strip=$('r143SafetyStrip');
  if(strip){
   const compact=make('button','Map notices','sgSafetyFold');compact.id='sgSafetyFold';compact.type='button';
   compact.setAttribute('aria-controls','r143SafetyStrip');
   // The persistent notice becomes a small, keyboard-accessible launcher.
   // Never delete the underlying text, including any newly verified warnings.
   const setSafety=(on,persist=true)=>{
    state.safetyCompact=!!on;strip.classList.toggle('sgSafetyCompact',state.safetyCompact);
    const text=$('r143SafetyStrip')?.querySelector('.r143SafetyText')?.textContent||'';
    const failed=/WARNING:|SOURCE ERROR|failed verification/i.test(text);
    compact.textContent=state.safetyCompact?(failed?'⚠ Map notices':'Map notices'):'Hide notices';
    compact.setAttribute('aria-label',state.safetyCompact?
     'Expand map privacy, claim and source limitations':'Collapse map privacy, claim and source limitations');
    compact.setAttribute('aria-expanded',String(!state.safetyCompact));
    if(persist)store(COMPACT_KEY,state.safetyCompact?'1':'0');
    return state.safetyCompact;
   };
   compact.addEventListener('click',()=>setSafety(!state.safetyCompact));
   strip.prepend(compact);
   const old=saved(COMPACT_KEY);
   setSafety(old===null?window.innerWidth<1200:old==='1',false);
   // Selecting any map view frees the cartographic viewport. Warnings stay
   // in the DOM and reopen through the persistent Map notices control.
   window.addEventListener('seraph-geo-laptop-view-change',()=>setSafety(true));
   window.addEventListener('seraph-geo-preset-failed',()=>setSafety(false,false));
   window.addEventListener('seraph-geo-r19-refresh',()=>setSafety(state.safetyCompact,false));
  }
  window.SeraphGeoPanelLayout={
   getState:()=>({...state,detailRestoreVisible:!!detailRestore&&!detailRestore.hidden}),
   setLeftCollapsed:setLeft,restoreDetails:()=>setDetail(false)
  };
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
