// A short, continuous jet at the pipe, then droplets or drifting vapour in
// the game's soft particle layer. Only selected outlets write this buffer.
import * as THREE from 'three';
import { clamp, rand, U } from './util.js';
import { HALF, GN } from './materials.js';

const STEPS = 12, SIDES = 8, RINGS = STEPS+1;
const sin = [], cos = [];
for (let i = 0; i < SIDES; i++) {
  sin.push(Math.sin(2*Math.PI*i/SIDES));
  cos.push(Math.cos(2*Math.PI*i/SIDES));
}

// The flood plane uses a different diagonal from the solid terrain.
// Match its three displaced vertices instead of sampling a dry bank cell
// several metres above a nearby opening. Only the visible plume uses this.
function surface(W,x,z,y) {
  const flow = W.under?.flow;
  if (!flow?.wet || flow.wall[flow.cell(x,z)]) return y;
  const u = (x+HALF)*GN/(2*HALF)-.5, v = (z+HALF)*GN/(2*HALF)-.5;
  const i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || i >= GN-1 || j < 0 || j >= GN-1) return y;
  const a = u-i, b = v-j, o = j*GN+i, d = flow.d;
  const depth = (1-b)*((1-a)*d[o]+a*d[o+1]) + b*((1-a)*d[o+GN]+a*d[o+GN+1]);
  if (depth < .012) return y;
  const h = k => W.gd[4*k] + (d[k] > .004 ? d[k] : -.45);
  return a+b <= 1 ? h(o)*(1-a-b)+h(o+1)*a+h(o+GN)*b
    : h(o+GN+1)*(a+b-1)+h(o+1)*(1-b)+h(o+GN)*(1-a);
}

