'use strict';
/* R20.4 laptop-only bounded, user-initiated click-to-plan.
 * Source-backed OSM geometry, not safe/legal access directions.
 * Never performs GPS retrieval or third-party routing/exact-coordinate disclosure.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const API=window.SeraphGeoTest;
 if(!API||!$('deskTabAccess')||!$('map'))return;
 const canvas=$('deskAccessCanvas'),map=$('map');
 let origin=null,target=null,armed=false,planning=false,result=null,requestId=0,selected='vehicle',error=null;
 const title={vehicle:'Vehicle / road-line candidate',foot:'Foot / mapped-trail candidate',
              boat:'Water / mapped river corridor'};
 const colors={vehicle:'#2b72d1',foot:'#269a72',boat:'#159bb5'};
 const icon={vehicle:'V',foot:'F',boat:'W'};
 const text=(tag,val,cls)=>{
  const e=document.createElement(tag);
  if(val!==undefined&&val!==null)e.textContent=String(val);
  if(cls)e.className=cls;return e;
 };
 const km=n=>Number.isFinite(n)?n>=1000?(n/1000).toFixed(2)+' km':Math.round(n)+' m':'unknown';
 const pointLabel=p=>!p?'Not selected':p[1].toFixed(5)+'° N, '+(-p[0]).toFixed(5)+'° W';
 function setOrigin(){
  const a=API.getState();
  origin=[a.lon,a.lat];
  $('deskAccessStartLabel').textContent='Start: '+pointLabel(origin)+' (map center when selected; not your GPS)';
  return origin;
 }
 function arm(flag){
  armed=!!flag;document.body.classList.toggle('geo-route-target-mode',armed);
  $('deskQuickPlan').setAttribute('aria-pressed',String(armed));
  $('deskAccessArm').textContent=armed?'Cancel destination click':'Click a destination';
  $('deskQuickPlan').textContent=armed?'Click map target':'Plan access';
  if(armed&&!origin)setOrigin();
  $('deskAccessTargetLabel').textContent=armed?
   'Click your destination on the main map. Each click compares local road, trail and mapped river candidates.':
   target?'Selected target: '+pointLabel(target):'Destination not selected. Click-to-plan is OFF.';
 }
 function mapToPoint(e){
  const rect=map.getBoundingClientRect(),v=API.getState();
  if(rect.width<10||rect.height<10)return null;
  const p=API.projection(v.lat,v.lon),world=256*2**v.zoom;
  const coords=API.inverse(p.x+(e.clientX-rect.left-rect.width/2)/world,
    p.y+(e.clientY-rect.top-rect.height/2)/world);
  if(!coords||!Number.isFinite(coords.lat)||!Number.isFinite(coords.lon))return null;
  return [coords.lon,coords.lat];
 }
 function updateBLM(){
  const dest=$('deskAccessBLM');dest.replaceChildren();
  if(!target)return dest.append(text('p','Choose a destination to check mapped case overlays.'));
  const claim=window.SeraphGeoLaptopClaimResearch?.assess(target[1],target[0]);
  if(!claim){dest.append(text('p','BLM status unavailable: source not loaded. No claimability inference.'));return;}
  dest.append(text('strong','Mineral-entry status: NOT VERIFIED'));
  dest.append(text('p','BLM-managed surface in regional SMA index: '+(claim.blm?'YES':'NOT ESTABLISHED')));
  dest.append(text('p','MLRS active case polygons overlapping selected point: '+(claim.claims?.length||0)));
  dest.append(text('p','BLM withdrawal-case polygons overlapping selected point: '+(claim.withdrawals?.length||0)));
  if(claim.claims?.length){
   dest.append(text('p','Mapped claim case examples: '+claim.claims.slice(0,4).map(x=>x.case_serial||'unnamed').join(', ')));
  }
  if(claim.withdrawals?.length){
   dest.append(text('p','Withdrawals require case-level legal review; official mineral segregation codes were not interpreted.'));
  }
  dest.append(text('p',claim.note||'No eligibility determination possible.','deskMuted'));
 }
 function displayItem(name,info){
  const e=text('article',null,'deskAccessResult');
  const h=text('h3',title[name]);h.style.color=colors[name];e.append(h);
  if(!info){e.append(text('p','No official source-backed approach result.'));return e;}
  const good=info.line?.length>=2;
  const status=info.status||'NO_DATA';
  const headline=status==='CONNECTED_NETWORK_CANDIDATE'?
    'Connected mapped linework — UNVERIFIED last mile':status==='INCOMPLETE_OFF_NETWORK_APPROACH'?
    'Mapped corridor plus unresolved off-network approach':status==='CARTOGRAPHIC_WATERWAY_ONLY_NOT_NAVIGABLE'?
    'River line connection only — NOT a boat route': 'Not routable from current local evidence';
  e.append(text('strong',headline));
  if(good){
   e.append(text('p','Mapped network length: '+km(info.mapped_distance_m)+
    ' · start gap: '+km(info.origin_gap_m)+' · destination gap: '+km(info.destination_gap_m)));
   const btn=text('button','Show '+(name==='boat'?'river line':'candidate line')+' on map','deskGhost');
   btn.type='button';btn.addEventListener('click',()=>{$('deskAccessMode').value=name;selected=name;focusPlannedLine();draw();});
   e.append(btn);
  }else{
   e.append(text('p',info.description||'No continuous mapped network verified'));
   e.append(text('p','Nearest mapped line to start: '+km(info.origin_gap_m)+
    ' · to destination: '+km(info.destination_gap_m)));
  }
  e.append(text('p',info.notice||'No field conditions or rights verified.','deskMuted'));
  if(name==='boat')e.append(text('p','NOT a boat route: a water line is not evidence of launch rights, flow direction, depth, rapids, portages or safe boating.','deskWarning'));
  return e;
 }
 function present(){
  const host=$('deskAccessResults');host.replaceChildren();
  if(!result)return;
  for(const name of ['vehicle','foot','boat']){
   if(result.mode_results?.[name])host.append(displayItem(name,result.mode_results[name]));
  }
 }
 function screenText(message){$('deskAccessStatus').textContent=message;}
 function focusPlannedLine(){
  if(!origin||!target)return;
  const points=[origin,target];
  const path=result?.mode_results?.[selected]?.line||[];
  points.push(...path);
  const projected=points.map(q=>API.projection(q[1],q[0]));
  const xs=projected.map(q=>q.x),ys=projected.map(q=>q.y);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const rect=map.getBoundingClientRect();
  if(rect.width<100||rect.height<100)return;
  const dx=Math.max((right-left),1e-7),dy=Math.max((bottom-top),1e-7);
  const zoom=Math.max(9,Math.min(15,Math.log2(Math.min(
    Math.max(100,rect.width-165)/(256*dx),
    Math.max(100,rect.height-185)/(256*dy)))));
  const center=API.inverse((left+right)/2,(top+bottom)/2);
  if(Number.isFinite(center.lat)&&Number.isFinite(center.lon))API.setView(center.lat,center.lon,zoom);
 }
 async function plan(dest){
  if(window.SERAPH_GEO_PUBLIC_PREVIEW===true||window.SERAPH_GEO_R13_LOCAL_UI_ONLY===true||!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
   error='Local route comparison unavailable in the public preview';
   result=null;planning=false;arm(false);
   $('deskAccessResults').replaceChildren();
   screenText(error+'; no coordinates sent. Use the map evidence and independently verify access.');
   return false;
  }
  if(!origin)setOrigin();
  target=dest;requestId++;const serial=requestId;
  result=null;error=null;planning=true;
  arm(false);
  $('deskAccessTargetLabel').textContent='Target: '+pointLabel(target)+' · research screen requested';
  screenText('Evaluating connected local OSM roads, paths and mapped rivers. No GPS or routing coordinates are being sent to an outside provider.');
  $('deskAccessResults').replaceChildren();
  updateBLM();draw();
  try{
   const r=await fetch('/api/access_plan',{method:'POST',cache:'no-store',headers:{
    'Content-Type':'application/json','X-Seraph-Route-Action':'selected-map-click'},
    body:JSON.stringify({origin,target,mode:'all'})});
   const data=await r.json();
   if(!r.ok||data.schema!=='SERAPH_GEO_R204_OFFLINE_NETWORK_CANDIDATE')
    throw Error(data.error||'Local route-data verification failed');
   if(serial!==requestId)return false;
   result=data;
   const connected=Object.values(data.mode_results).filter(x=>x.line?.length>=2).length;
   screenText(connected+' of 3 travel modes have a connected cartographic line; NONE has certified easiest/safe/legal access. No location was disclosed to a routing service.');
   present();focusPlannedLine();draw();return true;
  }catch(e){
   if(serial!==requestId)return false;
   error=String(e);result=null;draw();
   screenText('Local route comparison unavailable: '+error+' — no straight-line access route invented.');
   return false;
  }finally{if(serial===requestId)planning=false;}
 }
 function project(lon,lat,v,w,h){
  const orig=API.projection(v.lat,v.lon),p=API.projection(lat,lon),size=256*2**v.zoom;
  let dx=p.x-orig.x;
  if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  return {x:w/2+dx*size,y:h/2+(p.y-orig.y)*size};
 }
 function draw(){
  if(!canvas||!map)return;
  const rect=map.getBoundingClientRect(),dpi=Math.min(window.devicePixelRatio||1,2);
  if(rect.width<5||rect.height<5)return;
  const w=Math.round(rect.width*dpi),h=Math.round(rect.height*dpi);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,rect.width,rect.height);
  if(!origin&&!target)return;
  const v=API.getState(),projected=(p)=>project(p[0],p[1],v,rect.width,rect.height);
  const path=result?.mode_results?.[selected];
  if(path?.line?.length>=2){
   ctx.save();ctx.strokeStyle=colors[selected];ctx.lineWidth=4;ctx.lineJoin='round';
   if(selected==='boat')ctx.setLineDash([9,6]);
   ctx.shadowBlur=3;ctx.shadowColor='#e7fff5';
   ctx.beginPath();
   path.line.forEach((pt,i)=>{const xy=projected(pt);if(i===0)ctx.moveTo(xy.x,xy.y);else ctx.lineTo(xy.x,xy.y);});
   ctx.stroke();ctx.restore();
  }
  for(const [p,label,color] of [[origin,'A','#144f86'],[target,'B','#ba5644']]){
   if(!p)continue;
   const pt=projected(p);
   ctx.beginPath();ctx.arc(pt.x,pt.y,11,0,Math.PI*2);
   ctx.fillStyle=color;ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.fill();ctx.stroke();
   ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillStyle='#fff';ctx.fillText(label,pt.x,pt.y+0.5);
  }
 }
 function clicked(e){
  if(!armed||e.target!==map)return;
  const coord=mapToPoint(e);
  if(!coord)return;
  e.preventDefault();e.stopImmediatePropagation();
  plan(coord);
 }
 function blockUnderlying(e){
  if(armed&&e.target===map){e.preventDefault();e.stopImmediatePropagation();}
 }
 function init(){
  $('deskAccessStart').addEventListener('click',()=>{setOrigin();draw();});
  $('deskAccessArm').addEventListener('click',()=>{
   if(!armed&&!origin)setOrigin();
   arm(!armed);window.SeraphGeoLaptop?.chooseTab('access');
  });
  $('deskQuickPlan').addEventListener('click',()=>{
   if(!armed&&!origin)setOrigin();
   arm(!armed);window.SeraphGeoLaptop?.chooseTab('access');
  });
  $('deskAccessMode').addEventListener('change',()=>{
   selected=$('deskAccessMode').value;draw();
  });
  map.addEventListener('pointerdown',blockUnderlying,true);
  map.addEventListener('pointerup',blockUnderlying,true);
  map.addEventListener('click',clicked,true);
  let last='',loop=setInterval(()=>{
   if(document.hidden)return;
   const s=API.getState();
   const now=[s.lat.toFixed(5),s.lon.toFixed(5),s.zoom.toFixed(2),map.clientWidth,map.clientHeight].join(':');
   if(now!==last){last=now;draw();}
  },400);
  window.addEventListener('resize',draw);
  window.addEventListener('pagehide',()=>clearInterval(loop));
  window.addEventListener('keydown',e=>{if(e.key==='Escape')arm(false);});
 }
 window.SeraphGeoLaptopAccess={
  setOrigin:(lat,lon)=>{origin=[lon,lat];$('deskAccessStartLabel').textContent='Start: '+pointLabel(origin);draw();},
  planTarget:(lat,lon)=>plan([lon,lat]),arm,
  getState:()=>({armed,planning,origin:origin?.slice()||null,target:target?.slice()||null,
   selected,resultStatuses:result?.mode_results?Object.fromEntries(Object.entries(result.mode_results).map(([k,v])=>[k,v.status])):null,
   error,thirdPartyRouter:false})
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
