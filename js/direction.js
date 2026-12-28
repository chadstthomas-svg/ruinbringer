import * as T from 'three';
import {quiet,smooth} from './ascent.js';
const mid=new T.Vector3(),neck=new T.Vector3(),tip=new T.Vector3(),origin=new T.Vector3();
const blend=(a,b,t)=>a+(b-a)*t;
const scale={kest:1.93,orren:1.82,lyra:2.02,hrimnar:1.68,vespera:1.84,nhalos:1.52,astral:1.53,titan:1.47,harbinger:1.47};
// Framing follows the animated skeleton during compression, then clears the entire silhouette.
export function morphCam(g,p,cam,h){
 const m=p.morph,t=Math.min(1,m.t),s=m.n,wide=scale[p.key]||1.5;
 const brace=quiet?0:smooth(.03,.37,t)*(1-smooth(.485,.576,t));
 const kick=quiet?0:smooth(.512,.566,t)*(1-smooth(.57,.737,t));
 const returnToPlay=quiet?0:smooth(.773,1,t),side=s===2?-1:1;
 const a=p.yaw+side*(quiet?.29:blend(.70-.74*smooth(.04,.51,t)-.31*smooth(.48,.77,t),-Math.PI,returnToPlay));
 const dist=blend(wide,Math.max(.756,wide*.48),brace)+kick*(.22+.033*s);
 const R=h*dist*Math.max(1,(p.key==='vespera'?1.42:1.12)/cam.aspect);
 const y=quiet?.44:blend(.29,.745,returnToPlay)+.17*brace-.085*kick;
 const k=p.key==='hrimnar'||p.key==='vespera'||p.key==='astral'?.626:.54;
 mid.copy(p.pos);mid.y+=h*k;
 if(brace>0){
  p.body.b.neck.getWorldPosition(neck);
  p.body.b.chest.getWorldPosition(tip);
  mid.lerp(neck.lerp(tip,.25),brace*.97);
 }
 const scl=quiet?0:Math.min(g.shakeA,1.6)*(.45+kick*.38);
 const floor=g.world.height(p.pos.x+Math.sin(a)*R,p.pos.z+Math.cos(a)*R)+4;
 cam.position.set(p.pos.x+Math.sin(a)*R+Math.sin(g.time*48)*scl,Math.max(floor,p.pos.y+h*y+Math.sin(g.time*31)*scl),p.pos.z+Math.cos(a)*R);
 const roll=side*(brace*.045-kick*.053);
 cam.up.set(Math.cos(a)*roll,1,-Math.sin(a)*roll);cam.lookAt(mid);cam.up.set(0,1,0);cam.updateMatrixWorld();
 g.yaw=p.yaw;g.pitch=.1;g.ct=null;g.camD=h*1.42;
 g.aim.set(p.pos.x+Math.sin(p.yaw)*200,p.pos.y+h*.5,p.pos.z+Math.cos(p.yaw)*200);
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
 p.center(tip);g.fx.shock(tip,(184+44*n)*s,1.16,.51);g.fx.flash(tip,F.col,2180+440*n,.28);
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
  strength=.62+.105*m.n;
  p.body.b.chest.getWorldPosition(tip);
 }else if(A&&A.fired){
  phase=(A.t-A.wind)/.275;
  strength=A.kind==='special'?.36:.21;
  if(p.key==='nhalos'&&A.kind==='special')tip.copy(A.target);else p.center(tip);
 }else return;
 if(phase<0||phase>=1)return;
 tip.project(g.camera);if(tip.z>1||tip.z<-1||Math.abs(tip.x)>1.12||Math.abs(tip.y)>1.12)return;
 v.set(.5+tip.x*.5,.5+tip.y*.5,phase,strength);u.uBurstTint.value.copy(p.body.u.uCol.value);
}
