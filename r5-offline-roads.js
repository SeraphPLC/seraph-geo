'use strict';
/* R5 full optional roads + checksum-verified small regional orientation preview, derived from OSM under ODbL.
   These are orientation aids and not a route, access permit or road guarantee. */
(()=>{
 const app=document.getElementById('app'),under=document.getElementById('map');
 const api=window.SeraphGeoTest;
 if(!app||!under||!api)return;
 const canvas=document.createElement('canvas');canvas.id='r5RoadStreamCanvas';canvas.className='r4RoadStreamCanvas';
 app.insertBefore(canvas,document.getElementById('r4Overlay'));
 const ctx=canvas.getContext('2d');
 const state={roads:[],streams:[],ready:false,force:false,last:'',renders:0,visibleRoads:0,visibleStreams:0,overviewRoads:[],overviewStreams:[],overviewReady:false,overviewError:null,loadingFull:false,lastRenderMs:null,lastDrawMode:'none',showRoads:true,showStreams:true};
 const drawer=document.querySelector('#drawer .panelContent');
 const label=document.createElement('label');label.className='switchrow';
 const check=document.createElement('input');check.type='checkbox';check.id='r5RoadToggle';
 const title=document.createElement('span');title.textContent='Load all Southwest Oregon road/water vectors (63 MiB, verify pack first)';label.append(check,title);
 const first=document.getElementById('r4ClaimStatus');
 if(first)drawer.insertBefore(label,first.nextSibling);else drawer.append(label);
 const description=document.createElement('p');description.className='subtle';description.id='r5RoadStatus';
 description.textContent='Verifying included OSM regional road/river overview for offline orientation (not road access or navigation).';
 drawer.insertBefore(description,label.nextSibling);
 const tile=(lat,lon,view)=>{
  const a=api.projection(view.lat,view.lon),p=api.projection(lat,lon);
  const world=256*Math.pow(2,view.zoom);
  let dx=p.x-a.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  return {x:canvas.clientWidth/2+dx*world,y:canvas.clientHeight/2+(p.y-a.y)*world};
 };
 const bounds=g=>{
  const b=[180,90,-180,-90];
  const visit=c=>{
   if(!Array.isArray(c))return;
   if(c.length>=2&&typeof c[0]==='number'&&typeof c[1]==='number'){
    b[0]=Math.min(b[0],c[0]);b[1]=Math.min(b[1],c[1]);b[2]=Math.max(b[2],c[0]);b[3]=Math.max(b[3],c[1]);return;
   }
   c.forEach(visit);
  };
  visit(g.coordinates);return b;
 };
 const setStyle=(p,water,zoom)=>{
  ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([]);
  if(water){
   const type=String(p.waterway||'').toLowerCase();
   ctx.strokeStyle='rgba(37,126,183,.82)';
   ctx.lineWidth=type==='river'?2.6:zoom>=13?1.35:0.8;
   return true;
  }
  const type=String(p.highway||p.railway||'').toLowerCase();
  const kind=type.includes('motorway')||type==='trunk'||type==='primary'||type==='secondary';
  const minor=type==='footway'||type==='path'||type==='steps'||type==='track'||type==='cycleway';
  if(zoom<12.5 && minor)return false;
  if(zoom<11 && !kind)return false;
  ctx.strokeStyle=minor?'rgba(65,84,70,.85)':'rgba(62,70,71,.87)';
  ctx.lineWidth=kind?2.3:minor?0.75:1.25;
  if(minor)ctx.setLineDash([3.2,3]);return true;
 };
 const draw=()=>{
  const rect=under.getBoundingClientRect(),hostRect=app.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2.5);
  // Road and water vectors must share the base map's local origin.
  canvas.style.left=(rect.left-hostRect.left)+'px';canvas.style.top=(rect.top-hostRect.top)+'px';
  canvas.style.right='auto';canvas.style.bottom='auto';
  canvas.style.width=rect.width+'px';canvas.style.height=rect.height+'px';
  const w=Math.ceil(rect.width*ratio),h=Math.ceil(rect.height*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,rect.width,rect.height);
  state.visibleRoads=0;state.visibleStreams=0;state.lastDrawMode='none';
  const useFull=state.force&&state.ready;
  if(!useFull&&!state.overviewReady)return;
  const view=api.getState();
  if(view.zoom<9.0)return;
  const center=api.projection(view.lat,view.lon);
  const world=256*Math.pow(2,view.zoom);
  const cx=rect.width/2,cy=rect.height/2;
  const b=[center.x-(cx+25)/world,center.y-(cy+25)/world,center.x+(cx+25)/world,center.y+(cy+25)/world];
  // Large detailed vectors only at local zoom. Generalized previews at regional zoom avoid flooding an iPhone canvas.
  const overviewLOD=useFull&&view.zoom<11.5&&state.overviewReady;
  const selectedRoads=useFull&&!overviewLOD?state.roads:state.overviewRoads;
  const selectedStreams=useFull&&!overviewLOD?state.streams:state.overviewStreams;
  state.lastDrawMode=useFull&&!overviewLOD?'full-detail':'verified-overview';
  const tick=performance.now();
  const paint=(features,water)=>{
   let count=0;
   for(const f of features){
    const bb=f._bbox;
    if(bb[2]< -125||bb[0]>-121)continue;
    const bp1=api.projection(bb[3],bb[0]),bp2=api.projection(bb[1],bb[2]);
    if(bp2.x<b[0]||bp1.x>b[2]||bp2.y<b[1]||bp1.y>b[3])continue;
    if(!setStyle(f.properties||{},water,view.zoom))continue;
    const g=f.geometry;
    const lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
    for(const line of lines){
     if(!line.length)continue;
     ctx.beginPath();
     for(let i=0;i<line.length;i++){
      const p=tile(line[i][1],line[i][0],view);
      if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
     }
     ctx.stroke();count++;
    }
   }
   ctx.setLineDash([]);
   return count;
  };
  state.visibleStreams=state.showStreams?paint(selectedStreams,true):0;
  state.visibleRoads=state.showRoads?paint(selectedRoads,false):0;
  state.renders++;state.lastRenderMs=Math.round((performance.now()-tick)*100)/100;
 };
 const poll=()=>{
  const s=api.getState();
  const sig=[s.lat.toFixed(5),s.lon.toFixed(5),s.zoom.toFixed(3),under.clientWidth,under.clientHeight,state.force,state.ready,state.overviewReady,api.getOnlineTiles()].join(':');
  if(sig!==state.last){state.last=sig;draw();}
 };
 check.addEventListener('change',()=>{
  state.force=check.checked;
  if(!check.checked){state.roads=[];state.streams=[];state.ready=false;description.textContent='Compact SHA-verified OSM road/river overview enabled; full regional vectors released from app memory. Offline pack stays cached if installed.';}
  else if(!state.ready&&!state.loadingFull)load();
  state.last='';poll();
 });
 window.addEventListener('online',()=>{state.last='';poll();});
 window.addEventListener('offline',()=>{state.last='';poll();});
 window.addEventListener('resize',()=>{state.last='';poll();});
 const load=async()=>{
  state.loadingFull=true;
  try{
   if(!window.SeraphGeoPackTest?.verifyCache||!await window.SeraphGeoPackTest.verifyCache())
    throw Error('Full regional pack not verified in local cache. Use Verify and save Southwest Oregon pack first.');
   if(!state.force)throw Error('User cancelled full regional pack activation');
   const [a,b]=await Promise.all(['./data/osm_sw_oregon_roads.geojson','./data/osm_sw_oregon_waterways.geojson'].map(u=>fetch(u)));
   if(!a.ok||!b.ok)throw Error('Local OSM archive unavailable');
   const [roads,streams]=await Promise.all([a.json(),b.json()]);
   if(roads.features?.length!==69018||streams.features?.length!==52258)throw Error('OSM snapshot count mismatch');
   if(!state.force)throw Error('User cancelled full regional pack activation');
   state.roads=roads.features.map(f=>({...f,_bbox:bounds(f.geometry)}));
   state.streams=streams.features.map(f=>({...f,_bbox:bounds(f.geometry)}));
   state.ready=true;
   description.textContent='Full SHA-verified regional OSM pack: 69,018 roads/paths + 52,258 waterways. Generalized shapes, legal access and passability NOT confirmed.';
   poll();
   const legend=document.getElementById('r4Legend');
   if(legend){
    const p=document.createElement('p');p.className='r4LegendMinor';p.textContent='Offline gray lines = OSM roads and paths; blue lines = mapped streams. OpenStreetMap/Geofabrik © OSM contributors (ODbL). Road closure and legal access still need checking.';legend.append(p);
   }
  }catch(e){state.force=false;check.checked=false;state.roads=[];state.streams=[];state.ready=false;description.textContent='Full OSM pack not enabled: '+e.message+' The compact offline overview remains active.';state.last='';poll();}
  finally{state.loadingFull=false;}
 };
 const OVERVIEW_MANIFEST_URL='./data/r5-osm-regional-overview-manifest.json';
 const OVERVIEW_DATA_URL='./data/r5-osm-regional-overview.geojson';
 const OVERVIEW_SHA='949fbc6d12b2e784e6e6705f1a4ba4975843e9c8beb249193de1b54e93b8529e';
 const overviewLoad=async()=>{
  try{
   if(!window.isSecureContext||!crypto?.subtle)throw Error('Secure SHA-256 API unavailable');
   const metaResponse=await fetch(OVERVIEW_MANIFEST_URL);
   if(!metaResponse.ok)throw Error('OSM overview manifest unavailable');
   const meta=await metaResponse.json();
   if(meta.schema!=='seraph-geo-r5-offline-regional-overview-v1'||
     meta.license!=='ODbL-1.0'||meta.output!==OVERVIEW_DATA_URL||
     meta.sha256!==OVERVIEW_SHA||meta.bytes!==4588791||meta.roads!==15267||
     meta.waterways!==3026||meta.features!==18293||meta.sources?.length!==2||
     meta.sources[0].sha256!=='8345008747d2392834f669cce41dc3ccc70d6a182e6e4bb61a6fd62420c92882'||
     meta.sources[1].sha256!=='9cbdf49caed7035e4ebddf265d760cf65e28b58816a29ab4fd68360e38baccd6')
       throw Error('OSM overview provenance metadata mismatch');
   const r=await fetch(OVERVIEW_DATA_URL);
   if(!r.ok)throw Error('OSM overview content unavailable');
   const bytes=await r.arrayBuffer();
   if(bytes.byteLength!==meta.bytes)throw Error('OSM overview byte size mismatch');
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
   if(digest!==OVERVIEW_SHA)throw Error('OSM overview SHA-256 mismatch');
   const doc=JSON.parse(new TextDecoder('utf-8').decode(bytes));
   if(doc.type!=='FeatureCollection'||doc.features?.length!==meta.features)
    throw Error('OSM overview feature count mismatch');
   const roads=[],streams=[];
   for(const f of doc.features){
    if(!f||f.type!=='Feature'||!['LineString','MultiLineString'].includes(f.geometry?.type))
      throw Error('Invalid OSM overview feature');
    const p=f.properties||{},g={...f,_bbox:bounds(f.geometry)};
    if(p.highway&&!p.waterway)roads.push(g);
    else if(p.waterway&&!p.highway)streams.push(g);
    else throw Error('Unexpected OSM overview class');
   }
   if(roads.length!==meta.roads||streams.length!==meta.waterways)throw Error('OSM overview class count mismatch');
   state.overviewRoads=roads;state.overviewStreams=streams;state.overviewReady=true;
   description.textContent='Offline OSM overview verified: '+roads.length.toLocaleString()+' selected roads and '+streams.length.toLocaleString()+' mapped rivers/streams. Generalized orientation, not complete, routable, safe, or access-cleared. OpenStreetMap/Geofabrik ODbL.';
   state.last='';poll();
  }catch(e){
   state.overviewError=String(e);
   state.overviewReady=false;state.overviewRoads=[];state.overviewStreams=[];
   description.textContent='Regional OSM preview unavailable or unverified: '+String(e)+'. Existing geology research remains usable.';
  }
 };
 setInterval(poll,500);
 window.SeraphGeoRegionRoadTest={getState:()=>({ready:state.ready,roads:state.roads.length,waterways:state.streams.length,force:state.force,renderCount:state.renders,visibleRoads:state.visibleRoads,visibleStreams:state.visibleStreams,overviewReady:state.overviewReady,overviewRoads:state.overviewRoads.length,overviewWaterways:state.overviewStreams.length,overviewError:state.overviewError,lastRenderMs:state.lastRenderMs,lastDrawMode:state.lastDrawMode})};
 overviewLoad();
window.SeraphGeoR143RoadStreams={
   getState:()=>({roads:state.showRoads,streams:state.showStreams,overview:state.overviewReady,full:state.ready&&state.force,visibleRoads:state.visibleRoads,visibleStreams:state.visibleStreams}),
   setVisible:(kind,on)=>{
     if(!['roads','streams'].includes(kind))return false;
     state[kind==='roads'?'showRoads':'showStreams']=!!on;
     state.last='';poll();return true;
   }
 };
})();
