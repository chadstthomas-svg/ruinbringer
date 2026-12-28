// Ruinbringer Â· character pack. Each return value is ONE mesh in the original socket.
// Retain the game's instance batches, aGlow attribute, paint/panel shaders and destruction.
// +Z faces forward, +Y is up. All distances precede Army's uniform 1.15Ã— instance scale.
import * as T from 'three';
import { bx, cy, merge, paintGeo } from './models.js';

const TAU = Math.PI * 2, PI = Math.PI, SIDES = [-1, 1];
const steel = 0x8596a2, alloy = 0xc6d1d3, iron = 0x3b4750, ink = 0x151d23, voidC = 0x090e13;
const yellow = 0xf5ab2b, red = 0xff412b, glow = 0x94ecff, glass = 0x234157;
const olive = 0x596146, moss = 0x788367, hedge = 0x353e2f;
const put = (g, x, y, z, rx=0, ry=0, rz=0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
const box = (w,h,d,c) => bx(w,h,d,0,0,0,c);
const oval = (w,h,d,x,y,z,c,l=0,n=18) => paintGeo(new T.SphereGeometry(1,n,Math.round(n*.6)).scale(w,h,d).translate(x,y,z),c,l);
const ring = (r,t,x,y,z,c,a=0,l=0,n=24) => paintGeo(new T.TorusGeometry(r,t,5,n).rotateX(a).translate(x,y,z),c,l);
function rod(A,B,r,c,n=6,l=0) {
  const a = new T.Vector3(...A), b = new T.Vector3(...B), d = b.clone().sub(a);
  const g = cy(r,r,d.length(),0,0,0,c,n,null,l);
  return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())).translate(...a.lerp(b,.5));
}
// Hard chines catch the key light. Cross sections are [z, half-beam, keel, crown].
function hull(S,c,b=.22) {
  const P=[], F=(a,d,e)=>P.push(...a,...d,...e);
  const R=S.map(([z,w,y,t,x=0])=>{
    const v=(t-y)*b, u=w*(1-b);
    return [[w,t-v],[u,t],[-u,t],[-w,t-v],[-w,y+v],[-u,y],[u,y],[w,y+v]].map(([i,j])=>[i+x,j,z]);
  });
  for(let i=1;i<R.length;i++) for(let k=0;k<8;k++){
    const a=R[i-1], d=R[i], n=(k+1)%8;
    F(a[k],a[n],d[n]); F(a[k],d[n],d[k]);
  }
  for(let i=1;i<7;i++){ const a=R[0],d=R.at(-1); F(a[0],a[i+1],a[i]); F(d[0],d[i],d[i+1]); }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.computeVertexNormals();
  return paintGeo(g,c);
}
function wing(points,y,h,c,l=0) {
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,z)));
  const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});
  return paintGeo(g.rotateX(PI/2).translate(0,y+h/2,0),c,l);
}
function barrel(L,r,x,y,z,c=iron) {
  return [
    cy(r*.84,r,L,x,y,z+L/2,c,16,'x'),
    cy(r*1.5,r*1.5,L*.29,x,y,z+L*.145,steel,16,'x'),
    cy(r*1.27,r*1.27,L*.15,x,y,z+L*.57,ink,16,'x'),
    cy(r*1.33,r*1.33,L*.078,x,y,z+L*.96,iron,16,'x'),
    cy(r*1.34,r*1.34,L*.018,x,y,z+L*.925,yellow,16,'x'),
    cy(r*.79,r*.79,L*.009,x,y,z+L,voidC,16,'x')
  ];
}

