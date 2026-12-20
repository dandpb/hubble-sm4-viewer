import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
export async function launch(width=1500,height=950){
 const executablePath=process.env.CHROME_PATH || undefined;
 const browser=await chromium.launch({headless:true,executablePath,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const page=await browser.newPage({viewport:{width,height},offline:true});
 page.setDefaultTimeout(90000);
 page.on('console',m=>console.log(m.type(),m.text().slice(0,420)));
 page.on('pageerror',e=>console.error(e.stack?.slice(0,500)));
 page.on('request',r=>{if(r.url().startsWith('http'))throw Error('External request')});
 await page.goto(pathToFileURL(resolve('Hubble-SM4.html')).href+'#qa',{waitUntil:'networkidle',timeout:90000});
 await page.waitForFunction(()=>window.hst?.ready,null,{timeout:30000});
 return {page,browser};
}
if(process.argv[1].endsWith('launch.mjs')){
 const {page,browser}=await launch();
 await page.screenshot({path:'qa/home.png'});
 if(process.argv.includes('export')){
  const file=page.waitForEvent('download');
  await page.evaluate(()=>hst.save());
  await (await file).saveAs('Hubble-SM4.glb');
 }
 await browser.close();
}
