// The lighter fighter models must not have pinholes: no edge that was closed in the
// full model may be open, by position, in the simplified one.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
await session(async p=>{
  const rows=await p.evaluate(async()=>{
    const {simplify}=await import('./js/crowd.js'),T=await import('three');
    const open=g=>{const P=g.attributes.position,I=g.index.array,id=new Map(),e=new Map(),v=i=>{const k=[P.getX(i),P.getY(i),P.getZ(i)].map(x=>Math.round(x*1e4)).join();let n=id.get(k);if(n===undefined)id.set(k,n=id.size);return n};
      for(let i=0;i<I.length;i+=3){const t=[v(I[i]),v(I[i+1]),v(I[i+2])];for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3];if(a===b)continue;const k=Math.min(a,b)*1e6+Math.max(a,b);e.set(k,(e.get(k)||0)+1)}}
      let n=0;for(const c of e.values())if(c===1)n++;return n};
    const out=[];
    for(const [name,g] of [['horn',new T.ConeGeometry(1.2,9,24,24)],['ball',new T.SphereGeometry(6,48,32)],['ring',new T.TorusGeometry(5,.8,16,64)]]){const A=g.attributes.position.array;for(let i=0;i<A.length;i++)A[i]=Math.round(A[i]*1e3)/1e3+0; /* three.js leaves its own seam 1e-16 apart */const t=performance.now(),s=simplify(g,.5);out.push([name,open(g),open(s),s.index.count/3,Math.round(performance.now()-t)])}
    return out;
  });
  for(const [name,before,after,tris] of rows){assert.equal(before,0,name+' sample is not closed');assert.equal(after,0,name+' has open edges '+JSON.stringify(rows));assert(tris>20,name+' vanished')}
  console.log('PASS simplified models stay closed',JSON.stringify(rows));
});
