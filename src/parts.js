import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const v = p=>new T.Vector3(...p);
export function createTools(M) {
  const motions={}, labels=new Map();
  function group(parent,name,x=0,y=0,z=0){
    const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;
  }
  function mesh(parent,geometry,material,x=0,y=0,z=0,name=''){
    if(!material)throw Error('Missing material in '+parent.name);
    const a=new T.Mesh(geometry,material);
    a.name=name||material.name;a.position.set(x,y,z);parent.add(a);return a;
  }
  function box(p,m,w,h,d,...args){return mesh(p,new T.BoxGeometry(w,h,d),m,...args)}
  function rod(p,m,a,b,r,n=10){
    const d=v(b).sub(v(a)),c=v(a).lerp(v(b),.5);
    const t=mesh(p,new T.CylinderGeometry(r,r,d.length(),n),m,...c);
    t.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return t;
  }
  function cyl(p,m,r,length,x=0,y=0,z=0,n=48){
    return mesh(p,new T.CylinderGeometry(r,r,length,n).rotateX(Math.PI/2),m,x,y,z);
  }
  function ball(p,m,r,x,y,z){return mesh(p,new T.SphereGeometry(r,16,10),m,x,y,z)}
  function ring(p,m,inside,outside,depth,x=0,y=0,z=0,n=96){
    const a=depth/2;
    const inner=new T.CylinderGeometry(inside,inside,depth,n,1,true);
    const idx=inner.index.array;
    for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
    const normals=inner.attributes.normal.array;
    for(let i=0;i<normals.length;i++)normals[i]*=-1;
    const geo=mergeGeometries([inner,new T.CylinderGeometry(outside,outside,depth,n,1,true),
      new T.RingGeometry(inside,outside,n).rotateX(-Math.PI/2).translate(0,a,0),
      new T.RingGeometry(inside,outside,n).rotateX(Math.PI/2).translate(0,-a,0)]);
    return mesh(p,geo.rotateX(Math.PI/2),m,x,y,z);
  }
  function wire(p,m,pts,r){
    return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v)),Math.max(8,pts.length*4),r,8,false),m);
  }
  function label(p,text,w,h,x,y,z,bg='#e8e6dd',fg='#172331'){
    const id=[text,w/h,bg,fg].join(':');
    if(!labels.has(id)){
      const c=document.createElement('canvas');c.width=256;c.height=Math.max(26,Math.min(256,Math.round(c.width*h/w)));
      const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle=fg;ctx.font='bold '+Math.floor(c.height*.78)+'px Arial';
      ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(text,c.width/2,c.height*.54,c.width*.9);
      const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      const mat=new T.MeshStandardMaterial({map,roughness:.55});mat.name='Placard '+text;labels.set(id,mat);
    }
    return mesh(p,new T.PlaneGeometry(w,h),labels.get(id),x,y,z,'Placard '+text);
  }
  function register(id,object,axis,travel){
    const prop=id==='wfc3'?'position':'rotation',rest=object[prop][axis];
    object.userData.joint={id,prop,axis,rest,travel};
    (motions[id]??=[]).push({object,prop,axis,travel,rest});
  }
  function pose(id,t){
    for(const j of motions[id]) j.object[j.prop][j.axis]=j.rest+j.travel*t;
  }
  return {T,M,group,mesh,box,rod,cyl,ball,ring,wire,label,register,motions,pose};
}

// Keep groups and pivots intact. Batch only sibling primitives of the same finish.
export function batch(g){
  const sets=new Map();
  for(const o of [...g.children]){
    if(!o.isMesh){batch(o);continue}
    if(Array.isArray(o.material)||Object.keys(o.userData).length||!o.visible)continue;
    if(!sets.has(o.material))sets.set(o.material,[]);
    sets.get(o.material).push(o);
  }
  for(const [m,set] of sets){
    if(set.length<2) continue;
    const geos=set.map(o=>{
      o.updateMatrix();
      let geo=o.geometry.clone().applyMatrix4(o.matrix);
      if(!geo.index) geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
      if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
      return geo;
    });
    const merged=mergeGeometries(geos);
    if(!merged)continue;
    const part=new T.Mesh(merged,m);part.name=m.name||g.name;g.add(part);g.remove(...set);
    geos.forEach(geo=>geo.dispose());
  }
}
