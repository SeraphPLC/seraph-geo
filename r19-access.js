'use strict';
/* Source-verified US Forest Service road/trail inventory for visual context only.
   Display cannot authorize access, indicate current closures, or grade actual route safety. */
(()=>{
 const URL='./data/r19/access/access_r19_manifest.json';
 const SHA='730b22f64a1bf4c54312dd487f21d67ec2a89286dbabcbb60bcf6d7f13527751';
 const keys=['mvum_roads_jackson','mvum_roads_josephine','nfs_trails_jackson','nfs_trails_josephine'];
 const loaded={roads:[],trails:[]},issues=[];
 const USER_PREF_KEYS={r19RoadToggle:'sg-r9-usfs-roads-v1',r19TrailToggle:'sg-r9-usfs-trails-v1'};
 let ready=false,manifest=null,showRoads=true,showTrails=true;
 const msg=t=>{const e=document.getElementById('r19AccessStatus');if(e)e.textContent=t;};
 const refresh=()=>window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 async function digest(bytes){
  if(!window.isSecureContext||!crypto.subtle)throw Error('SHA-256 unavailable');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
 }
 async function read(url,sha,size){
  const r=await fetch(url);
  if(!r.ok)throw Error('HTTP '+r.status);
  const bytes=await r.arrayBuffer();
  if(size!==undefined&&bytes.byteLength!==size)throw Error('USFS file size mismatch');
  if(await digest(bytes)!==sha)throw Error('USFS source integrity mismatch');
  return JSON.parse(new TextDecoder().decode(bytes));
 }
 function bbox(geo){
  const box=[180,90,-180,-90];
  function visit(x){
    if(!Array.isArray(x))return;
    if(x.length>=2&&Number.isFinite(x[0])&&Number.isFinite(x[1])){
      box[0]=Math.min(box[0],x[0]);box[1]=Math.min(box[1],x[1]);
      box[2]=Math.max(box[2],x[0]);box[3]=Math.max(box[3],x[1]);
    }else for(const q of x)visit(q);
  }
  visit(geo.coordinates);return box;
 }
 async function init(){
   try{
     manifest=await read(URL,SHA);
     if(manifest.schema!=='SERAPH_GEO_R19_USFS_ACCESS_OVERLAY'||keys.some(k=>!manifest.files?.[k]))throw Error('Unexpected USFS index');
     for(const key of keys){
       const entry=manifest.files[key];
       if(!/^data\/r19\/access\/overlay\/(mvum_roads|nfs_trails)_(jackson|josephine)\.geojson$/.test(entry.path))throw Error('Untrusted USFS source path');
       const fc=await read('./'+entry.path,entry.sha256,entry.bytes);
       if(fc.type!=='FeatureCollection'||fc.features?.length!==entry.features)throw Error('USFS count mismatch '+key);
       const dst=key.startsWith('mvum_')?loaded.roads:loaded.trails;
       for(const f of fc.features){
         if(!['LineString','MultiLineString'].includes(f.geometry?.type))continue;
         dst.push({geometry:f.geometry,props:f.properties||{},bounds:bbox(f.geometry)});
       }
     }
     ready=true;
     msg('USFS inventory verified: '+loaded.roads.length.toLocaleString()+' designated road segments; '+loaded.trails.length.toLocaleString()+' trail segments. Check current MVUM, closures and property access.');
     refresh();
   }catch(e){issues.push(String(e));msg('USFS access overlay unavailable or PARTIAL: '+String(e));refresh();}
 }
 function setVisible(kind,val){
   if(kind==='roads')showRoads=!!val;
   else if(kind==='trails')showTrails=!!val;
   else return;
   refresh();
 }
 function persistUserChoice(id,on){
   const key=USER_PREF_KEYS[id];if(!key)return false;
   const expected=on?'on':'off';
   let prior=null,priorKnown=false;
   try{prior=localStorage.getItem(key);priorKnown=true;}catch{}
   try{
     localStorage.setItem(key,expected);
     if(localStorage.getItem(key)!==expected)throw Error('Preference readback mismatch');
     return true;
   }catch(e){
     let unchanged=false;
     try{unchanged=priorKnown&&localStorage.getItem(key)===prior;}catch{}
     issues.push('USFS '+id+' preference save unverified: '+String(e));
     msg(unchanged
       ?'USFS map preference was not saved; the prior stored value was verified unchanged.'
       :'USFS map preference save could not be verified; saved value may have changed. Recheck settings after storage recovers.');
     return false;
   }
 }
 function overlap(a,b){return a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];}
 function render(ctx,{screenPoint,visibleBBox,state}){
   if(!ready||state.zoom<11.1)return;
   const box=visibleBBox();
   for(const [kind,items] of [['roads',loaded.roads],['trails',loaded.trails]]){
     if(kind==='roads'&&!showRoads||kind==='trails'&&!showTrails)continue;
     let shown=0;
     for(const f of items){
       if(!overlap(f.bounds,box))continue;
       const paths=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
       const seasonal=kind==='roads'&&f.props.seasonal&&String(f.props.seasonal).toLowerCase()!=='yearlong';
       ctx.save();
       ctx.strokeStyle=kind==='roads'?'rgba(27,86,165,0.90)':'rgba(33,128,66,0.93)';
       ctx.lineWidth=kind==='roads'?2.35:2.3;
       ctx.setLineDash(kind==='trails'?[5,5]:seasonal?[9,5]:[]);
       for(const coords of paths){
         if(!Array.isArray(coords)||coords.length<2)continue;
         ctx.beginPath();let started=false;
         for(const [lon,lat] of coords){
           if(!Number.isFinite(lon)||!Number.isFinite(lat))continue;
           const p=screenPoint(lat,lon);
           if(!started){ctx.moveTo(p.x,p.y);started=true;}else ctx.lineTo(p.x,p.y);
         }
         if(started)ctx.stroke();
       }
       ctx.restore();
       shown++;
       if(shown>1500)break;
     }
   }
 }
 window.SeraphGeoR19Access={
   render,setVisible,persistUserChoice,
   getState:()=>({ready,roadSegments:loaded.roads.length,trailSegments:loaded.trails.length,showRoads,showTrails,issues:issues.slice()})
 };
 window.addEventListener('DOMContentLoaded',()=>{
   for(const [id,kind] of [['r19RoadToggle','roads'],['r19TrailToggle','trails']]){
     const e=document.getElementById(id);
     if(e){
       // Hydrate the individually owned USFS preference here as well as in
       // Quick Lenses. USFS access must remain correct even if that optional
       // UI module fails to initialize.
       try{
         const v=localStorage.getItem(USER_PREF_KEYS[id]);
         if(v==='on'||v==='off')e.checked=v==='on';
       }catch(err){
         issues.push('USFS saved preference unavailable '+id+': '+String(err));
         msg('Saved USFS road/trail choice could not be read; current displayed settings are unverified.');
       }
       // The Roads & Trails quick lens may restore an explicit OFF while
       // deferred scripts run, before this DOMContentLoaded listener binds.
       // Never overwrite it with the HTML default; inherit the actual state.
       e.addEventListener('change',event=>{
         setVisible(kind,e.checked);
         // Only an actual user action on this control saves a preference.
         // Catalog/mixer preset dispatches use synthetic events and must
         // never overwrite the user's durable selection.
         if(event.isTrusted)persistUserChoice(id,e.checked);
       });
       setVisible(kind,e.checked);
     }
   }
   init();
 });
})();
