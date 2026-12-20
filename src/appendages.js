// HST rigid SA3 wings and S-band HGAs. Metres. +V1 = Z, +V2 = X, +V3 = Y.
// NASA SM4 media guide, figs. 5-2, 5-9 and 5-25. The two pairs of long
// panels run across each mast, as seen in the STS-125 release photographs.
const SOLAR_Z = -1;
const ANTENNA_Z = -1;
const INNER = 3.55;
const SPAN = 2.60;
const LENGTH = 7.10;
const PITCH = 0.082;
const SIGNS = [-1, 1];

// Bake the small conductors into the cell map. One opaque textured face
// per rigid panel keeps these lines mip-filtered even at grazing angles.
function photovoltaics(T) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 2048;
  const g = c.getContext('2d');
  const cols = 16, rows = 76;
  const w = c.width / cols, h = c.height / rows;
  g.fillStyle = '#0c1426';
  g.fillRect(0, 0, c.width, c.height);
  let state = 125;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < cols; ++i) {
    const x = i * w;
    const hue = 219 + Math.floor(random() * 6);
    const dark = 17 + random() * 7;
    for (let j = 0; j < rows; ++j) {
      const y = j * h;
      const k = dark + 6 * random();
      g.fillStyle = 'hsl(' + hue + ', 64%, ' + k + '%)';
      g.beginPath();
      g.moveTo(x+1.4, y+3);
      g.lineTo(x+4, y+.9);
      g.lineTo(x+w-4, y+.9);
      g.lineTo(x+w-1.4, y+3);
      g.lineTo(x+w-1.4, y+h-3);
      g.lineTo(x+w-4, y+h-.9);
      g.lineTo(x+4, y+h-.9);
      g.lineTo(x+1.4, y+h-3);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(155,189,239,.21)';
      for (let v=1; v<12; ++v) g.fillRect(x+v*w/12-.4, y+1, .8, h-2);
      g.fillStyle = '#7f8ead';
      g.fillRect(x+1.8, y+h/2, w-3.6, .85);
      g.fillStyle = '#c3b69b';
      g.fillRect(x+7, y-.5, 4, 1.35);
      g.fillRect(x+w-12, y-.5, 4, 1.35);
    }
    g.fillStyle = i % 4 === 0 ? '#92a7c8' : '#5e739b';
    g.fillRect(x, 0, i % 4 === 0 ? 1.75 : 1, c.height);
  }
  // Each quarter is bisected by a fine, bright divider.
  g.fillStyle = '#c2c6ca';
  g.fillRect(c.width/2-3, 0, 6, c.height);
  g.fillStyle = '#494b55';
  g.fillRect(c.width/2-.8, 0, 1.6, c.height);
  for (let j=1; j<rows; ++j) {
    g.fillStyle = j % 19 === 0 ? '#8e9aba' : '#415271';
    g.fillRect(0, j*h-.55, c.width, j % 19 === 0 ? 2.2 : .85);
  }
  const map = new T.CanvasTexture(c);
  map.name = 'SA3 | GaAs cell strings and interconnects';
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({
    name: 'SA3 | anti-reflection glass over gallium arsenide',
    map, metalness: .27, roughness: .305, envMapIntensity: .68
  });
}

function rigidPanel(pivot, api, cell, s, lane, half) {
  const {T, M, group, mesh, box, rod} = api;
  const width = SPAN/2-.026, height = LENGTH/2-.163;
  const posX = s * (INNER + SPAN*(.5+.25*lane));
  const posZ = half * (LENGTH/2 - height/2);
  const panel = group(pivot,
    (half>0 ? 'Forward' : 'Aft') + (lane>0 ? ' outboard panel' : ' inboard panel'),
    posX, 0, posZ);
  const a = width/2, b = height/2;
  box(panel, M.white, width, .043, height, 0, -.002, 0, 'Al-Li panel substrate');
  const face = mesh(panel, new T.PlaneGeometry(width-.019,height-.017),
    cell, 0,.0215,0, 'GaAs array');
  face.rotation.x = -Math.PI/2;
  for (const d of SIGNS) {
    const edge = d*s === lane;
    box(panel, edge ? M.silver : M.brass, .018,.054,height+.005,d*(a+.0005),-.001,0);
    box(panel, M.steel, width-.007,.051,.014,0,-.001,d*b);
    // Foil-wrapped ribs and routing on the non-illuminated face.
    box(panel, M.satin,.038,.024,height-.044,d*(a-.023),-.033,0);
    box(panel, M.satin,width-.078,.032,.058,0,-.036,d*(b-.034));
    rod(panel, M.white, [d*(a-.071),-.043,half*(b-.082)],
      [0,-.043,-half*(b-.082)],.012);
    box(panel, M.silver,.063,.064,.09,d*(a-.035),-.011,half*(b-.05));
  }
  for (let i = -2; i <= 2; ++i) {
    const z = i*(height-.42)/4;
    box(panel,M.kapton,.052,.009,.055,0,-.028,z);
    box(panel,M.gold,.032,.007,.039,0,-.035,z);
    box(panel,M.steel,.017,.019,.06,s*lane*(a+.012),-.009,z);
  }
  // Two white edge stays at each wing tip.
  const base = half*(b+.097);
  rod(panel, M.white, [-a,-.043,base], [a,-.043,base],.015);
  for (const d of SIGNS) {
    rod(panel, M.silver, [d*(a-.02),-.025,half*(b-.04)],
      [d*(a-.02),-.043,base],.021);
    box(panel, M.brass,.058,.052,.047,d*(a-.02),-.043,base);
  }
}

