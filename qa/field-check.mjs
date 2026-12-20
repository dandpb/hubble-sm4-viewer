import { chromium } from 'playwright';
import { buildSync } from 'esbuild';
import { writeFileSync } from 'node:fs';
const executablePath=process.env.CHROME_PATH || undefined;
const browser=await chromium.launch({headless:true,executablePath});
const page=await browser.newPage({offline:true});
const content=buildSync({entryPoints:['src/field.js'],bundle:true,write:false,format:'iife',globalName:'field'}).outputFiles[0].text;
await page.addScriptTag({content});
const samples=[[266.4168,-29.008],[0,0],[83.8,-5.4],[100,27],[123.4,12.34],[12,-33],[120,57],[270,-29],[180,0],[270.01,-29],[271,-29],[180,0],[360,0]];
for(let i=0;i<samples.length;i++){
  const output=await page.evaluate(([ra,dec])=>{
    const c=document.createElement('canvas'); c.width=c.height=1024;
    const a=performance.now();
    field.paintField(c,ra,dec);
    const dt=performance.now()-a;
    const small=document.createElement('canvas'); small.width=small.height=450;
    small.getContext('2d').drawImage(c,0,0,450,450);
    return {dt,data:c.toDataURL(),preview:small.toDataURL('image/jpeg',.93)};
  },samples[i]);
  console.log(i,...samples[i], Math.round(output.dt),'ms');
  writeFileSync('qa/field-'+i+'.png',Buffer.from(output.data.split(',')[1],'base64'));
  writeFileSync('qa/field-'+i+'.jpg',Buffer.from(output.preview.split(',')[1],'base64'));
}
await browser.close();
