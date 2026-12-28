// One road graph shared by all underground networks. Keep references to the
// surviving pieces so valves, taps and directed jets can follow subsequent cuts.
import * as THREE from 'three';
import { HALF } from './materials.js';
import { clamp } from './util.js';

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const point = (a,b,t) => ({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
function nearest(p,a,b) {
  const dx=b.x-a.x, dz=b.z-a.z;
  const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz || 1));
  const q=point(a,b,t);
  q.d=distance(q,p);
  return q;
}

// Clip at the same 6 m apron that worldgen removes from the street texture.
function clip(a,b,plot) {
  let lo=0,hi=1;
  for (const axis of ['x','z']) {
    const half=(axis==='x' ? plot.w : plot.d)/2+6;
    const x=a[axis]-plot[axis], d=b[axis]-a[axis];
    if (!d) { if (Math.abs(x)>=half) return null; continue; }
    const t=(-half-x)/d,u=(half-x)/d;
    lo=Math.max(lo,Math.min(t,u));
    hi=Math.min(hi,Math.max(t,u));
    if (lo>=hi) return null;
  }
  return [lo,hi];
}

export function serviceClear(plots,a,b) {
  return !plots?.some(plot=>clip(a,b,plot));
}

function streets({streets,plots=[],links=[]}) {
  const legs=[];
  const include=(p,w,mark=null)=>{
    for (let k=1;k<p.length;k++) {
      const a={x:p[k-1][0],z:p[k-1][1]}, b={x:p[k][0],z:p[k][1]};
      let parts=[[a,b]];
      for (const plot of plots) parts=parts.flatMap(([u,v])=>{
        const t=clip(u,v,plot);
        return t ? [[u,point(u,v,t[0])],[point(u,v,t[1]),v]] : [[u,v]];
      });
      for (const [u,v] of parts) if (distance(u,v)>.01) legs.push({
        a:u,b:v,w,mark,dx:v.x-u.x,dz:v.z-u.z,cuts:[0,1]
      });
    }
  };
  for (const s of streets) include(s.p,s.w);
  // Optional city utilityLinks are explicit paths through a river or a
  // service yard. Never infer a crossing from two distant dead ends.
  if (Array.isArray(links)) for (const l of links) {
    if (!['crossing','service'].includes(l?.kind) || !Array.isArray(l.p)) continue;
    if (l.p.every(p=>Array.isArray(p) && p.length===2 &&
        p.every(n=>Number.isFinite(n) && Math.abs(n)<HALF))) include(l.p,3,l.kind);
  }
  // Split crossing streets even when their survey vertices do not coincide.
  for (let i=0;i<legs.length;i++) {
    const u=legs[i];
    for (let j=i+1;j<legs.length;j++) {
      const v=legs[j];
      const det=u.dx*v.dz-u.dz*v.dx;
      if (Math.abs(det)<1e-8) continue;
      const x=v.a.x-u.a.x,z=v.a.z-u.a.z;
      const t=(x*v.dz-z*v.dx)/det, s=(x*u.dz-z*u.dx)/det;
      if (t<0 || t>1 || s<0 || s>1) continue;
      u.cuts.push(t); v.cuts.push(s);
    }
  }
  return legs;
}

