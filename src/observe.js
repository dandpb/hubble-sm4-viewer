import {createSky} from './sky.js';
import {paintField} from './field.js';
import {seed} from './finishes.js';

const $=id=>document.getElementById(id);
const number=(n,k=4)=>n.toFixed(k).replace('.',',');
const toTime=t=>t<60?t+' s':(t/60)+' min';
const formatCoords=o=>'AR '+number(o.ra,5)+'°   ·   DEC '+(o.dec>=0?'+':'')+number(o.dec,5)+'°';
const bands=[
 {code:'F814W',label:'Infravermelho próximo',color:'#ff987b',sky:.0299},
 {code:'F555W',label:'Verde',color:'#84daad',sky:.0377},
 {code:'F438W',label:'Azul',color:'#86bfff',sky:.0099}
];
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
const fresh=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const sourceLink=(url,name)=>'<a href="'+url+'" rel="noopener" target="_blank">'+name+' ↗</a>';

// A JPEG composite has no calibrated photon counts. Map its display values to
// illustrative count rates. Variance contains source, sky, dark and read terms.
// The coordinates fix the mock field and noise realization for comparisons.
function integrate(source,seconds,channels,key){
 const {width:w,height:h,data:d}=source;
 const frame=new ImageData(w,h),pixels=frame.data;
 const rnd=seed(key);
 const background=bands.map(b=>seconds*(b.sky+.00056)+9);
 for(let i=0;i<d.length;i+=4){
   for(let j=0;j<channels.length;j++){
     const ch=channels[j];
     const linear=(d[i+ch]/255)**1.58;
     const e=linear*seconds*7;
     const noise=(rnd()+rnd()+rnd()+rnd()-2)*1.73205;
     const signal=Math.max(0,e+noise*Math.sqrt(e+background[ch]));
     const value=255*Math.pow(signal/(seconds*7),1/1.58);
     if(channels.length===1)pixels[i]=pixels[i+1]=pixels[i+2]=value;
     else pixels[i+ch]=value;
   }
   pixels[i+3]=255;
 }
 return frame;
}
function imageData(c){
 return c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height);
}
async function reference(item,stars){
 if(!item.src){
   const buffer=fresh(1024,1024);paintField(buffer,item.ra,item.dec,stars);return buffer;
 }
 const photo=new Image();photo.src=item.src;await photo.decode();
 const c=fresh(photo.naturalWidth,photo.naturalHeight);c.getContext('2d',{willReadFrequently:true}).drawImage(photo,0,0);
 return c;
}
function setFrame(data){
 const panel=$('plate');
 if(panel.width!==data.width||panel.height!==data.height){panel.width=data.width;panel.height=data.height}
 panel.getContext('2d').putImageData(data,0,0);
}
function savePng(capture){
 const {image,item,seconds,channels}=capture;
 const c=fresh(image.width,image.height+114),ctx=c.getContext('2d');
 ctx.drawImage(image,0,0);ctx.fillStyle='#09101d';ctx.fillRect(0,image.height,c.width,114);
 ctx.fillStyle='#ffc260';ctx.font='600 19px Inter';
 ctx.fillText('HUBBLE   /   '+(item.id?item.name+'   ·   Simulação sobre foto da NASA':(item.name||'Campo simulado')+'   ·   Imagem sintética'),22,image.height+30,c.width-44);
 ctx.font='16px Plex, monospace';ctx.fillStyle='#e8efff';
 ctx.fillText(formatCoords(item)+'   /   '+channels.map(ch=>bands[ch].code).join(' + ')+'   /   '+seconds+' s por filtro',22,image.height+60,c.width-44);
 ctx.font='16px Inter';ctx.fillStyle='#afbfd6';
 ctx.fillText(item.credit?'Imagem de referência · '+item.credit:'Campo sintético com posições estelares do XHIP. Representação ilustrativa.',22,image.height+89,c.width-44);
 c.toBlob(blob=>{
   if(!blob)return;
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);
   a.download='Hubble-'+(item.id||item.ra.toFixed(4)+'_'+item.dec.toFixed(4))+'-simulacao-'+seconds+'s.png';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 });
}
export function setupObservation(engine,icon){
 const tab=$('observeTab'),home=$('modelTab'),box=$('observing'),modal=$('observeDialog');
 let sky,active=false,job=0,seconds=600,selected,step='map',result=null;
 const gallery=[];
 new ResizeObserver(()=>{if(active)box.style.setProperty('--consoleH',$('console').getBoundingClientRect().height+'px')}).observe($('console'));
 const sceneData=JSON.parse($('chartData').textContent);
 const {catalog}=sceneData;
 function switchPanel(which){
   step=which;
   $('progressPanel').hidden=which!=='loading';$('mapControls').hidden=which!=='map';
   $('resultPanel').hidden=which!=='result';$('detectorView').hidden=which==='map';
   $('console').scrollTop=0;
   box.dataset.step=which;
 }
 function setTarget(item){
   selected=item;
   $('origin').textContent=item.id?'Arquivo NASA · '+item.id:'Simulação por coordenadas';
   $('objName').textContent=item.name||'Campo livre';
   $('objType').textContent=item.kind||'Céu gerado para esta direção';
   $('raText').textContent=number(item.ra)+'°';
   $('decText').textContent=(item.dec>=0?'+':'')+number(item.dec)+'°';
   for(const [i,b] of Array.from($('targets').children).entries())b.setAttribute('aria-pressed',item===catalog[i]);
 }
 for(const item of catalog){
   const button=document.createElement('button');button.title=item.name+' · '+item.id;
   button.setAttribute('aria-label',button.title);
   const img=new Image();img.alt='';img.src=item.src;
   button.append(img,document.createTextNode(item.id.replace('NGC ','')));
   button.onclick=()=>sky.point(item);$('targets').appendChild(button);
 }
 function configure(){
   const count=$('band').value==='rgb'?3:1;
   $('budget').textContent=count===1?'Uma exposição em tons de cinza':count+' filtros × '+toTime(seconds)+'  ·  '+(seconds*3/60).toLocaleString('pt-BR')+' min no total';
   document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.time)===seconds));
 }
 document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{seconds=Number(b.dataset.time);configure()});
 $('band').onchange=configure;configure();
 function open(title,body,cls=''){
   modal.className=cls;$('observeTitle').textContent=title;$('observeBody').innerHTML=body;
   if(!modal.open)modal.showModal();
 }
 $('closeObs').onclick=()=>modal.close();
 $('coords').onclick=()=>{
   open('Apontar por coordenadas',
    '<form id="radec" class="description"><p>Coordenadas equatoriais J2000 em graus decimais.</p>'+
    '<label>Ascensão reta · 0° a 360°<input id="inputRA" inputmode="decimal" required value="'+number(selected.ra,7)+'"></label>'+
    '<label>Declinação · −90° a +90°<input id="inputDec" inputmode="decimal" required value="'+number(selected.dec,7)+'"></label>'+
    '<div role="alert" id="invalid"></div><button type="submit" class="gold">'+icon('crosshair')+'Apontar Hubble</button></form>');
   $('radec').onsubmit=e=>{
     e.preventDefault();
     const parse=id=>{
       const s=$(id).value.trim().replace(',','.').replace('−','-');
       return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)?Number(s):NaN;
     };
     const ra=parse('inputRA'),dec=parse('inputDec');
     if(!(ra>=0&&ra<=360&&dec>=-90&&dec<=90)){
       $('invalid').textContent='Confira os dois valores e os intervalos acima.';return;
     }
     modal.close();sky.point({ra:ra%360,dec});
   };
 };
 $('obsHelp').onclick=()=>open('Como o Hubble observa',
   '<div class="description"><p><b>1. Apontamento</b> · Selecione uma miniatura, clique em uma estrela ou em qualquer ponto do mapa, ou edite as coordenadas. Use a roda do mouse para ajustar a escala do mapa e as setas para explorar. A ilustração acompanha o alvo com o Hubble em posição de observação.</p>'+
   '<p><b>2. Guiagem</b> · O Hubble gira com rodas de reação. Dois sensores acompanham estrelas-guia para manter o alvo estável. Aqui a manobra e a aquisição das estrelas são aceleradas. A órbita, o bloqueio pela Terra e as restrições solares ficam fora da simulação.</p>'+
   '<p><b>3. Exposição</b> · O detector registra uma imagem em tons de cinza por filtro. Mais tempo traz mais sinal em relação ao ruído. Para obter cores, o simulador combina três bandas inspiradas na WFC3/UVIS. O infravermelho próximo recebe a cor vermelha.</p>'+
   '<p><b>Origem das imagens</b> · Os seis alvos usam imagens já processadas do Hubble, publicadas em diferentes anos. Usamos seus canais como aproximações dos filtros e simulamos o ruído do detector. O botão Original NASA mostra a foto publicada. As estrelas do catálogo mantêm suas posições no campo livre. Os demais astros são gerados por coordenadas. Os campos livres são ilustrações de cerca de 3 minutos de arco, sem valor científico. Nenhum comando é enviado ao telescópio.</p>'+
   '<p>'+sourceLink('https://science.nasa.gov/mission/hubble/observatory/design/pointing-control/','Guiagem')+' · '+sourceLink('https://science.nasa.gov/mission/hubble/overview/faqs/','Formação de cores')+' · '+sourceLink('https://hst-docs.stsci.edu/wfc3ihb/chapter-9-wfc3-exposure-time-calculation/9-6-estimating-exposure-times','Exposição')+'</p>'+
   '<p>Mapa com '+sceneData.stars.length.toLocaleString('pt-BR')+' estrelas do XHIP via '+sourceLink('https://github.com/ofrohn/d3-celestial','d3-celestial')+'. Via Láctea por '+sourceLink('https://svs.gsfc.nasa.gov/4851','NASA/Goddard SVS')+' e ESA/Gaia/DPAC.</p></div>');
 function changeMode(ok){
   if(ok===active)return;
   if($('modal').open)$('modal').close();
   if(modal.open)modal.close();
   active=ok;job++;$('archive').disabled=false;
   tab.setAttribute('aria-pressed',ok);home.setAttribute('aria-pressed',!ok);
   document.body.classList.toggle('inSpace',ok);box.hidden=!ok;engine.pause=ok;
   if(ok){
     if(!sky){
       sky=createSky(engine,sceneData,setTarget);setTarget(catalog[0]);
     }
     if(step==='loading')switchPanel('map');
     if(step==='map')sky.start();
     if(window.hst)window.hst.sky=sky;
   }else{
     sky.stop();engine.draw();
   }
 }
 tab.onclick=()=>changeMode(true);home.onclick=()=>changeMode(false);
 function goBack(){
   job++;$('archive').disabled=false;switchPanel('map');sky.start();
 }
 $('toMap').onclick=$('abort').onclick=goBack;
 function compare(original){
   $('plate').hidden=original;$('published').hidden=!original;
   $('showSource').setAttribute('aria-pressed',original);$('showCapture').setAttribute('aria-pressed',!original);
   $('imageCaption').textContent=original?'Arquivo NASA · '+result.item.instrument+' · '+result.item.year:
     result.item.id?'Exposição simulada sobre imagem do Hubble':'Campo simulado · sem fotografia de referência';
 }
 function showResult(capture){
   result=capture;sky.stop();switchPanel('result');
   const {item,image,seconds,channels}=result;
   const rgb=channels.length===3;
   $('plate').width=image.width;$('plate').height=image.height;$('plate').getContext('2d').drawImage(image,0,0);
   $('resultKind').textContent=item.id?'Simulação · Base NASA':'Imagem sintética';
   $('resultName').textContent=item.name||'Campo livre';
   $('resultInfo').textContent=item.note||'Estrelas, poeira e galáxias foram geradas para esta direção. A imagem é ilustrativa.';
   $('resultStats').innerHTML='<div>'+formatCoords(item)+'</div><div>'+channels.map(i=>bands[i].code).join(' + ')+'</div><div>'+channels.length+' × '+toTime(seconds)+' · '+(rgb?'Composição em cores':'Tons de cinza')+'</div>';
   $('compareControls').hidden=!item.id;
   if(item.id)$('published').src=item.src;
   $('credit').innerHTML=item.id?sourceLink(item.source,'Foto publicada em '+item.year)+' · '+item.credit:
     'Campo aproximado de 3′ × 3′. Norte para cima e leste à esquerda.';
   compare(false);
 }
 $('showSource').onclick=()=>compare(true);$('showCapture').onclick=()=>compare(false);
 $('enlarge').onclick=()=>{
   const original=!$('published').hidden;
   open((result.item.name||'Campo livre')+(original?' · NASA':' · Simulação'),'<img alt="Imagem ampliada" id="fullCapture">','big');
   $('fullCapture').src=original?result.item.src:result.image.toDataURL();
 };
 $('saveImage').onclick=()=>savePng(result);
 $('archive').onclick=()=>{
   open('Capturas desta sessão','<div id="album"></div>');
   for(const entry of gallery){
     const b=document.createElement('button'),{item,seconds,channels}=entry;
     b.innerHTML='<img alt="" src="'+entry.thumb+'"><span><b>'+(item.name||'Campo livre')+'</b><small>'+formatCoords(item)+'</small><small>'+channels.map(i=>bands[i].code).join(' + ')+' · '+toTime(seconds)+' por filtro</small></span>';
     b.onclick=()=>{
       modal.close();sky.stop();sky.point(item,false);
       $('band').value=channels.length===3?'rgb':String(channels[0]);
       setSeconds(seconds);showResult(entry);
     };
     $('album').appendChild(b);
   }
 };
 function setSeconds(value){seconds=value;configure()}
 function storeResult(entry){
   const thumb=fresh(116,90);thumb.getContext('2d').drawImage(entry.image,0,0,116,90);entry.thumb=thumb.toDataURL('image/jpeg',.84);
   gallery.unshift(entry);if(gallery.length>8)gallery.pop();
   $('archive').hidden=false;$('counter').textContent=gallery.length;
 }
 function message(text,progress){
   $('progressMessage').textContent=text;$('progress').value=progress;
 }
 async function capture(){
   const id=++job,item=selected;
   const channels=$('band').value==='rgb'?[2,1,0]:[Number($('band').value)];
   const live=()=>id===job&&active;
   const delay=ms=>sleep(reduced()?20:ms);
   $('archive').disabled=true;
   try{
     step='loading';box.dataset.step='loading';
     $('mapControls').hidden=true;$('progressPanel').hidden=false;
     $('capturingTarget').textContent=item.name||'Campo livre';
     $('exposureSteps').innerHTML=channels.map(ch=>'<div style="--channel:'+bands[ch].color+'"><i></i>'+bands[ch].label+'<span>'+bands[ch].code+'</span></div>').join('');
     message('Ajustando o apontamento',.02);
     while(!sky.aligned&&live())await sleep(60);
     if(!live())return;
     message('Fixando duas estrelas-guia',.08);
     const c=await reference(item,sceneData.stars);
     if(!live())return;
     await delay(730);
     if(!live())return;
     sky.stop();switchPanel('loading');$('published').hidden=true;$('plate').hidden=false;
     const ratio=Math.min(1,600/Math.max(c.width,c.height)),preview=fresh(Math.round(c.width*ratio),Math.round(c.height*ratio));
     preview.getContext('2d').drawImage(c,0,0,preview.width,preview.height);
     const signal=imageData(preview);
     const key=(Math.imul(Math.round(item.ra*1e6),9887)^Math.round(item.dec*1e6))>>>0;
     const steps=reduced()?1:7;
     for(const [j,ch] of channels.entries()){
       const el=$('exposureSteps').children[j];el.className='running';
       for(let k=1;k<=steps;k++){
         if(!live())return;
         const time=Math.max(.2,seconds*(k/steps)**2.5);
         setFrame(integrate(signal,time,[ch],key+ch));
         $('imageCaption').textContent='Detector simulado · '+bands[ch].code+' · '+Math.round(time)+' / '+seconds+' s';
         message('Coletando luz · filtro '+(j+1)+' de '+channels.length,.11+.77*(j+k/steps)/channels.length);
         await delay(104+seconds*.045);
       }
       if(!live())return;
       el.className='done';
     }
     message(channels.length===1?'Lendo o detector':'Combinando os três filtros',.94);
     await delay(260);if(!live())return;
     const image=fresh(c.width,c.height);image.getContext('2d').putImageData(integrate(imageData(c),seconds,channels,key),0,0);
     $('progress').value=1;
     const entry={image,channels,item,seconds};storeResult(entry);showResult(entry);
   }catch(err){
     if(live()){goBack();open('Captura interrompida','<div class="description">Não foi possível processar este campo. Escolha outra direção e tente de novo.</div>');console.error(err)}
   }finally{if(id===job||step!=='loading')$('archive').disabled=false}
 }
 $('capture').onclick=capture;
 document.addEventListener('keydown',e=>{
   if(!active||modal.open||e.target.matches('input,select'))return;
   if(e.key==='Escape'&&step!=='map')goBack();
 });
 if(location.hash==='#observacao')changeMode(true);
}
