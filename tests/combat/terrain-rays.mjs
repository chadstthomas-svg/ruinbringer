// Tickets 21 and 23. Run "node tests/combat/terrain-rays.mjs" in a checkout
// with the review commit available. No user profiles or production saves.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import * as T from 'three';
import {session} from '../browser/session.mjs';

globalThis.location={search:''};
const {Fighter}=await import('../../js/combat.js');
const {World,Volume}=await import('../../js/destruct.js');
const {pitched,quad}=await import('../../js/landmarks.js');
const {HALF,GN}=await import('../../js/materials.js');
const {newHit}=await import('../../js/strike.js');
const {rng}=await import('../../js/util.js');
const scene=()=>new World(new T.Scene(),{debris:8,slabs:3});
const round=n=>Number(n.toFixed(5)),noop=()=>{};
const x=550,z=2,pitch=2*HALF/GN;
Math.random=rng(296);
for(const [name,surface] of [
  ['level',()=>0],
  ['plateau',()=>46],
  ['slope',(dx,dz)=>Math.min(57,Math.max(15,38+.22*dx-.135*dz))],
  ['crater edge',()=>46],
]){
  const w=scene();
  const samples=[];
  for(let j=0;j<GN;j++)for(let i=0;i<GN;i++){
    const dx=(i+.5)*pitch-HALF-x,dz=(j+.5)*pitch-HALF-z,k=(j*GN+i)*4;
    w.gd[k]=surface(dx,dz);
    const distance=Math.hypot(dx,dz);
    if(distance<=14)samples.push({dx,dz,distance,original:w.gd[k]});
  }
  w.gmax=60;
  const dig=[];
  w.under={dig:(...args)=>dig.push(args),flow:{at:()=>null,invalidate:noop},dispose:noop};
  if(name==='crater edge'){
    w.crater(x-16,z,16,7);
    assert(w.height(x-8,z)<45);
    assert(w.height(x+4,z)>46);
    assert.deepEqual(dig,[[x-16,z,16,7]]);
  }
  const read=s=>w.height(x+s.dx,z+s.dz);
  for(const s of samples)s.start=s.prev=read(s);
  const f={G:{world:w,fx:{dust:noop},shake:noop,audio:{thud:noop}},dist:()=>90,sc:1,
    body:{point:(joint,a,b,c,out)=>out.set(x,w.height(x,z),z)},plan:{fly:false}};
  const center=samples.find(s=>!s.distance),rim=samples.filter(s=>s.distance>=5.5&&s.distance<9.35);
  const rim8=rim.find(s=>s.dx===8&&s.dz===0);
  assert(center && rim8);
  let first,firstRim;
  for(let step=0;step<420;step++){
    Fighter.prototype.step.call(f,step%2?'footR':'footL',15);
    if(!step){
      first=read(center)-center.start;
      firstRim=read(rim8)-rim8.start;
      assert(first<-.26 && first>-.44,name+' depression '+first);
      assert(firstRim>0,name+' no lip at +8 m');
    }
    for(const s of samples){
      const y=read(s);
      assert(Number.isFinite(y));
      if(s.distance<5.5)assert(y<=s.prev,name+' raised the foot contact');
      else if(s.distance<9.35)assert(y>=s.prev && y<=s.original+9.00001,name+' cut or overfilled the lip');
      else assert.equal(y,s.start,name+' disturbed ground beyond the rim');
      s.prev=y;
    }
  }
  assert.equal(dig.length,name==='crater edge'?1:0,'light steps triggered underground damage');
  const stable=rim.map(read);
  for(let i=0;i<80;i++)Fighter.prototype.step.call(f,'footL',15);
  assert.deepEqual(rim.map(read),stable,'rim continued to grow after the floor was reached');
  w.crater(x+32,z,14,2.4);
  assert.deepEqual(dig.at(-1),[x+32,z,14,2.4]);
  console.log('PASS footsteps',name,JSON.stringify({steps:500,firstCenter:round(first),firstRim8:round(firstRim),
    peakAboveTerrain:round(Math.max(...rim.map(s=>read(s)-s.original))),minimumChange:round(Math.min(...rim.map(s=>read(s)-s.start)))}));
  w.dispose();
}

