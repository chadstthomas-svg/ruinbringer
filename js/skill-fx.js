// Spatial effects only. No damage, clocks, collision, or updates to the projectile list.
// Two bounded triangle batches share the game's HDR pass and world depth buffer.
// Geometry is regenerated from action time so hit stops and replay are deterministic.
import * as T from 'three';
import {quiet} from './ascent.js';

const cache=new WeakMap(), {sin,cos,PI}=Math, tau=2*PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const pulse=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t));
const frac=x=>x-Math.floor(x),noise=i=>frac(sin(i*39.117+3)*1223.59);
const blue=[.046,.37,.94], ice=[.37,1.65,2.6],frost=[1.36,2.35,3.3], navy=[.021,.076,.22];
const fire=[2.8,.28,.038], gold=[3.8,1.55,.27], sun=[3.9,3.25,1.66];
const deep=[.018,.043,.23], turquoise=[.05,1.59,1.56], pearl=[.94,2.76,2.35], voidTint=[.008,.003,.029];
const up=new T.Vector3(0,1,0);
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const shaft=(f,b,x=0,y=0,z=0)=>f.body.point(b,x,y,z,v());
const flat=(point,r,theta,h=0)=>v(point.x+r*cos(theta),point.y+h,point.z+r*sin(theta));
const effectScene=f=>f.G.scene;
const limit=quiet?.48:1;

class Batch{
  constructor(parent,add){
    const cap=12000,g=this.g=new T.BufferGeometry();
    this.pos=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage);
    this.col=new T.BufferAttribute(new Float32Array(cap*4),4).setUsage(T.DynamicDrawUsage);
    this.index=new T.BufferAttribute(new Uint16Array(cap*6),1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',this.pos);g.setAttribute('color',this.col);g.setIndex(this.index);
    const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false,blending:add?T.AdditiveBlending:T.NormalBlending});
    m.forceSinglePass=true;
    const o=this.mesh=new T.Mesh(g,m);o.frustumCulled=false;o.visible=false;o.renderOrder=add?12:11;
    o.name=add?'Technique · radiance':'Technique · surface';
    this.cap=cap;this.reset();parent.add(o);
  }
  reset(){this.n=this.j=0;this.mesh.visible=false}
  vertex(x,y,z,c,gain,alpha){
    const i=this.n++;this.pos.setXYZ(i,x,y,z);
    this.col.setXYZW(i,c[0]*gain,c[1]*gain,c[2]*gain,clamp(alpha));return i
  }
  tri(i,j,k){const a=this.index.array;a[this.j++]=i;a[this.j++]=j;a[this.j++]=k}
  band(start,m){
    for(let k=0;k<m;k++){
      const i=start+k,j=start+(k+1)%m;
      this.tri(i,j,i+m);this.tri(j,j+m,i+m)
    }
  }
  commit(){
    if(!this.j)return;
    for(const a of [this.pos,this.col,this.index]){
      a.clearUpdateRanges();a.addUpdateRange(0,a===this.index?this.j:this.n*a.itemSize);a.needsUpdate=true
    }
    this.g.setDrawRange(0,this.j);this.mesh.visible=true;
  }
  dispose(){this.mesh.removeFromParent();this.g.dispose();this.mesh.material.dispose()}
}

