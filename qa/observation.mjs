import {launch} from './launch.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const {browser,page:p}=await launch(1440,900);
const errors=[],report={};
p.on('pageerror',e=>errors.push(e.message.slice(0,190)));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
p.setDefaultTimeout(45000);
const click=s=>p.click(s),txt=s=>p.textContent(s),shot=name=>p.screenshot({path:'qa/'+name+'.png'});
const wait=n=>p.waitForTimeout(n);
const aligned=()=>p.waitForFunction(()=>window.hst?.sky?.aligned);
const ready=()=>p.waitForSelector('#resultPanel:visible',{timeout:30000});
const readState=()=>p.evaluate(()=>[hst.camera.position.toArray(),hst.model.children.map(o=>o.position.toArray())]);
const rgb=()=>p.evaluate(()=>{
 const c=document.getElementById('plate'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
 let gray=true,hash=0;for(let i=0;i<d.length;i+=4){gray&&=d[i]===d[i+1]&&d[i]===d[i+2];hash=Math.imul(hash^d[i],16777619)}
 return [c.width,c.height,gray,hash]
});
try{
 await shot('modelo');
 const pose=await readState();
 await click('#observeTab');await wait(800); await shot('observacao');
 assert.equal(await p.locator('#targets img').count(),6);
 assert.match(await txt('#origin'),/NASA/);
 await click('#capture');await p.waitForSelector('#plate:visible');await wait(450);await shot('expondo');
 await ready();await shot('captura');report.m16=await rgb();assert(!report.m16[2]);
 await click('#showSource');await p.waitForFunction(()=>document.querySelector('#published').naturalWidth>0);await shot('original');
 await click('#enlarge');await p.waitForSelector('#fullCapture:visible');await click('#closeObs');
 await click('#showCapture');
 const [d]=await Promise.all([p.waitForEvent('download'),click('#saveImage')]);
 const bytes=await readFile(await d.path());assert.equal(bytes.subarray(1,4).toString(),'PNG');report.download=[d.suggestedFilename(),bytes.length];await click('#toMap');
 // The initial frame includes Antares. Directly pick its map label.
 await p.mouse.click(875,590);await aligned();
 assert.equal(await txt('#objName'),'Antares');
 await click('#skyGrid');await click('#skyLines');await click('#skyPlus');
 await p.mouse.click(380,280);await aligned();assert.match(await txt('#origin'),/Simula/);
 await click('#coords');await p.fill('#inputRA','999');await click('#radec button');assert((await txt('#invalid')).length>4);
 await p.fill('#inputRA','266,4168');await p.fill('#inputDec','-29.008');await click('#radec button');await aligned();
 assert.equal(await txt('#raText'),'266,4168°');
 await click('#capture');await p.waitForSelector('#plate:visible');await click('#abort');await p.waitForSelector('#mapControls:visible');
 await p.emulateMedia({reducedMotion:'reduce'});
 await click('#capture');await ready();await shot('simulacao');report.field=await rgb();
 assert(!report.field[2]);assert(!await p.isVisible('#compareControls'));
 await click('#toMap');await p.selectOption('#band','1');await click('[data-time="30"]');
 await click('#capture');await ready();report.single=await rgb();assert(report.single[2]);
 await click('#archive');assert.equal(await p.locator('#album button').count(),3);
 await click('#album button:last-child');assert.deepEqual(await rgb(),report.m16);
 await click('#toMap');await click('#modelTab');await wait(270);
 assert.deepEqual(await readState(),pose);await shot('retorno');report.posePreserved=true;
 await click('#observeTab');await click('#skyLines');await click('#skyGrid');
 await p.setViewportSize({width:390,height:844});await wait(500);
 await click('#targets button:nth-child(2)');await aligned();await shot('ceu-celular');
 await click('#capture');await ready();await shot('captura-celular');
 await click('#toMap');await click('#obsHelp');await click('#closeObs');
 await p.setViewportSize({width:1280,height:720});
 report.catalog=[];
 for(let i=0;i<6;i++){
  await click('#targets button:nth-child('+(i+1)+')');await aligned();
  await click('#capture');await ready();
  report.catalog.push([await txt('#resultName'),...await rgb()]);assert(!report.catalog.at(-1)[3]);
  await click('#toMap');
 }
 await click('#coords');await p.fill('#inputRA','101.2872');await p.fill('#inputDec','-16.7161');await click('#radec button');
 await aligned();assert.equal(await txt('#objName'),'Sirius');await click('#capture');await ready();await shot('sirius');
 report.star=await p.evaluate(()=>Array.from(document.getElementById('plate').getContext('2d').getImageData(512,512,1,1).data));
 assert(report.star.slice(0,3).every(x=>x>=235));await click('#toMap');
 await click('#skyRandom');await aligned();await shot('mapa-compacto');
 const beforeDrag=await txt('#raText');await p.mouse.move(484,325);await p.mouse.down();await p.mouse.move(519,311,{steps:3});await p.mouse.up();assert.notEqual(await txt('#raText'),beforeDrag);
 await click('#archive');assert.equal(await p.locator('#album button').count(),8);await click('#closeObs');
 assert.deepEqual(errors,[]);report.errors=errors;
 console.log(JSON.stringify(report));await writeFile('qa/observation.json',JSON.stringify(report,null,2));
} catch(e){console.error(String(e).slice(0,730),e.stack?.split('\n').at(-1),errors);await shot('obs-error');process.exitCode=1}finally{await browser.close()}
