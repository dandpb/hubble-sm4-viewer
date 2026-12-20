import {launch} from './launch.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {page,browser}=await launch(1100,800);
try{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.click('#observeTab');
 const measurements=[];
 for(const seconds of [30,120,600,1200,30]){
   await page.click('[data-time="'+seconds+'"]');
   await page.click('#capture');
   await page.waitForSelector('#resultPanel:visible');
   await page.click('#showSource');
   const result=await page.evaluate(async()=>{
     const photo=document.querySelector('#published'),frame=document.querySelector('#plate');
     await photo.decode();
     const c=document.createElement('canvas'); c.width=frame.width; c.height=frame.height;
     const ctx=c.getContext('2d',{willReadFrequently:true});
     function sample(o){ctx.drawImage(o,0,0);return ctx.getImageData(0,0,c.width,c.height).data}
     const ref=sample(photo),sim=sample(frame);
     let n=0,err=0,check=0;
     for(let i=0;i<ref.length;i++){
       if(i%4===3)continue;
       err+=(ref[i]-sim[i])**2;check=Math.imul(check^sim[i],16777619);n++;
     }
     return {rmse:Math.sqrt(err/n),check};
   });
   measurements.push({seconds,...result});
   await page.click('#toMap');
 }
 for(let i=1;i<4;i++)assert(measurements[i].rmse<measurements[i-1].rmse);
 assert.deepEqual(measurements[0],measurements[4]);
 const data={id:'M16',reference:'Published RGB image, 8-bit codes per channel',measurements};
 await writeFile('qa/exposure.json',JSON.stringify(data,null,2));
 console.log(data);
}finally{await browser.close()}
