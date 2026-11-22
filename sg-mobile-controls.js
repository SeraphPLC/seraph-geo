/* Seraph Geo R14.3.1: mobile-only action consolidation, not a new map controller.
 * Existing Layer, Lens, Map-only, X, Plan and Mineral actions stay authoritative.
 * Every proxy invokes the existing UI action; no claim or map-data state changed here.
 */
'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const media=window.matchMedia('(max-width:720px), (max-width:980px) and (max-height:500px)');
 const app=$('app');if(!app)return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const root=el('nav',undefined,'sgMobileActionsRoot');root.id='sgMobileActionsRoot';root.setAttribute('aria-label','Additional map actions');
 const toggle=el('button','⋯','sgMobileActionsToggle');toggle.id='sgMobileActionsToggle';toggle.type='button';
 toggle.setAttribute('aria-label','More map actions');toggle.setAttribute('aria-controls','sgMobileActionsMenu');toggle.setAttribute('aria-expanded','false');
 const menu=el('div',undefined,'sgMobileActionsMenu');menu.id='sgMobileActionsMenu';menu.hidden=true;menu.setAttribute('role','group');menu.setAttribute('aria-label','Map action shortcuts');
 const status=el('p','','sgMobileActionsStatus');status.setAttribute('role','status');status.hidden=true;
 let menuOpen=false,materialsOpen=false,previousDockRole=null,previousDockModal=null;
 function closeMenu(refocus=false){
  menuOpen=false;menu.hidden=true;toggle.setAttribute('aria-expanded','false');
  if(refocus&&media.matches)toggle.focus();
 }
 function menuState(next){
  if(!media.matches)return false;
  menuOpen=!!next;menu.hidden=!menuOpen;toggle.setAttribute('aria-expanded',String(menuOpen));
  status.hidden=true;status.textContent='';
  return menuOpen;
 }
 function closeMaterials(refocus=false){
  if(!materialsOpen)return false;
  materialsOpen=false;document.body.classList.remove('sgMobileMineralsOpen');
  const dock=$('sgMineralDock');
  if(dock){
   if(previousDockRole===null)dock.removeAttribute('role');else dock.setAttribute('role',previousDockRole);
   if(previousDockModal===null)dock.removeAttribute('aria-modal');else dock.setAttribute('aria-modal',previousDockModal);
  }
  backdrop.hidden=true;
  if(refocus&&media.matches)toggle.focus();
  return true;
 }
 function openMaterials(){
  if(!media.matches)return false;
  const dock=$('sgMineralDock');if(!dock)return false;
  closeMenu();materialsOpen=true;previousDockRole=dock.getAttribute('role');
  previousDockModal=dock.getAttribute('aria-modal');
  dock.setAttribute('role','dialog');dock.setAttribute('aria-modal','true');
  dock.setAttribute('aria-label','Map and minerals including documented fossil records');
  document.body.classList.add('sgMobileMineralsOpen');backdrop.hidden=false;
  // Focus the visible Close action instead of the mineral search input.
  // iOS Safari otherwise opens its keyboard and scrolls the fixed modal
  // above the viewport before the user asks to type.
  mobileClose.focus({preventScroll:true});return true;
 }
 const backdrop=el('div',undefined,'sgMobileMaterialsBackdrop');backdrop.id='sgMobileMaterialsBackdrop';backdrop.hidden=true;
 backdrop.addEventListener('click',()=>closeMaterials(true));
 const mobileClose=el('button','Close','sgMobileMaterialsClose');mobileClose.id='sgMobileMaterialsClose';mobileClose.type='button';
 mobileClose.setAttribute('aria-label','Close map and minerals');mobileClose.addEventListener('click',()=>closeMaterials(true));
 function add(label,action){
  const item=el('button',label,'sgMobileActionItem');item.type='button';
  item.addEventListener('click',()=>{
   status.hidden=true;status.textContent='';
   let ok=false;
   if(typeof action==='function')ok=action()!==false;
   else {const source=document.querySelector(action);if(source){source.click();ok=true;}}
   if(!ok){status.hidden=false;status.textContent=label+' is not available in this map view.';return;}
   closeMenu();
  });
  menu.append(item);return item;
 }
 add('Map & minerals · fossil records',openMaterials);
 add('Research lenses','#r13MapLensesButton');
 add('Quick lenses','#sg142MapQuickButton, .sg142MapQuickButton');
 add('Clear map / restore windows','#r13MapOnlyButton');
 add('Jump to research X','#r14AnchorJump');
 add('Plan access','#deskQuickPlan');
 add('Build information','#sg-build-pill');
 const version=el('small',undefined,'sgMobileVersionLabel');version.id='sgMobileVersionLabel';
 const stamp=$('sg-build-pill');version.textContent=(stamp?.textContent||'Seraph Geo research build').trim();
 menu.append(status,version);root.append(toggle,menu);app.append(backdrop,root);
 const head=$('sgMineralDock')?.querySelector('.sgDockHead');
 if(head)head.append(mobileClose);
 toggle.addEventListener('click',()=>menuState(!menuOpen));
 document.addEventListener('click',e=>{if(menuOpen&&!root.contains(e.target))closeMenu();});
 $('layersBtn')?.addEventListener('click',()=>{closeMenu();closeMaterials();});
 $('sgFossilSiteChoice')?.addEventListener('change',()=>{if(materialsOpen)closeMaterials();});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
   if(materialsOpen){e.preventDefault();closeMaterials(true);}
   else if(menuOpen){e.preventDefault();closeMenu(true);}
   return;
  }
  if(e.key==='Tab'&&materialsOpen){
   const dock=$('sgMineralDock');
   const focusable=[...(dock?.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href]')||[])].filter(n=>!n.hidden&&getComputedStyle(n).display!=='none');
   if(!focusable.length)return;
   const first=focusable[0],last=focusable[focusable.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
 });
 media.addEventListener?.('change',e=>{if(!e.matches){closeMaterials();closeMenu();}});
 window.SeraphGeoMobileControls={getState:()=>({mobile:media.matches,menuOpen,materialsOpen,buttonReady:!!toggle,materialAccessible:!!$('sgMineralDock')}),
  openMaterials,closeMaterials,openMenu:()=>menuState(true),closeMenu};
})();