// Tracked armour. The glacis sweeps into two separate headlight cages.
function tank(separate = false) {
  const a=[
    hull([[-3.73,1.73,.55,1.5],[-3.36,1.99,.41,1.74],[2.17,1.99,.41,1.74],[3.78,1.69,.88,1.22]],olive),
    cy(1.47,1.5,.23,0,1.78,-.3,iron,20),
    hull([[-2.28,1.19,1.92,2.58],[-1.8,1.52,1.8,2.78],[.52,1.53,1.82,2.72],[1.75,.84,1.99,2.47]],moss,.29),
    bx(1.02,.59,1.23,0,2.3,1.43,hedge),...barrel(4.9,.155,0,2.35,1.86),
    cy(.48,.53,.24,.62,2.83,-.73,hedge,12), cy(.38,.45,.13,.62,3.01,-.73,olive,14),
    bx(.57,.28,.57,-.6,2.85,.15,ink),bx(.39,.12,.08,-.6,2.89,.45,glow,.85),
    bx(2,.12,.94,0,1.76,-2.91,ink),bx(2.35,.38,.32,0,2.24,-2.36,hedge)
  ];
  for(let i=0;i<10;i++) a.push(bx(.085,.1,.83,-.855+i*.19,1.85,-2.92,steel));
  for(const s of SIDES) {
    const x=s*1.93;
    a.push(
      hull([[-3.93,.47,.54,1.17,x],[-3.34,.47,.1,1.31,x],[3.24,.47,.1,1.31,x],[3.94,.47,.62,1.16,x]],ink),
      bx(1.06,.16,7.69,x,1.44,0,hedge), bx(.78,.29,.4,x,1.46,3.69,ink),
      bx(.34,.17,.08,x,1.48,3.92,0xffebae,3),bx(.31,.15,.08,x,1.44,-3.88,red,2),
      bx(.22,.25,1.85,s*1.52,2.23,-.37,hedge),
      put(box(.08,.84,1.61,olive),s*1.25,2.3,1.05,0,-s*.48),
      cy(.028,.038,1.29,s*.96,3.28,-1.52,ink,5),bx(.12,.12,.12,s*.96,3.93,-1.52,yellow),
      bx(.14,.32,3.15,x,1.62,-1.81,olive),
      put(box(1.19,.17,1.24,hedge),s*.67,1.524,2.96,.314),
      put(box(1.11,.13,1.11,olive),s*.67,1.627,2.96,.314),
      bx(.24,.24,.34,s*.94,1.19,3.75,iron),
      ring(.141,.038,s*.94,1.19,3.934,steel,0,0,10),
      cy(.18,.21,.36,s*1.17,1.07,-3.71,iron,10,'x'),
      cy(.118,.135,.09,s*1.17,1.07,-3.908,voidC,10,'x'),
      bx(.72,.49,.21,s*.53,1.02,-3.76,hedge)
    );
    for(let i=0;i<7;i++) {
      const z=-2.97+i*.98;
      a.push(cy(.436,.436,.14,s*2.385,.62,z,iron,10,'z'),cy(.31,.31,.1,s*2.485,.62,z,olive,10,'z'),
        cy(.105,.105,.12,s*2.55,.62,z,steel,7,'z'),bx(.22,.55,.91,s*2.43,1.16,z,i%3?olive:moss),
        bx(.065,.12,.19,s*2.55,1.3,z-.28,i===5?yellow:hedge));
    }
    for(let i=0;i<18;i++) a.push(bx(.99,.095,.27,x,.082,-3.13+i*.368,0x262b2d));
    for(let i=0;i<4;i++) {
      a.push(put(box(.98,.12,.235,iron),x,.203+i*.156,3.32+i*.164,-.75),
             put(box(.98,.12,.235,iron),x,.203+i*.156,-3.36-i*.15,.75),
             bx(.16,.49,.46,s*1.59,2.26,-1.49+i*.53,i===2?yellow:olive));
    }
    for(let i=0;i<3;i++) a.push(put(cy(.095,.11,.41,0,0,0,ink,8),s*1.45,2.69,-.89+i*.25,0,0,-s*.65));
  }
  if (separate) {
    // Separate whole authored components at the turret ring. No triangle
    // slicing, open seams or per-explosion geometry construction.
    const chassis = [], turret = [];
    for (const part of a) {
      part.computeBoundingBox();
      const {min,max} = part.boundingBox;
      ((min.y+max.y)*.5>1.93 ? turret : chassis).push(part);
    }
    chassis.push(cy(1.17,1.17,.07,0,1.92,-.3,voidC,16));
    return {hull:merge(chassis), turret:merge(turret).translate(0,-2.35,0)};
  }
  return merge(a);
}

