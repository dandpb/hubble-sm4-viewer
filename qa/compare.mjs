import {launch} from './launch.mjs';
import {writeFileSync} from 'node:fs';
const {browser,page}=await launch(1240,806);
try{
 const images=[];
 const ids=['aperture','battery','data','wfc3','cos','stis','optics'];
 for(const id of ids){
  const views=[];
  for(const t of [0,.5,1]){
   const part=id==='optics'?['optics','primary','secondary'][t*2]:id;
   await page.evaluate(({id,part,t})=>{
     hst.pause=true;
     document.getElementById('tags').hidden=true;
     if(id!=='optics')hst.setPose(id,t);
     hst.focusOn(part,true);hst.draw();
   },{id,part,t});
   const png=await page.screenshot({clip:{x:45,y:110,width:840,height:586},type:'jpeg',quality:92});
   views.push(png.toString('base64'));
  }
  console.log('Rendered',id);
  images.push(views);
  await page.evaluate(id=>{if(id!=='optics')hst.setPose(id,id==='aperture'?1:0)},id);
 }
 const names=['Aperture cover','Battery module · Bay 2','SI C&DH-R · Bay 10','WFC3 · radial slide','COS and ACS · −V2','NICMOS and STIS · +V2','Optics · assembly, primary, secondary'];
 const board=await browser.newPage({viewport:{width:1480,height:1000}});
 const shots=images.map((views,i)=>'<div class="label">'+names[i]+'</div><div class="strip">'+views.map(src=>'<img src="data:image/jpeg;base64,'+src+'">').join('')+'</div>').join('');
 await board.setContent('<body style="margin:0;padding:42px;font:20px Segoe UI,sans-serif;background:#080e18;color:white"><style>.strip{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.label{margin:30px 0 12px;color:#c2cfe2}.strip img{width:100%;border-radius:6px}</style><b style="font-size:31px">Hubble Space Telescope &nbsp; / &nbsp; SM4</b><div class="strip" style="margin-top:24px;color:#ffc260"><span>Closed</span><span>Half travel</span><span>Open</span></div>'+shots+'</body>');
 await board.screenshot({fullPage:true,path:'qa/Panel-check.jpg',type:'jpeg',quality:92});
 await board.close();
 await page.evaluate(()=>{hst.pause=false;document.getElementById('tags').hidden=false;document.getElementById('home').click();hst.focusOn('home',true);document.getElementById('photos').click()});
 await page.waitForFunction(()=>document.querySelector('#content img').naturalWidth>0);
 await page.screenshot({path:'qa/match.png'});
 await page.click('#closeModal');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(700);
 await page.screenshot({path:'qa/mobile.png'});
}finally{await browser.close()}
