import {readFileSync} from 'node:fs';
import {Matrix4,Quaternion,Vector3} from 'three';
import assert from 'node:assert/strict';

const bytes=readFileSync('Hubble-SM4.glb');
assert.equal(bytes.subarray(0,4).toString(),'glTF');
assert.equal(bytes.readUInt32LE(8),bytes.length);
const n=bytes.readUInt32LE(12);
const gl=JSON.parse(bytes.subarray(20,20+n));
function data(i){
 const a=gl.accessors[i], b=gl.bufferViews[a.bufferView];
 const count=a.count*(a.type==='VEC3'?3:1);
 const Ctor={5123:Uint16Array,5125:Uint32Array,5126:Float32Array,5121:Uint8Array}[a.componentType];
 return new Ctor(bytes.buffer,bytes.byteOffset+28+n+(b.byteOffset??0)+(a.byteOffset??0),count);
}
const faces=new Map(),overlaps=new Map(),joints=[],v=new Vector3();
const centers={};
let count=0;
function visit(id,world,parent=''){
 const o=gl.nodes[id],m=world.clone();
 m.multiply(new Matrix4().compose(new Vector3(...(o.translation||[0,0,0])),new Quaternion(...(o.rotation||[0,0,0,1])),new Vector3(...(o.scale||[1,1,1]))));
 if(o.extras?.joint)joints.push(o.extras.joint.id);
 if(o.name?.includes('mirror •'))centers[o.name]=v.setFromMatrixPosition(m).toArray();
 if(o.mesh!==undefined){
  for(const p of gl.meshes[o.mesh].primitives){
   const a=data(p.attributes.POSITION),tri=p.indices===undefined?Array.from({length:a.length/3},(_,i)=>i):data(p.indices),vertices=[];
   for(let k=0;k<a.length;k+=3){
    v.fromArray(a,k).applyMatrix4(m);
    vertices.push([v.x,v.y,v.z].map(x=>Math.round(x*100000)).join(','));
   }
   for(let k=0;k<tri.length;k+=3){
    count++;
    const [a,b,c]=[vertices[tri[k]],vertices[tri[k+1]],vertices[tri[k+2]]].sort();
    if(a===b||b===c)continue;
    const tag=a+'/'+b+'/'+c;
    if(faces.has(tag)){
      const pair=faces.get(tag)+' = '+parent+' / '+o.name;
      overlaps.set(pair,1+(overlaps.get(pair)||0));
    }
    faces.set(tag,parent+' / '+o.name);
   }
  }
 }
 for(const child of (o.children||[]))visit(child,m,o.name);
}
for(const root of gl.scenes[gl.scene].nodes)visit(root,new Matrix4());
assert.equal(joints.length,8);
assert.equal(new Set(joints).size,6);
console.log({count,joints,centers,images:gl.images.length,overlaps});
