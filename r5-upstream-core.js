/* Source-backed directed USGS topology tracer, independent coarse-DEM conflict flagging.
 * Warmup required: consult Seraph master handoff before editing.
 * No OSM vertex ordering, complete upstream watershed, mineral-pocket or legal access assumption.
 */
'use strict';
(function(root){
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 function trace(network,starting,edgeIndex,fraction,limit=400,demBySeq=null){
  if(!network||!network.segments)return {status:'unavailable',lines:[],reason:'Directed source index unavailable'};
  const data=network.segments,key=String(starting),first=data[key];
  if(!first||first.direction!==1||!Array.isArray(first.coords)||first.coords.length<2)
   return {status:'unqualified',lines:[],reason:'Selected reach has no admitted 3DHP directed flow'};
  if(!Number.isInteger(edgeIndex)||edgeIndex<0||edgeIndex>=first.coords.length-1||!finite(fraction)||fraction<0||fraction>1||!Number.isInteger(limit)||limit<1||limit>5000)
   return {status:'unqualified',lines:[],reason:'Invalid snapped point or bounded trace limit'};
  const snapPoint=[
   first.coords[edgeIndex][0]+fraction*(first.coords[edgeIndex+1][0]-first.coords[edgeIndex][0]),
   first.coords[edgeIndex][1]+fraction*(first.coords[edgeIndex+1][1]-first.coords[edgeIndex][1])
  ];
  const lines=[{seq:key,coords:[...first.coords.slice(0,edgeIndex+1),snapPoint],partial:true}];
  const seen=new Set([key]),queue=(first.up||[]).map(v=>({seq:String(v),down:key}));
  let ambiguous=false,graphLimit=false,flaggedBranches=0,boundary=!!first.boundary_missing;
  let demConflicts=0,nearFlat=0,missingDem=0;
  const demConflictIds=[];
  const readDem=(seq)=>{
   if(!demBySeq)return;
   const x=demBySeq[seq];
   if(!x||x.class==='no_coverage'){missingDem++;return;}
   if(x.class==='opposing_dem_3m'){demConflicts++;if(demConflictIds.length<20)demConflictIds.push(seq);}
   else if(x.class==='near_flat_dem_3m')nearFlat++;
  };
  readDem(key);
  const blockedCandidates=new Set();
  // Bounded "possible missing subtree" count; not a scientific catchment size
  // and may include nodes reachable via other healthy branches in a DAG.
  const markBlocked=(root)=>{
   const q=[String(root)];
   while(q.length&&blockedCandidates.size<5000){
    const t=q.shift();if(blockedCandidates.has(t)||seen.has(t))continue;
    blockedCandidates.add(t);
    for(const x of data[t]?.up||[])q.push(String(x));
   }
  };
  while(queue.length){
   if(lines.length>=limit){graphLimit=true;break;}
   const edge=queue.shift(),next=edge.seq,rec=data[next];
   if(seen.has(next)){ambiguous=true;flaggedBranches++;continue;}
   if(!rec||rec.direction!==1||!Array.isArray(rec.coords)||rec.coords.length<2){
    ambiguous=true;flaggedBranches++;markBlocked(next);continue;
   }
   // Verify that this upstream record explicitly identifies the parent reach.
   if(!rec.edge_verified||String(rec.down)!==edge.down){
    ambiguous=true;flaggedBranches++;markBlocked(next);continue;
   }
   seen.add(next);
   lines.push({seq:next,coords:rec.coords,partial:false});
   readDem(next);
   if(rec.boundary_missing)boundary=true;
   for(const id of rec.up||[])queue.push({seq:String(id),down:next});
  }
  return {
   status:'partial',lines,sourceCount:lines.length,selected:key,snapPoint,
   firstSegmentPartial:true,boundaryWindow:true,boundaryOrMissingNetwork:boundary,
   graphLimit,unvisitedQueuedBranches:queue.length,
   ambiguousGraph:ambiguous,flaggedBranches,potentiallyOmittedUpstream:blockedCandidates.size,
   omittedCountIsApproximate:blockedCandidates.size>0,
   independentDemComparisonPerformed:!!demBySeq,demConflictCount:demConflicts,
   demConflictIds,demNearFlatCount:nearFlat,demNoCoverageCount:missingDem,
   demConflictBlocksTopology:false,completeCatchment:false,
   explanation:'USGS 3DHP links primary; independent coarse 3DEP conflicting slope is flagged not removed. No full catchment/bedrock exposure/mineral grade proven.'
  };
 }
 const api={trace};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.SeraphGeoUpstreamCore=api;
})(typeof window!=='undefined'?window:null);
