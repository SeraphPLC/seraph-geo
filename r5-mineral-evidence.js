/* R5 mineral evidence: source-bound site facts and a SEPARATE assay archive.
   No assay is automatically assigned to any mapped pin. No coordinates upload. */
'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const drawer=document.querySelector('#drawer .panelContent');
  if(!drawer)return;
  let siteIndex=null,guide=null,assays=null,assayPromise=null,loadError='',documents=null,docsError='';
  const E=(tag,txt,cls)=>{
    const node=document.createElement(tag);
    if(txt!==undefined&&txt!==null)node.textContent=String(txt);
    if(cls)node.className=cls;
    return node;
  };
  const isGenericName=s=>!s||['mine','prospect','quarry','borrow pit','adit','placer','gold mine','gold prospect','unnamed or na','gravel pit'].includes(s.trim().toLowerCase());
  const src='https://www.oregon.gov/dogami/pubs/Pages/dds/p-MILO-4.aspx';
  const assaysUrl='https://www.oregon.gov/dogami/milo/Pages/assay-returns.aspx';
  const addLine=(parent,label,value)=>{
    if(value===null||value===undefined||String(value).trim()==='')return;
    const p=E('p',undefined,'r5EvidenceLine');
    p.append(E('strong',label+': '),document.createTextNode(String(value)));
    parent.append(p);
  };
  const addLink=(parent,url,title)=>{
    const a=E('a',title,'r5EvidenceLink');
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    parent.append(a);
  };
  async function getJSON(url){
    const response=await fetch(url);
    if(!response.ok)throw Error(url+' HTTP '+response.status);
    return response.json();
  }
  const sitePromise=Promise.all([
    getJSON('./data/r5-site-evidence.json'),
    getJSON('./data/r5-mineral-field-guide.json')
  ]).then(parts=>{
    if(parts[0].metadata.count!==3131||parts[1].minerals.length!==12)throw Error('Site evidence count mismatch');
    siteIndex=parts[0].by_milo_id;guide=parts[1].minerals;
  }).catch(e=>{loadError=String(e);});
  const docsPromise=getJSON('./data/r5-official-documents.json').then(d=>{
    if(d.metadata.count_sites!==3131||d.metadata.distinct_documents!==974)throw Error('Official document count mismatch');
    documents=d;
  }).catch(e=>{docsError=String(e);});
  function allGuideItems(ore,commodity){
    const txt1=String(ore||'').toLowerCase();
    const txt2=String(commodity||'').toLowerCase();
    return (guide||[]).filter(g=>g.match.some(k=>txt1.includes(k)||txt2.includes(k))).slice(0,3);
  }
  function renderSite(body,props){
    const box=E('section',undefined,'r5Evidence');
    box.setAttribute('aria-label','R5 site evidence');
    body.append(box);
    const populate=()=>{
      if(!box.isConnected)return;
      box.replaceChildren(E('h3','Mineral Field Profile'));
      if(!siteIndex){
        box.append(E('p','Source enrichment unavailable or still loading; no site-specific grade is implied.','subtle'));
        if(loadError)box.append(E('p',loadError,'warning'));
        return;
      }
      const p=siteIndex[props.MILO_ID];
      if(!p){
        box.append(E('p','No matching source identifier. No information has been transferred from another site.','warning'));
        return;
      }
      const tag=E('p','MILO-4 source record '+props.MILO_ID+' — historical geology, not a field assay.','r5EvidenceProvenance');
      box.append(tag);
      addLine(box,'Recorded ore/minerals',p.OreMaterial||'Not specified in source');
      addLine(box,'Deposit form',p.DepositType||'Not specified');
      addLine(box,'Host lithology',p.ThematicLithology||'Not specified');
      addLine(box,'Mapped rock unit',p.MapUnitName||'Not specified');
      addLine(box,'Rock type',p.ThematicRockType||'Not specified');
      if(p.WorkingsDescription)addLine(box,'Historical workings',p.WorkingsDescription);
      const g=allGuideItems(p.OreMaterial,p.Commodity);
      if(g.length){
        box.append(E('h4','Typical appearance — general mineral information'));
        for(const item of g){
          const card=E('div',undefined,'r5GuideCard');
          card.append(E('strong',item.name));
          addLine(card,'Usually found as',item.forms);
          addLine(card,'Appearance',item.appearance);
          addLine(card,'Common host',item.host);
          card.append(E('p',item.note,'subtle'));
          box.append(card);
        }
      }else{
        box.append(E('p','There is no validated visual-identification guide for this commodity in the current offline reference library.','subtle'));
      }
      if(p.FullReference1){
        box.append(E('h4','Original cited source'));
        box.append(E('p',String(p.FullReference1),'r5EvidenceReference'));
      }
      if(documents){
        const refs=documents.by_milo_id[props.MILO_ID]||[];
        if(refs.length){
          box.append(E('h4','Official historical documents ('+refs.length+')'));
          const list=E('div',undefined,'r5OfficialDocs');
          const show=(items)=>{
            for(const ref of items){
              const d=documents.documents[ref.document_id];
              if(!d||!d.url)continue;
              const line=E('p',undefined,'r5OfficialDocLink');
              addLink(line,d.url,d.title||ref.document_id);
              const suffix=[ref.kind==='large_format_map'?'Historic mine map':'County mining record',d.year||'',d.scale||''].filter(Boolean).join(' · ');
              if(suffix)line.append(E('small',suffix));
              list.append(line);
            }
          };
          show(refs.slice(0,6));
          if(refs.length>6){
            const more=E('button','Show remaining '+(refs.length-6)+' official references','secondary');
            more.type='button';more.addEventListener('click',()=>{show(refs.slice(6));more.remove();});
            list.append(more);
          }
          box.append(list);
          box.append(E('p','These links are official DOGAMI site-document relationships, not analytical sample-to-pin matches. Linked scans require internet and may contain personal information. Their contents have not been independently authenticated.','subtle'));
        }
      }else if(docsError){
        box.append(E('p','Historical source document index unavailable.','subtle'));
      }
      const crystal=window.SeraphGeoCrystalStream?.getCrystalEvidence(props.MILO_ID);
      if(crystal){
        const labels={1:'MILO commodity reports mineral/gem material',2:'MILO ore material identifies mineral, crystal form unknown',3:'Geologic host association only; no crystal reported'};
        box.append(E('h4','Crystal and collectible mineral research'));
        addLine(box,'Evidence tier',labels[crystal.tier]||'Unspecified');
        addLine(box,'Source identification',crystal.source_ore_material||crystal.source_commodity||crystal.source_deposit_type);
        box.append(E('p','This does NOT establish a crystal pocket, display-quality size, mineral concentration, recovery probability or collecting permission.','warning'));
      }
      const warn=E('p','No verified concentration is attached to this pin. Historical assays use separate sample locations, often generalized to a PLSS section or county. Do not enter mines or treat map points as collecting permission.','warning');
      box.append(warn);
      const button=E('button','Explore historical assay records','secondary r5EvidenceButton');
      button.type='button';
      button.addEventListener('click',()=>openAssays(!isGenericName(props.SiteName)?props.SiteName:'',props.County||''));
      box.append(button);
      const source=E('p',undefined,'subtle');
      addLink(source,src,'DOGAMI MILO-4 site source');
      box.append(source);
    };
    populate();
    if(!siteIndex)sitePromise.then(populate);
    if(!documents)docsPromise.then(populate);
    if(!window.SeraphGeoCrystalStream?.getState().ready)window.addEventListener('seraph-geo-crystal-index-ready',populate,{once:true});
  }
  const section=E('section',undefined,'r5AssaySection');
  section.setAttribute('aria-label','Historical assay archive');
  section.append(E('h3','Historical assays — separate evidence archive'));
  section.append(E('p','8,865 Jackson/Josephine historical samples. A sample is not an assay of the nearest map pin. All results are historical and location precision varies.','subtle'));
  const toggle=E('button','Browse measured concentrations and sample descriptions','secondary');
  toggle.type='button';toggle.setAttribute('aria-expanded','false');
  section.append(toggle);
  const controls=E('div',undefined,'r5AssayControls hidden');
  const label=E('label','Mine, claim, district or rock description','fieldLabel');
  label.htmlFor='r5AssayQuery';
  const search=E('input');search.id='r5AssayQuery';search.type='search';
  search.placeholder='e.g. Bumcom, chromite, quartz vein';
  search.autocomplete='off';search.spellcheck=false;
  const countyLabel=E('label','County','fieldLabel');countyLabel.htmlFor='r5AssayCounty';
  const county=E('select');county.id='r5AssayCounty';
  for(const [value,text] of [['','Both counties'],['Jackson','Jackson County'],['Josephine','Josephine County']]){
    const opt=E('option',text);opt.value=value;county.append(opt);
  }
  const message=E('p','Open the archive, then enter at least two characters to search.','subtle');
  message.id='r5AssayStatus';message.setAttribute('role','status');
  const results=E('div',undefined,'r5AssayResults');
  controls.append(label,search,countyLabel,county,message,results);
  const caution=E('p','Original source codes such as N, L, BL and R5 are not numerical zeroes; no grade averaging or inferred reserve is performed. Sample locations may be generalized; grab samples are selective and must not be averaged into an ore reserve.','warning');
  controls.append(caution);
  const a=E('p',undefined,'subtle');addLink(a,assaysUrl,'DOGAMI historical assay archive');controls.append(a);
  section.append(controls);drawer.append(section);
  function unit(field){
    if(field.endsWith('_oz_T'))return 'oz/ton (source notation)';
    if(field.endsWith('_PPB'))return 'ppb';
    if(field.endsWith('_PPM_S'))return 'ppm (spectrograph)';
    if(field.endsWith('_Percent'))return '%';
    return 'source unit';
  }
  function displayMetric(field,raw){
    const v=String(raw).trim();
    const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(v);
    return field.replaceAll('_',' ')+' = '+v+' '+unit(field)+(numeric?'':' (source code/qualifier; not quantified)');
  }
  function sampleCard(r){
    const item=E('article',undefined,'r5AssayCard');
    const head=[r.Mine,r.Claim,r.District,r.County].filter(Boolean).join(' · ');
    item.append(E('strong',head||'Unnamed historical sample'));
    addLine(item,'Archive sample',r.OBJECTID);
    if(r.Type)addLine(item,'Sample type',r.Type);
    if(r.Description)addLine(item,'As described',r.Description);
    const plss=[r.Township,r.Range,r.Section].filter(Boolean).join(' / ');
    if(plss)addLine(item,'Historic township/range/section',plss+' (not a surveyed sample pin)');
    const measures=Object.entries(r.measurements||{});
    if(measures.length){
      const n=E('ul',undefined,'r5AssayMeasurements');
      for(const [field,raw] of measures.slice(0,12))n.append(E('li',displayMetric(field,raw)));
      item.append(n);
      if(measures.length>12)item.append(E('p','Additional reported fields: '+(measures.length-12),'subtle'));
    }else item.append(E('p','No populated selected chemical fields for this record.','subtle'));
    if(r.SourcePDF){
      const link=E('p',undefined,'subtle');
      addLink(link,r.SourcePDF,'Open original DOGAMI assay scan (online)');
      item.append(link);
      item.append(E('p','Original form may contain historical client information; not cached in this app.','subtle'));
    }
    return item;
  }
  function searchAssays(){
    if(!assays)return;
    const q=search.value.trim().toLowerCase();
    results.replaceChildren();
    if(q.length<2){message.textContent='Enter two or more characters to search the offline archive.';return;}
    const selected=[];
    let total=0;
    for(const r of assays){
      if(county.value&&r.County!==county.value)continue;
      const hay=[r.Mine,r.Claim,r.District,r.Description].join(' ').toLowerCase();
      if(hay.includes(q)){
        total++;
        if(selected.length<25)selected.push(r);
      }
    }
    message.textContent=total+' historical assay records match; displaying '+selected.length+'. No map-pin association has been inferred.';
    for(const r of selected)results.append(sampleCard(r));
  }
  function loadAssays(){
    if(assayPromise)return assayPromise;
    assayPromise=getJSON('./data/r5-historical-assays.json').then(d=>{
      if(d.metadata.count!==8865||d.records.length!==8865)throw Error('Historical assay count mismatch');
      assays=d.records;
      return d;
    }).catch(e=>{assayPromise=null;message.textContent='Historical assay archive unavailable: '+String(e);throw e;});
    return assayPromise;
  }
  async function openAssays(q='',countyValue=''){
    $('detail').classList.add('hidden');
    $('places').classList.add('hidden');
    $('drawer').classList.remove('hidden');
    $('backdrop').classList.remove('hidden');
    controls.classList.remove('hidden');toggle.setAttribute('aria-expanded','true');
    search.value=q;county.value=['Jackson','Josephine'].includes(countyValue)?countyValue:'';
    message.textContent='Loading offline archive…';
    try{await loadAssays();searchAssays();}catch{}
    section.scrollIntoView({block:'start',behavior:'auto'});
    search.focus();
  }
  toggle.addEventListener('click',()=>{
    if(!controls.classList.contains('hidden')){controls.classList.add('hidden');toggle.setAttribute('aria-expanded','false');return;}
    openAssays();
  });
  search.addEventListener('input',searchAssays);
  county.addEventListener('change',searchAssays);
  // Optional visual field guide: general identification hints only, never site evidence.
  const visuals=E('section',undefined,'r5AssaySection');
  visuals.setAttribute('aria-label','Appearance field guide');
  visuals.append(E('h3','Find a mineral by appearance'));
  visuals.append(E('p','Search general descriptions: orange, green, flakes, grains, quartz, massive, vein. Appearance alone cannot verify a mineral or assay.','subtle'));
  const vInput=E('input');vInput.type='search';vInput.id='r5AppearanceQuery';
  vInput.placeholder='Describe the rock or shape';vInput.setAttribute('aria-label','Mineral appearance or rock color');vInput.autocomplete='off';vInput.spellcheck=false;
  const vStatus=E('p','Enter two or more characters.','subtle');vStatus.setAttribute('role','status');
  const vList=E('div',undefined,'r5AssayResults');
  visuals.append(vInput,vStatus,vList);drawer.append(visuals);
  function searchAppearance(){
    vList.replaceChildren();
    const q=vInput.value.trim().toLowerCase();
    if(q.length<2){vStatus.textContent='Enter two or more characters.';return;}
    if(!guide){vStatus.textContent='Field guide still loading or unavailable.';return;}
    const matched=guide.filter(g=>[g.name,g.forms,g.appearance,g.host,g.note].some(v=>String(v).toLowerCase().includes(q)));
    vStatus.textContent=matched.length+' general mineral guides match; not proof of this mineral at a site.';
    for(const g of matched){
      const card=E('article',undefined,'r5AssayCard');
      card.append(E('strong',g.name));
      addLine(card,'Typical form',g.forms);
      addLine(card,'Color and texture',g.appearance);
      card.append(E('p',g.note,'subtle'));
      vList.append(card);
    }
  }
  vInput.addEventListener('input',searchAppearance);
  sitePromise.then(()=>{if(vInput.value.length>=2)searchAppearance();});
  window.SeraphGeoMineralEvidence={
    render:renderSite,openAssays,
    testAppearance:q=>{vInput.value=q;searchAppearance();return {count:vList.children.length,status:vStatus.textContent};},
    testState:()=>({sites:siteIndex?Object.keys(siteIndex).length:0,guide:guide?.length||0,
      assayCount:assays?.length||0,assayReady:!!assays,loadError:loadError||null,
      officialDocuments:documents?Object.keys(documents.documents).length:0,linkedSites:documents?Object.keys(documents.by_milo_id).length:0,docsError:docsError||null,
      visibleResults:results.children.length,searchStatus:message.textContent}),
    testQuery:(q,c)=>{search.value=q;county.value=c||'';searchAssays();return message.textContent;}
  };
})();
