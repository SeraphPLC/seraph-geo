'use strict';
/* R9: official USGS TNM 130-tile Oregon-region topo overview, stitched only
   at build time. Runtime reads exact SHA-256 pinned LOCAL JPEG (no provider).
   Low zoom only; preserves original high-resolution county USGS 3DEP raster.
*/
(()=>{
 const API=window.SeraphGeoTest,MANIFEST='./predictor_data/r9/usgs_topo_overview_manifest_r9.json';
 const SHA='4717f2bced507e9584dcab090a72dbf3db31f1f30cfa8e38efa358e9b9b6702a',BYTES=15482;
 const JPEG_SHA='d5b5a470e60e70ebedd0a9c365113c8127184b85f4a28209028e3759b464951d',JPEG_BYTES=3100216;
 let image=null,metadata=null,error=null,ready=false,rendered=0;
 async function verified(url,bytes,digest){
  if(!crypto?.subtle||!window.isSecureContext)throw Error('Secure SHA-256 unavailable');
  const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Offline topo source HTTP '+r.status);
  const b=await r.arrayBuffer();if(b.byteLength!==bytes)throw Error('Offline topo byte count mismatch');
  const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(sha!==digest)throw Error('Offline topo SHA-256 mismatch');
  return b;
 }
 async function load(){
  let blobUrl=null;
  try{
   metadata=JSON.parse(new TextDecoder().decode(await verified(MANIFEST,BYTES,SHA)));
   if(metadata.schema!=='SERAPH_GEO_R9_USGS_TOPO_OFFLINE_OVERVIEW'||metadata.zoom!==9||metadata.tile_count!==130||
      metadata.image_sha256!==JPEG_SHA||metadata.image_bytes!==JPEG_BYTES||
      metadata.image_pixels?.[0]!==3328||metadata.image_pixels?.[1]!==2560||
      !metadata.geo_bounds||!metadata.source_service?.startsWith('https://basemap.nationalmap.gov/')||
      metadata.tiles?.length!==130)throw Error('Unexpected offline topo source manifest');
   const b=await verified('./'+metadata.image_path,JPEG_BYTES,JPEG_SHA);
   blobUrl=URL.createObjectURL(new Blob([b],{type:'image/jpeg'}));
   const i=new Image();i.decoding='async';
   await new Promise((resolve,reject)=>{i.onload=resolve;i.onerror=()=>reject(Error('Offline topographic image decode failure'));i.src=blobUrl;});
   if(i.naturalWidth!==3328||i.naturalHeight!==2560)throw Error('Offline topographic dimensions mismatch');
   image=i;ready=true;
   const view=API?.getState?.();
   if(view)API.requestDraw?.();
  }catch(e){ready=false;error=String(e).slice(0,200);}
  finally{if(blobUrl)URL.revokeObjectURL(blobUrl);window.dispatchEvent(new Event('seraph-geo-r9-ready'));}
 }
 function isShown(state){
  const st=state||API?.getState?.();
  const tiles=API?.getTileDebug?.();
  return ready&&!!image&&!!metadata&&st?.zoom<=11.4&&st?.zoom>=4&&st?.base==='topo-saved';
 }
 function render(ctx,{state,screenPoint}){
  if(!isShown(state)||!ctx)return false;
  const b=metadata.geo_bounds;
  const a=screenPoint(b.north,b.west),c=screenPoint(b.south,b.east);
  const w=c.x-a.x,h=c.y-a.y;
  if(!(w>0&&h>0)||a.x>state.width||a.y>state.height||c.x<0||c.y<0)return false;
  ctx.save();ctx.globalAlpha=1;ctx.drawImage(image,a.x,a.y,w,h);ctx.restore();
  rendered++;return true;
 }
 window.SeraphGeoR9OfflineTopo={
  getState:()=>({ready,error,verified:ready,sourceTiles:metadata?.tile_count||0,sourceMosaicBytes:metadata?.image_bytes||0,
    boundaries:metadata?.geo_bounds||null,rendered,active:isShown(),lowZoomOnly:true,sourceIsRuntimeNetwork:false}),
  render,isShown
 };
 function showStatus(){
  const n=document.getElementById('r9TopoStatus');if(!n)return;
  const s=window.SeraphGeoR9OfflineTopo.getState();
  n.textContent=s.ready?
   'USGS original 130-tile overview verified by SHA-256. Coarse detail to zoom 11.4; closer views use existing terrain where available. Offline browser storage can be evicted.':
   'Saved offline topo: '+(s.error||'verifying source…');
 }
 function mountStatus(){
  const select=document.getElementById('baseSelect');if(!select||document.getElementById('r9TopoStatus'))return;
  const note=document.createElement('p');note.id='r9TopoStatus';note.className='subtle';note.setAttribute('role','status');select.after(note);
  window.addEventListener('seraph-geo-r9-ready',showStatus);showStatus();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{mountStatus();void load();},{once:true});
 else {mountStatus();void load();}
})();
