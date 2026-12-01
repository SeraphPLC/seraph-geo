/* Seraph Geo v2: app-shell precache and on-demand-only bounded map-tile cache. */
'use strict';
const CACHE_PREFIX='seraph-geo-';
const SHELL='seraph-geo-shell-r1431-r9-r10-source-integrity-v24-layer-logic';
const TILES='seraph-geo-tiles-r1';
const REGION='seraph-geo-region-r5-v1';
const EXPLORER='seraph-geo-explorer-r5-v1';
const APP_FILES=['./','./r14.html','./blue-desktop.css','./skin-control.css','./skin-control.js','./sg-mineral-dock.css','./sg-mineral-dock.js','./sg-panel-layout.css','./sg-panel-layout.js','./sg-mobile-controls.js','./sg-mobile-controls.css','./r143/fossil-layer.css','./r143/fossil-layer.js','./r143/layer-mixer.js','./r143/layer-mixer.css','./r143/land-status.js','./r143/hydrography.js','./data/r143/landstatus/manifest.json','./data/r143/hydrography/manifest.json','./data/r143/fossils_jackson_josephine_pbdb_20261119.geojson','./r14/blm-quick-lenses.js','./r14/blm-quick-lenses.css','./r14/version-stamp.js','./r14/version-stamp.css','./r14/version-info.json','./r14/field-guide.css','./r14/style.css','./r14/field-guide.js','./r14/knowledge-ui.js','./r14/directions.js','./r14/anchor-x.js','./r14/source/mineral_field_cards_r14.json','./r14/source/knowledge_manifest_r14.json','./r14/source/dossiers_poi_r14.json','./r14/source/dossiers_milo_r14.json','./r14/source/dossiers_atlas_r14.json','./r14/source/original_source_library_r14.json','./DATA_LICENSES.md','./index.html','./laptop.html','./mobile.html','./r13.html','./r13/style.css','./r13/classic-glow.js','./r13/claims-first.js','./r13/saved-lenses.js','./r13/map-first-ui.js','./r13/offline-packs.js','./r13/source/poi_glow_evidence_r13.json','./r13/source/local_data_packages_r13.json','./laptop.css','./laptop-clarity.css','./laptop.js','./laptop-clarity.js','./laptop-fine-terrain.js','./laptop-source-intel.js','./laptop-layer-catalog.js','./laptop-claim-research.js','./laptop-access.js','./data/r20/blm_or_withdrawals_screen_r204.geojson','./data/r20/dogami_lidar_completed_footprints_r20.geojson','./data/r20/blm_mlrs_active_claim_screen_r20.geojson','./app.css','./app.js','./r4-layer.css','./r4-layer.js','./r5-offline-roads.js','./r5-offline-pack.js','./r5-mineral-filter.js','./r5-mineral-filter.css','./r5-crystal-stream.js','./r5-crystal-stream.css','./r5-upstream-core.js','./r5-directed-upstream.js','./r5-directed-upstream.css','./r5-explorer-core.js','./r5-explorer.js','./r5-explorer.css','./data/r5-research-pois.json','./data/r5-crystal-shapes-reference.json','./data/r5-directed-upstream-pilot.json','./data/r5-upstream-geology-samples.json','./data/r5-upstream-integrity-manifest.json','./data/r5-3dep-gradient-sample.json','./data/r5-crystal-interest.json','./data/r5-stream-bedrock-contact-screening.geojson','./r5-mineral-evidence.js','./r5-mineral-evidence.css','./data/r5-site-evidence.json','./data/r5-historical-assays.json','./data/r5-mineral-field-guide.json','./data/r5-mineral-evidence-manifest.json','./data/r5-official-documents.json','./data/r5-region-manifest.json','./data/r5-osm-regional-overview-manifest.json','./data/r5-osm-regional-overview.geojson','./data/usgs3dep_n43w124_hillshade_mercator_r1.json','./data/usgs3dep_n43w124_hillshade_mercator_r1.png','./data/atlas.geojson','./data/milo4_josephine_jackson_source.geojson','./data/ogdc8_grants_pass_units_render.geojson','./data/ogdc8_grants_pass_contacts_render.geojson','./data/r18/ogdc8_counties_units_display.geojson','./data/r18/ogdc8_counties_contacts_display.geojson','./data/r18/buildings_manifest_fine.json','./r19-terrain.js','./r19-access.js','./r19-proximity.js','./data/r19/access/milo_usfs_proximity_r19.json','./r19-lidar.js','./r19-sma.js','./data/r19/access/sma/blm_sma_r19_manifest.json','./data/r19/access/sma/blm_sma_jackson.geojson','./data/r19/access/sma/blm_sma_josephine.geojson','./data/r19/terrain/terrain_r19_manifest.json','./data/r19/terrain/terrain_r19.bin','./data/r19/access/access_r19_manifest.json','./data/r19/access/overlay/mvum_roads_jackson.geojson','./data/r19/access/overlay/mvum_roads_josephine.geojson','./data/r19/access/overlay/nfs_trails_jackson.geojson','./data/r19/access/overlay/nfs_trails_josephine.geojson','./data/blm_mlrs_active_claims_sw_oregon.geojson','./data/blm_public_surface_mineral_claim_screening_candidates.geojson','./data/osm_grants_pass_pilot_roads.geojson','./data/osm_grants_pass_pilot_waterways.geojson','./manifest.webmanifest','./icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png'];
const TILE_HOSTS=new Set(['tile.openstreetmap.org','basemap.nationalmap.gov','imagery.nationalmap.gov']);
const MAX_TILES=180;
// A Pages deployment can live under /seraph-geo-web/, not only at /.
// Decode path segments before classifying private API endpoints so an
// encoded /api/ route cannot bypass the offline no-cache privacy rule.
function isApiRequest(url){
  let path;
  try{path=decodeURIComponent(url.pathname);}catch{return true;}
  return path.split('/').some(segment=>segment==='api');
}
function mayStoreShellResponse(request,response){
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.search||url.hash||isApiRequest(url))return false;
  if(request.headers?.has?.('Authorization'))return false;
  const policy=response.headers?.get?.('Cache-Control')||'';
  return !/(?:^|[,\s])(?:private|no-store)(?:[,\s=]|$)/i.test(policy);
}
function isSensitiveShellCacheKey(req){
  try{const url=new URL(req.url);return !!url.search||isApiRequest(url);}
  catch{return true;}
}
async function purgePreviouslyCachedPrivateQueries(){
  const shell=await caches.open(SHELL);
  const keys=await shell.keys();
  // Only remove query-bearing or API cache keys from the old shell; retain
  // clean static GIS resources and the separately verified R10 source pack.
  await Promise.all(keys.filter(isSensitiveShellCacheKey).map(req=>shell.delete(req)));
  if((await shell.keys()).some(isSensitiveShellCacheKey))
    throw Error('Sensitive shell cache keys remain after cleanup');
}
// Studio and MacBook keep all GIS files on their local loopback filesystem.
// Precache a bounded shell and the three small source indices. Do not duplicate
// all large raster/vector packs into browser cache during SW installation.
const SMALL_OFFLINE_SOURCES=new Set([
 './data/r20/dogami_lidar_completed_footprints_r20.geojson',
 './data/r20/blm_mlrs_active_claim_screen_r20.geojson',
 './data/r20/blm_or_withdrawals_screen_r204.geojson',
 './data/r143/fossils_jackson_josephine_pbdb_20261119.geojson',
 // Always-available bounded source indices for the right-side mineral dock.
 './data/milo4_josephine_jackson_source.geojson',
 './data/atlas.geojson',
 './data/r5-research-pois.json',
 './data/r5-crystal-shapes-reference.json'
]);
const TOPO_FILES=['./r9-web-offline-topo.js','./predictor_data/r9/usgs_topo_overview_manifest_r9.json','./predictor_data/r9/oregon_usgs_topo_overview_z9_r9.jpg'];
const LIBRARY_FILES=['./r10-offline-library-web.js','./offline_data/r10/offline_source_registry_r10.json'];
const INSTALL_FILES=[...APP_FILES.filter(p=>!p.startsWith('./data/')||SMALL_OFFLINE_SOURCES.has(p)),...TOPO_FILES,...LIBRARY_FILES];
const APP_PATHS=new Set(INSTALL_FILES.map(path=>new URL(path,self.location.href).pathname));
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(SHELL);
   // Avoid 70+ simultaneous large HTTP requests. Strictly fail on missing shell.
   for(let i=0;i<INSTALL_FILES.length;i+=4){
     await cache.addAll(INSTALL_FILES.slice(i,i+4));
   }
   // A 200 response is not evidence of intact source bytes. Reject corrupted
   // critical offline datasets BEFORE activating and retiring the old shell.
   await verifyInstallSources(cache);
   await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)&&![SHELL,TILES,REGION,EXPLORER,'seraph-geo-offline-r10-v1'].includes(k)).map(k=>caches.delete(k))));
    await purgePreviouslyCachedPrivateQueries();
    await self.clients.claim();
  })());
});
// An installed R10 source pack is not useful offline unless ordinary application
// fetches resolve its canonical, SHA-verified CacheStorage response. R10 files
// are *not* silently duplicated in the shell cache.
const R10_CACHE='seraph-geo-offline-r10-v1';
const R10_SOURCE_MANIFEST='./offline_data/r10/offline_source_registry_r10.json';
const R10_MANIFEST_SHA='79b4ac07276d55fd28a9bb131a0dfc9e71b118573d81a6c5496d4527f4d7bb35';
const R10_MANIFEST_BYTES=612465;
const R10_SOURCE_DIRS=['data','friendly_data','expansion_data','predictor_data','branch_assets','offline_data']
  .map(n=>new URL('./'+n+'/',self.location.href).pathname);
