import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {createTools,batch} from './parts.js';
import {materials,lightField,seed} from './finishes.js';
import {buildAft} from './aft.js';
import {buildBelt} from './belt.js';
import {buildOptics} from './optics.js';
import {buildAppendages} from './appendages.js';

const $=id=>document.getElementById(id);
const V=(...v)=>new T.Vector3(...v);
function sky(){
 const cvs=$('sky'), w=cvs.width=innerWidth*2,h=cvs.height=innerHeight*2,ctx=cvs.getContext('2d');
 const light=ctx.createRadialGradient(w*.46,h*.48,0,w*.46,h*.48,Math.max(w*.64,h*.82));
 light.addColorStop(0,'#152239');light.addColorStop(.48,'#0a111f');light.addColorStop(1,'#03060c');
 ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
 const rnd=seed(205);
 for(let i=0;i<Math.round(w*h/2400);i++){
   const x=rnd()*w,y=rnd()*h,r=.36+Math.pow(rnd(),9)*1.55;
   ctx.fillStyle='rgba(204,224,255,'+(.14+rnd()*.6)+')';
   if(r>1.77){ctx.shadowColor='#98c8ff';ctx.shadowBlur=6;}
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();ctx.shadowBlur=0;
 }
}
function facing(dir,up){
 return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(V(...dir),V(),V(...up)));
}
function diagonal(dir,angle){
 const n=V(...dir).normalize(),a=V(0,0,1).projectOnPlane(n).normalize(),b=V().crossVectors(n,a);
 return facing(dir,a.multiplyScalar(Math.sin(angle)).addScaledVector(b,-Math.cos(angle)).toArray());
}
export function createViewer(){
 const canvas=$('scene');
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.78;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.08,95);
 const env=lightField(),pmrem=new T.PMREMGenerator(renderer);
 const light=pmrem.fromEquirectangular(env);
 scene.environment=light.texture;scene.environmentIntensity=.305;pmrem.dispose();env.dispose();
 const M=materials(),api=createTools(M),{group,motions,pose}=api;
 const lightBalance={value:scene.environmentIntensity};
 const model=group(scene,'Hubble Space Telescope • SM4 (2009)');
 const parts=buildOptics(model,api);
 buildBelt(model,api);buildAppendages(model,api);buildAft(model,api);
 batch(model);
 const sun=new T.DirectionalLight(0xfff4df,3.15),rim=new T.DirectionalLight(0x97bfff,1.6);
 sun.position.set(4,13,9);
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.011;sun.shadow.bias=-.00013;
 Object.assign(sun.shadow.camera,{near:2,far:31,left:-8,right:8,top:9,bottom:-9});
 sun.shadow.camera.updateProjectionMatrix();
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 let shadowKey;
 rim.position.set(-4,2,-6);
 const lamp=new T.DirectionalLight(0xfff9ef,1.5);
 const hemi=new T.HemisphereLight(0xe4eeff,0xabbded,.33);
 scene.add(sun,rim,lamp,hemi);
 const cubeRT=new T.WebGLCubeRenderTarget(512,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 const probe=new T.CubeCamera(.036,29,cubeRT);
 probe.position.set(.68,0,-1.941);
 const mirrors=[];parts.ota.traverse(o=>{if(o.material===M.mirror)mirrors.push(o)});
 // Sample the local cube at native resolution for the polished mirror.
 const shutter={value:1};
 M.mirror.onBeforeCompile=shader=>{
   shader.uniforms.nearby={value:cubeRT.texture};shader.uniforms.shutter=shutter;
   shader.fragmentShader='uniform samplerCube nearby;uniform float shutter;\n'+shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',
     T.ShaderChunk.envmap_physical_pars_fragment.replace('textureCubeUV( envMap, envMapRotation * reflectVec, roughness )',
       'shutter*textureLod( nearby, reflectVec, clamp((roughness-0.05)*12.0, 0.65, 7.0) )'));
 };
 let lastProbe=-1;
 function reflect(a){
   if(lastProbe===a)return;
   mirrors.forEach(o=>o.visible=false);
   const old=scene.background;scene.background=scene.environment;probe.update(renderer,scene);scene.background=old;
   mirrors.forEach(o=>o.visible=true);
   M.mirror.envMapIntensity=1;
   lastProbe=a;
 }
 const state=Object.fromEntries(Object.keys(motions).map(k=>[k,k==='aperture'?1:0]));
 const target={...state};for(const k of Object.keys(state))pose(k,state[k]);
 const look=V(),q=new T.Quaternion();
 let distance=30,width,height,areaW,areaH,focus='home',travel=null,dirty=true,spin=false,showTags=false;
 let changed=()=>{},picked=()=>{};
 const pins=[
  ['Tampa frontal',[0,-2.36,0],'aperture',motions.aperture[0].object],
  ['Para-sol',[1.3,.86,3.86],'optics'],
  ['Painel solar',[-4.9,-.56,.45],'solar'],
  ['Antena de alto ganho',[0,5.1,-1],'antenna'],
  ['Baias de equipamentos',[1.36,1.58,-2.2],'data'],
  ['Seção traseira',[1.86,.76,-5.31],'stis'],
  ['Espelho primário',[.73,.43,-1.99],'primary'],
  ['Espelho secundário',[0,0,2.88],'secondary'],
  ['Anteparo central',[0,.24,.3],'optics']
 ].map(([txt,pos,id,parent=model],i)=>{
   const b=document.createElement('button');b.className='pin';b.textContent=txt;b.hidden=true;
   b.onclick=()=>picked(id,false);$('tags').appendChild(b);
   return {p:V(...pos),b,parent,optical:i>=6};
 });
 const optics=()=>['optics','primary','secondary'].includes(focus);
 function positionLabels(){
   const occupied=[];
   for(const {b,p,parent,optical} of pins){
     b.hidden=true;if((!showTags&&!optics())||optical!==optics())continue;
     const point=parent.localToWorld(p.clone()),screen=point.clone().project(camera);
     const x=(screen.x+1)*width/2,y=(1-screen.y)*height/2;
     if(screen.z>1||screen.z<0||x<75||x>areaW-70||y<92||y>areaH-68||occupied.some(a=>Math.abs(a.x-x)<142&&Math.abs(a.y-y)<38))continue;
     if(!optical&&point.x*point.x+point.y*point.y<5&&point.x*camera.position.x+point.y*camera.position.y<0)continue;
     occupied.push({x,y});b.style.left=x+'px';b.style.top=y+'px';b.hidden=false;
   }
 }
 const preset=key=>{
   const mobile=width<=800,k=Math.max(1,(mobile?1.19:1.01)*height/areaW);
   const aiming=(p,v,d,up=[0,0,1])=>({p:V(...p),q:facing(v,up),d:d*k});
   switch(key){
     case 'aperture':return aiming([0,.4,5.48],[.135,-.105,1],11.7,[0,1,0]);
     case 'battery':return aiming([-.61,-2.02,-2.29],[-.42,-1,.16],5.8);
     case 'data':return aiming([-2.15,.41,-2.28],[-.87,.71,.21],6.05);
     case 'cos':return aiming([-1.68,0,-5.22],[-1,.023,-.165],7.35);
     case 'stis':return aiming([1.68,0,-5.22],[1,-.023,-.165],7.35);
     case 'wfc3':return aiming([0,-2.45,-3.58],[.67,-.74,.49],6.48);
     case 'solar':return aiming([-4.8,0,-1],[-.38,1,.49],16.9);
     case 'antenna':return aiming([0,4.5,-1],[.71,.49,.67],6,[0,1,0]);
     case 'optics':return {p:V(0,0,.5),q:diagonal([.71,.45,.8],.43),d:11.9*Math.max(1,(mobile?1.32:1.46)*height/areaW)};
     case 'primary':return aiming([0,0,-1.94],[.43,-.29,1],7.54,[0,1,0]);
     case 'secondary':return aiming([0,0,2.72],[.26,.08,-1],3.57,[0,1,0]);
     case 'photo':return {p:V(0,0,.51),q:diagonal([.85,.52,-.53],.48),d:Math.max(26,35*areaH/areaW)};
     default:return {p:V(0,0,mobile?.15:.55),q:diagonal([.86,.57,-.57],mobile?.75:.43),d:Math.max(mobile?33*height/Math.max(120,areaH-94):29.8,(mobile?30.1:36.5)*height/areaW)};
   }
 };
 function focusOn(id,immediate=false){
   const prev=optics();focus=id;
   if(optics()!==prev){
     model.children.forEach(o=>o.visible=!optics()||o===parts.ota);lastProbe=-1;
   }
   const t=preset(id);
   if(immediate||matchMedia('(prefers-reduced-motion: reduce)').matches){
     q.copy(t.q);look.copy(t.p);distance=t.d;travel=null;
   }else travel={from:{q:q.clone(),p:look.clone(),d:distance},t,start:performance.now()};
   dirty=true;
 }
 function resize(retain=false){
   const prior=areaW;
   width=innerWidth;height=innerHeight;
   const mobile=width<=800,box=$('inspector').getBoundingClientRect();
   document.documentElement.style.setProperty('--panelH',box.height+'px');
   const showing=$('modal').open&&$('modal').classList.contains('photos');
   areaW=mobile?width:(showing?$('modal').getBoundingClientRect().left:box.left)-6;
   areaH=mobile?height-box.height-62:height;
   renderer.setPixelRatio(Math.min(devicePixelRatio>1?devicePixelRatio:1.35,2));
   renderer.setSize(width,height,false);sky();
   camera.setViewOffset(width,height,(width-areaW)*.5,(height-areaH)*.5-(mobile?43:0),width,height);
   camera.updateProjectionMatrix();
   if(retain===true&&prior){
     distance*=prior/areaW;travel=null;dirty=true;
   }else focusOn(focus,true);
 }
 function draw(){
   camera.position.set(0,0,distance).applyQuaternion(q).add(look);
   camera.quaternion.copy(q);camera.updateMatrixWorld();
   lamp.position.set(-.43,.37,1).applyQuaternion(q);
   lamp.intensity=focus==='home'||focus==='photo'?.34:optics()?2.9:1.87;
   scene.environmentIntensity=lightBalance.value*(optics()?1.53:1);
   const key=[...Object.values(state),optics()].join(',');
   if(shadowKey!==key){renderer.shadowMap.needsUpdate=true;shadowKey=key;}
   model.updateMatrixWorld();
   const a=state.aperture;
   shutter.value=optics()?1:.12+.88*T.MathUtils.smoothstep(a,0,.86);
   if(lastProbe===-1){
     pose('aperture',1);model.updateMatrixWorld();reflect(1);pose('aperture',a);renderer.shadowMap.needsUpdate=true;
   }
   renderer.render(scene,camera);
   positionLabels();dirty=false;
 }
 function advance(now){
   if(travel){
     const {from,t,start}=travel,s=T.MathUtils.smootherstep(now-start,0,780);
     const arc=from.q.angleTo(t.q)*2.4*Math.sin(s*Math.PI);
     distance=T.MathUtils.lerp(from.d,t.d,s)+arc;
     q.slerpQuaternions(from.q,t.q,s);look.lerpVectors(from.p,t.p,s);dirty=true;
     if(s===1)travel=null;
   }
 }
 const anims={};
 function toggle(id,value=1-target[id]){
   target[id]=+value;
   if(matchMedia('(prefers-reduced-motion: reduce)').matches){pose(id,target[id]);state[id]=+value;delete anims[id];}
   else anims[id]={start:performance.now(),from:state[id],to:target[id]};
   changed();dirty=true;
 }
 let prev=performance.now(),paused=false;
 function frame(now){
   const dt=Math.min(.06,(now-prev)/1000);prev=now;
   if(!paused){
     for(const [id,{start,from,to}] of Object.entries(anims)){
       const s=T.MathUtils.smootherstep(now-start,0,Math.max(250,Math.abs(from-to)*1060));
       state[id]=T.MathUtils.lerp(from,to,s);pose(id,state[id]);dirty=true;if(s===1)delete anims[id];
     }
     advance(now);
     if(spin&&!travel)rotate(dt*28,0);
     if(dirty)draw();
   }
   requestAnimationFrame(frame);
 }
 function rotate(x,y){
   travel=null;q.multiply(new T.Quaternion().setFromEuler(new T.Euler(-y*.006,-x*.006,0,'YXZ'))).normalize();dirty=true;
 }
 function zoom(scale){travel=null;distance=T.MathUtils.clamp(distance*scale,.6,146);dirty=true;}
 function pan(dx,dy){look.add(V(-dx,dy,0).multiplyScalar(.5*distance/height).applyQuaternion(q));dirty=true;}
 const points=new Map();let start,dragged=false;
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
   canvas.setPointerCapture(e.pointerId);travel=null;
   points.set(e.pointerId,e);start=e;dragged=points.size>1;spin=false;changed();
 };
 const span=()=>{const [a,b]=[...points.values()];return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
 canvas.onpointermove=e=>{
   const old=points.get(e.pointerId);if(!old)return;
   const dx=e.clientX-old.clientX,dy=e.clientY-old.clientY,dist=points.size===2?span():0;
   points.set(e.pointerId,e);
   dragged||=Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)>4;
   if(!dragged)return;
   if(dist){zoom(dist/Math.max(span(),2));pan(dx*.5,dy*.5)}
   else if(e.buttons>1||e.shiftKey)pan(dx,dy);
   else rotate(dx,dy);
 };
 canvas.onpointercancel=e=>points.delete(e.pointerId);
 canvas.onpointerup=e=>{
   points.delete(e.pointerId);if(dragged||e.button!==0)return;
   const ray=new T.Raycaster();ray.setFromCamera({x:e.clientX/width*2-1,y:1-e.clientY/height*2},camera);
   const meshes=[];model.traverseVisible(o=>{if(o.isMesh)meshes.push(o)});
   let o=ray.intersectObjects(meshes,false)[0]?.object;
   while(o){
     if(o.userData.joint)return picked(o.userData.joint.id,true);
     if(o===parts.primary||o===parts.secondary)return picked(o===parts.primary?'primary':'secondary',false);
     o=o.parent;
   }
 };
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(T.MathUtils.clamp(e.deltaY*(e.deltaMode?16:1)*.0011,-.36,.36)))};
 async function save(){
   const copy=model.clone();copy.traverse(o=>o.visible=true);
   const glb=await new GLTFExporter().parseAsync(copy,{binary:true,onlyVisible:false,trs:true});
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([glb],{type:'model/gltf-binary'}));a.download='Hubble-SM4.glb';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000);
 }
 window.addEventListener('resize',resize);
 new ResizeObserver(()=>{if(width<=800)resize()}).observe($('inspector'));
 resize();draw();requestAnimationFrame(frame);
 return {model,renderer,camera,M,sun,scene,lightBalance,api,state,target,focusOn,toggle,save,resize,zoom,rotate,draw,look,
   set changed(fn){changed=fn},set picked(fn){picked=fn},
   get focus(){return focus},get spin(){return spin},set spin(v){spin=v;changed()},
   get tags(){return showTags},set tags(v){showTags=v;dirty=true;changed()},
   get busy(){return !!travel||Object.keys(anims).length>0||dirty},
   set pause(v){paused=v},refresh(){lastProbe=-1;dirty=true},
   setPose(id,v){delete anims[id];pose(id,v);state[id]=v;target[id]=v;dirty=true;changed()}
 };
}
