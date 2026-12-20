import {launch} from './launch.mjs';
const {page,browser}=await launch(1350,850);
console.log(await page.evaluate(()=>({calls:hst.renderer.info.render.calls,tris:hst.renderer.info.render.triangles,gear:Object.keys(hst.api.motions)})));
const frame=async name=>{
 await page.waitForFunction(()=>!hst.busy);
 await page.screenshot({path:'qa/'+name+'.png'});
};
await frame('start');
if(process.argv.includes('tune')){
 for(const [n,exposure,env,zoom] of [['A',.6,.49,1.2],['B',.74,.2,1.2],['C',.85,.33,1.21]]){
  await page.evaluate(([ev,env,zoom,n])=>{
   hst.focusOn('home',true);hst.renderer.toneMappingExposure=ev;hst.scene.environmentIntensity=env;hst.zoom(zoom);
   if(n==='C')hst.rotate(-28,-55);hst.draw();
  },[exposure,env,zoom,n]);await frame(n);
 }
}
for(const id of ['aperture','battery','data','wfc3','cos','stis','optics','primary','photo']){
 await page.evaluate(id=>{
   if(document.getElementById('show-'+id))document.getElementById('show-'+id).click();
   if(id==='optics')document.getElementById('optics').click();
   if(hst.state[id]!==undefined)hst.setPose(id,1);
   hst.focusOn(id,true);hst.draw();
 },id);
 await frame(id);
}
await page.evaluate(()=>document.getElementById('home').click());await frame('open');
await page.setViewportSize({width:390,height:844});await frame('phone');
await browser.close();