function solarWing(root, api, cell, s) {
  const {M, group, box, rod, wire} = api;
  const side = s>0 ? '+V2' : '−V2';
  const mount = group(root, 'SA3 | ' + side, 0,0,SOLAR_Z);
  const fixed = group(mount, 'Solar array drive and mast');
  const along = (p,mat,x1,x2,r,n=20) =>
    rod(p,mat,[s*x1,0,0],[s*x2,0,0],r,n);
  box(fixed,M.satin,.142,.56,.58,s*1.58,0,0);
  box(fixed,M.steel,.094,.44,.52,s*1.684,0,0);
  along(fixed,M.gold,1.73,1.796,.203,28);
  along(fixed,M.dark,1.796,1.89,.179);
  along(fixed,M.silver,1.89,2.252,.17);
  along(fixed,M.brass,2.252,2.307,.183);
  along(fixed,M.steel,2.307,2.384,.129);
  for (const d of SIGNS) {
    box(fixed,M.foil,.274,.131,.321,s*1.78,d*.249,-.044);
    box(fixed,M.silver,.101,.084,.288,s*1.95,d*.23,-.034);
    wire(fixed,M.black,[[s*1.63,.16*d,.22],[s*1.84,.21*d,.255],
      [s*2.1,.116*d,.223],[s*2.24,.065*d,.137]],.014);
    wire(fixed,M.copper,[[s*1.69,.16*d,-.196],[s*1.88,.21*d,-.254],
      [s*2.1,.121*d,-.196],[s*2.27,.074*d,-.132]],.011);
  }
  const pivot = group(mount,'SA3 pitch ' + side);
  pivot.userData.wing = true;
  pivot.rotation.x = PITCH;
  const spar = group(pivot,'Central spar and deployment truss');
  along(spar,M.satin,2.385,3.672,.115);
  for (const r of [2.45,2.65,3.12,3.42,3.57]) {
    along(spar,M.silver,r-.022,r+.022,.13);
    along(spar,M.steel,r+.022,r+.034,.127);
  }
  along(spar,M.foil,3.672,INNER+SPAN-.08,.076);
  for (const d of SIGNS) {
    const tip = INNER+SPAN;
    rod(spar,M.silver,[s*2.62,-.012,.091*d],[s*INNER,-.028,.149*d],.023);
    rod(spar,M.gold,[s*2.82,.049,.1*d],[s*3.535,.063,.141*d],.012);
    box(spar,M.silver,SPAN,.064,.032,s*(INNER+SPAN/2),-.025,.133*d);
    wire(spar,M.copper,[[s*2.51,-.065,.089*d],[s*3.42,-.09,.092*d],
      [s*3.65,-.084,.124*d],[s*4.13,-.084,.124*d]],.011);
    for (let i=0; i<4; ++i) {
      const x = INNER+i*SPAN/4;
      rod(spar,M.white,[s*x,.012,.132*d],[s*(x+SPAN/8),.017,.026*d],.017);
      rod(spar,M.white,[s*(x+SPAN/8),.017,.026*d],[s*(x+SPAN/4),.012,.132*d],.017);
    }
    for (const x of [INNER+.036, INNER+SPAN/2, tip-.036]) {
      box(spar,M.steel,.108,.115,.105,s*x,-.021,.15*d);
      rod(spar,M.silver,[s*(x-.082),.025,.15*d],[s*(x+.082),.025,.15*d],.035);
      box(spar,M.brass,.042,.024,.059,s*x,.063,.15*d);
    }
    for (const lane of SIGNS) rigidPanel(pivot,api,cell,s,lane,d);
  }
  box(spar,M.silver,.16,.175,.217,s*(INNER+.043),0,0);
  box(spar,M.silver,.116,.146,.19,s*(INNER+SPAN-.03),0,0);
}