export class PipeJets {
  constructor(group, cap) {
    const g = new THREE.BufferGeometry(), index = [];
    const attribute = (name,size) => {
      const a = new THREE.BufferAttribute(new Float32Array(cap*RINGS*SIDES*size),size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name,a);
      return a;
    };
    this.pos = attribute('position',3);
    this.color = attribute('color',4);
    this.jet = attribute('jet',4);
    this.norm = attribute('normal',3);
    for (let i = 0; i < cap; i++) for (let j = 0; j < STEPS; j++) for (let k = 0; k < SIDES; k++) {
      const base = (i*RINGS+j)*SIDES, a = base+k, b = base+(k+1)%SIDES;
      index.push(a,b,a+SIDES, b,b+SIDES,a+SIDES);
    }
    g.setIndex(index);
    const material = new THREE.ShaderMaterial({
      uniforms: { tNoise: U.tNoise },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 color, jet;
        varying vec4 vJet, vTint;
        varying vec3 vN, vView;
        void main(){
          vJet=jet;vTint=color;
          vN=normal;vView=cameraPosition-position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tNoise;
        varying vec4 vJet,vTint;
        varying vec3 vN,vView;
        void main(){
          // Scroll along the bank-to-gap direction on either axis. Water
          // breaks into streaks. Steam diffuses rapidly at the edges.
          float t=vJet.y, mist=vJet.z;
          vec3 N=normalize(vN);
          float facing=abs(dot(N,normalize(vView)));
          vec2 uv=vec2(vJet.x-vJet.w, N.y+.32*(N.x+N.z));
          vec3 q=texture2D(tNoise,uv*vec2(.12,.31)).rgb;
          float grain=texture2D(tNoise,uv*vec2(.29,.72)+q.rg*.09).b;
          float n=.55*q.r+.45*grain;
          float edge=smoothstep(.02,.66,facing+(n-.5)*.72);
          float foam=smoothstep(.45,.8,n+.18*t);
          vec3 liquid=mix(vTint.rgb*vec3(.34,.64,.88),vTint.rgb*1.75,foam);
          vec3 vapor=vTint.rgb*(.68+.52*q.g);
          float breakup=smoothstep(.03,.49,n-.24*t);
          float opacity=vTint.a*mix(.34+.66*edge,edge*edge,mist)*breakup;
          gl_FragColor=vec4(mix(liquid,vapor,mist),opacity);
        }`
    });
    material.forceSinglePass = true;
    this.mesh = new THREE.Mesh(g,material);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    group.add(this.mesh);
  }

  begin() { this.count = 0; }
  finish() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0,this.count*STEPS*SIDES*6);
    if (this.count) for (const a of [this.pos,this.color,this.jet,this.norm]) a.needsUpdate = true;
  }

  emit(W, l, pressure, dt, tint, fluid) {
    const steam = l.k === 'steam', speed = Math.sqrt(pressure);
    const dx = l.dx, dz = l.dz, phase = l.t*22 + l.x*.43 + l.z*.71;
    // The lip can cover the cut face. Find the exposed bank a short distance
    // into the gap without moving the physical endpoint or its supply.
    // Survey bends can leave a shorter gap than a full grid segment.
    let inset = 0;
    const limit = Math.min(2.5,l.span*.4);
    while (inset < limit && W.height(l.x+dx*inset,l.z+dz*inset) > l.y-.1) inset = Math.min(limit,inset+.5);
    const x = l.x+dx*inset, z = l.z+dz*inset;
    const y = Math.max(l.y,W.height(x,z)+.1);
    const height = Math.max(y,surface(W,x,z,y)), covered = clamp((height-y)/l.r);
    const free = 1-covered;
    // Lighter vapour bends up. The liquid stream follows a gravity arc,
    // breaks up before the opposing stream, and boils down to surface foam
    // when the mouth goes under water.
    const reach = Math.min(l.span*.5-inset,steam ? 3.5 : 8) * speed * (.22+.78*free);
    const velocity = (steam ? 7 : 15)*speed;
    const radius = (steam ? .32 : Math.min(.62,l.r*.53))*speed;
    const base = this.count++*RINGS*SIDES;
    for (let j = 0; j <= STEPS; j++) {
      const t = j/STEPS, d = reach*t, time = d/velocity;
      const wave = Math.sin(phase-12*t);
      const rise = steam ? d*(.12+.46*t) : d*.23 - 9*time*time;
      const cy = height + rise + t*wave*radius*.12;
      const width = radius*(steam ? .75+3.4*t : .95-.38*t);
      const slope = steam ? .12+.92*t : .23-18*time/velocity;
      for (let i = 0; i < SIDES; i++) {
        const v = base+j*SIDES+i, ripple = Math.sin(phase-18*t+i*4);
        const r = width*(1 + (.04+.16*t)*ripple);
        this.pos.setXYZ(v,x+dx*d+dz*cos[i]*r,cy+sin[i]*r,z+dz*d-dx*cos[i]*r);
        this.norm.setXYZ(v,dz*cos[i]-dx*slope*sin[i],sin[i],-dx*cos[i]-dz*slope*sin[i]);
        this.jet.setXYZW(v,d,t,steam ? 1 : 0,phase*(steam ? .22 : .43));
        const light = (.87+.28*sin[i]+.2*ripple+.12*wave)*(steam ? 1.3 : .95);
        const alpha = (steam ? .35 : .8)*speed*(1-t*t)*(.55+.45*free);
        if (steam) this.color.setXYZW(v,light,light,light*1.05,alpha);
        else this.color.setXYZW(v,tint[0]*light,tint[1]*light,tint[2]*light,alpha);
      }
    }
    // Both mouths together use the previous single jet's emission budget.
    l.f += Math.min(dt,.05)*pressure*l.share;
    const interval = steam ? .07 : l.k === 'water' ? .035 : .045;
    while (l.f >= interval) {
      l.f -= interval;
      const side = rand(-.35,.35), power = velocity*rand(.75,1.1)*(.26+.74*free);
      const vx = dx*power + dz*side*4, vz = dz*power - dx*side*4;
      if (steam) {
        W.fx.add(x+dz*side,height,z-dx*side,rand(.65,1.35),vx,rand(6,10)*speed,vz,
          3.8,rand(1.25,2),.95,4,.86,.89,.92,.5,0);
      } else if (fluid === 'lava' || fluid === 'ichor') {
        const lava = fluid === 'lava';
        W.fx.add(x,height,z,rand(.5,1.1),vx,rand(4,10)*speed,vz,.4,1.1,.15,-20,
          lava ? .2 : .1,lava ? .1 : 1.3,lava ? .05 : .8,.85,lava ? 1 : 2);
      } else {
        const vy = rand(4,9)*speed*(.5+.5*free);
        W.fx.add(x,height,z,rand(.75,1.2),vx,vy,vz,1.8,.8,.48,-17,tint[0],tint[1],tint[2],.55,0);
        // Short opposed jets meet near mid-gap. Spend the secondary droplet
        // there, redirecting its momentum upwards instead of through the bank.
        if (Math.random() < .5) {
          const meets = reach+inset >= l.span*.46;
          const d = meets ? reach*.92 : 0, scale = meets ? .24 : 1.1;
          W.fx.add(x+dx*d,height+.1*d,z+dz*d,.24,vx*scale,vy*1.25,vz*scale,0,.72,.12,-20,
            tint[0],tint[1],tint[2],.6,2);
        }
      }
    }
  }
}
