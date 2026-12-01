'use strict';
/* Seraph Geo R2 — dependency-free slippy-map engine; no GPS telemetry or analytics. */
(() => {
  const $ = id => document.getElementById(id);
  // The source must never contain a private address. Personal presets are optional.
  const DEFAULT_HOME = Object.freeze({lat:42.4330, lon:-123.3316}); // Coarse Grants Pass center, not a residence.
  const validPoint = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 85 && Math.abs(p.lon) <= 180;
  const REGIONAL = {lat:42.353,lon:-123.345};
  const MAX_Z=19, MIN_Z=4, TILE_SIZE=256, TILE_LIMIT=185;
  // Verified DOGAMI OGDC-8 countywide lithology display bounds: Josephine + Jackson, original 2026-11-08 archive.
  const SOURCE_CONTENT_BOUNDS=Object.freeze([-124.04198300000122,41.99555666044473,-122.28268200000137,42.996795000000944]);
  const MILO_OFFLINE = './data/milo4_josephine_jackson_source.geojson';
  const BEDROCK_OFFLINE = './data/r18/ogdc8_counties_units_display.geojson';
  const CONTACTS_OFFLINE = './data/r18/ogdc8_counties_contacts_display.geojson';
  const projection = (lat, lon) => {
    const lt = Math.min(85.0511,Math.max(-85.0511,lat))*Math.PI/180;
    return {x:((lon+180)/360),y:(1-Math.log(Math.tan(lt)+1/Math.cos(lt))/Math.PI)/2};
  };
  const inverse = (x,y) => ({lat:(Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI),lon:((x%1+1)%1)*360-180});
  const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
  const safeRead = (key,fallback)=>{try{const v=localStorage.getItem(key);return v?JSON.parse(v):fallback;}catch{return fallback;}};
  const safeWrite = (key,val)=>{try{localStorage.setItem(key,JSON.stringify(val));return true;}catch{return false;}};
  const MAX_FIX_AGE_MS=30000, MAX_SAVE_ACCURACY_M=100;
  const saved = safeRead('sg-saved-r1',[]);
  const prefs = safeRead('sg-prefs-r1',{});
  const privateHome = window.SERAPH_GEO_PRIVATE?.home;
  const localHome = safeRead('sg-home-r2',null);
  const homeWasReset=localHome?.resetToCity===true;
  const initialHome = homeWasReset ? DEFAULT_HOME : validPoint(localHome) ? localHome : validPoint(privateHome) ? privateHome : DEFAULT_HOME;
  // Offline-first permission: do not infer network consent from a persisted
  // "on" flag on page load. This prevents stale opt-in resurrection after
  // a failed OFF write or a browser storage read failure.
  const TILE_PREF_KEY='sg-r143-external-map-tiles';
  const TILE_SESSION_KEY='sg-r9-tiles-consent-session-v1';
  let tilesAllowed=false;
  const tileConsentDiagnostics={warning:'',persisted:false,lastRequested:'off',startupPolicy:'OFF_EVERY_PAGE_LOAD'};
  try{sessionStorage.setItem(TILE_SESSION_KEY,'off');}catch{}
  // A saved personal home is safe to load while there are no remote tiles.
  const launchCenter=initialHome;
  const state={lat:launchCenter.lat,lon:launchCenter.lon,home:{...initialHome},relief:prefs.relief!==false,homeIsPersonal:!homeWasReset&&!!(validPoint(localHome)||validPoint(privateHome)),zoom:10.7,base:'topo-saved' /* SHA-verified offline USGS overview default */,gray:prefs.gray!==false,buildings:prefs.buildings!==false,stops:prefs.stops!==false,zones:!!prefs.zones,milo:prefs.milo!==false,geology:prefs.geology!==false,contacts:prefs.contacts!==false,faults:prefs.faults!==false,
    features:[],miloFeatures:[],miloCatalog:[],miloClusters:[],unitFeatures:[],lineFeatures:[],saved:Array.isArray(saved)?saved.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)).slice(0,100):[],follow:false,gpsWanted:false,gpsWatch:null,fix:null,tileImages:new Map(),
    width:0,height:0,dpr:1,renderQueued:false,mapMoved:false,dragDistance:0,pointers:new Map(),lastTap:null,miloAbort:null,miloTimer:null,online:navigator.onLine,toastTimer:null};
  const canvas=$('map'),ctx=canvas.getContext('2d',{alpha:false});
  const RELIEF_META='./data/usgs3dep_n43w124_hillshade_mercator_r1.json',RELIEF_PNG='./data/usgs3dep_n43w124_hillshade_mercator_r1.png',RELIEF_SHA='af7b37c0aea7c00ee72d9f091c98843552452c28255bc8f841a5490a56444108';
  const relief={image:null,bounds:null,verified:false,error:null};

  // Candidate SBFO 1.1 historical footprints, clipped to two counties and sharded into local cells.
  // Not a current obstruction, ownership, route-passability, or legal-access determination.
  const BUILDING_MANIFEST='./data/r18/buildings_manifest_fine.json';
  const BUILDING_MANIFEST_SHA='71758b260d92fbec94d53897a016c4d89dc1b4c095780b13ed9b8b523966b4d3';
  const BUILDING_GRID=0.01, buildingTiles=new Map(),pendingBuildingTiles=new Set(),failedBuildingTiles=new Set();
  let buildingManifest=null;
  function buildingStatus(msg){const node=$('buildingStatus');if(node)node.textContent=msg;}
  async function shaHex(bytes){
    if(!window.isSecureContext||!crypto.subtle)throw Error('SHA-256 unavailable');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
  }
  async function loadBuildingManifest(){
    try{
      const res=await fetch(BUILDING_MANIFEST);
      if(!res.ok)throw Error('Manifest fetch '+res.status);
      const bytes=await res.arrayBuffer();
      if(await shaHex(bytes)!==BUILDING_MANIFEST_SHA)throw Error('Manifest integrity mismatch');
      const m=JSON.parse(new TextDecoder().decode(bytes));
      if(m.schema!=='SERAPH_GEO_R18_SBFO11_COUNTY_GRID'||m.tile_size_degrees!==BUILDING_GRID||!m.tile_index?.josephine||!m.tile_index?.jackson)throw Error('Unexpected building manifest');
      buildingManifest=m;
      buildingStatus('DOGAMI historical building footprints available for both counties. Appears at zoom 15+; incomplete if tiles have not been cached offline. 2017–2022 imagery vintage varies.');
      queueDraw();
    }catch(e){buildingStatus('Building footprints unavailable or unverified: '+String(e));}
  }
  async function requestBuildingTile(key,entry){
    if(buildingTiles.has(key)||pendingBuildingTiles.has(key)||failedBuildingTiles.has(key))return;
    if(!entry||!/^data\/r18\/buildings_fine\/(josephine|jackson)\/\d+_\d+\.geojson$/.test(entry.path))return;
    pendingBuildingTiles.add(key);
    try{
      const res=await fetch('./'+entry.path);
      if(!res.ok)throw Error('Tile HTTP '+res.status);
      const bytes=await res.arrayBuffer();
      if(bytes.byteLength!==entry.bytes||await shaHex(bytes)!==entry.sha256)throw Error('Building data hash mismatch');
      const parsed=JSON.parse(new TextDecoder().decode(bytes));
      if(parsed.type!=='FeatureCollection'||parsed.features?.length!==entry.features)throw Error('Building geometry source mismatch');
      const items=parsed.features.filter(f=>f.geometry&&['Polygon','MultiPolygon'].includes(f.geometry.type)).map(f=>({...f,_viewBBox:geographicBounds(f.geometry)}));
      buildingTiles.set(key,items);
      while(buildingTiles.size>90)buildingTiles.delete(buildingTiles.keys().next().value);
      buildingStatus('Historical building tile data loaded; outlines are approximate. Loaded cells: '+buildingTiles.size+'. Verify visually and in person.');
      queueDraw();
    }catch(e){failedBuildingTiles.add(key);buildingStatus('Building overlay PARTIAL: missing or failed integrity check for '+failedBuildingTiles.size+' requested cell(s). Do not infer absence of buildings.');}
    finally{pendingBuildingTiles.delete(key);}
  }
  function drawBuildings(){
    if(!state.buildings||state.zoom<15.2||!buildingManifest)return;
    const v=visibleBBox();
    const minX=Math.floor((v[0]+125)/BUILDING_GRID)-1,maxX=Math.ceil((v[2]+125)/BUILDING_GRID)+1;
    const minY=Math.floor((v[1]-41)/BUILDING_GRID)-1,maxY=Math.ceil((v[3]-41)/BUILDING_GRID)+1;
    if((maxX-minX+1)*(maxY-minY+1)>90)return;
    let drawn=0;
    for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
      const cell=x+'_'+y;
      for(const county of ['josephine','jackson']){
        const info=buildingManifest.tile_index[county]?.[cell];
        if(!info)continue;
        const key=county+'/'+cell;
        if(!buildingTiles.has(key)){requestBuildingTile(key,info);continue;}
        for(const feature of buildingTiles.get(key)){
          if(!bboxOverlap(feature._viewBBox,v))continue;
          const g=feature.geometry,parts=g.type==='Polygon'?[g.coordinates]:g.coordinates;
          for(const part of parts){
            ctx.save();
            ctx.beginPath();
            for(const ring of part){
              let first=true;
              for(const point of ring){
                const p=screenPoint(point[1],point[0]);
                if(first){ctx.moveTo(p.x,p.y);first=false;}else ctx.lineTo(p.x,p.y);
              }
              ctx.closePath();
            }
            ctx.fillStyle='rgba(206,100,41,0.12)';ctx.fill('evenodd');
            ctx.strokeStyle='rgba(172,53,23,0.94)';ctx.lineWidth=1.6;ctx.stroke();
            ctx.restore();drawn++;
            if(drawn>=2000)return;
          }
        }
      }
    }
  }
  async function loadRelief(){
    let blobURL=null;
    try{
      if(!window.isSecureContext||!globalThis.crypto?.subtle)throw Error('Secure SHA-256 verification unavailable');
      const response=await fetch(RELIEF_META);
      if(!response.ok)throw Error('Hillshade metadata unavailable');
      const m=await response.json(),b=m.geo_bounds_deg;
      if(m.schema!=='seraph-geo-usgs3dep-1arcsec-mercator-hillshade-v1'||m.sha256!==RELIEF_SHA||
         m.bytes!==3884839||m.output_size_pixels?.[0]!==2048||m.output_size_pixels?.[1]!==2778||
         !b||!(b.west<-123.99&&b.east>-123.01&&b.north>43.00&&b.south<42.00))
        throw Error('Unexpected pilot raster manifest');
      const imageResponse=await fetch(RELIEF_PNG);
      if(!imageResponse.ok)throw Error('Pilot raster unavailable');
      const bytes=await imageResponse.arrayBuffer();
      if(bytes.byteLength!==m.bytes)throw Error('Pilot raster byte length mismatch');
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!==RELIEF_SHA)throw Error('Pilot raster SHA-256 mismatch');
      blobURL=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
      const img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Pilot raster decode failed'));img.src=blobURL;});
      if(img.naturalWidth!==2048||img.naturalHeight!==2778)throw Error('Pilot raster dimensions mismatch');
      relief.image=img;relief.bounds=b;relief.verified=true;
      $('reliefStatus').textContent='Offline USGS 3DEP shaded relief SHA-256 verified · one-degree pilot only. Not a contour or navigation-grade map.';
      queueDraw();
    }catch(e){relief.error=String(e);$('reliefStatus').textContent='Offline shaded relief unavailable or unverified: '+String(e);}
    finally{if(blobURL)URL.revokeObjectURL(blobURL);}
  }
  function drawRelief(){
    if(!state.relief||(tilesAllowed&&state.base!=='topo-saved')||window.SeraphGeoR9OfflineTopo?.isShown(state)||!relief.verified||!relief.image||!relief.bounds)return;
    const b=relief.bounds,nw=screenPoint(b.north,b.west),se=screenPoint(b.south,b.east);
    const w=se.x-nw.x,h=se.y-nw.y;
    if(!(w>0&&h>0)||nw.x>state.width||nw.y>state.height||se.x<0||se.y<0)return;
    ctx.save();ctx.globalAlpha=.78;ctx.drawImage(relief.image,nw.x,nw.y,w,h);ctx.restore();
  }
  const menuPrefs=()=>safeWrite('sg-prefs-r1',{base:state.base,gray:state.gray,relief:state.relief,buildings:state.buildings,stops:state.stops,zones:state.zones,geology:state.geology,contacts:state.contacts,faults:state.faults,milo:state.milo});
  const fmt=n=>Number(n).toFixed(5);
  const mfmt=m=>m>=1000?`${(m/1000).toFixed(1)} km`:`${Math.round(m)} m`;
  function status(s){$('topStatus').textContent=s;}
  function toast(s,sec=4){const t=$('toast');t.textContent=s;t.classList.remove('hidden');if(state.toastTimer)clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>t.classList.add('hidden'),sec*1000);}
  function pxNorm(){return TILE_SIZE*Math.pow(2,state.zoom);}
  function screenPoint(lat,lon){const a=projection(lat,lon), b=projection(state.lat,state.lon),world=pxNorm();let dx=a.x-b.x;if(dx>0.5)dx-=1;if(dx<-.5)dx+=1;return {x:state.width/2+dx*world,y:state.height/2+(a.y-b.y)*world};}
  function latLonAt(x,y){const c=projection(state.lat,state.lon),world=pxNorm();return inverse(c.x+(x-state.width/2)/world,c.y+(y-state.height/2)/world);}
  function contentMinZoom(){
    // The original R20 source is a two-county atlas. Do not zoom so far out
    // that the known source geometry occupies a small speck on empty terrain.
    // R12 must instead calculate this from its verified eight-zone coverage.
    const [west,south,east,north]=SOURCE_CONTENT_BOUNDS;
    const sw=projection(south,west),ne=projection(north,east);
    const width=Math.max(300,state.width||canvas.clientWidth||800),height=Math.max(280,state.height||canvas.clientHeight||650);
    const zx=Math.log2(width*.85/(TILE_SIZE*(ne.x-sw.x)));
    const zy=Math.log2(height*.85/(TILE_SIZE*(sw.y-ne.y)));
    return clamp(Math.min(zx,zy),8.2,10.4);
  }
  function pan(dx,dy){const c=projection(state.lat,state.lon),w=pxNorm();const n=inverse(c.x-dx/w,clamp(c.y-dy/w,.001,.999));state.lat=n.lat;state.lon=n.lon;state.follow=false;state.mapMoved=true;queueDraw();queueMilo();}
  function zoomAt(dz,x=state.width/2,y=state.height/2){const before=latLonAt(x,y);state.zoom=clamp(state.zoom+dz,Math.max(MIN_Z,contentMinZoom()),MAX_Z);const after=latLonAt(x,y);const c=projection(state.lat,state.lon),pb=projection(before.lat,before.lon),pa=projection(after.lat,after.lon);const ll=inverse(c.x+pb.x-pa.x,clamp(c.y+pb.y-pa.y,.001,.999));state.lat=ll.lat;state.lon=ll.lon;queueDraw();queueMilo();}
  function setView(lat,lon,zoom){state.lat=clamp(lat,-85,85);state.lon=lon;state.zoom=clamp(zoom,Math.max(MIN_Z,contentMinZoom()),MAX_Z);queueDraw();queueMilo();}
  function resize(){const rect=canvas.getBoundingClientRect();state.width=Math.max(1,rect.width);state.height=Math.max(1,rect.height);state.dpr=Math.min(window.devicePixelRatio||1,2.25);canvas.width=Math.round(state.width*state.dpr);canvas.height=Math.round(state.height*state.dpr);queueDraw();}
  function queueDraw(){if(!state.renderQueued){state.renderQueued=true;requestAnimationFrame(draw);}}
  function tileURL(z,x,y){
    if(state.base==='aerial'){
      if(z<=16)return `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`;
      // Request the native-resolution NAIP tile by its exact WebMercator cell; no API credential or GPS tracking.
      const n=Math.pow(2,z),range=20037508.342789244*2;
      const west=x/n*range-range/2,east=(x+1)/n*range-range/2;
      const north=range/2-y/n*range,south=range/2-(y+1)/n*range;
      const p=new URLSearchParams({f:'image',bbox:[west,south,east,north].join(','),bboxSR:'3857',imageSR:'3857',size:'256,256',format:'jpg',interpolation:'RSP_BilinearInterpolation'});
      return 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?'+p;
    }
    if(state.base==='street')return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;return `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/${z}/${y}/${x}`;}
  function loadTile(z,x,y){if(!tilesAllowed||!navigator.onLine)return {state:'blocked',img:null};const key=`${state.base}:${z}:${x}:${y}`;let t=state.tileImages.get(key);if(t){if(t.state==='error'&&navigator.onLine&&Date.now()-(t.failedAt||0)>12000){state.tileImages.delete(key);}else{state.tileImages.delete(key);state.tileImages.set(key,t);return t;}}t={state:'loading',img:null,failedAt:0};state.tileImages.set(key,t);const img=new Image();img.decoding='async';img.onload=()=>{t.state='ready';t.img=img;queueDraw();};img.onerror=()=>{t.state='error';t.failedAt=Date.now();queueDraw();};img.src=tileURL(z,x,y);while(state.tileImages.size>TILE_LIMIT){const old=state.tileImages.keys().next().value;state.tileImages.delete(old);}return t;}
  function drawTiles(){const w=state.width,h=state.height;
    ctx.fillStyle='#dce4df';ctx.fillRect(0,0,w,h);
    if(state.base==='topo-saved'){window.SeraphGeoR9OfflineTopo?.render(ctx,{state,screenPoint});return;}
    const baseZ=Math.min(state.base==='street'?19:state.base==='aerial'?18:16,Math.floor(state.zoom)),span=Math.pow(2,baseZ),size=256*Math.pow(2,state.zoom-baseZ),center=projection(state.lat,state.lon);
    const minX=Math.floor(center.x*span-w/(2*size))-1,maxX=Math.ceil(center.x*span+w/(2*size))+1;
    const minY=Math.max(0,Math.floor(center.y*span-h/(2*size))-1),maxY=Math.min(span-1,Math.ceil(center.y*span+h/(2*size))+1);
    for(let y=minY;y<=maxY;y++)for(let xx=minX;xx<=maxX;xx++){
      const nx=((xx%span)+span)%span, sx=(xx-center.x*span)*size+w/2,sy=(y-center.y*span)*size+h/2;
      if(sx>w||sy>h||sx+size<0||sy+size<0)continue;
      const t=loadTile(baseZ,nx,y);
      if(t.state==='ready'){
        ctx.save();if(state.gray&&state.base!=='aerial')ctx.filter='grayscale(1) contrast(.96)';ctx.drawImage(t.img,sx,sy,size+.7,size+.7);ctx.restore();
      }else{
        // No checkerboard/grid when tiles are loading or external imagery is off.
        // The continuous neutral canvas and verified offline GIS remain visible.
      }
    }
  }
  function polygonPath(coords){ctx.beginPath();let began=false;for(const p of coords){const s=screenPoint(p[1],p[0]);if(!began){ctx.moveTo(s.x,s.y);began=true;}else ctx.lineTo(s.x,s.y);}ctx.closePath();}
  function renderZones(){const zones=state.features.filter(f=>f.geometry?.type==='Polygon');for(const z of zones){const coords=z.geometry.coordinates?.[0];if(!coords||coords.length<3)continue;ctx.save();polygonPath(coords);ctx.fillStyle='rgba(35,55,59,.14)';ctx.fill();ctx.setLineDash([9,6]);ctx.strokeStyle='rgba(15,41,42,.8)';ctx.lineWidth=2.4;ctx.stroke();ctx.restore();}}
  function pin(lat,lon,opt){const p=screenPoint(lat,lon);if(p.x<-35||p.y<-35||p.x>state.width+35||p.y>state.height+35)return;const r=opt.radius||8;
    ctx.save();ctx.shadowColor='#122c2999';ctx.shadowBlur=3;ctx.shadowOffsetY=2;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=opt.color||'#173c39';ctx.fill();ctx.shadowBlur=0;ctx.lineWidth=2;ctx.strokeStyle='#f5faf3';ctx.stroke();ctx.restore();
    if(opt.label&&state.zoom>=10.2){const txt=opt.label.slice(0,24);ctx.save();ctx.font='bold 12px system-ui';const tw=Math.ceil(ctx.measureText(txt).width);const tx=clamp(p.x+11,6,state.width-tw-14),ty=p.y-7;ctx.fillStyle='#183733e8';ctx.fillRect(tx-4,ty-13,tw+8,20);ctx.fillStyle='#fff';ctx.fillText(txt,tx,ty+1);ctx.restore();}}
  function drawOfficial(){
    state.miloClusters=[];
    if(!state.milo || state.zoom<9 || !state.miloFeatures.length)return;
    // At field zoom, render individual recorded coordinates, not screen-cell
    // centroids that jump as zoom changes. Only low zoom uses aggregation.
    const grouped=state.zoom<10.8,cell=58,groups=new Map();
    const filter=window.SeraphGeoMineralFilter;
    for(const feature of state.miloFeatures){
      if(feature.geometry?.type!=='Point')continue;
      if(filter&&!filter.matchesFeature(feature))continue;
      const [lon,lat]=feature.geometry.coordinates;
      const pt=screenPoint(lat,lon);
      if(pt.x<-35||pt.y<-35||pt.x>state.width+35||pt.y>state.height+35)continue;
      const commodity=feature.properties?.Commodity||'';
      const color=filter?.primaryColor(commodity)||'#d8e5db';
      if(!grouped){pin(lat,lon,{radius:5,color});continue;}
      const key=Math.floor(pt.x/cell)+':'+Math.floor(pt.y/cell);
      const rank=filter?.getPriority(commodity)||0;
      const group=groups.get(key),recordId=String(feature.properties?.MILO_ID||feature.id||feature.properties?.OBJECTID||'');
      if(group){
        group.count++;
        if(rank>group.priority||(rank===group.priority&&recordId<group.anchorId)){
          group.color=color;group.text=filter?.primaryTextColor(commodity)||'#fff';
          group.priority=rank;group.anchorId=recordId;group.anchorLat=lat;group.anchorLon=lon;
        }
      }else{
        groups.set(key,{count:1,anchorLat:lat,anchorLon:lon,anchorId:recordId,
          color,text:filter?.primaryTextColor(commodity)||'#fff',priority:rank});
      }
    }
    for(const g of groups.values()){
      // A low-zoom cluster is anchored to a documented MILO record, never a
      // moving arithmetic midpoint masquerading as a surveyed mine.
      const lat=g.anchorLat,lon=g.anchorLon;
      if(g.count===1){pin(lat,lon,{radius:5,color:g.color});continue;}
      const pt=screenPoint(lat,lon);
      ctx.save();ctx.beginPath();ctx.arc(pt.x,pt.y,13,0,Math.PI*2);
      ctx.fillStyle=g.color;ctx.strokeStyle='#ffffff';ctx.lineWidth=2.1;
      ctx.fill();ctx.stroke();ctx.fillStyle=g.text;ctx.font='bold 11px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(g.count>999?'999+':String(g.count),pt.x,pt.y);
      ctx.restore();
      state.miloClusters.push({x:pt.x,y:pt.y,lat,lon,count:g.count,color:g.color,sourceAnchorId:g.anchorId});
    }
  }
  function geographicBounds(geometry){
    const b=[180,90,-180,-90];
    function visit(coords){
      if(!Array.isArray(coords))return;
      if(coords.length>=2 && typeof coords[0]==='number' && typeof coords[1]==='number'){
        b[0]=Math.min(b[0],coords[0]);b[1]=Math.min(b[1],coords[1]);
        b[2]=Math.max(b[2],coords[0]);b[3]=Math.max(b[3],coords[1]);return;
      }
      for(const part of coords)visit(part);
    }
    visit(geometry.coordinates);
    return b;
  }
  function bboxOverlap(a,b){
    return a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
  }
  function visibleBBox(){
    const nw=latLonAt(0,0),se=latLonAt(state.width,state.height);
    return [Math.min(nw.lon,se.lon),Math.min(nw.lat,se.lat),Math.max(nw.lon,se.lon),Math.max(nw.lat,se.lat)];
  }
  function lithologyColor(value){
    const s=String(value||'').toLowerCase();
    if(s.includes('serpentin')||s.includes('ultramafic'))return '#368a61';
    if(s.includes('mafic')||s.includes('basalt'))return '#5b8598';
    if(s.includes('quartzite')||s.includes('schist')||s.includes('metamorphic'))return '#aa84a7';
    if(s.includes('marble')||s.includes('limestone'))return '#d8c6c7';
    if(s.includes('sediment')||s.includes('alluvium')||s.includes('sandstone'))return '#c8b178';
    if(s.includes('felsic')||s.includes('granite')||s.includes('rhyolite'))return '#c9a06c';
    if(s.includes('intermediate')||s.includes('andesite'))return '#9f9a77';
    return '#7c8e7f';
  }
  function drawGeoLayers(){
    if(state.zoom<9.4 || (!state.geology&&!state.contacts&&!state.faults))return;
    const view=visibleBBox();
    if(state.geology){
      for(const f of state.unitFeatures){
        if(!bboxOverlap(f._viewBBox,view))continue;
        const geom=f.geometry,polys=geom.type==='Polygon'?[geom.coordinates]:geom.type==='MultiPolygon'?geom.coordinates:[];
        for(const poly of polys){
          ctx.beginPath();
          for(const ring of poly){
            if(!ring.length)continue;
            let first=true;
            for(const c of ring){
              const pt=screenPoint(c[1],c[0]);
              if(first){ctx.moveTo(pt.x,pt.y);first=false;}
              else ctx.lineTo(pt.x,pt.y);
            }
            ctx.closePath();
          }
          ctx.fillStyle=lithologyColor(f.properties?.ThematicLithology);
          ctx.globalAlpha=0.32;
          ctx.fill('evenodd');
          ctx.globalAlpha=1;
          ctx.lineWidth=0.6;ctx.strokeStyle='rgba(18,44,46,0.32)';
          ctx.stroke();
        }
      }
    }
    if(state.contacts||state.faults){
      for(const f of state.lineFeatures){
        if(!bboxOverlap(f._viewBBox,view))continue;
        const typ=String(f.properties?.Type||'');
        const low=typ.toLowerCase().trim();
        const isContact=low.startsWith('contact')||low==='key bed';
        const isFault=low.includes('fault')||['normal','thrust','reverse','inclined'].includes(low)||low.includes('oblique-slip')||low.includes('strike-slip');
        // Dikes, generic cartographic lines and key beds are not faults.
        if(!isContact&&!isFault)continue;
        if(isFault&&!state.faults)continue;
        if(isContact&&!state.contacts)continue;
        const geom=f.geometry,lines=geom.type==='LineString'?[geom.coordinates]:geom.type==='MultiLineString'?geom.coordinates:[];
        ctx.save();ctx.strokeStyle=isFault?'rgba(119,44,36,0.88)':'rgba(30,53,56,0.50)';
        ctx.lineWidth=isFault?1.9:0.8;
        if(f.properties?.IsConcealed && String(f.properties.IsConcealed).toLowerCase()!=='no')ctx.setLineDash([5,5]);
        for(const line of lines){
          if(!line.length)continue;
          ctx.beginPath();let first=true;
          for(const c of line){
            const pt=screenPoint(c[1],c[0]);
            if(first){ctx.moveTo(pt.x,pt.y);first=false;}
            else ctx.lineTo(pt.x,pt.y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
  function geoPointInsideRing(lon,lat,ring){
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const a=ring[i],b=ring[j];
      const cross=(a[1]>lat)!==(b[1]>lat);
      if(cross && lon<(b[0]-a[0])*(lat-a[1])/(b[1]-a[1])+a[0])inside=!inside;
    }
    return inside;
  }
  function geologyUnitAt(lat,lon){
    if(!state.geology || state.zoom<10.5)return null;
    for(let i=state.unitFeatures.length-1;i>=0;i--){
      const f=state.unitFeatures[i],b=f._viewBBox;
      if(lon<b[0]||lon>b[2]||lat<b[1]||lat>b[3])continue;
      const geom=f.geometry,polys=geom.type==='Polygon'?[geom.coordinates]:geom.type==='MultiPolygon'?geom.coordinates:[];
      for(const poly of polys){
        if(!poly.length||!geoPointInsideRing(lon,lat,poly[0]))continue;
        if(poly.slice(1).some(r=>geoPointInsideRing(lon,lat,r)))continue;
        return {...f,_tap:{lat,lon}};
      }
    }
    return null;
  }
  function drawAccuracy(){if(!state.fix)return;const p=screenPoint(state.fix.lat,state.fix.lon);const pxPerM=pxNorm()/Math.max(1,40075017*Math.cos(state.fix.lat*Math.PI/180));const rad=clamp(state.fix.accuracy*pxPerM,4,3000);
    ctx.save();ctx.beginPath();ctx.arc(p.x,p.y,rad,0,Math.PI*2);ctx.fillStyle='rgba(17,108,178,.10)';ctx.strokeStyle='rgba(15,81,151,.50)';ctx.lineWidth=1.2;ctx.fill();ctx.stroke();ctx.restore();pin(state.fix.lat,state.fix.lon,{radius:8,color:'#0e79d5'});
  }
  function drawRings(){// Home and saved spots do not authorize access to nearby land.
    pin(state.home.lat,state.home.lon,{radius:6,color:'#384f46'});
    for(const m of state.saved)pin(m.lat,m.lon,{radius:6,color:'#c3a24b',label:state.zoom>=14?m.name:undefined});
  }
  function drawScale(){const center=projection(state.lat,state.lon);const mpixel=40075017*Math.cos(state.lat*Math.PI/180)/pxNorm();const distance=100*mpixel;const rounded=distance>=1000?Math.round(distance/500)*500:distance>=100?Math.round(distance/100)*100:Math.max(1,Math.round(distance/10)*10);$('scale').textContent=`100 px ≈ ${mfmt(rounded)}`;
    $('coords').textContent=`${fmt(state.lat)}°, ${fmt(state.lon)}° · z${state.zoom.toFixed(1)}`;
  }
  function draw(){state.renderQueued=false;if(!state.width||!state.height)return;ctx.setTransform(state.dpr,0,0,state.dpr,0,0);drawTiles();if(!window.SeraphGeoR19Terrain?.getState().verified)drawRelief();window.SeraphGeoR19Terrain?.render(ctx,{state});window.SeraphGeoLaptopFineTerrain?.render(ctx,{state});window.SeraphGeoR19Lidar?.render(ctx,{state});window.SeraphGeoR19SMA?.render(ctx,{state,screenPoint,visibleBBox});drawGeoLayers();window.SeraphGeoR143LandStatus?.render(ctx,{state,screenPoint,visibleBBox});window.SeraphGeoR143Hydro?.render(ctx,{state,screenPoint,visibleBBox});window.SeraphGeoLaptopHeatmap?.render(ctx,{state,screenPoint,visibleBBox});window.SeraphGeoLaptopClaimResearch?.render(ctx,{state,screenPoint,visibleBBox});window.SeraphGeoLaptopSourceIntelligence?.render(ctx,{state,screenPoint,visibleBBox});window.SeraphGeoR19Access?.render(ctx,{state,screenPoint,visibleBBox});drawBuildings();if(state.zones)renderZones();drawOfficial();window.SeraphGeoFossils?.render?.(ctx,{state,screenPoint});if(state.stops){for(const f of state.features)if(f.geometry?.type==='Point'&&(!window.SeraphGeoMineralDock||window.SeraphGeoMineralDock.matchesAtlas(f))){const [lon,lat]=f.geometry.coordinates;pin(lat,lon,{label:state.zoom>=12?(window.SeraphGeoMineralDock?.hasSelected?.()?'Research ? '+String(f.properties?.id||''):f.properties?.id):undefined,
    color:window.SeraphGeoMineralDock?.hasSelected?.()?'#956bd4':'#173c39',
    radius:window.SeraphGeoMineralDock?.hasSelected?.()?9:7});}}drawRings();drawAccuracy();drawScale();}
  function distanceMeters(a,b){const R=6371000,phi1=a.lat*Math.PI/180,phi2=b.lat*Math.PI/180,dphi=(b.lat-a.lat)*Math.PI/180,dl=(b.lon-a.lon)*Math.PI/180;const h=Math.sin(dphi/2)**2+Math.cos(phi1)*Math.cos(phi2)*Math.sin(dl/2)**2;return 2*R*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}
  function closestAt(x,y){let best=null,bd=28;const f=state.features.filter(f=>f.geometry?.type==='Point'&&(!window.SeraphGeoMineralDock||window.SeraphGeoMineralDock.matchesAtlas(f)));if(state.stops)for(const item of f){const [lon,lat]=item.geometry.coordinates;const s=screenPoint(lat,lon);const d=Math.hypot(s.x-x,s.y-y);if(d<bd){bd=d;best={kind:'site',item};}}
    for(const m of state.saved){const s=screenPoint(m.lat,m.lon);const d=Math.hypot(s.x-x,s.y-y);if(d<bd){bd=d;best={kind:'saved',item:m};}}
    if(state.milo)for(const item of state.miloFeatures){if(item.geometry?.type!=='Point')continue;const [lon,lat]=item.geometry.coordinates;const s=screenPoint(lat,lon),d=Math.hypot(s.x-x,s.y-y);if(d<bd){bd=d;best={kind:'milo',item};}}
    if(state.milo && state.zoom<13)for(const c of state.miloClusters){if(Math.hypot(c.x-x,c.y-y)<22)return {kind:'cluster',item:c};}
    if(!best && state.geology){
      const p=latLonAt(x,y),f=geologyUnitAt(p.lat,p.lon);
      if(f)best={kind:'unit',item:f};
    }
    return best;
  }
  function makeTag(text){const e=document.createElement('span');e.className='tag';e.textContent=text;return e;}
  function para(parent,text,cls){const e=document.createElement('p');e.textContent=text;if(cls)e.className=cls;parent.append(e);return e;}
  function detailFor(kind,item){closeSheets();const panel=$('detail'),body=$('detailBody');body.replaceChildren();const p=item.properties||{};let name=kind==='site'?p.name:kind==='milo'?(p.SiteName||'Recorded mineral location'):kind==='unit'?(p.MapUnitName||p.CompilationUnitName||'Mapped rock unit'):item.name;
    $('detailTitle').textContent=name;const tags=document.createElement('div');tags.className='tags';
    if(kind==='site'){
      tags.append(makeTag(`Tour ${p.tour} • ${p.id}`),makeTag(`${p.miloRecords5km??'?'} MILO records / 5 km`));body.append(tags);
      para(body,`Expected / candidate materials: ${(p.commonNames||[]).join(', ')}.`);
      para(body,`Scientific labels: ${(p.atlasHypotheses||[]).join(', ')}.`);
      para(body,`Mapped road-centerline distance: ${p.roadDistanceM??'?'} m (${p.nearestRoad||'unnamed'}). Not a walking route.`);
      para(body,p.note||'','warning');
      para(body,'Collection access: NOT VERIFIED. Historical records do not establish mineral abundance or legal collecting permission.');
    }else if(kind==='milo'){
      tags.append(makeTag('DOGAMI public GIS occurrence'));body.append(tags);para(body,`Recorded commodities: ${p.Commodity||'Unspecified'}.`);para(body,`Reference ID: ${p.MILO_ID||'Unavailable'}.`);para(body,'Historical occurrence or prospect only; no access permission or verified exposed specimen.','warning');
      if(window.SeraphGeoMineralFilter){
        const info=window.SeraphGeoMineralFilter.getInfo(p.Commodity);
        const group=window.SeraphGeoMineralFilter.groups.find(g=>g.id===info.primary);
        para(body,'All-mode dot priority: '+(group?.label||'Unclassified')+'. Display heuristic only, not highest measured grade, market value, tonnage or recoverable resource.','subtle');
      }

    }else if(kind==='unit'){
      tags.append(makeTag('DOGAMI OGDC-8 mapped unit'));body.append(tags);
      para(body,'Bedrock / surficial lithology: '+(p.ThematicLithology||'Not recorded')+'.');
      para(body,'Mapped geologic age: '+(p.ThematicAge||'Unspecified')+'.');
      para(body,'Formation: '+(p.ThematicFormation||'Unspecified')+'.');
      para(body,'Source map identifier: '+(p.DataSourceID||'Not recorded')+'.');
      para(body,'Source identification confidence: '+(p.IdentityConfidence||'Not recorded')+'.');
      para(body,'Regional compilation and display-simplified geometry only. Exact unit boundaries, land access and ground samples are NOT confirmed; compare source map and qualified field observations.','warning');
    }else{tags.append(makeTag('Saved locally'));body.append(tags);para(body,'Marked from a GPS observation on this device. Accuracy depends on GPS reception.');}
    if(kind==='milo'&&window.SeraphGeoMineralEvidence)window.SeraphGeoMineralEvidence.render(body,p);
    if(kind==='milo'&&window.SeraphGeoR19Proximity)window.SeraphGeoR19Proximity.render(body,p.MILO_ID);
    let loc;if(kind==='unit')loc=item._tap;else if(kind==='saved')loc={lat:item.lat,lon:item.lon};else{const [lon,lat]=item.geometry.coordinates;loc={lat,lon};}
    para(body,`${fmt(loc.lat)}° N, ${Math.abs(loc.lon).toFixed(5)}° W`);
    if(state.fix)para(body,`Straight-line from your last GPS fix: ${mfmt(distanceMeters(state.fix,loc))}.`);
    const actions=document.createElement('div');actions.className='detailActions';
    const go=document.createElement('button');go.type='button';go.textContent='Directions';go.addEventListener('click',()=>{const url=`https://maps.apple.com/?daddr=${encodeURIComponent(loc.lat+','+loc.lon)}`;window.open(url,'_blank','noopener,noreferrer');});
    const center=document.createElement('button');center.type='button';center.textContent='Center map';center.addEventListener('click',()=>{state.follow=false;setView(loc.lat,loc.lon,Math.max(state.zoom,13));panel.classList.add('hidden');});
    actions.append(go,center);body.append(actions);
    window.SeraphGeoR14FieldGuide?.renderForDetail?.(body,kind,p,item);
    window.SeraphGeoR14Knowledge?.renderForDetail?.(body,kind,p,item);
    window.SeraphGeoR14Directions?.chooseDestination?.(loc.lat,loc.lon,p.SiteName||p.name||kind);
    panel.classList.remove('hidden');}
  function closeSheets(){for(const id of ['drawer','places'])$(id).classList.add('hidden');$('backdrop').classList.add('hidden');$('detail').classList.add('hidden');}
  function sheet(id){closeSheets();const el=$(id);el.classList.remove('hidden');$('backdrop').classList.remove('hidden');const focusable=el.querySelector('button');if(focusable)focusable.focus();}
  function refreshSites(){
    const q=$('siteSearch').value.trim().toLowerCase(),list=$('siteList');
    list.replaceChildren();
    const sites=state.features.filter(f=>f.geometry?.type==='Point'&&(!q||JSON.stringify(f.properties).toLowerCase().includes(q)));
    const matched=q?state.miloCatalog.filter(f=>f.geometry?.type==='Point'&&(!window.SeraphGeoMineralFilter||window.SeraphGeoMineralFilter.matchesFeature(f))&&[f.properties?.SiteName,f.properties?.Commodity,f.properties?.MiningDistrict,f.properties?.DepositType,f.properties?.County,f.properties?.TopoMap24k].some(v=>String(v||'').toLowerCase().includes(q))):[];
    if(!sites.length&&!matched.length){para(list,'No matching sites or MILO-4 records.');return;}
    if(q&&matched.length)para(list,matched.length.toLocaleString()+' DOGAMI historical matches; showing up to 80. No collecting rights are implied.','subtle');
    if(!q&&state.miloCatalog.length)para(list,'Search minerals, deposits and districts across 3,131 MILO-4 records stored offline.','subtle');
    for(const f of sites){
      const p=f.properties,btn=document.createElement('button');btn.type='button';btn.className='siteItem';
      const name=document.createElement('strong');name.textContent=p.id+' - '+p.name;
      const sub=document.createElement('small');sub.textContent=(p.commonNames||[]).join(' - ');
      btn.append(name,sub);btn.addEventListener('click',()=>{const [lon,lat]=f.geometry.coordinates;state.follow=false;setView(lat,lon,Math.max(state.zoom,12.5));detailFor('site',f);});list.append(btn);
    }
    for(const f of matched.slice(0,80)){
      const p=f.properties||{},btn=document.createElement('button');btn.type='button';btn.className='siteItem';
      const name=document.createElement('strong');name.textContent=(p.SiteName||'Unnamed mineral record')+' - '+(p.County||'');
      const sub=document.createElement('small');sub.textContent=[p.Commodity,p.DepositType,p.MILO_ID].filter(Boolean).join(' - ');
      btn.append(name,sub);btn.addEventListener('click',()=>{const [lon,lat]=f.geometry.coordinates;state.follow=false;setView(lat,lon,Math.max(state.zoom,13.3));detailFor('milo',f);});list.append(btn);
    }
  }
  function updateSaved(){const persisted=safeWrite('sg-saved-r1',state.saved);$('savedCount').textContent=`${state.saved.length} saved spot${state.saved.length!==1?'s':''}`;queueDraw();return persisted;}
  function actionableFix(action){
    const f=state.fix;
    if(!f){toast('Start GPS and wait for a location fix before '+action+'.',6);return null;}
    const age=Date.now()-f.at;
    if(!Number.isFinite(age)||age< -5000||age>MAX_FIX_AGE_MS){toast('GPS fix is stale. Wait for a fresh position before '+action+'.',7);return null;}
    if(!Number.isFinite(f.accuracy)||f.accuracy<=0||f.accuracy>MAX_SAVE_ACCURACY_M){toast('GPS accuracy too low (need within 100 m). Wait for a better fix.',7);return null;}
    return f;
  }
  function setHomeFromGPS(){const f=actionableFix('setting home');if(!f)return;const home={lat:f.lat,lon:f.lon};
    const persisted=safeWrite('sg-home-r2',home);state.home=home;state.homeIsPersonal=true;
    toast(persisted?'Home base saved on this phone.':'Home base is session-only: local storage is unavailable.',7);queueDraw();}
  function resetHome(){
    // A reset marker also overrides a baked-in private preset on later reloads.
    const persisted=safeWrite('sg-home-r2',{resetToCity:true});state.home={...DEFAULT_HOME};state.homeIsPersonal=false;
    toast(persisted?'Home base reset and saved as central Grants Pass.':'Home reset only for this session; old saved home may return. Clear site data to erase it.',9);queueDraw();}
  function copyGPS(){const f=actionableFix('copying coordinates');if(!f)return;const coords=`${fmt(f.lat)}, ${fmt(f.lon)}`;
    if(navigator.clipboard?.writeText){navigator.clipboard.writeText(coords).then(()=>toast('Coordinates copied.')).catch(()=>toast('Clipboard unavailable. GPS: '+coords,8));}
    else toast('Clipboard unavailable. GPS: '+coords,8);}
  function exportSpots(){if(!state.saved.length){toast('No saved spots to export. Mark a location first.');return;}const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));const data=['<?xml version="1.0" encoding="UTF-8"?>','<gpx version="1.1" creator="Seraph Geo" xmlns="http://www.topografix.com/GPX/1/1">',...state.saved.filter(validPoint).map(v=>`<wpt lat="${v.lat}" lon="${v.lon}"><name>${xml(v.name||'Field spot')}</name>${v.time?`<time>${xml(v.time)}</time>`:''}</wpt>`),'</gpx>'].join('\n');const blob=new Blob([data],{type:'application/gpx+xml'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SeraphGeo-field-spots.gpx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('GPX export prepared. Save the file to Files or another private location.');}
  function markSpot(){const f=actionableFix('marking a spot');if(!f)return;if(state.saved.length>=100){toast('100 saved spots reached. Remove some first.');return;}
    const observed=new Date(f.at),n=state.saved.length;
    state.saved.push({lat:f.lat,lon:f.lon,accuracy:f.accuracy,time:observed.toISOString(),savedAt:new Date().toISOString(),name:`Spot ${n+1} - ${observed.toLocaleDateString()}`});
    const persisted=updateSaved();toast(persisted?'GPS spot saved on this phone.':'Spot is session-only (storage unavailable). Export GPX before closing.',8);}
  function gpsError(err){const msg=err.code===1?'Location permission denied. Enable Location Services for Safari and try again.':err.code===2?'GPS position unavailable. Try with a clearer sky view.':'GPS request timed out. Retry outdoors.';status(msg);if(err.code===1)stopGPS();toast(msg,6);}
  function onFix(pos){const c=pos.coords;if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude))return;state.fix={lat:c.latitude,lon:c.longitude,accuracy:Number.isFinite(c.accuracy)?c.accuracy:null,at:Number.isFinite(pos.timestamp)?pos.timestamp:Date.now()};state.gpsWanted=true;
    $('gpsBtn').setAttribute('aria-pressed','true');$('gpsLabel').textContent='Follow me';status(`GPS active · ±${Math.round(c.accuracy||0)} m`);if(state.follow)setView(c.latitude,c.longitude,Math.max(state.zoom,14.3));queueDraw();}
  function startGPS(){if(!window.isSecureContext){toast('GPS requires HTTPS. Install from a secure website; local file links cannot provide live location.',8);status('GPS needs HTTPS');return;}
    if(!navigator.geolocation){toast('Geolocation is not available in this browser.');return;}
    if(state.gpsWatch!==null){state.follow=true;if(state.fix)setView(state.fix.lat,state.fix.lon,Math.max(state.zoom,14.3));status(state.fix?`GPS following · ±${Math.round(state.fix.accuracy)} m`:'Finding GPS…');return;}
    state.gpsWanted=true;state.follow=true;status('Requesting location permission…');
    try{state.gpsWatch=navigator.geolocation.watchPosition(onFix,gpsError,{enableHighAccuracy:true,timeout:15000,maximumAge:5000});}catch(e){state.gpsWatch=null;state.gpsWanted=false;toast('Cannot start location: '+e.message);}
  }
  function stopGPS(){if(state.gpsWatch!==null&&navigator.geolocation){navigator.geolocation.clearWatch(state.gpsWatch);state.gpsWatch=null;}state.gpsWanted=false;state.follow=false;state.fix=null;$('gpsLabel').textContent='Find me';$('gpsBtn').setAttribute('aria-pressed','false');status('GPS off · Location not saved');queueDraw();}
  function refreshGPSOnVisible(){if(document.hidden&&state.gpsWatch!==null){navigator.geolocation.clearWatch(state.gpsWatch);state.gpsWatch=null;status('GPS paused in background');}else if(!document.hidden&&state.gpsWanted&&state.gpsWatch===null){startGPS();}}
  let fetchTimer=0;
  function queueMilo(){if(!state.milo)return;clearTimeout(fetchTimer);fetchTimer=setTimeout(loadMilo,650);}
  function loadMilo(){
    if(!state.milo)return;
    if(!state.miloCatalog.length){
      $('miloStatus').textContent='Official offline mineral archive is loading or unavailable.';
      state.miloFeatures=[];queueDraw();return;
    }
    const filter=window.SeraphGeoMineralFilter;
    const eligible=filter?state.miloCatalog.filter(f=>filter.matchesFeature(f)):state.miloCatalog;
    filter?.setCounts(eligible.length,state.miloCatalog.length);
    if(state.zoom<9){
      $('miloStatus').textContent=eligible.length.toLocaleString()+' historical mineral records match the selected filter; zoom to level 9+ for dots.';
      state.miloFeatures=[];queueDraw();return;
    }
    state.miloFeatures=eligible;
    $('miloStatus').textContent=eligible.length.toLocaleString()+' of '+state.miloCatalog.length.toLocaleString()+' DOGAMI historical locations match. Colors indicate source-reported commodity priority, NOT deposit value or concentration.';
    queueDraw();
  }
  function onPointers(){let v=[...state.pointers.values()];if(v.length===2){const dx=v[0].x-v[1].x,dy=v[0].y-v[1].y;return {distance:Math.max(1,Math.hypot(dx,dy)),x:(v[0].x+v[1].x)/2,y:(v[0].y+v[1].y)/2};}return null;}
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;canvas.setPointerCapture(e.pointerId);state.pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY,prevX:e.offsetX,prevY:e.offsetY,down:Date.now()});if(state.pointers.size===1){state.dragDistance=0;state.lastTap={x:e.offsetX,y:e.offsetY,time:Date.now()};}state.pinch=onPointers();});
  canvas.addEventListener('pointermove',e=>{if(!state.pointers.has(e.pointerId))return;const p=state.pointers.get(e.pointerId);const ox=p.x,oy=p.y;p.x=e.offsetX;p.y=e.offsetY;state.dragDistance+=Math.hypot(p.x-ox,p.y-oy);
    if(state.pointers.size===1){const dx=p.x-ox,dy=p.y-oy;if(Math.hypot(dx,dy)>0)pan(dx,dy);}
    else if(state.pointers.size===2){const now=onPointers(),old=state.pinch;if(old){pan(now.x-old.x,now.y-old.y);zoomAt(Math.log2(now.distance/old.distance),now.x,now.y);}state.pinch=now;}});
  function releasePointer(e){if(!state.pointers.has(e.pointerId))return;const was=state.pointers.size;state.pointers.delete(e.pointerId);if(was===1&&state.dragDistance<10&&state.lastTap&&Date.now()-state.lastTap.time<500){const hit=closestAt(e.offsetX,e.offsetY);if(hit?.kind==='cluster'){setView(hit.item.lat,hit.item.lon,Math.min(14.5,state.zoom+1.1));toast('Zoomed into '+hit.item.count+' historical records.');}else if(hit)detailFor(hit.kind,hit.item);else $('detail').classList.add('hidden');}
    state.pinch=onPointers();}
  canvas.addEventListener('pointerup',releasePointer);canvas.addEventListener('pointercancel',releasePointer);
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(e.deltaY===0)return;const delta=e.deltaMode===1?e.deltaY*17:e.deltaMode===2?e.deltaY*90:e.deltaY;const amount=Math.min(.18,Math.max(.025,Math.abs(delta)*.0018));zoomAt(delta<0?amount:-amount,e.offsetX,e.offsetY);},{passive:false});
  canvas.addEventListener('dblclick',e=>zoomAt(.48,e.offsetX,e.offsetY));
  $('zoomIn').addEventListener('click',()=>zoomAt(.32));$('zoomOut').addEventListener('click',()=>zoomAt(-.32));
  $('homeBtn').addEventListener('click',()=>{state.follow=false;setView(state.home.lat,state.home.lon,14);});
  $('gpsBtn').addEventListener('click',startGPS);$('stopGpsBtn').addEventListener('click',()=>{stopGPS();closeSheets();});
  $('setHomeBtn').addEventListener('click',setHomeFromGPS);
  $('resetHomeBtn').addEventListener('click',resetHome);
  $('copyGpsBtn').addEventListener('click',copyGPS);
  $('exportSpotsBtn').addEventListener('click',exportSpots);
  $('markBtn').addEventListener('click',markSpot);$('layersBtn').addEventListener('click',()=>sheet('drawer'));
  $('placesBtn').addEventListener('click',()=>sheet('places'));
  for(const [btn,id] of [['closeDrawer','drawer'],['closePlaces','places']])$(btn).addEventListener('click',closeSheets);
  $('closeDetail').addEventListener('click',()=>{$('detail').classList.add('hidden');});$('backdrop').addEventListener('click',closeSheets);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheets();});
  $('reliefToggle').checked=state.relief;$('reliefToggle').addEventListener('change',e=>{state.relief=e.target.checked;menuPrefs();queueDraw();});
  $('buildingsToggle').checked=state.buildings;
  $('buildingsToggle').addEventListener('change',e=>{state.buildings=!!e.target.checked;menuPrefs();queueDraw();});
  $('baseSelect').value=state.base;$('grayToggle').checked=state.gray;$('zonesToggle').checked=state.zones;$('stopsToggle').checked=state.stops;$('geologyToggle').checked=state.geology;$('contactsToggle').checked=state.contacts;
  $('baseSelect').addEventListener('change',e=>{
    const requested=e.target.value;
    if(!['topo-saved','topo','street','aerial'].includes(requested)||(!tilesAllowed&&requested!=='topo-saved')){
      state.base='topo-saved';e.target.value=state.base;
      for(const id of ['deskBasemap','r143Base']){const n=$(id);if(n)n.value=state.base;}
      toast('Online basemaps require session opt-in. Saved offline topography retained.');
    }else state.base=requested;
    menuPrefs();queueDraw();
  });
  for(const [id,key] of [['grayToggle','gray'],['stopsToggle','stops'],['zonesToggle','zones'],['geologyToggle','geology'],['contactsToggle','contacts']])$(id).addEventListener('change',e=>{state[key]=e.target.checked;menuPrefs();queueDraw();});
  $('miloToggle').addEventListener('change',e=>{state.milo=e.target.checked;menuPrefs();if(!state.milo){state.miloAbort?.abort();state.miloFeatures=[];$('miloStatus').textContent='DOGAMI layer is off.';queueDraw();}else loadMilo();});
  window.addEventListener('seraph-geo-mineral-filter-change',()=>{if(state.milo)loadMilo();refreshSites();queueDraw();});
  window.addEventListener('seraph-geo-open-milo-id',e=>{const id=e.detail?.milo_id;if(!id)return;const feature=state.miloCatalog.find(f=>f.properties?.MILO_ID===id);if(feature)detailFor('milo',feature);});
  $('siteSearch').addEventListener('input',refreshSites);
  $('regionBtn').addEventListener('click',()=>{state.follow=false;setView(42.35,-123.32,9.2);closeSheets();});
  $('clearSavedBtn').addEventListener('click',()=>{if(!state.saved.length)return;if(!window.confirm('Delete all locally saved field spots?'))return;const previous=state.saved;state.saved=[];if(updateSaved()){toast('Saved spots cleared.');}else{state.saved=previous;updateSaved();toast('Unable to erase stored spots. Nothing deleted; clear site data from browser settings.',9);}});
  $('sourceBtn').addEventListener('click',()=>{window.open('./DATA_LICENSES.md','_blank','noopener,noreferrer');});
  $('installBtn').addEventListener('click',()=>{toast('On iPhone: open the HTTPS site in Safari → Share → Add to Home Screen → Open as Web App → Add. Location needs HTTPS and your permission.',10);closeSheets();});
  window.addEventListener('online',()=>{state.online=true;for(const [key,tile] of state.tileImages){if(tile.state==='error')state.tileImages.delete(key);}status(state.fix?'GPS active · Internet restored':'Online · Map data available');if(state.milo)loadMilo();queueDraw();});
  window.addEventListener('offline',()=>{state.online=false;status('Offline · showing cached tiles and atlas');queueDraw();});
  document.addEventListener('visibilitychange',refreshGPSOnVisible);
  window.addEventListener('seraph-geo-r19-refresh',queueDraw);
  window.addEventListener('resize',resize);
  async function init(){resize();updateSaved();status(navigator.onLine?'Field map ready · GPS off':'Offline · Atlas ready, tiles may be incomplete');loadRelief();loadBuildingManifest();
    try{const r=await fetch('./data/atlas.geojson');if(!r.ok)throw Error('HTTP '+r.status);const j=await r.json();if(!Array.isArray(j.features))throw Error('Invalid data');state.features=j.features;$('placesCount').textContent=state.features.filter(f=>f.geometry?.type==='Point').length;refreshSites();queueDraw();}
    catch(e){toast('Atlas site data unavailable: '+e.message,8);status('Atlas data could not load');}
    try{
      const r=await fetch(MILO_OFFLINE);
      if(!r.ok)throw Error('HTTP '+r.status);
      const j=await r.json();
      if(j.type!=='FeatureCollection'||!Array.isArray(j.features)||j.features.length!==3131)throw Error('MILO-4 record count differs from verified snapshot');
      if(!j.features.every(f=>f.geometry?.type==='Point'&&f.geometry.coordinates?.length===2&&f.geometry.coordinates.every(Number.isFinite)))throw Error('Invalid official point geometry');
      state.miloCatalog=j.features;
      const curated=state.features.filter(f=>f.geometry?.type==='Point').length;
      $('placesCount').textContent=(curated+state.miloCatalog.length).toLocaleString();
      $('miloStatus').textContent='3,131 official historical records stored offline. Toggle to display; location accuracy varies.';
      window.SeraphGeoMineralFilter?.setCounts(state.miloCatalog.length,state.miloCatalog.length);
      refreshSites();if(state.milo)loadMilo();
    }catch(e){$('miloStatus').textContent='Local DOGAMI archive unavailable: '+e.message+'; core atlas still works.';}
    try{
      const responses=await Promise.all([fetch(BEDROCK_OFFLINE),fetch(CONTACTS_OFFLINE)]);
      if(!responses.every(r=>r.ok))throw Error('HTTP geology file unavailable');
      const [a,b]=await Promise.all(responses.map(r=>r.json()));
      if(a.type!=='FeatureCollection'||!Array.isArray(a.features)||a.features.length!==11013)throw Error('Geologic units differ from verified source snapshot');
      if(b.type!=='FeatureCollection'||!Array.isArray(b.features)||b.features.length!==33222)throw Error('Geologic lines differ from verified source snapshot');
      state.unitFeatures=a.features.map(f=>({...f,_viewBBox:geographicBounds(f.geometry)}));
      state.lineFeatures=b.features.map(f=>({...f,_viewBBox:geographicBounds(f.geometry)}));
      $('geologyStatus').textContent='11,013 DOGAMI mapped unit features and 33,222 contact/fault features clipped to Josephine and Jackson counties. Display-simplified; source-map scale varies, not parcel-level geology or access authorization.';
      queueDraw();
    }catch(e){$('geologyStatus').textContent='Geology overlays unavailable: '+e.message+'; mineral map still works.';}
    if('serviceWorker' in navigator && window.isSecureContext){navigator.serviceWorker.register('./service-worker.js',{scope:'./'}).catch(()=>{});}
  }
  $('miloToggle').checked=state.milo;
  $('miloToggle').dispatchEvent(new Event('change',{bubbles:true}));
  init();
  window.SeraphGeoTest={getBuildingDebug:()=>({enabled:state.buildings,manifest:!!buildingManifest,loadedTiles:buildingTiles.size,pending:pendingBuildingTiles.size,failed:failedBuildingTiles.size,loadedFeatures:[...buildingTiles.values()].reduce((s,v)=>s+v.length,0)}),getTileDebug:()=>({tilesAllowed,base:state.base,queue:state.renderQueued,width:state.width,height:state.height,tiles:[...state.tileImages.entries()].slice(0,4).map(([k,v])=>[k,v.state])}),projection,inverse,getMinContentZoom:contentMinZoom,getContentBounds:()=>[...SOURCE_CONTENT_BOUNDS],setOnlineTiles:enabled=>{
      tilesAllowed=!!enabled;
      const choice=tilesAllowed?'on':'off';
      tileConsentDiagnostics.lastRequested=choice;
      tileConsentDiagnostics.warning='';
      tileConsentDiagnostics.persisted=false;
      // Stored preferences are diagnostic only: no saved "on" value can
      // authorize an external request after a new page load.
      try{
        localStorage.setItem(TILE_PREF_KEY,choice);
        if(localStorage.getItem(TILE_PREF_KEY)!==choice)throw Error('External tile setting readback mismatch');
        tileConsentDiagnostics.persisted=true;
      }catch(e){
        tileConsentDiagnostics.warning='External tile preference could not be verified in saved storage; external tiles are '+(tilesAllowed?'ON only in this page':'OFF now and will start OFF on reload')+'.';
        toast(tileConsentDiagnostics.warning,10);
        status(tileConsentDiagnostics.warning);
      }
      try{
        sessionStorage.setItem(TILE_SESSION_KEY,choice);
        if(sessionStorage.getItem(TILE_SESSION_KEY)!==choice)throw Error('Session tile setting readback mismatch');
      }catch(e){
        // Session storage can never authorize startup tile requests.
        tileConsentDiagnostics.warning+=(tileConsentDiagnostics.warning?' ':'')+'Session storage could not be verified; the next page load will start OFF.';
        toast(tileConsentDiagnostics.warning,10);
      }
      if(!tilesAllowed){
        state.tileImages.clear();
        // An OFF decision always restores the saved offline background, no
        // matter which panel issued the command.
        if(['aerial','topo','street'].includes(state.base)){
          state.base='topo-saved';
          const e=$('baseSelect');if(e)e.value='topo-saved';
          const desk=$('deskBasemap');if(desk)desk.value='topo-saved';
          const mixer=$('r143Base');if(mixer)mixer.value='topo-saved';
          menuPrefs();
        }
        // Restore hillshade if no terrain was showing; preserve an explicit
        // slope-coloring choice as a separate offline terrain selection.
        const terrain=$('r19TerrainMode');
        if(terrain?.value==='none'){
          terrain.value='hillshade';
          terrain.dispatchEvent(new Event('change',{bubbles:true}));
          const deskTerrain=$('deskTerrain');if(deskTerrain)deskTerrain.value='hillshade';
        }
      }
      for(const id of ['deskConsent','r5ExplorerOnlineTiles']){
        const e=$(id);if(e)e.checked=tilesAllowed;
      }
      window.dispatchEvent(new CustomEvent('seraph-geo-r143-tiles-change',{detail:{enabled:tilesAllowed}}));
      queueDraw();return tilesAllowed;},
    getOnlineTiles:()=>tilesAllowed,getState:()=>({miloEnabled:state.milo,miloCount:state.miloFeatures.length,geologicUnits:state.unitFeatures.length,geologicContacts:state.lineFeatures.length,lat:state.lat,lon:state.lon,zoom:state.zoom,points:state.features.filter(f=>f.geometry.type==='Point').length,zones:state.features.filter(f=>f.geometry.type==='Polygon').length,gps:!!state.fix,follow:state.follow,markers:state.saved.length,homePersonal:state.homeIsPersonal,homeLat:state.home.lat,homeLon:state.home.lon,base:state.base,contacts:state.contacts,faults:state.faults,reliefEnabled:state.relief,reliefVerified:relief.verified,reliefError:relief.error,reliefBounds:relief.bounds}),setView,zoomAt,requestDraw:queueDraw,
    setGeoLineVisible:(which,enabled)=>{
      if(!['faults','contacts'].includes(which))return false;
      state[which]=!!enabled;menuPrefs();queueDraw();return true;
    }};
  window.SeraphGeoMapAPI=window.SeraphGeoTest;
  window.SeraphGeoTileConsent={getState:()=>({allowed:tilesAllowed,...tileConsentDiagnostics})};
})();