// Closed cross sections transported along a moving path. Width is in world units.
const route=Array.from({length:74},()=>v()),tangent=v(),W=v(),H=v();
function line(b,n,path,width,c,alpha=1,flatness=1,phase=0,style=0){
  if(alpha<.003||b.n+(n+1)*4>b.cap||width<=.001)return;
  for(let i=0;i<=n;i++)path(i/n,route[i]);
  for(let i=0;i<=n;i++){
    const t=i/n,p=route[i],k=b.n;
    tangent.subVectors(route[Math.min(i+1,n)],route[Math.max(0,i-1)]).normalize();
    if(!i){
      W.set(0,1,0);if(Math.abs(tangent.y)>.96)W.set(1,0,0);
      W.cross(tangent).normalize();if(phase)W.applyAxisAngle(tangent,phase)
    }else W.addScaledVector(tangent,-W.dot(tangent)).normalize();
    H.crossVectors(tangent,W);
    const wave=sin(PI*t);
    const w=width*(style===1?(.02+.98*wave**.62)*(.78+.35*t)*(i%3===1?.87:1):style===2?(.31+.69*(1-t)):.33+.66*wave**.45);
    const h=w*flatness,lum=style===2?(.62+.38*t):(.6+.4*wave);
    b.vertex(p.x+w*W.x,p.y+w*W.y,p.z+w*W.z,c,.48*lum,alpha*.74);
    b.vertex(p.x+h*H.x,p.y+h*H.y,p.z+h*H.z,c,1.14*lum,alpha);
    b.vertex(p.x-w*W.x,p.y-w*W.y,p.z-w*W.z,c,.64*lum,alpha*.82);
    b.vertex(p.x-h*H.x,p.y-h*H.y,p.z-h*H.z,c,.95*lum,alpha);
    if(i)b.band(k-4,4)
  }
}
function ring(b,p,r,thick,c,alpha,tilt=0,start=0,span=tau,tiltY=0){
  const cs=cos(tilt),sn=sin(tilt),cy=cos(tiltY),sy=sin(tiltY);
  line(b,Math.max(12,Math.ceil(span*9)),(t,q)=>{
    const a=start+t*span,x=r*cos(a),z=r*sin(a);
    q.set(p.x+x*cy-z*cs*sy,p.y+z*sn,p.z+x*sy+z*cs*cy)
  },thick,c,alpha);
}
function needle(b,p,dx,dy,dz,w,c,alpha){
  if(alpha<.004||b.n+6>b.cap)return;
  const j=b.n,d=v(dx,dy,dz),dir=d.clone().normalize(),r=v(0,1,0);
  if(Math.abs(dir.y)>.95)r.set(1,0,0);
  r.cross(dir).normalize().multiplyScalar(w);
  const z=v().crossVectors(dir,r),m=p.clone().addScaledVector(d,.4);
  b.vertex(p.x,p.y,p.z,c,.16,alpha*.28);
  b.vertex(m.x+r.x,m.y+r.y,m.z+r.z,c,.5,alpha);
  b.vertex(m.x+z.x,m.y+z.y,m.z+z.z,c,1,alpha);
  b.vertex(m.x-r.x,m.y-r.y,m.z-r.z,c,.68,alpha);
  b.vertex(m.x-z.x,m.y-z.y,m.z-z.z,c,1.1,alpha);
  b.vertex(p.x+dx,p.y+dy,p.z+dz,c,1.37,alpha*.65);
  for(let k=0;k<4;k++){
    const l=j+1+k,h=j+1+(k+1)%4;
    b.tri(j,l,h);b.tri(h,l,j+5)
  }
}
// Chunky polygonal ice with displaced tips and paler edges on the sunlit facets.
function crystal(b,p,r,h,lean,az,alpha){
  if(h<.1||alpha<.003||b.n+13>b.cap)return;
  const j=b.n,x=h*lean*cos(az),z=h*lean*sin(az);
  for(let i=0;i<2;i++)for(let a=0;a<6;a++){
    const t=az+a*PI/3,R=i?r*.81:r,y=i?h*(.59+.12*cos(t*2)):0;
    b.vertex(p.x+i*x*.58+R*cos(t),p.y+y,p.z+i*z*.58+R*sin(t),i?(a%3?ice:blue):(a%2?navy:blue),.48+.33*cos(t+1),alpha*(i?.87:.72))
  }
  b.band(j,6);
  b.vertex(p.x+x,p.y+h,p.z+z,frost,1.1,alpha);
  for(let a=0;a<6;a++)b.tri(j+6+a,j+6+(a+1)%6,j+12)
}
function core(b,p,r,c,alpha){
  if(alpha<.01||r<.05||b.n+378>b.cap)return;
  for(let y=0;y<=13;y++){
    const t=PI*(y/13-.5),a=b.n;
    for(let i=0;i<27;i++){
      const u=tau*i/27;
      b.vertex(p.x+r*cos(t)*cos(u),p.y+r*sin(t),p.z+r*cos(t)*sin(u),c,1+.35*sin(t),alpha)
    }
    if(y)b.band(a-27,27)
  }
}
function collect(b,p,r,t,c,g,vertical=0){
  for(let i=0;i<3;i++){
    const a=t*3.4+i*tau/3;
    ring(b,p,r*(1+i*.14),r*.063,c,g,vertical+sin(i*2.1)*.63,a,2.91,i*.93+t)
  }
}
// Thin just the ice between the lens and the smaller fighter's stance.
// Keep the fault line, particles, hit clock and distant crystal wall intact.
function iceOpacity(f,p,radius) {
  const player=f.G.player,camera=f.G.camera?.position;
  if(!player||player.ratio>=1||!camera)return 1;
  const a=player.pos,dx=camera.x-a.x,dz=camera.z-a.z;
  const k=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/Math.max(1,dx*dx+dz*dz));
  const d=Math.hypot(a.x+k*dx-p.x,a.z+k*dz-p.z);
  const inner=player.plan.rad*1.4+radius;
  return .04+.96*smooth(inner,inner+radius*1.6,d);
}
function iceAction(f,m,b,l){
  const n=m.form,t=m.t,a=t-m.wind,S=f.sc;
  if(m.kind==='special')return;
  const charge=pulse(a,-m.wind,-.14,-.06,.12);
  if(charge>0)for(let side of ['L','R']){
    const p=shaft(f,'hand'+side,0,-2,1);
    collect(l,p,(8-2*charge)*S,t,ice,charge*.83*limit,.6);
    for(let i=0;i<5;i++){
      const q=flat(p,4.2*S,tau*i/5,-2*S);
      crystal(b,q,1.24*S,(3+noise(i)*4)*charge*S,.32,tau*i/5,.76*charge)
    }
  }
  let prior=null;
  for(let i=0;i<Math.min(m.points.length,m.pulse);i++){
    const q=m.points[i],age=a-i*.10,glow=pulse(age,-.035,.1,.31,.76)*(1-smooth(m.duration-.29,m.duration,t));
    if(!q||age<-.03)continue;
    const p=v(q.x,f.G.world.height(q.x,q.z)+.7,q.z);
    const az=Math.atan2(m.dir.z,m.dir.x)+PI/2;
    if(prior){
      const a0=prior;
      line(l,12,(u,out)=>{
        const x=sin(u*PI)*(sin(u*30+i*2.1)*2.5+.4);
        out.lerpVectors(a0,p,u);out.x+=cos(az)*x;out.z+=sin(az)*x;
        out.y=f.G.world.height(out.x,out.z)+1.1
      },1.3*S,ice,glow*.88*limit)
    }
    prior=p;
    if(glow<.001)continue;
    const width=m.radius||13*S;
    if(n>=2)for(const sign of [-1,1]){
      const h=az+(sign<0?PI:0),u=smooth(-.05,.16,age);
      const fork=flat(p,width*1.22*u,h);
      fork.y=f.G.world.height(fork.x,fork.z)-1;
      line(l,8,(s,out)=>{
        out.lerpVectors(p,fork,s).addScaledVector(m.dir,sin(s*22+2)*sin(PI*s)*2.2);
        out.y=f.G.world.height(out.x,out.z)+1.54
      },1.51*S,frost,glow*.82*limit);
      crystal(b,fork,width*.22,width*(n===3?1.2:.82)*glow,.42,h,glow*iceOpacity(f,fork,width*.22));
    }
    for(let j=0;j<4+n;j++){
      const angle=j===0?az:az+PI*j*.84+.13*sin(7*j+i);
      const d=j===0?0:width*(.24+.047*j),k=smooth(.005*j,.14+.015*j,age);
      const foot=flat(p,d,angle),spike=j===0?1.15:.43+.34*noise(i*27+j);
      foot.y=f.G.world.height(foot.x,foot.z)-1.7;
      const h=width*1.53*spike*k*(.58+.42*glow);
      crystal(b,foot,width*.28*spike,h,j?.39:.19,angle,glow*iceOpacity(f,foot,width*.28*spike));
      for(let u=0;u<2;u++){
        const w=flat(foot,age*width*(1.94+.37*u),angle+.39*u);
        w.y+=h*(.63+noise(j+u*3)*.94)-age*age*50;
        needle(l,w,cos(angle)*S,3*S,sin(angle)*S,.59*S,frost,glow*limit)
      }
    }
    ring(l,p,width*(.3+Math.min(1,age*3.9)),.61*S,ice,glow*.55*limit)
  }
}
function guard(f,tech,b,l){
  const q=Math.max(0,tech.counter||0),g=Math.max(0,tech.guard||0);
  if(!g&&!q&&tech.active?.kind!=='special')return;
  const m=tech.active?.kind==='special'?tech.active:null,scale=f.sc,p=f.pos;
  const n=tech.guardForm??f.form,load=m?smooth(0,m.wind,m.t):1;
  const alpha=load*(g>0?smooth(0,.33,g):m&&m.t<=m.wind?1:q);
  const hit=q>.001?q:0;
  for(let i=0;i<10+2*n;i++){
    const a=tau*i/(10+2*n),h=f.yaw+a;
    const edge=flat(p,(22+1.3*cos(a*3))*scale,PI/2-h,scale*(8+4*sin(a*2)));
    const reach=(i%2?25:33)*scale*load;
    // Leave the player's chase view open behind the rack and upper torso.
    crystal(b,edge,4.3*scale,reach,.085,PI/2-h,alpha*(.53+.22*cos(a)));
    const tip=flat(edge,reach*.085,PI/2-h,reach);
    needle(l,tip,0,3.6*scale,0,.74*scale,ice,(.6+hit)*alpha*limit);
    if(hit>0){
      const ray=flat(p,scale*(20+54*(1-hit)),PI/2-h,scale*(13+8*sin(2*a)));
      needle(l,ray,11*scale*sin(h),2.5*scale,11*scale*cos(h),1.42*scale,frost,hit*limit);
    }
  }
  for(const side of ['L','R']){
    const elbow=shaft(f,'fore'+side,0,-1,0),hand=shaft(f,'hand'+side,0,-1,2);
    for(let i=0;i<5;i++){
      const ang=tau*i/5;
      crystal(b,flat(hand,4*scale,ang,-3*scale),2.1*scale,scale*(10+2*sin(ang)),.14,ang,alpha);
    }
    ring(l,elbow,6.63*scale,.53*scale,ice,alpha*.47*limit,.6)
  }
  if(hit>0)ring(l,flat(p,0,0,11*scale),scale*(21+63*(1-hit)),1.22*scale,ice,hit*.95*limit);
  if(m&&n>=2&&m.fired){
    const k=smooth(m.wind,m.duration,m.t);
    ring(l,m.impact,(.12+.88*k)*m.radius,1.7*scale,frost,(1-k)*limit,.12);
  }
}
function feather(b,l,p,dir,length,w,t,alpha){
  const axis=v().crossVectors(up,dir);
  if(axis.lengthSq()<.001)axis.set(1,0,0);
  axis.normalize().applyAxisAngle(dir,t);
  const path=(u,o)=>o.copy(p).addScaledVector(dir,(u-1)*length).addScaledVector(axis,length*.18*(1-u)**2);
  line(b,14,path,w,fire,alpha,.19,t,1);
  line(l,14,path,.21*w,sun,alpha*.9*limit,.83,t,1);
  for(let k of [-1,1])for(let i=0;i<5;i++){
    const q=path(.24+i*.112,v()),d=axis.clone().multiplyScalar(k*w*(1.09-.09*i)).addScaledVector(dir,-.22*length);
    needle(l,q,d.x,d.y,d.z,w*.18,gold,alpha*.8*limit)
  }
}
function volley(f,m,b,l){
  const S=f.sc,t=m.t,a=t-m.wind,n=m.form;
  const pull=Math.max(pulse(a,-m.wind,-.09,-.015,.16),n>=2?pulse(t,.35,.51,.59,.72):0);
  if(pull>0)for(const side of ['L','R']){
    const p=shaft(f,'hand'+side,0,-2,1);
    collect(l,p,6.6*S,t,gold,pull*.63*limit,.43);
    const root=shaft(f,'arm'+side),toward=side==='L'?1:-1;
    for(let i=1;i<=4+n;i++){
      const tip=shaft(f,'arm'+side,toward*(13+i*3.5),-6+1.2*i,-10);
      const flare=tip.clone().sub(root);
      needle(l,tip,flare.x*.36,flare.y*.36,flare.z*.36,1.1*S,gold,pull*.75*limit)
    }
  }
}
function sunlight(f,m,b,l){
  const t=m.t,a=t-m.wind,S=f.sc,n=m.form,load=pulse(a,-m.wind,-.101,-.02,.12);
  const p=shaft(f,'chest',0,2,8);
  if(load>0)collect(l,p,S*(15-7*load),t,fire,load*limit,PI*.5);
  const center=m.points[0]||m.origin;
  if(a<0||!center)return;
  const R=m.radius||80*S,k=clamp(a/.89),reach=R*(1-(1-k)**2),fade=1-smooth(.43,m.duration-m.wind,a);
  const count=12+4*n;
  for(let i=0;i<count;i++){
    const h=tau*i/count+.32*(1-k),r=reach*(.79+.16*noise(i));
    const q=flat(center,r,h,(12*sin(3*h)+16*k)*S);
    const d=v(cos(h-.22),.23+.22*cos(3*h),sin(h-.22)).normalize();
    feather(b,l,q,d,S*(10+19*sin(k*PI)),S*(2.16+1.26*sin(k*PI)),h*.5+1.16,fade*.88);
  }
  for(let i=0;i<2+n;i++){
    const a0=t*1.46+i*tau/(n+2);
    ring(l,center,reach*(.78+.056*i),S*(1.74-.22*i),i%2?fire:gold,.73*fade*limit,.23*cos(i*3.7),a0,4.74,1.78*i)
  }
  if(n>=2)for(const start of [.36,.72]){
    if(a<start)continue;
    const y=clamp((a-start)/.42),r=R*(1-(1-y)**2);
    ring(l,center,r,2.13*S,sun,.81*(1-y)*limit,.17*sin(start*10));
    ring(l,center,r*.91,1.4*S,fire,.84*(1-y)*limit,-.15);
  }
  // The return stroke lifts fragments above the feathers rather than flashing white.
  for(let i=0;i<38+n*8;i++){
    const q=flat(center,reach*(.34+.65*noise(i)),i*2.39,S*(a*84*(.36+noise(i*3))-.5*a*a*44));
    needle(l,q,.9*sin(i),S*(5+4*noise(i)),.9*cos(i),.67*S,i%2?gold:fire,fade*limit)
  }
}
function rebirth(f,b,l){
  const hit=f.tech.counter||0;
  if(hit>0){
    const center=shaft(f,'chest',0,0,0),r=104*(1-hit);
    for(let i=0;i<16;i++){
      const h=tau*i/16;
      feather(b,l,flat(center,r,h,12*sin(h*3)),v(cos(h),.37,sin(h)).normalize(),22,3.1,h,hit);
    }
    ring(l,center,r,2.1,sun,hit*limit);
  }
  const n=f.tech.rebirth||0;if(n<=0)return;
  const S=f.sc,p=shaft(f,'chest',0,6,-9.5),t=f.G.time||0;
  const fade=smooth(0,.53,n);
  ring(l,p,16.5*S,.47*S,gold,.47*fade*limit,1.53,0,tau,-f.yaw);
  for(let i=0;i<17;i++){
    const a=i*tau/17+t*.66,q=flat(p,21*S,a,9*S*cos(a*2));
    needle(l,q,S*sin(a),4*S,2*S*cos(a),.68*S,sun,.75*fade*limit)
  }
}
function siphon(f,m,b,l){
  const S=f.sc,t=m.t,a=t-m.wind,n=m.form;
  const p=shaft(f,'chest',0,1.6,8.8),load=pulse(a,-m.wind,-.092,.046,.3);
  collect(l,p,S*(7.2-2*load),t,turquoise,load*.76*limit,1.41);
  if(a<-.11)return;
  const reach=smooth(-.11,.041,a)*(1-smooth(m.duration-.26,m.duration-.028,t));
  const alpha=smooth(-.11,.015,a)*(1-smooth(m.duration-.23,m.duration,t));
  const points=m.points.length?m.points:[m.target];
  for(let i=0;i<points.length;i++){
    const end=points[i];if(!end)continue;
    const delta=v().subVectors(end,p),len=delta.length(),axis=v().crossVectors(delta,up);
    if(axis.lengthSq()<.001)axis.set(1,0,0);
    axis.normalize();
    const normal=v().crossVectors(axis,delta).normalize(),k=i*tau/points.length;
    const wave=Math.min(17*S,len*.23);
    function arm(u,out,offset=0){
      const q=u*reach,r=wave*sin(PI*q),ang=q*7.1-4.8*a+k;
      out.copy(p).addScaledVector(delta,q);
      out.addScaledVector(axis,r*(.55*cos(ang)+.88*cos(k))+.12*r*offset*cos(ang*3));
      out.addScaledVector(normal,r*(.49*sin(ang)+.8*sin(k))+.12*r*offset*sin(ang*3));
      return out
    }
    line(b,38,arm,S*(2.6+.16*n),deep,alpha,.84,0,2);
    for(let d of [-1,1])line(l,38,(u,out)=>arm(u,out,d),S*(.64+.1*n),d<0?pearl:turquoise,alpha*.74*limit,1,0,2);
    for(let j=0;j<6;j++){
      const u=1-frac(a/.48+j/6+i*.13);
      const q=arm(u,v()),h=arm(Math.max(0,u-.064),v()).sub(q);
      needle(l,q,h.x,h.y,h.z,1.82*S,pearl,.88*alpha*limit);
    }
    if(reach>.93)collect(l,end,4.45*S,t,ice,alpha*.55*limit,1.6);
  }
}
function well(f,m,b,l){
  const a=m.t-m.wind,n=m.form,S=f.sc,t=m.t;
  const load=pulse(a,-m.wind,-.114,.022,.283);
  for(const d of ['L','R'])if(load>0)collect(l,shaft(f,'hand'+d,0,-1,1),S*(7.3-3.4*load),t,turquoise,load*.69*limit);
  const p=m.points[0]||m.target;if(a<-.06||!p)return;
  const R=m.radius||91*S,fade=1-smooth(2.24,m.duration,t);
  const full=smooth(-.063,.19,a),size=full*(1-smooth(1.9,2.21,t));
  const radius=R*(.168+.013*sin(5.9*t))*size;
  if(radius>.01){
    core(b,p,radius,voidTint,.98);
    // Off-axis orbital bands and inward spirals make the direction of the pull visible.
    for(let i=0;i<4+n;i++){
      const h=i*tau/(4+n)+a*(i%2?1.42:-.85);
      ring(l,p,radius*(1.14+.12*i),S*(1.62-i*.156),i%2?blue:turquoise,.76*limit,.43+.59*i,h,5.63,h*.46)
    }
    for(let i=0;i<5+n;i++){
      const phase=tau*i/(5+n)+a*2.93;
      const path=(u,q)=>{
        const r=radius+R*.69*size*(1-u)**1.35,angle=phase+u*5.72;
        return q.set(p.x+r*cos(angle),p.y+r*(.14*sin(angle*1.61+phase)+.12*cos(i*2.2)),p.z+r*sin(angle))
      };
      line(l,42,path,1.1*S,turquoise,.53*limit,.69);
      for(let j=0;j<8;j++){
        const u=frac(a*.97+j*.125+i*.119),q=path(u,v()),h=path(Math.min(1,u+.023),v()).sub(q);
        needle(l,q,h.x,h.y,h.z,S*(.41+1.17*u),j%3?ice:pearl,.92*limit*size)
      }
    }
  }
  if(t>=2.13){
    const hit=smooth(2.13,2.61,t);
    for(let j=0;j<3;j++)ring(l,p,R*(.12+.69*hit),S*(1.69-j*.32),j===0?pearl:turquoise,fade*limit,j*.45,t*j,5.96,j*2.42);
    for(let i=0;i<55;i++){
      const h=i*2.4,r=hit*R*(.21+.59*noise(i)),q=flat(p,r,h,r*sin(4.2*i));
      needle(l,q,8*cos(h),6*sin(4.2*i),8*sin(h),1.04*S,pearl,fade*limit)
    }
    if(n===3&&t>=2.43){
      const radius=R*smooth(2.43,2.65,t);
      ring(l,p,radius,S*2.3,pearl,fade*limit,-.13)
    }
  }
}

