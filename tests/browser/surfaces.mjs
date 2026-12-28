// Run the game with both fetch and Image.decode blocked on one actual map.
// Read back the WebGL layers to catch accidental reallocation or CPU-only fixes.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

let blocked='concrete_d.jpg';
const requests=[];
await session(async page=>{
  const sample=async()=>page.evaluate(async()=>{
    const {U}=await import('./js/util.js'),{LAYERS}=await import('./js/surfaces.js');
    const T=await import('three');
    const r=__game.renderer, gl=r.getContext(), C=U.tC.value, D=U.tD.value;
    const GPU=t=>r.properties.get(t).__webglTexture;
    const refs=[C,D,GPU(C),GPU(D),U.tLeaf.value];
    const first=window.surfaceRefs??=refs;
    const f=gl.createFramebuffer(),prev=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,f);
    const pixel=(t,l,x,y)=>{
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,GPU(t),0,l);
      if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
        throw Error('Incomplete array readback');
      const data=new Uint8Array(4);
      gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return Array.from(data);
    };
    try {
      const maps={};
      for(const name of ['concrete','brick','hide','nat','rock']){
        const i=LAYERS.indexOf(name);
        maps[name]=[3,21,45,88].map(x=>[...pixel(C,i,x,1+x),...pixel(D,i,x,1+x)]);
      }
      return {maps,stable:refs.every((v,i)=>v&&v===first[i]),width:C.image.width,
        released:!C.image.data&&!D.image.data,leaf:U.tLeaf.value.image.width,
        packed:C.colorSpace===T.SRGBColorSpace&&U.tLeaf.value.colorSpace===T.SRGBColorSpace&&
          D.colorSpace===T.NoColorSpace};
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,prev);
      gl.deleteFramebuffer(f);
    }
  });
  const varied=rows=>new Set(rows.map(x=>x.join(','))).size>1;
  const before=await sample();
  assert(before.stable&&before.width>88&&before.released&&before.packed&&before.leaf>1);
  for(const texel of before.maps.concrete)assert.deepEqual(texel,[128,128,128,192,128,128,255,255]);
  for(const layer of ['brick','hide','nat','rock'])assert(varied(before.maps[layer]),layer);
  const interrupted=requests.filter(f=>f===blocked).length;
  assert(interrupted>=2);
  requests.length=0;blocked=null;
  const retry=()=>page.evaluate(async()=>{
    const {loadSurfaces}=await import('./js/surfaces.js');
    await Promise.all([loadSurfaces(512),loadSurfaces(512)]);
  });
  await retry();
  const after=await sample();
  assert(after.stable&&after.released&&after.packed&&varied(after.maps.concrete));
  for(const layer of ['brick','hide','nat','rock'])assert.deepEqual(after.maps[layer],before.maps[layer]);
  await retry();
  assert.deepEqual(requests,['concrete_d.jpg']);
  const recovery=requests.splice(0);

  // A failed natural layer is independent too. The other slot stays resident.
  const snow=()=>page.evaluate(async()=>{
    const {setNature}=await import('./js/surfaces.js');
    await setNature(__game.renderer,'snow','rock');
  });
  blocked='snow_c.jpg';
  await snow();
  assert(requests.includes(blocked));
  requests.length=0;blocked=null;
  await snow();await snow();
  const nature=await sample();
  assert(nature.stable&&varied(nature.maps.nat));
  assert.notDeepEqual(nature.maps.nat,after.maps.nat);
  assert.deepEqual(nature.maps.brick,after.maps.brick);
  assert.deepEqual(requests,['snow_c.jpg']);
  console.log(JSON.stringify({interrupted,recovery,terrain:requests,width:after.width,leaf:after.leaf,
    concrete:[before.maps.concrete[0],after.maps.concrete[0]],stable:nature.stable,packed:nature.packed}));
},{
  setup:page=>page.route('**/tex/**',route=>{
    const name=new URL(route.request().url()).pathname.split('/').pop();
    requests.push(name);
    return name===blocked?route.abort('failed'):route.fallback();
  })
});