// A diagonal can reach the sloping edge after entering the enclosing box.
// Trace to both ends of the ridge as well as an isolated trapezoid.
for(const rotated of [false,true]){
  const w=scene(),v=new Volume(0,0,0,rotated?6:4,3,rotated?4:6,0,.3);
  pitched(v,'gable',{maxPitch:10},rng(25));
  w.add([v]);
  const point=(u,y,v)=>rotated?new T.Vector3(v,y,u):new T.Vector3(u,y,v);
  for(const sign of [-1,1])for(const [u,y,hit] of [[0,18,true],[8,18,false],[-8,18,false],[8,12.5,true],[11,18,false]]){
    const h=newHit(),t=w.trace(point(u,y,sign*40),point(0,0,-sign),80,0,h);
    assert.equal(!!h.v,hit,JSON.stringify({rotated,u,y,sign,t}));
    if(!hit)assert.equal(t,80);
  }
  w.dispose();
}
for(const rotate of [false,true]){
  const w=scene(),v=new Volume(0,0,0,4,3,4,0,.3);
  v.hide=true;
  const p=(x,y,z)=>rotate?[z,y,-x]:[x,y,z];
  quad(v,p(-10,0,0),p(10,0,0),p(2,10,0),p(-2,10,0),0,.3,{th:4});
  w.add([v]);
  const check=(o,d,expected)=>{
    const h=newHit();
    const actual=w.trace(new T.Vector3(...p(...o)),new T.Vector3(...p(...d)).normalize(),40,0,h);
    assert(Math.abs(actual-expected)<1e-5,JSON.stringify({rotate,o,d,expected,actual}));
  };
  check([9,9,1],[-1,-1,-.5],6.2/1.8*1.5);
  check([0,5,-2],[0,0,1],0);
  check([6,5,8],[0,0,-1],8);
  check([6.01,5,8],[0,0,-1],40);
  check([-9,9,-2],[1,0,0],6.2);
  w.dispose();
}
console.log('PASS rotated gables, diagonal, edge, inside and delayed entry');

// A flared cap is wider at the top. Its corners are outside the original
// base slab, the old bounding sphere and (at x or z > 64) the cell bucket.
for(const rotate of [false,true]){
  const w=scene(),v=new Volume(59,0,59,1,3,1,0,.3);
  v.hide=true;
  const p=(x,y,z)=>rotate?[z,y,-x]:[x,y,z];
  quad(v,p(-2,0,0),p(2,0,0),p(10,10,0),p(-10,10,0),0,.3,{th:2});
  w.add([v]);
  const check=(o,d,expected)=>{
    const origin=new T.Vector3(...p(...o)).add(new T.Vector3(59,0,59));
    const actual=w.trace(origin,new T.Vector3(...p(...d)),35,0,newHit());
    assert(Math.abs(actual-expected)<1e-5,JSON.stringify({rotate,o,d,expected,actual}));
  };
  for(const sign of [-1,1]){
    check([9.1*sign,9,14],[0,0,-1],14);
    check([9.3*sign,9,14],[0,0,-1],35);
    check([8*sign,1,14],[0,0,-1],35);
    check([8*sign,4.25,-1],[0,1,0],3.25);
    check([8*sign,9,-1],[0,1,0],0);
  }
  w.dispose();
}
// A pointed base shouldn't make a broad cap burn off like a wire.
{
  const w=scene(),v=new Volume(0,0,0,1,3,1,0,.3);
  v.hide=true;
  quad(v,[0,0,0],[0,0,0],[9,10,0],[-9,10,0],0,.3);
  w.add([v]);
  const h=newHit(),distance=w.trace(new T.Vector3(7,9,14),new T.Vector3(0,0,-1),35,0,h);
  assert(Math.abs(distance-14)<1e-5 && h.v===v && !h.thin.length,'solid cap treated as thin');
  w.dispose();
}
console.log('PASS flared panels, wider bounds across spatial buckets and thin classification');