// Tandem gunship. Rotor hub and blades follow the original separate instance matrix.
function heli() {
  const a=[
    hull([[-3.18,.54,-.45,.63],[-1.82,1.21,-1.18,1.06],[.68,1.21,-1.34,1.13],[2.6,.87,-1,.74],[4.06,.41,-.68,-.26]],olive,.33),
    hull([[.42,.87,.55,1.28],[1.38,.94,.23,1.35],[2.57,.89,-.21,.86],[3.78,.46,-.35,-.04]],glass,.23),
    hull([[-8.77,.19,.33,.74],[-6,.28,.13,.71],[-2.5,.61,-.32,.67]],hedge),
    hull([[-9.07,.07,1.89,2.47],[-8.4,.13,.01,2.47],[-7.58,.14,.22,.77]],olive),
    bx(3.41,.13,.64,0,.43,-7.58,olive),bx(.11,.11,.6,0,2.46,-8.77,red,4),
    cy(.22,.33,.36,0,1.46,0,iron,12),cy(.46,.39,.22,0,1.19,0,hedge,12),
    oval(.41,.44,.51,0,-.74,3.74,ink),cy(.19,.22,.14,0,-.72,4.18,glow,10,'x',2),
    cy(.31,.35,.43,0,-1.35,2.06,iron,10),...barrel(1.63,.07,0,-1.49,2.14),
    bx(.19,.16,.19,0,-1.37,-.41,red,5),
    rod([0,1.36,1.38],[0,.86,2.57],.043,ink),rod([0,.86,2.57],[0,-.03,3.79],.044,ink)
  ];
  for(const s of SIDES){
    const x=s*.77;
    a.push(
      rod([x,1.31,1.37],[s*.8,.81,2.58],.063,moss),rod([s*.8,.81,2.58],[s*.4,-.03,3.79],.061,moss),
      rod([s*.79,.83,2.59],[s*.85,-.21,2.57],.07,hedge),rod([s*.82,-.21,2.55],[s*.4,-.35,3.77],.064,hedge),
      rod([0,.86,2.57],[s*.79,.83,2.59],.044,hedge),rod([0,-.03,3.79],[s*.4,-.03,3.79],.045,hedge),
      cy(.42,.48,2.82,s*1.01,.65,-.83,hedge,12,'x'),cy(.31,.35,.2,s*1.01,.65,.65,ink,12,'x'),
      cy(.45,.37,.63,s*1.01,.65,-2.43,steel,12,'x'),cy(.23,.32,.15,s*1.01,.65,-2.72,ink,12,'x'),
      wing([[s*.91,.88],[s*2.84,.28],[s*2.84,-.28],[s*.91,-.78]],-.14,.18,olive),
      bx(.14,.14,.36,s*2.84,-.1,-.1,s>0?red:glow,3),
      bx(.24,.42,.69,s*2.15,-.37,-.04,iron),cy(.41,.41,2.12,s*2.15,-.74,.3,hedge,14,'x'),
      cy(.37,.37,.13,s*2.15,-.74,1.37,steel,14,'x'),
      rod([s*.74,-.94,1.31],[s*1.36,-1.83,1.02],.095,iron),rod([s*.74,-.92,-1.57],[s*1.36,-1.83,-1.96],.095,iron),
      rod([s*1.36,-1.83,-2.4],[s*1.36,-1.83,1.59],.077,ink),rod([s*1.36,-1.83,1.59],[s*1.36,-1.62,2.03],.077,ink)
    );
    for(let k=0;k<6;k++)a.push(cy(.084,.084,.07,s*2.15+.226*Math.cos(k*TAU/6),-.74+.226*Math.sin(k*TAU/6),1.46,ink,7,'x'));
    for(let k=0;k<4;k++)a.push(bx(.11,.059,.66,s*1.45,.46+.117*k,-1.24,steel));
  }
  a.push(cy(.14,.14,.73,0,1.69,-8.62,iron,10,'z'));
  for(let i=0;i<4;i++)a.push(put(bx(.087,1.13,.15,0,.62,0,ink),.39,1.69,-8.62,i*PI/2+.37),
    put(bx(.093,.21,.158,0,1.09,0,yellow),.39,1.69,-8.62,i*PI/2+.37));
  return merge(a);
}
function rotor() {
  const a=[cy(.38,.48,.27,0,1.73,0,steel,16),cy(.16,.19,.09,0,1.91,0,iron,12)];
  for(let i=0;i<4;i++){
    const r=i*PI/2;
    a.push(wing([[-.19,.93],[.23,.93],[.23,6.74],[-.07,7.53],[-.39,7.53],[-.24,6.7]],1.75,.077,ink).rotateY(r),
       bx(.319,.084,.27,-.182,1.75,7.21,yellow).rotateY(r),
       bx(.17,.14,1.26,0,1.75,.69,steel).rotateY(r),cy(.13,.14,.16,0,1.8,.75,iron,8).rotateY(r));
  }
  return merge(a);
}

// Delta interceptor. Raised spars, paired intake lips, twin cans and ventral stores.
function jet() {
  const grey=0x708191, satin=0x98a4ac, dark=0x344254;
  const a=[
    hull([[-6.37,1.07,-.37,.42],[-4.4,1.33,-.59,.62],[-1,1.17,-.69,.9],[1.65,.91,-.62,.77],[4.55,.61,-.34,.52],[6.05,.34,-.19,.29],[7.6,.038,-.02,.04]],grey,.32),
    hull([[5.68,.44,-.23,.36],[6.32,.32,-.17,.26],[7.64,.024,-.014,.03]],iron,.34),
    hull([[-3.73,.27,.32,.67],[-1.2,.41,.6,.98],[.69,.54,.63,1.13],[1.84,.48,.61,.98]],satin),
    oval(.6,.66,1.92,0,.718,2.48,glass),ring(.57,.043,0,.744,2.98,dark).scale(1,1.135,1)
  ];
  for(const s of SIDES){
    const W=(q,y,h,c,l)=>wing(q.map(([x,z])=>[x*s,z]),y,h,c,l);
    a.push(
      W([[.52,4.19],[1.73,1.46],[6.43,-2.63],[6.32,-3.7],[3.94,-3.4],[1.14,-4.14],[.54,-4]],-.01,.212,grey),
      W([[.72,3.62],[1.82,1.28],[6.36,-2.64],[6.38,-3.08],[1.86,.56]],.113,.048,satin),
      W([[1.33,-2.74],[5.94,-2.91],[6.15,-3.61],[3.83,-3.31],[1.35,-3.95]],.117,.033,dark),
      W([[5.91,-2.24],[6.42,-2.66],[6.29,-3.61],[5.93,-3.52]],.161,.05,yellow),
      W([[.94,-3.88],[3.72,-5.98],[3.41,-6.87],[.96,-6.25]],-.14,.16,dark),
      W([[.95,-4.19],[3.42,-6],[3.35,-6.49],[1.04,-5.7]],-.045,.064,satin),
      hull([[-6.41,.54,-.44,.45,s*.77],[-3.7,.58,-.6,.57,s*.83],[.82,.45,-.7,.06,s*1.18],[1.46,.39,-.61,-.03,s*1.12]],grey),
      bx(.74,.427,.09,s*1.12,-.335,1.484,voidC),
      cy(.58,.46,.87,s*.77,0,-6.34,iron,16,'x'),cy(.38,.38,.12,s*.77,0,-6.78,0xff6e22,16,'x',3),
      cy(.23,.17,.16,s*.77,0,-6.81,0xfde0ab,14,'x',5),
      bx(.154,.25,.79,s*3.65,-.24,-1.71,dark),cy(.126,.126,2.34,s*3.65,-.42,-1.69,alloy,10,'x'),
      cy(.011,.123,.51,s*3.65,-.42,-.265,yellow,10,'x'),bx(.49,.058,.33,s*3.65,-.42,-2.59,dark),
      bx(.15,.132,.44,s*6.39,.061,-3.21,s>0?red:glow,2)
    );
    const fin=(q,h,c)=>put(wing(q,0,h,c),s*.92,.1,0,0,0,s>0?1.25:1.89);
    a.push(fin([[0,-3.11],[2.69,-5.73],[2.61,-6.74],[0,-6.12]],.17,dark),
      fin([[1.92,-5.16],[2.38,-5.65],[2.34,-6.57],[1.85,-6.49]],.18,yellow),
      fin([[.25,-3.8],[1.53,-5.16],[1.48,-6.14],[.22,-5.97]],.18,grey));
    for(let i=0;i<5;i++)a.push(put(box(.5,.072,.174,dark),s*1.56,.147,-1.64+i*.278,0,s*.21));
    for(let i=0;i<10;i++)a.push(put(bx(.035,.09,.61,0,.5,0,i%2?steel:ink),s*.77,0,-6.36,0,0,i*TAU/10));
  }
  return merge(a).scale(1.35,1.35,1.35);
}

