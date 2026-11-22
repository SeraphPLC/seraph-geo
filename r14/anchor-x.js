'use strict';
/* Seraph Geo R14: Stable WGS84 research anchor X.
 * This is a provenance marker at a *recorded research reference coordinate*,
 * NOT verified exact mineral discovery, surveyed boundary or field GPS pin.
 * Separate canvas rendered ABOVE evidence halos; selection bypasses clusters.
 */
(()=>{
 const KEY='seraph-geo-r14-selected-poi-id-v1';
 const API=()=>window.SeraphGeoTest;
 const R5=()=>window.SeraphGeoExplorer;
 const GLOW=()=>window.SeraphGeoR13Glow;
 const $=id=>document.getElementById(id);
 let selected=null,autoSelected=null,rendered=0,draws=0,clicks=0,errors=[],last='',byId=new Map(),lastVisible=[];
 try{selected=localStorage.getItem(KEY)||null;}catch{}
 const E=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 function xy(lon,lat,view,w,h){
  const projection=API()?.projection;if(!projection)return null;
  const a=projection(view.lat,view.lon),b=projection(lat,lon),scale=256*Math.pow(2,view.zoom);
  let dx=b.x-a.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  return{x:w/2+dx*scale,y:h/2+(b.y-a.y)*scale};
 }
 function selectedEntry(){
  if(selected&&byId.has(selected))return byId.get(selected);
  return autoSelected?byId.get(autoSelected)||null:null;
 }
 function select(id,{center=false,showDetails=false,persist=true}={}){
  if(!byId.has(id))return false;
  selected=id;autoSelected=null;
  if(persist)try{localStorage.setItem(KEY,id);}catch{}
  const info=$('r14AnchorInfo');
  if(info)info.textContent='X: '+byId.get(id).name+' • research-reference coordinate (not a measured deposit).';
  if(center){
   const item=byId.get(id),view=API()?.getState?.();
   API()?.setView?.(item.location[1],item.location[0],Math.max(12.8,view?.zoom||12.8));
  }
  if(showDetails)R5()?.openPOI?.(id,true);
  draw(true);return true;
 }
 function cross(ctx,x,y,size,color,primary=false){
  ctx.save();ctx.translate(x,y);
  ctx.lineCap='round';ctx.lineJoin='round';
  // Dark contrasting halo makes X readable over any geology/relief raster.
  ctx.strokeStyle='rgba(14,30,29,.97)';ctx.lineWidth=primary?10:6;
  ctx.beginPath();ctx.moveTo(-size,-size);ctx.lineTo(size,size);ctx.moveTo(size,-size);ctx.lineTo(-size,size);ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=primary?5.4:3;
  ctx.beginPath();ctx.moveTo(-size,-size);ctx.lineTo(size,size);ctx.moveTo(size,-size);ctx.lineTo(-size,size);ctx.stroke();
  ctx.strokeStyle='rgba(18,44,43,.9)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,size+5,0,Math.PI*2);ctx.stroke();
  if(primary){
   ctx.fillStyle='rgba(10,42,38,.94)';ctx.strokeStyle='rgba(246,237,190,.95)';
   const label='X • RESEARCH PIN';ctx.font='800 11px system-ui';
   const lw=ctx.measureText(label).width;
   ctx.fillRect(-(lw+22)/2,size+12,lw+22,24);
   ctx.strokeRect(-(lw+22)/2,size+12,lw+22,24);
   ctx.fillStyle='#fff4cd';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(label,0,size+24);
  }
  ctx.restore();
 }
 function draw(force=false){
  const map=$('map'),cv=$('r14AnchorCanvas'),base=$('app'),view=API()?.getState?.();
  if(!map||!cv||!base||!view||!byId.size)return;
  const mr=map.getBoundingClientRect(),br=base.getBoundingClientRect(),w=mr.width,h=mr.height;
  if(w<60||h<60)return;
  const signature=[view.lat.toFixed(6),view.lon.toFixed(6),view.zoom.toFixed(4),w,h,selected,!!GLOW()?.getState?.().visible].join('|');
  if(!force&&signature===last)return;last=signature;
  cv.style.left=(mr.left-br.left)+'px';cv.style.top=(mr.top-br.top)+'px';
  cv.style.width=w+'px';cv.style.height=h+'px';
  const dpr=Math.min(2,window.devicePixelRatio||1),ww=Math.round(w*dpr),hh=Math.round(h*dpr);
  if(cv.width!==ww||cv.height!==hh){cv.width=ww;cv.height=hh;}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  lastVisible=[];rendered=0;
  if(!GLOW()?.getState?.().visible)return;
  for(const item of byId.values()){
   const p=xy(item.location[0],item.location[1],view,w,h);
   if(!p||p.x< -35||p.y< -35||p.x>w+35||p.y>h+35)continue;
   lastVisible.push({...item,x:p.x,y:p.y});
  }
  const candidates=lastVisible.filter(item=>item.score>=65).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  // Initial automatic choice is bound to ONE source record for this session.
  // Previously every zoom recomputed the highest visible POI, silently jumping
  // the prominent X to another geographic record as visibility changed.
  if(!selected&&!autoSelected){
   autoSelected=candidates[0]?.id||
    lastVisible.slice().sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0]?.id||null;
  }
  const chosen=selected||autoSelected;
  // If the chosen source pin goes offscreen, keep its identity and hide it.
  // Do not reassign the selected X or fabricate an edge-clamped location.
  const active=lastVisible.find(item=>item.id===chosen);
  if(!chosen||!active){
   const badge=$('r14AnchorInfo');
   if(badge&&chosen)badge.textContent='Research X is offscreen; use Jump to X to return to the saved source reference.';
   // The highlighted X is fixed, but other currently visible documented
   // research Xs must not vanish merely because the highlighted one left view.
   if(view.zoom>=10.1)for(const item of candidates.slice(0,14)){
    cross(ctx,item.x,item.y,10,'#f6d27d',false);rendered++;
   }
   draws++;
   return;
  }
  const info=$('r14AnchorInfo');
  if(info&&info.textContent.startsWith('Research X is offscreen')){
   info.textContent='X: '+active.name+' • research-reference coordinate (not a surveyed deposit).';
  }
  // Show discrete source-anchored research X markers, not moving cell centroids.
  if(view.zoom>=10.1)for(const item of candidates.slice(0,14)){
   if(item.id===chosen)continue;
   cross(ctx,item.x,item.y,10,'#f6d27d',false);rendered++;
  }
  cross(ctx,active.x,active.y,view.zoom>=11?23:18,'#fff2bc',true);rendered++;
  draws++;
 }
 function click(e){
  // Only intervene when user tapped actual open-map geography near an anchor.
  // Never intercept a floating control, claim polygon UI or toolbar.
  const map=$('map');if(!map||!byId.size||!GLOW()?.getState?.().visible)return;
  if(e.target!==map&&e.target!==$('r13GlowCanvas')&&e.target!==$('r14AnchorCanvas'))return;
  const r=map.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const closest=lastVisible.map(p=>({p,dist:Math.hypot(p.x-x,p.y-y)}))
    .sort((a,b)=>a.dist-b.dist)[0];
  if(!closest||closest.dist>29)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();clicks++;
  select(closest.p.id,{showDetails:true});
 }
 function watchPOI(){
  const el=$('r5ExplorerCard');if(!el)return;
  const reconcile=()=>{
   const id=el.dataset.seraphGeoPoiId;
   if(!id||!byId.has(id)||selected===id)return;
   select(id,{center:false,showDetails:false});
  };
  const mo=new MutationObserver(reconcile);
  mo.observe(el,{attributes:true,attributeFilter:['data-seraph-geo-poi-id'],childList:true,subtree:false});
  window.addEventListener('pagehide',()=>mo.disconnect());
 }
 async function init(){
  const app=$('app');if(!app)return;
  const cv=E('canvas',undefined,'r14AnchorCanvas');cv.id='r14AnchorCanvas';cv.setAttribute('aria-hidden','true');app.append(cv);
  const badge=E('div','X marks a historical research coordinate, not a confirmed mineral discovery.','r14AnchorInfo');badge.id='r14AnchorInfo';app.append(badge);
  const jump=E('button','Jump to X','r14AnchorJump');jump.id='r14AnchorJump';jump.type='button';
  jump.addEventListener('click',()=>{const p=selectedEntry();if(p)select(p.id,{center:true,showDetails:true});});
  app.append(jump);
  document.addEventListener('click',click,true);watchPOI();
  window.addEventListener('resize',()=>draw(true));
  const timer=setInterval(()=>draw(),360);window.addEventListener('pagehide',()=>clearInterval(timer));
  for(let n=0;n<120&&!GLOW()?.getState?.().ready;n++)await new Promise(done=>setTimeout(done,100));
  if(!GLOW()?.getState?.().ready){errors.push('Source-hash-verified R13 research glows unavailable');return;}
  const poi=R5()?.getPOIs?.()||[];
  if(poi.length!==117){errors.push('R5 117 original source POIs unavailable');return;}
  for(const item of poi){
   const evidence=GLOW().getById(item.id);
   if(!evidence||item.coordinates?.length!==2||
    evidence.location[0]!==item.coordinates[0]||evidence.location[1]!==item.coordinates[1]){
    errors.push('Source coordinate mismatch, refused marker: '+item.id);byId.clear();return;
   }
   byId.set(item.id,{id:item.id,name:item.name,location:item.coordinates.slice(),score:evidence.score});
  }
  if(selected&&!byId.has(selected))selected=null;
  draw(true);
 }
 window.SeraphGeoR14Anchors={
  getState:()=>({ready:byId.size===117,sourceAnchors:byId.size,selectedId:selected,
   autoId:autoSelected,visibleCount:lastVisible.length,drawnX:rendered,draws,clicks,
   errors:errors.slice(),sourceCoordinatesFixed:true,accuracy:'approximate source record reference, not surveyed specimen'}),
  select,getXY:id=>{const item=byId.get(id),view=API()?.getState?.(),map=$('map');
   return item&&view&&map?xy(item.location[0],item.location[1],view,map.clientWidth,map.clientHeight):null;},
  draw:()=>draw(true)
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();
