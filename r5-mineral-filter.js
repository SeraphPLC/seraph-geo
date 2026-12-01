/* R5 historical-commodity marker priority and tactile mineral-family filter.
 * A rank is an indicative DISPLAY ORDER, never measured ore value/grade/reserves.
 * No current market prices, grades or mining economics are inferred.
 */
'use strict';
(()=>{
 const groups=[
  {id:'gold',label:'Gold',color:'#ffcf3c',text:'#1c291e',priority:110,re:/\bgold\b|\bau\b/i},
  {id:'pgm',label:'Platinum-group metals',color:'#f38bd6',text:'#2a102c',priority:105,re:/platinum|palladium|rhodium|iridium|osmium|ruthenium|\bpt\b|\bpd\b/i},
  {id:'silver',label:'Silver',color:'#e1edff',text:'#172b38',priority:100,re:/\bsilver\b|\bag\b/i},
  {id:'gem',label:'Gem / ornamental',color:'#65d9fc',text:'#14323f',priority:90,re:/\b(gemstones?|gemstone material|quartz crystal|rock crystal|optical calcite|amethyst|zeolite|feldspar|opal|agate|jasper|chalcedony|jade|garnet|chrysoprase|turquoise|josephinite)\b/i},
  {id:'copper',label:'Copper',color:'#20d8c0',text:'#12342c',priority:80,re:/\bcopper\b|\bcu\b/i},
  {id:'nickel',label:'Nickel / cobalt',color:'#b5a2ff',text:'#211635',priority:75,re:/\b(nickel|cobalt)\b/i},
  {id:'chromium',label:'Chromium / chromite',color:'#67e98f',text:'#133020',priority:70,re:/\b(chromium|chromite)\b/i},
  {id:'tungsten',label:'Tungsten / molybdenum',color:'#ffb36a',text:'#372410',priority:67,re:/\b(tungsten|molybdenum|scheelite|wolframite)\b/i},
  {id:'manganese',label:'Iron / manganese',color:'#fa9569',text:'#3a2115',priority:55,re:/\b(manganese|iron|hematite|magnetite)\b/i},
  {id:'other-metal',label:'Other metals',color:'#fb718e',text:'#371521',priority:50,re:/\b(mercury|antimony|arsenic|uranium|lead|zinc|tin|bismuth|rare earth|thorium|tellurium|beryllium|niobium|tantalum)\b/i},
  {id:'industrial',label:'Industrial / aggregate',color:'#aabbad',text:'#192a24',priority:20,re:/\b(stone|crushed|aggregate|sand|gravel|limestone|cement|clay|talc|soapstone|asbestos|silica|quartz|feldspar|diatomite|perlite|dolomite|gypsum|pumice|peat|marble|granite|basalt|serpentine|serpentinite|building material)\b/i},
  {id:'unclassified',label:'Unclassified / unspecified',color:'#bec5d0',text:'#1c2430',priority:0,re:/.*/i}
 ];
 const byId=Object.assign(Object.create(null),Object.fromEntries(groups.map(x=>[x.id,x])));
 const exactProfiles=[
  {id:'gold',label:'Gold',group:'Precious metals',re:/\b(?:gold|au|auriferous)\b/i},
  {id:'silver',label:'Silver',group:'Precious metals',re:/\b(?:silver|ag|argentiferous)\b/i},
  {id:'platinum',label:'Platinum',group:'Precious metals',re:/\b(?:platinum|pt|palladium|pd)\b/i},
  {id:'copper',label:'Copper',group:'Base metals',re:/\b(?:copper|cu|chalcopyrite|malachite|azurite)\b/i},
  {id:'tin',label:'Tin',group:'Base metals',re:/\b(?:tin|sn|cassiterite|casseterite)\b/i},
  {id:'nickel',label:'Nickel',group:'Base metals',re:/\b(?:nickel|ni|awaruite)\b/i},
  {id:'chromite',label:'Chromite',group:'Base metals',re:/\b(?:chromium|chromite|chrome ore)\b/i},
  {id:'tungsten',label:'Tungsten',group:'Base metals',re:/\b(?:tungsten|scheelite|wolframite)\b/i},
  {id:'iron',label:'Iron',group:'Base metals',re:/\b(?:iron|hematite|magnetite)\b/i},
  {id:'lead',label:'Lead',group:'Base metals',re:/\b(?:lead|galena|pb)\b/i},
  {id:'zinc',label:'Zinc',group:'Base metals',re:/\b(?:zinc|sphalerite|zn)\b/i},
  {id:'quartz',label:'Quartz',group:'Rockhounding',re:/\b(?:quartz|rock crystal)\b/i},
  {id:'agate',label:'Agate',group:'Rockhounding',re:/\bagates?\b/i},
  {id:'jasper',label:'Jasper',group:'Rockhounding',re:/\bjaspers?\b/i},
  {id:'opal',label:'Opal',group:'Rockhounding',re:/\bopals?\b/i},
  {id:'jade',label:'Jade',group:'Rockhounding',re:/\b(?:jade|nephrite|jadeite)\b/i},
  {id:'garnet',label:'Garnet',group:'Rockhounding',re:/\bgarnets?\b/i},
  {id:'feldspar',label:'Feldspar',group:'Rockhounding',re:/\b(?:feldspar|moonstone|labradorite)\b/i},
  {id:'coal',label:'Coal',group:'Other geology',re:/\b(?:coal|lignite|anthracite)\b/i}
 ];

 // Extended economic/mineralogy vocabulary, NOT confirmed local deposits.
 // Matching is restricted to DOGAMI Commodity/OreMaterial evidence fields.
 const expandedGroups={
  'Precious metals':'Palladium,Rhodium,Iridium,Osmium,Ruthenium',
  'Base metals':'Aluminum,Cobalt,Manganese,Molybdenum,Antimony,Bismuth,Cadmium,Mercury,Arsenic,Magnesium,Strontium',
  'Battery and strategic metals':'Lithium,Beryllium,Cesium,Gallium,Germanium,Indium,Niobium,Tantalum,Vanadium,Titanium,Zirconium,Hafnium,Rhenium,Selenium,Tellurium,Rubidium,Graphite',
  'Rare earth elements':'Rare earths,Scandium,Yttrium,Lanthanum,Cerium,Praseodymium,Neodymium,Promethium,Samarium,Europium,Gadolinium,Terbium,Dysprosium,Holmium,Erbium,Thulium,Ytterbium,Lutetium',
  'Rare earth source minerals':'Monazite,Bastnaesite,Xenotime,Allanite,Eudialyte',
  'Radioactive minerals':'Uranium,Thorium,Radium',
  'Industrial and construction':'Barite,Borates,Fluorspar,Gypsum,Limestone,Dolomite,Calcite,Mica,Potash,Phosphate,Salt,Sulfur,Talc,Bentonite,Kaolin,Clay,Diatomite,Perlite,Pumice,Zeolite,Industrial silica,Sand and gravel,Dimension stone,Serpentine,Asbestos,Peat,Vermiculite,Wollastonite,Kyanite,Corundum,Olivine,Pyrite,Soda ash',
  'Rockhounding':'Chalcedony,Amethyst,Citrine,Rose quartz,Smoky quartz,Clear quartz crystal,Geodes,Onyx,Obsidian,Petrified wood,Tourmaline,Beryl,Emerald,Aquamarine,Topaz,Sapphire,Ruby,Spinel,Turquoise,Peridot,Sunstone,Moonstone,Labradorite,Chrysoprase,Rhodonite,Malachite,Azurite,Lapis lazuli,Josephinite,Diamond,Meteorites',
  'Sulfides and sulfosalts':'Chalcopyrite,Bornite,Chalcocite,Covellite,Enargite,Tetrahedrite,Tennantite,Pyrrhotite,Marcasite,Pentlandite,Millerite,Cobaltite,Arsenopyrite,Sphalerite,Galena,Stibnite,Bismuthinite,Molybdenite,Cinnabar,Realgar,Orpiment,Acanthite,Argentite,Proustite,Pyrargyrite,Stephanite,Boulangerite,Jamesonite,Safflorite,Skutterudite,Nickeline,Violarite,Gersdorffite,Calaverite,Sylvanite',
  'Oxides and hydroxides':'Magnetite,Hematite,Goethite,Limonite,Ilmenite,Rutile,Anatase,Brookite,Spinel,Chromite,Cassiterite,Cuprite,Tenorite,Pyrolusite,Birnessite,Manganite,Psilomelane,Diaspore,Boehmite,Gibbsite,Lepidocrocite,Brucite,Baddeleyite,Franklinite,Perovskite,Columbite,Wolframite,Scheelite',
  'Silicates and rock formers':'Albite,Anorthite,Orthoclase,Microcline,Sanidine,Plagioclase,Nepheline,Leucite,Forsterite,Fayalite,Augite,Diopside,Enstatite,Hornblende,Actinolite,Tremolite,Glaucophane,Lawsonite,Epidote,Zoisite,Prehnite,Chlorite,Biotite,Muscovite,Phlogopite,Sericite,Jadeite,Nephrite,Apophyllite,Andalusite,Sillimanite,Staurolite,Almandine,Grossular,Andradite,Pyrope,Spessartine,Uvarovite,Vesuvianite,Titanite,Datolite,Wollastonite,Serpentine,Chrysotile',
  'Carbonates and sulfates':'Aragonite,Siderite,Rhodochrosite,Smithsonite,Cerussite,Witherite,Magnesite,Strontianite,Anhydrite,Anglesite,Jarosite,Alunite,Epsomite,Chalcanthite,Melanterite,Brochantite,Barytocalcite,Huntite,Hydromagnesite,Dolomite',
  'Phosphates and halides':'Apatite,Wavellite,Variscite,Vivianite,Lazulite,Pyromorphite,Mimetite,Vanadinite,Halite,Fluorite,Sylvite,Cryolite,Chlorargyrite,Boleite,Carnallite,Autunite,Pyrochlore',
  'Rare radioactive species':'Uraninite,Pitchblende,Carnotite,Autunite,Torbernite,Coffinite,Brannerite,Tyuyamunite,Thorite,Thorianite,Samarskite,Betafite,Uranophane,Schoepite,Meta-autunite,Boltwoodite,Curite,Gummite,Zippeite,Euxenite,Fergusonite',
  'Rare gems and collectors':'Ametrine,Kunzite,Hiddenite,Morganite,Alexandrite,Tanzanite,Larimar,Sugilite,Charoite,Pectolite,Benitoite,Danburite,Dioptase,Crocoite,Cavansite,Astrophyllite,Ajoite,Chrysocolla,Chrysanthemum stone,Seraphinite,Moldavite,Neptunite,Axinite,Scolecite,Thomsonite,Heulandite,Stilbite,Analcime,Natrolite,Petalite,Spodumene,Lepidolite,Pollucite'
 };
 const expandedAliases={
  uranium:'uraninite,pitchblende,carnotite,autunite,torbernite,coffinite,brannerite,tyuyamunite',
  thorium:'thorite,thorianite',
  aluminum:'aluminium,bauxite,gibbsite,boehmite',
  lithium:'spodumene,lepidolite,petalite,amblygonite',
  cobalt:'cobaltite,erythrite',manganese:'pyrolusite',molybdenum:'molybdenite',
  antimony:'stibnite',bismuth:'bismuthinite',cadmium:'greenockite',mercury:'cinnabar,quicksilver',
  arsenic:'arsenopyrite,realgar,orpiment',magnesium:'magnesite,brucite',
  strontium:'celestite,celestine,strontianite',beryllium:'bertrandite,phenakite',
  cesium:'caesium,pollucite',germanium:'germanite',indium:'roquesite',
  niobium:'columbium,pyrochlore,columbite',tantalum:'tantalite',
  vanadium:'vanadinite,roscoelite',titanium:'ilmenite,rutile,leucoxene',
  zirconium:'zircon,baddeleyite',tellurium:'telluride,calaverite,sylvanite',
  graphite:'graphitic carbon','rare-earths':'rare earth,rare-earth,lanthanide,REE,rare earth oxides',
  bastnaesite:'bastnasite,bastnäsite',barite:'baryte,barytes',
  borates:'borate,borax,ulexite,kernite,colemanite',fluorspar:'fluorite',
  gypsum:'anhydrite,selenite',limestone:'calcareous stone',dolomite:'dolostone',
  mica:'muscovite,biotite,phlogopite',potash:'sylvite,carnallite',
  phosphate:'phosphorite,apatite',salt:'halite,rock salt,sodium chloride',
  sulfur:'sulphur',talc:'soapstone,steatite',bentonite:'montmorillonite',
  kaolin:'kaolinite,china clay',diatomite:'diatomaceous earth',
  zeolite:'clinoptilolite','industrial-silica':'silica,silica sand,quartz sand',
  'sand-and-gravel':'sand,gravel,aggregate','dimension-stone':'building stone,crushed stone',
  serpentine:'serpentinite',asbestos:'chrysotile,amosite,crocidolite',
  kyanite:'sillimanite,andalusite',olivine:'forsterite,fayalite',pyrite:'iron sulfide',
  'soda-ash':'trona,natron','clear-quartz-crystal':'rock crystal,clear quartz,quartz crystal',
  geodes:'geode','smoky-quartz':'smokey quartz','petrified-wood':'agatized wood',
  tourmaline:'schorl,elbaite','lapis-lazuli':'lazurite',
  meteorites:'meteorite,meteoritic'
 };
 const quoteMineralTerm=s=>s.replace(/[.*+?^$()|[\]\\{}]/g,'\\$&').replace(/ +/g,'\\s+');
 for(const [group,labels] of Object.entries(expandedGroups))for(const label of labels.split(',')){
  const id=label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  if(exactProfiles.some(p=>p.id===id))continue;
  const terms=[label,...(expandedAliases[id]||'').split(',').filter(Boolean)];
  exactProfiles.push({id,label,group,re:new RegExp('\\b(?:'+terms.map(quoteMineralTerm).join('|')+')\\b','i'),
   searchTerms:terms.join(' '),tags:['Radioactive minerals','Rare radioactive species'].includes(group)?['radioactive']:['asbestos','chrysotile','tremolite','actinolite'].includes(id)?['hazard']:[]});
 }
 const mineralGroupOrder=['Precious metals','Base metals','Battery and strategic metals','Rare earth elements',
  'Rare earth source minerals','Radioactive minerals','Rare radioactive species','Sulfides and sulfosalts','Oxides and hydroxides','Silicates and rock formers','Carbonates and sulfates','Phosphates and halides','Industrial and construction','Rockhounding','Rare gems and collectors','Other geology'];
 const exactById=Object.fromEntries(exactProfiles.map(p=>[p.id,p]));
 let exactMaterials=new Set();
 const recordText=f=>[f?.properties?.Commodity,f?.properties?.OreMaterial].filter(Boolean).join(' ');
 const atlasText=f=>[...(f?.properties?.atlasHypotheses||[]),...(f?.properties?.commonNames||[])].join(' ');
 const hasExact=(s,id)=>!!exactById[id]&&exactById[id].re.test(String(s||''));
 const matchesExactFeature=(f,id)=>hasExact(recordText(f),id);
 const matchesExactAtlas=(f,id)=>hasExact(atlasText(f),id);
 const matchesAnyExact=f=>[...exactMaterials].some(id=>matchesExactFeature(f,id));
 const saved=(()=>{try{return JSON.parse(localStorage.getItem('sg-mineral-family-r5'))}catch{return null}})();
 let activeFamilies=new Set(Array.isArray(saved)?saved.filter(id=>!!byId[id]):saved&&byId[saved]?[saved]:[]);
 let selected=activeFamilies.size===1?[...activeFamilies][0]:'all';
 let layerVisible=false;
 let visibleCount=0,total=0;
 const matching=commodity=>{
   const s=String(commodity||'');
   const found=groups.slice(0,-1).filter(g=>g.re.test(s));
   return found.length?found:[byId.unclassified];
 };
 const primary=commodity=>matching(commodity)[0]; // Groups explicitly ordered highest to lowest indicative priority.
 const matches=(commodity,id=selected)=>{
   const names=id==='all'&&activeFamilies.size?[...activeFamilies]:[id];
   return names.includes('all')||matching(commodity).some(g=>names.includes(g.id));
 };
 const primaryFor=(commodity,id=selected)=>{
   if(id==='all'&&activeFamilies.size){
     const found=matching(commodity).find(g=>activeFamilies.has(g.id));
     return found||byId.unclassified;
   }
   return id==='all'?primary(commodity):byId[id]||byId.unclassified;
 };
 const pOf=f=>f?.properties?.Commodity||'';
 const panel=document.querySelector('#drawer .panelContent'),milo=document.getElementById('miloToggle');
 if(!panel||!milo)return;
 const section=document.createElement('section');
 section.id='r5MineralFilterPanel';section.className='r5MineralFilterPanel';
 section.setAttribute('aria-label','Filter historical minerals on map');
 const heading=document.createElement('h3');heading.textContent='Color and filter mineral dots';section.append(heading);
 const info=document.createElement('p');info.className='subtle';
 info.textContent='In All mode, each dot shows the highest-priority commodity reported for that historical site; in a selected mode, dots show that mineral family. Priority is a display heuristic, NOT measured deposit value, quantity, current price or prospecting probability.';
 section.append(info);
 const row=document.createElement('div');row.className='r5MineralFilterRow';
 const prev=document.createElement('button');prev.type='button';prev.className='secondary r5MineralArrow';
 prev.textContent='◀';prev.setAttribute('aria-label','Previous mineral family');
 const label=document.createElement('label');label.htmlFor='r5MineralSelect';label.className='fieldLabel r5MineralSelectLabel';label.textContent='Mineral filter';
 const select=document.createElement('select');select.id='r5MineralSelect';select.setAttribute('aria-label','Select mineral family to show');
 const addOpt=(id,title)=>{const opt=document.createElement('option');opt.value=id;opt.textContent=title;select.append(opt);};
 addOpt('all','All — priority colors');
 for(const g of groups)addOpt(g.id,g.label);
 select.value=selected;
 const next=document.createElement('button');next.type='button';next.className='secondary r5MineralArrow';
 next.textContent='▶';next.setAttribute('aria-label','Next mineral family');
 row.append(prev,select,next);section.append(label,row);
 const small=document.createElement('p');small.className='subtle';small.id='r5MineralVisibleCount';small.setAttribute('role','status');
 small.textContent='Select a family to show matching DOGAMI records.';section.append(small);
 const legend=document.createElement('div');legend.id='r5MineralColorLegend';legend.className='r5MineralColorLegend';
 for(const group of groups){const e=document.createElement('div');e.className='r5MineralLegendItem';e.dataset.family=group.id;
   const sw=document.createElement('i');sw.className='r5MineralSwatch';sw.style.backgroundColor=group.color;sw.setAttribute('aria-hidden','true');
   const name=document.createElement('span');name.textContent=group.label;e.append(sw,name);legend.append(e);
 }
 section.append(legend);
 const warning=document.createElement('p');warning.className='subtle';
 warning.textContent='A dot can match multiple minerals. Filtering to Gold, for example, includes sites reporting gold even if the All-mode dot highlights a different priority commodity. Original geologic labels and collecting restrictions still apply.';
 section.append(warning);
 const parent=milo.closest('label');if(parent)parent.insertAdjacentElement('afterend',section);else panel.append(section);
 const mapKey=document.createElement('div');
 mapKey.id='r5MineralMapKey';mapKey.className='r5MineralMapKey hidden';
 mapKey.setAttribute('aria-live','polite');mapKey.setAttribute('role','status');
 const swatch=document.createElement('i');swatch.className='r5MineralSwatch';swatch.setAttribute('aria-hidden','true');
 const keyLabel=document.createElement('span');mapKey.append(swatch,keyLabel);document.getElementById('app').append(mapKey);
 const mapCycle=document.createElement('button');mapCycle.type='button';
 mapCycle.id='r5MineralCycle';mapCycle.className='mapTool r5MineralCycle';
 mapCycle.textContent='◈';mapCycle.setAttribute('aria-label','Cycle mineral families');
 mapCycle.title='Next mineral family';document.getElementById('mapTools').append(mapCycle);
 const emit=()=>{
   try{localStorage.setItem('sg-mineral-family-r5',JSON.stringify(activeFamilies.size===1?[...activeFamilies][0]:activeFamilies.size?[...activeFamilies]:'all'));}catch{}
   select.value=selected;
   update();
   window.dispatchEvent(new CustomEvent('seraph-geo-mineral-filter-change',{detail:{selected,families:[...activeFamilies]}}));
 };
 function setSelected(id){
   if(id!=='all'&&!byId[id])return false;
   exactMaterials.clear();
   selected=id;activeFamilies=new Set(id==='all'?[]:[id]);
   if(!milo.checked){milo.checked=true;milo.dispatchEvent(new Event('change',{bubbles:true}));}
   emit();
   return true;
 }
 function setActiveFamilies(ids,activate=true){
   if(!Array.isArray(ids)||ids.some(id=>!byId[id]))return false;
   exactMaterials.clear();
   activeFamilies=new Set(ids);
   selected=activeFamilies.size===1?[...activeFamilies][0]:'all';
   if(activate&&!milo.checked){milo.checked=true;milo.dispatchEvent(new Event('change',{bubbles:true}));}
   emit();return true;
 }
 function setExactMaterials(ids,activate=true){
   if(!Array.isArray(ids)||ids.some(id=>!exactById[id]))return false;
   exactMaterials=new Set(ids);activeFamilies=new Set();selected='all';
   if(activate&&ids.length&&!milo.checked){milo.checked=true;milo.dispatchEvent(new Event('change',{bubbles:true}));}
   emit();return true;
 }
 const toggleFamily=(id,on)=>{
   if(!byId[id])return false;
   if(!on&&!activeFamilies.has(id))return true;
   const next=on?[...new Set([...activeFamilies,id])]:[...activeFamilies].filter(v=>v!==id);
   if(!next.length&&milo.checked){milo.checked=false;milo.dispatchEvent(new Event('change',{bubbles:true}));}
   return setActiveFamilies(next,next.length>0);
 };
 const choices=['all',...groups.map(g=>g.id)];
 const cycle=step=>{const n=choices.indexOf(selected);setSelected(choices[(n+step+choices.length)%choices.length]);};
 prev.addEventListener('click',()=>cycle(-1));
 next.addEventListener('click',()=>cycle(1));
 mapCycle.addEventListener('click',()=>cycle(1));
 select.addEventListener('change',()=>setSelected(select.value));
 milo.addEventListener('change',()=>{layerVisible=milo.checked;update();});
 function update(){
   const group=byId[selected]||byId.unclassified;
   const text=exactMaterials.size?[...exactMaterials].map(id=>exactById[id].label).join(' + '):activeFamilies.size>1?[...activeFamilies].map(id=>byId[id].label).join(' + '):selected==='all'?'All commodity colors':group.label;
   mapKey.classList.toggle('hidden',!layerVisible);
   swatch.style.background=selected==='all'?'linear-gradient(135deg,#ffd34b 0 33%,#f38bd6 33% 66%,#67e98f 66%)':group.color;
   keyLabel.textContent=text+' · '+visibleCount+' / '+total+' recorded sites';
   small.textContent=(exactMaterials.size?[...exactMaterials].map(id=>exactById[id].label).join(' + '):activeFamilies.size>1?[...activeFamilies].map(id=>byId[id].label).join(' + '):selected==='all'?'All':group.label)+': '+visibleCount.toLocaleString()+' of '+total.toLocaleString()+' historic records · NOT measured mineral value';
   for(const e of legend.children)e.classList.toggle('r5SelectedMineral',activeFamilies.has(e.dataset.family));
 }
 window.SeraphGeoMineralFilter={
   groups:groups.map(({id,label,color})=>({id,label,color})),
   getSelected:()=>selected,getActiveFamilies:()=>[...activeFamilies],hasFamily:id=>activeFamilies.has(id),toggleFamily,setActiveFamilies,
   getInfo:commodity=>({primary:primary(commodity).id,matched:matching(commodity).map(g=>g.id)}),
   primaryColor:commodity=>primaryFor(commodity).color,
   getPriority:commodity=>primaryFor(commodity).priority,
   primaryTextColor:commodity=>primaryFor(commodity).text,
   matchesCommodity:commodity=>exactMaterials.size?[...exactMaterials].some(id=>hasExact(commodity,id)):matches(commodity),
   matchesFeature:f=>exactMaterials.size?matchesAnyExact(f):matches(pOf(f)),
   getExactOptions:()=>exactProfiles.map(({id,label,group,searchTerms='',tags=[]})=>
    ({id,label,group,searchTerms,tags})).sort((a,b)=>
      (mineralGroupOrder.indexOf(a.group)-mineralGroupOrder.indexOf(b.group))||
      a.label.localeCompare(b.label)),
   matchesExactFeature,matchesExactAtlas,getExactMaterials:()=>[...exactMaterials],setExactMaterials,
   selectedColor:()=>byId[selected]?.color||null,
   selectedTextColor:()=>byId[selected]?.text||'#fff',
   setSelected,setCounts:(visible,all)=>{visibleCount=visible;total=all;update();},
   getCounts:()=>({visible:visibleCount,total,selected,families:[...activeFamilies]}),
   testState:()=>({selected,visible:visibleCount,total,layerVisible,keyVisible:!mapKey.classList.contains('hidden')})
 };
 layerVisible=milo.checked;update();
})();
