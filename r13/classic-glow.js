'use strict';
/* Seraph Geo R13 — source-backed classic hotspot glows (portable additive module).
 * 117 historical/contact research points preserved from R5. Brightness is a
 * heuristic map-evidence score, NEVER mineral probability or prospect grade.
 * Requires only local source files. No GPS, telemetry, tile-provider or models.
 */
(()=>{
 const DATA='./r13/source/poi_glow_evidence_r13.json';
 const BYTES=117010,SHA='4671531763d7573a3766cf9861f56227f3633458bf618231692e8b28e4e13de1';
 const API=()=>window.SeraphGeoTest,EXP=()=>window.SeraphGeoExplorer;
 const $=id=>document.getElementById(id),E=(t,s,c)=>{let x=document.createElement(t);if(s!==undefined)x.textContent=s;if(c)x.className=c;return x;};
 const KEY='sg-r13-classic-poi-glow-visible-v1';
 let data=null,ready=false,errors=[],visible=true,draws=0,drawn=0,grouped=0,last='',highest=null;
 try{visible=localStorage.getItem(KEY)!=='off';}catch{}
 function emit(text){const x=$('r13GlowStatus');if(x)x.textContent=text;}
 async function load(){
  if(!window.isSecureContext||!crypto?.subtle)throw Error('Secure source-hash verification unavailable');
  const r=await fetch(DATA,{cache:'no-store'});if(!r.ok)throw Error('Hotspot sources unavailable HTTP '+r.status);
  const ab=await r.arrayBuffer();
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',ab))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(ab.byteLength!==BYTES||h!==SHA)throw Error('Source-convergence SHA/length mismatch');
  const x=JSON.parse(new TextDecoder().decode(ab));
  if(x.schema!=='SERAPH_GEO_R13_SOURCE_CONVERGENCE_RANK_V1'||x.score_is_probability!==false||x.scores?.length!==117)
   throw Error('Hotspot source schema mismatch');
  const ids=new Set();
  for(const item of x.scores){
   if(typeof item.id!=='string'||ids.has(item.id)||!Number.isInteger(item.score)||item.score<0||item.score>100||
     item.location?.length!==2||!Array.isArray(item.explanations)||item.explanations.length!==4||
     item.score!==Object.values(item.components).reduce((a,v)=>a+v,0))
    throw Error('Unverified hotspot record or ranking');
   ids.add(item.id);
  }
  const live=EXP()?.getPOIs?.()||[];
  if(live.length!==117||live.some(p=>!ids.has(p.id)))throw Error('R5 research POI IDs are not the verified reference set');
  data=x;ready=true;highest=x.scores.reduce((a,b)=>!a||b.score>a.score?b:a,null);
 }
 function project(pt,view,w,h){
  const scale=256*2**view.zoom,centre=API().projection(view.lat,view.lon),pos=API().projection(pt[1],pt[0]);
  let dx=pos.x-centre.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  return{x:w/2+dx*scale,y:h/2+(pos.y-centre.y)*scale};
 }
 function color(score){return score>=70?[255,124,64]:score>=62?[255,189,58]:score>=55?[255,227,109]:[80,201,196];}
 function groupVisible(items,zoom){
  // Previously the 45px SCREEN-space bucket centroid walked when zoom changed.
  // Keep individual source pins at detailed zoom; at county overview cluster in
  // a FIXED WGS84 grid and draw at the highest-scored source anchor instead
  // of an ungrounded, moving average screen coordinate.
  if(zoom>=9.5)return items.map(item=>({...item,count:1,score:item.score,points:[item]}));
  const grid=new Map(),cellDeg=.035;
  for(const item of items){
   const key=Math.floor(item.location[0]/cellDeg)+':'+Math.floor(item.location[1]/cellDeg);
   if(!grid.has(key))grid.set(key,[]);
   grid.get(key).push(item);
  }
  return [...grid.values()].map(points=>{
   const anchor=points.reduce((best,next)=>next.score>best.score||(next.score===best.score&&next.id<best.id)?next:best);
   return {...anchor,x:anchor.x,y:anchor.y,count:points.length,score:anchor.score,
    points,anchorId:anchor.id,anchorSource:'immutable R5 POI coordinates (approximate research pin)'};
  });
 }
 function render(force=false){
  const cv=$('r13GlowCanvas'),map=$('map'),view=API()?.getState?.();
  if(!cv||!map||!view||!ready)return;
  const m=map.getBoundingClientRect(),r=$('app')?.getBoundingClientRect()||m,w=m.width,h=m.height;
  if(w<40||h<40)return;
  const opacityEnabled=visible&&!document.hidden;
  const fingerprint=[view.lat.toFixed(5),view.lon.toFixed(5),view.zoom.toFixed(2),w,h,opacityEnabled].join('|');
  if(fingerprint===last&&!force)return;last=fingerprint;
  cv.style.left=(m.left-r.left)+'px';cv.style.top=(m.top-r.top)+'px';cv.style.width=w+'px';cv.style.height=h+'px';
  const ratio=Math.min(2,window.devicePixelRatio||1),cw=Math.round(w*ratio),ch=Math.round(h*ratio);
  if(cv.width!==cw||cv.height!==ch){cv.width=cw;cv.height=ch;}
  const ctx=cv.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  drawn=0;grouped=0;
  if(!opacityEnabled||view.zoom<5.5)return;
  const pts=[];
  for(const item of data.scores){
   const p=project(item.location,view,w,h),margin=100;
   if(p.x< -margin||p.x>w+margin||p.y< -margin||p.y>h+margin)continue;
   pts.push({...item,x:p.x,y:p.y});
  }
  const groups=groupVisible(pts,view.zoom);grouped=groups.length;
  ctx.save();ctx.globalCompositeOperation='screen';
  for(const g of groups){
   const [red,green,blue]=color(g.score),rgb=red+','+green+','+blue;
   const radius=Math.min(97,Math.max(24,27+(g.score-45)*1.0+Math.log2(g.count+1)*8));
   const hot=Math.min(.78,.18+(g.score/100)*.5+(g.count>1?.04:0));
   const gradient=ctx.createRadialGradient(g.x,g.y,0,g.x,g.y,radius);
   gradient.addColorStop(0,'rgba('+rgb+','+hot.toFixed(3)+')');
   gradient.addColorStop(.15,'rgba('+rgb+','+(hot*.64).toFixed(3)+')');
   gradient.addColorStop(.56,'rgba('+rgb+','+(hot*.19).toFixed(3)+')');
   gradient.addColorStop(1,'rgba('+rgb+',0)');
   ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(g.x,g.y,radius,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle='rgba('+rgb+','+Math.min(.7,hot).toFixed(3)+')';ctx.lineWidth=1.2;
   ctx.beginPath();ctx.arc(g.x,g.y,Math.max(7,Math.min(15,radius*.2)),0,Math.PI*2);ctx.stroke();
   drawn+=g.count;
  }
  ctx.restore();draws++;
 }
 function addDetails(){
  const el=$('r5ExplorerCard');if(!el||el.classList.contains('hidden')||!ready)return;
  const exactId=el.dataset.seraphGeoPoiId;
  const candidate=exactId?data.scores.find(p=>p.id===exactId):null;
  if(!candidate)return;
  const previous=el.querySelector('#r13EvidenceDetails');
  if(previous?.dataset.poi===candidate.id)return;
  previous?.remove();
  const card=E('section',undefined,'r13EvidenceDetails');card.id='r13EvidenceDetails';card.dataset.poi=candidate.id;
  const heading=E('strong','Map-evidence glow '+candidate.score+'/100 · '+candidate.tier.toUpperCase()+' research interest');
  card.append(heading);
  const list=E('div',undefined,'r13EvidenceGrid');
  for(const [name,score] of Object.entries(candidate.components)){
   const human=name==='source_traceability'?'Source traceability':name[0].toUpperCase()+name.slice(1);
   const item=E('div',undefined,'r13EvidenceFactor');
   item.append(E('span',human),E('b',String(score)));
   list.append(item);
  }
  card.append(list);
  for(const s of candidate.explanations.slice(0,3))card.append(E('p',s));
  card.append(E('p','Brightness is NOT a probability, measured deposit grade, concentration, access right or verified water-flow connection.','r13Caveat'));
  el.append(card);
 }
 function openStrongest(){
  if(!ready||!highest)return false;
  const view=API()?.getState?.(),c=API()?.projection?.(view.lat,view.lon);
  const candidates=data.scores.map(x=>{
   const q=API().projection(x.location[1],x.location[0]),dx=(q.x-c.x+.5)%1-.5;
   return{...x,d:Math.hypot(dx,q.y-c.y)};
  }).sort((a,b)=>b.score-a.score||a.d-b.d);
  // Prefer highest evidence lead with no source-mapped claim OR withdrawal
  // intersection. Still NOT a legal-access or mineral-rights certification.
  const claimAPI=window.SeraphGeoR13Claims;
  if(!claimAPI?.getState?.().sourceStatus?.legalReady){emit('BLM legal screening unavailable. Cannot promote a hotspot as unflagged; wait for source verification.');return false;}
  const point=candidates.find(item=>{const screen=claimAPI.assess(item.location[1],item.location[0]);return screen.ready&&screen.claims.length===0&&screen.withdrawals.length===0;});
  if(!point){emit('Every candidate requires claim/withdrawal review or a source is incomplete; no conflict-free research lead selected.');return false;}
  emit('Opening '+point.name+' · strongest evidence with NO MAPPED MLRS case/withdrawal at the historical point. This is NOT permission or a guarantee of open ground.');
  return EXP()?.openPOI?.(point.id,true)===true;
 }
 function build(){
  const app=$('app'),map=$('map');if(!app||!map)return;
  const cv=E('canvas',undefined,'r13GlowCanvas');cv.id='r13GlowCanvas';cv.setAttribute('aria-hidden','true');app.append(cv);
  const tools=$('mapTools')||$('topbar')||app;
  const button=E('button','✦','r13GlowToggle');button.type='button';button.id='r13GlowToggle';button.title='Toggle evidence hotspots';
  button.setAttribute('aria-label','Toggle glowing POI research hotspots');
  button.setAttribute('aria-pressed',String(visible));
  button.addEventListener('click',()=>{
   visible=!visible;button.setAttribute('aria-pressed',String(visible));
   try{localStorage.setItem(KEY,visible?'on':'off');}catch{}
   render(true);
  });
  tools.append(button);
  const key=E('div',undefined,'r13GlowKey r13Collapsed');key.id='r13GlowKey';key.append(E('strong','✦ Research hotspots'));
  const expand=E('button','Details ▾','r13GlowExpand');expand.type='button';expand.setAttribute('aria-expanded','false');
  expand.setAttribute('aria-label','Expand or collapse hotspot research explanation');
  expand.addEventListener('click',()=>{const collapsed=key.classList.toggle('r13Collapsed');expand.setAttribute('aria-expanded',String(!collapsed));expand.textContent=collapsed?'Details ▾':'Less ▴';});
  key.append(expand);
  const subtitle=E('small','Glows combine mapped history · geology · stream/contact proximity. Research ranking only, not mineral probability.');
  key.append(subtitle);
  const status=E('p','Verifying 117 local POI sources…');status.id='r13GlowStatus';status.setAttribute('role','status');key.append(status);
  const pick=E('button','Inspect strongest hotspot without mapped case flags');pick.type='button';pick.id='r13StrongestPOI';pick.addEventListener('click',openStrongest);
  key.append(pick);app.append(key);
  const info=$('r5ExplorerCard');
  if(info){
   const observer=new MutationObserver(()=>addDetails());
   observer.observe(info,{childList:true,subtree:true});
   window.addEventListener('pagehide',()=>observer.disconnect());
  }
 }
 async function init(){
  build();
  const timer=setInterval(()=>render(),440);
  window.addEventListener('resize',()=>render(true));
  window.addEventListener('pagehide',()=>clearInterval(timer));
  for(let i=0;i<100&&!EXP()?.getState?.().sourceReady;i++)await new Promise(resolve=>setTimeout(resolve,150));
  // First-run Classic preset restores the older visual-first R5 experience.
  // Never rewrite a prior R13 user's selected lenses or saved configuration.
  try{
   if(localStorage.getItem('sg-r13-classic-first-run-v1')===null){
    EXP()?.setMode?.('focus');
    const makeOn=id=>{const box=$(id);if(box?.type==='checkbox'&&!box.checked){box.checked=true;box.dispatchEvent(new Event('change',{bubbles:true}));}};
    makeOn('r5ExplorerPoiToggle');makeOn('r4HalosToggle');
    // Keep the 3,131 original MILO points selectable, but avoid auto-stacking
    // them on top of 117 research POI glows at county overview zoom.
    localStorage.setItem('sg-r13-classic-first-run-v1','applied');
   }
  }catch{}

  try{await load();emit('117 local records verified. '+data.scores.filter(s=>s.tier==='high').length+' high-interest research leads. NOT a prediction of recoverable ore.');}
  catch(e){errors.push(String(e));emit('Hotspot source could not be verified: '+String(e).slice(0,150));}
  render(true);
 }
 window.SeraphGeoR13Glow={
  getState:()=>({ready,visible,sourceCount:data?.scores?.length||0,draws,drawn,grouped,errors:errors.slice(),highest:highest?.id||null,
   scoreIsProbability:false}),
  getById:id=>data?.scores.find(x=>x.id===id)||null,
  setVisible:next=>{visible=!!next;const b=$('r13GlowToggle');b?.setAttribute('aria-pressed',String(visible));render(true);return true;},
  render:()=>render(true),openStrongest
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else void init();
})();
