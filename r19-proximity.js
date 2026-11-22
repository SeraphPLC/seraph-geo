'use strict';
/* Diagnostic straight-line distance to nearest USFS published segment for historical MILO point.
   Distance is not a driving/walking route, permission, safe corridor, gate, trailhead or site access. */
(()=>{
 const URL='./data/r19/access/milo_usfs_proximity_r19.json';
 const SHA='b77cde3a3a5d3a7577914c0b586ce0d67a1588a98aa731a9194b5f13143d5c15';
 let results=null,error=null;
 async function digest(buf){
  if(!window.isSecureContext||!crypto.subtle)throw Error('SHA-256 unavailable');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf))).map(v=>v.toString(16).padStart(2,'0')).join('');
 }
 async function init(){
  try{
   const res=await fetch(URL);
   if(!res.ok)throw Error('Proximity file unavailable');
   const raw=await res.arrayBuffer();
   if(await digest(raw)!==SHA)throw Error('Proximity dataset integrity mismatch');
   const data=JSON.parse(new TextDecoder().decode(raw));
   if(data.schema!=='SERAPH_GEO_R19_MILO_USFS_NEAREST_SCREENING'||data.total_features!==3131||
      Object.keys(data.results||{}).length!==3131)throw Error('Proximity schema/count mismatch');
   if(!Object.values(data.results).every(v=>v&&Number.isFinite(v.road_m)&&v.road_m>=0&&Number.isFinite(v.trail_m)&&v.trail_m>=0))
    throw Error('Proximity distance data invalid');
   results=data.results;
  }catch(e){error=String(e);}
 }
 function render(parent,miloID){
  const p=document.createElement('p');p.className='subtle';
  const row=results?.[miloID];
  if(!row){
   p.textContent='USFS route-proximity screening unavailable for this historic record; road/trail conditions UNKNOWN.';
  }else{
   const distance=n=>n>=1000?(n/1000).toFixed(1)+' km':Math.round(n)+' m';
   p.textContent='Nearest catalogued USFS road segment: '+distance(row.road_m)+
    '; National Forest System trail segment: '+distance(row.trail_m)+
    ' (straight-line geometry only, not a route). These are NOT verified access points; public/privately owned crossings, closures, bridges, steep ground, and road conditions may make both unusable.';
  }
  parent.append(p);
 }
 window.SeraphGeoR19Proximity={render,getState:()=>({ready:!!results,count:results?Object.keys(results).length:0,error})};
 window.addEventListener('DOMContentLoaded',init);
})();