// Hive hunter. Nested violet shells, a luminous aperture and paired serrated mandibles.
function drone() {
  const chitin=0x433056, lilac=0x9077a1, deep=0x1e172b, jade=0x61ffd0;
  const a=[oval(1.38,1.11,2.84,0,0,-.22,deep,0,16),
    oval(1.06,.96,1.26,0,0,1.59,chitin),oval(.84,.78,.89,0,0,2.35,ink),
    ring(.676,.095,0,0,2.9,lilac,0,0,18),ring(.55,.061,0,0,2.992,jade,0,4,18),
    oval(.455,.455,.51,0,0,2.96,jade,4.6,14),oval(.11,.32,.055,0,0,3.44,deep,0,10),
    hull([[-5.01,.007,.12,.16],[-1.35,.48,.26,1.29],[.18,.43,.31,1.38],[2.21,.19,.47,.96]],chitin)];
  for(const s of SIDES) {
    const W=(q,y,h,c,l=0)=>wing(q.map(([x,z])=>[s*x,z]),y,h,c,l);
    a.push(
      W([[.47,2],[1.43,1.33],[2.79,-.17],[2.27,-.63],[2.49,-1.33],[1.98,-1.64],[2.06,-2.91],[.42,-1.62]],0,.29,chitin),
      W([[1.36,1.18],[2.66,-.188],[2.25,-.46],[1.68,-.31]],.16,.051,lilac),
      W([[1.12,1.28],[1.44,.94],[1.94,-.84],[1.61,-.61]],.204,.058,jade,2),
      hull([[-4.93,.016,.89,.927,s*2.35],[-1.64,.44,.33,.85,s*1.4],[.55,.68,.02,1,s*1.16],[1.52,.35,.05,.73,s*1.09]],chitin,.32),
      hull([[-4.21,.02,-.88,-.82,s*1.74],[-1.3,.31,-.84,-.21,s*1.15],[.74,.48,-.78,-.12,s*1.14],[1.86,.09,-.62,-.52,s*1.36]],lilac,.3),
      hull([[.1,.32,-.57,.45,s*1.07],[1.92,.29,-.74,.21,s*1.09],[3.12,.18,-.83,-.29,s*1.41],[3.85,.01,-.52,-.49,s*.94]],chitin),
      rod([s*1.41,-.29,3.12],[s*.94,-.49,3.85],.042,jade,5,3.2));
    for(let i=0;i<5;i++){
      const z=-1.69+i*.56, x=s*(1.17+.034*i);
      a.push(rod([x,.87,z],[s*.49,1.13,z+.35],.051,i%2?jade:lilac,6,i%2?1.91:0),
        rod([s*1.42,.86,z],[s*1.72,.43,z-.25],.105,chitin,6));
    }
  }
  return merge(a);
}

const units = {tank,heli,rotor,jet,drone};
export function salvageGeometry() {
  const parts = tank(true);
  parts.wing = wing([[.52,4.19],[1.73,1.46],[6.43,-2.63],[6.32,-3.7],[3.94,-3.4],[1.14,-4.14],[.54,-4]],
    0,.212,0x66707a).scale(1.35,1.35,1.35).translate(-5/1.15,0,2/1.15);
  return parts;
}
export function machineGeometry(key,stock){
  const base = globalThis.__RuinStock === true || new URLSearchParams(globalThis.location?.search).get('cast') === 'stock';
  const geometry=base?stock():units[key]?units[key]():upgradeBoss(key,stock());
  geometry.name=key;
  return geometry;
}
function upgradeBoss(key,body) {
  const extra=[];
  if(key==='ship') seatHullFittings(body);
  fitOut(key,extra);
  return extra.length?merge([body,...extra]):body;
}
// The stock belt ends share the hull's end planes. Offset the plates by 8 cm
// and seat each original porthole on the sloping station instead of a flat plane.
function seatHullFittings(body) {
  const {position:p,color:c}=body.attributes;
  const belt=new T.Color(0x5a1f18), trim=new T.Color(0x464e56), port=new T.Color(0x0c0e10);
  const sample=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i); sample.fromBufferAttribute(c,i);
    const matches=v=>Math.abs(sample.r-v.r)+Math.abs(sample.g-v.g)+Math.abs(sample.b-v.b)<1e-5;
    if((z===-115||z===116)&&(matches(belt)||matches(trim)))p.setZ(i,z+Math.sign(z)*.08);
    if(matches(port)&&Math.abs(x)>16.73&&Math.abs(x)<17.07){
      const t=z< -30?(z+100)/70:(z+30)/70;
      const width=z< -30?15.5+1.5*t:17-.5*t;
      const top=z< -30?13:13+.5*t;
      const keel=z< -30?-10-t:-11;
      const beam=z< -30?12+2*t:14-t;
      p.setX(i,x+Math.sign(x)*(width-(width-beam)*(top-4)/(top-keel)-16.83));
      p.setY(i,y>6?y-4:y);
    }
  }
}

