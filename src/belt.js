const pi=Math.PI;
// Looking along +V1 from the rear, clockwise from +V3.
const layout=[8,9,10,0,1,2,3,4,0,5,6,7];
export function buildBelt(root,api){
  const {M,group,box,rod,cyl,ring,wire,label,register}=api;
  const belt=group(root,'Support systems • equipment section',0,0,-2.3);
  const tag=(parent,str,w,h,x,y,z,bg,fg)=>{
    const t=label(parent,str,w,h,x,y,z,bg,fg);t.quaternion.set(.5,.5,.5,.5);
  };
  const stud=(g,m,x,y,z,r,d,n=12)=>rod(g,m,[x,y,z],[x+d,y,z],r,n);
  for(const side of [-1,1]){
    ring(belt,M.silver,1.492,2.148,.045,0,0,.721*side,120);
    ring(belt,M.brass,2.133,2.177,.03,0,0,.728*side,120);
    if(side===1)ring(belt,M.dark,1.47,1.48,1.39,0,0,0,120);
    for(let i=0;i<60;i++)cyl(belt,M.steel,.022,.022,2.115*Math.cos(i*pi/30),2.115*Math.sin(i*pi/30),.744*side,8);
  }
  function module(g,x,y,z,w,h,i){
    box(g,M.dark,.18,w,h,x,y,z);
    box(g,i%2?M.silver:M.brass,.017,w-.022,h-.014,x+.095,y,z);
    for(let j=-2;j<=2;j++)box(g,M.steel,.021,.011,h*.65,x+.108,y+j*w/7,z+.028);
    for(const d of [-1,1])stud(g,M.blue,x+.11,y+d*w*.24,z-h*.35,.022,.037);
  }
  for(let i=0;i<12;i++){
    const id=layout[i],g=group(belt,id?'Bay '+id:'Trunnion mount');
    g.rotation.z=(i+.5)*pi/6+pi/2;
    box(g,M.black,.075,.84,1.397,1.548,0,0);
    const wall=group(g,'Separator');wall.rotation.z=-pi/12;
    box(wall,M.dark,.614,.043,1.41,1.81,0,0);
    box(wall,M.silver,.069,.062,1.4,2.117,0,0);
    for(const z of [-.65,-.29,.29,.65])stud(wall,M.brass,2.147,0,z,.027,.019,8);
    if(!id){
      box(g,M.satin,.116,1.047,1.384,2.004,0,0);
      for(const y of [-.35,.35]){
        box(g,M.brass,.045,.046,1.235,2.075,y,0);
        for(const z of [-.43,.43])rod(g,M.steel,[2.07,y,z],[2.27,0,0],.042);
      }
      stud(g,M.gold,2.061,0,0,.291,.172,40);
      stud(g,M.brass,2.235,0,0,.108,.21,24);
      stud(g,M.dark,2.443,0,0,.08,.021);
      continue;
    }
    const pivot=group(g,'Panel '+id+' • hinge',2.122,.514,0);
    const door=group(pivot,'Panel '+id+' • skin',-.072,-.514,0);
    const finish=id>=5?M.nobl:M.satin;
    box(door,M.dark,.072,1.03,1.358);
    box(door,finish,.019,1.015,1.349,.043,0,0);
    for(const s of [-1,1]){
      box(door,M.steel,.024,.021,1.352,.054,.5*s,0);
      box(door,M.silver,.029,.993,.023,.053,0,.662*s);
      for(const z of [-.595,0,.595]){
        stud(door,M.brass,.061,s*.497,z,.018,.014,8);
      }
      const z=s*.446;
      cyl(g,M.brass,.037,.238,2.122,.514,z,16);
      cyl(g,M.steel,.042,.125,2.122,.514,z,16);
      box(door,M.silver,.033,.112,.097,.066,.448,z);
      box(door,M.brass,.044,.046,.093,.072,-.464,z);
    }
    const railY=-.396;
    for(const z of [-.26,.26]){
      box(door,M.silver,.027,.084,.1,.059,railY,z);
      rod(door,M.rail,[.069,railY,z],[.14,railY,z],.017);
    }
    rod(door,M.rail,[.14,railY,-.269],[.14,railY,.269],.02);
    tag(door,'BAY '+id,.188,.061,.057,-.302,.562,'#ffbe52');
    if(id===6||id===9){
      for(const z of [-.283,.283]){
        stud(door,M.dark,.055,0,z,.134,.02,36);stud(door,M.steel,.075,0,z,.113,.037,36);
        stud(door,M.silver,.113,0,z,.065,.032,16);
      }
      box(door,M.silver,.048,.985,.124,.066,0,0);
    }else if(id===10){
      register('data',pivot,'z',1.88);
      const tray=group(door,'SI C&DH-R • door-mounted tray');
      box(tray,M.brass,.032,.867,1.176,-.063,0,0);
      const bus=group(tray,'Data and control units',-.078,0,0);bus.rotation.z=pi;
      for(let u=0;u<3;u++)for(let v=0;v<3;v++)
        module(bus,.079,(u-1)*.249,(v-1)*.35,.226,.317,u+v);
      for(const y of [-.401,.401])for(let j=0;j<5;j++)stud(bus,M.steel,.014,y,.256*(j-2),.023,.052,6);
      tag(bus,'SI C&DH-R',.27,.063,.042,0,.544);
      box(g,M.dark,.14,.731,.16,1.639,0,-.595);
      box(g,M.silver,.033,.69,.095,1.72,0,-.598);
      box(g,M.dark,.171,.112,.45,1.668,.371,.361);
      box(g,M.silver,.025,.097,.414,1.761,.37,.361);
      for(let k=0;k<6;k++){
        const y=(k-2.5)*.103,t=.523-.063*k;
        stud(g,M.brass,1.735,y,-.6,.034,.024,8);
        stud(g,M.dark,1.75,y,-.6,.023,.024);
        stud(g,M.gold,1.77,.369,t,.026,.024,8);
        const x=1.678+k*.011;
        wire(g,k%2?M.copper:M.brass,[[1.77,y,-.6],[1.78,y,-.544],[x,y,-.409],[x,y,t-.106],[x,.306,t],[1.793,.367,t]],.015);
      }
    }else if(id===2){
      register('battery',pivot,'z',1.88);
      for(const z of [-.58,-.235,.235,.58])box(door,M.silver,.013,.963,.015,-.046,0,z);
      for(const y of [-.45,.45])for(let i=0;i<6;i++)stud(door,M.brass,-.058,y,-.54+i*.216,.016,.022,6);
      box(g,M.dark,.156,.394,.13,1.826,0,-.639);
      const battery=group(g,'NiH₂ battery module • three batteries',1.752,0,-.008);
      box(battery,M.silver,.241,.895,.912);
      for(let j=-1;j<2;j++){
        const y=j*.284;
        box(battery,M.dark,.023,.268,.843,.13,y,0);
        box(battery,M.brass,.026,.24,.672,.151,y,.032);
        for(let k=0;k<9;k++)box(battery,M.steel,.021,.017,.47,.174,y+(k-4)*.024,.076);
        tag(battery,'NiH₂   '+(j+2),.173,.056,.167,y,-.223);
        for(const s of [-1,1]){
          stud(battery,s===1?M.red:M.blue,.145,y+.062*s,-.361,.029,.047);
          wire(battery,s===1?M.copper:M.dark,[[.192,y+.062*s,-.361],[.233,y+.062*s,-.427],[.235,y,-.515],[.09,.037*s,-.643]],.013);
        }
      }
      for(const z of [-.492,.49])box(g,M.steel,.288,.954,.041,1.745,0,z);
    }else if(id<5){
      for(const z of [-.33,.21]){
        box(door,M.silver,.027,.62,.401,.066,.046,z);
        for(let j=-3;j<=3;j++)box(door,M.dark,.015,.54,.014,.084,.046,z+j*.046);
      }
    }else{
      box(door,M.silver,.017,.029,1.268,.061,.127,0);
      box(door,M.steel,.024,.022,1.27,.059,.382,0);
    }
  }
  return belt;
}