export function streetGraph(plan,step) {
  const nodes=[], pieces=[], lines=[], coords=new Map(), seen=new Set();
  function node(p) {
    const key=Math.round(p.x*100)+'/'+Math.round(p.z*100);
    if (!coords.has(key)) {
      const v={x:p.x,z:p.z,id:nodes.length,edges:[],nx:0,nz:0};
      nodes.push(v);
      coords.set(key,v);
    }
    return coords.get(key);
  }
  function connect(a,b,w,mark) {
    if (a===b || distance(a,b)<.01) return;
    const key=Math.min(a.id,b.id)+'/'+Math.max(a.id,b.id);
    if (seen.has(key)) return;
    seen.add(key);
    const p={a,b,w,mark,id:pieces.length,len:distance(a,b)};
    a.edges.push(p); b.edges.push(p); pieces.push(p);
  }
  for (const leg of streets(plan)) {
    const {a,b,w,mark,cuts}=leg;
    cuts.sort((u,v)=>u-v);
    for (let j=1;j<cuts.length;j++) {
      const u=point(a,b,cuts[j-1]),v=point(a,b,cuts[j]);
      const count=Math.ceil(distance(u,v)/step);
      let from=node(u);
      for (let k=1;k<=count;k++) {
        const to=node(point(u,v,k/count));
        connect(from,to,w,mark); from=to;
      }
    }
  }
  // Join small survey gaps where two road surfaces already overlap. Do
  // not bridge the cleared apron of a landmark or jump across a city block.
  const ends=nodes.filter(v=>v.edges.length===1);
  for (const a of ends) {
    if (a.edges.length!==1) continue;
    const e=a.edges[0], own=e.a===a?e.b:e.a;
    let best=null,d=step;
    for (const b of nodes) {
      if (a===b || !b.edges.length || b===own || Math.abs(a.x-b.x)>d || Math.abs(a.z-b.z)>d) continue;
      const h=distance(a,b);
      if (h>=d || h>e.w+b.edges[0].w || (b.x-a.x)*(own.x-a.x)+(b.z-a.z)*(own.z-a.z)>0) continue;
      if (!serviceClear(plan.plots,a,b)) continue;
      best=b; d=h;
    }
    if (best) connect(a,best,Math.min(e.w,best.edges[0].w),null);
  }

  // A run is bounded by junctions. Orient its pieces consistently, keeping
  // every bend and tapering side ducts back to a common junction position.
  function trace(a,p) {
    const line={id:lines.length,path:[]};
    lines.push(line);
    while (p && !p.line) {
      if (p.b===a) [p.a,p.b]=[p.b,p.a];
      p.line=line; p.index=line.path.length; line.path.push(p);
      const b=p.b;
      if (b.edges.length!==2) break;
      const next=b.edges.find(q=>q!==p);
      const c=next.a===b ? next.b : next.a;
      const mag=distance(a,c) || 1;
      const w=Math.min(2.5,p.w*.52,next.w*.52,p.len*.6,next.len*.6);
      b.nx=(a.z-c.z)*w/mag; b.nz=(c.x-a.x)*w/mag;
      a=b; p=next;
    }
  }
  for (const a of nodes) if (a.edges.length!==2)
    for (const p of a.edges) if (!p.line) trace(a,p);
  for (const p of pieces) if (!p.line) trace(p.a,p); // loops

  // Feed each connected district from its perimeter. Roads wholly inside
  // the playable area get two widely separated tie-ins to the wider city.
  const feeds=[], queue=new Int32Array(nodes.length);
  let districts=0;
  for (const start of nodes) {
    if (!start.edges.length || start.district) continue;
    start.district=++districts;
    const group=[start],boundary=[];
    for (const a of group) {
      if (a.edges.length===1 && Math.max(Math.abs(a.x),Math.abs(a.z))>HALF-40) boundary.push(a);
      for (const p of a.edges) {
        const b=p.a===a?p.b:p.a;
        if (!b.district) {b.district=districts;group.push(b);}
      }
    }
    const far=a=>group.reduce((v,q)=>distance(a,q)>distance(a,v)?q:v,a);
    if (!boundary.length) boundary.push(far(start));
    if (boundary.length===1) boundary.push(far(boundary[0]));
    feeds.push(...boundary);
  }
  return {nodes,pieces,lines,feeds,districts,queue};
}

export function refreshFeeds(graph,n) {
  const {queue,nodes}=graph, {fed,st}=n;
  fed.fill(0);
  let tail=0;
  for (const a of graph.feeds) { fed[a.id]=1; queue[tail++]=a.id; }
  for (let i=0;i<tail;i++) {
    const a=nodes[queue[i]];
    for (const p of a.edges) {
      if (st[0][p.id]) continue;
      const b=p.a===a ? p.b : p.a;
      if (!fed[b.id]) { fed[b.id]=1; queue[tail++]=b.id; }
    }
  }
}