// Detail on a joint lives in that joint's local space. Losing the part takes the
// extra geometry with it. No new scene nodes, materials, texture slots or colliders.
const vermilion=0xb5311e, copper=0xb47146, marine=0x314b62, cyan=0x51ccfb;
function fitOut(key,a) {
  if(key==='ship') {
    // Iron Tide. Armoured belt follows the actual seven station hull.
    const S=[[-115,12,9,13,-10],[-100,15.5,12,13,-10],[-30,17,14,13,-11],[40,16.5,13,13.5,-11],
              [80,11,7,15.5,-10],[104,4.5,2,18,-8],[116,.6,.3,19.5,-3]];
    for(const s of SIDES){
      for(let j=1;j<S.length;j++){
        const A=S[j-1],B=S[j];
        function at(f,t,extra=0){
          const mix=k=>A[k]+(B[k]-A[k])*f;
          return [s*(mix(1)*(1-t)+mix(2)*t+extra),mix(3)*(1-t)+mix(4)*t,mix(0)];
        }
        const n=Math.ceil((B[0]-A[0])/8.3);
        for(let i=0;i<n;i++){
          const f=i/n,u=(i+1)/n;
          a.push(rod(at(f,.455,.14),at(u,.455,.14),.48,vermilion,5),
                 rod(at(f,.505,.16),at(u,.505,.16),.108,alloy,4),
                 rod(at(f,.135,.16),at(f,.396,.16),.115,iron,4));
          if(j<5){
            const p=at((i+.5)/n,.241,.16);
            a.push(cy(.76,.76,.29,...p,iron,10,'z'),cy(.54,.54,.43,...p,voidC,10,'z'));
            const start=at(f,.076,.23),end=at(u,.076,.23);
            a.push(rod(start,end,.29,marine,5));
          }
        }
      }
      // Independent runs of taut mast stays, life raft lashings and side ladders.
      a.push(rod([0,55,2],[s*9.2,28,-13],.104,ink),rod([0,54,2],[s*11.6,21,19],.104,ink),
             rod([0,51,-40],[s*11.3,21,-46],.102,ink),rod([0,52,-40],[s*11.6,21,-23],.1,iron),
             rod([0,50,-40],[0,53,2],.094,ink),
             bx(1.45,.59,8.18,s*11.45,44.96,8.74,marine),bx(.64,.64,1.37,s*11.98,45.18,11.89,s>0?red:glow,3));
      for(let i=0;i<8;i++)a.push(bx(.33,.22,2.1,s*12.9,14.11+i*.87,6,iron));
      for(const z of [-38,-27,-16])for(const d of [-2.25,2.25])a.push(ring(1.414,.115,s*13.8,22.6,z+d,iron,0,0,12));
      for(let i=0;i<6;i++)a.push(bx(.26,1.76,.21,s*11.22,43.3,4.68+i*1.7,marine));
      // Chain lockers at the bow with a paired capstan, plus stern safety bollards.
      a.push(cy(1.36,1.68,.9,s*4.6,16.87,87,iron,14),cy(1.02,1.02,1.33,s*4.6,17.6,87,ink,14),
             cy(1.46,1.46,.35,s*4.6,18.36,87,steel,14),rod([s*4.6,17.62,87],[s*3.9,18.4,102],.32,ink),
             cy(.79,.83,2.22,s*8.93,14,-108,ink,12),cy(1.03,1.03,.26,s*8.93,15.21,-108,steel,12));
      for(let i=0;i<9;i++)a.push(put(box(1.29,.12,.49,i%2?alloy:yellow),s*8.46,13.17,-109+i*.86,0,s*.34));
    }
    a.push(cy(1.42,2.11,2.12,0,20.19,111.2,marine,12),cy(.165,.22,8.52,0,24.18,111.2,steel,8),
           oval(.43,.41,.43,0,28.43,111.2,red,4,8),bx(23.4,.62,10.14,0,41.89,9,vermilion));
    for(let i=0;i<14;i++)a.push(bx(.27,1.78,.24,-10.55+i*1.62,43.3,13.74,marine));
    for(const z of [-12,-30]){
      a.push(cy(3.91,4.24,.94,0,46.08,z-1.34,voidC,24),ring(4.33,.29,0,46.19,z-1.34,iron,PI/2));
      for(let i=0;i<12;i++)a.push(put(bx(.27,3.28,.46,0,0,4.59,marine),0,42.54,z-.94,0,i*TAU/12));
    }
  }
  if(key==='radar'){
    for(let i=0;i<12;i++)a.push(bx(.96,3.34,.19,-6.12+i*1.11,0,.689,marine),
       bx(.71,.25,.11,-6.12+i*1.11,.81,.804,i%3?steel:glow,i%3?0:1.6));
    a.push(bx(14,.19,.28,0,-.53,.73,alloy),bx(14,.19,.28,0,.5,.73,alloy));
  }
  if(key==='turret'){
    for(const s of SIDES){
      a.push(cy(1.36,1.47,.43,s*3.08,6.22,.08,iron,12),cy(.99,1.07,.49,s*3.08,6.39,.08,steel,12),
             bx(1.88,.45,2.61,s*3.56,7.21,-3,marine),bx(1.29,.36,.18,s*3.56,6.83,-1.75,glow,1.4),
             put(box(.32,1.85,6.21,marine),s*6.4,2.77,-1,0,s*.066,s*.18));
      for(let i=0;i<5;i++)a.push(put(box(.38,1.61,.17,steel),s*6.59,2.76,-3.39+i*1.16,0,0,s*.18));
    }
    a.push(bx(1.63,.18,6.91,0,6.12,-2,vermilion),bx(10.86,.47,.91,0,3.53,-8.34,ink));
  }
  if(key==='guns')for(const x of [-3.4,0,3.4]){
    a.push(cy(1.36,1.36,.51,x,0,5.82,ink,16,'x'),cy(1.24,1.24,.81,x,0,8.3,steel,16,'x'),
      cy(.986,.986,1.72,x,0,17.55,marine,16,'x'),cy(1.12,1.12,.36,x,0,19.95,vermilion,16,'x'),
      cy(.72,.72,.22,x,0,21.12,voidC,18,'x'),ring(.88,.126,x,0,21.16,steel,0,0,16));
  }
  if(key==='cells'){
    for(const s of SIDES)for(let i=0;i<4;i++)a.push(bx(.42,4.51,2.73,s*6.61,3.24,-4.64+i*3.1,marine),
       bx(2.66,.61,.44,-4.64+i*3.1,5.36,s*6.51,i===2?yellow:iron));
  }
  if(key==='body') {
    // Bulwark. The orange service web frames the shoulder sockets and command deck.
    for(const s of SIDES){
      a.push(
        bx(2.81,1.71,27,s*18.67,8.71,-1.51,iron),
        bx(1.43,.38,23.31,s*18.67,9.68,-1.1,yellow),
        bx(.63,3.9,19.81,s*21.46,3.36,0,ink),
        rod([s*18.74,7.82,14],[s*9.31,7.29,22.38],1.11,iron,8),
        rod([s*17.64,8.83,14],[s*9.15,8.29,21.88],.36,copper,8),
        bx(.44,1.13,19.4,s*21.67,6.08,0,yellow),
        cy(2.61,2.61,.68,s*6,30.21,-22,steel,16),cy(1.86,1.86,.29,s*6,30.77,-22,voidC,16),
        bx(2.2,.72,9.81,s*5.41,24.11,-11,iron),
        bx(2.36,.33,.91,s*5.38,24.57,-6.6,yellow),
        put(box(1.82,2.74,11.89,yellow),s*10.47,6.11,25.36,.48,-s*.58,0)
      );
      for(let i=0;i<8;i++)a.push(put(box(.48,3.79,.8,steel),s*21.92,3.41,-8.02+i*2.26,.34));
      for(let i=0;i<3;i++)a.push(cy(2.45,2.45,.43,s*6,24.5+i*1.58,-22,i===1?yellow:ink,14));
      for(const z of [-19,17]){
        for(let j=0;j<8;j++)a.push(cy(.59,.59,.76,s*21.74,-3+5.71*Math.cos(j*PI/4),z+5.71*Math.sin(j*PI/4),steel,6,'z'));
      }
    }
    a.push(bx(13.7,.52,12.5,0,23.51,-11,iron));
    for(let i=0;i<7;i++)a.push(bx(.34,1.64,.36,-5.71+i*1.9,22,-5.33,ink));
    for(let i=0;i<6;i++)a.push(bx(11.37-i*.39,.73,.62,0,-5.62+i*1.09,31.24,ink));
  }
  if(key==='head'){
    a.push(ring(2.78,.32,0,-.4,16.58,iron,0,0,28),ring(2.24,.13,0,-.4,16.78,yellow,0,1.51),
      oval(1.82,1.82,.76,0,-.4,16.61,red,4,18),cy(1.03,1.19,.25,0,-.4,17.35,0xffdda2,20,'x',5),
      put(box(10.76,.91,6.74,iron),0,4.73,8.76,.28),put(box(1.23,.31,6.78,yellow),0,5.31,8.76,.28));
    for(const s of SIDES){
      a.push(put(box(1.6,2.83,7.93,iron),s*5.59,-2.55,11.01,0,-s*.28),
             put(box(1.7,.67,6.6,yellow),s*5.53,-1.29,10.98,0,-s*.28),
             bx(.91,.69,1.85,s*4.92,13.16,-3,red,2.53));
      for(let i=0;i<5;i++)a.push(put(box(.54,3.51,.38,ink),s*7.91,-1.1,i*1.36,.25));
    }
    for(let i=0;i<10;i++)a.push(put(bx(.34,.58,.54,0,2.83,0,alloy),0,-.4,16.78,0,0,i*TAU/10));
  }
  if(key==='thigh'||key==='shin') {
    const th=key==='thigh';
    for(const s of SIDES){
      const x=s*(th?4.82:4.35),y=th?-3:-1.23;
      a.push(cy(1.54,1.58,11.61,x,y,11.66,iron,12,'x'),
        cy(1.65,1.65,1.33,x,y,17.3,yellow,12,'x'),
        cy(1.21,1.21,14.48,x,y,25.21,alloy,12,'x'),
        cy(1.51,1.51,3.38,x,y,32.27,ink,12,'x'),
        cy(1.75,1.75,1.32,x,y,34,yellow,12,'x'),
        bx(.57,2.68,15.89,x,2.16,15.56,iron));
      for(let k=0;k<5;k++)a.push(put(box(.77,2.47,.82,k%2?yellow:steel),x+s*.41,2.14,9.8+k*2.71,.36));
      if(th){
        a.push(cy(4.12,4.12,.48,s*6.29,0,42,steel,20,'z'),cy(3.68,3.68,.53,s*6.42,0,42,ink,20,'z'),
          cy(1.3,1.3,.46,s*6.75,0,42,iron,12,'z'));
        for(let k=0;k<8;k++)a.push(cy(.42,.42,.44,s*6.69,2.91*Math.sin(k*PI/4),42+2.91*Math.cos(k*PI/4),alloy,6,'z'));
      }
    }
    a.push(bx(th?6:4.46,.5,13.01,0,th?6.68:6.92,17.42,iron));
    for(let i=0;i<6;i++)a.push(put(box(th?5.31:3.93,.62,1.02,i%2?yellow:steel),0,th?7.08:7.32,12.14+i*2.07,.28));
  }
  if(key==='foot'){
    a.push(cy(6.99,7.68,.82,0,3.12,0,ink,16),ring(6.2,.44,0,4.13,0,yellow,PI/2));
    for(let i=0;i<4;i++) {
      const angle=PI/4+i*PI/2;
      a.push(bx(3.81,.49,6.35,0,2.77,10.97,iron).rotateY(angle),
        bx(3.84,.57,1.24,0,2.99,13.41,yellow).rotateY(angle),
        bx(3.81,.42,.76,0,2.85,11.88,alloy).rotateY(angle));
    }
  }
  if(key==='cannon'){
    a.push(cy(2.75,2.83,3.33,0,0,12,ink,20,'x'),cy(2.89,2.89,.55,0,0,12.85,yellow,20,'x'),
      cy(2.02,2.02,5,0,0,25.11,iron,20,'x'),cy(2.3,2.3,1.05,0,0,28.71,yellow,20,'x'),
      ring(1.98,.35,0,0,32.16,steel,0,0,18),cy(1.54,1.54,.39,0,0,32.26,voidC,16,'x'));
    for(const s of SIDES) {
      a.push(cy(2.89,2.89,.91,s*6.08,0,-2,ink,14,'z'),cy(1.35,1.35,1.16,s*6.08,0,-2,copper,12,'z'),
        bx(1.05,.54,9.22,s*3.67,6.16,-2,yellow));
      for(let j=0;j<5;j++)a.push(bx(.61,1.55,.58,s*4.75,4.93,-5.66+j*1.78,iron));
    }
  }
  if(key==='core'){
    a.push(ring(5.68,.57,0,0,-2.51,copper),ring(4.55,.29,0,0,-3.23,yellow,0,2.36),cy(1.96,1.96,.61,0,0,-3.49,iron,12,'x'),
      cy(1.21,1.21,.7,0,0,-3.63,red,12,'x',4));
    for(let i=0;i<12;i++)a.push(put(bx(.78,1.24,1,0,5.94,0,steel),0,0,-2.64,0,0,i*PI/6));
  }
  if(key==='pod') {
    for(const s of SIDES){
      a.push(bx(.56,7.46,15.58,s*6.61,0,0,iron),bx(.78,7.48,1.29,s*6.61,0,5.39,yellow),
        bx(1.23,.66,16.47,s*5.61,5.18,0,ink),bx(1.23,.72,3.21,s*5.61,5.18,6.63,yellow));
      for(let i=0;i<5;i++)a.push(put(box(.41,4.71,.59,steel),s*6.93,0,-5.75+i*1.78,.33));
      for(let i=0;i<4;i++)a.push(cy(.42,.78,.91,-4.5+i*3,s*1.8,8.74,vermilion,10,'x'));
    }
  }
  fitSky(key,a);
}