// The front and rear carbon skins follow separate paraboloids with a
// machined perimeter. Sharing an axis makes the gimballed heads editable.
function reflector(head,api,skins) {
  const {T,M,mesh,group,rod,box,cyl} = api;
  box(head,M.gold,.19,.16,.118,0,0,.032);
  rod(head,M.brass,[-.141,0,.041],[.141,0,.041],.068,24);
  box(head,M.steel,.377,.215,.027,0,0,.109);
  for (const u of SIGNS) for (const v of SIGNS) {
    rod(head,M.silver,[u*.164,v*.086,.118],[u*.19,v*.122,.248],.013);
  }
  box(head,M.silver,.424,.28,.023,0,0,.244);
  cyl(head,M.brass,.139,.052,0,0,.281,24);
  const dish = group(head,'Parabolic reflector',0,0,.305);
  const radius = .675, depth = .168;
  const curve = (r) => depth*(r/radius)**2;
  for (const sign of SIGNS) {
    const path = [];
    for(let i=0; i<=20; ++i){
      // LatheGeometry's upward normals are generated by decreasing radius.
      const r = radius*(sign>0 ? 20-i : i)/20;
      path.push(new T.Vector2(r,curve(r)+(sign>0 ? .018 : 0)));
    }
    const lathe = new T.LatheGeometry(path,84);
    lathe.rotateX(Math.PI/2);
    mesh(dish,lathe,sign>0 ? skins.front : skins.back,0,0,0,
      sign>0 ? 'RF surface' : 'Graphite-epoxy back');
  }
  const edge = new T.CylinderGeometry(radius,radius,.018,84,1,true);
  edge.rotateX(Math.PI/2);
  mesh(dish,edge,M.steel,0,0,depth+.009,'Honeycomb edge');
  cyl(dish,M.steel,.095,.04,0,0,.036,24);
  cyl(dish,M.silver,.033,.35,0,0,.228,18);
  cyl(dish,M.gold,.047,.085,0,0,.403,18);
  cyl(dish,M.white,.057,.039,0,0,.464,18);
  for(let j=0; j<3; ++j) {
    const ang = j*Math.PI*2/3;
    const x = Math.cos(ang), y = Math.sin(ang);
    rod(dish,M.steel,[x*.563,y*.563,curve(.563)+.015],[x*.032,y*.032,.412],.0075);
  }
}

function antenna(root,api,skins,s) {
  const {T,M,group,box,rod,wire,ball} = api;
  const mount = group(root, 'HGA | ' + (s>0 ? '+V3' : '−V3'),0,0,ANTENNA_Z);
  if (s<0) mount.rotation.z = Math.PI;
  const mast = group(mount,'HGA mast and hinge drive');
  box(mast,M.satin,.45,.154,.486,0,1.57,0);
  box(mast,M.steel,.268,.162,.326,0,1.706,0);
  rod(mast,M.silver,[-.205,1.776,0],[.205,1.776,0],.102,20);
  for (const i of SIGNS) {
    box(mast,M.foil,.087,.165,.24,i*.19,1.708,-.027);
    rod(mast,M.gold,[i*.167,1.777,0],[i*.222,1.777,0],.079,20);
    rod(mast,M.silver,[i*.156,1.722,.094],[i*.029,2.055,0],.021);
  }
  rod(mast,M.steel,[0,1.853,0],[0,2.090,0],.074,18);
  box(mast,M.silver,.081,2.79,.086,0,3.481,0);
  box(mast,M.white,.06,2.761,.007,0,3.48,.045);
  rod(mast,M.dark,[.047,2.031,0],[.047,4.874,0],.012,8);
  for (let k=0; k<=9; ++k) {
    box(mast,M.steel,.106,.018,.104,.003,2.114+.303*k,0);
  }
  wire(mast,M.copper,[[.047,4.654,0],[.195,4.694,.01],[.205,4.862,0],
    [.041,4.966,.044]],.011);
  rod(mast,M.steel,[0,4.829,0],[0,4.922,0],.07,20);
  rod(mast,M.gold,[0,4.922,0],[0,4.99,0],.089,20);
  ball(mast,M.brass,.09,0,5.008,0);
  const head = group(mount,'Twin-axis gimbal',0,5.018,0);
  const aim = s>0 ? new T.Vector3(-.43,.49,.76) : new T.Vector3(-.69,.31,-.65);
  head.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),aim.normalize());
  reflector(head,api,skins);
}

export function buildAppendages(root, api) {
  const {T} = api;
  const cell = photovoltaics(T);
  const skins = {
    front:new T.MeshStandardMaterial({name:'HGA | graphite face',color:0x646a76,
      metalness:.28,roughness:.48}),
    back:new T.MeshStandardMaterial({name:'HGA | graphite reverse',color:0x383942,
      metalness:.22,roughness:.58})
  };
  for (const s of SIGNS) {
    solarWing(root,api,cell,s);
    antenna(root,api,skins,s);
  }
}
