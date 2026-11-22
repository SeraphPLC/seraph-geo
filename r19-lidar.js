'use strict';
/* Online DOGAMI lidar comparison overlay. NEVER auto-dispatches; requires current-session
   online tile consent. No offline acquisition, no tile cache/redistribution.
   Bare-earth/top-of-canopy imagery does NOT establish a traversable or legal path. */
(()=>{
 const services={
  'bare-earth':'DIGITAL_TERRAIN_MODEL_MOSAIC_HS',
  'canopy':'CANOPY_HEIGHT_MODEL_MOSAIC_HS',
  'slope-detail':'DIGITAL_TERRAIN_SLOPE_MODEL_MOSAIC'
 };
 const prefix='https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/';
 const half=20037508.342789244,W=256;
 const MAX_IMAGES=80,MAX_PENDING=8;
 let mode='none',tiles=new Map(),errors=new Set(),requestCount=0;const activeModes=new Set();
 const status=s=>{let el=document.getElementById('r19LidarStatus');if(el)el.textContent=s;};
 const refresh=()=>window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 function tileURL(layer,z,x,y){
   const world=2*half,n=2**z,span=world/n;
   const bbox=[-half+x*span,half-(y+1)*span,-half+(x+1)*span,half-y*span];
   const q=new URLSearchParams({f:'image',bbox:bbox.join(','),bboxSR:'3857',imageSR:'3857',size:'256,256',format:'png32',interpolation:'RSP_BilinearInterpolation'});
   return prefix+services[layer]+'/ImageServer/exportImage?'+q;
 }
 function permitted(){return window.SeraphGeoTest?.getOnlineTiles()===true;}
 function clearTiles(){
   for(const t of tiles.values()){if(t.status==='loading'){try{t.img.onload=null;t.img.onerror=null;t.img.src='';}catch{}}}
   tiles.clear();
 }
 function setMode(value){
   if(value!=='none'&&!Object.hasOwn(services,value))return false;
   mode=value;activeModes.clear();if(value!=='none')activeModes.add(value);clearTiles();errors.clear();
   const el=document.getElementById('r19LidarMode');if(el)el.value=value;
   if(value==='none')status('High-resolution DOGAMI lidar off. Offline 3DEP terrain remains available.');
   else if(!permitted())status('Lidar selected, but NO provider request is permitted until online map-tile consent is enabled for this session.');
   else status('Requesting DOGAMI lidar view only for visible map cells. Source may be missing, old, or unsuitable for path verification.');
   refresh();return true;
 }
 function toggleMode(value,on){
   if(!Object.hasOwn(services,value))return false;
   if(on)activeModes.add(value);else activeModes.delete(value);
   mode=activeModes.size===0?'none':activeModes.size===1?[...activeModes][0]:'multi';
   const el=document.getElementById('r19LidarMode');if(el)el.value=mode;
   if(!activeModes.size)clearTiles();
   status(activeModes.size?'DOGAMI high-resolution comparisons: '+[...activeModes].join(' + ')+'. Coverage and dates vary; ONLINE ONLY.':'DOGAMI lidar layers off; verified offline 3DEP remains.');
   refresh();return true;
 }
 function project(lat,lon){
   const lt=Math.max(-85.0511,Math.min(85.0511,lat))*Math.PI/180;
   return {x:(lon+180)/360,y:(1-Math.log(Math.tan(lt)+1/Math.cos(lt))/Math.PI)/2};
 }
 function imageFor(key,layer,z,x,y){
   const existing=tiles.get(key);
   if(existing){tiles.delete(key);tiles.set(key,existing);return existing;}
   const inFlight=[...tiles.values()].filter(t=>t.status==='loading').length;
   if(inFlight>=MAX_PENDING||errors.has(key))return null;
   const img=new Image();
   img.crossOrigin='anonymous';
   const obj={img,status:'loading'};
   tiles.set(key,obj);
   img.onload=()=>{obj.status='ready';refresh();};
   img.onerror=()=>{obj.status='error';errors.add(key);status('DOGAMI imagery cell unavailable or blocked. Missing imagery is UNKNOWN terrain, not a clear route.');refresh();};
   img.src=tileURL(layer,z,x,y);
   requestCount++;
   while(tiles.size>MAX_IMAGES)tiles.delete(tiles.keys().next().value);
   return obj;
 }
 function render(ctx,{state}){
   if(!activeModes.size)return;
   if(!permitted()){if(tiles.size)clearTiles();return;}
   if(!navigator.onLine)return; // Online-only: offline falls back to verified 3DEP pack
   if(state.zoom<12.6)return;
   const z=Math.max(12,Math.min(17,Math.floor(state.zoom)));
   const n=2**z,scale=W*2**(state.zoom-z),c=project(state.lat,state.lon),w=state.width,h=state.height;
   const x0=Math.floor(c.x*n-w/(2*scale))-1,x1=Math.ceil(c.x*n+w/(2*scale))+1;
   const y0=Math.max(0,Math.floor(c.y*n-h/(2*scale))-1),y1=Math.min(n-1,Math.ceil(c.y*n+h/(2*scale))+1);
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const xx=((x%n)+n)%n,sx=(x-c.x*n)*scale+w/2,sy=(y-c.y*n)*scale+h/2;
     if(sx>w||sy>h||sx+scale<0||sy+scale<0)continue;
     for(const layer of activeModes){
       const key=layer+'/'+z+'/'+xx+'/'+y;
       const obj=imageFor(key,layer,z,xx,y);
       if(obj?.status!=='ready')continue;
       ctx.save();ctx.globalAlpha=activeModes.size>1?(layer==='slope-detail'?.43:.43):layer==='canopy'?.60:.73;
       ctx.drawImage(obj.img,sx,sy,scale+.7,scale+.7);ctx.restore();
     }
   }
 }
 window.SeraphGeoR19Lidar={
   render,setMode,toggleMode,getState:()=>({mode,activeModes:[...activeModes],enabled:permitted(),images:tiles.size,ready:[...tiles.values()].filter(t=>t.status==='ready').length,requests:requestCount,errors:errors.size,offlineCache:'NOT_IMPLEMENTED',attribution:'Oregon Department of Geology and Mineral Industries'})
 };
 window.addEventListener('DOMContentLoaded',()=>{
   const sel=document.getElementById('r19LidarMode');
   if(sel){sel.value='none';sel.addEventListener('change',()=>setMode(sel.value));}
   status('High-resolution DOGAMI lidar available online only; opt-in is required for each browser session. No assumed right of way.');
 });
})();