let r10SourceIndexPromise=null;
async function sha256Matches(bytes,expected){
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hex=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
  return hex===expected;
}
async function r10Sources(){
  if(!r10SourceIndexPromise)r10SourceIndexPromise=(async()=>{
    const shell=await caches.open(SHELL);
    const verified=await shell.match(new URL(R10_SOURCE_MANIFEST,self.location.href).href);
    if(!verified)throw Error('R10 source registry not precached');
    const bytes=await verified.arrayBuffer();
    if(bytes.byteLength!==R10_MANIFEST_BYTES||!await sha256Matches(bytes,R10_MANIFEST_SHA))
      throw Error('R10 source registry integrity mismatch');
    const doc=JSON.parse(new TextDecoder().decode(bytes));
    if(doc.schema!=='SERAPH_GEO_R10_OFFLINE_SOURCE_REGISTRY'||doc.total_files!==4042||
      doc.total_bytes!==379213133||doc.packs?.length!==7)throw Error('R10 registry schema mismatch');
    const index=new Map();let count=0;
    for(const pack of doc.packs){
      if(pack.files?.length!==pack.source_files)throw Error('R10 pack source count mismatch');
      for(const item of pack.files){
        if(typeof item.path!=='string'||
           !/^\.\/(data|friendly_data|expansion_data|predictor_data|branch_assets|offline_data)\/[a-zA-Z0-9_./-]+$/.test(item.path)||
           item.path.includes('..')||!Number.isSafeInteger(item.bytes)||item.bytes<=0||
           !/^[a-f0-9]{64}$/.test(item.sha256))throw Error('Malformed R10 source');
        const url=new URL(item.path,self.location.href).href;
        if(index.has(url))throw Error('Duplicate R10 source URL');
        index.set(url,{bytes:item.bytes,sha256:item.sha256});count++;
      }
    }
    if(count!==4042)throw Error('R10 unique source count mismatch');
    return index;
  })().catch(error=>{r10SourceIndexPromise=null;throw error;});
  return r10SourceIndexPromise;
}
async function verifyInstallSources(cache){
  // r10Sources verifies the exact registry bytes and schema. Every registered
  // source included in the bounded shell must also match its pinned bytes.
  const index=await r10Sources();
  const fossilURL=new URL('./data/r143/fossils_jackson_josephine_pbdb_20261119.geojson',self.location.href).href;
  const fossil={bytes:25833,sha256:'dfb845a5fbcff9c3556e229c0b56ed10013c36492e271a3504ff7a016ef20a7f'};
  for(const rel of INSTALL_FILES){
    const url=new URL(rel,self.location.href).href;
    const expected=index.get(url)||(url===fossilURL?fossil:null);
    if(!expected)continue;
    const response=await cache.match(url);
    if(!response)throw Error('Required offline source missing: '+rel);
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==expected.bytes||!await sha256Matches(bytes,expected.sha256))
      throw Error('Precache offline source integrity mismatch: '+rel);
  }
}
async function r10SourceFetch(request,item){
  try{
    const cache=await caches.open(R10_CACHE),hit=await cache.match(request,{ignoreSearch:true});
    if(hit){
      const bytes=await hit.clone().arrayBuffer();
      if(bytes.byteLength===item.bytes&&await sha256Matches(bytes,item.sha256))return hit;
    }
  }catch{/* A broken/evicted cache is not permission to return unverified bytes. */}
  // Some R10 sources were also in the original bounded app-shell precache.
  // Validate those bytes too; never let APP_PATHS bypass the source registry.
  try{
    const shell=await caches.open(SHELL),hit=await shell.match(request,{ignoreSearch:true});
    if(hit){
      const bytes=await hit.clone().arrayBuffer();
      if(bytes.byteLength===item.bytes&&await sha256Matches(bytes,item.sha256))return hit;
    }
  }catch{/* A damaged shell entry is not a valid fallback. */}
  try{
    // Never cache into SHELL. A pack may only be installed into the R10 cache
    // through its separately gated SHA-256 installer.
    const live=await fetch(request);
    if(!live.ok)return live;
    const bytes=await live.clone().arrayBuffer();
    if(bytes.byteLength!==item.bytes||!await sha256Matches(bytes,item.sha256))return Response.error();
    return live;
  }catch{return Response.error();}
}
async function localSourceFetch(request,url){
  if(request.mode==='navigate'||
     !R10_SOURCE_DIRS.some(prefix=>url.pathname.startsWith(prefix)))return shellFetch(request);
  // Cache-busting query parameters must not downgrade an exact-source lookup.
  // Installer and operator-verification bypasses were already handled above.
  const canonical=new URL(url.href);canonical.search='';canonical.hash='';
  try{
    const item=(await r10Sources()).get(canonical.href);
    if(item)return r10SourceFetch(request,item);
  }catch{/* Missing or tampered trusted index must fail closed for data directories. */
    return Response.error();}
  return shellFetch(request);
}
// Cache writes must never mask a successful network response.
function isExplorer(url){return url.includes('/data/r5-trails-regional.json')||url.includes('/data/r5-forest-tracks-regional.json');}
function isRegion(url){return url.includes('/data/osm_sw_oregon_roads.geojson')||url.includes('/data/osm_sw_oregon_waterways.geojson');}
async function shellFetch(request){
  let cache=null;try{cache=await caches.open(SHELL);}catch{}
  if(request.mode==='navigate'){
    // Do not store navigation URLs containing site, transect, or GPS parameters.
    // Resolve only registered shell pages by pathname for disconnected reloads.
    const navigationURL=new URL(request.url);
    const knownPage=navigationURL.origin===self.location.origin&&APP_PATHS.has(navigationURL.pathname);
    const canonical=new URL(navigationURL.pathname,self.location.origin);
    try{
      const response=await fetch(request);
      if(response.ok&&cache&&knownPage&&!navigationURL.search&&mayStoreShellResponse(request,response))
        cache.put(canonical.href,response.clone()).catch(()=>{});
      return response;
    }catch{
      try{
        const offlinePage=knownPage&&cache&&await cache.match(canonical.href);
        if(offlinePage)return offlinePage;
        // Never mistake a missing deep-link page for the application's root.
        return navigationURL.pathname===new URL('./',self.location.href).pathname&&cache
          ?(await cache.match('./'))||(await cache.match('./index.html'))||Response.error()
          :Response.error();
      }catch{return Response.error();}
    }
  }
  if(cache){try{
    // UI assets use ?b= cache-busting in HTML but were precached without it.
    // Match query variants only for explicit, same-origin application assets.
    const parsed=new URL(request.url);
    const isKnownShell=parsed.origin===self.location.origin&&APP_PATHS.has(parsed.pathname);
    const cached=await cache.match(request,{ignoreSearch:isKnownShell});
    if(cached)return cached;
  }catch{}}
  if(isExplorer(request.url)){try{const p=await caches.open(EXPLORER);const hit=await p.match(request);if(hit)return hit;}catch{}}
  if(isRegion(request.url)){try{const region=await caches.open(REGION);const stored=await region.match(request);if(stored)return stored;}catch{}}
  try{const response=await fetch(request);
    if(response.ok&&cache&&mayStoreShellResponse(request,response))cache.put(request,response.clone()).catch(()=>{});
    return response;}
  catch{return Response.error();}
}
async function tileFetch(request){
  let cache=null;try{cache=await caches.open(TILES);}catch{}
  if(cache){try{const cached=await cache.match(request);if(cached)return cached;}catch{}}
  let response;try{response=await fetch(request);}catch{return Response.error();}
  if((response.ok||response.type==='opaque')&&cache){
    try{const keys=await cache.keys();if(keys.length>=MAX_TILES){await Promise.all(keys.slice(0,keys.length-MAX_TILES+1).map(k=>cache.delete(k)));}await cache.put(request,response.clone());}
    catch{/* Full/disabled cache must not prevent online maps. */}
  }
  return response;
}
self.addEventListener('fetch',event=>{
  const req=event.request;if(req.method!=='GET')return;
  let url;try{url=new URL(req.url);}catch{return;}
  if(url.origin===self.location.origin){
    if(url.searchParams.has('r10_cache_install')){event.respondWith(fetch(req));return;}
    // Explicit operator verification bypasses even an old service-worker cache:
    // local files and loaded tab release ID are compared, no cloud lookup.
    if(url.searchParams.has('sg-build-check')&&url.pathname.endsWith('/r14/version-info.json')){
      event.respondWith(fetch(req).catch(()=>Response.error()));return;
    }
    // API responses may contain exact user-supplied site/transect coordinates.
    // Never persist or serve an API result from CacheStorage.
    if(isApiRequest(url)){event.respondWith(fetch(req).catch(()=>Response.error()));return;}
    event.respondWith(localSourceFetch(req,url));return;
  }
  if(req.destination==='image'&&TILE_HOSTS.has(url.hostname)){event.respondWith(tileFetch(req));}
  // DOGAMI mineral records are packaged locally; no live position queries.
});
