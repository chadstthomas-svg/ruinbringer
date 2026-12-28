// Procedural sky with lit clouds, stars and planets, and the reflection map made from it.
import * as THREE from 'three';
import { U, GLSL, rng } from './util.js';

const frag = /* glsl */`
  ${GLSL.common}
  uniform vec3 uSunDir,uSunCol,uHor,uZen,uCloud; uniform float uCover,uNight,uPlanet,uDisc; varying vec3 vD;
  float dens(vec2 p){float a=texture2D(tNoise,p*.055+uTime*.0006).r*.6+texture2D(tNoise,p*.17+uTime*.0011).g*.28+texture2D(tNoise,p*.61).g*.12;
    return smoothstep(1.-uCover,1.-uCover+.34,a);}
  void main(){
    vec3 d=normalize(vD); float h=max(d.y,0.),s=max(dot(d,uSunDir),0.);
    vec3 c=mix(uHor,uZen,pow(h,.5)); c+=uSunCol*(.10*pow(s,5.)+.16*pow(s,28.)+.5*pow(s,300.))*(1.-.0*h);
    if(uNight>.01&&d.y>0.){vec3 q=d*190.;vec3 i=floor(q);float r=h13(i);
      c+=vec3(.8,.9,1.)*step(.9965,r)*smoothstep(.55,.0,length(fract(q)-.5))*uNight*1.4*smoothstep(0.,.25,h);}
    if(uPlanet>0.){vec3 pc=normalize(vec3(-.42,.25,.87));float r=.27;float b=dot(d,pc);
      float q=acos(clamp(b,-1.,1.))/r; vec3 t=normalize(cross(pc,vec3(.25,1.,.1))),u=cross(t,pc);
      vec2 pp=vec2(dot(d,t),dot(d,u))/r;
      if(q<1.){float z=sqrt(max(0.,1.-dot(pp,pp)));vec3 n=normalize(t*pp.x+u*pp.y-pc*z);
        float band=texture2D(tNoise,vec2(pp.x*.05,pp.y*.6+.02*sin(pp.x*3.))).r;
        vec3 pcx=mix(vec3(.75,.42,.28),vec3(.35,.22,.38),band)*(.04+1.1*max(0.,dot(n,normalize(uSunDir+vec3(.3,.5,-.4)))));
        c=mix(c,pcx+uHor*.35,smoothstep(1.,.985,q)*.93);}
      vec2 rr=vec2(pp.x,(pp.y+pp.x*.12)*4.6);float R=length(rr);
      float ring=smoothstep(1.35,1.45,R)*smoothstep(2.35,2.2,R)*(.45+.55*texture2D(tNoise,vec2(R*.7,.3)).g);
      if(!(q<1.&&pp.y>-pp.x*.12))c=mix(c,vec3(.95,.8,.68)*.7,ring*.6);}
    if(d.y>.005){vec2 p=d.xz/(d.y+.16)*1.5;float a=dens(p);
      if(a>.001){vec2 l=normalize(uSunDir.xz+1e-4)*.55;float sh=clamp(dens(p+l)*.65+dens(p+l*2.1)*.45,0.,1.);
        vec3 lit=uCloud*(uHor*.42+uZen*.35)+uSunCol*uCloud*(.42*exp(-sh*2.3)+.9*pow(s,14.)*(1.-a)*.8);
        c=mix(c,lit,a*smoothstep(.0,.16,d.y)*.95);}}
    c+=uSunCol*uDisc*smoothstep(.99955,.9998,s)*24.;
    c=mix(c,uHor*.5,smoothstep(0.,-.12,d.y));
    gl_FragColor=vec4(c,1.);
  }`;

export class Sky {
  constructor() {
    this.u = { uCloud: { value: new THREE.Color(1, 1, 1) }, uCover: { value: .5 }, uPlanet: { value: 0 }, uDisc: { value: 1 } };
    for (const k of ['uTime', 'tNoise', 'uSunDir', 'uSunCol', 'uHor', 'uZen', 'uNight']) this.u[k] = U[k];
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD;void main(){vD=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: frag,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 32), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; // after everything solid, so hidden sky is never shaded
  }
  // Reflections see the sky plus a rough skyline, so glass towers look as if they stand among others.
  environment(renderer, look, seed) {
    const s = new THREE.Scene(), r = rng(seed), junk = [];
    const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), this.mat); s.add(m); junk.push(m.geometry);
    const sun = U.uSunDir.value, amb = U.uAmb.value, g = new THREE.BoxGeometry(1, 1, 1); junk.push(g);
    const add = (x, y, z, w, h, d, c) => { const mt = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); const b = new THREE.Mesh(g, mt); b.position.set(x, y, z); b.scale.set(w, h, d); s.add(b); junk.push(mt); };
    const gc = new THREE.Color(look.ground).multiplyScalar(.55).multiply(new THREE.Color().copy(amb).add(U.uSunCol.value.clone().multiplyScalar(.3)));
    add(0, -30, 0, 1700, 2, 1700, gc);
    if (look.city) for (let i = 0; i < 90; i++) {
      const a = r() * 6.283, d = r.range(150, 420), h = r.range(30, 150), facing = Math.max(0, -Math.cos(a) * sun.x - Math.sin(a) * sun.z);
      const c = new THREE.Color(.5, .47, .44).multiplyScalar(r.range(.35, 1)).multiply(amb.clone().multiplyScalar(1.1).add(U.uSunCol.value.clone().multiplyScalar(facing * .4)));
      if (look.night) c.add(new THREE.Color(r() < .25 ? 0x2a1040 : 0x2a1c0c).multiplyScalar(r() * .9));
      add(Math.cos(a) * d, h / 2 - 30, Math.sin(a) * d, r.range(20, 45), h, r.range(20, 45), c);
    }
    const old = this.u.uDisc.value; this.u.uDisc.value = 0;
    const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .012, 1, 2000);
    this.u.uDisc.value = old; p.dispose(); junk.forEach(j => j.dispose());
    if (this.rt) this.rt.dispose(); this.rt = rt; return rt.texture;
  }
}
