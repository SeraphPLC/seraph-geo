'use strict';
/* Seraph Geo R14: user-imported GPX routes + selected-target map bearing.
 * No Google Maps tiles/API copying. Google directions open ON CLICK only.
 * Imported GPX coordinates remain local, never transmitted automatically.
 * GPX routes are NOT verified drivable/public-access/legal-use directions.
 */
(()=>{
 const $=id=>document.getElementById(id);
 const KEY='seraph-geo-r14-local-gpx-route-v1';
 const E=(tag,text,cls)=>{const v=document.createElement(tag);if(text!==undefined)v.textContent=text;if(cls)v.className=cls;return v;};
 let route=[],routeName='',target=null,draws=0,errors=[],ready=false,last='',saved=false;
 const MAX_BYTES=2*1024*1024,MAX_POINTS=10000,MAX_STORED=2200;
 function valid(lat,lon){return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180;}
 function inRegion(lat,lon){return valid(lat,lon)&&lat>=40.5&&lat<=46.5&&lon>=-127.5&&lon<=-115;}
 function status(s){const x=$('r14RouteStatus');if(x)x.textContent=s;}
 function project(lat,lon,s,w,h){
  const A=window.SeraphGeoTest?.projection;
  if(!A)return null;
  const c=A(s.lat,s.lon),p=A(lat,lon),scale=256*Math.pow(2,s.zoom);
  let dx=p.x-c.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  return{x:w/2+dx*scale,y:h/2+(p.y-c.y)*scale};
 }
 function bearing(a,b){
  const p=a.lat*Math.PI/180,q=b.lat*Math.PI/180,d=(b.lon-a.lon)*Math.PI/180;
  return (Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d))*180/Math.PI+360)%360;
 }
 function meters(a,b){
  const dx=(b.lon-a.lon)*Math.cos((a.lat+b.lat)*Math.PI/360);
  const dy=b.lat-a.lat;
  return Math.hypot(dx,dy)*111195;
 }
 function chooseDestination(lat,lon,name='Selected map location'){
  lat=Number(lat);lon=Number(lon);
  if(!inRegion(lat,lon)){status('Destination coordinates unavailable or outside locally mapped region.');return false;}
  target={lat,lon,name:String(name||'Selected map point').slice(0,120)};
  const input=$('r14RouteTarget');if(input)input.textContent=target.name+' · '+lat.toFixed(5)+', '+lon.toFixed(5);
  status('Selected target stored locally. A line on the map is straight-line orientation only, NOT a safe driving, walking, or legal-access route.');
  draw(true);return true;
 }
 function googleUrl(lat,lon,mode='driving'){
  if(!valid(lat,lon))return null;
  return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(lat.toFixed(7)+','+lon.toFixed(7))+
   '&travelmode='+encodeURIComponent(mode==='walking'?'walking':'driving');
 }
 function openGoogleMaps(lat,lon,mode='driving'){
  const url=googleUrl(Number(lat),Number(lon),mode);if(!url)return false;
  // Opens only from an explicit user button/click, not on page load, and does
  // NOT transmit actual current GPS origin from Seraph Geo.
  window.open(url,'_blank','noopener,noreferrer');return true;
 }
 function parseGPX(input){
  if(typeof input!=='string'||input.length>MAX_BYTES)throw Error('GPX file over 2MB or invalid');
  if(/<!DOCTYPE|<!ENTITY|<script\b/i.test(input))throw Error('Unsafe GPX entity/script declaration');
  const doc=new DOMParser().parseFromString(input,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('Invalid GPX XML');
  const root=doc.documentElement;if(!root||root.localName!=='gpx')throw Error('Not a GPX document');
  const pts=[...doc.getElementsByTagName('*')].filter(el=>['trkpt','rtept','wpt'].includes(el.localName)&&
      (!el.parentElement||el.localName!=='wpt'||el.parentElement.localName==='gpx'));
  if(pts.length<2||pts.length>MAX_POINTS)throw Error('GPX must contain 2–10,000 route/track points');
  const out=[];
  for(const pt of pts){
   const lat=Number(pt.getAttribute('lat')),lon=Number(pt.getAttribute('lon'));
   if(!inRegion(lat,lon))throw Error('GPX coordinate outside source coverage; no navigation shown');
   out.push({lat,lon});
  }
  // File origin/name is not transmitted externally. Keep simple safe text.
  const title=[...doc.getElementsByTagName('*')].find(el=>el.localName==='name');
  return{name:String(title?.textContent||'Imported GPX route').slice(0,90),points:out};
 }
 function store(){
  try{
   if(route.length>MAX_STORED){saved=false;status('Route visible now. It has >2,200 points; for storage safety, reimport this original GPX next session.');return false;}
   localStorage.setItem(KEY,JSON.stringify({route,routeName}));
   saved=true;return true;
  }catch(e){errors.push(String(e));status('Device storage unavailable; route visible for this session only.');return false;}
 }
 function importText(xml){
  const data=parseGPX(xml);route=data.points;routeName=data.name;store();draw(true);
  status('Imported '+route.length.toLocaleString()+' GPX points from '+routeName+'; source track is NOT a verified road or permission to pass.');
  return route.length;
 }
 function exportGPX(){
  if(!target&&!route.length)return false;
  const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
  const points=route.length?route:target?[target]:[];
  const line=['<?xml version="1.0" encoding="UTF-8"?>',
   '<gpx version="1.1" creator="Seraph Geo offline preview" xmlns="http://www.topografix.com/GPX/1/1">',
   '<metadata><name>Seraph Geo user route / reference point — not verified navigation</name></metadata>'];
  if(route.length){
   line.push('<trk><name>'+esc(routeName||'Imported track')+'</name><trkseg>');
   for(const p of points)line.push('<trkpt lat="'+p.lat.toFixed(7)+'" lon="'+p.lon.toFixed(7)+'"/>');
   line.push('</trkseg></trk>');
  }else{
   line.push('<wpt lat="'+target.lat.toFixed(7)+'" lon="'+target.lon.toFixed(7)+'"><name>'+esc(target.name)+'</name></wpt>');
  }
  line.push('</gpx>');
  const url=URL.createObjectURL(new Blob([line.join('\n')],{type:'application/gpx+xml;charset=utf-8'}));
  const a=E('a');a.href=url;a.download='SeraphGeo_User_Reference_Route.gpx';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);return true;
 }
 function clear(){
  route=[];routeName='';target=null;saved=false;
  try{localStorage.removeItem(KEY);}catch{}
  const inp=$('r14RouteTarget');if(inp)inp.textContent='No target selected';
  status('Only the imported route or map target was cleared. Base maps and research layers remain intact.');
  draw(true);
 }
 function draw(force=false){
  const map=$('map'),cv=$('r14RouteCanvas'),base=$('app'),view=window.SeraphGeoTest?.getState?.();
  if(!map||!cv||!base||!view)return;
  const mr=map.getBoundingClientRect(),br=base.getBoundingClientRect(),w=mr.width,h=mr.height;
  const signature=[view.lat.toFixed(5),view.lon.toFixed(5),view.zoom.toFixed(4),w,h,route.length,target?.lat,target?.lon].join('|');
  if(!force&&last===signature)return;last=signature;
  cv.style.left=(mr.left-br.left)+'px';cv.style.top=(mr.top-br.top)+'px';
  cv.style.width=w+'px';cv.style.height=h+'px';
  const dpr=Math.min(2,window.devicePixelRatio||1),cw=Math.round(w*dpr),ch=Math.round(h*dpr);
  if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch;}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(route.length>=2){
   ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
   const drawLine=(color,width,dash=[])=>{
    ctx.beginPath();let lastX=null;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
    for(const p of route){
     const q=project(p.lat,p.lon,view,w,h);if(!q)continue;
     if(lastX===null||Math.abs(q.x-lastX)>w*.75)ctx.moveTo(q.x,q.y);
     else ctx.lineTo(q.x,q.y);
     lastX=q.x;
    }ctx.stroke();
   };
   drawLine('rgba(0,21,49,.95)',7);drawLine('#7ceef4',3);ctx.restore();
  }
  if(target){
   const p=project(target.lat,target.lon,view,w,h);
   if(p){ctx.save();ctx.strokeStyle='#05242b';ctx.lineWidth=7;ctx.beginPath();
    ctx.moveTo(p.x-14,p.y);ctx.lineTo(p.x+14,p.y);ctx.moveTo(p.x,p.y-14);ctx.lineTo(p.x,p.y+14);ctx.stroke();
    ctx.strokeStyle='#e7f8fb';ctx.lineWidth=3;ctx.stroke();
    ctx.restore();}
  }draws++;
 }
 function build(){
  const app=$('app'),panel=$('deskTabRoutes')||$('deskTabExplore')||$('desktopWorkbench');
  if(!app||!panel)return;
  const canvas=E('canvas',undefined,'r14RouteCanvas');canvas.id='r14RouteCanvas';canvas.setAttribute('aria-hidden','true');app.append(canvas);
  const box=E('section',undefined,'r14RoutePanel');box.id='r14RoutePanel';
  box.append(E('h3','Routes · Offline GPX + Google Maps'));
  box.append(E('p','Import a GPX track into the Seraph Geo map. A downloaded track is not proof a road or trail is legally accessible, open, passable or safe. Google Maps is optional online navigation.','r14Subtle'));
  const dest=E('p','No target selected','r14RouteTarget');dest.id='r14RouteTarget';box.append(dest);
  const file=E('input');file.type='file';file.accept='.gpx,application/gpx+xml,text/xml,application/xml';
  file.id='r14ImportGPX';file.setAttribute('aria-label','Import local GPX route to map');
  file.addEventListener('change',async()=>{
   const f=file.files?.[0];if(!f)return;
   if(f.size>MAX_BYTES){status('GPX over 2MB not imported.');file.value='';return;}
   try{importText(await f.text());}catch(e){errors.push(String(e));status('GPX not loaded: '+String(e));}
   file.value='';
  });box.append(file);
  const actions=E('div',undefined,'r14RouteActions');
  for(const [label,cb] of [['Google driving directions (online)',()=>{
   if(target)openGoogleMaps(target.lat,target.lon,'driving');else status('Select a research POI first.');}],
    ['Google walking directions (online)',()=>{
      if(target)openGoogleMaps(target.lat,target.lon,'walking');else status('Select a research POI first.');}],
    ['Export route/target GPX',()=>exportGPX()],['Clear only my route',clear]]){
    const button=E('button',label);button.type='button';button.addEventListener('click',cb);actions.append(button);
   }
  box.append(actions);
  const stat=E('p','No route loaded','r14RouteStatus');stat.id='r14RouteStatus';stat.setAttribute('role','status');box.append(stat);
  box.append(E('p','A selected destination only adds a straight-line target marker until an external source or your imported GPX provides an actual track. Do not use a screen line as turn-by-turn navigation.','r14Subtle'));
  panel.prepend(box);
  try{
   const store=JSON.parse(localStorage.getItem(KEY)||'{}');
   if(Array.isArray(store.route)&&store.route.length>=2&&store.route.length<=MAX_STORED&&
    store.route.every(p=>inRegion(p.lat,p.lon))){
    route=store.route.map(p=>({lat:p.lat,lon:p.lon}));routeName=String(store.routeName||'Saved GPX track').slice(0,90);
    saved=true;status('Restored '+route.length+' local GPX points. Verify this track is still lawful and passable.');
   }
  }catch(e){errors.push(String(e));}
  ready=true;
  const timer=setInterval(()=>draw(),420);window.addEventListener('resize',()=>draw(true));
  window.addEventListener('pagehide',()=>clearInterval(timer));
  draw(true);
 }
 window.SeraphGeoR14Directions={getState:()=>({ready,routePoints:route.length,routeName,target:target?{...target}:null,draws,saved,
   errors:errors.slice(),navigationValidated:false,googleExternalOnly:true}),
  chooseDestination,openGoogleMaps,googleUrl,parseGPX,importText,exportGPX,clear,draw:()=>draw(true)};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});
 else build();
})();
