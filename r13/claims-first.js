'use strict';
/* R13 CLAIMS FIRST: a visible BLM active-case boundary *screen*, default ON,
 * plus withdrawal caution. Source is original locally cached SHA-pinned R20
 * Oregon two-county MLRS 1,944 case geocodes (not surveyed actual limits).
 * At overview scale cluster approximate mapped case extents; at larger scale
 * original laptop-source-intel draws complete PLSS polygon geometry.
 * Does not imply all claims prohibit transit; mineral entry/collecting may
 * depend on title, permits, closures, and live case status.
 */
(()=>{
 const SRC='./data/r20/blm_mlrs_active_claim_screen_r20.geojson';
 const SHA='833efadec36da650eebb5f1435622eaa9c0187c93680bec03a2d0c78ce6f672f',COUNT=1944;
 const $=id=>document.getElementById(id),E=(tag,text,cls)=>{let x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
 const KEY='sg-r13-show-mapped-claims-v1';
 let desired=true,withdrawals=true,ready=false,source=[],errors=[],groups=[],draws=0,showed=0,changed=0,last='',syncing=false,sourceReady=false;
 // Always restore claims awareness ON at startup regardless of old stored preferences.
  // The user may explicitly hide it in the current session; map presets cannot.
  desired=true;
 function sourceStatus(){
  const a=window.SeraphGeoLaptopSourceIntelligence?.getState?.().claims,
        b=window.SeraphGeoLaptopClaimResearch?.getState?.();
  return{nativeReady:a?.ready===true,caseCount:a?.count||0,sourceEnabled:a?.enabled===true,
    legalReady:b?.ready===true,withdrawalCount:b?.withdrawalCases||0,legalVisible:b?.visible?.claims===true};
 }
 function label(){
  const s=sourceStatus(),el=$('r13ClaimStatus');
  if(!el)return;
  if(!desired){
   el.textContent='Approximate mining claim outlines OFF by your choice. Research must still verify ownership and mineral access.';return;
  }
  if(!ready||!s.nativeReady||!s.legalReady){
   el.textContent='BLM mapped-claim screening not fully verified; treat ownership/entry status as UNKNOWN. '+errors.slice(-1).join('');return;
  }
  el.textContent='Claim boxes ON · 1,944 original mapped case geometries (Josephine/Jackson). Magenta=active-case PLSS approximation; red=withdrawal screening. Not actual surveyed boundaries or proof of legal access.';
 }
 function sync(){
  const target=!!desired,s=sourceStatus();
  if(syncing)return;syncing=true;
  try{
   // R4 fallback remains for source verification failure; avoid duplicate
   // historical and R20 case geometry drawing when new case source is verified.
   const r4=$('r4ClaimsToggle');
   const wantLegacy=target&&!s.nativeReady;
   if(r4&&r4.checked!==wantLegacy){r4.checked=wantLegacy;r4.dispatchEvent(new Event('change',{bubbles:true}));}
   const original=$('deskClaimFootprints');
   if(original&&(original.checked!==target||s.sourceEnabled!==target)){original.checked=target;original.dispatchEvent(new Event('change',{bubbles:true}));}
   const claim=window.SeraphGeoLaptopClaimResearch;
   if(claim?.getState?.().visible?.claims!==target)claim?.setLayer?.('claims',target);
   if(claim?.getState?.().visible?.withdrawals!==withdrawals)claim?.setLayer?.('withdrawals',withdrawals);
   $('r13ClaimToggle')?.setAttribute('aria-pressed',String(target));
  }finally{syncing=false;}
  label();
 }
 function setEnabled(flag){
   if(!flag){label();return false;}
   desired=true;changed++;
  try{localStorage.setItem(KEY,desired?'on':'off');}catch{}
  sync();render(true);return true;
 }
 const pt=(lat,lon,st,w,h)=>{
  const p=window.SeraphGeoTest.projection(lat,lon),c=window.SeraphGeoTest.projection(st.lat,st.lon),scale=256*Math.pow(2,st.zoom);
  let dx=p.x-c.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  return{x:w/2+dx*scale,y:h/2+(p.y-c.y)*scale};
 };
 function bbox(geom){
  const b=[180,90,-180,-90];
  const walk=x=>{
   if(!Array.isArray(x))return;
   if(x.length>1&&typeof x[0]==='number'&&typeof x[1]==='number'){
    b[0]=Math.min(b[0],x[0]);b[1]=Math.min(b[1],x[1]);b[2]=Math.max(b[2],x[0]);b[3]=Math.max(b[3],x[1]);
   }else for(const n of x)walk(n);
  };walk(geom.coordinates);return b;
 }
 async function load(){
  if(!isSecureContext||!crypto?.subtle)throw Error('No source SHA verification');
  const r=await fetch(SRC,{cache:'no-store'});if(!r.ok)throw Error('BLM source HTTP '+r.status);
  const raw=await r.arrayBuffer(),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==SHA)throw Error('BLM source digest incorrect');
  const j=JSON.parse(new TextDecoder().decode(raw));
  if(j.type!=='FeatureCollection'||j.features?.length!==COUNT)throw Error('BLM original case source count changed');
  source=j.features.map(f=>{
   const b=bbox(f.geometry);
   if(!b.every(Number.isFinite)||b[0]>b[2]||b[1]>b[3])throw Error('Invalid BLM footprint');
   return{bbox:b,serial:f.properties?.case_serial||'',geometry:f.geometry};
  });
  ready=true;
 }
 function overview(){
  const app=$('app'),cv=$('r13ClaimOverviewCanvas'),map=$('map'),st=window.SeraphGeoTest?.getState?.();
  if(!cv||!map||!st)return;
  const r=map.getBoundingClientRect(),o=app.getBoundingClientRect(),w=r.width,h=r.height;
  if(!w||!h)return;
  const sig=[st.lat.toFixed(4),st.lon.toFixed(4),st.zoom.toFixed(3),w,h,desired,ready,document.hidden].join('|');
  if(sig===last)return;last=sig;
  cv.style.left=(r.left-o.left)+'px';cv.style.top=(r.top-o.top)+'px';cv.style.width=w+'px';cv.style.height=h+'px';
  const ratio=Math.min(2,devicePixelRatio||1),pw=Math.round(w*ratio),ph=Math.round(h*ratio);
  if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph;}
  const ctx=cv.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);showed=0;
  if(!ready||!desired||document.hidden||st.zoom>=11.3||st.zoom<6)return;
  // Grid clustering is a map index into original cases, not 2 km surveyed claims.
  const grid=new Map();
  for(const f of source){
   const b=f.bbox,x=(b[0]+b[2])/2,y=(b[1]+b[3])/2;
   const pos=pt(y,x,st,w,h);
   if(pos.x< -30||pos.y< -30||pos.x>w+30||pos.y>h+30)continue;
   const key=Math.floor(pos.x/54)+':'+Math.floor(pos.y/54);
   if(!grid.has(key))grid.set(key,{x:0,y:0,count:0});
   const t=grid.get(key);t.x+=pos.x;t.y+=pos.y;t.count++;
  }
  ctx.save();
  for(const g of grid.values()){
   g.x/=g.count;g.y/=g.count;
   ctx.strokeStyle='rgba(197,36,137,.51)';ctx.fillStyle='rgba(215,53,154,.035)';
   const size=Math.min(20,Math.max(7,6+Math.log2(g.count+1)*1.8));
   ctx.lineWidth=1.3;ctx.setLineDash([4,4]);ctx.fillRect(g.x-size/2,g.y-size/2,size,size);
   ctx.strokeRect(g.x-size/2,g.y-size/2,size,size);ctx.setLineDash([]);
   if(g.count>=8&&st.zoom>=10.5){
    ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.strokeText(String(g.count),g.x,g.y);
    ctx.fillStyle='#ad1964';ctx.fillText(String(g.count),g.x,g.y);
   }
   showed+=g.count;
  }
  ctx.restore();draws++;
 }
 function render(force=false){if(force)last='';overview();}
 function assess(lat,lon){
  const v=window.SeraphGeoLaptopClaimResearch?.assess?.(lat,lon);
  if(!v)return{ready:false,status:'UNVERIFIED',claims:[],withdrawals:[]};
  return{ready:v.status!=='UNKNOWN_SOURCE_UNVERIFIED',status:v.status,claims:v.claims,withdrawals:v.withdrawals,
   caution:'BLM case overlap/withdrawal screen only. Even no overlap does not prove legal mineral rights or access.'};
 }
 function annotate(){
  const box=$('r5ExplorerCard');
  if(!box||box.classList.contains('hidden'))return;
  const exactId=box.dataset.seraphGeoPoiId;
  if(!exactId)return;
  const pois=window.SeraphGeoExplorer?.getPOIs?.()||[];
  const p=pois.find(x=>x.id===exactId);if(!p)return;
  const existing=$('r13ClaimPOINote');if(existing?.dataset.poi===p.id)return;
  existing?.remove();
  const screening=assess(p.coordinates[1],p.coordinates[0]);
  const note=E('div',undefined,'r13ClaimPOINote');note.id='r13ClaimPOINote';note.dataset.poi=p.id;
  const alert=screening.claims.length||screening.withdrawals.length;
  const headline=alert?'BLM CASE/WITHDRAWAL FLAG AT THIS RESEARCH POINT':'NO MAPPED CASE OVERLAP FOUND — ACCESS STILL UNVERIFIED';
  note.append(E('strong',headline));
  if(!screening.ready)note.append(E('p','Underlying boundary source unverified: legal status unknown.'));
  else note.append(E('p',screening.claims.length+' mapped active cases · '+screening.withdrawals.length+' withdrawal cases. This is NOT actual surveyed boundary or a complete no-entry determination.'));
  if(alert)note.append(E('p','Before visiting, research the current BLM Serial Register Page, title records, applicable closures and lawful access; do not assume permission to collect.'));
  box.append(note);
 }
 function build(){
  const app=$('app');if(!app)return;
  const canvas=E('canvas');canvas.id='r13ClaimOverviewCanvas';canvas.className='r13ClaimOverviewCanvas';canvas.setAttribute('aria-hidden','true');app.append(canvas);
  const indicator=E('div',undefined,'r13ClaimIndicator');indicator.id='r13ClaimIndicator';
  const button=E('button','▧ Claims ON','r13ClaimToggle');button.id='r13ClaimToggle';button.type='button';
  button.addEventListener('click',()=>{label();const info=$('r13ClaimInfo');info?.click();});
   button.textContent='▧ Claims ALWAYS ON';button.setAttribute('aria-label','Claims screening always on; click for limitations');
  indicator.append(button);
  const more=E('button','?','r13ClaimInfo');more.type='button';more.setAttribute('aria-label','Show claim-screening accuracy and legal limitations');
  more.addEventListener('click',()=>{const shown=indicator.classList.toggle('r13ShowClaimInfo');more.setAttribute('aria-expanded',String(shown));});
  more.setAttribute('aria-expanded','false');indicator.append(more);
  const status=E('p',undefined,'r13ClaimStatus');status.id='r13ClaimStatus';indicator.append(status);
  app.append(indicator);
  const info=$('r5ExplorerCard');if(info){
   const mo=new MutationObserver(annotate);mo.observe(info,{childList:true,subtree:true});window.addEventListener('pagehide',()=>mo.disconnect());
  }
  const desk=$('deskTabExplore');if(desk){
   const explanation=E('p','Claim screening is ON by default. Magenta boxes at overview zoom are CLUSTERS; zoom in for exact source geocodes. Red withdrawal flags are not equivalent to blanket public-entry bans. Verify current MLRS, title and closures.','r13Caveat');
   desk.prepend(explanation);
  }
 }
 async function init(){
  build();sync();
  const orig=$('deskClaimFootprints');
  if(orig)orig.addEventListener('change',()=>{
   if(syncing)return;
   if(!orig.checked){orig.checked=true;changed++;}
    desired=true;
   sync();render(true);
  });
  window.addEventListener('seraph-geo-laptop-view-change',()=>{
   // Clarity presets may disable all research layers, but cannot silently
   // disable the user's explicit default claim boundary awareness preference.
   sync();render(true);
  });
  const timer=setInterval(()=>{sync();overview();},660);
  window.addEventListener('resize',()=>render(true));
  window.addEventListener('pagehide',()=>clearInterval(timer));
  try{await load();}catch(e){errors.push(String(e));}
  // Fail closed if no verifiable BLM source: leave unknown and retain R4 fallback.
  sync();render(true);
  $('r13ClaimToggle').textContent='▧ Claims ALWAYS ON';
 }
 window.SeraphGeoR13Claims={getState:()=>({desired,withdrawals,ready,sourceCount:source.length,draws,showed,changed,
    errors:errors.slice(),sourceStatus:sourceStatus(),noSiteCertifiedClaimable:true}),
  setEnabled,assess,refresh:()=>render(true)};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else void init();
})();