export function along(p,side) {
  const x0=p.a.x+side*p.a.nx,z0=p.a.z+side*p.a.nz;
  const x1=p.b.x+side*p.b.nx,z1=p.b.z+side*p.b.nz;
  const len=Math.hypot(x1-x0,z1-z0) || .01;
  const dx=(x1-x0)/len,dz=(z1-z0)/len;
  return {x0,z0,x1,z1,len,dx,dz,angle:Math.atan2(dx,dz),x:(x0+x1)/2,z:(z0+z1)/2};
}

const matrix=new THREE.Matrix4();
function move(W,p,x,z) {
  p.x=x; p.z=z; p.y=W.height(x,z);
  matrix.fromArray(p.mesh.instanceMatrix.array,p.i*16);
  p.mesh.setMatrixAt(p.i,matrix.setPosition(x,p.y,z));
  p.mesh.instanceMatrix.needsUpdate=true;
}

// This runs before Jolt is started, so the visual and physical anchors agree.
export function fitServices(W,graph) {
  const holes=W.props.filter(p=>p.name==='hole');
  let m=0;
  graph.branches=[];
  graph.unserved=[];
  for (const p of W.props) {
    const cover=p.name==='manhole';
    if (!cover && p.name!=='hydrant') continue;
    const hole=cover && holes[m++];
    let hit=null;
    for (const e of graph.pieces) {
      if (e.mark) continue;
      const max=hit ? hit.d : e.w+4;
      if (Math.abs(p.x-e.a.x)>max+e.len || Math.abs(p.z-e.a.z)>max+e.len) continue;
      const q=nearest(p,e.a,e.b);
      if (q.d>e.w+4 || q.d>=max || (!cover && !serviceClear(W.utilityPlan.plots,p,q))) continue;
      hit={...q,main:e};
    }
    if (!hit) {graph.unserved.push(p);continue;}
    p.supply=hit;
    if (cover) {
      move(W,p,hit.x,hit.z);
      if (hole) move(W,hole,hit.x,hit.z);
    } else {
      // Preserve the kerbside fitting. A separately cuttable small lateral
      // joins the hydrant base to the exact projection on the street main.
      hit.branch=graph.branches.length;
      graph.branches.push({id:hit.branch,main:hit.main,a:{x:hit.x,z:hit.z,nx:0,nz:0},
        b:{x:p.x,z:p.z,nx:0,nz:0},len:hit.d});
    }
  }
}

const BIN=32, bin=x=>Math.floor(x/BIN);
const key=(x,z)=>x*1024+z;

export class StreetPipes {
  constructor(W,step) {
    const graph=this.graph=streetGraph(W.utilityPlan,step);
    fitServices(W,graph);
    this.bins=new Map();
    for (const p of [...graph.pieces,...graph.branches]) {
      const k=key(bin((p.a.x+p.b.x)/2),bin((p.a.z+p.b.z)/2));
      if (!this.bins.has(k)) this.bins.set(k,[]);
      this.bins.get(k).push(p);
    }
  }

  bind(n) {
    const g=this.graph;
    n.st=[new Uint8Array(g.pieces.length),new Uint8Array(g.branches.length)];
    n.fed=new Uint8Array(g.nodes.length);
    n.side=n.k==='gas' ? -1 : n.k==='steam' ? 1 : 0;
    // The gas and steam ducts converge at junctions. Stagger their depths.
    if (n.k==='steam') n.y=-1.85;
    if (n.k==='water') this.water=n;
    refreshFeeds(g,n);
  }

  supplied(tap) {
    const n=this.water;
    return !!tap && !n.st[0][tap.main.id] && n.fed[tap.main.a.id] &&
      (tap.branch===undefined || !n.st[1][tap.branch]);
  }

