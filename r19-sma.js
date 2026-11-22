'use strict';
/* BLM surface management screening: approximate administrative polygons only.
   NO land title, private parcel determination, legal access, open mine claim or route permission. */
(()=>{
 const MANIFEST='./data/r19/access/sma/blm_sma_r19_manifest.json';
 const SHA='48db7a4859f7c1ef0114c9a719e630090047b387cd7770ae1c96450009faab02';
 const colors={BLM:'#d8a54f',USFS:'#4caa72',NPS:'#a385c9',ST:'#73b9d6',LG:'#8a9b9d',BIA:'#b47baf',USBR:'#82a6a3',USACE:'#8aaaba',DOD:'#d38483'};
 let ready=false,enabled=false,features=[],errors=[],boundaries=null;
 const status=s=>{const e=document.getElementById('r19SMAStatus');if(e)e.textContent=s;};
 const refresh=()=>window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 async function hash(bytes){
  if(!window.isSecureContext||!crypto.subtle)throw Error('Secure integrity verification unavailable');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
 }
 async function read(path,sha,size){
  const r=await fetch(path);if(!r.ok)throw Error('SMA HTTP '+r.status);
  const bytes=await r.arrayBuffer();
  if(size!==undefined&&bytes.byteLength!==size)throw Error('SMA bytes changed');
  if(await hash(bytes)!==sha)throw Error('SMA digest mismatch');
  return JSON.parse(new TextDecoder().decode(bytes));
 }
 function extent(geom){
  const box=[180,90,-180,-90];
  function visit(p){
   if(!Array.isArray(p))return;
   if(p.length>=2&&typeof p[0]==='number'&&typeof p[1]==='number'){
    box[0]=Math.min(box[0],p[0]);box[1]=Math.min(box[1],p[1]);
    box[2]=Math.max(box[2],p[0]);box[3]=Math.max(box[3],p[1]);
   }else for(const x of p)visit(x);
  }
  visit(geom.coordinates);return box;
 }
 async function init(){
  try{
    boundaries=await read(MANIFEST,SHA);
    if(boundaries.schema!=='SERAPH_GEO_R19_BLM_SMA_BOUNDARY_SCREENING'||boundaries.status!=='SCREENING_CANDIDATE_NOT_RIGHTS')throw Error('Unexpected SMA authority classification');
    for(const county of ['Jackson','Josephine']){
      const m=boundaries.counties[county],p='./'+m.path;
      if(!/^\.\/data\/r19\/access\/sma\/blm_sma_(jackson|josephine)\.geojson$/.test(p))throw Error('Untrusted land source path');
      const obj=await read(p,m.sha256,m.bytes);
      if(obj.type!=='FeatureCollection'||obj.features?.length!==m.agency_features)throw Error('SMA feature count mismatch');
      for(const f of obj.features){
        if(!['Polygon','MultiPolygon'].includes(f.geometry?.type))throw Error('Untrusted polygon class');
        features.push({...f,bounds:extent(f.geometry),county});
      }
    }
    ready=true;status('BLM SMA agency context loaded. Approximate generalized boundaries only; NO land title, open access or mineral claims. White/unmapped ground means UNKNOWN.');
    refresh();
  }catch(e){errors.push(String(e));status('BLM management context unavailable: '+String(e));refresh();}
 }
 function setVisible(on){
  enabled=!!on;
  const checkbox=document.getElementById('r19SMAToggle');if(checkbox)checkbox.checked=enabled;
  status(enabled?'Displaying approximate management categories at regional zoom only. Never use these as property boundaries or access permission.':'Management overview off; uncolored ground has UNKNOWN ownership.');
  refresh();
 }
 function render(ctx,{state,screenPoint,visibleBBox}){
  if(!ready||!enabled||window.SeraphGeoR143LandStatus?.getState?.().ready)return;
  const box=visibleBBox();
  for(const f of features){
    const b=f.bounds;if(b[0]>box[2]||b[2]<box[0]||b[1]>box[3]||b[3]<box[1])continue;
    const group=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
    // Dedicated R14.2 BLM administration layer handles BLM polygons above
    // geology. Avoid a second same-shape amber overlay when SMA is enabled.
    if(f.properties?.ADMIN_AGENCY_CODE==='BLM'&&
       window.SeraphGeoLaptopClaimResearch?.getState?.().visible?.blm)continue;
    const color=colors[f.properties?.ADMIN_AGENCY_CODE]||'#b19d78';
    ctx.save();
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.globalAlpha=.24;ctx.lineWidth=1.15;
    for(const part of group){
      ctx.beginPath();
      for(const ring of part){
        let started=false;
        for(const p of ring){
          const q=screenPoint(p[1],p[0]);
          if(!started){ctx.moveTo(q.x,q.y);started=true;}else ctx.lineTo(q.x,q.y);
        }
        ctx.closePath();
      }
      ctx.fill('evenodd');ctx.stroke();
    }
    ctx.restore();
  }
 }
 window.SeraphGeoR19SMA={render,setVisible,getState:()=>({ready,enabled,features:features.length,errors:errors.slice(),disclaimer:'SMA is not ownership or access clearance'})};
 window.addEventListener('DOMContentLoaded',()=>{
  const e=document.getElementById('r19SMAToggle');
  if(e){e.checked=false;e.addEventListener('change',()=>setVisible(e.checked));}
  init();
 });
})();
