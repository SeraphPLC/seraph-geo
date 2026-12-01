'use strict';
/* Seraph Geo R20 laptop-only research workbench.
   Warmup required: docs/transfer_packets/SERAPH_MASTER_WARM_HANDOFF.md.
   Public-source locations are historical and do NOT authorize entry, assure path passability, or establish high-grade ore.
*/
(()=>{
  const $=id=>document.getElementById(id);
  const API=window.SeraphGeoTest;
  const staticPreview=window.SERAPH_GEO_PUBLIC_PREVIEW===true||window.SERAPH_GEO_R13_LOCAL_UI_ONLY===true||!['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  if(!API||!$('desktopWorkbench')||!$('map'))return;
  const SOURCE={
    occurrences:{url:'./data/milo4_josephine_jackson_source.geojson',
      sha:'2f27e9d0ec3a938a85d64cda609e2b51f0d1a0a0a88150cbd660e0567aca96e1'},
    routeScreen:{url:'./data/r19/access/milo_usfs_proximity_r19.json',
      sha:'b77cde3a3a5d3a7577914c0b586ce0d67a1588a98aa731a9194b5f13143d5c15'}
  };
  let records=[],proximity=null,metadata=null,lastAnalysis=null,picking=false,pointIndex=0;
  let endpoint=[null,null],lastCameraSig='',comparisonSig='',loadError=null,lastHealthCheck=null;
  let filteredRecords=[],showLimit=50,lastMapFilterSignature='',visibleMatchClusters=0;
  const collator=new Intl.Collator('en',{sensitivity:'base',numeric:true});
  const compareText=(a,b)=>collator.compare(String(a||''),String(b||''));
  const cleanFacet=v=>{const t=String(v||'').trim();return t && !/^(unnamed or NA|n\/a|none|unknown)$/i.test(t)?t:'unknown';};
  const classifyDeposit=value=>{
    const d=String(value||'').toLowerCase();
    if(!d||d==='unknown')return 'unknown';
    if(/placer|alluvial/.test(d))return 'placer';
    if(/lode|vein|shear zone|fracture zone/.test(d))return 'lode';
    if(/massive|disseminat|sulfide/.test(d))return 'massive';
    if(/sediment|laterite/.test(d))return 'sedimentary';
    if(/igneous|volcanic/.test(d))return 'igneous';
    if(/metamorphic/.test(d))return 'metamorphic';
    return 'other';
  };
  const mapDistance=(rec,lat,lon)=>{
    const c=rec.geometry?.coordinates;
    if(!c||!Number.isFinite(c[0])||!Number.isFinite(c[1]))return Infinity;
    const rad=Math.PI/180;
    const dlat=(c[1]-lat)*rad,dlon=(c[0]-lon)*rad;
    const a=Math.sin(dlat/2)**2+Math.cos(lat*rad)*Math.cos(c[1]*rad)*Math.sin(dlon/2)**2;
    return 12742000*Math.atan2(Math.sqrt(a),Math.sqrt(Math.max(0,1-a)));
  };
  function installFacets(){
    const group=$('deskMineralFamily'),families=window.SeraphGeoMineralFilter?.groups||[];
    for(const family of families){
      const o=document.createElement('option');o.value=family.id;o.textContent=family.label;group.append(o);
    }
    const facets=[
      ['deskDistrict','MiningDistrict'],
      ['deskSourceType','Type'],
      ['deskCommodityExact','Commodity']
    ];
    for(const [control,field] of facets){
      const values=new Map();
      for(const rec of records){
        const value=cleanFacet(rec.properties?.[field]);
        values.set(value,(values.get(value)||0)+1);
      }
      for(const [key,count] of [...values.entries()].sort((a,b)=>compareText(a[0],b[0]))){
        const o=document.createElement('option');
        o.value=key;o.textContent=(key==='unknown'?'Unrecorded':key)+' ('+count.toLocaleString()+')';
        $(control).append(o);
      }
    }
  }
  const map=$('map');
  const isVisible=()=>!document.hidden;
  const text=(tag,value,klass)=>{
    const e=document.createElement(tag);
    if(value!==null&&value!==undefined)e.textContent=String(value);
    if(klass)e.className=klass;
    return e;
  };
  const setText=(id,value)=>{const e=$(id);if(e)e.textContent=value;};
  const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:d,minimumFractionDigits:d}):'Unknown';
  const dist=m=>m===null||!Number.isFinite(m)?'unknown':m>=1000?fmt(m/1000,1)+' km':fmt(m,0)+' m';
  const safeFloat=v=>{const n=Number(v);return Number.isFinite(n)?n:null;};
  async function getVerified(url,sha){
    if(!window.isSecureContext||!crypto.subtle)throw Error('A secure, digest-capable origin is required');
    const r=await fetch(url,{cache:'no-store'});
    if(!r.ok)throw Error('Source not available: '+url);
    const data=await r.arrayBuffer();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)))
      .map(x=>x.toString(16).padStart(2,'0')).join('');
    if(digest!==sha)throw Error('Public research source digest mismatch: '+url);
    return JSON.parse(new TextDecoder().decode(data));
  }
  function tab(value){
    for(const name of ['explore','layers','legend','access','transect','sources','evidence']){
      const active=name===value;
      const btn=document.querySelector('[data-desk-tab="'+name+'"]');
      if(btn)btn.setAttribute('aria-selected',String(active));
      const panel=$('deskTab'+name[0].toUpperCase()+name.slice(1));
      if(panel)panel.classList.toggle('deskHidden',!active);
    }
  }
  function rows(){
    const q=$('deskSearch').value.toLowerCase().trim().slice(0,150);
    const county=$('deskCounty').value,sort=$('deskSort').value;
    const family=$('deskMineralFamily').value,deposit=$('deskDeposit').value;
    const district=$('deskDistrict').value,type=$('deskSourceType').value;
    const commodity=$('deskCommodityExact').value;
    const access=$('deskAccessType').value,limit=$('deskAccessDistance').value;
    const filter=window.SeraphGeoMineralFilter;
    let arr=records.filter(rec=>{
      const p=rec.properties||{};
      if(county!=='all'&&p.County!==county)return false;
      if(family!=='all'&&!filter?.getInfo(p.Commodity)?.matched.includes(family))return false;
      if(deposit!=='all'&&classifyDeposit(p.DepositType)!==deposit)return false;
      if(district!=='all'&&cleanFacet(p.MiningDistrict)!==district)return false;
      if(type!=='all'&&cleanFacet(p.Type)!==type)return false;
      if(commodity!=='all'&&cleanFacet(p.Commodity)!==commodity)return false;
      if(limit!=='all'){
        const n=proximity?.[p.MILO_ID]?.[access+'_m'];
        const finite=typeof n==='number'&&Number.isFinite(n)&&n>=0;
        if(limit==='unknown'){if(finite)return false;}
        else if(!finite||n>Number(limit))return false;
      }
      if(!q)return true;
      return [p.SiteName,p.Commodity,p.Type,p.DepositType,p.MiningDistrict,p.TopoMap24k,
              p.MILO_ID,p.OreMaterial,p.CommoditiesProduced,p.FullReference1]
       .some(x=>String(x||'').toLowerCase().includes(q));
    });
    const center=API.getState();
    if(sort==='road'||sort==='trail'){
      arr.sort((a,b)=>(proximity?.[a.properties.MILO_ID]?.[sort+'_m']??Infinity)-
                     (proximity?.[b.properties.MILO_ID]?.[sort+'_m']??Infinity)||
                     compareText(a.properties.SiteName,b.properties.SiteName));
    }else if(sort==='distance'){
      arr.sort((a,b)=>mapDistance(a,center.lat,center.lon)-mapDistance(b,center.lat,center.lon)||
                      compareText(a.properties.SiteName,b.properties.SiteName));
    }else{
      const fields={name:'SiteName',name_desc:'SiteName',commodity:'Commodity',district:'MiningDistrict',
                    deposit:'DepositType',county:'County'};
      const field=fields[sort]||'SiteName';
      arr.sort((a,b)=>{
        if(sort==='name'||sort==='name_desc'){
          const na=cleanFacet(a.properties?.SiteName)==='unknown',nb=cleanFacet(b.properties?.SiteName)==='unknown';
          if(na!==nb)return na?1:-1;
        }
        return compareText(a.properties?.[field],b.properties?.[field])*
          (sort==='name_desc'?-1:1)||compareText(a.properties.SiteName,b.properties.SiteName);
      });
    }
    filteredRecords=arr;
    const list=$('deskResults');list.replaceChildren();
    const rendered=arr.slice(0,showLimit);
    const count=arr.length.toLocaleString();
    setText('deskResultsCount',count+' historical records matched · showing '+rendered.length.toLocaleString()+
      '. Distances are straight line, not paths.');
    for(const rec of rendered){
      const p=rec.properties,button=text('button',null,'deskResult');
      button.type='button';button.setAttribute('role','listitem');
      const name=text('strong',p.SiteName&&p.SiteName!=='unnamed or NA'?p.SiteName:'Unnamed historical record');
      const meta=text('span',[p.Commodity||'Commodity unrecorded',p.County||'County unknown'].join(' · '));
      const note=text('small',[
        cleanFacet(p.MiningDistrict)==='unknown'?'District unrecorded':p.MiningDistrict,
        'Road '+dist(proximity?.[p.MILO_ID]?.road_m),
        'Trail '+dist(proximity?.[p.MILO_ID]?.trail_m)
      ].join('  ·  '));
      button.append(name,meta,note);
      button.addEventListener('click',()=>{
        const c=rec.geometry.coordinates;
        API.setView(c[1],c[0],Math.max(13.3,API.getState().zoom));
        window.dispatchEvent(new CustomEvent('seraph-geo-open-milo-id',{detail:{milo_id:p.MILO_ID}}));
      });
      list.append(button);
    }
    const more=$('deskMoreResults');
    more.hidden=showLimit>=arr.length;
    more.textContent='Show next '+Math.min(50,arr.length-rendered.length)+' records';
    window.dispatchEvent(new CustomEvent('seraph-geo-laptop-filter-update',{
      detail:{count:arr.length,showMap:$('deskMapMatches').checked,sort}}));
  }
  function drawMatches(){
    const layer=$('deskMatchCanvas'),ctx=layer.getContext('2d');
    const bounds=map.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
    if(!bounds.width||!bounds.height)return;
    const w=Math.round(bounds.width*dpr),h=Math.round(bounds.height*dpr);
    if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,bounds.width,bounds.height);
    visibleMatchClusters=0;
    if(!$('deskMapMatches').checked||filteredRecords.length===0)return;
    const v=API.getState(),ctr=API.projection(v.lat,v.lon),world=256*2**v.zoom,
          gap=v.zoom>=13?34:51,groups=new Map();
    for(const rec of filteredRecords){
      const c=rec.geometry?.coordinates;
      if(!Array.isArray(c))continue;
      const p=API.projection(c[1],c[0]);
      let dx=p.x-ctr.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
      const x=bounds.width/2+dx*world,y=bounds.height/2+(p.y-ctr.y)*world;
      if(x< -25||x>bounds.width+25||y< -25||y>bounds.height+25)continue;
      const key=Math.floor(x/gap)+'_'+Math.floor(y/gap);
      const item=groups.get(key);
      if(item){item.x+=x;item.y+=y;item.n++;}
      else groups.set(key,{x,y,n:1});
    }
    visibleMatchClusters=groups.size;
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
    for(const g of groups.values()){
      const x=g.x/g.n,y=g.y/g.n,cluster=g.n>1,rad=cluster?12:5;
      ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);
      ctx.fillStyle=cluster?'rgba(20,83,74,.91)':'rgba(36,128,108,.91)';
      ctx.strokeStyle='#e9ffed';ctx.lineWidth=cluster?2:1.5;ctx.fill();ctx.stroke();
      if(cluster){
        ctx.fillStyle='#fff';ctx.font='bold 10px system-ui';ctx.fillText(g.n>999?'999+':String(g.n),x,y+1);
      }
    }
    ctx.restore();
  }
  async function loadResearch(){
    try{
      const [source,prox]=await Promise.all([
        getVerified(SOURCE.occurrences.url,SOURCE.occurrences.sha),
        getVerified(SOURCE.routeScreen.url,SOURCE.routeScreen.sha)]);
      if(source.type!=='FeatureCollection'||source.features?.length!==3131||
         prox.schema!=='SERAPH_GEO_R19_MILO_USFS_NEAREST_SCREENING'||Object.keys(prox.results||{}).length!==3131)
        throw Error('Source schema or count mismatch');
      records=source.features;
      proximity=prox.results;
      installFacets();
      rows();
    }catch(e){
      loadError=String(e);
      setText('deskResultsCount','Research table unavailable: '+loadError);
    }
  }
  function changeControl(id,value){
    const e=$(id);if(!e||e.value===value)return;
    e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function changeCheck(id,checked){
    const e=$(id);if(!e||e.checked===checked)return;
    e.checked=checked;e.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function syncUI(){
    $('deskBasemap').value=$('baseSelect').value;
    $('deskTerrain').value=$('r19TerrainMode').value;
    $('deskLidar').value=$('r19LidarMode').value;
    for(const [desk,original] of [
      ['deskRoads','r19RoadToggle'],['deskTrails','r19TrailToggle'],
      ['deskBuildings','buildingsToggle'],['deskContacts','contactsToggle'],['deskManagement','r19SMAToggle']]){
      if($(original))$(desk).checked=$(original).checked;
    }
    $('deskConsent').checked=API.getOnlineTiles();
  }
  function preset(p){
    // R14.3 additive convenience views: never remove unrelated user-selected layers.
    if(p==='geology'){
      changeCheck('geologyToggle',true);changeCheck('contactsToggle',true);
      changeCheck('miloToggle',true);
      window.SeraphGeoTest?.setGeoLineVisible?.('faults',true);
    }else if(p==='satellite'){
      changeControl('baseSelect','aerial');
      // Keep existing terrain and LiDAR overlays as independent selections.
      changeCheck('r19RoadToggle',true);changeCheck('r19TrailToggle',true);
    }else if(p==='access'){
      changeCheck('r19RoadToggle',true);changeCheck('r19TrailToggle',true);
      window.SeraphGeoR143LandStatus?.setCategory?.('BLM',true);
    }
    window.SeraphGeoR13Claims?.setEnabled?.(true);
    syncUI();
  }
  function coordinates(){
    const vals=[safeFloat($('deskLat1').value),safeFloat($('deskLon1').value),
                safeFloat($('deskLat2').value),safeFloat($('deskLon2').value)];
    if(vals.some(x=>x===null))throw Error('Choose two map points or enter all four coordinates');
    const [a,b,c,d]=vals;
    for(const [lat,lon] of [[a,b],[c,d]]){
      if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<41.9||lat>43.1||lon< -124.3||lon> -122.05)
        throw Error('Point must be inside the southwest Oregon two-county work area');
    }
    return [{lat:a,lon:b},{lat:c,lon:d}];
  }
  function readEndpoints(){
    try{endpoint=coordinates();}catch{endpoint=[null,null];}
  }
  function pickPoint(e){
    if(!picking||e.target!==map)return;
    if(e.detail===0)return;
    const r=map.getBoundingClientRect(),s=API.getState(),world=256*2**s.zoom;
    if(!r.width||!r.height)return;
    const p=API.projection(s.lat,s.lon);
    const x=p.x+(e.clientX-r.left-r.width/2)/world;
    const y=p.y+(e.clientY-r.top-r.height/2)/world;
    const q=API.inverse(x,y);
    if(!Number.isFinite(q.lat)||!Number.isFinite(q.lon))return;
    const index=pointIndex%2;
    const suffix=String(index+1);
    $('deskLat'+suffix).value=q.lat.toFixed(6);
    $('deskLon'+suffix).value=q.lon.toFixed(6);
    endpoint[index]={lat:q.lat,lon:q.lon};
    pointIndex++;
    if(pointIndex%2===0){
      picking=false;map.classList.remove('deskPicking');
      $('deskPickRoute').textContent='Choose two points on the map';
      setText('deskPointStatus','Two points selected. Analyze the straight line to see elevation and mapped screening.');
    }else{
      setText('deskPointStatus','Start point set. Click again to choose the end point.');
    }
  }
  function profileGraph(profile){
    const c=$('deskProfile'),ctx=c.getContext('2d');
    ctx.clearRect(0,0,c.width,c.height);
    ctx.fillStyle='#0c2c2b';ctx.fillRect(0,0,c.width,c.height);
    if(!profile?.length)return;
    const points=profile.filter(x=>Number.isFinite(x.elevation_m));
    if(points.length<2)return;
    const left=46,right=c.width-12,top=20,bottom=c.height-37;
    const xMin=0,xMax=profile.at(-1).distance_m;
    let min=Math.min(...points.map(x=>x.elevation_m)),max=Math.max(...points.map(x=>x.elevation_m));
    const pad=Math.max(15,(max-min)*.1);min-=pad;max+=pad;
    const px=d=>left+(d-xMin)/(xMax-xMin)*(right-left);
    const py=z=>bottom-(z-min)/(max-min)*(bottom-top);
    ctx.strokeStyle='#315e54';ctx.lineWidth=1;ctx.font='12px system-ui';ctx.fillStyle='#a6c9b8';
    for(let i=0;i<=4;i++){
      const z=min+(max-min)*i/4,y=py(z);
      ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
      ctx.fillText(Math.round(z)+'m',4,y+4);
    }
    ctx.beginPath();ctx.strokeStyle='#b9f0bc';ctx.lineWidth=3;
    let first=true;
    for(const p of points){
      const x=px(p.distance_m),y=py(p.elevation_m);
      if(first){ctx.moveTo(x,y);first=false;}else ctx.lineTo(x,y);
    }
    ctx.stroke();
    ctx.fillStyle='#bcd6c8';ctx.font='12px system-ui';
    ctx.fillText('0 m',left,bottom+19);
    ctx.fillText(dist(xMax),right-75,bottom+19);
    ctx.fillText('USGS 30 m DEM · apparent elevation profile, not trail grade',left,15);
  }
  function researchMetric(key,value){
    const div=text('div',null,'deskMetric');
    div.append(text('span',key),text('strong',value));
    return div;
  }
  function researchList(items){
    const ul=text('ul',null,'deskDataList');
    for(const item of items)ul.append(text('li',item));
    return ul;
  }
  function renderAnalysis(data){
    const box=$('deskAnalysisResults');
    box.replaceChildren();
    const m=text('div',null,'deskMetrics');
    const t=data.terrain;
    m.append(
      researchMetric('Straight line',dist(data.horizontal_length_m)),
      researchMetric('Profile elevation',fmt(t.min_elev_m,0)+'–'+fmt(t.max_elev_m,0)+' m'),
      researchMetric('Apparent uphill',fmt(t.apparent_total_ascent_m,0)+' m'),
      researchMetric('Apparent max sample grade',fmt(t.apparent_max_abs_sample_grade_pct,1)+' %')
    );
    box.append(m);
    const s=data.screening;
    box.append(text('h3','Source-backed corridor screening'),
      researchList([
        'Historical building outlines within 60 m: '+(s.historic_building_footprints_within_60m.candidate_count??'not evaluated')+
          ' ('+s.historic_building_footprints_within_60m.state+')',
        'Mapped waterway intersections: '+s.mapped_osm_waterway_intersections,
        'DOGAMI mapped fault/contact line intersections: '+s.geologic_contact_crossings_approx,
        'Historical mineral records within 500 m: '+s.historic_mineral_records_within_500m,
        'Approximate management agencies intersected: '+(s.BLM_SMA_agency_categories_approx.join(', ')||'Not shown / unknown'),
        'USFS road from start / end: '+s.nearest_USFS_inventory_from_endpoints.road.map(x=>dist(x.distance_m)).join(' / '),
        'USFS trail from start / end: '+s.nearest_USFS_inventory_from_endpoints.trail.map(x=>dist(x.distance_m)).join(' / ')
      ])
    );
    const caution=text('p','NOT A NAVIGATION ROUTE. Source age, unknown ownership and seasonal access, private parcels, river crossings and obstacles require independent verification. Even zero mapped buildings does not mean a clear passage.','deskWarning');
    box.append(caution);
    profileGraph(data.profile);
  }
  async function analyze(){
    if(staticPreview){
      lastAnalysis=null;setText('deskAnalysisStatus','Local DEM analysis is unavailable in the public preview. No coordinates were sent.');
      $('deskAnalysisResults').replaceChildren();profileGraph(null);
      $('deskExportTransect').disabled=true;$('deskExportReport').disabled=true;return false;
    }
    $('deskAnalyze').disabled=true;
    lastAnalysis=null;
    setText('deskAnalysisStatus','Sampling the local DEM and checking mapped obstacles...');
    try{
      const [p1,p2]=coordinates();endpoint=[p1,p2];
      const q=new URLSearchParams({lat1:String(p1.lat),lon1:String(p1.lon),lat2:String(p2.lat),lon2:String(p2.lon)});
      const r=await fetch('/api/transect?'+q.toString(),{cache:'no-store'});
      const body=await r.json();
      if(!r.ok)throw Error(body.error||'Local terrain source unavailable');
      if(body.schema!=='SERAPH_GEO_R20_TERRAIN_TRANSECT_R0')throw Error('Unrecognized analysis receipt');
      lastAnalysis=body;
      renderAnalysis(body);
      setText('deskAnalysisStatus','Verified local analysis generated. This is straight-line research, not a safe route.');
      $('deskExportTransect').disabled=false;$('deskExportReport').disabled=false;
    }catch(e){
      setText('deskAnalysisStatus','Analysis blocked: '+String(e));
      $('deskAnalysisResults').replaceChildren();profileGraph(null);
      $('deskExportTransect').disabled=true;$('deskExportReport').disabled=true;
    }finally{$('deskAnalyze').disabled=false;}
  }
  function download(name,content,type){
    const blob=new Blob([content],{type});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function reportText(){
    if(!lastAnalysis)return '';
    const d=lastAnalysis,s=d.screening,t=d.terrain;
    return [
      '# Seraph Geo R20 — Desktop research transect',
      '', '**Classification:** Research-only straight-line transect, NOT an access route or permit',
      '',
      'Start: '+d.endpoints.start.lat+', '+d.endpoints.start.lon,
      'End: '+d.endpoints.end.lat+', '+d.endpoints.end.lon,
      'Approximate line distance: '+dist(d.horizontal_length_m),
      'Nominal source resolution: USGS 3DEP 30m',
      'Apparent ascent / descent: '+fmt(t.apparent_total_ascent_m,1)+' m / '+fmt(t.apparent_total_descent_m,1)+' m',
      'Apparent maximum sample grade: '+fmt(t.apparent_max_abs_sample_grade_pct,1)+'% (not trail grade)',
      'Historical structure screening: '+JSON.stringify(s.historic_building_footprints_within_60m),
      'Mapped OSM water crossing count: '+s.mapped_osm_waterway_intersections,
      'Geological contact crossings: '+s.geologic_contact_crossings_approx,
      'BLM SMA agency categories: '+s.BLM_SMA_agency_categories_approx.join(', '),
      '', '## Personal research notes (only exported when requested)',
      $('deskNotes').value.slice(0,6000),
      '', '## Limitations',
      ...d.warnings.map(w=>'- '+w),''
    ].join('\n');
  }
  function exportReport(){
    if(lastAnalysis)download('seraph_geo_r20_research_transect.md',reportText(),'text/markdown');
  }
  function exportGeo(){
    if(!lastAnalysis)return;
    const d=lastAnalysis;
    const feature={type:'Feature',properties:{classification:'HYPOTHETICAL_NOT_ROUTE',
      source:'Seraph Geo R20 desktop research transect',nominal_dem_m:30,
      length_m:d.horizontal_length_m,access_verified:false,notes:$('deskNotes').value.slice(0,3000)},
     geometry:{type:'LineString',coordinates:[
      [d.endpoints.start.lon,d.endpoints.start.lat],
      [d.endpoints.end.lon,d.endpoints.end.lat]]}};
    download('seraph_geo_r20_hypothetical_transect.geojson',
      JSON.stringify({type:'FeatureCollection',features:[feature]},null,2)+'\n','application/geo+json');
  }
  function drawTransect(){
    const overlay=$('deskSketchLayer'),ctx=overlay.getContext('2d'),r=map.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);
    if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
    const pts=endpoint.filter(Boolean);
    if(!pts.length)return;
    const s=API.getState(),center=API.projection(s.lat,s.lon),world=256*2**s.zoom;
    const xy=p=>{
      const a=API.projection(p.lat,p.lon);let dx=a.x-center.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
      return {x:r.width/2+dx*world,y:r.height/2+(a.y-center.y)*world};
    };
    const pixels=pts.map(xy);
    ctx.save();ctx.lineWidth=3;ctx.strokeStyle='#ef9a39';
    ctx.setLineDash([9,6]);
    if(pixels.length===2){
      ctx.beginPath();ctx.moveTo(pixels[0].x,pixels[0].y);ctx.lineTo(pixels[1].x,pixels[1].y);ctx.stroke();
    }
    for(let i=0;i<pixels.length;i++){
      const p=pixels[i];
      ctx.beginPath();ctx.arc(p.x,p.y,8,0,Math.PI*2);ctx.fillStyle='#fff8d5';ctx.fill();
      ctx.strokeStyle='#6d3e08';ctx.lineWidth=2;ctx.setLineDash([]);ctx.stroke();
      ctx.font='bold 13px system-ui';ctx.fillStyle='#ffffff';ctx.strokeStyle='#17372f';
      const label=i===0?'START':'END';ctx.lineWidth=3;
      ctx.strokeText(label,p.x+14,p.y-12);ctx.fillText(label,p.x+14,p.y-12);
    }
    ctx.restore();
  }
  function imageryTile(z,x,y){
    const n=2**z;
    if(z<=16)return 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/'+z+'/'+y+'/'+x;
    const world=40075016.68557849,off=world/2,step=world/n;
    const box=[x*step-off,off-(y+1)*step,(x+1)*step-off,off-y*step];
    const q=new URLSearchParams({f:'image',bbox:box.join(','),bboxSR:'3857',imageSR:'3857',size:'256,256',format:'jpg'});
    return 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?'+q;
  }
  function drawCompare(){
    const open=$('deskCompareToggle').checked;
    $('deskCompare').classList.toggle('deskHidden',!open);
    if(!open)return;
    const elem=$('deskCompareMap'),s=API.getState();
    if(!API.getOnlineTiles()){
      if(comparisonSig!=='NO_CONSENT'){
        elem.replaceChildren(text('p','Opt in to online map imagery in the Layers tab. The compare map will not contact a provider until you give consent.','deskMuted'));
        elem.firstChild.style.padding='23px';
        comparisonSig='NO_CONSENT';
      }
      return;
    }
    const r=elem.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const sig=[s.lat.toFixed(5),s.lon.toFixed(5),s.zoom.toFixed(2),Math.round(r.width),Math.round(r.height)].join(':');
    if(sig===comparisonSig)return;
    comparisonSig=sig;
    elem.replaceChildren();
    const z=Math.max(3,Math.min(18,Math.floor(s.zoom))),n=2**z;
    const center=API.projection(s.lat,s.lon),size=256*2**(s.zoom-z);
    const x0=Math.floor(center.x*n-r.width/(2*size))-1,x1=Math.ceil(center.x*n+r.width/(2*size))+1;
    const y0=Math.max(0,Math.floor(center.y*n-r.height/(2*size))-1);
    const y1=Math.min(n-1,Math.ceil(center.y*n+r.height/(2*size))+1);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const tx=(x%n+n)%n,img=document.createElement('img');
      img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';
      img.style.left=((x-center.x*n)*size+r.width/2)+'px';
      img.style.top=((y-center.y*n)*size+r.height/2)+'px';
      img.style.width=(size+.75)+'px';img.style.height=(size+.75)+'px';
      img.src=imageryTile(z,tx,y);
      elem.append(img);
    }
    const mark=text('div','+',null);
    mark.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:26px;color:#fff;text-shadow:0 1px 4px #000;pointer-events:none';
    elem.append(mark);
  }
  async function health(){
    // R13 map-first Studio static preview is intentionally source-backed but
    // does not pretend the qualified R20 desktop DEM/proximity API is running.
    if(staticPreview){
      const elem=$('deskHealth');
      if(elem){elem.replaceChildren();
        elem.append(text('strong','Static research preview · local GIS API unavailable'));
        elem.append(text('div','SHA-pinned 30m USGS terrain overview, DOGAMI/BLM datasets and saved lenses are available where verified.'));
        elem.append(text('div','Advanced zoom-level DEM and routing engine not qualified on this standalone preview.'));
        elem.append(text('div','External map imagery stays OFF unless explicitly enabled.'));
      }
      return;
    }
    try{
      const res=await fetch('/api/status',{cache:'no-store'});
      if(!res.ok)throw Error('Local GIS backend offline');
      metadata=await res.json();lastHealthCheck=metadata;
      const health=$('deskHealth');health.replaceChildren();
      health.append(text('strong','Private local GIS engine · Active'));
      for(const [key,value] of Object.entries(metadata.data_indexes||{}))
        health.append(text('div',key.replaceAll('_',' ')+' · '+Number(value).toLocaleString()));
      health.append(text('div','USGS 3DEP source DEM · '+metadata.terrain_resolution_m+'m grid · 2 counties'));
      health.append(text('div','Third-party imagery · '+(API.getOnlineTiles()?'SESSION CONSENT ENABLED':'OFF')));
    }catch(e){
      $('deskHealth').replaceChildren(text('strong','Local elevation/obstacle analysis unavailable: '+String(e)));
    }
  }
  function wire(){
    document.querySelectorAll('[data-desk-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.deskTab)));
    const facets=['deskSearch','deskCounty','deskSort','deskMineralFamily','deskDeposit','deskDistrict',
      'deskSourceType','deskCommodityExact','deskAccessType','deskAccessDistance'];
    for(const id of facets){
      $(id).addEventListener(id==='deskSearch'?'input':'change',()=>{
        showLimit=50;rows();lastMapFilterSignature='';
      });
    }
    $('deskMoreResults').addEventListener('click',()=>{showLimit+=50;rows();});
    $('deskMapMatches').addEventListener('change',()=>{lastMapFilterSignature='';rows();});
    $('deskResetFilters').addEventListener('click',()=>{
      $('deskSearch').value='';
      for(const id of ['deskCounty','deskMineralFamily','deskDeposit','deskDistrict',
        'deskSourceType','deskCommodityExact','deskAccessDistance'])$(id).value='all';
      $('deskAccessType').value='road';$('deskSort').value='name';
      $('deskMapMatches').checked=false;$('deskMoreFilters').open=false;
      showLimit=50;rows();lastMapFilterSignature='';
    });
    document.querySelectorAll('[data-desk-preset]').forEach(b=>b.addEventListener('click',()=>preset(b.dataset.deskPreset)));
    $('deskBasemap').addEventListener('change',()=>{changeControl('baseSelect',$('deskBasemap').value);syncUI();});
    $('deskTerrain').addEventListener('change',()=>changeControl('r19TerrainMode',$('deskTerrain').value));
    $('deskLidar').addEventListener('change',()=>changeControl('r19LidarMode',$('deskLidar').value));
    for(const [local,main] of [['deskRoads','r19RoadToggle'],['deskTrails','r19TrailToggle'],
      ['deskBuildings','buildingsToggle'],['deskContacts','contactsToggle'],['deskManagement','r19SMAToggle']]){
      $(local).addEventListener('change',event=>{
        changeCheck(main,$(local).checked);
        if(event.isTrusted&&(main==='r19RoadToggle'||main==='r19TrailToggle'))
          window.SeraphGeoR19Access?.persistUserChoice?.(main,$(local).checked);
      });
    }
    $('deskConsent').addEventListener('change',()=>{
      changeCheck('r5ExplorerOnlineTiles',$('deskConsent').checked);
      $('deskConsent').checked=API.getOnlineTiles();comparisonSig='';
      drawCompare();health();
    });
    $('deskShowFullLayers').addEventListener('click',()=>$('layersBtn').click());
    $('deskCompareToggle').addEventListener('change',()=>{comparisonSig='';drawCompare();});
    $('deskCompareClose').addEventListener('click',()=>{$('deskCompareToggle').checked=false;drawCompare();});
    $('deskPickRoute').addEventListener('click',()=>{
      picking=!picking;pointIndex=0;
      if(picking){endpoint=[null,null];$('deskLat1').value='';$('deskLon1').value='';$('deskLat2').value='';$('deskLon2').value='';
        setText('deskPointStatus','Click a START location, then an END location on the map.');
        $('deskPickRoute').textContent='Cancel map point picking';
      }else{$('deskPickRoute').textContent='Choose two points on the map';}
      map.classList.toggle('deskPicking',picking);
    });
    map.addEventListener('click',pickPoint,false);
    for(const id of ['deskLat1','deskLon1','deskLat2','deskLon2'])$(id).addEventListener('input',readEndpoints);
    $('deskAnalyze').addEventListener('click',analyze);
    $('deskClear').addEventListener('click',()=>{
      picking=false;pointIndex=0;endpoint=[null,null];lastAnalysis=null;
      map.classList.remove('deskPicking');
      for(const id of ['deskLat1','deskLon1','deskLat2','deskLon2'])$(id).value='';
      $('deskAnalyze').disabled=false;$('deskExportTransect').disabled=true;$('deskExportReport').disabled=true;
      $('deskPickRoute').textContent='Choose two points on the map';
      $('deskAnalysisResults').replaceChildren();profileGraph(null);
      setText('deskPointStatus','No points selected.');setText('deskAnalysisStatus','Ready.');
    });
    $('deskExportReport').addEventListener('click',exportReport);
    $('deskExportTransect').addEventListener('click',exportGeo);
    $('deskRefreshHealth').addEventListener('click',health);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&picking){
        picking=false;map.classList.remove('deskPicking');$('deskPickRoute').textContent='Choose two points on the map';
      }
    });
    window.addEventListener('resize',()=>{comparisonSig='';drawTransect();drawCompare();});
  }
  let periodic=null;
  function loop(){
    if(!isVisible())return;
    drawTransect();
    drawMatches();
    const s=API.getState();
    if($('deskSort').value==='distance'){
      const newKey=[s.lat.toFixed(3),s.lon.toFixed(3)].join(',');
      if(newKey!==lastMapFilterSignature){lastMapFilterSignature=newKey;rows();}
    }
    const sig=[s.lat.toFixed(5),s.lon.toFixed(5),s.zoom.toFixed(2),API.getOnlineTiles()].join('/');
    if(sig!==lastCameraSig){
      lastCameraSig=sig;drawCompare();
    }
  }
  function init(){
    wire();syncUI();tab('explore');profileGraph(null);
    loadResearch();health();
    // One bounded loop while page is visible; no background computer monitoring or network polling.
    periodic=setInterval(loop,650);
    window.addEventListener('pagehide',()=>{if(periodic)clearInterval(periodic);});
  }
  window.SeraphGeoLaptop={
    getState:()=>({researchLoaded:records.length,proximityLoaded:!!proximity,health:metadata?.state||'UNKNOWN',
      filteredRecords:filteredRecords.length,mapMatches:$('deskMapMatches').checked,
      visibleMatchClusters,sort:$('deskSort').value,filterGroup:$('deskMineralFamily').value,
      picking,pointCount:endpoint.filter(Boolean).length,analyzed:!!lastAnalysis,
      compareActive:$('deskCompareToggle').checked,onlineAllowed:API.getOnlineTiles(),error:loadError}),
    chooseTab:tab,setPreset:preset,analyze,getFilteredRecords:()=>filteredRecords.map(r=>r.properties.MILO_ID),
    setEndpoints:(a,b)=>{
      for(const [i,p] of [[1,a],[2,b]]){$('deskLat'+i).value=String(p.lat);$('deskLon'+i).value=String(p.lon);}
      endpoint=[a,b];return true;
    },
    analysis:()=>lastAnalysis
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
