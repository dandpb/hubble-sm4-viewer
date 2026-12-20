// Post-SM4 focal-plane structure. +V1 lies along Z. On each bay, local X
// points out of HST, Y runs around the shroud, and Z is towards the optics.
// Positions follow the Goddard "Science Instruments Post SM4" -V1 diagram.
export function buildAft(root, api) {
  const {T,M,group,mesh,box,rod,cyl,ball,ring,wire,label,register} = api;
  const shroud = group(root, 'Aft shroud • instrument & guidance section');
  const pi = Math.PI, deg = pi/180, {cos,sin} = Math;
  const R=2.15, half=30*deg, signs=[-1,1];
  const radialZ=-3.59, axialZ=-5.17;
  const p=(a,r,z)=>[r*cos(a),r*sin(a),z];
  const sector=(parent,name,a)=>{
    const g=group(parent,name);
    g.rotation.z=a;
    return g;
  };
  // Cylindrical skins are split at every real opening. The subdivision count
  // is shared by trim and panels so they track one another at grazing angles.
  function skin(g,m,r,a,b,lo,hi,inward=false) {
    const geo=new T.CylinderGeometry(r,r,hi-lo,Math.max(2,Math.ceil((b-a)/deg)),1,true,pi/2+a,b-a);
    geo.rotateX(pi/2);
    if(inward) {
      const idx=geo.index.array;
      for(let i=0;i<idx.length;i+=3) [idx[i],idx[i+2]]=[idx[i+2],idx[i]];
      const n=geo.attributes.normal.array;
      for(let i=0;i<n.length;i++) n[i]*=-1;
    }
    return mesh(g,geo,m,0,0,(lo+hi)/2);
  }
  function rib(g,m,a,r,z,w,h,d) {
    const part=box(g,m,d,w,h,...p(a,r,z));
    part.rotation.z=a;
    return part;
  }
  function radialDisc(g,m,r,h,x,y,z,n=20) {
    const part=cyl(g,m,r,h,x,y,z,n);
    part.rotation.y=pi/2;
    return part;
  }
  function tag(g,s,w,h,x,y,z,bg,fg) {
    const t=label(g,s,w,h,x,y,z,bg,fg);
    t.quaternion.set(.5,.5,.5,.5); // screen right = local Y, screen up = Z
  }
  function rail(g,a,z1,z2,r=R,mat=M.rail) {
    for(const z of [z1,z2]){
      rib(g,M.steel,a,r+.013,z,.075,.082,.032);
      rod(g,mat,p(a,r+.025,z),p(a,r+.105,z),.016);
      cyl(g,mat,.023,.045,...p(a,r+.105,z),12);
    }
    rod(g,mat,p(a,r+.105,z1),p(a,r+.105,z2),.017,12);
  }
  // Tiled reflective insulation with fine metal edge tapes on the smooth
  // aft shroud. End caps close the shell thickness on the moving leaves.
  function cover(g,a,b,z,w,mat=M.satin,inner=M.dark,tiles=2) {
    const lo=z-w/2,hi=z+w/2;
    skin(g,mat,R,a,b,lo,hi);
    skin(g,inner,R-.04,a,b,lo,hi,true);
    for(const x of [a,b]) rib(g,M.steel,x,R-.019,z,.012,w,.046);
    for(const s of signs) {
      const cap=new T.RingGeometry(R-.04,R,Math.ceil((b-a)/deg),1,a,b-a);
      if(s<0) {
        cap.scale(1,1,-1);
        const idx=cap.index.array;
        for(let i=0;i<idx.length;i+=3) [idx[i],idx[i+2]]=[idx[i+2],idx[i]];
      }
      mesh(g,cap,M.steel,0,0,z+s*w/2);
    }
    const rows=Math.ceil(w/.44);
    for(let j=1;j<rows;j++) {
      const t=lo+w*j/rows;
      skin(g,M.silver,R+.0025,a,b,t-.004,t+.004);
    }
    for(let j=1;j<tiles;j++) rib(g,M.silver,a+(b-a)*j/tiles,R+.003,z,.009,w-.006,.005);
  }

  const frame=group(shroud,'Aft structure • annular frames & longerons');
  for(const [z,d,m] of [[-3.086,.068,M.steel],[-4.092,.046,M.silver],[-6.25,.05,M.dark],[-6.505,.055,M.steel]])
    ring(frame,m,1.97,R+.009,d,0,0,z,144);
  cyl(frame,M.black,2.09,.03,0,0,-3.095,96);
  cyl(frame,M.dark,2.09,.052,0,0,-4.091,96);
  skin(frame,M.satin,R,0,2*pi,-6.48,-6.275);
  skin(frame,M.dark,R-.035,0,2*pi,-6.48,-6.275,true);
  skin(frame,M.brass,R+.011,0,2*pi,-6.492,-6.478);
  for(let j=0;j<24;j++) {
    const a=pi*j/12;
    rib(frame,M.steel,a,R+.01,-6.383,.045,.125,.027);
    rod(frame,M.rail,p(a,R,-6.38),p(a,R+.093,-6.38),.016);
    rod(frame,M.rail,p(a,R+.093,-6.38),p(a+pi/12,R+.093,-6.38),.016);
    cyl(frame,M.gold,.024,.065,...p(a,R+.093,-6.38),10);
  }
  for(let i=0;i<4;i++) {
    const a=i*pi/2;
    const f=sector(frame,'Fixed shell '+(i+1),a);
    cover(f,half+.008,pi/2-half-.008,axialZ,2.09,M.silver);
    cover(f,half+.008,pi/2-half-.008,radialZ,.934,M.satin);
    for(const theta of [half+.003,pi/2-half-.003]) {
      rib(f,M.dark,theta,2.061,-4.675,.042,3.1,.171);
      rib(f,M.steel,theta,2.152,-4.675,.026,3.1,.011);
    }
    for(const offset of [0,.48]) rail(f,pi/4,-5.97+offset,-5.64+offset);
    rail(f,pi/4,-4.95,-4.27);
    rail(f,pi/4,-3.94,-3.32);
    // Fixed radial FGS panels 1, 2 and 3.
    if(i!==3) {
      cover(f,-half+.01,half-.01,radialZ,.935,M.silver,M.dark,4);
      for(const s of signs) {
        for(const ang of [.09,.33])rail(f,s*ang,-3.91,-3.24);
        for(const z of [-3.94,-3.61,-3.26])rib(f,M.gold,s*.478,R+.02,z,.09,.037,.039);
      }
      rib(f,M.steel,0,R+.01,radialZ,.03,.93,.02);
    }
    if(i%2) {
      for(const s of signs) {
        cover(f,s<0?-half+.01:.004,s<0?-.004:half-.01,axialZ,2.09,M.satin);
        rail(f,s*.046,-6.044,-5.38);
        rail(f,s*.046,-5.25,-4.45);
      }
    }
  }
  const trackers=sector(shroud,'−V3 • fixed-head star tracker ports',-pi/2);
  for(const [a,z] of [[-.35,-4.62],[.35,-4.62],[-.29,-5.7]]) {
    const head=sector(trackers,'Light baffle',a);
    radialDisc(head,M.dark,.241,.042,R-.004,0,z,48);
    radialDisc(head,M.black,.212,.009,R+.019,0,z,48);
    for(const r of [.21,.174,.139])ring(head,M.dark,r-.008,r,.009,R+.027,0,z,48).rotation.y=pi/2;
    radialDisc(head,M.glass,.088,.01,R+.027,0,z,32);
  }
  // Axial service doors open about longitudinal pins. All skin, trim,
  // insulation, and fittings share one hinge transform per leaf.
  for(const [id,a,names] of [['cos',pi,['COS','ACS']],['stis',0,['NICMOS','STIS']]]) {
    const bay=sector(shroud,(a?'−V2':'+V2')+' axial • '+names.join(' / '),a);
    box(bay,M.black,.055,2.15,2.06,.07,0,axialZ);
    for(const s of signs) {
      const h=s*half, center=p(h,R+.047,axialZ);
      const pivot=group(bay,'Hinge • '+(s<0?'left':'right'),...center);
      register(id,pivot,'z',s*103*deg);
      const leaf=group(pivot,'Insulated access door',-center[0],-center[1],0);
      const a0=s<0?-half+.012:.005, a1=s<0?-.005:half-.012;
      cover(leaf,a0,a1,0,2.09,M.satin,M.black);
      for(const z of [-.93,-.325,.325,.93]) {
        skin(leaf,M.dark,R-.048,a0,a1,z-.01,z+.01,true);
        for(let i=0;i<9;i++) rib(leaf,M.steel,s*(.024+i*.057),R-.052,z,.009,.012,.009);
      }
      for(const z of [-.85,0,.85]) {
        cyl(leaf,M.steel,.029,.11,...p(h,R+.047,z),12);
        rib(leaf,M.silver,h-s*.022,R+.034,z,.107,.071,.05);
        cyl(bay,M.brass,.014,.213,...p(h,R+.047,axialZ+z),12);
        for(const t of signs)rib(bay,M.dark,h+s*.017,R+.021,axialZ+z+.077*t,.096,.032,.065);
      }
      rail(leaf,s*.064,-.91,-.24);
      rail(leaf,s*.064,.14,.88);
      for(const z of [-.8,0,.8]) {
        rib(leaf,M.steel,s*.029,R+.017,z,.09,.126,.034);
        radialDisc(leaf,M.gold,.039,.039,R+.045,s*.057,z,8);
        radialDisc(leaf,M.dark,.017,.046,R+.047,s*.057,z,6);
      }
      const name=names[s<0?0:1];
      instrument(bay,name,s);
    }
  }
  function instrument(bay,name,s) {
    const body=group(bay,name+' • axial module',0,s*.468,axialZ+.094);
    const isACS=name==='ACS',isSTIS=name==='STIS',isCOS=name==='COS';
    const front=isCOS?M.silver:M.truss;
    box(body,M.dark,1.006,.89,1.81,.63,0,0);
    box(body,front,.052,.885,1.804,1.155,0,0);
    for(const j of signs) {
      box(body,M.steel,.085,.023,1.84,1.16,j*.447,0);
      box(body,M.steel,.085,.91,.036,1.16,0,j*.904);
      if(j!==s) continue;
      box(body,M.black,.755,.072,2.062,1.46,j*.516,-.095);
      cyl(body,M.steel,.019,2.033,1.866,j*.52,-.095,10);
      for(const z of [-.62,.57]) {
        cyl(body,M.rail,.018,.34,1.872,j*.52,z,10);
        for(const e of signs)rod(body,M.gold,[1.78,j*.52,z+e*.15],[1.89,j*.52,z+e*.15],.014);
      }
    }
    for(let i=0;i<5;i++)for(let k=0;k<8;k++)
      radialDisc(body,M.black,.015,.005,1.182,-.332+.166*i,.792-.205*k,8);
    // Axial handling fixture and module identity plate
    tag(body,name,.334,.104,1.187,-.034,.719,'#20252a','#f9f4e8');
    for(const z of [-.4,.365]) {
      const y=s*.333;
      cyl(body,M.rail,.016,.36,1.306,y,z,12);
      for(const e of signs) {
        box(body,M.gold,.132,.048,.04,1.237,y,z+e*.16);
        cyl(body,M.brass,.025,.04,1.306,y,z+e*.16,10);
      }
    }
    if(isSTIS||isACS) {
      // Repaired electronics and connector fields.
      box(body,M.steel,.038,.455,.81,1.205,-.048,.02);
      box(body,isACS?M.brass:M.silver,.025,.416,.754,1.233,-.048,.02);
      for(let k=0;k<(isACS?4:8);k++) {
        const z=-.29+(isACS?.186:.087)*k;
        box(body,M.dark,.016,.334,.042,1.25,-.045,z);
        for(const j of signs)radialDisc(body,M.gold,.009,.019,1.264,-.045+j*.146,z,8);
      }
      for(let j=0;j<10;j++)for(const e of signs)
        radialDisc(body,M.black,.008,.01,1.25,-.048+e*.192,-.31+j*.075,6);
      box(body,M.steel,.097,.37,.177,1.229,-.051,-.575);
      for(let i=0;i<5;i++){
        const y=i*.065-.18;
        radialDisc(body,M.brass,.028,.023,1.283,y,-.57,8);
        radialDisc(body,M.black,.022,.019,1.303,y,-.57,12);
        radialDisc(body,M.copper,.009,.019,1.314,y,-.57,8);
      }
    } else if(isCOS) {
      box(body,M.satin,.046,.568,.811,1.202,.062,.011);
      for(const y of [-.186,.315]) box(body,M.steel,.039,.018,.808,1.24,y,.011);
      for(let i=0;i<5;i++)for(let j=0;j<4;j++){
        const y=-.1+i*.081,z=.278-j*.161;
        radialDisc(body,M.brass,.033,.018,1.232,y,z,8);
        radialDisc(body,M.dark,.026,.019,1.245,y,z);
        radialDisc(body,j===0?M.blue:M.steel,.017,.023,1.256,y,z);
      }
      box(body,M.copper,.072,.578,.21,1.224,.048,-.582);
      tag(body,'NUV    /    FUV',.352,.062,1.264,.048,-.582);
    } else {
      box(body,M.steel,.081,.46,.659,1.218,.044,-.08);
      for(let i=0;i<7;i++)box(body,M.silver,.028,.393,.025,1.27,.045,-.34+i*.087);
      for(const y of [-.289,-.234])
        wire(body,M.brass,[[1.181,y,.526],[1.322,y,.494],[1.344,y,-.588],[1.252,y+.201,-.747],[1.18,y+.201,-.756]],.017);
    }
    for(let k=0;k<4;k++) {
      const y=-.18+.114*k;
      radialDisc(body,M.steel,.045,.093,1.225,y,-.795,12);
      radialDisc(body,M.gold,.031,.034,1.29,y,-.795,10);
      wire(body,[M.dark,M.copper,M.steel,M.black][k],[
        [1.306,y,-.795],[1.41,y,-.848],[1.493,y+.02,-.995],[1.49,s*.385+k*.036,-1.051],[1.7,s*.432+k*.036,-1.026]],.018);
    }
  }

  buildCamera();
  buildBulkhead();

  // The −V3 white radiator travels WITH WFC3, it is not a hinged cover.
  // The removable 1.3 × 1 × 0.5 m housing and projecting pick-off mirror
  // are represented with the top of the optical bench exposed for inspection.
  function buildCamera() {
    const cavity=sector(shroud,'−V3 • radial guides',-pi/2);
    box(cavity,M.black,.06,2.1,.91,.051,0,radialZ);
    for(const s of signs) {
      box(cavity,M.dark,1.795,.11,.944,1.002,s*.915,radialZ);
      box(cavity,M.steel,1.61,.08,.072,1.103,s*.59,radialZ-.333);
      box(cavity,M.gold,1.61,.048,.027,1.103,s*.59,radialZ-.292);
      skin(cavity,M.steel,R,-half+.008,half-.008,radialZ+s*.437-.03,radialZ+s*.437+.03);
    }
    const drawer=group(shroud,'WFC3 • radial removal');
    register('wfc3',drawer,'y',-1.26);
    const inst=sector(drawer,'Wide Field Camera 3',-pi/2);
    inst.position.z=radialZ;
    const face=group(inst,'External radiator • 2.2 × 0.8 m');
    cover(face,-half+.01,half-.01,0,.803,M.white,M.steel,6);
    for(const s of signs) {
      rib(face,M.steel,s*.474,R+.008,0,.023,.794,.014);
      for(const j of signs) {
        rib(face,M.steel,s*.345,R+.015,j*.219,.28,.022,.023);
        rib(face,M.silver,s*.337,R+.008,j*.125,.264,.154,.013);
        for(let i=0;i<4;i++)rib(face,M.dark,s*(.296+.03*i),R+.018,j*.169,.013,.014,.008);
        rib(face,M.gold,s*.454,R+.031,j*.27,.071,.082,.064);
      }
      for(const z of [-.275,.275]) {
        rod(face,M.steel,[1.535,.443*s,z*.65],p(s*.39,2.126,z),.018);
        rod(face,M.gold,[1.89,.471*s,z*.67],p(s*.39,2.126,z),.016);
      }
    }
    rib(face,M.steel,0,R+.013,0,.503,.559,.042);
    rib(face,M.white,0,R+.038,0,.461,.496,.015);
    tag(face,'WFC3',.259,.076,R+.049,0,.175);
    radialDisc(face,M.dark,.077,.048,R+.058,0,-.026,8);
    radialDisc(face,M.steel,.057,.031,R+.093,0,-.026,12);
    radialDisc(face,M.brass,.037,.034,R+.123,0,-.026,6);
    for(const s of signs)rail(face,s*.14,-.246,.229);

    const chassis=group(inst,'Camera enclosure and main electronics');
    box(chassis,M.dark,1.303,1.015,.087,1.317,0,-.207);
    box(chassis,M.gold,1.304,1.021,.031,1.317,0,-.153);
    box(chassis,M.black,1.276,.997,.048,1.317,0,-.121);
    box(chassis,M.steel,.105,1.019,.442,1.916,0,.007);
    for(const s of signs) {
      box(chassis,M.steel,1.246,.04,.111,1.287,s*.526,-.22);
      for(let i=0;i<4;i++) {
        const x=.814+.295*i;
        box(chassis,i%2?M.steel:M.kapton,.275,.158,.318,x,s*.414,.063);
        box(chassis,M.silver,.252,.128,.018,x,s*.414,.23);
        if(i===2) {
          const t=label(chassis,'WFC3',.211,.064,x,s*.495,.138);
          t.rotation.x=-s*pi/2;
          if(s>0)t.rotateZ(pi);
        }
        for(const j of signs) {
          const y=s*.501,x0=x+j*.071;
          rod(chassis,M.dark,[x0,y-.01*s,-.018],[x0,y+.024*s,-.018],.033,12);
          rod(chassis,M.brass,[x0,y+.02*s,-.018],[x0,y+.037*s,-.018],.025,10);
        }
        wire(chassis,i%2?M.copper:M.steel,[[x-.071,s*.54,-.018],[x-.074,s*.575,.054],
          [x,s*.593,.119],[x+.075,s*.57,.047],[x+.071,s*.54,-.018]],.011);
      }
    }
    const bench=group(inst,'Optical bench • cutaway');
    box(bench,M.steel,.643,.188,.099,.435,0,-.072);
    for(const s of signs)rod(bench,M.dark,[.174,s*.068,.019],[.749,s*.226,-.072],.019);
    const pick=group(bench,'Pick-off mirror',.202,0,.037);
    pick.rotation.y=pi/4;
    cyl(pick,M.dark,.089,.048);
    cyl(pick,M.silver,.078,.011,0,0,.029);
    radialDisc(bench,M.dark,.146,.29,.751,0,.036,36);
    for(const x of [.611,.685,.76,.85])ring(bench,M.dark,.104,.159,.022,x,0,.036,36).rotation.y=pi/2;
    radialDisc(bench,M.glass,.102,.024,.606,0,.036,36);
    for(const [x,y,r] of [[1.121,-.102,.191],[1.444,.115,.177],[1.668,-.138,.112]]) {
      cyl(bench,M.steel,r,.151,x,y,-.02,36);
      cyl(bench,M.dark,r*.91,.048,x,y,.072,36);
      cyl(bench,M.gold,r*.21,.04,x,y,.105,18);
      for(let i=0;i<8;i++) {
        const a=pi*i/4;
        cyl(bench,M.glass,r*.176,.015,x+r*.633*cos(a),y+r*.633*sin(a),.103,16);
      }
    }
  }

  // Aft bulkhead reference: rear view from Atlantis after the servicing EVAs.
  function buildBulkhead() {
    const b=group(shroud,'Aft bulkhead • honeycomb laminate',0,0,-6.55);
    cyl(b,M.steel,R,.034,0,0,.017,144);
    ring(b,M.brass,2.139,2.164,.047,0,0,.006,144);
    for(let i=0;i<24;i++) {
      const a=i*pi/12;
      const slice=new T.RingGeometry(.27,2.134,8,1,a+.002,pi/12-.004);
      slice.rotateX(pi);
      mesh(b,slice,i%3===0?M.steel:M.silver,0,0,-.003);
      rib(b,M.silver,a,1.23,-.008,.008,.009,1.788);
      if([0,2,3,5,12,13,15,16,17,19,21].includes(i)) {
        rib(b,M.dark,a+.048,1.743,-.01,.116,.01,.581);
        for(const s of signs)cyl(b,M.silver,.022,.019,...p(a+.052+s*.018,1.644,-.018),10);
      }
      for(const r of [1.34,2.074])cyl(b,M.steel,.022,.016,...p(a,r,-.016),8);
    }
    for(const a of [.2,pi+.2])for(const j of signs) {
      const [x,y]=p(a+j*.27,1.461,0);
      cyl(b,M.black,.251,.063,x,y,-.044,42);
      cyl(b,M.silver,.234,.028,x,y,-.091,42);
      for(let k=0;k<8;k++) {
        const t=k*pi/4;
        box(b,M.white,.032,.076,.091,x+.248*cos(t),y+.248*sin(t),-.054).rotation.z=t;
      }
    }
    const scm=group(b,'SM4 • soft capture mechanism');
    ring(scm,M.steel,.497,.623,.071,0,0,-.57,96);
    ring(scm,M.dark,.477,.613,.016,0,0,-.526,96);
    for(let i=0;i<3;i++) {
      const a=pi/2+i*2*pi/3;
      rib(b,M.brass,a,1.278,-.034,.074,.059,1.635);
      rib(scm,M.gold,a,.766,-.073,.181,.117,.275);
      rib(scm,M.steel,a,.722,-.157,.151,.071,.157);
      for(const s of signs) {
        rod(scm,M.steel,p(a,.722,-.174),p(a+s*.733,.562,-.531),.032);
        rod(scm,M.silver,p(a,.766,-.169),p(a+s*.128,.562,-.532),.029);
        cyl(scm,M.steel,.041,.041,...p(a+s*.124,.849,-.103),10);
      }
      rod(scm,M.dark,p(a,.456,-.371),p(a+2*pi/3,.456,-.371),.023);
      rod(scm,M.steel,p(a,.456,-.371),p(a,.777,-.153),.019);
      cyl(scm,M.dark,.029,.015,...p(a,.557,-.611),12);
      cyl(scm,M.white,.015,.016,...p(a,.557,-.616),8);
    }
    cyl(scm,M.brass,.126,.119,0,0,-.085,16);
    cyl(scm,M.steel,.077,.196,0,0,-.222,16);
    box(scm,M.dark,.174,.174,.029,0,0,-.331);
    for(const j of signs)box(scm,M.white,.082,.082,.009,j*.044,j*.044,-.349);
    // Aft umbilicals and omnidirectional low-gain antenna.
    for(const s of signs) {
      box(b,M.foil,.296,.229,.113,s*.665,-1.231,-.068);
      for(let j=0;j<4;j++)cyl(b,M.gold,.026,.036,s*.665+(j-1.5)*.061,-1.222,-.14,10);
      wire(b,M.satin,[[s*.575,-1.167,-.088],[s*.244,-1.32,-.055],[s*.208,-1.75,-.054],[s*.483,-1.91,-.058]],.029);
    }
    cyl(b,M.gold,.183,.112,0,1.973,-.069,24);
    cyl(b,M.white,.137,.352,0,1.973,-.286,28);
    ball(b,M.white,.137,0,1.973,-.461);
    wire(b,M.foil,[[.035,1.97,-.124],[-.277,1.826,-.108],[-.521,1.442,-.091],[-.416,.919,-.075]],.029);
  }
}