export function paintSkill(f,dt){
  const tech=f.tech,m=tech?.active,k=f.key;
  let pool=cache.get(f);
  const live=!f.dead&&tech&&(m||tech.guard>0||tech.counter>0||tech.rebirth>0||k==='vespera'&&f.G.shots?.some(x=>x.skillFeather&&x.own===f));
  if(!live){if(pool)for(const x of pool)x.mesh.visible=false;return}
  if(!pool){
    const scene=effectScene(f);
    pool=[new Batch(scene,false),new Batch(scene,true)];cache.set(f,pool)
  }
  const [shell,glow]=pool;
  shell.reset();glow.reset();
  // The event horizon is opaque. Occlude the far half of its orbits so the
  // well keeps a dark centre from the rear chase camera as well as the side.
  shell.mesh.material.depthWrite=k==='nhalos'&&m?.kind==='special';
  if(k==='hrimnar'){
    if(m)iceAction(f,m,shell,glow);
    guard(f,tech,shell,glow)
  }else if(k==='vespera'){
    if(m)(m.kind==='special'?sunlight:volley)(f,m,shell,glow);
    rebirth(f,shell,glow);
    let i=0;
    for(const x of f.G.shots||[])if(x.skillFeather&&x.own===f&&x.p&&x.v){
      const dir=x.v.clone().normalize(),scale=f.sc;
      feather(shell,glow,x.p,dir,18.8*scale,3.95*scale,(x.t||0)*3+i++*2.399,.98)
    }
  }else if(k==='nhalos'&&m){
    (m.kind==='special'?well:siphon)(f,m,shell,glow)
  }
  if(m&&spectra[k])legendLight(f,m,shell,glow);
  shell.commit();glow.commit()
}
export function clearSkill(f){
  const pool=cache.get(f);
  if(pool){for(const x of pool)x.dispose();cache.delete(f)}
}


