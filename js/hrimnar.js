// Hrimnar · ground rig in bind space, +Y up and +Z through the tusks.
import * as T from 'three';
import {clamp, lerp, noise3, rng} from './util.js';

const TAU=Math.PI*2, ice=0x65cafa, snow=0xe1faff, abyss=0x12304a, blue=0x1a608e;
const bronze=0xbc8751, pearl=0xe6cf9d, ink=0x101c27;
const sides=f=>{for(const s of [1,-1])f(s,s===1?'L':'R')};
const v=p=>new T.Vector3(...p);

export function install(PLANS,FORMS){
  const j={...PLANS.titan.j,
    hips:[0,29,0], spine:[0,37,.5], chest:[0,46,1], neck:[0,54.5,5],
    head:[0,61,10], jaw:[0,59,12], armL:[11.5,50,3],foreL:[15.8,39,5.7],
    handL:[17,29.8,12.4],legL:[6.7,28,0],shinL:[9,16.3,3],footL:[9,4.5,-1],
    t0:[0,26,-6],t1:[0,23,-11],t2:[0,20,-15],t3:[0,17.4,-19],t4:[0,15.5,-23],t5:[0,14,-27],t6:[0,13,-31]
  };
  for(const k of ['arm','fore','hand','leg','shin','foot']){
    const [x,y,z]=j[k+'L']; j[k+'R']=[-x,y,z];
  }
  PLANS.hrimnar={...PLANS.titan, j, name:'Hrimnar',role:'Glacier colossus',
    blurb:'A mountain bear with mammoth tusks. Breaks a guard with its forepaws and fires a glacial beam between its tusks.',
    col:0x5adbff,rage:0xd6ffec,h:70,rad:12.3,fly:false,hp:1470,speed:25,run:46,melee:1.42,
    emit:['head',0,-2.45,11.6],stride:.57,knee:.78,
    // Short tapering caudal counterweight, high trapezius and a barrel rib cage.
    k:.72,h1:.36,h2:.128,
    p:[
      ['hips',0,28.4,-1,0,33,0,9.55,9.25],
      ['spine',0,32,0,0,42,1,9.2,10.2],['spine',0,34.9,4,0,41.5,4.8,6.87,7.12],
      ['spine',5.5,35,-3,7.8,44,-2,3.88,5.25,1],
      ['chest',0,43,1,0,51,1,10.2,10.35],
      ['chest',3.15,46.4,8.39,8.65,49,6.4,4.52,4.27,1],
      ['chest',6.83,44.3,-3.62,8.3,50.7,-1.6,4.8,5.69,1],
      ['chest',3.2,54.8,-1.32,11.7,52.75,2.27,5.76,4.74,1],
      ['neck',0,52.7,1,0,59.7,6.1,8.83,6.51],
      ['neck',4.78,53.8,4.32,4.6,59.76,8.23,3.53,3.08,1],
      ['armL',12.8,50,3.16,15.3,44.15,4.26,6.15,4.64],
      ['armL',14.26,47.34,6.16,15.67,40.7,8.14,3.47,3.17],
      ['armL',14.1,47.08,.66,16.1,39.34,3.99,4.09,3.13],
      ['foreL',15.86,40.7,5.46,17.15,35.9,8.05,4.19,5.13],
      ['foreL',17.15,35.9,8.05,17.08,29.78,12.3,5.13,3.42],
      ['foreL',18.89,38.4,6.35,19.2,32.47,10.42,2.83,2.27],
      ['handL',17.08,30.3,12.3,17.08,28.25,13.62,3.16,3.17],
      ['legL',6.44,28.86,-1.47,9.31,21,2.1,7.66,5.88],
      ['legL',8.33,25.22,4.65,9,18.1,5.72,5.01,3.7],
      ['legL',10.64,25,-4,9.59,16.5,-.43,4.59,3.55],
      ['shinL',9,17.4,4.45,9,15.44,4.65,3.75,3.28],
      ['shinL',9,16.2,2.8,9,6.52,-.38,4.49,3.54],
      ['shinL',9.6,14.2,-.84,9.37,8.1,-2.38,3.99,3.15],
      ['footL',9,4.72,-1.4,9,3.52,5.31,4.43,3.7],
      ...[0,1,2,3].map(i=>['footL',5.45+i*2.4,2.57,4.07,5.1+i*2.6,2,9.83-Math.abs(i-1.5)*1.05,2.06,1.86]),
      ...[0,1,2,3,4,5,6].map(i=>['t'+i,...j['t'+i],...(j['t'+(i+1)]||[0,12.5,-35]),[6.7,5.7,4.3,3.6,3,2.6,2.2][i],[5.7,4.3,3.6,3,2.6,2.2,1.72][i]])
    ],
    hn:[
      ['handL',17,30.2,12,17.1,27.46,14.21,3.06,3.37],
      ...[0,1,2,3].flatMap(i=>{
        const x=13.82+i*2.18,d=Math.abs(i-1.5);
        return [['handL',x,28.35,14.51-d*.74,x,25.54,16.53-d*.84,1.34,1.25],
        ['handL',x,25.54,16.53-d*.84,x,23.64+d*.43,16.52-d*.78,1.25,1.07]];
      }),
      ['handL',14.51,28.31,12.48,12.69,26.58,13.61,1.53,1.31],
      ['handL',12.69,26.58,13.61,12.69,25.6,14.78,1.31,1.08]
    ],
    hd:[
      ['head',0,61.42,7.37,0,62.27,12.24,6.47,5.94],
      ['head',3.55,61.2,9.32,4.4,60.69,13.25,3.46,2.42,1],
      ['head',2.1,64.77,13.4,4.3,64.58,13.57,1.95,1.66,1],
      ['head',0,62.35,13.75,0,61.73,19.18,3.45,2.31],
      ['head',1.45,60.98,15.1,1.5,60.63,19.56,2.44,1.94,1],
      ['head',3.81,60.72,14.43,4.63,59.77,16.69,1.83,1.52,1],
      ['head',5.16,63.64,8.26,6.93,65.04,8.78,1.64,1.89,1]
    ],
    cv:[[2.46,63.36,16.09,4.93,63.42,15.33,1.11,1.08,1],[6.87,65.3,10.21,7.33,65.24,10.62,1.14,.97,1]],
    jw:[
      ['jaw',0,57.81,11.59,0,56.59,17.95,3.64,1.98],
      ['jaw',2.33,57.58,11.8,1.48,56.84,18.82,2.33,1.15,1],
      ['jaw',0,56.82,17.61,0,56.72,19.51,1.85,1.69]
    ],
    skin(x,y,z,n){
      const u=Math.abs(x), t=noise3(u*.31,y*.125,z*.32), streak=noise3(u*1.13,y*.15,z*.8);
      const r=.55+.49*t+.18*streak+.1*n.y;
      const muzzle=clamp((z-15.3)*.41)*clamp((y-55)*.27)*clamp(4.4-u);
      const mantle=clamp((y-45)*.094)*clamp(.65+n.y)*clamp((14-z)*.19);
      const snowline=clamp(mantle*.84+muzzle*.9);
      return [lerp(.043,.62,snowline)*r,lerp(.078,.76,snowline)*r,lerp(.117,.83,snowline)*r];
    },
    shell:blue,trim:0x96d5ed,horn:pearl,shellM:.39,scutes:0,amp:.108,bump:.19,
    skinTex:'hide',skinScale:.094,skinC:.46,skinN:.61,rough:.71,relief:.064,crack:.18,
    extra(a){dress(a,0)}
  };
  FORMS.hrimnar=[
    {name:'Hrimnar',sc:1,mul:1,col:0x5adbff,skin:[1,1,1],ck:0},
    {name:'Hrimnar, Rimehide',sc:1.11,mul:1.35,hp:1.25,col:0x63c4ff,skin:[.89,1.12,1.27],ck:.65,add(a){dress(a,1)}},
    {name:'Hrimnar, Icebreaker',sc:1.24,mul:1.8,hp:1.55,col:0x52ffe1,skin:[.92,1.31,1.31],ck:1.32,add(a){dress(a,2)}},
    {name:'Hrimnar, Winter Sovereign',sc:1.39,mul:2.4,hp:2,col:0xd6faff,skin:[1.32,1.52,1.66],ck:2.45,add(a){dress(a,3)}}
  ];
}


