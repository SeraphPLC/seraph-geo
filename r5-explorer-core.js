/* R5 Explorer pure map-grid and POI grouping helpers.
 * Warmup required: consult Seraph master handoff before editing.
 * Draw counts represent every eligible in-view record; "rank" is research only.
 */
'use strict';
(function (host) {
  function projection(lat,lon){
    const y=Math.min(85.0511,Math.max(-85.0511,lat))*Math.PI/180;
    return {x:(lon+180)/360,y:(1-Math.log(Math.tan(y)+1/Math.cos(y))/Math.PI)/2};
  }
  function inverse(x,y){
    return {lat:Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI,lon:((x%1+1)%1)*360-180};
  }
  function at(lon,lat,view,w,h){
    const p=projection(lat,lon),c=projection(view.lat,view.lon);
    let dx=p.x-c.x;if(dx>.5)dx-=1;if(dx<-.5)dx+=1;
    const n=256*Math.pow(2,view.zoom);
    return {x:w/2+dx*n,y:h/2+(p.y-c.y)*n};
  }
  function bounds(way){
    let minx=180,miny=90,maxx=-180,maxy=-90;
    for(const p of way.c||[]){
      if(!Array.isArray(p)||p.length<2)continue;
      minx=Math.min(minx,p[0]);miny=Math.min(miny,p[1]);maxx=Math.max(maxx,p[0]);maxy=Math.max(maxy,p[1]);
    }
    return [minx,miny,maxx,maxy];
  }
  function indexWays(ways,cell=.08){
    const bins=new Map(),all=ways.map((w,i)=>({i,way:w,bbox:bounds(w)}));
    for(const row of all){
      const b=row.bbox;
      if(!(b[0]<=b[2]&&b[1]<=b[3]))continue;
      const a=Math.floor(b[0]/cell),c=Math.floor(b[1]/cell),z=Math.floor(b[2]/cell),d=Math.floor(b[3]/cell);
      // Abnormal lines never expand the grid unboundedly.
      if(z-a>60||d-c>60)continue;
      for(let x=a;x<=z;x++)for(let y=c;y<=d;y++){
        const key=x+':'+y;
        if(!bins.has(key))bins.set(key,[]);
        bins.get(key).push(row.i);
      }
    }
    return {cell,ways,all,bins};
  }
  function queryWays(index,view,w,h){
    if(!index)return [];
    const center=projection(view.lat,view.lon),world=256*Math.pow(2,view.zoom);
    const a=inverse(center.x-(w/2+28)/world,center.y-(h/2+28)/world);
    const b=inverse(center.x+(w/2+28)/world,center.y+(h/2+28)/world);
    const box=[Math.min(a.lon,b.lon),Math.min(a.lat,b.lat),Math.max(a.lon,b.lon),Math.max(a.lat,b.lat)];
    const cell=index.cell;
    const minx=Math.max(Math.floor(-180/cell),Math.floor(box[0]/cell)),maxx=Math.min(Math.floor(180/cell),Math.floor(box[2]/cell));
    const miny=Math.max(Math.floor(-90/cell),Math.floor(box[1]/cell)),maxy=Math.min(Math.floor(90/cell),Math.floor(box[3]/cell));
    if(maxx-minx>100||maxy-miny>100)return [];
    const ids=new Set();
    for(let x=minx;x<=maxx;x++)for(let y=miny;y<=maxy;y++){
      for(const i of index.bins.get(x+':'+y)||[])ids.add(i);
    }
    const result=[];
    for(const i of ids){
      const item=index.all[i],q=item.bbox;
      if(q[0]<=box[2]&&q[2]>=box[0]&&q[1]<=box[3]&&q[3]>=box[1])result.push(item);
    }
    return result;
  }
  function groupPoints(points,view,w,h,cell=46){
    const groups=new Map();let eligible=0;
    for(const p of points){
      if(!p||!Array.isArray(p.coordinates)||p.coordinates.length!==2)continue;
      const [lon,lat]=p.coordinates,xy=at(lon,lat,view,w,h);
      if(xy.x<-22||xy.y<-22||xy.x>w+22||xy.y>h+22)continue;
      eligible++;
      const key=cell>0?Math.floor(xy.x/cell)+':'+Math.floor(xy.y/cell):p.id;
      let g=groups.get(key);
      if(!g){g={points:[],maxRank:-1,best:null,anchorX:0,anchorY:0};groups.set(key,g);}
      g.points.push(p);
      const rank=Number.isFinite(p.research_priority)?p.research_priority:0;
      // A cluster is an aggregation, not an invented midpoint locality.
      // Anchor its symbol to one real source-record coordinate. The source ID
      // tie-break is stable when the input order changes.
      if(!g.best||rank>g.maxRank||
        (rank===g.maxRank&&String(p.id).localeCompare(String(g.best.id))<0)){
        g.maxRank=rank;g.best=p;g.anchorX=xy.x;g.anchorY=xy.y;
      }
    }
    const out=[...groups.values()].map(g=>({count:g.points.length,points:g.points,
      x:g.anchorX,y:g.anchorY,lat:g.best.coordinates[1],lon:g.best.coordinates[0],
      rank:g.maxRank,best:g.best,sourceAnchorId:g.best.id}));
    return {eligible,groups:out,represented:out.reduce((n,g)=>n+g.count,0)};
  }
  function distanceToWayMeters(atCoord,way){
    const coords=way?.c||[];
    if(coords.length<2)return Infinity;
    const cos=Math.cos(atCoord[1]*Math.PI/180),s=111320;
    const px=atCoord[0]*s*cos,py=atCoord[1]*s;
    let min=Infinity;
    for(let i=1;i<coords.length;i++){
      const a=coords[i-1],b=coords[i],ax=a[0]*s*cos,ay=a[1]*s,
       bx=b[0]*s*cos,by=b[1]*s,dx=bx-ax,dy=by-ay;
      const len=dx*dx+dy*dy,frac=len?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/len)):0;
      min=Math.min(min,Math.hypot(px-(ax+frac*dx),py-(ay+frac*dy)));
    }
    return min;
  }
  const api={projection,inverse,at,bounds,indexWays,queryWays,groupPoints,distanceToWayMeters};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(host)host.SeraphGeoExplorerCore=api;
})(typeof window!=='undefined'?window:null);
