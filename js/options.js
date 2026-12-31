// Old versions share the same browser keys. Keep valid fields even if the
// roster, list of maps or shape of one of the stored fields has changed.
import { detectSync, gpuTier } from './caps.js';
const record = value=>value && typeof value==='object' && !Array.isArray(value) ? value : {};
function number(value) {
  if (typeof value==='string' && value.trim()) return Number(value);
  return typeof value==='number' ? value : NaN;
}

export function settings(raw, scores, {roster,quality,scenes,missions,cities,newSeed}) {
  const src=record(raw), knownScores=record(scores);
  const free=['random',...scenes.map(s=>s.id)], campaign=missions.map(m=>m.id);
  const places=['noon','city','harbor','desert','alien','random',...Object.keys(cities).map(k=>'city:'+k)];
  const pick=(key,options,fallback)=>options.includes(src[key]) ? src[key] : fallback;
  const slider=(key,min,max,fallback)=>{
    const n=number(src[key]);
    return Number.isFinite(n) ? Math.min(max,Math.max(min,n)) : fallback;
  };
  const diff=number(src.diff), seed=number(src.seed);
  const opt={
    body:pick('body',Object.keys(roster),'titan'), quality:pick('quality',Object.keys(quality),gpuTier(detectSync())),
    scene:pick('scene',free,'random'), place:pick('place',places,'city'), mode:pick('mode',['free','camp'],'camp'),
    mission:pick('mission',campaign,''), diff:[0,1,2].includes(diff) ? diff : 1,
    seed:Number.isInteger(seed) && seed>=0 && seed<0x7fffffff ? seed : newSeed(),
    vol:slider('vol',0,1,.8), mus:slider('mus',0,1,.7), sens:slider('sens',.3,2.5,1)
  };
  // Players from before Auto existed have a stored preset, which stays their choice.
  opt.auto=typeof src.auto==='boolean' ? src.auto : !Object.hasOwn(quality,src.quality);
  const fps=number(src.fps);
  opt.fps=[0,30,60].includes(fps) ? fps : 0;
  opt.replay=src.replay===opt.mission ? opt.mission : '';
  for(const key of ['army','god','prac','riv','inv','clean','dim']) {
    opt[key]=typeof src[key]==='boolean' ? src[key] : key==='army' || (key==='dim' && !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }

  const best={};
  for (const id of [...free,...campaign]) {
    const score=number(knownScores[id]);
    if (Number.isSafeInteger(score) && score>=0) best[id]=score;
  }
  return {opt,best};
}