// Swap only the old narrow phase into the current game, leaving every
// building, camera, voxel, spatial bucket and attempted ray identical.
//
// The import of ./js/review-strike.js further down is NOT dangling: the file
// deliberately does not exist on disk. It is served by page.route below with the
// historical js/strike.js fetched from the pinned commit, which is how the old
// narrow phase is swapped in. A previous review recorded this as a dangling
// import; it is an intentional substitution, and the test passes.
const REVIEW_COMMIT='c99feada4a8e701fd2e724b8c0a0d0cb7ad0eca2';
let baseline;
try {
  baseline=execFileSync('git',['show',REVIEW_COMMIT+':js/strike.js'],
    {cwd:new URL('../../',import.meta.url),encoding:'utf8',stdio:['ignore','pipe','pipe']});
} catch (e) {
  // A shallow clone, a re-written history or a tarball export will not have this
  // commit. This test cannot verify anything without it, so it must not report
  // success -- a gate that passes without executing is worse than one that fails.
  // Exit 3 means "precondition missing"; tests/run.mjs reports that as skipped
  // with this reason, and counts it as neither passed nor failed.
  console.error('SKIP terrain-rays.mjs: the review commit '+REVIEW_COMMIT.slice(0,7)+' is not in this clone.');
  console.error('This test compares the current ray narrow phase against the historical one, so it needs');
  console.error('a full Git clone containing that commit. Run `git fetch --unshallow` or use a complete clone.');
  console.error('git said: '+String(e.stderr||e.message||'').trim().split('\n')[0]);
  process.exit(3);
}
assert.ok(baseline && baseline.length>1000,'the historical js/strike.js must be readable from '+REVIEW_COMMIT.slice(0,7));
const results=[];
await session(async page=>{
  await page.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    const g=__game,scenario=g.scenario.bind(g);
    const {Strike}=await import('./js/review-strike.js');
    const {Box3,BoxGeometry,Vector3,Ray,Matrix4}=await import('three');
    window.checkCity=async city=>{
      // Free Play uses a random seed for authored cities, independent of the
      // displayed world code. Pin the actual build seed too for repeatability.
      g.scenario=id=>({...scenario(id),city,seed:782});
      g.state='menu';
      await g.load('free',false);
      g.state='play';
      window.run(.5);
      const w=g.world,seen=new Set(),boxes=[];
      if(w.kind!=='city'||g.sc.city!==city||!w.plan||g.seed!==782||g.player.key!=='astral')throw Error('City setup failed '+city);
      for(const pool of w.pools){
        if(seen.has(pool.mesh))continue;
        seen.add(pool.mesh);
        const M=pool.M;
        for(let i=0;i<pool.high;i++){
          const k=i*16;
          if(!M[k+15])continue;
          const m=new Matrix4().fromArray(M,k);
          if(Math.abs(m.determinant())<1e-9)continue;
          const dims=[0,4,8].map(j=>Math.hypot(M[k+j],M[k+j+1],M[k+j+2]));
          const t=pool.kind>2?pool.aT.array[i*2]:0;
          const historicalThin=[...dims].sort((a,b)=>a-b)[1]<1.3;
          dims[0]*=Math.max(1,1-t);
          const radius=(dims[0]+dims[1]+dims[2])*.5;
          boxes.push({M,k,x:M[k+12],y:M[k+13],z:M[k+14],radius,t,kind:pool.kind,historicalThin,thin:dims.sort((a,b)=>a-b)[1]<1.3});
        }
      }
      // Retain hitCheck's historical box-entry result. For the decisive
      // reference use the 12 rendered triangles with the vertex shader's
      // exact taper, independent of the production half-space clipping.
      const cube=new BoxGeometry(1,1,1),corners=new Map(),ids=cube.index.array;
      const unit=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5));
      const m=new Matrix4(),inv=new Matrix4(),r=new Ray(),v=new Vector3();
      function tapered(b){
        if(!corners.has(b.t)){
          const a=cube.attributes.position;
          corners.set(b.t,Array.from({length:a.count},(_,i)=>{
            const p=new Vector3().fromBufferAttribute(a,i);
            p.x*=1-b.t*(p.y+.5);
            return p;
          }));
        }
        return corners.get(b.t);
      }
      const actor=g.player,eye=actor.center(actor.pos.clone());
      eye.y=Math.max(eye.y,40);
      let seed=7;
      const random=()=> (seed=seed*16807%2147483647)/2147483647;
      const counts=()=>({eligible:0,sampled:0,previous:0,current:0,fixed:0,new:0});
      const report={city,buildings:w.buildings.length,boxes:boxes.length,slopes:boxes.filter(b=>b.t>0).length,
        flares:boxes.filter(b=>b.t<0).length,reference:counts(),historic:counts(),differences:[],changed:0};
      const previous=(o,d)=>{
        const original=w.pieces;
        try{w.pieces=Strike.pieces;return w.trace(o,d,1500,0);}
        finally{w.pieces=original;}
      };
      const rounded=n=>Number(n.toFixed(5));
      for(let q=0;q<720;q++){
        const target=boxes[Math.floor(random()*boxes.length)],o=eye.clone();
        o.y+=40*random();
        const d=new Vector3(target.x+random()*2-1,target.y+random()*2-1,target.z+random()*2-1).sub(o).normalize();
        let exact=1500,historic=1500,hit=null,oldHit=null;
        for(const b of boxes){
          const x=b.x-o.x,y=b.y-o.y,z=b.z-o.z,along=x*d.x+y*d.y+z*d.z;
          if(along< -b.radius||along-b.radius>Math.max(exact,historic)||x*x+y*y+z*z-along*along>b.radius*b.radius)continue;
          m.fromArray(b.M,b.k);
          r.set(o,d).applyMatrix4(inv.copy(m).invert());
          if(unit.containsPoint(r.origin))continue;
          if(r.intersectBox(unit,v)){
            const accepted=!b.t||Math.abs(v.x)<=.5*(1-b.t*(v.y+.5))+.01;
            const distance=v.applyMatrix4(m).distanceTo(o);
            if(distance>=1&&accepted&&distance<historic){historic=distance;oldHit=b;}
            if(!b.t&&distance>=1&&distance<exact){exact=distance;hit=b;}
          }else if(b.t>=0)continue;
          if(!b.t)continue;
          const a=tapered(b);
          for(let i=0;i<ids.length;i+=3)if(r.intersectTriangle(a[ids[i]],a[ids[i+1]],a[ids[i+2]],false,v)){
            const distance=v.applyMatrix4(m).distanceTo(o);
            if(distance>=1&&distance<exact){exact=distance;hit=b;}
          }
        }
        const eligible=(b,t,historical=false)=>{
          if(!b||(historical?b.historicalThin:b.thin)||t<8||t>850)return false;
          for(let l=0;l<t;l+=4)if(o.y+d.y*l<w.height(o.x+d.x*l,o.z+d.z*l))return false;
          return true;
        };
        const historical=eligible(oldHit,historic,true),reference=eligible(hit,exact);
        if(!historical&&!reference)continue;
        const sampled=w.ray(o,d,900,2.5,8),prior=previous(o,d),oldTaper=w.hit.piece?.t??null;
        const current=w.trace(o,d,1500,0);
        const record=(row,t)=>{
          row.eligible++;
          const before=Math.abs(prior-t)>8,after=Math.abs(current-t)>8;
          if(Math.abs(sampled-t)>8)row.sampled++;
          if(before)row.previous++;
          if(after)row.current++;
          if(before&&!after)row.fixed++;
          if(!before&&after)row.new++;
        };
        if(historical)record(report.historic,historic);
        if(reference){
          record(report.reference,exact);
          if(Math.abs(prior-current)>.01)report.changed++;
          if(Math.abs(current-exact)>8||Math.abs(prior-exact)>8)report.differences.push({
            q,o:o.toArray().map(rounded),d:d.toArray().map(rounded),surface:[hit.x,hit.y,hit.z,hit.kind,hit.t].map(rounded),
            exact:rounded(exact),historic:rounded(historic),prior:rounded(prior),current:rounded(current),
            oldTaper,traceKind:w.rayKind,tracePiece:w.hit.piece?.t??null
          });
        }
      }
      cube.dispose();
      return report;
    };
  });
  for(const city of ['Philadelphia','Tokyo','New_York_City']){
    const report=await page.evaluate(city=>window.checkCity(city),city);
    console.log(JSON.stringify(report));
    results.push(report);
  }
},{quality:'low',mode:'free',options:{body:'astral',scene:'free',place:'noon',army:false,riv:false,seed:782},
  setup:page=>page.route('**/js/review-strike.js',route=>route.fulfill({body:baseline,contentType:'application/javascript'}))});
assert.equal(new Set(results.map(r=>r.boxes)).size,3);
assert(results.some(r=>r.reference.fixed>0),'paired paths no longer reach any corrected slopes');
for(const row of results){
  assert(row.buildings>500&&row.reference.eligible>350&&row.slopes>0,'too few city paths');
  assert.equal(row.reference.new,0,'new discrepancies over 8 m in '+row.city);
  assert.equal(row.reference.current,0,'unresolved discrepancy over 8 m in '+row.city);
}
console.log('PASS 2160 attempted paths,',results.reduce((n,r)=>n+r.reference.eligible,0),'eligible');
