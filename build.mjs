import {build} from 'esbuild';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const read=p=>fs.readFileSync(p,'utf8');
const pack=p=>fs.readFileSync(p).toString('base64');
const assets=['farewell.png','release-profile.png','release-aft.jpg','axial-doors.png','open-bay.jpg','primary-mirror.webp'];
const licenses=['three','lucide','@fontsource-variable/inter','@fontsource/ibm-plex-mono'].map(d=>read('node_modules/'+d+'/LICENSE')).join('\n\n');
const result=await build({entryPoints:['src/viewer.js'],format:'iife',bundle:true,write:false,minify:true,legalComments:'inline',target:'es2020'});
const data={
 catalog:JSON.parse(read('observations/catalog.json')).map(o=>({...o,src:'data:image/jpeg;base64,'+pack('observations/'+o.file)})),
 stars:JSON.parse(read('skydata/stars.json')),lines:JSON.parse(read('skydata/lines.json')),
 galaxy:'data:image/jpeg;base64,'+pack('skydata/via-lactea.jpg')
};
let shell=read('src/viewer.html').replace('<!--OBSERVATION-->',()=>read('src/observe.html'))
.replace('/*SKY*/',()=>JSON.stringify(data).replace(/</g,'\\u003c'))
.replace('/*STYLE*/',()=>read('src/style.css')+'\n'+read('src/observe.css'))
.replace('INTER_FONT',pack('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'))
.replace('MONO_FONT',pack('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'));
const list=read('references/README.md').split('\n').filter(line=>line.includes(' · [image]'));
const files=assets.map((file,i)=>{
  const ext=file.split('.').pop();
  return {url:list[i].match(/\[([^\]]+)\]\((https:[^)]+)\) ·/)[2],src:'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+pack('references/'+file)};
});
const names=read('src/viewer.js').match(/const iconNames='([^']+)'/)[1].split(' ');
const icons={};
for(const n of names)icons[n]=(await import(pathToFileURL(resolve('node_modules/lucide/dist/esm/icons/'+n+'.mjs')).href)).default;
shell=shell.replace('/*CODE*/',()=> 'const svgData='+JSON.stringify(icons)+';\n'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
shell=shell.replace('/*CREDITS*/',()=>(licenses+'\n\n'+read('skydata/CREDITS.md')+'\n\n'+read('skydata/LICENSE-d3-celestial.txt')+'\n\nMilky Way © NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC. https://svs.gsfc.nasa.gov/4851/').replaceAll('--','—')).replace('/*PHOTOS*/',()=>JSON.stringify(files));
fs.writeFileSync('Hubble-SM4.html',shell);
console.log('Built standalone viewer • '+(Buffer.byteLength(shell)/1e6).toFixed(2)+' MB');
