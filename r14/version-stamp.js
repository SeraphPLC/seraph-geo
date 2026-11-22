'use strict';
/* Seraph Geo R14.1 — unambiguous browser build receipt.
   Fixed build date (YYYY-DDD ordinal Julian date) is NOT the clock's date.
   Does not transmit GPS or query remote release services.
*/
(()=>{
 const INFO=Object.freeze({
  release:'R14.3.1 Web candidate', build_id:'SG-R14.3.1-WEB-2026-323-09-CANDIDATE',
  build_date:'2026-11-19', julian_date:'2026-323',
  source_parent_sha:'a07ddc56136a169b50f480b95b85becb9f5375b4'
 });
 const prefix='sg-build-', byId=id=>document.getElementById(id);
 let opened=false,lastCheck='not_checked',checkedAt=null,errors=[],container=null,dialog=null;
 const E=(tag,text,cls)=>{
  const el=document.createElement(tag);if(text!==undefined)el.textContent=text;
  if(cls)el.className=cls;return el;
 };
 function message(txt,tone='neutral'){
  const el=byId(prefix+'status');if(!el)return;
  el.textContent=txt;el.dataset.tone=tone;
 }
 function setVisibility(show){
  opened=!!show;if(!dialog)return;
  document.body.classList.toggle('sg142VersionDialogOpen',opened);
  dialog.hidden=!opened;container.querySelector('button')?.setAttribute('aria-expanded',String(opened));
  if(opened){updateRuntime();dialog.querySelector('button')?.focus();}
 }
 function close(event){
  if(event?.key==='Escape'&&opened)setVisibility(false);
 }
 function line(title,value){
  const row=E('p',undefined,'sgBuildRow'),label=E('strong',title+' ');
  const val=E('span',value);
  row.append(label,val);return row;
 }
 function runtimeServiceWorker(){
  if(!('serviceWorker' in navigator))return 'Unavailable';
  const url=navigator.serviceWorker.controller?.scriptURL;
  return url?'Controlling this tab: '+url.split('/').pop():'Not controlling this tab (may still be installing)';
 }
 function updateRuntime(){
  const el=byId(prefix+'runtime');
  if(el)el.textContent=runtimeServiceWorker();
 }
 async function checkLocal(){
  const btn=byId(prefix+'check');if(btn)btn.disabled=true;
  message('Checking the files served locally…');
  try{
   const target=new URL('./r14/version-info.json',location.href);
   if(target.origin!==location.origin)throw Error('Cross-origin version source refused');
   target.searchParams.set('sg-build-check',String(Date.now()));
   // The service worker deliberately bypasses its offline cache for this
   // one explicit user check, so a cached HTML page cannot silently pass.
   const response=await fetch(target.href,{cache:'no-store',redirect:'error',credentials:'same-origin'});
   if(!response.ok)throw Error('Local version manifest HTTP '+response.status);
   const m=await response.json();
   if(!m||m.schema!=='SERAPH_GEO_BUILD_INFO_V1'||typeof m.build_id!=='string')
    throw Error('No matching build manifest at this address');
   checkedAt=new Date().toISOString();
   if(m.build_id===INFO.build_id&&m.julian_date===INFO.julian_date&&m.release===INFO.release){
    lastCheck='match';message('Verified: this tab and local app files agree ('+m.release+' · '+m.julian_date+').','good');
   }else{
    lastCheck='mismatch';
    message('Different builds detected: tab '+INFO.build_id+'; locally served '+m.build_id+'. Reload the current web application.','warn');
   }
  }catch(err){
   lastCheck='unverified';errors.push(String(err));
   message('Cannot compare with local server ('+String(err).slice(0,110)+'). Stamp still identifies this loaded tab; offline checks need the local server.','warn');
  }finally{if(btn)btn.disabled=false;updateRuntime();}
  return lastCheck;
 }
 function init(){
  if(byId(prefix+'pill'))return;
  container=E('section',undefined,'sgBuildWidget');container.id=prefix+'widget';
  container.setAttribute('aria-label','Seraph Geo loaded version');
  const trigger=E('button',INFO.release+' · '+INFO.julian_date,'sgBuildPill');
  trigger.type='button';trigger.id=prefix+'pill';
  trigger.title='Build version and Julian date. Tap for verification.';
  trigger.setAttribute('aria-label','Seraph Geo '+INFO.release+', build Julian date '+INFO.julian_date+'. Open version details.');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls',prefix+'dialog');
  trigger.addEventListener('click',()=>setVisibility(!opened));
  container.append(trigger);
  dialog=E('aside',undefined,'sgBuildDialog');
  dialog.id=prefix+'dialog';dialog.hidden=true;
  dialog.setAttribute('role','region');dialog.setAttribute('aria-label','Installed build details');
  const header=E('div',undefined,'sgBuildHeader');
  header.append(E('strong','Seraph Geo · Build details'));
  const x=E('button','×','sgBuildClose');x.type='button';
  x.setAttribute('aria-label','Close build details');x.addEventListener('click',()=>setVisibility(false));
  header.append(x);dialog.append(header);
  dialog.append(line('Loaded version:',INFO.release));
  dialog.append(line('Julian build date:',INFO.julian_date+' (Nov 19, 2026)'));
  dialog.append(line('Build identifier:',INFO.build_id));
  dialog.append(line('R14 source parent:',INFO.source_parent_sha.slice(0,12)));
  const path=(location.pathname||'/').split('/').filter(Boolean).slice(-1)[0]||'/';
  dialog.append(line('Loaded page:',path));
  dialog.append(E('p','YYYY-DDD is the ordinal day of the build year, not the current date or an astronomical Julian Day Number.','sgBuildHelp'));
  dialog.append(E('p','This stamp identifies the files loaded in this tab. It does not prove that this is the newest release available elsewhere.','sgBuildHelp'));
  const sw=E('p',runtimeServiceWorker(),'sgBuildRuntime');sw.id=prefix+'runtime';dialog.append(sw);
  const act=E('div',undefined,'sgBuildActions');
  const verify=E('button','Verify against local app files');verify.id=prefix+'check';verify.type='button';
  verify.addEventListener('click',()=>void checkLocal());
  act.append(verify);
  const copy=E('button','Copy build ID');copy.type='button';
  copy.addEventListener('click',async()=>{
   try{await navigator.clipboard.writeText(INFO.build_id+' | '+INFO.julian_date);message('Build identifier copied.','good');}
   catch{message('Clipboard not available; build ID is shown above.','warn');}
  });act.append(copy);dialog.append(act);
  const status=E('p','Not yet verified against the local server.','sgBuildStatus');
  status.id=prefix+'status';status.setAttribute('role','status');dialog.append(status);
  container.append(dialog);
  (byId('app')||document.body).append(container);
  document.documentElement.dataset.seraphGeoBuild=INFO.build_id;
  document.addEventListener('keydown',close);
 }
 window.SeraphGeoVersionStamp={
  getState:()=>({...INFO,ready:!!byId(prefix+'pill'),opened,lastCheck,checkedAt,errors:errors.slice(),
   claim:'loaded tab identity, not a check of latest global release'}),
  checkLocal,setVisibility,
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();
