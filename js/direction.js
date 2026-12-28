import * as T from 'three';
import {quiet,smooth} from './ascent.js';
const mid=new T.Vector3(),neck=new T.Vector3(),tip=new T.Vector3(),origin=new T.Vector3();
const blend=(a,b,t)=>a+(b-a)*t;
const scale={kest:1.93,orren:1.82,lyra:2.02,hrimnar:1.68,vespera:1.84,nhalos:1.52,astral:1.53,titan:1.47,harbinger:1.47};
// Framing follows the animated skeleton during compression, then clears the entire silhouette.
export function morphCam(g,p,cam,h){
 const m=p.morph,t=Math.min(1,m.t),s=m.n,wide=scale[p.key]||1.5;
 const mix=smooth(0,.26,t)*(1-smooth(.755,1,t));
 if(!mix||quiet)return;
 const brace=smooth(.03,.37,t)*(1-smooth(.485,.576,t));
 const kick=smooth(.512,.566,t)*(1-smooth(.57,.737,t));
 const side=s===2?-1:1;
 // Interpolate polar offsets. A straight chord to the front would pass through the head.
 const c=cam.position,x=c.x-p.pos.x,z=c.z-p.pos.z;
 const rear=Math.atan2(x,z),front=p.yaw+side*(.7-.74*smooth(.04,.51,t)-.31*smooth(.48,.77,t));
 const delta=front-rear,prev=m.orbit??-side*Math.PI;
 m.orbit=prev+Math.atan2(Math.sin(delta-prev),Math.cos(delta-prev));
 const a=rear+mix*m.orbit;
 const dist=blend(wide,Math.max(.756,wide*.48),brace)+kick*(.22+.033*s);
 const R=blend(Math.hypot(x,z),h*dist*Math.max(1,(p.key==='vespera'?1.42:1.12)/cam.aspect),mix);
 const y=.29+.17*brace-.085*kick;
 const k=p.key==='hrimnar'||p.key==='vespera'||p.key==='astral'?.626:.54;
 mid.copy(p.pos);mid.y+=h*k;
 if(brace>0){
  p.body.b.neck.getWorldPosition(neck);
  p.body.b.chest.getWorldPosition(tip);
  mid.lerp(neck.lerp(tip,.25),brace*.97);
 }
 cam.getWorldDirection(origin).multiplyScalar(Math.max(1,g.camD)).add(c);
 origin.lerp(mid,mix);
 const scl=mix*Math.min(g.shakeA,1.6)*(.45+kick*.38);
 const floor=g.world.height(p.pos.x+Math.sin(a)*R,p.pos.z+Math.cos(a)*R)+3.5;
 c.set(p.pos.x+Math.sin(a)*R+Math.sin(g.time*48)*scl,Math.max(floor,blend(c.y,p.pos.y+h*y,mix)+Math.sin(g.time*31)*scl),p.pos.z+Math.cos(a)*R);
 const roll=mix*side*(brace*.045-kick*.053);
 cam.up.set(Math.cos(a)*roll,1,-Math.sin(a)*roll);cam.lookAt(origin);cam.up.set(0,1,0);cam.updateMatrixWorld();
}
// Called once at the existing form commit. Do not add a second damage source.
export function rupture(p,m,F){
 const g=p.G,w=g.world;
 if(g.state!=='play'||g.title)return;
 const s=p.sc,n=m.n,ground=w.height(p.pos.x,p.pos.z);
 origin.set(p.pos.x,ground+1,p.pos.z);
 w.phys?.kick(origin,(65+n*18)*s,32+12*n,null);
 g.fx.ring(origin,14*s,20+6*n,(69+n*15)*s,9+2*n);
 g.audio.boom(.49+n*.1);
 if(quiet)return;
 p.center(tip);g.fx.shock(tip,(184+44*n)*s,1.16,.51);g.fx.flash(tip,F.col,(2180+440*n)*Math.max(.22,p.ratio*p.ratio),.28);
 if(!p.ai){g.stopT=Math.max(g.stopT,.058+n*.008);g.shake(.52+.17*n,true)}
}
// Keep the radial streaks in the existing final pass, anchored on the chest.
export function projectPulse(g,p,u){
 const v=u.uBreak.value;
 v.set(.5,.5,0,0);
 if(g.state!=='play'||quiet||g.title)return;
 const m=p.morph,A=p.tech?.active;
 let strength,phase;
 if(m){
  phase=(m.t-.546)/.202;
  strength=(.62+.105*m.n)*(p.ratio<1 ? .63 : 1);
  p.body.b.chest.getWorldPosition(tip);
 }else if(A?.contactTime!==undefined){
  phase=(A.t-A.contactTime)/.275;
  strength=A.kind==='special'?.36:.21;
  if(p.key==='nhalos'&&A.kind==='special')tip.copy(A.target);else p.center(tip);
 }else return;
 if(phase<0||phase>=1)return;
 tip.project(g.camera);if(tip.z>1||tip.z<-1||Math.abs(tip.x)>1.12||Math.abs(tip.y)>1.12)return;
 v.set(.5+tip.x*.5,.5+tip.y*.5,phase,strength);u.uBurstTint.value.copy(p.body.u.uCol.value);
}
