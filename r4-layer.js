'use strict';
/* Seraph Geo R4 — additive, source-bounded overlays.
   Candidate screening is NOT a determination of claimable mineral rights.
   No user GPS is read or transmitted; all source data are static same-origin files. */
(() => {
  const $=id=>document.getElementById(id);
  const parent=$('app'), base=$('map');
  if(!parent||!base||!window.SeraphGeoTest)return;
  const API=window.SeraphGeoTest;
  const URLS={
    minerals:'./data/milo4_josephine_jackson_source.geojson',
    claims:'./data/blm_mlrs_active_claims_sw_oregon.geojson',
    candidates:'./data/blm_public_surface_mineral_claim_screening_candidates.geojson'
  };
  const FAMILIES=[
    ['Gold','#ffd34b',[255,211,75],/\bgold\b/i],
    ['Silver','#d5e8ff',[213,232,255],/\bsilver\b/i],
    ['Platinum-group','#ff82cf',[255,130,207],/platinum|palladium|iridium|rhodium/i],
    ['Copper','#19ddc0',[25,221,192],/\bcopper\b/i],
    ['Chromium','#60ef8d',[96,239,141],/chromium|chromite/i],
    ['Nickel/cobalt','#b49bff',[180,155,255],/nickel|cobalt/i],
    ['Iron/manganese','#ff9869',[255,152,105],/iron|manganese/i],
    ['Mercury/other metals','#ff678d',[255,103,141],/mercury|antimony|arsenic|uranium|tungsten|zinc|lead|molybdenum|rhenium|tellurium|beryllium/i],
    ['Gemstones','#59dcfa',[89,220,250],/gem|agate|opal|jasper|josephinite|jade|garnet|turquoise|quartz/i],
    ['Industrial/aggregate','#aab8a4',[170,184,164],/stone|aggregate|sand|gravel|limestone|cement|clay|talc|soapstone|asbestos|silica|feldspar|diatomite|perlite/i],
    ['Unclassified','#bdc6cf',[189,198,207],/.*/i]
  ];
  const palettes=commodity=>{
    const matched=FAMILIES.slice(0,-1).filter(v=>v[3].test(String(commodity||'')));
    return matched.length?matched.slice(0,4):[FAMILIES[FAMILIES.length-1]];
  };
  const state={
    ready:false,claims:[],candidates:[],minerals:[],
    showClaims:true,showHalos:true,showCandidates:false,
    legend:false,lastSignature:'',drawCount:0,lastVisibleCandidates:[]
  };
  const overlay=document.createElement('canvas');
  overlay.id='r4Overlay';
  overlay.setAttribute('aria-hidden','true');
  overlay.className='r4Overlay';
  parent.insertBefore(overlay,$('topbar'));
  const ctx=overlay.getContext('2d');
  const switchRow=(id,title,checked)=>{
    const label=document.createElement('label');
    label.className='switchrow';
    const input=document.createElement('input');input.type='checkbox';input.id=id;input.checked=checked;
    const span=document.createElement('span');span.textContent=title;
    label.append(input,span);return label;
  };
  const layers=$('drawer').querySelector('.panelContent');
  const heading=document.createElement('h3');heading.textContent='Claims and mineral prospectivity';
  layers.insertBefore(heading,layers.firstChild);
  const claimToggle=switchRow('r4ClaimsToggle','BLM active claim footprints · magenta borders',true);
  const halosToggle=switchRow('r4HalosToggle','Mineral-family color glows · brighter overlaps',true);
  const candidatesToggle=switchRow('r4CandidatesToggle','Potentially claimable? Show screening candidates ONLY',false);
  const status=document.createElement('p');status.id='r4ClaimStatus';status.className='subtle';
  status.textContent='Loading official BLM and DOGAMI screening snapshots. No land is certified claimable by this map.';
  layers.insertBefore(status,heading.nextSibling);
  layers.insertBefore(candidatesToggle,status.nextSibling);
  const jump=document.createElement('button');jump.type='button';jump.id='r4JumpCandidate';jump.className='secondary';jump.textContent='Show nearest screening candidate on map';
  layers.insertBefore(jump,candidatesToggle.nextSibling);
  layers.insertBefore(halosToggle,candidatesToggle.nextSibling);
  layers.insertBefore(claimToggle,halosToggle.nextSibling);
  const note=document.createElement('p');note.className='subtle';
  note.textContent='Candidates mean BLM/USFS surface + no active claim polygon at a historical occurrence. Mineral estate, withdrawals, monumented claims, discovery, access and recent filings remain UNVERIFIED.';
  layers.insertBefore(note,claimToggle.nextSibling);
  const legendButton=document.createElement('button');
  legendButton.id='r4LegendBtn';legendButton.className='mapTool r4LegendBtn';
  legendButton.type='button';legendButton.textContent='Key';legendButton.setAttribute('aria-label','Map mineral color and claim legend');
  legendButton.setAttribute('aria-expanded','false');
  $('mapTools').append(legendButton);
  const legend=document.createElement('aside');
  legend.id='r4Legend';legend.className='r4Legend hidden';legend.setAttribute('aria-label','Mineral map color legend');
  const title=document.createElement('strong');title.textContent='Mineral map legend';legend.append(title);
  const minor=document.createElement('p');minor.className='r4LegendMinor';minor.textContent='DOGAMI historical occurrence commodities';legend.append(minor);
  const colors=document.createElement('div');colors.className='r4LegendGrid';
  for(const item of FAMILIES){
    const row=document.createElement('div');
    const swatch=document.createElement('i');swatch.className='r4Swatch';swatch.style.background=item[1];
    const label=document.createElement('span');label.textContent=item[0];row.append(swatch,label);colors.append(row);
  }
  legend.append(colors);
  const explain=document.createElement('p');explain.className='r4LegendMinor';
  explain.textContent='Brighter colors mean overlapping approximate 400 m visual halos around recorded mineral occurrences. NOT concentration, mineral grade, surveyed deposits or prospecting probability.';
  legend.append(explain);
  const h2=document.createElement('p');h2.className='r4LegendMinor';h2.textContent='Other layers';legend.append(h2);
  const key2=document.createElement('div');key2.className='r4LegendGrid';
  for(const info of [
    ['Magenta line','r4ClaimSwatch','BLM active claim footprint'],
    ['Dashed magenta','r4ClaimDotted','Uncertain PLSS claim outline'],
    ['Cyan ring','r4CandidateSwatch','Review candidate — NOT claimable confirmation'],
    ['Dark red line','r4FaultSwatch','Mapped fault'],
    ['Colored bedrock','r4BedrockSwatch','Geologic mapped unit']
  ]){
    const el=document.createElement('div'),sw=document.createElement('i'),lab=document.createElement('span');
    sw.className=info[1];lab.textContent=info[2];el.append(sw,lab);key2.append(el);
  }
  legend.append(key2);
  const warn=document.createElement('p');warn.className='r4LegendMinor';
  warn.textContent='Claim and geology records are research representations with different precision. Verify current BLM records and local ownership before travel or staking.';
  legend.append(warn);
  parent.append(legend);
  const popup=document.createElement('section');
  popup.id='r4CandidateDetail';popup.className='r4CandidateDetail hidden';
  popup.setAttribute('role','dialog');popup.setAttribute('aria-label','Candidate mineral claim legal screening');
  parent.append(popup);
  const showPopup=(feature)=>{
    popup.replaceChildren();
    const p=feature.properties||{};
    const header=document.createElement('div');header.className='r4DetailHead';
    const name=document.createElement('strong');
    name.textContent=p.site_name||'Historical mineral record';
    const close=document.createElement('button');close.type='button';close.className='r4Close';close.textContent='Close';close.onclick=()=>popup.classList.add('hidden');
    header.append(name,close);popup.append(header);
    const text=(s,className)=>{
      const e=document.createElement('p');e.textContent=s;if(className)e.className=className;popup.append(e);
    };
    text('RESEARCH CANDIDATE — NOT VERIFIED CLAIMABLE','r4Warning');
    text('Recorded commodity: '+(p.commodity||'Unspecified')+' · '+(p.county||'Oregon')+' County');
    text('Surface-administering agency: '+(p.surface_agency||'Unknown')+' · DOGAMI record '+(p.milo_id||'unavailable'));
    text('Screening result: mapped federal surface, with no intersecting active-claim GIS footprint at this historic record point. Mineral title, withdrawals, physical staking, discovery and exact claim boundaries remain unverified.','r4Warning');
    const geo=feature.geometry?.coordinates||[];
    if(geo.length>=2)text('Historical record coordinates: '+geo[1].toFixed(5)+', '+geo[0].toFixed(5)+' (not surveyed)');
    const h1=document.createElement('h3');h1.textContent='Before and on site';popup.append(h1);
    const ul=document.createElement('ol');
    for(const step of [
      'Before entry: inspect current BLM MLRS claims, the GLO Master Title Plat/Historical Index, federal mineral estate and withdrawals; obtain lawful access and check county records.',
      'At the location: check posted claim markers and legal descriptions. Historical occurrence pins are NOT a discovery and do not establish property rights.',
      'Only if the land is legally open and you make a qualifying discovery: mark required monuments and post a notice of location under federal and Oregon law. Avoid disturbance without required permits.'
    ]){const li=document.createElement('li');li.textContent=step;ul.append(li);}
    popup.append(ul);
    const h3=document.createElement('h3');h3.textContent='When back from the field';popup.append(h3);
    const ol=document.createElement('ol');
    for(const step of [
      'Prepare the certificate/notice of location, legal land description, sketch/map, location date, locator information and county-specific paperwork.',
      'For Oregon, record with the county clerk within 60 days of location. Record with the BLM Oregon/Washington State Office within 90 days, paying current claim-type fees.',
      'Retain stamped recordings and payment receipts; calendar annual maintenance or valid small-miner waiver and all reclamation/surface-use requirements.'
    ]){const li=document.createElement('li');li.textContent=step;ol.append(li);}
    popup.append(ol);
    text('Current BLM published fees: new lode claims $274 ($25 processing + $49 location + $200 maintenance); placer claims use $200 per 20 acres or portion for maintenance. Confirm current fees and any assessment-year differences before filing.','r4Warning');
    const links=document.createElement('div');links.className='r4Links';
    for(const item of [
      ['Check current MLRS claims','https://mlrs.blm.gov/s/'],
      ['BLM Master Title Plat / GLO','https://glorecords.blm.gov/'],
      ['How to locate a claim','https://www.blm.gov/programs/energy-and-minerals/mining-and-minerals/locatable-minerals/mining-claims/locating-a-claim'],
      ['Current BLM fees','https://www.blm.gov/programs/energy-and-minerals/mining-and-minerals/locatable-minerals/mining-claims/fees'],
      ['Oregon ORS Chapter 517','https://www.oregonlegislature.gov/bills_laws/ors/ors517.html']
    ]){
      const a=document.createElement('a');a.href=item[1];a.target='_blank';a.rel='noopener noreferrer';a.textContent=item[0];links.append(a);
    }
    popup.append(links);
    popup.classList.remove('hidden');
  };
  const getPoint=(lat,lon,view)=>{
    const center=API.projection(view.lat,view.lon),p=API.projection(lat,lon);
    const world=256*Math.pow(2,view.zoom);
    let dx=p.x-center.x;
    if(dx>0.5)dx-=1;
    if(dx< -0.5)dx+=1;
    return {x:overlay.clientWidth/2+dx*world,y:overlay.clientHeight/2+(p.y-center.y)*world};
  };
  const bbox=(geometry)=>{
    const b=[180,90,-180,-90];
    const visit=c=>{
      if(!Array.isArray(c))return;
      if(c.length>=2&&typeof c[0]==='number'&&typeof c[1]==='number'){
        b[0]=Math.min(b[0],c[0]);b[1]=Math.min(b[1],c[1]);
        b[2]=Math.max(b[2],c[0]);b[3]=Math.max(b[3],c[1]);return;
      }
      c.forEach(visit);
    };
    visit(geometry.coordinates||[]);
    return b;
  };
  const viewBounds=(view)=>{
    const c1=API.inverse(API.projection(view.lat,view.lon).x-overlay.clientWidth/(512*Math.pow(2,view.zoom)),API.projection(view.lat,view.lon).y-overlay.clientHeight/(512*Math.pow(2,view.zoom)));
    const c2=API.inverse(API.projection(view.lat,view.lon).x+overlay.clientWidth/(512*Math.pow(2,view.zoom)),API.projection(view.lat,view.lon).y+overlay.clientHeight/(512*Math.pow(2,view.zoom)));
    return [Math.min(c1.lon,c2.lon),Math.min(c1.lat,c2.lat),Math.max(c1.lon,c2.lon),Math.max(c1.lat,c2.lat)];
  };
  const visible=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
  const render=()=>{
    const rect=base.getBoundingClientRect(),hostRect=parent.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2.5);
    // Georeferenced overlay pixels must align with the real map viewport.
    overlay.style.left=(rect.left-hostRect.left)+'px';overlay.style.top=(rect.top-hostRect.top)+'px';
    overlay.style.right='auto';overlay.style.bottom='auto';
    overlay.style.width=rect.width+'px';overlay.style.height=rect.height+'px';
    const w=Math.ceil(rect.width*dpr),h=Math.ceil(rect.height*dpr);
    if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,rect.width,rect.height);
    if(!state.ready)return;
    const view=API.getState();
    const inView=(point,pad)=>point.x>=-pad&&point.x<=rect.width+pad&&point.y>=-pad&&point.y<=rect.height+pad;
    if(state.showHalos&&!state.showCandidates&&view.zoom>=10){
      ctx.save();ctx.globalCompositeOperation='lighter';
      let drawn=0;
      for(const f of state.minerals){
        if(window.SeraphGeoMineralFilter&&!window.SeraphGeoMineralFilter.matchesFeature(f))continue;
        const ll=f.geometry?.coordinates;if(!ll||ll.length<2)continue;
        const point=getPoint(ll[1],ll[0],view);
        const r=Math.max(9,Math.min(100,400*256*Math.pow(2,view.zoom)/(40075017*Math.max(.1,Math.cos(ll[1]*Math.PI/180)))));
        if(!inView(point,r))continue;
        const selectedHex=window.SeraphGeoMineralFilter?.selectedColor();
        const chosen=selectedHex?[[null,null,[1,3,5].map(n=>parseInt(selectedHex.slice(n,n+2),16))]]:palettes(f.properties?.Commodity);
        for(const color of chosen){
          const g=ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,r);
          const rgb=color[2].join(',');
          g.addColorStop(0,'rgba('+rgb+',0.29)');
          g.addColorStop(.45,'rgba('+rgb+',0.15)');
          g.addColorStop(1,'rgba('+rgb+',0)');
          ctx.fillStyle=g;ctx.beginPath();ctx.arc(point.x,point.y,r,0,Math.PI*2);ctx.fill();
        }
        drawn++;
        if(drawn>=1600)break;
      }
      ctx.restore();
    }
    if(state.showClaims&&view.zoom>=11){
      for(const f of state.claims){
        const b=f._bounds||bbox(f.geometry);if(!f._bounds)f._bounds=b;
        const bounds=viewBounds(view);if(!visible(b,bounds))continue;
        const geom=f.geometry||{},polygons=geom.type==='Polygon'?[geom.coordinates]:geom.type==='MultiPolygon'?geom.coordinates:[];
        ctx.save();ctx.strokeStyle='#ec2cb9';ctx.fillStyle='rgba(226,29,180,.052)';ctx.lineWidth=1.8;
        if(!['direct PLSS match','BLM improved geometry'].includes(f.properties?.quality_category))ctx.setLineDash([5,5]);
        for(const poly of polygons){
          ctx.beginPath();
          for(const ring of poly){
            for(let i=0;i<ring.length;i++){
              const p=getPoint(ring[i][1],ring[i][0],view);
              if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
            }
            ctx.closePath();
          }
          ctx.fill('evenodd');ctx.stroke();
        }
        ctx.restore();
      }
    }
    state.lastVisibleCandidates=[];
    if(state.showCandidates&&view.zoom>=9.5){
      for(const f of state.candidates){
        const ll=f.geometry?.coordinates;if(!ll||ll.length<2)continue;
        const p=getPoint(ll[1],ll[0],view);
        if(!inView(p,17))continue;
        ctx.beginPath();ctx.arc(p.x,p.y,7,0,2*Math.PI);
        ctx.fillStyle='rgba(0,80,96,.48)';ctx.fill();
        ctx.lineWidth=2.7;ctx.strokeStyle='#72f4ff';ctx.stroke();
        state.lastVisibleCandidates.push({f,x:p.x,y:p.y});
      }
    }
    state.drawCount++;
  };
  const update=()=>{
    const d=API.getState();
    const key=[d.lat.toFixed(6),d.lon.toFixed(6),d.zoom.toFixed(4),base.clientWidth,base.clientHeight,
       state.showHalos,state.showClaims,state.showCandidates,state.ready].join('|');
    if(key!==state.lastSignature){state.lastSignature=key;render();}
  };
  const onChange=(el,key)=>el.addEventListener('change',()=>{
    state[key]=el.checked;state.lastSignature='';
    if(key==='showCandidates'&&el.checked){
      state.showHalos=false;halosToggle.querySelector('input').checked=false;
    }
    update();
  });
  onChange(claimToggle.querySelector('input'),'showClaims');
  onChange(halosToggle.querySelector('input'),'showHalos');
  onChange(candidatesToggle.querySelector('input'),'showCandidates');
  jump.addEventListener('click',()=>{
    if(!state.ready||!state.candidates.length){status.textContent='Candidate archive not ready; do not infer land is open.';return;}
    const center=API.getState();const c=Math.cos(center.lat*Math.PI/180);
    let nearest=null,best=Infinity;
    for(const f of state.candidates){
      const xy=f.geometry?.coordinates;if(!xy)continue;
      const d=Math.pow((xy[1]-center.lat),2)+Math.pow((xy[0]-center.lon)*c,2);
      if(d<best){best=d;nearest=f;}
    }
    if(!nearest)return;
    state.showCandidates=true;state.showHalos=false;
    candidatesToggle.querySelector('input').checked=true;halosToggle.querySelector('input').checked=false;
    const xy=nearest.geometry.coordinates;
    API.setView(xy[1],xy[0],14.2);state.lastSignature='';update();showPopup(nearest);
  });
  legendButton.addEventListener('click',()=>{
    state.legend=!state.legend;
    legend.classList.toggle('hidden',!state.legend);
    legendButton.setAttribute('aria-expanded',String(state.legend));
  });
  base.addEventListener('click',e=>{
    if(!state.showCandidates||!state.lastVisibleCandidates.length)return;
    const x=e.offsetX,y=e.offsetY;
    let match=null,best=17;
    for(const v of state.lastVisibleCandidates){
      const distance=Math.hypot(v.x-x,v.y-y);
      if(distance<best){best=distance;match=v.f;}
    }
    if(match)showPopup(match);
  });
  const load=async()=>{
    try{
      const responses=await Promise.all([fetch(URLS.minerals),fetch(URLS.claims),fetch(URLS.candidates)]);
      if(!responses.every(r=>r.ok))throw Error('One or more source archives are missing');
      const [minerals,claims,candidates]=await Promise.all(responses.map(r=>r.json()));
      if(minerals.features?.length!==3131||claims.features?.length!==1115||candidates.features?.length!==1518){
        throw Error('Source snapshot count or identity mismatch');
      }
      if(!candidates.features.every(f=>f.properties?.claimability==='NOT_VERIFIED'))throw Error('Invalid candidate classification');
      state.minerals=minerals.features;state.claims=claims.features;state.candidates=candidates.features;state.ready=true;
      status.textContent='1,115 mapped active-claim footprints; 1,518 land-status screening candidates; 0 confirmed legally claimable. Data snapshot: Nov 5, 2026.';
      update();
    }catch(e){
      status.textContent='Claimability screening unavailable: '+e.message+'. Do not infer any land is unclaimed or open for entry.';
    }
  };
  setInterval(update,400);
  window.addEventListener('resize',()=>{state.lastSignature='';update();});
  window.addEventListener('seraph-geo-mineral-filter-change',()=>{state.lastSignature='';update();});
  window.SeraphGeoR4Test={
    getState:()=>({ready:state.ready,claims:state.claims.length,candidates:state.candidates.length,showClaims:state.showClaims,showHalos:state.showHalos,showCandidates:state.showCandidates,renderCount:state.drawCount}),
    showCandidateAtIndex:i=>{const f=state.candidates[i];if(f){const p=f.geometry.coordinates;API.setView(p[1],p[0],14.5);showPopup(f);state.showCandidates=true;candidatesToggle.querySelector('input').checked=true;update();}},
    getFamilies:commodity=>palettes(commodity).map(f=>f[0])
  };
  load();
})();
