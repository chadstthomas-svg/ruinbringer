// Herd draw distance and the cached instance scale. Node 26.15 and three@0.186.1. Run on a trusted game checkout.
// node herd-cull.mjs <game path>
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import * as T from 'three';
if(!process.argv[2])throw Error('Pass a trusted game directory');
const root=resolve(process.argv[2]),path=k=>resolve(root,'js',k+'.js');
const game=k=>import(pathToFileURL(path(k)).href),three=import.meta.resolve('three');
registerHooks({resolve(s,c,n){const url=s==='three'?three:null;return url?{url,shortCircuit:true}:n(s,c);}});
globalThis.location={search:''};
const {Herd}=await game('crowd');
const rows=[],check=(name,pass,metrics={})=>rows.push({name,pass:!!pass,...metrics});
const world=()=>({group:new T.Group(),dead:0,org:false,buildings:[]}),mat=()=>new T.MeshStandardMaterial();
const eye={x:0,y:0,z:0,sees:()=>true,hides:()=>false};
// An 8 m box has a 6.93 m radius, so its default distance lands above 500 and a leaf herd above 1000.
const herd=(opt={},size=8)=>new Herd(world(),'prop',new T.BoxGeometry(size,size,size),mat(),1,{shadow:false,...opt});
const drawn=h=>h.levels.reduce((n,l)=>n+l.k,0),M4=new T.Matrix4(),scale=(s,d)=>M4.makeScale(s,s,s).setPosition(0,0,d);
{
 const plain=herd(),leafy=herd({mat:{leaf:true}});
 check('non-leaf default draw distance is 500 m',plain.far===500,{far:plain.far});
 check('leaf layer keeps 1000 m',leafy.far===1000,{far:leafy.far});
 const tiny=herd({},1);
 check('small props keep the 170 m floor',tiny.far===170,{far:tiny.far});
 const explicit=herd({far:150},1);
 check('explicit far option untouched',explicit.far===Math.min(420,Math.max(100,explicit.geo.boundingSphere.radius*150)),{far:explicit.far});
 plain.setMatrixAt(0,scale(1,800));plain.cull(eye);
 leafy.setMatrixAt(0,scale(1,800));leafy.cull(eye);
 check('non-leaf prop stops before 800 m, leaf layer does not',drawn(plain)===0&&drawn(leafy)===1,{plain:drawn(plain),leaf:drawn(leafy)});
}
{
 // far is set explicitly here, so the distance is the same on every build. At 440 m the instance is drawn only
 // when its scale is 2.88 or more, and the cached length must match the scale the matrix was last written with.
 const D=440,h=herd({far:100});
 check('cached length is the parallel Float32Array',h.SC instanceof Float32Array&&h.SC.length===4,{length:h.SC?.length});
 h.setMatrixAt(0,scale(1,D));h.cull(eye);const small=drawn(h),c1=h.SC?.[3];
 h.setMatrixAt(0,scale(4,D));h.cull(eye);const grown=drawn(h),c4=h.SC?.[3];
 check('setMatrixAt writes the matrix and the cached length',small===0&&grown===1&&c1===1&&c4===4,{small,grown,c1,c4});
 h.cull(eye);h.cull(eye);
 check('cached length holds on frames without a write',drawn(h)===1&&h.SC?.[3]===4,{drawn:drawn(h),cached:h.SC?.[3]});
 h.instanceMatrix.array.set(scale(1,D).elements,0);h.instanceMatrix.needsUpdate=true;h.cull(eye);
 check('cached length follows a direct array write',drawn(h)===0&&h.SC?.[3]===1,{drawn:drawn(h),cached:h.SC?.[3]});
 h.M[0]=4;h.M[1]=0;h.M[2]=0;h.dirty=true;h.cull(eye);
 check('cached length follows a bare element write',drawn(h)===1&&h.SC?.[3]===4,{drawn:drawn(h),cached:h.SC?.[3]});
 h.instanceMatrix.array.fill(0,0,16);h.instanceMatrix.needsUpdate=true;h.cull(eye);
 check('hidden instance is skipped, its cached length left alone',drawn(h)===0&&h.SC?.[3]===4,{drawn:drawn(h),cached:h.SC?.[3]});
 h.setMatrixAt(0,scale(4,D));h.cull(eye);h.cull(eye);
 check('instance returns after the matrix is written again',drawn(h)===1&&h.SC?.[3]===4,{drawn:drawn(h),cached:h.SC?.[3]});
}
const passed=rows.filter(r=>r.pass).length;
console.log(JSON.stringify({passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.equal(passed,rows.length);
