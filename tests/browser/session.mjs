// A disposable browser profile served under the same subdirectory as GitHub Pages.
// Local, pinned dependencies keep network availability separate from game tests.
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export async function session(test,{quality='low',mode='free',options={},direct=true,host,setup}={}) {
  const dir=fs.realpathSync(process.argv[2]||fileURLToPath(new URL('../../',import.meta.url)));
  const server=createServer((req,res)=>{
    try {
      const u=decodeURIComponent(req.url.split('?')[0]);
      if(!u.startsWith('/ruinbringer/'))throw Error();
      const p=fs.realpathSync(path.resolve(dir,u.slice('/ruinbringer/'.length)||'index.html'));
      if(!p.startsWith(dir+path.sep)||!fs.statSync(p).isFile())throw Error();
      res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg'})[path.extname(p)]||'application/octet-stream');
      fs.createReadStream(p).pipe(res);
    }catch{res.writeHead(404);res.end()}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url=host||'http://127.0.0.1:'+server.address().port+'/ruinbringer/';
  const errors=[];
  let browser;
  try {
    browser=await chromium.launch({channel:'msedge',args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--mute-audio']});
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    page.on('pageerror',e=>{errors.push(String(e));console.error(String(e).slice(0,220))});
    page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
    page.on('console',m=>{if(m.type()==='error' && m.text().includes('Shader Error')) errors.push(m.text().slice(0,300))});
    page.setDefaultTimeout(120000);
    if(!host) {
      const lib=path.resolve(path.dirname(fileURLToPath(import.meta.resolve('three'))),'..');
      const jolt=process.env.RUIN_JOLT_FILE||fileURLToPath(import.meta.resolve('jolt-physics'));
      await page.route('**/*',route=>{
        const u=new URL(route.request().url());
        if(u.hostname==='cdn.jsdelivr.net'){
          const sub=u.pathname.split('/three@0.186.1/')[1];
          const p=u.pathname.includes('jolt-physics')?jolt:path.resolve(lib,(sub||'').replace('.min.js','.js'));
          if(p!==jolt&&!p.startsWith(lib+path.sep))return route.abort();
          return route.fulfill({path:p,contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'}});
        }
        if(u.hostname!=='127.0.0.1')return route.fulfill({status:200,body:'',contentType:'text/css'});
        if(u.pathname.includes('/snd/') || u.pathname==='/favicon.ico')return route.fulfill({status:204});
        return route.continue();
      });
    }
    await page.addInitScript(({quality,mode,options,direct})=>{
      if(!localStorage.getItem('ruin.opt'))localStorage.setItem('ruin.opt',JSON.stringify({quality,body:'titan',mode,scene:'free',place:'noon',army:false,prac:false,god:false,diff:1,riv:false,vol:0,mus:0,...options}));
      if(direct) sessionStorage.setItem('ruin.direct','1');
      for(const k of ['AudioContext','webkitAudioContext'])Object.defineProperty(window,k,{value:undefined,configurable:true});
    },{quality,mode,options,direct});
    if(setup)await setup(page);
    await page.goto(url);
    const ready=async()=>{await page.waitForFunction(()=>window.__game?.player&&!__game.loading&&document.querySelector('#load').hidden)};
    await ready();
    await test(page,ready,errors);
    assert.deepEqual(errors,[]);
  } finally {if(browser)await browser.close();server.close()}
}
