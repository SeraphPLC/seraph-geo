'use strict';
/* Seraph Geo R14 — fully offline, provenance-labeled mineral field guide.
 * Historic commodities are not verified specimens. Bedrock units are not ore.
 * Tool suggestions are strictly conditional on separate verified legal access.
 * Site claims/withdrawals and toxic rock associations suppress collection kits.
 */
(()=>{
 const URL='./r14/source/mineral_field_cards_r14.json';
 const SHA='18e5c496df73b617a11b34950e50cd3dbed5da7dc0e36d84c7103c17a70df882',BYTES=31870;
 const NS='http://www.w3.org/2000/svg', E=(tag,text,cls)=>{
  const x=document.createElement(tag);if(text!==undefined)x.textContent=text;
  if(cls)x.className=cls;return x;
 };
 let catalog=null,ready=false,errors=[],renders=0,matched=0,awaiting=[];
 const SUPPORTED_RISKS=new Set(['ordinary','dust','sharp','high']);
 const HIGH_RISK_LABEL='OBSERVE ONLY — do not disturb';
 function toText(a){
  if(Array.isArray(a))return a.map(x=>String(x||'')).join(' ');
  return String(a??'');
 }
 function hasAlias(text,alias){
  // Whole-word matching prevents 'iron' falsely matching names in a longer word.
  const needle=String(alias||'').toLowerCase();
  if(!needle)return false;
  const hay=' '+String(text||'').toLowerCase()+' ';
  let at=hay.indexOf(needle);
  while(at>=0){
   const before=hay[at-1]||' ',after=hay[at+needle.length]||' ';
   if(!/[a-z0-9]/.test(before)&&!/[a-z0-9]/.test(after))return true;
   at=hay.indexOf(needle,at+1);
  }
  return false;
 }
 async function load(){
  if(!isSecureContext||!crypto?.subtle)throw Error('Local source verification unavailable');
  const response=await fetch(URL,{cache:'no-store'});
  if(!response.ok)throw Error('Local field guide HTTP '+response.status);
  const bytes=await response.arrayBuffer();
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
  if(bytes.byteLength!==BYTES||hash!==SHA)throw Error('Mineral field guide source SHA/bytes mismatch');
  const parsed=JSON.parse(new TextDecoder().decode(bytes));
  if(parsed.schema!=='SERAPH_GEO_R14_FIELD_GUIDE_V1'||!parsed.offline||parsed.entries?.length!==43)throw Error('Unexpected guide schema');
  const ids=new Set();
  for(const entry of parsed.entries){
   if(typeof entry.id!=='string'||ids.has(entry.id)||!entry.name||!entry.appearance||!entry.lookalike||
    !entry.check||!entry.caution||!SUPPORTED_RISKS.has(entry.risk)||
    !parsed.kits[entry.kit]||!Array.isArray(entry.aliases)||!entry.aliases.length||
    !/^#[0-9a-f]{6}$/i.test(entry.color))throw Error('Guide record missing verified visual/identity fields');
   ids.add(entry.id);
  }
  for(const source of parsed.source_links||[]){
   if(!source.url.startsWith('https://'))throw Error('Source link not HTTPS');
  }
  return parsed;
 }
 function locationOf(p,kind){
  if(kind==='poi'){const xy=p.coordinates||[];return Number.isFinite(xy[0])&&Number.isFinite(xy[1])?{lat:xy[1],lon:xy[0]}:null;}
  if(kind==='detail'){
   const c=p.item?.geometry?.coordinates;
   if(Array.isArray(c)&&Number.isFinite(c[0])&&Number.isFinite(c[1]))return{lat:c[1],lon:c[0]};
   const tap=p.item?._tap;
   if(Number.isFinite(tap?.lat)&&Number.isFinite(tap?.lon))return{lat:tap.lat,lon:tap.lon};
   if(Number.isFinite(p.item?.lat)&&Number.isFinite(p.item?.lon))return{lat:p.item.lat,lon:p.item.lon};
  }
  return null;
 }
 function contextOf(p,kind){
  let label='No mineral occurrence documented at this location';
  let commodity='',rock='',name='';
  if(kind==='poi'){
   name=p.name||p.id||'Research point';
   if(p.kind==='documented_historical_source'){
    label='DOGAMI historical commodity or mineral association — NOT a confirmed exposed specimen';
    commodity=[p.commodities,toText(p.source_types)].filter(Boolean).join(' ');
   }else if(p.kind==='mapped_stream_geology_screen'){
    label='Mapped stream/geology contact only — no mineral species reported at this point';
    rock=toText(p.bedrock_units);
   }
  }else{
   const q=p.props||{};name=q.SiteName||q.name||q.MapUnitName||p.item?.name||'Mapped location';
   if(p.type==='milo'){
    label='Historic DOGAMI mineral record — NOT a verified specimen at the tap point';
    commodity=[q.Commodity,q.OreMaterial].filter(Boolean).join(' ');
   }else if(p.type==='site'){
    label='Atlas candidate materials — research hypotheses, NOT verified discoveries';
    commodity=toText(q.commonNames);
    rock=toText(q.atlasHypotheses);
   }else if(p.type==='unit'){
    label='Mapped bedrock type only — not a mineral occurrence or collecting site';
    rock=[q.ThematicLithology,q.MapUnitName,q.ThematicRockType].filter(Boolean).join(' ');
   }else if(p.type==='saved'){
    label='Saved place — no rock or mineral has been observed or source-confirmed here';
   }
  }
  return{kind,name,label,commodity,rock,location:locationOf(p,kind),
    historicalClaimHits:kind==='poi'?Math.max(0,Number(p.nearby_active_mapped_claims)||0):0};
 }
 function sourceMatches(context){
  if(!ready)return[];
  const hits=[];
  const search=(s,isRock)=>{
   if(!s)return;
   for(const entry of catalog.entries){
    // Do not infer candidate ore species from a regional mapped bedrock label.
    if(isRock && entry.scope!=='context')continue;
    if(!isRock && entry.scope==='context')continue;
    if(entry.aliases.some(alias=>hasAlias(s,alias))&&!hits.some(v=>v.entry.id===entry.id))
      hits.push({entry,relation:isRock?'mapped rock context':
        context.label.startsWith('Atlas')?'atlas hypothesis':'source commodity'});
   }
  };
  search(context.commodity,false);
  search(context.rock,true);
  return hits;
 }
 function claimStatus(context){
  const api=window.SeraphGeoR13Claims;
  const coord=context.location;
  if(!coord||!api?.getState?.().sourceStatus?.legalReady)return{ready:false,flagged:context.historicalClaimHits>0,claims:context.historicalClaimHits,withdrawals:0};
  try{
   const result=api.assess(coord.lat,coord.lon);
   const claims=Math.max(context.historicalClaimHits,result?.claims?.length||0);
   const withdrawals=result?.withdrawals?.length||0;
   return{ready:!!result?.ready,flagged:claims>0||withdrawals>0,claims,withdrawals};
  }catch{return{ready:false,flagged:context.historicalClaimHits>0,claims:context.historicalClaimHits,withdrawals:0};}
 }
 function model(context){
  const matches=sourceMatches(context),screen=claimStatus(context);
  const hazardous=matches.filter(x=>x.entry.risk==='high');
  const rockOnly=!!context.rock&&!context.commodity;
  const mayListTools=!screen.flagged&&screen.ready&&hazardous.length===0&&!rockOnly&&matches.some(x=>x.relation!=='mapped rock context');
  // Public-land permissions remain UNKNOWN even if the mapped claim screen
  // indicates no overlap. 'mayListTools' is a conditional informational list
  // only, NEVER an on-site authorization.
  const kits=[];
  if(mayListTools){
   for(const obj of matches){
    if(obj.entry.risk==='high')continue;
    for(const tool of catalog.kits[obj.entry.kit]||[])if(!kits.includes(tool))kits.push(tool);
   }
  }
  const available=kits.slice(0,7);
  return{context,matches,screen,hazardous,mayListTools,tools:available,
   caveat:!screen.ready?catalog.legal_gate.unknown:screen.flagged?catalog.legal_gate.flagged:catalog.legal_gate.not_flagged,
   sourceCount:matches.length};
 }
 function n(tag,attrs={},text){
  const element=document.createElementNS(NS,tag);
  for(const [key,val] of Object.entries(attrs))element.setAttribute(key,String(val));
  if(text!==undefined)element.textContent=text;
  return element;
 }
 function specimenDiagram(entry){
  const svg=n('svg',{viewBox:'0 0 72 68',width:90,height:85,role:'img',
    'aria-label':'Schematic specimen texture for '+entry.name+', not a specimen photograph'});
  const color=entry.color,bg=entry.risk==='high'?'#fbf0ed':'#edf3f0';
  svg.append(n('rect',{x:1,y:1,width:70,height:66,rx:12,fill:bg}));
  const poly=(pts,fill,stroke='#50646a')=>svg.append(n('polygon',{points:pts,fill,stroke,'stroke-width':1.8}));
  const ellipse=(cx,cy,rx,ry,fill,stroke='#5e6a6d')=>svg.append(n('ellipse',{cx,cy,rx,ry,fill,stroke,'stroke-width':1.2}));
  const line=(d,stroke='#7c8a85',width=2)=>svg.append(n('path',{d,fill:'none',stroke,'stroke-width':width,'stroke-linecap':'round'}));
  const mode=entry.diagram;
  if(mode==='flakes'){
   for(const p of ['13,27 27,20 34,28 30,39 18,39','38,40 47,31 61,38 54,49 43,48','20,47 30,42 36,52 23,57'])poly(p,color);
  }else if(mode==='prism'||mode==='crystals'){
   poly('19,48 19,25 28,13 37,25 37,48',color);
   poly('35,53 35,28 47,15 57,28 57,53',color);
   line('M 28 13 L 28 50', '#ffffff',1.2);line('M 47 15 L 47 53','#ffffff',1.2);
  }else if(mode==='cubes'||mode==='blocks'){
   poly('13,35 26,25 41,31 28,41',color);
   poly('28,41 41,31 41,49 28,60',color);
   poly('28,41 28,60 13,54 13,35',color);
   poly('37,22 50,13 62,20 48,31',color);
   poly('48,31 62,20 62,37 48,48',color);
  }else if(mode==='bands'||mode==='wood'){
   ellipse(36,38,24,19,color);
   line('M 16 32 C 24 20,43 22,54 30','#f9eedb',3);
   line('M 14 41 C 27 28,45 33,57 43','#faf7ee',3);
   line('M 21 52 C 33 43,43 47,52 51','#c7e2d3',2);
   if(mode==='wood')line('M 24 28 C 30 42,39 39,44 52','#584f40',2);
  }else if(mode==='needles'||mode==='blades'){
   for(const x of [14,26,39,52])poly(x+',55 '+(x-4)+',22 '+(x+1)+',15 '+(x+6)+',53',color);
  }else if(mode==='rhomb'||mode==='plates'){
   poly('17,31 36,20 57,32 38,44',color);
   poly('17,31 38,44 38,56 17,43',color);
   poly('38,44 57,32 57,45 38,56',color);
  }else if(mode==='grains'||mode==='speckle'){
   ellipse(36,38,25,20,mode==='speckle'?'#88948d':'#d0d5cf');
   for(const [i,x,y] of [[0,23,28],[1,39,27],[2,53,38],[3,28,47],[4,42,51],[5,19,39]])
    ellipse(x,y,(i%2)+3,(i%3)+2,color,'none');
  }else if(mode==='mottled'||mode==='stained'||mode==='dendrite'){
   poly('9,45 18,22 37,12 57,22 63,49 45,60 21,58',color);
   line('M 19 28 Q 32 16 45 28 T 54 39','#ffffff',3);
   if(mode==='dendrite'){line('M 19 48 L 43 26 M 32 39 L 27 28 M 34 36 L 52 43','#34383b',2);}
  }else if(mode==='layered'){
   poly('12,24 40,16 61,28 53,52 21,56 10,45',color);
   line('M 12 34 L 58 33','#f2dfc7',4);line('M 14 44 L 55 42','#6a7773',3);
  }else if(mode==='glassy'||mode==='pebble'||mode==='rock'||mode==='massive'){
   poly('9,40 22,18 43,16 61,31 58,49 39,59 18,53',color);
   if(mode==='glassy')line('M 23 24 L 31 45 L 51 34','#f7fdff',2);
  }else{
   ellipse(36,37,24,23,color);
   svg.append(n('text',{x:36,y:46,'text-anchor':'middle','font-size':27,'font-weight':700,fill:'#ffffff'},'?'));
  }
  return svg;
 }
 function buildCard(record){
  const item=record.entry;
  const card=E('article',undefined,'r14MineralCard');
  card.dataset.material=item.id;card.dataset.relation=record.relation;
  const top=E('div',undefined,'r14CardTop'),visual=E('div',undefined,'r14Visual');
  visual.append(specimenDiagram(item),E('small','Schematic • not a local photo'));
  const title=E('div',undefined,'r14CardText');title.append(E('strong',item.name));
  title.append(E('small',record.relation==='mapped rock context'?'Mapped rock context':
   record.relation==='atlas hypothesis'?'Atlas candidate • unverified':'Historical commodity/association'));
  if(item.risk==='high')title.append(E('span',HIGH_RISK_LABEL,'r14Risk'));
  top.append(visual,title);card.append(top);
  const row=(label,text)=>{const p=E('p');p.append(E('strong',label+': '),document.createTextNode(text));card.append(p);};
  row('Look for',item.appearance);
  row('May resemble',item.lookalike);
  row('Non-destructive check',item.check);
  if(item.caution)row('Important',item.caution);
  return card;
 }
 function buildGuide(root,ctx,focusId){
  if(!ready)return null;
  const m=model(ctx);
  const section=E('section',undefined,'r14FieldGuide');section.id='r14FieldGuide';section.dataset.context=ctx.kind;
  section.dataset.locationKey=focusId||'';
  const head=E('h3','What might it look like? · Field guide');
  section.append(head,E('p',ctx.label,'r14SourceLabel'));
  section.append(E('p','These are illustrated identification references, not actual photographs, test results, mineral probabilities or promises of a find.','r14Subtle'));
  const status=E('div',undefined,'r14Permission');
  status.append(E('strong',m.screen.flagged?'Mapped claim/withdrawal warning':m.screen.ready?'Legal access still unverified':'Land/mineral permissions unknown'));
  status.append(E('p',m.caveat));
  if(m.screen.flagged)status.append(E('p',m.screen.claims+' mapped case overlap(s); '+m.screen.withdrawals+' withdrawal screen(s). Verify with the applicable agency and holder; these are approximate boundaries.'));
  section.append(status);
  if(m.hazardous.length){
   const danger=E('p',undefined,'r14Danger');
   danger.textContent='HAZARD FLAG: historical or candidate association with '+m.hazardous.map(x=>x.entry.name).join(', ')+
    '. Do not touch, excavate, chip, pan or handle unknown material at this site. Photograph without disturbance and consult qualified field personnel.';
   section.append(danger);
  }
  if(m.matches.length){
   const cards=E('div',undefined,'r14MineralList');
   for(const r of m.matches.slice(0,3))cards.append(buildCard(r));
   section.append(cards);
   if(m.matches.length>3){
    const more=E('details',undefined,'r14MoreMinerals'),summary=E('summary','Show '+(m.matches.length-3)+' more documented/candidate material guides');
    more.append(summary);
    for(const record of m.matches.slice(3))more.append(buildCard(record));
    section.append(more);
   }
  }else{
   section.append(E('p','This source does not identify a specific mineral here. Look only for the mapped rock texture; no specimen or extractable deposit has been verified.','r14Unspecified'));
  }
  const tools=E('section',undefined,'r14ToolPanel');tools.append(E('h4','Smallest useful field kit'));
  if(m.mayListTools){
   tools.append(E('p','Only if you independently confirm collecting is allowed at this exact spot, the mineral rights and claim status, and the proposed disturbance is permitted.','r14Subtle'));
   const list=E('ul');
   for(const tool of m.tools)list.append(E('li',tool));
   tools.append(list);
  }else{
   tools.append(E('p',m.hazardous.length?'Observation only: leave uncertain potentially hazardous material in place.':
    m.screen.flagged?'No digging or collecting kit recommended at a mapped claim/withdrawal overlap.':
    m.context.rock&&!m.context.commodity?'Rock context only: camera, notebook and hand lens; do not infer a collectible deposit.':
    'No collection tool kit until site mineral rights and access can be checked. Camera, notebook and non-contact observation only.','r14NoDig'));
  }
  const extra=E('details',undefined,'r14GearHelp');
  extra.append(E('summary','Compact shovel, pick, and pry bars — when are they appropriate?'),
   E('p',catalog.crowbar_note));
  tools.append(extra);section.append(tools);
  const sources=E('details',undefined,'r14Sources');sources.append(E('summary','Check original guidance and land permissions'));
  const ul=E('ul');for(const obj of catalog.source_links){
   const li=E('li'),a=E('a',obj.title);a.href=obj.url;a.rel='noopener noreferrer';a.target='_blank';li.append(a);ul.append(li);
  }sources.append(ul);section.append(sources);
  root.append(section);renders++;matched+=m.matches.length;
  return m;
 }
 function render(root,ctx,key){
  if(!root)return null;
  root.querySelector('#r14FieldGuide')?.remove();
  if(!ready){
   const placeholder=E('p','Mineral field guide: verifying local mineral reference data…','r14Loading');
   root.append(placeholder);
   awaiting.push(()=>{if(root.isConnected){placeholder.remove();buildGuide(root,ctx,key);}});
   return null;
  }
  return buildGuide(root,ctx,key);
 }
 function renderForPOI(root,poi){return render(root,contextOf(poi,'poi'),poi?.id);}
 function renderForDetail(root,type,props,item){return render(root,contextOf({type,props,item},'detail'),String(props?.MILO_ID||props?.name||type));}
 async function init(){
  try{catalog=await load();ready=true;}catch(e){errors.push(String(e));}
  const callbacks=awaiting.splice(0);for(const fn of callbacks)fn();
 }
 window.SeraphGeoR14FieldGuide={
  getState:()=>({ready,entries:catalog?.entries.length||0,renders,matched,errors:errors.slice(),offline:true,actualSpecimenPhotos:false,physicalFieldTests:false}),
  renderForPOI,renderForDetail,
  resolveForPOI:poi=>ready?model(contextOf(poi,'poi')):null,
  resolveForDetail:(type,props,item)=>ready?model(contextOf({type,props,item},'detail')):null,
  getMaterial:id=>ready?catalog.entries.find(x=>x.id===id)||null:null
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else void init();
})();
