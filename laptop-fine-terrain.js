'use strict';
/* Desktop R20 local-DEM raster tile renderer.
   WARUM: native sample is 30m, no claim of lidar-level detail or travel-safe grade.
   Warmup required: docs/transfer_packets/SERAPH_MASTER_WARM_HANDOFF.md.
*/
(()=>{
 if(window.SERAPH_GEO_PUBLIC_PREVIEW===true||window.SERAPH_GEO_R13_LOCAL_UI_ONLY===true||!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
 const MAX_TILES=175,MAX_PENDING=10;
 const tiles=new Map(),errors=new Set();
 let requests=0;
 const projection=(lat,lon)=>{
  const lt=Math.min(85.0511,Math.max(-85.0511,lat))*Math.PI/180;
  return {x:(lon+180)/360,y:(1-Math.log(Math.tan(lt)+1/Math.cos(lt))/Math.PI)/2};
 };
 const currentMode=()=>document.getElementById('r19TerrainMode')?.value||'none';
 const refresh=()=>window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 function acquire(mode,z,x,y){
  const key=[mode,z,x,y].join('/');
  const found=tiles.get(key);
  if(found){
   tiles.delete(key);tiles.set(key,found);return found;
  }
  if(errors.has(key))return null;
  const inflight=[...tiles.values()].filter(v=>v.state==='loading').length;
  if(inflight>=MAX_PENDING)return null;
  const img=new Image();
  const obj={img,state:'loading'};
  tiles.set(key,obj);
  img.onload=()=>{
   if(img.naturalWidth!==256||img.naturalHeight!==256){obj.state='error';errors.add(key);}
   else obj.state='ready';
   refresh();
  };
  img.onerror=()=>{obj.state='error';errors.add(key);refresh();};
  img.decoding='async';
  img.src='/api/terrain_tile/'+z+'/'+x+'/'+y+'/'+mode+'.png';
  requests++;
  while(tiles.size>MAX_TILES){tiles.delete(tiles.keys().next().value);}
  return obj;
 }
 function render(ctx,{state}){
  const mode=currentMode();
  if(!state||!['hillshade','slope'].includes(mode)||state.zoom<12.4)return;
  const z=Math.max(12,Math.min(17,Math.floor(state.zoom))),n=2**z;
  const scale=256*2**(state.zoom-z),center=projection(state.lat,state.lon);
  const x0=Math.floor(center.x*n-state.width/(2*scale))-1;
  const x1=Math.ceil(center.x*n+state.width/(2*scale))+1;
  const y0=Math.max(0,Math.floor(center.y*n-state.height/(2*scale))-1);
  const y1=Math.min(n-1,Math.ceil(center.y*n+state.height/(2*scale))+1);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const xx=((x%n)+n)%n;
   const sx=(x-center.x*n)*scale+state.width/2,sy=(y-center.y*n)*scale+state.height/2;
   if(sx>state.width||sy>state.height||sx+scale<0||sy+scale<0)continue;
   const source=acquire(mode,z,xx,y);
   if(source?.state!=='ready')continue;
   ctx.save();ctx.globalAlpha=mode==='hillshade'?.85:1;
   ctx.drawImage(source.img,sx,sy,scale+.75,scale+.75);ctx.restore();
  }
 }
 window.SeraphGeoLaptopFineTerrain={render,getState:()=>({mode:currentMode(),tiles:tiles.size,
   ready:[...tiles.values()].filter(v=>v.state==='ready').length,
   pending:[...tiles.values()].filter(v=>v.state==='loading').length,
   failed:errors.size,requests,onlineProvider:'NONE',nominalResolutionMeters:30})};
})();