// Sectioned sweeps share the native growth roots. Each section carries occlusion,
// rim weight, distance along the shaft, material and linear colour.
function dress(a,stage){
  function sweep(b,path,r,c0,c1,o={}){
    const P=[],I=[],K=[],G=[],curve=new T.CatmullRomCurve3(path.map(v));
    const U=v(o.axis||[0,0,1]), C=new T.Color(c0), D=new T.Color(c1);
    const n=o.n||10, m=o.m||8, flat=o.flat??1, mat=o.mat??1;
    for(let i=0;i<=n;i++){
      const t=i/n, p=curve.getPoint(t), N=curve.getTangent(t);
      if(Math.abs(N.dot(U))>.998)U.set(...(Math.abs(N.x)>.85?[0,1,0]:[1,0,0]));
      U.addScaledVector(N,-U.dot(N)).normalize();
      const W=new T.Vector3().crossVectors(N,U);
      const R=(typeof r==='function'?r(t):r)*Math.max(.023, o.taper?Math.pow(1-t,o.taper):1);
      const color=C.clone().lerp(D,t*t*(3-2*t));
      for(let j=0;j<m;j++){
        const f=TAU*j/m, h=Math.cos(f), d=Math.sin(f);
        const bevel=(j%2?1:.87),k=R*(o.flute?bevel:1);
        const point=p.clone().addScaledVector(U,k*flat*h).addScaledVector(W,k*d);
        P.push(...point);
        const glint=o.flute?bevel:1,bright=.76+.22*h+.12*Math.cos(f*3),shade=bright*glint;
        K.push([.62+.22*t+.16*h, mat===4?.08:.31+.39*Math.abs(d),t,mat,[color.r*shade,color.g*shade,color.b*shade]]);
        G.push((o.glow||0)*(.23+.77*t)*(.86+.14*h));
        if(i<n){const x=i*m+j,y=i*m+(j+1)%m;I.push(x,y,x+m,y,y+m,x+m);}
      }
    }
    for(let j=1;j<m-1;j++){const e=m*n;I.push(0,j+1,j,e,e+j,e+j+1)}
    a.castPart(b,P,I,G,K,o.root||path[0]);
  }
  function bulb(b,p,r,c,mat=4,roll=0){
    const g=new T.SphereGeometry(1,20,12).scale(...r).rotateZ(roll).translate(...p);
    const P=[],I=[],G=[],K=[],C=new T.Color(c),map=new Map();
    for(const i of g.index.array){
      const j=i<21?0:i>=252?252:i%21===20?i-20:i;
      if(!map.has(j)){
        map.set(j,P.length/3); P.push(...new T.Vector3().fromBufferAttribute(g.attributes.position,j));
        const h=.5+.5*g.attributes.normal.getY(j);G.push(0);K.push([.53+.47*h,.11,h,mat,[C.r,C.g,C.b]]);
      }
      I.push(map.get(j));
    }
    a.castPart(b,P,I,G,K,p);
    g.dispose();
  }
  // Broad terminal facets and a white edge, cut from a six-sided column.
  function crystal(b,start,end,r,opt={}){
    const d=v(end).sub(v(start)),U=v([0,0,1]),N=d.clone().normalize();
    if(Math.abs(N.z)>.91)U.set(0,1,0);
    U.addScaledVector(N,-N.dot(U)).normalize();
    const W=new T.Vector3().crossVectors(N,U), m=6, P=[],I=[],K=[],G=[];
    const C=[opt.base||abyss,opt.middle||blue,opt.mid||0x337eb1,opt.top||ice,snow].map(q=>new T.Color(q));
    const samples=[0,.13,.64,.78,1],widths=[.77,1,.85,.79,.016];
    const cut=(i,j)=>{
      const f=TAU*j/m+(opt.angle||0), h=Math.cos(f), k=Math.sin(f);
      const t=samples[i]+(i===3?.093*k:0), w=widths[i]*r;
      const p=v(start).addScaledVector(d,t).addScaledVector(U,w*h*(opt.flat||.72)).addScaledVector(W,w*k+(opt.bend||0)*t*t);
      const l=(i===3?1:.43)*(.49+.51*t);
      P.push(...p); G.push((opt.glow??.42)*l);
      const shade=.84+.15*h+.16*Math.cos(f*2+.33);
      K.push([.6+.36*t,i===3?.9:.28,t,1,C[i].toArray().map(q=>q*shade)]);
    };
    // Split each side so the engine's averaged normals keep the cleaved edges.
    for(let j=0;j<m;j++){
      const u=P.length/3;
      for(let i=0;i<5;i++){
        cut(i,j);cut(i,j+1);
        const x=u+2*i; if(i<4)I.push(x,x+1,x+2,x+1,x+3,x+2);
      }
    }
    for(let j=1;j<m-1;j++)I.push(0,(j+1)*10,j*10,8,j*10+8,(j+1)*10+8);
    a.castPart(b,P,I,G,K,start);
  }
  const r=rng(4043+stage);
  function tuft(b,p,d,w,base,tip){
    const x=v(p),z=v(d),q=x.clone().addScaledVector(z,.44); q.y+=.43; q.z+=.41;
    sweep(b,[p,q.toArray(),x.add(z).toArray()],t=>w*(.64+1.7*t),base,tip,{n:7,m:8,mat:4,flat:.49,taper:1.18,flute:true});
  }
  const plate=(b,p,n,w,h,o={})=>a.plate(b,p,n,o.up||[0,1,0],w,h,{sh:'shield',t:.48,bulge:.26,keel:.72,trim:.7,tip:.47,line:.21,...o});
  if(stage===0){
    // A split upper lip and dark rhinarium sit above the jaw's actual beam origin.
    bulb('head',[0,62.13,20.88],[2.29,1.27,1.22],0x15202c);
    sweep('head',[[0,61.86,21.83],[0,60.79,21.49],[0,59.22,20.72]],.135,ink,ink,{mat:4});
    sweep('jaw',[[0,58.4,11.71],[0,58.43,15.3],[0,58.37,18.38],[0,58.19,19.82]],t=>1.49-.71*t,0x4a2733,0x56263c,{axis:[0,1,0],flat:.25,mat:4,m:14});
    sweep('head',[[0,59.1,13.25],[0,59.19,16.31],[0,59.23,18.92],[0,59.18,20.49]],t=>2.97-.84*t,0x271421,0x201627,{axis:[0,1,0],flat:.4,mat:4,m:18});
    // A narrow arctic crest leaves the round ears visible on either side.
    plate('head',[0,66.14,15.1],[0,.47,1],2.19,2.63,{up:[0,1,-.47],keel:.92,col:abyss,trim:1});
    crystal('head',[0,64.55,17.23],[0,69.92,13.91],.84,{glow:.9});
    for(let i=-4;i<=4;i++){
      const t=Math.abs(i)/4;
      tuft('jaw',[i*.54,56.72,20.61-t],[i*.22,-6.56+3.2*t,-1.09+t],1.13,0x3a5569,0xd6f0ed);
    }
    sides((s,q)=>{
      const mirror=path=>path.map(([x,y,z])=>[s*x,y,z]);
      bulb('head',[s*1.12,62.23,21.89],[.57,.34,.23],0x060c11,4,s*.39);
      bulb('head',[s*6.85,65.16,9.76],[1.17,1.19,.24],0x29364a,4,s*.3);
      bulb('head',[s*3.71,63.34,15.51],[1.73,.94,.64],0x0c1826,4,s*.22);
      a.eye('head',[s*3.65,63.34,15.94],.77,[s*.32,.03,1],1,[1.52,.69,.65,s*.26]);
      sweep('head',mirror([[1.61,64.19,16.29],[2.83,64.11,16.63],[4.38,64.49,15.78],[5.92,65.29,13.65],[6.1,65.18,11.47]]),t=>.21+.55*Math.sin(t*Math.PI),abyss,blue,{n:24,m:12,flute:true});
      sweep('head',mirror([[1.84,64.57,16.45],[3.59,64.66,16.62],[5.15,65.29,15.06],[6.1,65.38,12.84]]),.183,0x8fbbc9,snow,{n:16,m:8});
      sweep('head',mirror([[2.07,62.59,16.21],[3.45,62.58,16.01],[5.29,62.95,15.48],[6.37,63.64,13.76]]),.223,ink,0x5a879a,{mat:4,n:16});
      sweep('head',mirror([[0,59.79,20.99],[1.83,59.56,20.61],[2.99,59.18,18.89],[3.64,58.62,15.56]]),.31,ink,ink,{mat:4,n:18});
      sweep('jaw',mirror([[0,58.31,20.48],[1.51,58.21,19.78],[2.39,58.26,18.28],[3.1,58.22,15.55]]),.34,0x263444,ink,{mat:4,n:16});
      sweep('head',mirror([[1.95,59.85,20.31],[2.09,59.51,20.38],[2.16,58.41,20.18],[2.14,57.67,19.81]]),.39,0xcfb58b,0xffefd2,{mat:3,n:13,m:12,taper:.63});
      for(let h=0;h<5;h++){
        a.tooth('head',[s*(2.61-.14*h),59.44,15.12+h],[-.1*s,-1,.03],h===3?1.43:1.04);
        a.tooth('jaw',[s*(2.51-.16*h),57.69,15.25+h],[.15*s,1,.11],h===1?1.38:.73);
      }
      // Mammoth ivory has growth bands and a dark root beneath a chased collar.
      const path=mirror([[3.47,61.14,15.33],[4.76,59.54,17.13],[6.21,56.59,19.63],
         [8.15,54.87,23.24],[10.13,55.36,27.31],[10.65,58.52,30.01],
         [9.13,62.53,30.51],[6.99,65.52,28.37]]);
      const arc=new T.CatmullRomCurve3(path.map(v));
      const ivory=t=>.045+1.79*Math.pow(1-t,.68)*(1+.018*Math.sin(TAU*29*t));
      sweep('head',path,ivory,0xaf8962,0xffefd2,{n:98,m:20,mat:3,axis:[1,0,0]});
      for(const [t,d,c] of [[.158,.043,0x6a4c33],[.124,.009,pearl],[.188,.009,bronze],[.217,.005,bronze]]){
        const knots=[-1,-.5,0,.5,1].map(k=>arc.getPoint(t+k*d).toArray());
        sweep('head',knots,u=>ivory(t+d*(u*2-1))+.16+.07*Math.sin(u*Math.PI),c,c,{n:6,m:20,mat:2,axis:[1,0,0]});
      }
      // Fur falls in three distinct curtains over ears, neckline and collar.
      for(let i=0;i<8;i++){
        const t=i/7;
        tuft('head',[s*(5.18+.62*t),64.05-5.23*t,12.75-1.41*t],[s*(3.74-1.75*t),-3.31-4.17*t,-2.9+r.range(-1,1)],1.51,0x547589,0xb0d6e7);
        tuft('neck',[s*(4.82+1.54*t),58.33-3.54*t,9.01-5.32*t],[s*(5.7+r.range(-.91,.91)),-5.55+2*t,-2.63],1.63,0x42627e,0xbbd7df);
        tuft('chest',[s*(1.4+1.42*i),52.1+.44*i,10.65-.74*i],[s*(1.27+1.42*t),-6.21+2.7*t,3.65-1.2*t],1.96,0x809cae,0xedfcfc);
      }
      // Basal antler, two short tines and a deep-blue overhang on each cheek.
      sweep('head',mirror([[3.06,65.18,9.28],[5.92,67.91,8.31],[9.38,68.72,6.58],[12.16,70.56,5.24],[13.24,74,6.11]]),
        1.67,abyss,ice,{n:23,m:12,taper:.6,flute:true,glow:.43});
      crystal('head',[s*6.35,67.77,7.97],[s*7.14,73.56,9.15],.98);
      crystal('head',[s*9.38,68.39,6.88],[s*10.57,71.55,9.36],.76);
      plate('head',[s*6.3,61.42,12.89],[s*.87,0,.54],2.23,2.51,{col:blue,trim:.54,keel:.62});
      // A broken line of cobalt armour follows the larger deltoid and forepaw bones.
      plate('arm'+q,[s*16.3,53,3.4],[s*.77,.79,.13],5.72,4.74,{up:[-s*.74,.76,0],col:blue,trim:1,t:.81,keel:1.22});
      plate('arm'+q,[s*18.18,48.41,3.89],[s,0,.12],4.87,3.55,{col:abyss,trim:.67});
      plate('chest',[s*6.79,46.55,12.02],[s*.32,0,1],3.37,3.38,{col:0x24557b,trim:1,up:[s*.37,1,0]});
      plate('chest',[s*5.21,48.09,-8.41],[s*.21,.14,-1],5.18,5.1,{col:0x244b67,keel:1.05});
      for(let i=0;i<2;i++) {
        const y=54.64-.66*i;
        sweep('arm'+q,mirror([[12.91,y-.87,7.07],[14.46,y+1.13,7.49],[16.87,y+.84,5.81],[18.77,y-.46,2.12],[17.96,y-1.89,-.23]]),
          t=>.1+.24*Math.sin(Math.PI*t),i===0?pearl:0x4c89af,i===0?bronze:ice,{n:22,m:8,mat:i===0?2:1,glow:.33});
      }
      // A split channel in each brass cuff and a white keratin ridge over each knuckle.
      for(let i=0;i<2;i++) {
        const y=36.19-1.38*i;
        sweep('fore'+q,mirror([[17.26,y+1.53,12.21],[20.77,y+.72,12.37],[22.81,y-.1,10.42],[22.44,y-1.23,7.11],[20.98,y-1.83,5.43]]),
          t=>.08+.17*Math.sin(t*Math.PI),bronze,pearl,{mat:2,n:24,m:8});
      }
      for(let i=0;i<4;i++){
        const x=13.82+i*2.18,d=Math.abs(i-1.5);
        sweep('hand'+q,mirror([[x,27.8,15.95-d*.84],[x,26.07,17.48-d*.84],[x,24.75,17.44-d*.78],[x,23.66+d*.41,17.14-d*.78]]),
          t=>.32+.22*Math.sin(t*Math.PI),0x1c3e56,0x83c9e7,{n:10,m:8,mat:3,taper:.47});
      }
      plate('fore'+q,[s*20.92,36.4,8.61],[s,.28,.1],4.28,5.49,{up:[0,.86,-.66],t:.71,col:blue,trim:1,keel:1.31});
      plate('hand'+q,[s*17.05,29.32,16.56],[0,.52,1],3.44,2.74,{up:[0,.91,-.39],col:abyss});
      plate('leg'+q,[s*13.85,24.74,3.58],[s*.88,.09,.47],4.94,5.78,{col:abyss,trim:.57});
      plate('shin'+q,[s*9.65,15.39,8.14],[s*.18,.23,1],3.65,3.18,{col:blue});
      plate('shin'+q,[s*9.53,10.14,4],[s*.1,.25,1],3.11,3.78,{col:abyss,up:[0,1,.26]});
      for(let i=0;i<4;i++){
        const d=Math.abs(i-1.5);
        a.claw('foot'+q,[s*(5.1+i*2.6),2.07,10.37-d*1.05],[s*(i-1.5)*.086,.1,1],3.32,1.01,0x5a6b75);
        a.claw('hand'+q,[s*(13.82+i*2.18),23.86+d*.43,16.76-d*.78],[s*(i-1.5)*.069,-.84,.48],3.33,.91,0x677c86);
        tuft('leg'+q,[s*(12.7+i*.39),27.82-i*1.86,-3.07],[s*1.84,-4.5,-2.35],1.77,0x223b53,0x7794a6);
      }
      a.claw('hand'+q,[s*12.69,25.6,14.78],[-s*.14,-.55,.55],2.1,.77,0x82919b);
      for(let i=0;i<4;i++)plate('spine',[s*(3.7-.18*i),43.58-i*3.36,11.93-i*.49],[s*.31,.07,1],3.21-i*.14,1.97,{col:i%2?abyss:0x204562,keel:.42,t:.33,line:.1});
      for(let i=0;i<7;i++)tuft('chest',[s*(2.19+1.49*i),55.65-i*.68,-6.41+i*.31],[s*(2.1+i*.34),-5.27-i*.26,-4.81],2.23,0x7f9eaf,0xe9fdff);
      for(let i=0;i<7;i++)tuft('neck',[s*(.34+1.13*i),58.83-i*.56,-.24-i*.49],[s*(.71+.23*i),-4.67-i*.16,-8.56],1.77,0x99b7c9,snow);
    });
    plate('chest',[0,47.81,13],[0,0,1],3.74,4.32,{col:abyss,t:.74,trim:1,keel:.94});
    crystal('chest',[0,44.67,13.06],[0,51.85,14.79],1.36,{glow:1.12});
    for(let i=0;i<6;i++)plate('t'+i,[0,[29,25,21,18.9,17.2,15.4][i],-10-i*4.16],[0,.92,-.46],4.38-i*.51,2.51,{up:[0,.45,1],col:i%2?abyss:blue,keel:.88});
    crystal('t6',[0,12.84,-32],[0,12.42,-41.85],2.22);
  }


  if(stage===1){
    // Rimehide. A broken sheet of blue ice spills from a broad shoulder shelf.
    sides((s,q)=>{
      const arm='arm'+q,fore='fore'+q;
      for(let i=0;i<4;i++){
        const x=11.4+1.83*i,y=54.16-.94*i;
        crystal(arm,[s*x,y,2.04],[s*(x+3.55+1.13*i),y+9.21-1.24*i,-1.14-i*.48],2.71-i*.21,{angle:.3,glow:.63,flat:1.1});
        crystal(arm,[s*x,y-.7,5.44],[s*(x+4.24+i*.94),y+6.63-i*.97,5.55-i*.06],1.71-i*.12,{glow:.32,middle:0x206caa});
      }
      for(let i=0;i<4;i++){
        const y=35.36-i*3.42;
        plate(i===0?'spine':'hips',[s*5.52,y,-7.58],[s*.52,.21,-1],3.02-i*.16,2.48,{col:i%2?abyss:blue,keel:.61,trim:.54});
      }
      // Two overlapping gauntlet scales with an arcing, ice-edged guard.
      plate(fore,[s*18.14,37.16,11.74],[s*.16,.38,1],3.23,3.42,{col:0x28699d,trim:1,up:[0,.86,-.44]});
      plate(fore,[s*18.63,31.87,14.03],[s*.48,.44,1],3.04,2.37,{col:abyss,trim:1});
      sweep(fore,[[s*20.2,31.73,11.75],[s*23.45,35.74,9.1],[s*24.04,40.75,3.16],[s*23.32,44.41,-2.76]],
        t=>1.18+1.41*Math.sin(t*Math.PI),blue,snow,{n:17,m:10,glow:.56,taper:.58,flat:.76,flute:true});
      for(let i=0;i<3;i++){
        crystal(fore,[s*20.53,34.3+i*1.56,8.89-i*1.5],[s*(25.76-i*.33),37.4+i*1.8,4.12-i*2.42],1.48);
        crystal('shin'+q,[s*12.1,11.16+i*1.85,1.3+i*.5],[s*(14.13+i*.69),14.81+i*2.06,-1.96],1.36);
      }
      // Paired ventral sabres diverge from the gumline and preserve the beam corridor.
      sweep('head',[[s*4.7,59.96,14.41],[s*6.36,57.35,17.24],[s*9.56,55.8,18.92],[s*13.49,57.4,20.14],[s*14.61,60.27,19.12]],
        1.03,0xa8cfe2,snow,{n:30,m:12,mat:3,taper:.71,glow:.27});
      for(let i=0;i<4;i++){
        const y=42.81-3.68*i;
        plate(i===3?'hips':'spine',[s*(7.88-i*.49),y,7.12],[s*.81,0,.58],3.34-i*.21,2.11,
         {col:i%2?0x1b537d:abyss,keel:.62,line:.34,up:[-.33*s,1,0]});
      }
      // Broken chamfered guard on the outer thigh.
      plate('leg'+q,[s*10.07,24.24,8.02],[s*.35,.18,1],3.49,4.12,{col:0x27618d,keel:1.22,trim:1});
    });
  }
  if(stage===2){
    // Icebreaker. A forked rack opens over the ears. Each tine is anchored to the
    // previous stage so the in-game growth shader unfolds the silhouette in place.
    sides((s,q)=>{
      const p=[[s*8.69,68.48,6.79],[s*13.21,70.44,5.88],[s*17.43,71.71,4.79],
        [s*21.87,74.82,2.98],[s*23.64,79.31,2.73],[s*22.34,84.48,4.11]];
      sweep('head',p,t=>1.46+1.48*Math.sin(t*Math.PI),0x133856,0xc3edf8,{n:39,m:16,flat:.68,taper:.79,flute:true,glow:.63});
      sweep('head',p.map(([x,y,z],i)=>[x,y+.18,z+(1-i/5)*1.48]),.32,0x5ccaff,snow,{n:34,m:8,glow:1.41,taper:.51});
      for(const [x,y,z,X,Y,Z,w] of [[13,70.51,5.82,11.11,79.1,4.55,1.17],
          [15.68,71.07,5.23,16.32,81.72,7.31,1.56],[18.8,72.42,4.37,20.56,77.96,7.78,.99],
          [20.93,74.07,3.82,27.48,80.04,.63,1.12],[23.45,78.6,2.97,25.48,84.41,1.33,.72]]){
        crystal('head',[s*x,y,z],[s*X,Y,Z],w,{angle:.52,glow:.83});
      }
      for(let i=0;i<5;i++) {
        const x=14.66+i*1.41;
        crystal('head',[s*x,70.45+i*.71,5.61-i*.57],[s*x,67.04+.65*i+(i%2)*1.99,5.7-i*.56],.51,{base:ice,middle:0xbdefed,glow:.52});
      }
      // Eroded dorsal basalt thrusts through the shoulder armour in a widening fan.
      for(let i=0;i<5;i++){
        const B=i<3?'chest':'spine',y=53.28-3.79*i,z=-4.41-i*.58;
        crystal(B,[s*5.16,y,z],[s*(9.61+1.82*i),y+12.41-1.7*i,z-9.97],3.46-i*.29,{glow:.41,middle:0x245074});
        crystal(B,[s*8.68,y,z+.54],[s*(13.31+1.64*i),y+8.51-1.76*i,z-7.83],2.16-i*.12,{angle:.53,glow:.53});
      }
      for(let i=0;i<5;i++){
        const b='t'+i, y=26.6-i*3.04, z=-9-i*4.2;
        crystal(b,[s*(2.75-.31*i),y,z],[s*(5.36-.35*i),y+7.62-1.16*i,z-6.1],2.16-i*.21,{glow:.46});
      }
      // Short split elbow shields and interlocking ice knuckles.
      plate('arm'+q,[s*15.8,44.83,9.11],[s*.38,.02,1],3.66,3.78,{col:0x18384d,keel:.95,trim:1,line:.47});
      plate('leg'+q,[s*13.42,19.61,3.37],[s*.97,.08,.21],3.46,3.16,{col:blue,t:.67,trim:.54});
      for(let i=0;i<4;i++){
        const x=13.98+i*2.08;
        crystal('hand'+q,[s*x,27.97,15.19],[s*x,22.81+Math.abs(1.5-i)*.44,19.21-Math.abs(1.5-i)*.53],.99,{glow:.61});
      }
    });
    // A glacial maul terminates the flexible tail.
    for(let i=0;i<7;i++){
      const t=i*TAU/7;
      crystal('t6',[0,12.63,-33.01],[6.52*Math.cos(t),12.91+6.52*Math.sin(t),-40.19],1.88,{glow:.82});
    }
  }
  if(stage===3){
    // Winter Sovereign. Parallel blue-black columns surround a luminous inner arch.
    // Fan stays on the chest so the jaw, rack and head never control the mantle.
    sides((s,q)=>{
      for(let i=0;i<7;i++) {
        const t=i/6,x=6.47+t*4.11,y=52.32-7.13*t;
        const X=8.53+31.83*t, Y=92.34-39.21*Math.pow(t,1.44), Z=-17.62-4.84*t;
        crystal('chest',[s*x,y,-4.59],[s*X,Y,Z],4.45-.64*t,{base:0x0e243c,middle:0x154366,mid:0x276c92,top:0x9cdde9,glow:.88,angle:i%2?.35:0});
        crystal('chest',[s*x,y,-3.97],[s*(X-1.96),Y-3.61,Z+4.83],1.97,{base:0x12304a,middle:0x1a7b96,mid:0x4fd8cd,top:0xcdfdff,glow:1.32});
        crystal('chest',[s*x,y,-5.27],[s*(X+1.62),Y-3.91,Z-4.81],2.63,{base:abyss,middle:0x163c5f,mid:0x26709c,top:0xb6f5fc,glow:.8});
        const arc=[[s*x,y,-4.59],[s*(x*.47+X*.53),y*.47+Y*.53,Z*.64],[s*(X-1.73),Y-5.33,Z+4.35],[s*(X-1.96),Y-3.61,Z+4.83]];
        sweep('chest',arc,.23,0x73e1fc,snow,{n:18,m:6,taper:.63,mat:5,glow:1.64});
      }
      // Chased ivory framing around the face, with bright tips above the brow.
      const diadem=[[s*1.02,66.61,15.5],[s*3.71,68.61,13.16],[s*5.64,71.17,10.46],[s*4.03,77.52,9.61]];
      sweep('head',diadem,1.18,bronze,pearl,{mat:2,n:19,m:12,taper:.65,glow:.28});
      crystal('head',[s*3.2,67.91,13.21],[s*2.41,75.62,11.17],.89,{glow:.98});
      // Ice mantle clasps and forked shin guards.
      for(let i=0;i<3;i++){
        const x=5.66+i*2.47,y=48.63+.84*i,z=12.54-i*1.28;
        sweep('chest',[[s*x,y,z],[s*(x+1.83),y+.21,z+1.75],[s*(x+3.81),y+2.1,z+.6],[s*(x+5.26),y+5.37,z-1]],
          .56,0xab814b,pearl,{mat:2,n:17,m:9,taper:.44,glow:.36});
        crystal('shin'+q,[s*(8.12+i*1.46),11.43,4.31],[s*(8.06+i*2.37),19.36+1.2*i,8.55-i*.64],1.06,{glow:.72});
      }
      for(let i=0;i<5;i++){
        const y=35.33-i*2.18;
        crystal('hips',[s*(6.61-i*.34),y-1.1,3.24],[s*(17.82-i*.42),y-4.51,-6.39-i*.53],2.49-i*.12,{angle:.22,glow:.4});
      }
      // White shag spilling from the greaves and the base of each forearm blade.
      for(let i=0;i<6;i++){
        const x=6.04+i*1.26;
        tuft('shin'+q,[s*x,10.31,2.73],[s*(i-2.5)*.41,-4.61+r.range(-.82,.74),3.73],1.26,0x6898ae,snow);
        tuft('fore'+q,[s*(17.84+.68*i),37.01,7.52-i*1.27],[s*2.01,-7.71+r.range(-1.31,.78),1.78],1.69,0x467c98,snow);
      }
    });
    crystal('head',[0,66.71,14.36],[0,80.12,11.43],1.63,{base:blue,middle:0x5ad6db,mid:0xa3eff0,glow:1.18});
    crystal('chest',[0,52.45,-5.84],[0,94.83,-17.29],4.46,{middle:0x0a4262,mid:0x156582,top:0xbaecf1,glow:.73});
    for(let i=0;i<6;i++){
      const y=52.9-i*4.47;
      plate(i<3?'chest':'spine',[0,y,-9.35],[0,.03,-1],4.38-.31*i,3.29,{col:i%2?abyss:blue,trim:1,t:.76,keel:.84,line:.35});
    }
  }
}