const spectra={
 titan:[fire,gold,[.26,.049,.016]],astral:[[.34,.66,2.26],sun,[.093,.12,.39]],
 harbinger:[[.83,.14,2.04],[1.26,2.61,2.52],[.047,.012,.15]],
 orren:[[2.43,1.05,.16],[.43,2.14,1.71],[.37,.096,.025]],
 kest:[[.11,.71,2.71],[3.28,2.32,.32],[.055,.14,.32]],
 lyra:[[2.32,.235,.77],[2.24,1.29,2.13],[.24,.028,.17]]
};
function legendLight(f,m,b,l){
 const [c,hot,dark]=spectra[f.key],t=m.t,n=m.form,u=t-m.wind,k=f.key,Y=m.kind==='special',
  O=m.origin,P=m.target,side=m.side,D=m.forward,S=f.sc,h=f.center(v()),
  fade=(1-smooth(m.duration-.199,m.duration,t))*limit,ignite=pulse(u,-m.wind,-.06,.04,.25)*limit;
 const mouth=Y?h:f.emit(v());
 const arc=(p,q,w,brush,a=0,g=1,zig=0,offset=0,twist=0)=>line(l,27,(s,x)=>{
    const h=sin(PI*s); x.copy(p).lerp(q,s).addScaledVector(side,h*(offset+zig*(noise(Math.floor(s*27)+twist)-.5)));
    x.y+=h*(a+zig*(noise(Math.floor(s*27)+13+twist)-.49))
 },w,brush,g*fade,.66,0,1);
 const spoke=(o,rad,rise,ct,phase,w,col,speed=0)=>{
  for(let j=0;j<ct;j++){
   const a=tau*j/ct+phase,pt=flat(o,rad,a,0);
   needle(l,pt,cos(a)*speed,rise*(.6+noise(j)*.7),sin(a)*speed,w,col,fade)
  }
 };
 const directionRing=(p,r,w,gain,phi=0)=>{
  const vertical=v().crossVectors(D,side);
  line(l,49,(s,q)=>q.copy(p).addScaledVector(side,cos(tau*s+phi)*r).addScaledVector(vertical,sin(tau*s+phi)*r),w,c,gain*fade);
 };
 const sigil=(p,r,angle,points=6)=>{
   ring(l,p,r,.82,c,.84*fade,0,angle);
   ring(l,p,r*.91,.36,hot,.96*fade,0,-angle);
   for(let j=0;j<points;j++){
    const a=angle+j*tau/points,pt=flat(p,r,a);
    needle(l,pt,4*cos(a),2.3,4*sin(a),1.5,hot,fade);
    arc(pt,flat(p,r,a+2*tau/points),.38,c,0,.57);
   }
 };
 const slash=(p,r,ang,span,col,alpha,start=-1.25)=>{
   const lat=v().copy(side).multiplyScalar(cos(ang)).addScaledVector(up,sin(ang));
   line(l,34,(s,q)=>q.copy(p).addScaledVector(lat,Math.sin(start+s*span)*r).addScaledVector(D,(Math.cos(start+s*span)-.7)*r*.74),2.7*S,col,alpha*fade,.22,1,1)
 };
 // The doubles are drawn from this frame's actual skeleton, with the tail and ears retained.
 const double=(p,o,scale,gain)=>{
  const q=x=>shaft(f,x).sub(h).multiplyScalar(scale).add(p);
  for(const a of [['hips','chest'],['chest','head'],['hips','t1'],['t1','t4'],['t4','t6']]){
   const x=q(a[0]),y=q(a[1]);arc(x,y,scale*3.1,c,0,gain);
  }
  for(let s of ['L','R']){
    for(const a of [['arm','fore'],['fore','hand'],['leg','shin'],['shin','foot']])arc(q(a[0]+s),q(a[1]+s),1.8*scale,c,0,gain);
    const pt=q('head');needle(l,pt,(s==='L'?1:-1)*5*scale,11*scale,0,2*scale,hot,gain*fade)
  }
  arc(o,p,1.25,hot,6,gain,7,4);
 };
 if(ignite>.01){collect(l,mouth,7+n*1.2,t*1.4,c,ignite,1.24);core(l,mouth,2+3*ignite,hot,.73*ignite)}
 if(u<-.04)return;
 const hold=fade*smooth(-.04,.08,u),q=Math.max(0,u);
 if(k==='titan'&&!Y){
   if(q<.37){
    const ball=s=>{const p=O.clone().lerp(P,clamp(s));p.y+=32*sin(PI*clamp(s));return p};
    const p=ball(q/.35);
    core(b,p,8+n,dark,fade);collect(l,p,10+n,t*3,c,fade);
    for(let j=0;j<6;j++)arc(ball((q-.13)/.35),flat(p,8,j*1.05),1.69,j%2?hot:c,3,.78)
   }else{
    sigil(P,24+5*n,t*.55,7);
    spoke(P,18,23+14*sin(t*22),11,t,2.25,c,11);
   }
 }else if(k==='titan'){
   for(let j=0;j<3;j++){
     const a=tau*j/3+q*6.4;
     ring(l,h,43+11*n+j*4,2.3*S,j===2?hot:c,hold,.26*cos(a),a,4.36,a*.13)
   }
   for(let j=0;j<6;j++)arc(shaft(f,'t'+j),shaft(f,'t'+(j+1)),2,c,3,.74)
 }else if(k==='astral'&&!Y){
   const j=clamp(q/.12);
   const pt=mouth.clone().lerp(P,j);
   for(let i=0;i<n+1;i++){
    let phase=2*PI*i/(n+1)+t*4;
    arc(mouth,pt,1.76*S,i%2?c:hot,12*sin(phase),.92,0,12*cos(phase));
    directionRing(mouth.clone().lerp(pt,frac(q*1.9+i/(n+1))),13+i,1,.9,phase);
   }
 }else if(k==='astral'){
   for(let e of m.events){
     const age=t-e.time;if(age<-.46||age>.43)continue;
     const pt=e.p.clone();pt.y+=Math.max(0,-age)*293;
     if(age<.06){const high=pt.clone().add(v(0,45,0));arc(high,pt,3.41,c);core(l,pt,6,hot,fade);spoke(pt,2,32,5,t,1.68,c,6)}
     sigil(e.p,13+smooth(-.43,0,age)*11,t*1.44,5);
     if(e.link)arc(e.link,e.p,1.61,hot,12,.89)
   }
 }else if(k==='harbinger'&&!Y){
   const unit=23+5*n;
   for(const e of m.events){
    const age=t-e.time;if(age<-.29||age>.5)continue;
    const a=e.angle||0,g=pulse(age,-.31,-.045,.09,.5);
    const pt=P.clone().addScaledVector(D,age*29);
    slash(pt,unit*1.52,a,2.66,c,g);slash(pt,unit*1.39,a,2.51,hot,g);
    if(age<.12)arc(mouth,pt,1.31,hot,8*cos(a),g,0,8*sin(a))
   }
   directionRing(P,unit*(1.39+.11*sin(q*11)),1,.65)
 }else if(k==='harbinger'){
   for(let j=0;j<4+n;j++){
     const a=j*tau/(4+n)+q*2.21,r=(56+n*4)*(1-.81*smooth(1.34,1.66,q)),p=flat(h,r,a,12*sin(a*2));
     const A=flat(h,r+4,a+.21),B=flat(h,r+4,a-.21),j0=b.n;
     for(const x of [A,p.clone().add(v(0,22,0)),B,p.clone().add(v(0,-22,0))])b.vertex(x.x,x.y,x.z,dark,.95,hold*.84);
     b.tri(j0,j0+1,j0+2);b.tri(j0,j0+2,j0+3);
     for(const x of [A,B])for(let y of [-22,22])arc(x,p.clone().add(v(0,y,0)),1.1,y>0?hot:c,0,.89);
     core(l,p,2.17,c,hold);
   }ring(l,h,60,1.36,c,hold)
 }else if(k==='orren'&&!Y){
   for(const e of m.events){
    const x=(t-e.time+.19)/.27;if(x<0||x>1.38)continue;
    const p=O.clone().lerp(P,clamp(x));
    directionRing(p,11+15*x,2.18,1);
    directionRing(p,9+11*x,.72,.97);
    for(let j=0;j<9;j++){
     const phi=tau*j/9,src=p.clone().addScaledVector(side,cos(phi)*13*x).addScaledVector(up,13*x*sin(phi));
     arc(src,src.clone().addScaledVector(D,-19),.74,hot)
    }
   }
 }else if(k==='orren'){
   const a=2.14*q,rad=19+4*n+Math.min(12,m.bank/20);
   sigil(h,rad+3,a,9);
   for(let i=0;i<4;i++)ring(l,h.clone().add(v(0,(i-2)*7,0)),rad*(1.18-.17*i),1.01,i%2?hot:c,hold,0,a+i,5.62);
   for(let i=0;i<9;i++){const pt=flat(h,rad,a+i*tau/9);needle(l,pt,0,23+sin(i+t*15)*5,0,1.08,c,hold)}
 }else if(k==='kest'){
   for(let i=0;i<m.events.length;i++){
    const e=m.events[i],d=t-e.time;if(d<-.24||d>.51)continue;
    const z=e.p,a=e.angle??(-.5+i*1.03);
    const prev=i?m.events[i-1].p:mouth;
    const start=Y?flat(z,62,a,15+18*sin(a)):prev;
    const end=start.clone().lerp(z,smooth(-.19,.01,d)),g=pulse(d,-.255,-.081,.126,.51);
    if(Y)double(start.clone().lerp(z,smooth(-.14,.12,d)),mouth,Math.min(1,33/f.body.plan.h)*(f.plan?.h<32?2.2:1),g);
    for(let j=0;j<3;j++)arc(start,end,j?1.03:2.12,j===0?hot:c,8+5*j,g,15,j===0?0:j===1?-8:8,i*4+Math.floor(t*16));
    if(start.distanceTo(z)<5||e.tag==='thunder')arc(z.clone().add(v(0,69,0)),z,2.1,c,0,g,16);
   }
 }else if(!Y){
   const travel=clamp(q/.503)-clamp((q-.56)/.59);
   for(let j=0;j<=n;j++){
    const phase=(j-n*.5)*.57,dx=sin(phase)*sin(PI*travel)*47;
    const p=mouth.clone().lerp(P,travel).addScaledVector(side,dx);p.y+=12*sin(PI*travel+j);
    slash(p,21+2*n,phase+q*5,2.7,hot,1);slash(p,26+2*n,phase+q*5,2.68,c,.82);
    arc(mouth,p,1.19,c,10*cos(phase),.73,0,dx*.72)
   }
 }else{
   const R=(34+4*n)*(1-.74*smooth(1.15,1.48,q)),a=t*1.92;
   for(let i=0;i<7+n;i++){
     const j=tau*i/(7+n);
     line(l,38,(s,p)=>{const r=R*sin(PI*s),th=a+j+5.32*s;
       p.set(P.x+r*cos(th),P.y+(s-.5)*R*2.29,P.z+r*sin(th))},1.06,i%2?hot:c,hold);
     const o=flat(P,R,j+a,7*sin(j));arc(mouth,o,.63,c,8,.72,0,16*sin(j))
   }
   ring(l,P,R,1.29,hot,hold,.3,a,5.85);
 }
 for(const e of m.events){
   const x=(t-e.time)/.41;if(x<0||x>1)continue;
   const r=e.r*(.11+.83*(1-(1-x)**3)),p=e.p;
   ring(l,p,r,1.4+S*(1-x),c,(1-x)*fade,.12*sin(t*6));
   if(x<.38)core(l,p,4+e.r*.12,hot,fade*(1-x*2.3));
   for(let j=0;j<14;j++){
     const a=j*2.4+n,o=flat(p,r*.57,a,10*x*sin(j*7));
     needle(l,o,cos(a)*r*.48,e.tag==='vent'||e.tag==='eruption'?(32+n*7)*(1-x):sin(j)*r*.17,sin(a)*r*.48,1.22,j%2?hot:c,fade*(1-x))
   }
 }
 // Trailing glow remains readable after the last pulse through recovery.
 if(u>=0)collect(l,mouth,6+2*n,t,c,fade*.72,1);
}