  open(u,x,z,r,depth) {
    const W=u.W, near=[], margin=r*1.5+13;
    for (let j=bin(z-margin);j<=bin(z+margin);j++) for (let i=bin(x-margin);i<=bin(x+margin);i++) {
      const group=this.bins.get(key(i,j));
      if (group) near.push(...group);
    }
    for (const n of u.nets) {
      if (n.y+n.r < -depth*1.6-3 && W.height(x,z)>n.y+n.r+1) continue;
      const changed=new Set(), laterals=[];
      for (const p of near) {
        const branch=!!p.main, ax=+branch;
        if (n.st[ax][p.id] || (branch && n!==this.water)) continue;
        // Reserve the deep transit bore for broad avenues.
        if (n.k==='tunnel' && p.w<9) continue;
        const pose=along(p,n.side), radius=branch ? .24 : n.r;
        const q=nearest({x,z},{x:pose.x0,z:pose.z0},{x:pose.x1,z:pose.z1});
        if (q.d>r*1.5+radius) continue;
        const h=W.height(q.x,q.z);
        if (h>n.y+radius+.4) continue;
        if (q.d>=r*.95 || (h>=n.y-radius*.1 && q.d>=r*.45)) {
          u.show(n,ax,p.id,pose.x,pose.z,pose,branch ? radius/n.r : 1);
          continue;
        }
        n.st[ax][p.id]=1;
        u.hide(n,ax,p.id);
        u.stats.breaks++;
        if (branch) { laterals.push(p); continue; }
        u.shatter(n,ax,pose.x,pose.z,x,z,pose.angle);
        if (n.k==='tunnel') continue;
        changed.add(p.line);
      }
      if (changed.size) {
        refreshFeeds(this.graph,n);
        // Recheck prior outages too. A new cut can isolate a neighbouring run.
        for (const line of changed) this.rupture(u,n,line);
      }
      for (const branch of laterals) {
        // Keep only the supply side of a broken service. The street tap may
        // itself have been removed in the same crater.
        const tap={main:branch.main};
        if (!this.supplied(tap)) continue;
        const pos=along(branch,0);
        u.leak({k:'water',x:pos.x0,z:pos.z0,y:n.y,dx:pos.dx,dz:pos.dz,r:.24,rate:22,life:45,tap});
      }
      if (changed.size || laterals.length) for (let i=u.leaks.length-1;i>=0;i--) {
        const l=u.leaks[i];
        if ((l.network===n && !n.fed[l.node]) || (l.tap && !this.supplied(l.tap))) u.leaks.splice(i,1);
      }
    }
  }

  rupture(u,n,run) {
    const path=run.path, cut=n.st[0];
    let first=0,last=path.length-1;
    while (!cut[path[first].id]) first++;
    while (!cut[path[last].id]) last--;
    const old=n.lines[0].get(run.id), line=old || {run:run.id};
    n.lines[0].set(run.id,line);
    const fresh=[];
    for (const dir of [1,-1]) {
      const index=dir>0 ? first : last, edge=path[index], a=dir>0 ? edge.a : edge.b;
      const i=u.leaks.findIndex(l=>l.line===line && l.dir===dir);
      const behind=path[index-dir] || a.edges.find(p=>!cut[p.id]);
      if (!behind || cut[behind.id] || !n.fed[a.id]) {
        if (i>=0) u.leaks.splice(i,1);
        continue;
      }
      const back=along(behind,n.side);
      u.show(n,0,behind.id,back.x,back.z,back);
      if (old && i<0) continue; // do not refill expired or evicted lines
      const e=along(edge,n.side);
      let span=0;
      for (let j=index;path[j] && cut[path[j].id];j+=dir) span+=path[j].len;
      const l=old ? u.leaks[i] : {
        line,dir,k:n.k,y:n.y,r:n.r,share:.5,rate:(n.rate || 0)*.5,
        life:n.k==='water' ? 55 : n.k==='gas' ? 26 : 30
      };
      Object.assign(l,{network:n,node:a.id,key:[n.network,run.id,edge.id,dir].join('/'),
        x:dir>0 ? e.x0 : e.x1,z:dir>0 ? e.z0 : e.z1,dx:e.dx*dir,dz:e.dz*dir,span});
      if (!old) {
        fresh.push(l);
        if (n.k==='gas' && !u.noFuse && u.fuse.length<12) {
          u.fuse.push({n,path,s:index-dir,dir:-dir,t:.18+Math.random()*.22,left:7});
        }
      }
    }
    if (fresh.length) {
      u.addSources(fresh);
      if (n.k==='water') {
        const e=along(path[first],0);
        u.blowCovers(e.x,e.z,78,3);
      }
    }
  }
}
