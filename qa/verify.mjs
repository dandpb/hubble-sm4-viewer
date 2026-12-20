import {launch} from './launch.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const {browser,page}=await launch(1000,690);
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
const output=[];
try{
 const motion=await page.evaluate(()=>{
  const {model,api}=hst;
  const joints=Object.values(api.motions).flat();
  const results=[];
  for(const j of joints){
   const {object,prop,axis,rest,travel}=j,id=object.userData.joint.id;
   const before=hst.state[id];
   const origin=object.position.clone();let maxError=0;
   for(let i=0;i<=100;i++){
    const value=i/100;api.pose(id,value);
    const e=Math.abs(object[prop][axis]-rest-travel*value);
    const deviation=prop==='rotation'?object.position.distanceTo(origin):Math.hypot(object.position.x-origin.x,object.position.z-origin.z);
    maxError=Math.max(e,deviation,maxError);
   }
   api.pose(id,before);
   results.push({id,axis,travel,prop,maxError});
  }
  let triangles=0,meshes=0;model.traverse(o=>{
   if(!o.isMesh)return;meshes++;
   const g=o.geometry;triangles+=(g.index?.count||g.attributes.position.count)/3;
   if(!g.attributes.position.array.every(Number.isFinite)||!g.attributes.normal.array.every(Number.isFinite))throw Error(o.name);
  });
  return {triangles,meshes,results};
 });
 console.log(motion);assert.equal(motion.results.length,8);
 assert.ok(motion.results.every(j=>j.maxError<1e-8));
 const idle=()=>page.waitForFunction(()=>!hst.busy);
 await page.mouse.move(240,341);await page.mouse.down();await page.mouse.move(371,381,{steps:4});await page.mouse.up();
 const f=await page.evaluate(()=>hst.camera.position.distanceTo(hst.look));await page.mouse.wheel(0,-211);
 await page.waitForFunction(f=>hst.camera.position.distanceTo(hst.look)<f,f);
 await page.click('#home');await idle();
 await page.click('#photos');
 for(let i=0;i<6;i++){
  await page.waitForFunction(()=>document.querySelector('#content img')?.naturalWidth>0);
  await page.click('#next');
 }
 await page.click('#closeModal');
 await page.click('#settings');await page.locator('#sliders input').first().fill('1.1');await page.click('#revert');await page.click('#hideMaterials');
 await page.click('#tagsToggle');await idle();assert.ok(await page.locator('.pin:visible').count()>0);await page.click('#tagsToggle');
 await page.click('#spin');await page.waitForTimeout(380);await page.click('#spin');
 await page.click('#optics');await idle();assert.equal(await page.evaluate(()=>hst.focus),'optics');await page.click('#optics');await idle();
 for(const id of ['aperture','battery','data','wfc3','cos','stis']){
  await page.click('#show-'+id);await idle();
  assert.equal(await page.evaluate(id=>hst.state[id],id),1);
  await page.click('#switch-'+id);await idle();
  assert.equal(await page.evaluate(id=>hst.state[id],id),0);
  const result=await page.evaluate(id=>{
    hst.pause=true;
    const c=document.createElement('canvas');c.width=400;c.height=276;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    function sample(s){
      hst.setPose(id,s);hst.draw();
      ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(hst.renderer.domElement,0,0,c.width,c.height);
      return ctx.getImageData(0,0,c.width,c.height).data;
    }
    function delta(a,b){
      let changed=0,n=0;
      for(let i=0;i<a.length;i+=4){
        const d=Math.max(...[0,1,2,3].map(k=>Math.abs(a[i+k]-b[i+k])));
        if(d>2)changed++;n+=d;
      }
      return {changed,meanMaxChannel:+(n/(a.length/4)).toFixed(4)};
    }
    const poses=[],changes=[],repeat=[];
    for(const s of [0,.125,.25,.375,.5,.625,.75,.875,1]){
      const data=sample(s);
      if(poses.length)changes.push(delta(poses.at(-1),data));
      poses.push(data);
      if(s===.5)repeat.push(delta(data,sample(s)));
    }
    for(const i of [8,4,0])repeat.push(delta(poses[i],sample(i/8)));
    // Flag isolated pixel flashes between three very close poses.
    const isolated=[];
    for(const t of [.25,.5,.75]){
      const a=sample(t-.00008),b=sample(t),c=sample(t+.00008);
      let spikes=0;
      for(let i=0;i<a.length;i+=4){
        for(let k=i;k<i+4;k++)if(Math.abs(a[k]-c[k])<5&&Math.abs(b[k]-a[k])>48){spikes++;break}
      }
      isolated.push(spikes);
    }
    sample(0);
    const gl=hst.renderer.getContext();hst.pause=false;
    return {id,changes,repeat,isolated,gl:gl.getError()};
  },id);
  console.log(id,JSON.stringify(result));output.push(result);
  assert.equal(result.gl,0);
  assert.ok(result.changes.every(c=>c.changed>10));
  assert.ok(result.repeat.every(c=>c.changed<12));
 }
 assert.deepEqual(errors,[]);
 await page.setViewportSize({width:390,height:844});
 await page.click('#home');await idle();await page.click('#collapse');await page.click('#collapse');
 for(const id of ['aperture','battery','data','wfc3','cos','stis'])assert.ok(await page.locator('#switch-'+id).isVisible());
 writeFileSync('qa/verification.json',JSON.stringify({motion,output,errors},null,2));
 console.log('Passed');
}finally{await browser.close()}
