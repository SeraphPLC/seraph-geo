/* USGS 3DHP directed graph, bounded 3DHP source reach snapping.
 * A partial network trace is NOT complete catchment delineation, verified bedrock
 * release, crystal source, collection right or in-situ sample concentration.
 */
'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const pane=document.querySelector('#drawer .panelContent'),map=$('map'),app=$('app');
 if(!pane||!map||!app||!window.SeraphGeoUpstreamCore||!window.SeraphGeoTest)return;
 const API=window.SeraphGeoTest,CORE=window.SeraphGeoUpstreamCore;
 const E=(tag,text,cls)=>{
  const e=document.createElement(tag);
  if(text!==undefined&&text!==null)e.textContent=String(text);
  if(cls)e.className=cls;
  return e;
 };
 const state={ready:false,graph:null,contact:null,geology:null,dem:null,current:null,error:null,show:true,signature:'',snapshot:null};
 const panel=E('section',undefined,'r5UpstreamPanel');
 panel.setAttribute('aria-label','Source-backed upstream creek tracing');
 panel.id='r5UpstreamPanel';
 panel.append(E('h3','Directed upstream tracing — limited pilot'));
 panel.append(E('p','USGS 3DHP flow directions and verified flowline connectivity. Traces stop at the source-window boundary and do NOT show a complete watershed or proven mineral-release bedrock.','subtle'));
 const status=E('p','Loading offline directed hydrography…','subtle');status.id='r5UpstreamStatus';status.setAttribute('role','status');
 const visible=E('label',undefined,'switchrow');const check=E('input');check.type='checkbox';check.checked=true;check.id='r5UpstreamVisible';
 visible.append(check,E('span','Show selected directed upstream lines'));panel.append(visible);
 const selectLabel=E('label','Mapped stream-bedrock crossings with verified 3DHP snap','fieldLabel');selectLabel.htmlFor='r5UpstreamSelect';
 const select=E('select');select.id='r5UpstreamSelect';select.setAttribute('aria-label','Select a source-aligned mapped stream-contact crossing');
 select.append(E('option','Choose crossing…'));
 const jump=E('button','Find nearest supported crossing to map center','secondary r5UpstreamJump');jump.type='button';jump.id='r5UpstreamNearest';
 const traceBtn=E('button','Trace selected crossing upstream','secondary r5UpstreamJump');traceBtn.type='button';traceBtn.id='r5UpstreamTrace';
 const clearBtn=E('button','Clear upstream trace','secondary');clearBtn.type='button';clearBtn.id='r5UpstreamClear';
 panel.append(selectLabel,select,jump,traceBtn,clearBtn,status);
 const caveat=E('p','A contact marker is snapped only within 75 m of a directed USGS flowline. Mapped stream lines may be approximate, and the original bedrock contact may be concealed beneath stream deposits. Upstream source lithologies have not been analyzed by a conditioned DEM.','warning');
 panel.append(caveat);
 const link=E('a','USGS 3DHP source');link.href='https://www.usgs.gov/3d-hydrography-program';link.target='_blank';link.rel='noopener noreferrer';
 panel.append(link);
 const anchor=$('r5CrystalPanel');if(anchor)anchor.insertAdjacentElement('afterend',panel);else pane.append(panel);
 const canvas=E('canvas');canvas.id='r5UpstreamCanvas';canvas.className='r5UpstreamCanvas';
 canvas.setAttribute('aria-hidden','true');app.insertBefore(canvas,$('topbar'));
 const ctx=canvas.getContext('2d');
 const info=E('section',undefined,'r5UpstreamInfo hidden');info.id='r5UpstreamInfo';info.setAttribute('role','status');app.append(info);
 const under=E('div',undefined,'r5UpstreamKey hidden');under.id='r5UpstreamKey';
 under.textContent='USGS 3DHP · directed trace · partial network';app.append(under);
 function project(lon,lat,view,w,h){
  const a=API.projection(lat,lon),b=API.projection(view.lat,view.lon);
  let dx=a.x-b.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
  const scale=256*2**view.zoom;
  return [w/2+dx*scale,h/2+(a.y-b.y)*scale];
 }
 function draw(){
  const bb=map.getBoundingClientRect(),hostRect=app.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2.2);
  // Snapped source points and lines must share the base map viewport.
  canvas.style.left=(bb.left-hostRect.left)+'px';canvas.style.top=(bb.top-hostRect.top)+'px';
  canvas.style.right='auto';canvas.style.bottom='auto';
  canvas.style.width=bb.width+'px';canvas.style.height=bb.height+'px';
  const cw=Math.ceil(bb.width*dpr),ch=Math.ceil(bb.height*dpr);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,bb.width,bb.height);
  under.classList.toggle('hidden',!state.current||!state.show);
  if(!state.current||!state.show)return;
  const v=API.getState();
  ctx.save();ctx.lineWidth=3.2;ctx.lineJoin='round';ctx.strokeStyle='#b1f5ff';ctx.globalAlpha=.89;
  for(const line of state.current.lines){
   const pts=line.coords;
   if(!pts||pts.length<2)continue;
   ctx.beginPath();
   for(let j=0;j<pts.length;j++){
    const [x,y]=project(pts[j][0],pts[j][1],v,bb.width,bb.height);
    if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
   }
   ctx.stroke();
  }
  const [x,y]=project(state.current.snapPoint[0],state.current.snapPoint[1],v,bb.width,bb.height);
  ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle='#fbe6a4';ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='#183933';ctx.stroke();
  ctx.restore();
 }
 function update(force=false){
  const v=API.getState();
  const sign=[v.lat.toFixed(6),v.lon.toFixed(6),v.zoom.toFixed(3),map.clientWidth,map.clientHeight,state.current?.selected,state.show].join('|');
  if(force||sign!==state.signature){state.signature=sign;draw();}
 }
 function fill(){
  const contacts=state.contact?.features||[];
  const snaps=state.graph?.contact_snaps||{};
  const entries=Object.entries(snaps).map(([idx,snap])=>({
   idx:Number(idx),snap,contact:contacts[Number(idx)]})).filter(v=>v.contact);
  entries.sort((a,b)=>(a.contact.properties.waterway_name||'').localeCompare(b.contact.properties.waterway_name||'')||a.idx-b.idx);
  state.snapshot=entries;
  select.replaceChildren();
  const blank=E('option','Select a mapped stream/contact crossing…');blank.value='';select.append(blank);
  for(const row of entries){
   const p=row.contact.properties;
   const o=E('option',(p.waterway_name||'Unnamed mapped stream')+' · source '+p.contact_source_record_id+' · snap '+row.snap.distance_m+' m');
   o.value=String(row.idx);select.append(o);
  }
  status.textContent=entries.length+' of '+state.contact.features.length+' mapped contacts are within 75 m of a source-directed 3DHP reach in the bounded pilot. Directed connection coverage ends at the source window; no complete watershed inferred.';
 }
 function showResult(result,record,snap){
  state.current=result;
  const p=record?.properties||{};
  const name=p.waterway_name||'Mapped natural waterway';
  info.replaceChildren();
  info.append(E('strong',name+' · partial upstream network'));
  info.append(E('p',result.sourceCount+' directed reach segments traced through recorded USGS 3DHP links. Snap '+snap.distance_m+' m from original mapped contact.'));
  info.append(E('p','Only the upstream part of the selected source segment is included; unconnected or ambiguous segments are never invented.'));
  if(state.geology){
    const count={};let samples=0,known=0,ambiguous=0;
    // Exclude the partially clipped anchor reach from geology summary rather
    // than mistakenly counting downstream sampled bedrock as upstream bedrock.
    for(const line of result.lines.slice(1)){
      const src=state.geology.sampled_reaches[line.seq];
      if(!src)continue;
      samples+=src.samples;known+=src.matched;ambiguous+=src.ambiguous;
      for(const [id,n] of Object.entries(src.source_unit_sample_counts||{}))count[id]=(count[id]||0)+n;
    }
    const sorted=Object.entries(count).sort((a,b)=>b[1]-a[1]).slice(0,5);
    info.append(E('strong','Mapped upstream rock context (DOGAMI OGDC-8)'));
    const listing=E('ul');
    for(const [id,n] of sorted){
      const unit=state.geology.units[id]||{};
      listing.append(E('li',(unit.MapUnitName||unit.ThematicLithology||'Unnamed unit')+' · '+n+' sampled flowline points'));
    }
    if(sorted.length)info.append(listing);
    info.append(E('p',known+' / '+samples+' sampled flowline points matched mapped units (~200 m spacing; excludes partial anchor reach). Ambiguous: '+ambiguous+'. Neither values nor rock names constitute a mineral concentration, a confirmed exposure or a crystal-bearing source.','subtle'));
  }
  if(state.dem){
    const totals={descending_dem_3m:0,near_flat_dem_3m:0,opposing_dem_3m:0,no_coverage:0};
    for(const line of result.lines.slice(1)){
      const q=state.dem.by_hydrosequence[line.seq];
      if(q&&Object.hasOwn(totals,q.class))totals[q.class]++;
    }
    info.append(E('p','Independent USGS 3DEP ~30m terrain check of included upstream reaches: '+totals.descending_dem_3m+' downhill >3 m, '+totals.near_flat_dem_3m+' unresolved within ±3 m, '+totals.opposing_dem_3m+' opposing, '+totals.no_coverage+' without elevation samples. Short segments may be below DEM resolution.','subtle'));
    if(result.demConflictCount)info.append(E('p',result.demConflictCount+' included USGS-directed reach(es) have >3 m opposing coarse-DEM endpoint slopes. They remain traced as USGS topological connections but are NOT independently elevation-confirmed; water direction needs field/conditioned DEM review.','warning'));
  }
  if(result.graphLimit)info.append(E('p','TRACE LIMIT: '+result.sourceCount+' displayed and '+result.unvisitedQueuedBranches+' queued upstream branch(es) NOT traversed. This is NOT the full extent of mapped connections. Zoom/focus does not repair a truncated graph.','warning'));
  if(result.ambiguousGraph)info.append(E('p','AMBIGUOUS TOPOLOGY: '+result.flaggedBranches+' unqualified/cyclic branch(es) blocked; up to '+result.potentiallyOmittedUpstream+' upstream record(s) may be omitted. Not all upstream paths are shown.','warning'));
  info.append(E('p','3DHP snap is based on geometric proximity within 75 m, not independently verified OSM/USGS waterway identity. A parallel stream may be a false snap.','warning'));
  info.append(E('p','Incomplete spatial window: upstream headwater completeness and downstream routing outside the pilot are UNKNOWN. The DEM cross-check does NOT establish a fully hydrologically conditioned catchment, waterway access, or crystal-bearing bedrock.','warning'));
  const hide=E('button','Close result');hide.type='button';hide.addEventListener('click',()=>info.classList.add('hidden'));
  info.append(hide);
  info.classList.remove('hidden');
  update(true);
 }
 function traceContact(i,move=true){
  if(!state.ready)return {status:'unavailable',reason:'Directed USGS source not loaded'};
  const index=Number(i),snap=state.graph.contact_snaps[String(index)];
  const feature=state.contact.features[index];
  if(!snap||!feature){status.textContent='No source-directed 3DHP flowline is within 75 m of this mapped contact in the bounded pilot. No upstream connection has been inferred.';return {status:'not-snapped'};}
  const traced=CORE.trace(state.graph,snap.seq,snap.edge_index,snap.fraction,400,state.dem?.by_hydrosequence);
  if(traced.status!=='partial'||!traced.lines.length){status.textContent='Directed graph could not qualify this trace. No line drawn.';return traced;}
  select.value=String(index);
  if(move){const loc=feature.geometry.coordinates;API.setView(loc[1],loc[0],13.9);}
  showResult(traced,feature,snap);
  status.textContent='Trace: '+traced.sourceCount+' admitted directed segments. Bounded 3DHP data; complete upstream catchment NOT VERIFIED.';
  return traced;
 }
 function clear(){
  state.current=null;state.signature='';info.classList.add('hidden');update(true);
  if(state.ready)fill();
 }
 check.addEventListener('change',()=>{state.show=check.checked;update(true);});
 traceBtn.addEventListener('click',()=>{
  if(!select.value){status.textContent='Choose one of the source-backed mapped crossings first.';return;}
  traceContact(select.value,true);
 });
 jump.addEventListener('click',()=>{
  if(!state.ready||!state.snapshot?.length){status.textContent='No verified aligned contact in available pilot.';return;}
  const v=API.getState(),k=Math.cos(v.lat*Math.PI/180);
  let best=null,d=Infinity;
  for(const x of state.snapshot){
   const p=x.contact.geometry.coordinates;
   const value=((p[0]-v.lon)*k)**2+(p[1]-v.lat)**2;
   if(value<d){d=value;best=x;}
  }
  if(best)traceContact(best.idx,true);
 });
 clearBtn.addEventListener('click',clear);
 window.addEventListener('seraph-geo-upstream-request',e=>traceContact(e.detail?.contact_index,true));
 const EXPECTED_MANIFEST_SHA='2c7d15159de92b6acf2d7561e3c60f5999a296472423bdb9cd2905e0e966a7c2';
 const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const getVerified=async item=>{
  const response=await fetch(item.url);
  if(!response.ok)throw Error('Required offline source unavailable: '+item.role);
  const raw=await response.arrayBuffer();
  if(raw.byteLength!==item.bytes)throw Error('Offline source byte count mismatch: '+item.role);
  if(!window.isSecureContext||!crypto.subtle)throw Error('Secure browser SHA-256 support required for trace');
  const calculated=await sha(raw);
  if(calculated!==item.sha256)throw Error('Source SHA-256 mismatch: '+item.role);
  return JSON.parse(new TextDecoder().decode(raw));
 };
 const load=async()=>{
  try{
   const manifestResponse=await fetch('./data/r5-upstream-integrity-manifest.json');
   if(!manifestResponse.ok)throw Error('Upstream source manifest missing');
   if(!window.isSecureContext||!crypto.subtle)throw Error('Secure source authentication gate unavailable');
   const manifestBytes=await manifestResponse.arrayBuffer();
   if(await sha(manifestBytes)!==EXPECTED_MANIFEST_SHA)throw Error('Untrusted or inconsistent upstream integrity manifest; refused');
   const m=JSON.parse(new TextDecoder().decode(manifestBytes));
   if(m.schema!=='seraph-r5-usgs3dhp-verified-offline-pack-v1'||m.files.length!==4)throw Error('Unexpected upstream manifest');
   const expected=['network','geology','contacts','dem'];
   for(let i=0;i<expected.length;i++){
    const v=m.files[i];
    if(v.role!==expected[i]||!v.url.startsWith('./data/r5-'))throw Error('Unexpected upstream file identity');
    if(!/^[a-f0-9]{64}$/.test(v.sha256)||!(v.bytes>0))throw Error('Malformed source digest');
   }
   // Pinning manifest SHA in app code prevents a stale/swapped cache manifest from blessing altered input; not a protection from same-origin source-code compromise.
   const [g,geol,c,dem]=await Promise.all(m.files.map(getVerified));
   if(g.metadata.source_records!==1233||g.metadata.verified_downstream_links!==1126||c.features.length!==1048||geol.metadata.total_reaches!==1190||geol.metadata.total_sample_points!==3457||dem.metadata.evaluated_reaches!==1190||dem.metadata.counts.opposing_dem_3m!==2)throw Error('Source feature/count mismatch');
   state.graph=g;state.contact=c;state.geology=geol;state.dem=dem;state.ready=true;fill();update(true);
  }catch(e){state.error=String(e);state.ready=false;status.textContent='Directed upstream source NOT VERIFIED: '+state.error;}
 };
 window.SeraphGeoDirectedUpstream={
  isSnapped:i=>!!state.graph?.contact_snaps?.[String(i)],
  traceContact,
  getState:()=>({ready:state.ready,error:state.error,sourceCount:state.graph?.metadata.source_records||0,
    eligibleContacts:state.snapshot?.length||0,geologySamples:state.geology?.metadata.total_sample_points||0,demCompared:state.dem?.metadata.evaluated_reaches||0,traceSegments:state.current?.sourceCount||0,traceSelected:state.current?.selected||null,
    show:state.show}),
  getTrace:()=>state.current,
  clear
 };
 window.addEventListener('resize',()=>update(true));
 setInterval(()=>update(),450);
 load();
})();
