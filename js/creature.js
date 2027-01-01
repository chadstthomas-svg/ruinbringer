import {gesture} from './gesture.js';
import {direct,clearAscent,growAt} from './ascent.js';
import {castBase,castLayer,markOpponent} from './cast.js';
// The titans in motion: the skeleton, the skin shader, and the acting (walk, fly, aim, charge, strike). The bodies are built in titans.js.
import * as THREE from 'three';
import { SURF_GLSL } from './surfaces.js';
import { aimLeadHand, dive } from './melee.js';
import { act, pose, POSES } from './moves.js';
import { BONES, PAR, PLANS, FORMS, geometry, growth, levels } from './titans.js';
import { U, GLSL, clamp, damp, lerp, V3 } from './util.js';
export { BONES, PLANS, FORMS };

// Solve the uphill leg in hip space. Keep the animated knee plane, both bone
// lengths and the foot's orientation. A very high ledge supports just one foot.
const upper = V3(), lower = V3(), axis = V3(), bend = V3(), goal = V3(), knee = V3();
const turn = new THREE.Quaternion(), shinBefore = new THREE.Quaternion(), shinAfter = new THREE.Quaternion();
function flexLeg(b, side, rise, scale) {
  const leg = b['leg' + side], shin = b['shin' + side], foot = b['foot' + side];
  rise = Math.min(rise, .35 * (leg.matrixWorld.elements[13] - foot.matrixWorld.elements[13]));
  if (rise < .0001) return 0;
  shinBefore.multiplyQuaternions(leg.quaternion, shin.quaternion);
  upper.copy(shin.position).applyQuaternion(leg.quaternion);
  lower.copy(foot.position).applyQuaternion(shinBefore);
  goal.addVectors(upper, lower);
  axis.copy(goal).normalize();
  bend.copy(upper).addScaledVector(axis, -upper.dot(axis));
  if (bend.lengthSq() < 1e-6) bend.set(0, 0, 1);
  b.hips.getWorldQuaternion(turn).invert();
  goal.add(axis.set(0, rise / scale, 0).applyQuaternion(turn));
  const d = goal.length(), a = upper.length(), c = lower.length();
  if (d <= Math.abs(a - c) || d >= a + c) return 0;
  axis.copy(goal).divideScalar(d);
  bend.addScaledVector(axis, -bend.dot(axis)).normalize();
  if (!bend.lengthSq()) return 0;
  const along = (a * a - c * c + d * d) / (2 * d);
  knee.copy(axis).multiplyScalar(along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
  shinAfter.setFromUnitVectors(lower.normalize(), goal.sub(knee).normalize()).multiply(shinBefore);
  leg.quaternion.premultiply(turn.setFromUnitVectors(upper.normalize(), knee.normalize()));
  shin.quaternion.copy(leg.quaternion).invert().multiply(shinAfter);
  foot.quaternion.premultiply(turn.copy(shinAfter).invert().multiply(shinBefore));
  return rise;
}

// Sample the toe pad across its width, in the animated foot's heading. Limit
// ankle pitch at abrupt lips, and release the correction as the foot swings up.
function pitchFoot(world, foot, scale, ground, clearance) {
  const weight = clamp(1 - clearance / (3 * scale));
  if (!weight) return;
  const m = foot.matrixWorld.elements, d = Math.hypot(m[8], m[10]);
  if (d < scale * .5) return;
  const dx = m[8] / d, dz = m[10] / d, reach = 10.5 * scale, width = 3 * scale;
  const x = m[12] + dx * reach, z = m[14] + dz * reach;
  const toe = Math.max(world.height(x, z), world.height(x + dz * width, z - dx * width), world.height(x - dz * width, z + dx * width));
  foot.rotateX(-clamp(Math.atan2(toe - ground, reach), -.3, .58) * weight);
}

// Both the sun and beauty pass use the same pre-skin silhouette, including
// the staggered silk fold. Full growth uses the authored vertex verbatim.
function drape(sh, key, uGrow, wing) {
  const silk = key === 'lyra';
  if (uGrow) sh.uniforms.uGrow = uGrow;
  if (silk) sh.uniforms.wing = wing;
  const declarations = (uGrow ? 'attribute vec3 aRoot; uniform float uGrow;' : '') +
    (silk ? 'uniform vec2 wing;' : '');
  const pose = (uGrow ? 'if(uGrow<1.) transformed=mix(aRoot,position,uGrow);' : '') +
    (silk ? `
    float veil = smoothstep(.04,.31,wing.x)*(1.-smoothstep(.47,.71,wing.x));
    float side = sign(position.x);
    float leading = side*(wing.y==2.?-1.:1.);
    float fold = veil*smoothstep(3.5,8.,-position.z)*smoothstep(5.,13.,abs(position.x));
    float a = side*fold*(leading>0.?1.58:.5)*(.68+.11*wing.y);
    vec2 hinge = vec2(3.1*side,-3.14);
    if(fold>0.) transformed.xz = hinge + mat2(cos(a),-sin(a),sin(a),cos(a))*(transformed.xz-hinge);
    ` : '');
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n'+declarations)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+pose);
}
function shadowSkin(key, grow, wing) {
  const depth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  depth.onBeforeCompile = sh => drape(sh,key,grow,wing);
  depth.customProgramCacheKey = () => 'drape'+!!grow+(key==='lyra');
  return depth;
}
// The form layers link their skin and shadow programs on the first frame they
// draw, which froze the game mid-growth. Warm them in idle time instead, once
// loading has placed every fighter's lamp light in the scene, so setForm only
// acquires programs already linked. compile() reads object.material only, so
// the depth material is swapped in for a second pass, and one material per
// program cache key is held afterwards: disposing one releases its program
// from the cache, and each spawn builds fresh materials for the same keys.
export const warmHeld = [];
function warmForms(body, tries) {
  const G = globalThis.__game;
  if (!G || G.loading) { // The lamps and the rival arrive with the load.
    if (tries < 400) setTimeout(() => warmForms(body, tries + 1), 250);
    return;
  }
  const F = FORMS[body.key];
  if (!F) return;
  const sc = new THREE.Scene(), skin = [];
  for (let i = 1; i < F.length; i++) {
    if (!F[i].add) continue;
    const e = new THREE.SkinnedMesh(castLayer(body.key, i), body.skinMat(true));
    e.customDepthMaterial = shadowSkin(body.key, e.material.userData.grow, body.u.wing);
    e.customDepthMaterial.side = THREE.BackSide; // the shadow pass mirrors FrontSide to BackSide before it draws
    body.level(e);
    sc.add(e);
    skin.push(e.material);
  }
  G.renderer.compile(sc, G.camera, G.scene);
  for (const e of sc.children) e.material = e.customDepthMaterial;
  G.renderer.compile(sc, G.camera, G.scene);
  for (const m of [...skin, ...sc.children.map(e => e.material)]) if (!warmHeld.some(h => h.customProgramCacheKey() === m.customProgramCacheKey())) warmHeld.push(m);
}
const warmIdle = body => typeof requestIdleCallback === 'function'
  ? requestIdleCallback(() => warmForms(body, 0), { timeout: 2000 })
  : setTimeout(() => warmForms(body, 0), 100);
export class Body {
  constructor(key, tint) {
    const plan = this.plan = PLANS[key]; this.u = { wing: {value:new THREE.Vector2()}, uCol: { value: new THREE.Color(tint ?? plan.col) }, uChg: { value: 0 }, uAura: { value: 0 }, uHit: { value: 0 }, uCrack: { value: plan.crack || 0 }, uSkin: { value: new THREE.Color(1, 1, 1) }, uGrow: { value: 0 } }; this.key = key; this.form = 0; this.extras = [];
    const skinMat = this.skinMat = grow => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: plan.rough || .72, metalness: plan.metal || 0 }), uGrow = { value: 0 }; m.userData.grow = uGrow;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u, { uGrow }, { uTime: U.uTime, tNoise: U.tNoise, uWet: U.uWet, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmb: U.uAmb, tC: U.tC, tD: U.tD, uAV: U.uAV }); const SK = 'S_' + (plan.skinTex || 'scales').toUpperCase(), ss = (plan.skinScale || .06).toFixed(4);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;attribute vec4 aBake;varying float vG;varying vec4 vBk;varying vec3 vR,vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aGlow;vBk=aBake;vR=position;vRN=normal;');
      drape(sh,key,grow?uGrow:null,this.u.wing);
      const rep = { common: `#include <common>\nvarying float vG;varying vec4 vBk;varying vec3 vR,vRN;uniform vec3 uCol,uSkin,uSunDir,uSunCol,uAmb;uniform float uChg,uAura,uHit,uCrack,uWet;${GLSL.common}${SURF_GLSL}
          // Skin read from three sides; the slope comes back as a direction in the body's own space.
          Surf skin(float s,out vec3 dn){vec3 w=abs(normalize(vRN));w=pow(w,vec3(5.));w/=w.x+w.y+w.z;Surf a=surfAt(${SK},vR.zy*s),b=surfAt(${SK},vR.xz*s),c=surfAt(${SK},vR.xy*s);dn=vec3(0.,a.n.y,a.n.x)*w.x+vec3(b.n.x,0.,b.n.y)*w.y+vec3(c.n.x,c.n.y,0.)*w.z;return Surf(a.c*w.x+b.c*w.y+c.c*w.z,a.r*w.x+b.r*w.y+c.r*w.z,vec2(0.),a.ao*w.x+b.ao*w.y+c.ao*w.z);}
          vec3 bend(vec3 N,vec3 P,vec3 d){vec3 e=dFdx(vR),f=dFdy(vR),x=dFdx(P),y=dFdy(P);float E=dot(e,e),F=dot(e,f),G=dot(f,f),p=dot(d,e),q=dot(d,f),D=E*G-F*F;if(D<1e-16)return N;return normalize(N+((p*G-q*F)*x+(q*E-p*F)*y)/D*sqrt(E/max(dot(x,x),1e-12)));}
          vec4 tri(float s){vec3 w=abs(normalize(vRN));w=pow(w,vec3(4.));w/=w.x+w.y+w.z;return texture2D(tNoise,vR.zy*s)*w.x+texture2D(tNoise,vR.xz*s)*w.y+texture2D(tNoise,vR.xy*s)*w.z;}`,
        color_fragment: `#include <color_fragment>
          vec3 E_=vec3(0.);float R_=roughness,M_=metalness,B_=0.;vec3 D_=vec3(0.);float px=length(fwidth(vR)),near=smoothstep(.35,.03,px);
          vec3 vN_=normalize(vNormal),vV_=normalize(vViewPosition);float fz=clamp(dot(vN_,vV_),0.,1.),Ao_=1.;
          if(vG>=0.&&vG<2.){vec4 a=tri(.082),b=tri(.23),c=tri(.017);float mt=vBk.w,wave=.55+.45*sin(uTime*5.-vR.y*.16+vR.z*.13),ck=smoothstep(.085,.0,c.b*.6+a.b*.25);Ao_=vBk.x;
            if(mt<.5){ // hide: textured, creased, thin in places
              Surf K=skin(${ss},D_);vec3 kt=tone(K,${SK})*uSkin;D_*=${(plan.skinN || 1).toFixed(2)};float cv=vBk.y;diffuseColor.rgb*=mix(vec3(1.),kt,${(plan.skinC || .9).toFixed(2)})*mix(1.,K.ao,.7)*(.72+.56*c.r)*mix(.42,1.,smoothstep(.1,.55,cv))*(1.+.85*smoothstep(.55,.95,cv));
              B_=(smoothstep(0.,.35,a.b)*${(plan.relief || .1).toFixed(3)}+smoothstep(0.,.4,b.b)*${((plan.relief || .1) * .35).toFixed(3)})*near;diffuseColor.rgb*=mix(1.,.62+.45*smoothstep(0.,.3,a.b),${plan.relief > .1 ? '.8' : '.25'});
              R_=clamp(mix(R_,K.r,.6)-uWet*.28+(.5-cv)*.25,.12,1.);E_+=uCol*ck*uCrack*(1.1+uChg*4.*wave+uAura*4.);
              vec3 L=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);E_+=diffuseColor.rgb*vec3(1.,.55,.38)*uSunCol*vBk.z*(.10*pow(max(0.,-dot(vN_,L)+.35),1.5)+.5*pow(max(0.,-dot(vV_,L)),4.));}
            else if(mt<1.5){ // shell: enamelled armour or scute, worn at its edges, dirt in its seams
              float wear=smoothstep(.62,1.05,vBk.y+(b.r-.5)*.9),scr=smoothstep(.62,.9,texture2D(tNoise,vec2(vR.x+vR.z,vR.y*.12)*.35).g)*near;diffuseColor.rgb*=uSkin*(.74+.5*a.r)*mix(${key === 'astral' ? '.82' : '.55'},1.,smoothstep(.3,.75,b.r+vBk.x*.5));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*2.1+.035,wear*.75);diffuseColor.rgb*=1.-.22*scr;
              ${key === 'titan' ? 'float gr=.5+.5*sin(vBk.z*24.+a.r*5.);diffuseColor.rgb*=mix(.86,1.05,gr)*mix(1.18,.88,smoothstep(0.,.6,vBk.z));B_+=gr*.05*near;' : 'float inl=smoothstep(.02,.008,abs(vBk.z-.24))*step(.01,vBk.z);' + (key === 'astral' ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.42,.1),inl);' : 'diffuseColor.rgb*=1.-.6*inl;E_+=uCol*inl*(.35+uChg*2.+uAura);')}
              B_+=(b.g*.05+a.r*.05)*near*${key === 'astral' ? '.4' : '1.'};M_=${key === 'astral' ? 'mix(.1,1.,inl)' : (plan.shellM || 0).toFixed(2)};R_=clamp(${plan.shellM > .5 ? '.24' : key === 'astral' ? '.3' : '.52'}+.3*(b.r-.3)-wear*.08+scr*.12-uWet*.25,.12,1.);E_+=uCol*ck*max(0.,uCrack-${(plan.crack || 0).toFixed(2)})*.55*(1.+uAura*2.);}
            else if(mt<2.5){diffuseColor.rgb*=mix(vec3(1.),uSkin,.35)*(.72+.45*a.r)*mix(.55,1.,smoothstep(.2,.7,b.r+vBk.x*.4));M_=1.;R_=clamp(.24+.3*(b.g-.3),.14,1.);B_=b.g*.03*near;} // trim
            else if(mt<3.5){ // horn and crystal: growth rings, dark root, pale tip
              float t=vBk.z,g=.5+.5*sin(t*46.+a.r*5.);diffuseColor.rgb*=uSkin*(.7+.5*b.r)*mix(.8,1.12,g)*(1.+1.5*smoothstep(.35,1.,t)+.6*vBk.y);R_=clamp(.36+.22*b.r-uWet*.2,.14,1.);B_=(g*.05+b.g*.04)*near;}
            else if(mt>4.5){float t=vBk.z,s=.5+.5*sin(atan(vR.x,vR.z+4.)*38.+a.r*4.);diffuseColor.rgb=mix(uCol*uCol*.16,uCol*uCol*.55+uCol*.18,smoothstep(.0,.8,t))*mix(.75,1.1,s);E_+=mix(uCol,vec3(1.),.25*t)*(.05+1.25*t*t)*(.8+.3*wave)*mix(.75,1.1,s);R_=.38;} // mane of light
            else{float wv=.5+.5*sin(vR.y*9.)*sin(vR.x*9.);diffuseColor.rgb*=(.75+.35*a.r)*mix(1.,.85+.25*wv,near);R_=mix(.82,.3,vBk.y);M_=vBk.y;}
            ${plan.iris ? 'if(mt<2.5){vec3 ir=.5+.5*cos(6.283*(vec3(0.,.33,.67)+(1.-fz)*1.15+c.r*.55+.62));diffuseColor.rgb*=mix(vec3(1.),ir*1.9,mt<.5?.35:.72);diffuseColor.rgb+=ir*.05*pow(1.-fz,2.);}' : ''}
            diffuseColor.rgb*=mix(.32,1.,Ao_);E_+=uCol*vG*vG*(.16+.08*wave+uChg*(2.6+2.4*wave)+uAura*1.8);}
          else if(vG<0.){R_=.28;M_=0.;diffuseColor.rgb*=(.45+.6*texture2D(tNoise,vR.xy*.2).r)*mix(.35,1.,smoothstep(0.,.4,vBk.z));}
          else{ // eyes: a dark rim, a lit iris, and on the reptile a slit pupil
            vec2 e=vBk.xy;float r=length(e);vec3 hi=mix(uCol*uCol*1.2+uCol*.2,vec3(1.),.10+.5*smoothstep(.75,.1,r));E_=hi*(2.6+uChg*8.+uAura*5.)*mix(1.,smoothstep(1.,.72,r),.6);diffuseColor.rgb=vec3(.02);R_=.06;
            if(vBk.w>.5){float slit=smoothstep(.10,.17,abs(e.x)+.10*e.y*e.y),ir=smoothstep(.78,.6,r);E_=mix(vec3(.02),uCol*mix(1.6,4.2,smoothstep(.65,.15,r))+uCol*(uChg*6.+uAura*4.),ir*slit);}}`,
        roughnessmap_fragment: 'float roughnessFactor=R_;', metalnessmap_fragment: 'float metalnessFactor=M_;',
        normal_fragment_maps: `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(B_)*r1+dFdy(B_)*r2);normal=normalize(abs(dt)*normal-g);normal=bend(normal,-vViewPosition,D_);}`,
        emissivemap_fragment: 'float rim=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),2.6);totalEmissiveRadiance+=E_+uCol*rim*(uChg*.5+uAura*2.2)+vec3(1.,.25,.12)*uHit*(.35+rim*2.);' };
      for (const [k, v] of Object.entries(rep)) sh.fragmentShader = sh.fragmentShader.replace(`#include <${k}>`, v);
      if (['lyra','kest','orren'].includes(key)) {
        const silk = key === 'lyra';
        if (silk) sh.fragmentShader='uniform vec2 wing;\n'+sh.fragmentShader;
        const pattern = silk ? `
          // The two iris inlays pick up the reveal in succession.
          float dtWing = wing.x-(vR.x<0.?.071:0.);
          float spot = smoothstep(.515,.628,dtWing)*(1.-smoothstep(.748,.904,dtWing));
          outgoingLight += uCol*spot*smoothstep(6.,10.,-vR.z)*smoothstep(.29,.4,vG)*1.4;
        ` : '';
        sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', pattern+`
          float deficit = 1.-smoothstep(.009,.14,dot(outgoingLight,vec3(.21,.72,.07)));
          float gain = deficit*(1.-smoothstep(140.,500.,length(vViewPosition)));
          outgoingLight += gain*min(vec3(.085),.087*diffuseColor.rgb+vec3(.013,.019,.024)*(.25+rim));
          #include <opaque_fragment>`);
      } else {
      // A soft fill and an edge light in the colour of the sky, for fighters only and only where
      // they would otherwise be a black shape. Sunlit skin, far fighters and glow are untouched.
        sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
          {vec3 sky=uAmb/max(max(uAmb.r,uAmb.g),max(uAmb.b,.001));sky=mix(vec3(dot(sky,vec3(.21,.72,.07))),sky,.7);
          float up=.5+.5*dot(normalize(vNormal),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));
          float deficit=(1.-smoothstep(.02,.20,dot(outgoingLight,vec3(.21,.72,.07))))*(1.-smoothstep(160.,520.,length(vViewPosition)));
          float edge=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),3.);
          outgoingLight+=deficit*sky*Ao_*(min(vec3(.10),diffuseColor.rgb*(.12+.26*up)+.004)+edge*(.3+.7*up)*.26);}
          #include <opaque_fragment>`);
      }
    }; m.customProgramCacheKey = () => 'body' + key + grow; return m; }, m = skinMat(false);
    this.b = {}; const list = BONES.map(n => { const o = new THREE.Bone(); o.name = n; this.b[n] = o; return o; });
    for (const n of BONES) { const p = plan.j[n], q = PAR[n] ? plan.j[PAR[n]] : [0, 0, 0]; this.b[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); this.b[n].rotation.order = 'YXZ'; if (PAR[n]) this.b[PAR[n]].add(this.b[n]); }
    this.group = new THREE.Group(); this.mesh = new THREE.SkinnedMesh(castBase(key), m); this.lod = 0; this.ball = new THREE.Sphere(new THREE.Vector3(0, plan.h * .5, 0), plan.h * (key==="vespera"?1.85:1.35)); this.mesh.castShadow = this.mesh.receiveShadow = true; if (key==='lyra') this.mesh.customDepthMaterial=shadowSkin(key,null,this.u.wing); this.level(this.mesh); this.mesh.add(this.b.hips); this.group.add(this.mesh); this.group.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(list)); markOpponent(this,tint);
    // a skin of flame that streams up off the body: power made visible
    const au = this.au = { uP: { value: 0 }, uCol: this.u.uCol, uTime: U.uTime, tNoise: U.tNoise }; const am = new THREE.ShaderMaterial({ uniforms: au, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nuniform float uP,uTime;uniform sampler2D tNoise;varying vec3 vN,vV;varying float vY,vF;void main(){vec3 objectNormal=normal;#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position;float n=texture2D(tNoise,vec2(position.x*.035+position.z*.03,position.y*.018-uTime*.55)).r,m=texture2D(tNoise,vec2(position.x*.09-position.z*.07,position.y*.04-uTime*.95)).g;vF=n*.6+m*.4;
#include <skinning_vertex>
vec3 N=normalize(objectNormal);float k=uP*(1.1+4.6*vF*vF);transformed+=N*k+vec3(0.,uP*smoothstep(.45,.8,vF)*(7.+max(N.y,0.)*12.),0.);vec4 w=modelMatrix*vec4(transformed,1.);vN=normalize(mat3(modelMatrix)*N);vV=normalize(cameraPosition-w.xyz);vY=transformed.y;gl_Position=projectionMatrix*viewMatrix*w;}`.replace(/#include/g, '\n#include'),
      fragmentShader: 'uniform vec3 uCol;uniform float uP;varying vec3 vN,vV;varying float vY,vF;void main(){float f=abs(dot(normalize(vN),normalize(vV)));float a=smoothstep(0.,.55,f)*(1.-smoothstep(.55,1.,f)*.6)*smoothstep(.25,.7,vF);a*=min(uP,1.1)*.42*smoothstep(-6.,14.,vY);gl_FragColor=vec4((uCol*1.25+vec3(.5)*smoothstep(.66,.9,vF))*a,1.);}' });
    this.aura = new THREE.SkinnedMesh(levels(this.mesh.geometry)[2], am); this.aura.frustumCulled = false; this.aura.visible = false; this.aura.renderOrder = 4; this.mesh.add(this.aura); this.aura.bind(this.mesh.skeleton, this.mesh.bindMatrix);
    this.t = {}; this.c = {}; for (const n of BONES) { this.t[n] = [0, 0, 0]; this.c[n] = [0, 0, 0]; } this.hipY = plan.j.hips[1]; this.foot0 = plan.j.footL[1] - plan.k * .75; this.lift = 0; this.lean = V3(); this.leanT = V3(); this.phase = 0;
    if (globalThis.__game) warmIdle(this); // link the form shaders while the game is idle
  }
  // Pick the detail level for this distance, and swap in the light meshes while shadows are drawn.
  detail(d) { const s = this.group.scale.x || 1, k = d < 170 * s ? 0 : d < 420 * s ? 1 : 2; if (k === this.lod) return; this.lod = k; for (const m of [this.mesh, ...this.extras, this.badge]) if(m) m.geometry = m.userData.lv[k]; }
  shade(on) { for (const m of [this.mesh, ...this.extras, this.badge]) if(m) m.geometry = m.userData.lv[on ? 2 : this.lod]; }
  level(m) { m.userData.lv = levels(m.geometry); m.geometry = m.userData.lv[this.lod]; m.frustumCulled = true; m.boundingSphere = this.ball; }
  // Sprout the parts for every form up to this one; they grow out over the next moments.
  setForm(n) { for (let i = this.form + 1; i <= n; i++) { const F = FORMS[this.key][i]; if (!F.add) continue; const e = new THREE.SkinnedMesh(castLayer(this.key, i), this.skinMat(true)); e.castShadow = e.receiveShadow = true; e.customDepthMaterial=shadowSkin(this.key,e.material.userData.grow,this.u.wing); this.level(e); this.mesh.add(e); e.bind(this.mesh.skeleton, this.mesh.bindMatrix); this.extras.push(e); } this.form = n; }
  glowUp(dt, power) { const F = FORMS[this.key][this.form], u = this.u, k = 1 - Math.exp(-2.4 * dt); for (const e of this.extras) { const g = e.material.userData.grow; g.value = Math.min(1, g.value + dt * .75); } u.uCrack.value = lerp(u.uCrack.value, (this.plan.crack || 0) + F.ck * .55, k); const s = u.uSkin.value; s.r = lerp(s.r, F.skin[0], k); s.g = lerp(s.g, F.skin[1], k); s.b = lerp(s.b, F.skin[2], k); this.au.uP.value = damp(this.au.uP.value, power, 5, dt); this.aura.visible = this.au.uP.value > .03; }
  // s: what the fighter is doing. Sets target joint angles; the joints ease towards them.
  animate(dt, s, world) {
    const T = this.t, p = this.plan, S = Math.sin, C = Math.cos, tm = s.time, titan = !p.fly; for (const n of BONES) T[n].fill(0);
    const m = s.move, ph = this.phase, air = s.air, arms = (fn) => { fn('L', 1); fn('R', -1); };
    if (!air) {
      const A = p.stride * (.6 + .4 * s.run) * m; for (const [d, o] of [['L', 0], ['R', Math.PI]]) { const th = -A * S(ph + o) - .05 * m, sh = p.knee * m * Math.max(0, C(ph + o)) + .04; T['leg' + d][0] = th; T['shin' + d][0] = sh; T['foot' + d][0] = -(th + sh) * .75; }
      T.hips[1] = S(ph) * .08 * m; T.hips[2] = C(ph) * .035 * m; T.spine[1] = -S(ph) * .09 * m; T.spine[0] = .10 * m * (.5 + s.run); T.chest[2] = -C(ph) * .03 * m;
      arms((d, k) => { T['arm' + d][0] = (k > 0 ? 1 : -1) * S(ph) * (titan ? .22 : .5) * m + S(tm * 1.1 + k) * .03; T['arm' + d][2] = k * (titan ? .05 : .1 + s.run * .1); T['fore' + d][0] = titan ? -.12 : -.25 - .8 * s.run * m; });
      { const g = 1 - m, vael = p.emit[0] === 'hands', br = S(tm * 1.5) * .03; // standing ready: weight low, one foot forward
        if (titan) { T.spine[0] += .08 * g; T.neck[0] -= .1 * g; arms((d, k) => { T['arm' + d][0] += (-.28 + br * k) * g; T['arm' + d][2] += k * .2 * g; T['fore' + d][0] -= .42 * g; T['hand' + d][0] = -.2 * g; }); T.legL[0] -= .1 * g; T.shinL[0] += .16 * g; T.legR[0] += .08 * g; T.shinR[0] += .1 * g; T.footL[0] -= .06 * g; T.footR[0] -= .18 * g; T.legL[2] += .05 * g; T.legR[2] -= .05 * g; }
        else { T.hips[1] -= .3 * g; T.chest[1] -= .12 * g; T.neck[1] += .2 * g; T.head[1] += .22 * g; T.spine[0] += .07 * g; T.legL[0] -= .34 * g; T.shinL[0] += .42 * g; T.footL[0] -= .08 * g; T.legR[0] += .22 * g; T.shinR[0] += .3 * g; T.footR[0] -= .52 * g; T.legL[2] += .1 * g; T.legR[2] -= .12 * g; if (vael) { T.armL[0] -= (.55 + br) * g; T.armL[2] += .16 * g; T.foreL[0] -= 1.05 * g; T.armR[0] += (.12 - br) * g; T.armR[2] -= .2 * g; T.foreR[0] -= 1.15 * g; } else arms((d, k) => { T['arm' + d][0] -= .1 * g; T['arm' + d][2] += k * (.26 + br) * g; T['fore' + d][0] -= .4 * g; T['hand' + d][0] = -.25 * g; }); } }
    } else {
      const f = clamp(s.fwd); T.legL[0] = .12 + f * .25 + S(tm * 1.3) * .05; T.legR[0] = -.12 + f * .4 + S(tm * 1.3 + 1.5) * .05; T.shinL[0] = .3 + f * .25; T.shinR[0] = .75 - f * .2; T.footL[0] = T.footR[0] = .5; arms((d, k) => { T['arm' + d][0] = f * .75 + S(tm * 1.2 + k) * .05; T['arm' + d][2] = k * (.32 + S(tm * 1.4) * .04); T['fore' + d][0] = -.35; }); if (p.emit[0] === 'hands') { const g = 1 - f; T.armL[0] -= .5 * g; T.foreL[0] -= .8 * g; T.foreR[0] -= .75 * g; T.hips[1] -= .25 * g; T.neck[1] += .12 * g; T.head[1] += .13 * g; } else if (!titan) { const g = 1 - f; arms((d, k) => { T['arm' + d][2] += k * .16 * g; T['hand' + d][0] = -.3 * g; }); } if (titan) { T.legL[0] = -.5; T.legR[0] = -.2; T.shinL[0] = T.shinR[0] = .7; arms((d, k) => { T['arm' + d][2] = k * .6; }); }
      T.neck[0] = -f * .3; T.head[0] = -f * .35;
    }
    T.chest[0] += S(tm * 1.5) * .022; T.neck[0] += S(tm * 1.5 + .6) * .02; const tw = titan ? 1 : 1.4; for (let i = 0; i < 7; i++) { T['t' + i][1] = S(tm * 1.25 - i * .55 + ph * .5) * (.055 + .05 * m) * tw - s.turn * .1; T['t' + i][0] = S(tm * .8 - i * .4) * .02 + (titan ? 0 : S(tm * 1.1 - i * .7) * .09); }
    if (p.emit[0] === 'hands') for (let i = 0; i < 7; i++) { const t = T['t' + i]; t[1] = 0; t[0] = (i ? .02 : .1) + m * (i ? .05 : .32) + (air ? .05 : 0) + S(tm * 1.9 - i * .8) * (.03 + .05 * m); t[2] = S(tm * 1.3 - i * .7) * .035 - s.turn * .06; } // coat-tails
    const y = clamp(s.aimYaw, -1.1, 1.1), a = clamp(s.aimPitch, -1, 1.1); T.chest[1] += y * .3; T.neck[1] += y * .3; T.head[1] += y * .35; T.spine[0] -= a * .12; T.neck[0] -= a * .32; T.head[0] -= a * .45;
    const c = s.charge, hands = p.emit[0] === 'hands';
    if (s.charging) { if (titan) { T.spine[0] -= .16 * c + .05; T.neck[0] -= .3 * c; T.head[0] += .15; T.jaw[0] = .12 + .2 * c; arms((d, k) => { T['arm' + d][2] = k * (.25 + .25 * c); T['arm' + d][0] = .35; }); } else if (hands) { T.chest[1] = y * .5 - .75; T.spine[1] = -.25; T.neck[1] = y * .4 + .5; T.head[1] = .45; T.armR[0] = .55; T.armR[2] = -.1; T.foreR[0] = -1.15; T.armL[0] = -.15; T.armL[2] = -.75; T.foreL[0] = -1.3; T.foreL[1] = -.5; if (!air) { T.legL[0] = -.45; T.legR[0] = .4; T.shinL[0] = .6; T.shinR[0] = .4; T.footL[0] = -.15; T.footR[0] = -.7; } } else { T.spine[0] -= .25; T.chest[0] -= .2; arms((d, k) => { T['arm' + d][2] = k * (.7 + .5 * c); T['arm' + d][0] = .5; T['fore' + d][0] = -.9; }); } }
    if (s.firing) { if (titan) { T.spine[0] += .22; T.neck[0] += .22; T.head[0] -= .1; T.jaw[0] = .62; arms((d, k) => { T['arm' + d][2] = k * .55; T['arm' + d][0] = .5; }); } else if (hands) { arms((d, k) => { T['arm' + d][0] = -1.5 - a * .7; T['arm' + d][2] = -k * .32; T['arm' + d][1] = y * .5; T['fore' + d][0] = -.05; }); T.spine[0] += .08; if (!air) { T.legL[0] = -.5; T.shinL[0] = .55; T.legR[0] = .45; T.shinR[0] = .1; T.footR[0] = -.5; } } else { T.chest[0] -= .15; arms((d, k) => { T['arm' + d][2] = k * 1.35; T['arm' + d][0] = .3; T['fore' + d][0] = -.3; }); } }
    if (s.power) { T.spine[0] = -.1; T.chest[0] = -.14; T.neck[0] = -.22; T.head[0] = -.3; T.jaw[0] = .5; arms((d, k) => { T['arm' + d][0] = -.25; T['arm' + d][2] = k * .62; T['fore' + d][0] = titan ? -.4 : -1.5; }); if (!air) { T.legL[2] = .16; T.legR[2] = -.16; } }
    if (s.bomb) { T.spine[0] = -.1; T.neck[0] = -.3; T.head[0] = -.35; arms((d, k) => { T['arm' + d][0] = titan ? -2.2 : -2.85; T['arm' + d][2] = k * .18; T['fore' + d][0] = titan ? -.4 : -.15; }); }
    if (s.stomp > 0) { const q = 1 - s.stomp; if (q < .45) { T.legR[0] = -1.15; T.shinR[0] = 1.1; T.footR[0] = .1; T.spine[0] = -.2; arms((d, k) => { T['arm' + d][2] = k * .8; T['arm' + d][0] = -.6; }); } else { T.spine[0] = .35; T.legL[0] = -.4; T.shinL[0] = .7; T.legR[0] = -.4; T.shinR[0] = .7; arms((d, k) => { T['arm' + d][2] = k * .5; T['arm' + d][0] = .4; }); } T.jaw[0] = .5; }
    if (s.stag > 0) { T.spine[0] -= .4 * s.stag; T.neck[0] -= .3 * s.stag; T.chest[1] += .3 * s.stag; arms((d, k) => { T['arm' + d][2] = k * .8 * s.stag; }); }
    if (s.roar > 0) { T.neck[0] = -.4; T.head[0] = -.4; T.jaw[0] = .75; T.chest[0] = -.2; arms((d, k) => { T['arm' + d][2] = k * .5; T['arm' + d][0] = .3; }); }
    if (s.dead) { T.spine[0] = .5; T.neck[0] = .5; T.head[0] = .4; T.legL[0] = T.legR[0] = -.9; T.shinL[0] = T.shinR[0] = 1.7; arms((d, k) => { T['arm' + d][0] = .1; }); }
    if (s.rush) pose(T, POSES.ram[1], s.side, 1); if (s.wind > 0) pose(T, POSES.wind[1], s.side, clamp(s.wind * 5)); if (s.grab) pose(T, POSES.hold[1], s.side, 1); let spun = 0; if (s.melee > 0 && s.mv) { spun = act(T, s.mv, 1 - s.melee, s.side, s.lowAim, p.hover); if (titan && s.mv === 'spin') for (let i = 0; i < 7; i++) T['t' + i][1] = s.side * .16; }
    direct(this,s); if(s.tech)gesture(this,s); const sp = s.tech ? 30 : s.morph ? 18 : s.melee > 0 && s.mv || s.rush ? 24 : s.stomp > 0 || s.firing ? 15 : 8.5; for (const n of BONES) { const o = this.c[n], t = T[n]; for (let i = 0; i < 3; i++) o[i] = damp(o[i], t[i], sp, dt); this.b[n].rotation.set(o[0], o[1], o[2]); }
    this.b.hips.rotation.y += spun; this.b.hips.position.y = this.hipY + (air ? S(tm * 1.6) * .8 : 0) - dive(s, p);
    if (!air && world) {
      this.swing = s.stomp || s.melee || s.tech || s.rush || s.morph ? 1 : clamp(m * 4);
      this.plant(world);
    } else {
      // Airborne poses and the standalone model viewer have no ground contact.
      this.group.updateMatrixWorld(true);
      const gy = this.group.matrixWorld.elements[13], sc = this.group.scale.y;
      const lf = Math.min(this.b.footL.matrixWorld.elements[13], this.b.footR.matrixWorld.elements[13]);
      this.lift = clamp(damp(this.lift, air ? 0 : this.lift + this.foot0 - (lf - gy) / sc, 30, dt), -26, 8);
      this.mesh.position.set(0, this.lift, 0);
      this.mesh.updateMatrixWorld(true);
    }
    if (s.lowTarget && s.melee > 0) aimLeadHand(this, s);
  }
  plant(world, repeat = false) {
    // Restore the animated pose before solving a second time after a late impact.
    if (repeat) for (const n of ['legL', 'shinL', 'footL', 'legR', 'shinR', 'footR']) this.b[n].rotation.set(...this.c[n]);
    this.mesh.position.set(0, 0, 0);
    this.group.updateMatrixWorld(true);
    const sc = this.group.scale.y, sole = this.foot0 * sc;
    const L = this.b.footL.matrixWorld.elements, R = this.b.footR.matrixWorld.elements;
    const gl = world.height(L[12], L[14]), gr = world.height(R[12], R[14]);
    const l = gl + sole - L[13], r = gr + sole - R[13];
    // Leave airborne stride and strike arcs intact while settling both feet at rest.
    const swing = this.swing || 0, left = l + Math.max(0, L[13] - R[13]) * swing, right = r + Math.max(0, R[13] - L[13]) * swing;
    const up = flexLeg(this.b, left > right ? 'L' : 'R', Math.abs(left - right), sc);
    const lift = Math.max(Math.min(left, right), Math.max(l, r) - up);
    pitchFoot(world, this.b.footL, sc, gl, lift + (left > right ? up : 0) - l);
    pitchFoot(world, this.b.footR, sc, gr, lift + (left > right ? 0 : up) - r);
    this.lift = lift / sc;
    this.mesh.position.set(0, this.lift, 0).applyQuaternion(turn.copy(this.group.quaternion).invert());
    this.mesh.updateMatrixWorld(true);
  }
  point(name, x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.b[name].matrixWorld); }
  dispose() { clearAscent(this);this.aura.material.dispose(); this.mesh.customDepthMaterial?.dispose(); this.extras.forEach(e => {e.customDepthMaterial.dispose();e.material.dispose();}); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); }
}
