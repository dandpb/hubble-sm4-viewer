const pi=Math.PI, tau=pi*2;
const pt=(a,r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
export function buildOptics(root,api){
  const {T,M,group,mesh,box,rod,cyl,ball,ring,wire,label,register}=api;
  const tube=group(root,'Forward shell and light shield');
  const ota=group(root,'Optical telescope assembly');
  const cap=group(root,'Aperture drive');
  const shroud=group(root,'OTA main baffle');
  // The body is truly hollow. Duplicate the inside wall with reversed winding.
  function surface(p,m,r1,r2,z1,z2,invert=false,n=144){
    const geo=new T.CylinderGeometry(r2,r1,z2-z1,n,1,true).rotateX(pi/2);
    if(invert){
      const idx=geo.index.array;
      for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
      const normal=geo.attributes.normal.array;
      for(let i=0;i<normal.length;i++)normal[i]*=-1;
    }
    return mesh(p,geo,m,0,0,(z1+z2)/2);
  }
  // Blanket gores have separate UV islands, puckered edges, and raised tape.
  const joins=[-1.55,-.65,.4,1.52,2.46,3.52,4.55,5.65,6.42];
  const radius=1.55;
  for(let row=0;row<joins.length-1;row++){
    const lo=joins[row],hi=joins[row+1],w=hi-lo;
    const layer=group(tube,(row<4?'Forward shell ':'Light shield ')+(row%4+1));
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      const geo=new T.CylinderGeometry(radius,radius,w,26,18,true,a+pi/2,pi/4).rotateX(pi/2);
      const pos=geo.attributes.position,uv=geo.attributes.uv;
      for(let k=0;k<pos.count;k++){
        const u=uv.getX(k),v=uv.getY(k),t=(u+v*.8)*9+i*8+row*15;
        const d=Math.sin(u*pi)*Math.sin(v*pi)*(.017+.012*Math.sin(t)+.006*Math.cos(13*v+row)+.004*Math.sin(5*t));
        pos.setX(k,pos.getX(k)*(1+d/radius));pos.setY(k,pos.getY(k)*(1+d/radius));
        uv.setXY(k,u*.72+i*.451,v*.65+row*.223);
      }
      geo.computeVertexNormals();
      mesh(layer,geo,M.foil,0,0,(hi+lo)/2);
      rod(layer,M.silver,pt(a,1.551,lo+.01),pt(a,1.551,hi-.01),.012,8);
      if(row%2===0)for(const z of [lo+.092,hi-.09]){
        const stud=box(layer,M.brass,.025,.043,.084,...pt(a,1.56,z));stud.rotation.z=a;
      }
    }
    ring(layer,row===3?M.dark:M.silver,1.52,1.574,row===3?.065:.033,0,0,hi,160);
    if(row===3||row===6||row===0)ring(layer,M.brass,1.55,1.583,.014,0,0,hi+.029,160);
  }
  surface(tube,M.black,1.5,1.5,-1.55,6.43,true);
  for(let i=0;i<10;i++)ring(tube,M.black,1.386,1.514,.022,0,0,2.985+i*.363);
  // Longitudinal torque bars, blanket seams, astronaut restraints and stops.
  for(let k=0;k<4;k++){
    const g=group(tube,'Magnetic torquer '+(k+1));g.rotation.z=(k+.5)*pi/2;
    box(g,M.dark,.088,.073,2.5,1.571,0,.5);
    box(g,M.satin,.086,.115,2.44,1.602,0,.5);
    for(let i=0;i<6;i++)box(g,M.brass,.114,.15,.028,1.61,0,-.7+i*.48);
    for(const s of [-1,1]){
      const t=group(g,'Restraint');t.rotation.z=.285*s;
      for(const z of [-1.22,.17,1.56,3.04,4.48,5.84]){
        box(t,M.silver,.086,.18,.121,1.579,0,z);
        rod(t,M.brass,[1.61,0,z],[1.68,0,z],.024);
        ball(t,M.steel,.034,1.68,0,z);
      }
      rod(t,k%2?M.silver:M.rail,[1.68,0,-1.24],[1.68,0,1.6],.019);
      rod(t,M.silver,[1.68,0,3.035],[1.68,0,4.49],.016);
      wire(t,M.steel,[[1.6,0,5.85],[1.66,0,5.82],[1.66,0,5.47],[1.58,0,5.45]],.017);
    }
  }
  for(const s of [-1,1]){
    const t=group(tube,'Forward support fitting');t.rotation.z=s>0?0:pi;
    for(const y of [-.23,.23])for(const z of [4.4,5.34]){
      box(t,M.satin,.08,.22,.19,1.554,y,z);
      rod(t,M.brass,[1.58,y,z],[1.965,0,4.88],.025);
    }
    rod(t,M.gold,[1.94,0,4.88],[1.994,0,4.88],.282,48);
    rod(t,M.brass,[1.994,0,4.88],[2.1,0,4.88],.076,28);
    for(let i=0;i<8;i++)ball(t,M.dark,.017,1.99,.232*Math.cos(i*pi/4),4.88+.232*Math.sin(i*pi/4));
  }
  ring(cap,M.steel,1.36,1.572,.069,0,0,6.44,160);
  ring(cap,M.black,1.345,1.494,.033,0,0,6.49,160);
  ring(cap,M.brass,1.521,1.584,.018,0,0,6.486,160);
  for(let i=0;i<32;i++){
    const a=tau*i/32;
    cyl(cap,M.steel,.021,.019,...pt(a,1.505,6.483),8);
    if(i%4===2){
      const g=group(cap,'Door catch');g.rotation.z=a;
      box(g,M.silver,.154,.15,.33,1.614,0,6.27);
      box(g,M.dark,.16,.082,.093,1.622,0,6.374);
      for(const y of [-.059,.059])box(g,M.brass,.171,.019,.15,1.62,y,6.282);
    }
  }
  // A flat hinge edge and a semicircular latch end, pivoting above the rim.
  for(const s of [-1,1]){
    const g=group(cap,'Rotary drive',s*.84,1.55,6.548);
    box(g,M.satin,.32,.2,.52,0,-.169,-.322);
    for(const x of [-.119,.119])rod(g,M.brass,[x,-.218,-.48],[x,0,0],.046);
    rod(g,M.dark,[-.233,0,0],[.233,0,0],.084,32);
    rod(g,M.steel,[-.19,0,0],[.19,0,0],.09,32);
    rod(g,M.gold,[-.11,0,0],[.11,0,0],.098,32);
  }
  const hinge=group(cap,'Aperture door • hinge',0,1.55,6.548);
  register('aperture',hinge,'x',-105*pi/180);
  const outline=new T.Shape();outline.moveTo(-1.56,0);outline.lineTo(-1.56,-1.56);
  outline.absarc(0,-1.56,1.56,pi,tau,false);outline.lineTo(1.56,0);outline.closePath();
  mesh(hinge,new T.ExtrudeGeometry(outline,{depth:.034,bevelEnabled:true,bevelThickness:.004,bevelSize:.006,bevelSegments:2,curveSegments:56}),M.white,0,0,-.017);
  const inner=new T.ShapeGeometry(outline,56).rotateY(pi);inner.scale(.987,.987,1);
  mesh(hinge,inner,M.black,0,-.02,-.022);
  box(hinge,M.silver,3.12,.10,.059,0,-.061,0);
  for(let i=0;i<12;i++){
    const a=i*pi/6;
    const f=box(hinge,M.dark,.064,.108,.022,1.506*Math.cos(a),1.506*Math.sin(a)-1.56,-.027);f.rotation.z=a;
  }
  for(const x of [-1.283,1.283])box(hinge,M.gold,.167,.064,.034,x,-.169,.032);
  box(hinge,M.brass,.22,.116,.064,0,-3.082,0);
  box(hinge,M.steel,.105,.164,.076,0,-3.11,0);

  const z1=-2.03,z2=z1+4.91;
  const primary=group(ota,'Primary mirror • 2.40 m',0,0,z1);
  const secondary=group(ota,'Secondary mirror • 0.31 m',0,0,z2);
  function asphere(parent,inside,r,curvature,K,reverse){
    const points=[];
    for(let i=0;i<=48;i++){
      const u=inside+(r-inside)*i/48;
      const sag=u*u/(curvature*(1+Math.sqrt(1-(1+K)*u*u/curvature**2)));
      points.push(new T.Vector2(u,sag));
    }
    // The forward-facing mirror has an inward-running radial profile.
    if(!reverse)points.reverse();
    return mesh(parent,new T.LatheGeometry(points,160).rotateX(pi/2),M.mirror);
  }
  const reflector=asphere(primary,.305,1.2,11.04,-1.0023,false);
  asphere(secondary,.0001,.155,1.36,-1.496,true);
  ring(primary,M.dark,.30,1.205,.16,0,0,-.089);
  ring(primary,M.steel,1.2,1.23,.13,0,0,.002);
  ring(primary,M.truss,1.23,1.435,.23,0,0,-.046);
  for(let i=0;i<24;i++)cyl(primary,M.brass,.031,.035,...pt(i*pi/12,1.27,.07),8);
  for(const inv of [false,true]){
    surface(ota,M.black,.298-inv*.012,.202-inv*.012,z1,z1+2.98,inv,80);
    surface(shroud,M.black,1.344-inv*.018,1.344-inv*.018,z1+.08,z2,inv);
    surface(secondary,M.black,.355-inv*.016,.236-inv*.016,-.48,.1,inv,72);
  }
  ring(ota,M.dark,.186,.207,.021,0,0,z1+2.98);
  for(let i=0;i<14;i++){
    const r=.301-i*.0068;ring(ota,M.truss,r-.012,r+.01,.014,0,0,z1+.09+i*.211,64);
  }
  cyl(secondary,M.dark,.216,.24,0,0,.144);
  cyl(secondary,M.silver,.174,.026,0,0,.275);
  cyl(secondary,M.black,.153,.029,0,0,.294);
  ring(secondary,M.truss,.333,.362,.026,0,0,-.48);
  ring(secondary,M.dark,1.293,1.455,.132,0,0,.012);
  for(let i=0;i<4;i++){
    const a=i*pi/2+pi/4,g=group(secondary,'Spider vane '+(i+1));g.rotation.z=a;
    box(g,M.truss,1.1,.024,.121,.77,0,.026);
    box(g,M.dark,.12,.087,.227,.269,0,.028);
    box(g,M.brass,.079,.049,.116,1.273,0,.033);
  }
  for(let i=0;i<12;i++){
    const a=i*pi/6;
    for(const s of [-1,1])rod(ota,M.truss,pt(a,1.389,z1+.057),pt(a+s*pi/12,1.393,z2-.045),.02);
  }
  return {tube,shroud,reflector,primary,secondary,cap,ota};
}
