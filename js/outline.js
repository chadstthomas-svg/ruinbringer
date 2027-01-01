// A rival behind a building, or behind the player, shows as a thin coloured edge.
// It is drawn in the soft effects layer, which can read the scene's depth: a pixel
// counts as hidden only when what is in front is clearly nearer than the rival, so
// the rival's own arms never outline themselves.
import * as THREE from 'three';

export function outline(f, fx, color = 0xff6a3d) {
  const source = f.body.mesh, geometry = source.userData.lv?.[2] || source.geometry;
  const u = { ...fx.sh, uCol: { value: new THREE.Color(color) }, uDeep: { value: 12 }, uOn: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN,vV;void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 mv=modelViewMatrix*vec4(transformed,1.);vN=normalMatrix*objectNormal;vV=mv.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform sampler2D tDepth;uniform vec2 uRes,uNF;uniform vec3 uCol;uniform float uDeep,uOn;varying vec3 vN,vV;
      void main(){float z=texture2D(tDepth,gl_FragCoord.xy/uRes).r*2.-1.;z=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));
      if(-vV.z-z<uDeep)discard;float e=1.-abs(dot(normalize(vN),normalize(vV)));float a=(.1+.75*smoothstep(.45,.85,e))*uOn;gl_FragColor=vec4(uCol*a,a*.6);}` });
  const mesh = new THREE.SkinnedMesh(geometry, mat);
  mesh.bind(source.skeleton, source.bindMatrix);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.renderOrder = 8;
  fx.scene.add(mesh);
  return {
    mesh,
    step(dt, from) {
      // Up close the rival fills the view, and an edge over the player only gets in the way.
      const on = f.pos.distanceTo(from) > 55 + f.plan.rad && !f.dead && !f.morph && f.body.group.visible;
      u.uOn.value += ((on ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 6);
      mesh.visible = u.uOn.value > .02; if (!mesh.visible) return;
      source.updateWorldMatrix(true, false);
      mesh.matrixWorld.copy(source.matrixWorld); mesh.bindMatrixInverse.copy(mesh.matrixWorld).invert();
      u.uDeep.value = Math.max(10, f.plan.rad * 3.2);
    },
    dispose() { fx.scene.remove(mesh); mat.dispose(); },
  };
}
