import {launch} from './launch.mjs';
const {browser,page}=await launch(1440,900);
try{
 await page.screenshot({path:'qa/home.png'});
 await page.click('#photos');
 await page.waitForFunction(()=>!hst.busy&&document.querySelector('#content img').naturalWidth>0);
 await page.screenshot({path:'qa/match.png'});
 await page.click('#closeModal');
 await page.evaluate(()=>document.getElementById('tagsToggle').click());
 await page.waitForFunction(()=>!hst.busy);await page.screenshot({path:'qa/names.png'});
 await page.click('#tagsToggle');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(700);
 await page.screenshot({path:'qa/mobile.png'});
 await page.click('#show-stis');await page.waitForFunction(()=>!hst.busy);
 await page.screenshot({path:'qa/mobile-open.png'});
}finally{await browser.close()}
