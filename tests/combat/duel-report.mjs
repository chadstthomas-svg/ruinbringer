// Build a side-paired review from one or more JSON Lines logs.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const roster={titan:'Gorrath',astral:'Vael',harbinger:'Ixion',hrimnar:'Hrimnar',vespera:'Vespera',nhalos:'Nhalos',orren:'Orren',kest:'Kest',lyra:'Lyra'};
const titans=Object.keys(roster).slice(0,6),small=Object.keys(roster).slice(6);
const entries=process.argv.slice(2);
assert.ok(entries.length,'Pass one or more duel logs');
const rows=entries.flatMap(path=>fs.readFileSync(path,'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line)));
const variant=q=>q.variation||(q.sensitivity?'trial':'stock');
const sum=(arr,read)=>arr.reduce((n,item)=>n+Number(read(item)),0);
const avg=(arr,read)=>arr.length?(sum(arr,read)/arr.length).toFixed(1):'–';
const rate=(arr,who)=>{
  const ko=arr.filter(q=>q.result==='ko');
  return ko.length?(100*sum(ko,q=>q.winner===who(q))/ko.length).toFixed(1)+'%':'–';
};
const log=console.log;
const line=(...fields)=>log('| '+fields.join(' | ')+' |');
const header=(...names)=>{line(...names);line(...names.map((_,i)=>i?'---:':'---'))};
function id(q,swap=false){
  return JSON.stringify([q.mode,variant(q),q.seed,q.hz,q.tier,swap?q.y:q.x,swap?q.x:q.y]);
}
const paired=new Map(rows.map(q=>[id(q),q]));
assert.equal(rows.length,paired.size,'Duplicate match');
for(const q of rows){
  const other=paired.get(id(q,true));assert.ok(other,'Missing side swap for '+id(q));
  assert.equal(q.range,other.range);
  assert.equal(q.winner===null,q.result!=='ko');
  assert.equal(q.result==='timeout',q.stats.every(f=>f.hp>0));
  assert.ok(q.stats.every(f=>Number.isFinite(f.move)&&Number.isFinite(f.locked)));
  assert.ok(q.stats.some(f=>f.move>0));
  assert.ok(q.stats.some(f=>Object.keys(f.received).length)||q.result==='timeout');
  for(const f of q.stats){
    if(q.mode!=='normal')assert.equal(f.hp0,other.stats.find(g=>g.key===f.key).hp0);
    if(q.tier!=='grow')assert.equal(f.tiers.length,1);
    for(const [i,entry] of f.tiers.entries())if(i)assert.equal(entry.tier,i);
  }
}
const sets=Map.groupBy(rows,q=>q.mode+(variant(q)==='stock'?'':' '+variant(q)));
const mixed=q=>small.includes(q.x)!==small.includes(q.y);
const compact=q=>small.includes(q.x)?q.x:q.y;
const title=k=>({rival:'Rival AI',pressure:'Close pressure',normal:'Normal difficulty', 'rival trial':'Rival AI with trial values','pressure trial':'Close pressure with trial values','rival chain':'Rival AI with chain test','pressure chain':'Close pressure with chain test'}[k]);
log('# Paired duel results\n');
log(rows.length+' fights in '+rows.length/2+' side-swapped pairs. A win rate uses only single knockouts. Each row with no winner stays in the timeout or double knockout count. Time limits are 60 simulation seconds for fixed forms and 120 for progression.\n');
header('Rules','Fights','Single KO','Double KO','Timeout','Slot A wins','First command wins','Mean duration (s)');
for(const [k,arr] of sets){
  const distinct=arr.filter(q=>q.stats[0].first?.step!==q.stats[1].first?.step);
  line(title(k),arr.length,...['ko','double','timeout'].map(result=>sum(arr,q=>q.result===result)),rate(arr,q=>q.x),rate(distinct,q=>q.first),avg(arr,q=>q.seconds));
}
log('\nFirst-command rates omit simultaneous inputs. Both slots use the same combat rules in developer duels. Normal difficulty uses a scripted player without destruction XP and the normal rival modifiers on an empty street. Its slot A is always the player.\n');
log('## Mixed-size matchups\n');
log('The handoff proposes 45–55% across fixed forms and 40–60% per tier for each small fighter. Values outside these ranges need review. The trial and chain variants change only the test fixtures. See [duel methods](duels.md) for details.\n');
header('Controller','Fighter','Base','I','II','III','Fixed total','Progression');
for(const [k,arr] of sets)if(k!=='normal'){
  for(const name of small){
    const set=arr.filter(q=>mixed(q)&&compact(q)===name);
    line(title(k),roster[name],...[0,1,2,3,'fixed','grow'].map(t=>rate(set.filter(q=>t==='fixed'?q.tier!=='grow':q.tier===t),compact)));
  }
}
log('\n### Fixed forms by opponent\n');
header('Controller','Fighter',...titans.map(k=>roster[k]));
for(const [k,arr] of sets)if(k==='rival'||k==='pressure'){
  for(const name of small){
    const set=arr.filter(q=>q.tier!=='grow'&&mixed(q)&&compact(q)===name);
    line(title(k),roster[name],...titans.map(enemy=>rate(set.filter(q=>q.x===enemy||q.y===enemy),compact)));
  }
}
log('\n### Independent seed check\n');
header('Controller','Seeds','Fighter','Fights','Wins','Timeouts','Double KO','Decisive win rate');
for(const [k,arr] of sets)if(k!=='normal'&&!k.includes('trial')){
  for(const [cohort,group] of Map.groupBy(arr,q=>Math.floor(q.seed/6)))for(const name of small){
    const set=group.filter(q=>q.tier!=='grow'&&mixed(q)&&compact(q)===name);
    line(title(k),[cohort*6,cohort*6+5].join('–'),roster[name],set.length,sum(set,q=>q.winner===name),sum(set,q=>q.result==='timeout'),sum(set,q=>q.result==='double'),rate(set,compact));
  }
}
log('\n## Movement and damage\n');
log('Mixed-size fixed rounds only. Means per fighter per round include both slot assignments. Travel includes knockback, dashes and vanishes. Damage columns show HP actually lost by the opponent. Skill includes direct techniques and counters. Shots and waves include Nova, delayed blasts and projectile effects. Falls include launches ending on the ground. Locked counts flings, grabs and heavy stagger.\n');
header('Controller','Fighter','Travel (m)','Locked (s)','Melee','Skill','Beam','Shots and waves','Falls');
for(const [k,arr] of sets)if(k==='rival'||k==='pressure'){
  for(const key of Object.keys(roster)){
    const set=arr.filter(q=>q.tier!=='grow'&&mixed(q)&&(q.x===key||q.y===key));
    const own=set.map(q=>q.stats.find(s=>s.key===key));
    const other=set.map(q=>q.stats.find(s=>s.key!==key));
    line(title(k),roster[key],avg(own,s=>s.move),avg(own,s=>s.locked),
      ...['melee','skill','beam','projectileOrWave','landing'].map(c=>avg(other,s=>s.received[c]||0)));
  }
}
log('\n## Progression\n');
log('Each fighter is counted once at the highest tier reached. Both duel pilots can cross at 50%, 30% and 30% remaining HP in successive forms when combat control returns. Normal difficulty caps the rival at II. The scripted player never earns XP on this test street.\n');
header('Rules','Fighters','Base','I','II','III');
for(const [k,arr] of sets){
  const fighters=arr.filter(q=>q.tier==='grow').flatMap(q=>q.stats);
  line(title(k),fighters.length,...[0,1,2,3].map(t=>sum(fighters,f=>f.tiers.at(-1).tier===t)));
}
