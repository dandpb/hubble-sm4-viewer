import * as T from 'three';
export function seed(s=123){
  return ()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
}
// Tileable folded height field. Slopes, not colour, describe the creases so
// the reflected light travels over them as the viewer and panel move.
function blanket(){
  const n=512,rnd=seed(6511),f=new Float32Array(n*n);
  const smooth=t=>t*t*(3-2*t);
  for(const count of [5,10,20,40,80,160]){
    const lattice=Array.from({length:count*count},()=>rnd()*2-1);
    const val=(x,y)=>lattice[(x%count)+(y%count)*count];
    for(let i=0;i<n*n;i++){
      const x=i%n*count/n,y=(i/n|0)*count/n,a=x|0,b=y|0,s=smooth(x-a),t=smooth(y-b);
      const h=(1-t)*((1-s)*val(a,b)+s*val(a+1,b))+t*((1-s)*val(a,b+1)+s*val(a+1,b+1));
      f[i]+=(.6*h+Math.abs(h)*.55-.06*Math.exp(-h*h*135))*Math.pow(5/count,1.28);
    }
  }
  const c=document.createElement('canvas');c.width=c.height=n;
  const ctx=c.getContext('2d'),im=ctx.createImageData(n,n),d=im.data;
  const h=(x,y)=>f[(x+n)%n+n*((y+n)%n)];
  for(let i=0;i<n*n;i++){
    const x=i%n,y=i/n|0;
    const v=new T.Vector3(5*(h(x-1,y)-h(x+1,y)),5*(h(x,y+1)-h(x,y-1)),1).normalize();
    d.set([(1+v.x)*127.5,(1+v.y)*127.5,(1+v.z)*127.5,255],i*4);
  }
  ctx.putImageData(im,0,0);
  const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;return map;
}
export function materials(){
  const m={},norm=blanket();
  function finish(key,name,color,metalness,roughness,extra={}){
    const mat=new T.MeshStandardMaterial({color,metalness,roughness,...extra});mat.name=name;m[key]=mat;
  }
  const ripple=k=>({normalMap:norm,normalScale:new T.Vector2(k,k)});
  finish('foil','Aluminized thermal blanket',0xf4f6ff,.94,.19,ripple(.83));
  finish('satin','Silver insulation quilt',0xd0d9e3,.9,.252,ripple(.105));
  finish('silver','Aluminum panels',0xc7d0de,.86,.255);
  finish('white','White thermal paint',0xebece8,.18,.48);
  finish('dark','Graphite hardware',0x384052,.68,.37);
  finish('black','Black anodized baffle',0x111622,.3,.64);
  finish('gold','Anodized fittings',0xe59a3c,.76,.30);
  finish('rail','EVA handrails',0xffb839,.58,.32);
  finish('brass','Champagne anodizing',0xd7b475,.8,.3);
  finish('steel','Polished fasteners',0xe8edf7,.94,.21);
  finish('copper','Copper braid',0xc17339,.7,.39);
  finish('blue','Data connectors',0x285080,.6,.29);
  finish('red','Safety red',0xb9210e,.27,.43);
  finish('glass','Optical glass',0x164676,.74,.12);
  finish('kapton','Kapton',0xf89926,.75,.34,ripple(.75));
  finish('mirror','Aluminum + magnesium fluoride',0xf7fbff,.995,.028);
  finish('nobl','New Outer Blanket Layer',0xc3cedb,.9,.23,ripple(.037));
  finish('truss','Carbon composite',0x31373e,.42,.53);
  return m;
}
// Synthetic high-dynamic-range orbital reflection field. The soft horizon
// and long strips are for legibility, independent of the on-screen sky.
export function lightField(){
  const w=768,h=384,d=new Float32Array(w*h*4);
  for(let i=0;i<w*h;i++){
    const a=((i%w+.5)/w-.5)*Math.PI*2,b=((Math.floor(i/w)+.5)/h-.5)*Math.PI;
    const y=Math.sin(b),x=Math.cos(a)*Math.cos(b),z=Math.sin(a)*Math.cos(b);
    const p=y+.23*x-.12*z;
    const add=(int,r,g,b)=>{d[i*4]+=int*r;d[i*4+1]+=int*g;d[i*4+2]+=int*b};
    const peak=(v,w)=>Math.exp(-v*v/(w*w));
    add(.042+.07*(1-Math.abs(y)),.65,.79,1.16);
    add(.33*peak(p+.53,.28),.46,.69,1.04);
    add(1.55*peak(p+.36,.117),.39,.69,1.13);
    add(3.5*peak(p+.20,.029),.73,.88,1);
    add(1.2*peak(p+.86,.15),1.28,1,.73);
    add(3.7*peak(y-.72,.11)*peak(z+.34,.83),1.1,1.06,1);
    add(6.7*peak(.45*x+.4*z-y+.04,.09)*peak(z-.5,.52),.86,.94,1.1);
    add(4.4*peak(z+.65,.11)*peak(y-.2,.4),.88,.95,1.02);
    add(4*peak(y-.87,.05),1,1,.98);
    d[i*4+3]=1;
  }
  const texture=new T.DataTexture(d,w,h,T.RGBAFormat,T.FloatType);
  texture.mapping=T.EquirectangularReflectionMapping;texture.needsUpdate=true;
  return texture;
}
