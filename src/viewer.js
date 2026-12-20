import {setupObservation} from './observe.js';
import {createViewer} from './engine.js';
const iconNames='images download maximize minimize layers-2 chevron-down scan-eye arrow-up-right target crosshair orbit box waypoints grid-3x3 shuffle circle-stop expand image-down clock x house rotate-3d minus plus tags sliders-horizontal circle-question-mark aperture battery-charging cpu camera telescope scan-line arrow-left arrow-right arrow-down-left';
const $=id=>document.getElementById(id);
const icon=(name,size=19)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+svgData[name].map(([el,a])=>'<'+el+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>';
const rows=[
 ['aperture','Tampa frontal','Sistema óptico','aperture'],
 ['battery','Baterias','Baia 2','battery-charging'],
 ['data','Dados científicos','Baia 10','cpu'],
 ['wfc3','Câmera WFC3','Baia radial','camera'],
 ['cos','COS e ACS','Baias axiais 4 e 3','scan-line'],
 ['stis','STIS e NICMOS','Baias axiais 1 e 2','telescope']
];
for(const [id,name,sub,symbol] of rows){
 const el=document.createElement('div');el.className='row';el.id='row-'+id;
 el.innerHTML='<button id="show-'+id+'" title="Inspecionar '+name+'">'+icon(symbol,20)+'<span><b>'+name+'</b><small>'+sub+'</small></span></button><button role="switch" aria-checked="'+(id==='aperture')+'" class="switch" aria-label="'+name+'" id="switch-'+id+'"></button>';
 $('list').appendChild(el);
}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
let engine;
try{engine=createViewer()}catch(e){$('status').textContent='Visualização 3D indisponível. Ative o WebGL 2 e recarregue a página. '+e.message;throw e}
$('status').hidden=true;
if(location.hash==='#qa'){window.hst=engine;engine.ready=true}

const infos={
 aperture:['Tampa frontal','A tampa abre até 105°. Observe o espelho secundário e suas quatro hastes. Selecione “Ver sistema óptico” para examinar os dois espelhos.'],
 battery:['Módulo de baterias · Baia 2','Esta porta dá acesso a três baterias de níquel-hidrogênio. Na SM4, a equipe trocou os módulos das baias 2 e 3.'],
 data:['Comandos e dados · Baia 10','A unidade de controle e processamento de dados gira com a porta. Ela transmite comandos aos instrumentos e formata os dados científicos.'],
 wfc3:['Câmera de campo amplo 3','O radiador branco desliza junto com a câmera. A WFC3 substituiu a WFPC2 em 2009 e observa o ultravioleta, a luz visível e o infravermelho próximo.'],
 cos:['Espectrógrafo COS e câmera ACS','O COS substituiu o COSTAR na baia axial 4. Na SM4, a câmera avançada para levantamentos (ACS) recebeu novos componentes eletrônicos na baia 3.'],
 stis:['STIS e NICMOS','A equipe reparou o espectrógrafo de imagem STIS na baia 1. O NICMOS, que reúne câmera e espectrômetro de infravermelho próximo, permaneceu na baia 2.'],
 optics:['Conjunto óptico','Nesta vista, o casco e o anteparo principal ficam ocultos. O espelho primário reflete a luz para o secundário convexo, que a devolve pela abertura central.'],
 primary:['Espelho primário · 2,40 m','O espelho côncavo com revestimento de alumínio e fluoreto de magnésio coleta a luz. A abertura central dá passagem à luz que segue para os instrumentos científicos.'],
 secondary:['Espelho secundário · 0,31 m','Quatro hastes sustentam o espelho convexo. A face refletora aponta para o primário e devolve o feixe pelo tubo central.'],
 solar:['Painéis solares de terceira geração','Cada asa rígida mede 7,1 × 2,6 m e tem quatro painéis com células de arseneto de gálio. A missão de manutenção 3B instalou essas asas em 2002.'],
 antenna:['Antena de alto ganho','Duas antenas parabólicas orientáveis enviam os dados científicos pelos satélites de rastreamento e retransmissão de dados da NASA.']
};
const isOptical=()=>['optics','primary','secondary'].includes(engine.focus);
let timer;
function note(t){clearTimeout(timer);$('status').textContent=t;$('status').hidden=false;timer=setTimeout(()=>$('status').hidden=true,2900)}
function sync(){
 for(const [id,name] of rows){
   const on=!!engine.target[id],btn=$('switch-'+id);
   btn.setAttribute('aria-checked',on);btn.title=(on?'Fechar ':'Abrir ')+name;
   $('row-'+id).classList.toggle('selected',engine.focus===id);
 }
 $('spin').setAttribute('aria-pressed',engine.spin);
 $('tagsToggle').setAttribute('aria-pressed',engine.tags);
 $('optics').innerHTML=icon(isOptical()?'arrow-left':'scan-eye')+'<span>'+(isOptical()?'Voltar ao telescópio':'Ver sistema óptico')+'</span>'+icon(isOptical()?'arrow-down-left':'arrow-up-right');
}
function inspect(id,open=false){
 engine.spin=false;
 if(open&&!engine.target[id])engine.toggle(id,true);
 engine.focusOn(id);
 $('callout').hidden=!infos[id];$('materials').hidden=true;
 if(infos[id]){ $('partTitle').textContent=infos[id][0];$('partInfo').textContent=infos[id][1] }
 sync();
}
function toggle(id){
 if(isOptical())inspect(id);
 engine.toggle(id);
}
engine.changed=sync;
engine.picked=(id,move)=>move?toggle(id):inspect(id);
for(const [id] of rows){
 $('switch-'+id).onclick=()=>toggle(id);
 $('show-'+id).onclick=()=>inspect(id,true);
}
$('optics').onclick=()=>inspect(isOptical()?'home':'optics');
$('collapse').onclick=()=>{
 const folded=$('inspector').classList.toggle('folded');$('collapse').setAttribute('aria-expanded',!folded);
};
$('home').onclick=$('back').onclick=()=>inspect('home');
$('plus').onclick=()=>engine.zoom(.8);$('minus').onclick=()=>engine.zoom(1.25);
$('spin').onclick=()=>engine.spin=!engine.spin;
$('tagsToggle').onclick=()=>engine.tags=!engine.tags;
$('settings').onclick=()=>$('materials').hidden=!$('materials').hidden;
$('hideMaterials').onclick=()=>$('materials').hidden=true;
$('full').onclick=async()=>{try{
 if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();
}catch{note('Este navegador não oferece o modo de tela cheia.')}};
document.onfullscreenchange=()=>{
 $('full').innerHTML=icon(document.fullscreenElement?'minimize':'maximize');
 $('full').title=document.fullscreenElement?'Sair da tela cheia':'Tela cheia';
};
$('export').onclick=async()=>{
 $('export').disabled=true;note('Preparando o GLB editável…');
 try{await engine.save();note('Modelo exportado com os painéis nas posições atuais.')}catch(e){note('Não foi possível exportar o modelo. '+e.message)}
 finally{$('export').disabled=false}
};
const values=[
 ['Exposição',engine.renderer,'toneMappingExposure',.55,1.65],
 ['Intensidade solar',engine.sun,'intensity',0,5],
 ['Luz refletida',engine.lightBalance,'value',.15,1.65],
 ['Rugosidade da manta',engine.M.foil,'roughness',.1,.72],
 ['Rugosidade do casco',engine.M.satin,'roughness',.12,.72],
 ['Rugosidade do espelho',engine.M.mirror,'roughness',.02,.62],
 ['Tom do dourado',engine.M.rail,'color'],['Tom da prata',engine.M.foil,'color']
];
const reset=[];
for(const [name,obj,key,min,max] of values){
 const lab=document.createElement('label'),input=document.createElement('input');
 lab.textContent=name;lab.appendChild(input);$('sliders').appendChild(lab);
 const color=key==='color',initial=color?'#'+obj.color.getHexString():obj[key];
 input.type=color?'color':'range';if(!color){input.min=min;input.max=max;input.step=.001;}
 input.value=initial;
 input.oninput=()=>{if(color)obj.color.set(input.value);else obj[key]=+input.value;engine.refresh()};
 reset.push(()=>{input.value=initial;input.oninput()});
}
$('revert').onclick=()=>reset.forEach(f=>f());
const modal=$('modal');
const captions=[
 ['Hubble após a liberação','19 de maio de 2009. Compare a tampa aberta, as rugas da manta dianteira, os painéis mais lisos das baias e as duas asas solares rígidas.'],
 ['Liberação sobre a Terra','A vista lateral revela a mudança de diâmetro, as hastes das antenas e os tons quentes da luz refletida pela Terra.'],
 ['Antepara traseira','Do ônibus espacial Atlantis, é possível ver o anel de captura central, os suportes radiais e o verso claro das asas solares.'],
 ['Portas das baias axiais','Na terceira caminhada espacial, a equipe retirou o COSTAR para instalar o COS. Compare as portas duplas, o revestimento interno escuro e os corrimãos dourados.'],
 ['Equipamentos de manutenção','Michael Good durante a SM4. Observe as dobras da manta térmica, as alças, os conectores e o trajeto dos cabos.'],
 ['Espelho primário','Antes da instalação, o revestimento refletia os técnicos com nitidez. A tampa central servia para os testes em solo e foi retirada antes do voo.']
];
let photoIndex=0,files;
function showPhoto(i){
 files??=JSON.parse($('photoData').textContent);
 photoIndex=(i+files.length)%files.length;
 const f=files[photoIndex],[title,body]=captions[photoIndex];
 $('dialogTitle').textContent='Fotos da missão · NASA';modal.className='photos';
 $('content').innerHTML='<div class="image"><img alt="'+title+'"></div><div class="description"><h2>'+title+'</h2><p>'+body+'</p><div class="pager"><button id="prev" aria-label="Foto anterior">'+icon('arrow-left')+'</button><span>0'+(photoIndex+1)+' / 06</span><button id="next" aria-label="Próxima foto">'+icon('arrow-right')+'</button><a target="_blank" rel="noopener" href="'+f.url+'">Fonte da NASA ↗</a></div></div>';
 const img=$('content').querySelector('img');
 img.src=f.src;
 img.className=photoIndex<2?'reframed':'';
 img.title='Alternar entre detalhe e foto inteira';
 img.onclick=()=>img.classList.toggle(photoIndex<2?'reframed':'detail');
 $('prev').onclick=()=>showPhoto(photoIndex-1);$('next').onclick=()=>showPhoto(photoIndex+1);
 if(!modal.open){modal.show();engine.resize(true)}
}
$('photos').onclick=()=>{
 if(modal.open){modal.close();return}
 const i=({stis:3,cos:3,battery:4,data:4,wfc3:4,optics:5,primary:5,secondary:5})[engine.focus];
 showPhoto(i??photoIndex);
};
$('help').onclick=()=>{
 modal.close();modal.className='';
 $('dialogTitle').textContent='Controles do modelo';
 $('content').innerHTML='<div class="description"><p><strong>Explorar.</strong> Arraste ou use as setas para girar. Ajuste o zoom com a roda do mouse ou o gesto de pinça. Arraste com o botão direito ou com dois dedos para deslocar a vista. Pressione Home para ver o telescópio inteiro.</p><p><strong>Inspecionar.</strong> Selecione o nome de um painel para aproximar a vista e abri-lo. Use o interruptor ou clique na própria peça para abri-la ou fechá-la sem mudar a vista. “Ver sistema óptico” isola o conjunto de espelhos.</p><p><strong>Editar.</strong> Ajuste os acabamentos e a iluminação nos controles de materiais. O botão de download salva o modelo completo em GLB para edição em 3D, com os materiais e as posições atuais dos painéis. As luzes e as sondas de reflexão ficam no visualizador.</p><p><strong>Sobre o modelo.</strong> A reconstrução usa fotos da NASA, o <a target="_blank" rel="noopener" href="https://science.nasa.gov/wp-content/uploads/2023/06/sm4mediaguide.pdf#page=89">guia da SM4</a> e os <a target="_blank" rel="noopener" href="https://asd.gsfc.nasa.gov/archive/sm4/multimedia/gallery1.html">diagramas das baias do Centro Goddard</a>. Os componentes internos, as dobras, o curso das dobradiças e a iluminação são aproximações. O campo de estrelas é ilustrativo.</p></div>';
 modal.showModal();
};
modal.addEventListener('close',()=>{if(modal.classList.contains('photos'))engine.resize(true)});
$('closeModal').onclick=()=>modal.close();
setupObservation(engine,icon);
document.addEventListener('keydown',e=>{
 if(document.body.classList.contains('inSpace'))return;
 if(e.key==='Escape'){if(modal.open)modal.close();else if(!$('materials').hidden)$('materials').hidden=true;else inspect('home');return}
 if(e.target.tagName==='INPUT')return;
 if(modal.open){
   if(modal.classList.contains('photos')&&['ArrowLeft','ArrowRight'].includes(e.key))showPhoto(photoIndex+(e.key==='ArrowLeft'?-1:1));
   return;
 }
 const actions={Home:()=>inspect('home'),'+':()=>engine.zoom(.8),'=':()=>engine.zoom(.8),'-':()=>engine.zoom(1.25),
 ArrowLeft:()=>engine.rotate(-14,0),ArrowRight:()=>engine.rotate(14,0),ArrowUp:()=>engine.rotate(0,-14),ArrowDown:()=>engine.rotate(0,14)};
 if(actions[e.key]){e.preventDefault();actions[e.key]()}
});
sync();