// Stormcrown. Four turbofans can detach independently. The blue ducts stay on
// their pylons and the inlet rings leave with the spinning rotor assemblies.
function fitSky(key,a){
  if(key==='deck') {
    const navy=0x243d56, blue=0x388aba;
    for(const s of SIDES){
      for(const sz of SIDES){
        const y=s*PI/2-s*sz*.12, x=s*18,z=sz*34;
        a.push(
          put(bx(10.77,.92,31,0,4.87,18,navy),x,0,z,0,y),
          put(bx(1.51,.38,30.9,2.77,5.52,18,blue),x,0,z,0,y),
          put(bx(.49,.41,30.9,1.57,5.52,18,alloy),x,0,z,0,y),
          put(bx(8,.79,30,0,-2.75,17,navy),x,0,z,0,y),
          put(bx(1.36,.91,30,0,-3.06,17,cyan,1.83),x,0,z,0,y),
          rod([s*20,-4.68,sz*16],[s*47,-.71,sz*34],.95,steel,8),
          rod([s*20,-5.89,sz*16],[s*47,-1.92,sz*34],.535,navy,8)
        );
        for(let i=0;i<5;i++)a.push(put(bx(6.28,.61,.68,-1.57,5.59,6.71+i*4.98,steel),x,0,z,0,y));
      }
      a.push(
        bx(1.21,3.23,58.87,s*23.37,.24,-12,navy),bx(1.17,.55,58.47,s*23.65,-.62,-12,cyan,1.62),
        bx(1.21,2.82,35.67,s*13.07,20.72,-20,navy), bx(.61,1.31,35.67,s*13.51,21.17,-20,glow,1.24),
        put(box(1.94,13.22,11.82,navy),s*10.82,16.87,-66,0,0,-s*.3),
        put(box(2,2.31,11.91,blue),s*12.61,21.72,-66,0,0,-s*.3),
        put(box(2.07,.51,11.95,alloy),s*12.07,20.03,-66,0,0,-s*.3),
        cy(1.56,1.94,8.37,s*7.91,33.51,-26,navy,12),cy(.21,.33,9.61,s*7.91,41.26,-26,steel,8),
        oval(.53,.48,.53,s*7.91,46.08,-26,red,3.1,8),
        bx(2.09,.58,16.12,s*4.61,36.48,-20,navy),
        rod([s*6.21,5.71,73.4],[s*14.66,10.12,56.6],.71,navy),
        rod([s*6.21,6.3,73.4],[s*14.66,10.71,56.6],.22,cyan,6,2.35),
        rod([s*7.69,-4.64,69.78],[s*16.07,-10.9,31.44],.94,navy),
        rod([s*7.69,-5.25,69.78],[s*16.07,-11.51,31.44],.42,blue)
      );
      for(let i=0;i<9;i++)a.push(bx(.67,2.12,1.23,s*13.74,21,-36.67+i*4.11,steel));
      for(let i=0;i<10;i++)a.push(put(box(1.71,3.43,.97,steel),s*23.86,.41,-37.76+i*5.7,-.36));
      for(let i=0;i<6;i++)a.push(bx(2.4,1.8,.98,s*12.16,-12.01,10.11+i*3.53,navy));
      for(let i=0;i<5;i++)a.push(bx(1.19,2.6,5.94,s*10.87,-13.21,-41.78+i*7.31,navy),bx(1.31,.53,4.68,s*10.87,-14.5,-41.78+i*7.31,cyan,1.19));
    }
    a.push(bx(15.14,1.31,14.08,0,35.88,-20,navy),bx(15.37,.29,14.29,0,36.51,-20,blue),
           cy(2.57,3.03,.71,0,36.84,-21,iron,18),oval(2.54,2.12,2.54,0,37.16,-21,alloy,0,14),
           ring(5.62,.52,0,-18.76,-4,iron,PI/2),ring(4.09,.42,0,-19.21,-4,red,PI/2,3.51));
    for(let i=0;i<7;i++)a.push(bx(.37,1.89,.39,-5.55+i*1.85,34.08,-13.74,navy));
    for(let i=0;i<12;i++)a.push(put(bx(.66,1.65,1.56,0,-18.26,6.33,steel),0,0,-4,0,i*PI/6));
    // Nose spine with two banks of sloped, finned heat exchangers.
    for(const s of SIDES)for(let i=0;i<7;i++){
      const z=39+i*3.52,y=13.17-i*.54,x=s*(8.31-i*.33);
      a.push(put(box(5.82,.84,2.94,navy),x,y,z,.153),put(box(5.34,.43,1.53,steel),x,y+.57,z,.35),
             put(bx(3.72,.42,.39,0,0,0,cyan,1.71),x,y+.68,z+1.23,.153));
    }
  }
  if(key==='engine'){
    a.push(
      ring(15.37,.61,0,4.18,0,marine,PI/2,0,40),ring(13.53,.34,0,4.64,0,cyan,PI/2,2.36,40),
      ring(14.05,.55,0,-4.5,0,marine,PI/2,0,40),ring(12.52,.32,0,-4.9,0,glow,PI/2,2.25,40),
      cy(3.58,4.24,1.24,0,5.39,0,marine,22),cy(2.66,2.93,.69,0,6.11,0,steel,22),
      cy(1.11,1.54,.76,0,6.79,0,cyan,16,null,2.44),ring(3.76,.47,0,-5.59,0,steel,PI/2)
    );
    for(let i=0;i<16;i++) {
      const ang=i*PI/8;
      a.push(bx(3.49,1.42,2.61,0,3.34,15.19,i%4?iron:yellow).rotateY(ang),
        bx(1.34,.68,2.23,0,4.04,15.19,i%4?steel:alloy).rotateY(ang),
        bx(.86,4.94,1.33,0,-.19,17.31,marine).rotateY(ang),
        bx(1.31,1.27,1.39,0,-2.84,15.37,steel).rotateY(ang));
    }
  }
  if(key==='fan')for(let i=0;i<9;i++){
    const ang=i*TAU/9;
    a.push(put(bx(8.56,.36,.59,8.51,0,-.78,steel),0,1.49,0,.3,ang),
           put(bx(1.48,.39,2.66,11.73,0,0,yellow),0,1.45,0,.3,ang));
  }
}
