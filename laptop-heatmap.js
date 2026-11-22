'use strict';
/* Seraph Geo R20: source mention count by 2.5km UTM grid.
 * Warmup required: docs/transfer_packets/SERAPH_MASTER_WARM_HANDOFF.md
 * HISTORICAL DOCUMENTATION FREQUENCY != mineral concentration, prospect grade or claimability.
 */
(()=>{
 const URL='./data/r20/historic_record_grid_2500m.json';
 const SHA='070ba2e4f1fd226bbd2f5a943c22dae6e56724a7780c90268550f905a6e315d3';
 let data=null,ready=false,enabled=false,category='all',error=null,shown=0;
 const E=id=>document.getElementById(id);
 function status(s){
  const p=E('deskHeatDetail');if(p)p.textContent=s;
 }
 async function load(){
  try{
   if(!window.isSecureContext||!crypto.subtle)throw Error('Secure source verification required');
   const response=await fetch(URL,{cache:'no-store'});
   if(!response.ok)throw Error('Historical evidence source unavailable');
   const binary=await response.arrayBuffer();
   const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',binary)))
     .map(x=>x.toString(16).padStart(2,'0')).join('');
   if(sha!==SHA)throw Error('Historic grid source SHA-256 mismatch');
   const source=JSON.parse(new TextDecoder().decode(binary));
   if(source.schema!=='SERAPH_GEO_R20_MILO_HISTORIC_EVIDENCE_CELL_GRID'||
      source.classification!=='PUBLIC_SOURCE_RECORD_FREQUENCY_NOT_MINERAL_RESOURCE_DENSITY'||
      source.cell_side_m!==2500||source.record_count_in_cells!==3128||
      source.cells?.length!==958)throw Error('Historic grid source schema/count mismatch');
   data=source;ready=true;
   status('958 mapped cells, 3,128 historic record locations inside the county boundaries. Three source points are outside the verified boundary. Counts indicate documentation, NOT mineral abundance.');
   refresh();
  }catch(e){
   error=String(e);status('Historical evidence grid unavailable or corrupted. No map estimates will be displayed: '+error);refresh();
  }
 }
 const refresh=()=>window.dispatchEvent(new Event('seraph-geo-r19-refresh'));
 function setVisible(v){
  enabled=!!v;
  if(E('deskHeatmap'))E('deskHeatmap').checked=enabled;
  refresh();
 }
 function setCategory(c){
  if(!['all','gold','crystal','quartz','agate','garnet','platinum','chromite','copper','silver'].includes(c))return false;
  category=c;
  if(E('deskHeatCategory'))E('deskHeatCategory').value=c;
  refresh();return true;
 }
 function count(cell){return category==='all'?cell.count:(cell.categories?.[category]||0);}
 function render(ctx,{state,screenPoint,visibleBBox}){
  shown=0;
  if(!ready||!enabled||!state||state.zoom<8.7)return;
  const bbox=visibleBBox(),width=state.width,height=state.height;
  ctx.save();
  for(const cell of data.cells){
   const n=count(cell);if(n<1)continue;
   const [lon,lat]=cell.center;
   if(lon<bbox[0]-.12||lon>bbox[2]+.12||lat<bbox[1]-.12||lat>bbox[3]+.12)continue;
   const corners=cell.ring.map(p=>screenPoint(p[1],p[0]));
   const minx=Math.min(...corners.map(p=>p.x)),maxx=Math.max(...corners.map(p=>p.x)),
         miny=Math.min(...corners.map(p=>p.y)),maxy=Math.max(...corners.map(p=>p.y));
   if(maxx<0||maxy<0||minx>width||miny>height)continue;
   let color=n>25?'172,57,48':n>12?'221,112,46':n>5?'239,168,59':'71,149,112';
   const alpha=Math.min(.46,.16+Math.log2(n+1)*.044);
   ctx.beginPath();
   for(let i=0;i<corners.length;i++){
    const p=corners[i];
    if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
   }
   ctx.closePath();ctx.fillStyle='rgba('+color+','+alpha+')';ctx.fill();
   // No screen-wide 2.5 km square grid: retain source counts and optional
   // heat shading without unnecessary cell-border strokes.
   const center=screenPoint(lat,lon);
   if((state.zoom>=10.7&&maxx-minx>26)||n>=9){
    ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#133f31';ctx.strokeStyle='rgba(255,255,243,.91)';ctx.lineWidth=3.4;
    ctx.strokeText(String(n),center.x,center.y);ctx.fillText(String(n),center.x,center.y);
   }
   shown++;
  }
  ctx.restore();
 }
 function inRing(lon,lat,ring){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const a=ring[i],b=ring[j];
   if((a[1]>lat)!==(b[1]>lat)&&lon<(b[0]-a[0])*(lat-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
 }
 function altClick(ev){
  if(!enabled||!ready||!ev.altKey||ev.target?.id!=='map')return;
  ev.preventDefault();ev.stopImmediatePropagation();
  const API=window.SeraphGeoTest;if(!API)return;
  const rect=ev.target.getBoundingClientRect(),view=API.getState();
  const p=API.projection(view.lat,view.lon),world=256*2**view.zoom;
  const lonlat=API.inverse(p.x+(ev.clientX-rect.left-rect.width/2)/world,
                         p.y+(ev.clientY-rect.top-rect.height/2)/world);
  const cell=data.cells.find(c=>inRing(lonlat.lon,lonlat.lat,c.ring));
  if(!cell){status('No source-backed historic record cell at this cursor location. Blank does not mean mineral-free.');return;}
  const n=count(cell);
  const names=cell.sample_names.length?cell.sample_names.join(', '):'no named sites stored in summary';
  status('Selected 2.5 km historical records grid: '+cell.count+' total records; '+n+' mentions matching '+
    category+'. Examples: '+names+'. The record positions are approximate and reflect historic reporting effort, NOT resource grade or safe access.');
 }
 window.SeraphGeoLaptopHeatmap={
  render,setVisible,setCategory,
  getState:()=>({ready,enabled,category,cells:data?.cells.length||0,records:data?.record_count_in_cells||0,shown,error})
 };
 window.addEventListener('DOMContentLoaded',()=>{
  const checkbox=E('deskHeatmap'),select=E('deskHeatCategory');
  if(checkbox){checkbox.checked=false;checkbox.addEventListener('change',()=>setVisible(checkbox.checked));}
  if(select){select.value='all';select.addEventListener('change',()=>setCategory(select.value));}
  // Option-click is reserved for the selected historical evidence cell, not
  // for the underlying mobile site's MILO popup or desktop route-point picker.
  const map=E('map');
  if(map){
    const consume=(event)=>{
      if(enabled&&ready&&event.altKey){
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    map.addEventListener('pointerdown',consume,true);
    map.addEventListener('pointerup',consume,true);
    map.addEventListener('click',altClick,true);
  }
  load();
 });
})();
