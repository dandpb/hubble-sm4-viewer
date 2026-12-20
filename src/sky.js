import * as T from 'three';
const $=id=>document.getElementById(id);
const D=Math.PI/180;
const V=(...p)=>new T.Vector3(...p);
const wrap=x=>((x%360)+360)%360;
const clamp=T.MathUtils.clamp;
const vector=(a,d)=>V(Math.cos(d*D)*Math.cos(a*D),Math.cos(d*D)*Math.sin(a*D),Math.sin(d*D));
function basis(ra,dec){
 const p=vector(ra,dec),r=V(Math.sin(ra*D),-Math.cos(ra*D),0);
 return {p,r,u:r.clone().cross(p)};
}
function coords(v){return {ra:wrap(Math.atan2(v.y,v.x)/D),dec:Math.asin(clamp(v.z,-1,1))/D}}
function angle(a,b){return vector(a.ra,a.dec).angleTo(vector(b.ra,b.dec))/D}

// Clone the articulated assembly for observing. The inspection pose and all
// user changes stay on the original. Both scenes share the same GPU buffers.
function spacecraft(engine){
 const {renderer,model,scene}=engine,canvas=$('orbiter'),ctx=canvas.getContext('2d');
 const view=new T.Scene(),craft=model.clone(true);
 craft.traverse(o=>{
   o.visible=true;
   const j=o.userData.joint;
   if(j)o[j.prop][j.axis]=j.rest+(j.id==='aperture'?j.travel:0);
 });
 view.add(craft);view.environment=scene.environment;view.environmentIntensity=.38;
 for(const o of scene.children)if(o.isLight){
   const lamp=o.clone();lamp.castShadow=false;view.add(lamp);
 }
 const camera=new T.OrthographicCamera(-9.6,9.6,9.6,-9.6,.1,60);
 camera.position.z=24;
 const z=V(0,0,1),last=new T.Quaternion(0,0,0,0);
 return function paint(dx,dy,lag,roll,force=false){
   const axis=V(dx,dy,-.59*Math.hypot(dx,dy)).normalize();
   const xx=V(.25,-1,-.12).projectOnPlane(axis).normalize();
   const yy=axis.clone().cross(xx);
   const base=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xx,yy,axis));
   base.multiply(new T.Quaternion().setFromAxisAngle(z,Math.PI+roll+.45));
   craft.quaternion.copy(base).premultiply(new T.Quaternion().setFromUnitVectors(axis,axis.clone().add(lag).normalize()));
   if(!force&&Math.abs(last.dot(craft.quaternion))>.999997)return;
   last.copy(craft.quaternion);
   const rect=renderer.getViewport(new T.Vector4()),ratio=renderer.getPixelRatio();
   const length=Math.min(canvas.width,renderer.domElement.width,renderer.domElement.height);
   renderer.setViewport(0,0,length/ratio,length/ratio);
   renderer.render(view,camera);renderer.setViewport(rect);
   ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(renderer.domElement,0,renderer.domElement.height-length,length,length,0,0,canvas.width,canvas.height);
 };
}
const names=[
 ['Sirius',101.287,-16.716],['Vega',279.235,38.784],['Antares',247.352,-26.432],['Altair',297.696,8.868],
 ['Arcturus',213.915,19.183],['Regulus',152.093,11.967],['Spica',201.298,-11.16],['Betelgeuse',88.793,7.407],
 ['Rigel',78.634,-8.202],['Aldebaran',68.98,16.509],['Deneb',310.358,45.28],['Canopus',95.988,-52.696],
 ['Acrux',186.65,-63.099],['Rigil Kentaurus',219.90,-60.83],['Polaris',37.955,89.264],
 ['Fomalhaut',344.41,-29.62],['Capella',79.17,45.998],['Achernar',24.43,-57.24],['Procyon',114.82,5.22],
 ['Pólux',116.33,28.026],['Dubhe',165.93,61.75],['Denebola',177.26,14.57],['Alnair',332.06,-46.96],
 ['Kaus Australis',276.043,-34.385],['Nunki',283.82,-26.30],['Rasalhague',263.73,12.56],['Shaula',263.40,-37.10],
 ['Mirfak',51.08,49.86],['Alpheratz',2.095,29.09],['Alkaid',206.885,49.31],['Hadar',210.96,-60.37]
].map(([name,a,d])=>[name,vector(a,d)]);
function gridPaths(){
 const paths=[];
 for(let a=0;a<360;a+=15)paths.push(Array.from({length:61},(_,i)=>vector(a,i*3-90)));
 for(let d=-75;d<90;d+=15)paths.push(Array.from({length:121},(_,i)=>vector(i*3,d)));
 return paths;
}
export function createSky(engine,data,onPoint){
 const {catalog}=data;
 const canvas=$('chart'),ctx=canvas.getContext('2d',{alpha:false}),craft=spacecraft(engine);
 const background=document.createElement('canvas'),bg=background.getContext('2d');
 const stars=data.stars.map(([ra,dec,m,c])=>[vector(ra,dec),m,c,{ra,dec,m}]);
 // Labels are coarse positions. Anchor each to its nearest bright XHIP source.
 for(const [name,v] of names){
   const best=stars.slice(0,600).reduce((a,b)=>a[0].dot(v)>b[0].dot(v)?a:b);
   if(best[0].dot(v)>Math.cos(.15*D))best[3].name=name;
 }
 function starTarget(s){
   return {...s,name:s.name||'Estrela do catálogo',kind:'Catálogo XHIP · Magnitude '+s.m.toFixed(2).replace('.',','),
     note:'A estrela central segue a posição do catálogo XHIP. O brilho, os picos de difração e o fundo são simulados.'};
 }
 const lines=data.lines.map(line=>line.map(([a,d])=>vector(a,d)));
 const grid=gridPaths();
 let active=false,current=catalog[0],goal=current,previous=current,started=0,travel=0;
 let W,H,w,h,cx,cy,f,panorama,hardware,fov=91,showLines=true,showGrid=false,frame=0,pins=[],sources=[];
 let pointer=null,aligned=true;
 const texture=new Image();
 texture.onload=()=>{
   const c=document.createElement('canvas');c.width=texture.width;c.height=texture.height;
   const g=c.getContext('2d');g.drawImage(texture,0,0);
   panorama=g.getImageData(0,0,c.width,c.height);render();
 };
 texture.src=data.galaxy;
 function update(){
   if(!active)return;
   const rect=$('expanse').getBoundingClientRect();
   W=rect.width;H=rect.height;
   if(W<1||H<1)return;
   const mobile=innerWidth<=800;
   w=mobile?W:$('console').getBoundingClientRect().left;
   h=H;
   const dpr=Math.min(2,Math.max(1.25,devicePixelRatio));
   canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
   cx=w*(mobile?.52:.535);cy=h*(mobile?.45:.47);
   const size=Math.min(w*.414,h*.42,410);
   const x=w*.205,y=h*.715;
   hardware={x,y,size};
   Object.assign($('orbiter').style,{width:size+'px',height:size+'px',left:x-size/2+'px',top:y-size/2+'px'});
   Object.assign($('skyAim').style,{left:cx+'px',top:cy+'px'});
   const status=$('aimStatus');status.style.left=x+'px';status.style.top=(y+size*.41)+'px';
   $('skyDock').style.left=w*.55+'px';
   render(true);
 }
 function unproject(x,y){
   const {p,r,u}=basis(current.ra,current.dec),a=(x-cx)/f,b=(cy-y)/f,t=(a*a+b*b)/4;
   return coords(p.multiplyScalar(1-t).addScaledVector(r,a).addScaledVector(u,b).normalize());
 }
 // Inverse stereographic projection, J2000. NASA's sky texture is centered
 // at zero hours. Right ascension increases to the left when north is up.
 function diffuse({p,r,u},quick){
   ctx.fillStyle='#040914';ctx.fillRect(0,0,W,H);
   if(!panorama)return;
   const s=Math.min(1,(quick?350:940)/W);
   const bw=background.width=Math.ceil(W*s),bh=background.height=Math.ceil(H*s);
   const pixels=bg.createImageData(bw,bh),out=pixels.data,{width:tw,height:th,data:img}=panorama;
   for(let j=0,k=0;j<bh;j++){
     const y=(cy-j/s)/f;
     for(let i=0;i<bw;i++,k+=4){
       const x=(i/s-cx)/f,q=(x*x+y*y)*.25,t=1-q;
       const a=Math.atan2(p.y*t+r.y*x+u.y*y,p.x*t+r.x*x+u.x*y);
       const d=Math.asin(clamp((p.z*t+u.z*y)/(1+q),-1,1));
       const sx=(.5-a/(2*Math.PI))*tw+tw-.5,sy=clamp((.5-d/Math.PI)*th-.5,0,th-1);
       const ix=Math.floor(sx)%tw,iy=Math.floor(sy),tx=sx%1,ty=sy%1;
       const l=4*(ix+iy*tw),right=l+(ix===tw-1?4-4*tw:4),n=iy===th-1?0:tw*4;
       const top=(img[l]+img[l+1])*(1-tx)+(img[right]+img[right+1])*tx;
       const bottom=(img[l+n]+img[l+n+1])*(1-tx)+(img[right+n]+img[right+n+1])*tx;
       const m=Math.max(0,(top*(1-ty)+bottom*ty)*.5-10);
       out[k]=4+.32*m;out[k+1]=10+.366*m;out[k+2]=22+.47*m;out[k+3]=255;
     }
   }
   bg.putImageData(pixels,0,0);
   ctx.drawImage(background,0,0,W,H);
 }
 function path(points,project){
   let prev=null;
   for(const v of points){
     const pt=project(v,240);
     if(pt&&prev&&Math.hypot(pt[0]-prev[0],pt[1]-prev[1])<W*.55){
       ctx.moveTo(...prev);ctx.lineTo(...pt);
     }
     prev=pt;
   }
 }
 function render(force=false){
   if(!active||!W)return;
   const b=basis(current.ra,current.dec);
   f=.25*w/Math.tan(fov*D/4);
   $('fov').value=Math.round(fov)+'°';
   const project=(v,margin=1)=>{
     const divisor=1+v.dot(b.p);if(divisor<.08)return null;
     const k=2*f/divisor,x=cx+k*v.dot(b.r),y=cy-k*v.dot(b.u);
     return x<-margin||x>W+margin||y<-margin||y>H+margin?null:[x,y];
   };
   diffuse(b,!aligned||!!pointer);
   const count=Math.min(w/900,1.3);
   ctx.lineWidth=.85;
   if(showGrid){
     ctx.beginPath();for(const pts of grid)path(pts,project);
     ctx.strokeStyle='rgba(143,174,207,.25)';ctx.setLineDash([2,5]);ctx.stroke();ctx.setLineDash([]);
   }
   if(showLines){
     ctx.beginPath();for(const pts of lines)path(pts,project);
     ctx.strokeStyle='rgba(149,194,247,.32)';ctx.stroke();
   }
   sources=[];
   for(let i=stars.length-1;i>=0;i--){
     const [v,m,ci]=stars[i],point=project(v,4);if(!point)continue;
     const [x,y]=point;
     sources.push({x,y,s:stars[i][3]});
     const radius=(.54+Math.pow(Math.max(0,(6.4-m)/6.4),2.4)*2.08)*(.8+count*.28);
     const color=ci>1.1?'255,209,165':ci>.45?'255,241,216':'194,218,255';
     if(m<3.3){
       const glow=ctx.createRadialGradient(x,y,0,x,y,radius*6);
       glow.addColorStop(0,'rgba('+color+',.62)');glow.addColorStop(.25,'rgba('+color+',.13)');glow.addColorStop(1,'rgba('+color+',0)');
       ctx.fillStyle=glow;ctx.fillRect(x-6*radius,y-6*radius,12*radius,12*radius);
     }
     ctx.fillStyle='rgba('+color+','+clamp(1.49-m*.157,.28,1)+')';
     ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
   }
   const {x,y,size}=hardware;
   const dx=cx-x,dy=y-cy,dist=Math.hypot(dx,dy),a=size*.32/dist,stop=1-55/dist;
   if(stop>a){
     ctx.setLineDash([4,6]);ctx.lineWidth=1.25;
     ctx.beginPath();ctx.moveTo(x+dx*a,y-dy*a);ctx.lineTo(x+dx*stop,y-dy*stop);
     ctx.strokeStyle=aligned?'#ffc260ac':'#ffc26047';ctx.stroke();ctx.setLineDash([]);
   }
   const skip=(x1,y1)=>Math.hypot(x1-x,y1-y)<size*.40||Math.hypot(x1-cx,y1-cy)<79||x1>w-75||y1>h-74||y1<42;
   const taken=[];
   ctx.shadowColor='#030913';ctx.shadowBlur=5;ctx.font='500 12px Inter';pins=[];
   for(const item of catalog){
     const point=project(vector(item.ra,item.dec));if(!point)continue;
     const [sx,sy]=point;
     pins.push({sx,sy,item});
     if(item===goal&&aligned)continue;
     ctx.lineWidth=1.2;ctx.strokeStyle='#ffc260';ctx.beginPath();ctx.arc(sx,sy,9,0,2*Math.PI);ctx.stroke();
     ctx.fillStyle='#ffd27d';ctx.beginPath();ctx.arc(sx,sy,3,0,2*Math.PI);ctx.fill();
     if(!skip(sx,sy)){ctx.fillText(item.id,sx+14,sy+4);taken.push(point)}
   }
   ctx.font='500 '+(w<540?10:12)+'px Inter';ctx.fillStyle='#b8c9e1';
   for(const [name,v] of names){
     const point=project(v);if(!point)continue;
     const [sx,sy]=point;if(skip(sx,sy)||taken.some(([x,y])=>Math.abs(x-sx)<85&&Math.abs(y-sy)<22))continue;
     const star=sources.find(p=>p.s.name===name);
     if(star)star.labelWidth=ctx.measureText(name).width+12;
     ctx.fillText(name,sx+10,sy+4);taken.push(point);
   }
   ctx.shadowBlur=0;
   const lag=V();if(!aligned){
     const dv=vector(previous.ra,previous.dec);
     lag.set(dv.dot(b.r),dv.dot(b.u),0).multiplyScalar(1.85*(1-clamp((performance.now()-started)/travel,0,1)));
   }
   craft(dx,dy,lag,.39*Math.sin(current.ra*D)+current.dec*.003,force);
 }
 function status(moving){
   aligned=!moving;
   $('aimStatus').classList.toggle('moving',moving);
   $('aimStatus').lastElementChild.textContent=moving?'Apontando':'Em posição';
   $('skyLabel').textContent=moving?'':(goal.id||goal.name||'Campo livre');
 }
 function point(item,animate=true){
   cancelAnimationFrame(frame);
   let match=catalog.find(c=>angle(c,item)<.00014);
   if(!match&&animate&&!item.name){
     const direction=vector(item.ra,item.dec),limit=Math.cos(.00014*D);
     const hit=stars.find(([v])=>v.dot(direction)>limit);
     if(hit)match=starTarget(hit[3]);
   }
   previous=current;goal=match||item;
   const arc=angle(current,goal);
   onPoint(goal,arc);
   if(!active||!animate||arc<.001||matchMedia('(prefers-reduced-motion: reduce)').matches){
     current=goal;status(false);render();return;
   }
   started=performance.now();travel=clamp(600+arc*7,700,1710);status(true);
   const from=vector(previous.ra,previous.dec),to=vector(goal.ra,goal.dec);
   const rotation=new T.Quaternion().setFromUnitVectors(from,to);
   const tick=now=>{
     if(!active)return;
     const t=clamp((now-started)/travel,0,1);
     if(t>=1){current=goal;status(false);render();return}
     current=coords(from.clone().applyQuaternion(new T.Quaternion().slerp(rotation,T.MathUtils.smootherstep(t,0,1))));
     render();frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(tick);
 }
 function zoom(v){fov=clamp(fov*v,15,156);render()}
 canvas.onpointerdown=e=>{
   if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);
   pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:current};
 };
 canvas.onpointermove=e=>{
   if(!pointer||e.pointerId!==pointer.id)return;
   const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
   if(pointer.drag||Math.hypot(dx,dy)>4){
     pointer.drag=true;
     const dec=clamp(pointer.start.dec+dy/f/D,-90,90);
     point({ra:wrap(pointer.start.ra+dx/(f*D*Math.max(.22,Math.cos(pointer.start.dec*D)))),dec},false);
   }
 };
 canvas.onpointercancel=()=>{pointer=null;render()};
 canvas.onpointerup=e=>{
   if(!pointer||e.pointerId!==pointer.id)return;
   const drag=pointer.drag;pointer=null;
   if(drag){render();return}
   const rect=canvas.getBoundingClientRect(),sx=e.clientX-rect.left,sy=e.clientY-rect.top;
   const hit=pins.find(p=>Math.hypot(p.sx-sx,p.sy-sy)<16);
   if(hit)return point(hit.item);
   let nearest,dist=Infinity;
   for(const p of sources){
     const dx=sx-p.x,dy=sy-p.y,d=Math.hypot(dx,dy);
     if(p.labelWidth&&dx>=8&&dx<=p.labelWidth&&Math.abs(dy)<=9)return point(starTarget(p.s));
     if(d<(p.s.name?10:p.s.m<3?6:3.5)&&d<dist){nearest=p.s;dist=d}
   }
   point(nearest?starTarget(nearest):unproject(sx,sy));
 };
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.0015,-.4,.4)))};
 canvas.onkeydown=e=>{
   if(!active||$('observing').dataset.step!=='map')return;
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(delta){e.preventDefault();point(unproject(cx+delta[0]*20,cy+delta[1]*20),false)}
   if(e.key==='+'||e.key==='=')zoom(.8);
   if(e.key==='-')zoom(1.25);
 };
 $('skyPlus').onclick=()=>zoom(.8);$('skyMinus').onclick=()=>zoom(1.25);
 $('skyGrid').onclick=()=>{$('skyGrid').setAttribute('aria-pressed',showGrid=!showGrid);render()};
 $('skyLines').onclick=()=>{$('skyLines').setAttribute('aria-pressed',showLines=!showLines);render()};
 $('skyRandom').onclick=()=>point({ra:360*Math.random(),dec:Math.asin(Math.random()*2-1)/D});
 new ResizeObserver(update).observe($('expanse'));
 return {point,update,get aligned(){return aligned},get target(){return goal},
   start(){active=true;status(false);current=goal;update()},
   stop(){active=false;cancelAnimationFrame(frame);pointer=null}
 };
}
