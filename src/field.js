// Synthetic processed RGB, not a survey or a catalogue. North is up, east left.
// Objects live on a fixed spherical shell so a nearby pointing preserves its
// neighbours, including across RA 0. Exposure and sensor noise are separate.
const TAU = Math.PI * 2, RAD = TAU / 360, FIELD = RAD / 20;
const {sin, cos, exp, sqrt, abs, floor, imul} = Math;
const clamp = x => Math.max(0, Math.min(1, x));
function randomStream(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Smooth, deterministic lattice with skewed octaves. Used for dust absorption,
// luminous gas and clumps of star formation, never as a detector noise layer.
const table = new Float32Array(512 * 512);
const seedTable = randomStream(441572);
for (let i = 0; i < table.length; i++) table[i] = seedTable() * 2 - 1;
function noise(x,y) {
  const i = floor(x), j = floor(y);
  let a = x-i, b = y-j;
  a *= a*(3-2*a);
  b *= b*(3-2*b);
  const x0 = i & 511, x1 = (i+1) & 511, y0 = (j & 511)*512, y1 = ((j+1) & 511)*512;
  return (1-b) * ((1-a)*table[y0+x0] + a*table[y0+x1])
            + b * ((1-a)*table[y1+x0] + a*table[y1+x1]);
}
function cloud(x,y,n,falloff) {
  let sum = 0, a = 1;
  for (let i=0;i<n;i++) {
    sum += a*noise(x,y);
    a *= falloff;
    const u = x*1.64 - y*1.22;
    y = x*1.22 + y*1.64 + 17.3;
    x = u + 35.1;
  }
  return sum;
}

function backdrop(rgb, size, longitude, latitude, north, plane) {
  // Galactic coordinates keep the wisps roughly parallel to the disk.
  // Crossfade over four field widths at the Galactic longitude seam.
  const lx = longitude * 7168 / TAU, ly = latitude / FIELD;
  const u = cos(north), v = sin(north);
  const dxScale = (7168/7200)/Math.max(.5,cos(latitude));
  const warm = clamp(.5 + .66 * noise(lx*.5,ly*.5));
  const violet = clamp(.34 + .77 * noise(lx*.5-5,ly*.5+48));
  const strength = Math.pow(plane,.73);
  const step = size>=768 ? 2 : 1;
  // Coarse samples of two independent turbulent flows. Reconstruct the last
  // filaments at native resolution, before applying the non-linear transfer.
  const cols = Math.ceil(size/step)+1;
  const emission = new Float32Array(cols*cols);
  const dust = new Float32Array(cols*cols);
  if(strength > .007) {
    for(let j=0;j<cols;j++) for(let i=0;i<cols;i++) {
      const a=i*step/size-.5, b=j*step/size-.5;
      const px = lx+(a*u+b*v)*dxScale, y=ly-(a*v-b*u);
      const blend=clamp(.5+(abs(px)-3584)*.25);
      for(let part=0;part<=(blend>0?1:0);part++) {
        const x = part ? px-Math.sign(px)*7168 : px;
        const w = part ? blend : 1-blend;
        const f = cloud(1.6*x,1.6*y+91,6,.52);
        const g = cloud(1.7*x+51,2.3*y,6,.53);
        const h = cloud(2.9*x+.49*f,3.4*y+.66*g,7,.57);
        const r = cloud(x*3.84+.45*g+.3*h,y*5.2+.8*f+.42*h+32,7,.57);
        emission[j*cols+i] += w*(.62*h + .3*f + .21*g);
        dust[j*cols+i] += w*(.59*r + .43*g - .26*h);
      }
    }
  }
  let k=0;
  for(let j=0;j<size;j++) {
    const row = floor(j/step)*cols, dy=j/step%1;
    for(let i=0;i<size;i++) {
      if(strength <= .007) {
        rgb[k++]=5.2;rgb[k++]=7;rgb[k++]=11.7;
        continue;
      }
      const a=i/size-.5, b=j/size-.5;
      const x = (lx+(a*u+b*v)*dxScale)*195, y=(ly-a*v+b*u)*195;
      const fine = noise(x,y)*.023 + noise(x*2.375,y*2.375)*.012;
      const n=row+floor(i/step), m=n+cols, dx=i/step%1;
      const gas = (1-dy)*((1-dx)*emission[n]+dx*emission[n+1])
                    + dy*((1-dx)*emission[m]+dx*emission[m+1])+fine;
      const cloudDepth = (1-dy)*((1-dx)*dust[n]+dx*dust[n+1])
                    + dy*((1-dx)*dust[m]+dx*dust[m+1])-fine;
      const wall = cloudDepth-.165;
      const transmission = 1/(1+exp(wall*9));
      const rim = 1/(1+wall*wall*370);
      const hot = strength*(.22+clamp(.48+gas*.79)**2)*transmission;
      const red = strength*(.17+clamp(.54+gas*.54)**2)*(1-transmission)
                         * (1-clamp(wall*.79));
      const edge = strength * rim * clamp(.635 + gas*.43);
      const filaments = strength/(1+abs(gas-.385)*36)*transmission;
      rgb[k++] = 5.2 + hot*(50+violet*59)+red*155+edge*162+filaments*54;
      rgb[k++] = 7 + hot*(108-violet*54)+red*(38+warm*44)+edge*(62+warm*49)+filaments*59;
      rgb[k++] = 11.7 + hot*(154-violet*18)+red*(21+violet*38)+edge*38+filaments*69;
    }
  }
}

export function paintField(canvas,ra,dec,stars=[]) {
  const ctx=canvas.getContext('2d'), size=canvas.width;
  const rgb=new Float32Array(size*size*3);
  const alpha=(ra%360)*RAD, delta=dec*RAD;
  const ca=cos(alpha),sa=sin(alpha),cd=cos(delta),sd=sin(delta);
  const nx=cd*ca, ny=cd*sa, nz=sd;
  // J2000 equatorial to Galactic axes. South and west in the tangent plane.
  const gx=-.05487556*nx-.87343709*ny-.48383502*nz;
  const gy=.49410943*nx-.44482963*ny+.74698224*nz;
  const gz=-.86766615*nx-.19807637*ny+.45598378*nz;
  const lat=Math.asin(Math.min(1,Math.max(-1,gz)));
  const north=Math.atan2(.86766615*sa-.19807637*ca,
    -.86766615*sd*ca-.19807637*sd*sa-.45598378*cd);
  const plane=exp(-Math.pow(abs(lat)/(RAD*13.5),1.48));
  backdrop(rgb,size,Math.atan2(gy,gx),lat,north,plane);
  const scale=size/1024;
  const R=1/FIELD, cx=nx*R, cy=ny*R, cz=nz*R;

  // A Gaussian core, a broader Moffat-like halo and the four spikes from
  // the secondary support. The spike direction is shared across the image.
  const roll=.24+.38*noise(cx/9+cy/7,cz/10);
  const cr=cos(roll), sr=sin(roll);
  function star(px,py,power,temp) {
    const rad=Math.max(.49,scale*(.46+.48*power**.41));
    const flare=clamp((power-1.45)/6);
    const extent=4*rad+scale*(Math.min(power,3)*2+flare*66+Math.max(0,power-11)*5);
    const r=temp<0?1+.34*temp:1, g=1-.34*Math.max(temp,0)-.17*abs(temp),
          b=temp<0?1:1-.75*temp;
    const x0=Math.max(0,floor(px-extent)), x1=Math.min(size-1,px+extent);
    const y0=Math.max(0,floor(py-extent)), y1=Math.min(size-1,py+extent);
    for(let j=y0;j<=y1;j++) {
      let k=(j*size+x0)*3;
      const y=j-py;
      for(let i=x0;i<=x1;i++,k+=3) {
        const x=i-px, d2=x*x+y*y, d=d2/(rad*rad);
        let flux=power*(207*exp(-.49*d)+19/(1+.104*d));
        if(flare>0) {
          const axis=Math.min(abs(x*cr-y*sr),abs(x*sr+y*cr))/Math.max(.6,scale);
          flux+=flare*(68/(1+.009*d)+149*exp(-.93*axis*axis))
                     * Math.max(0,1-sqrt(d2)/extent);
        }
        rgb[k]+=r*flux; rgb[k+1]+=g*flux; rgb[k+2]+=b*flux;
      }
    }
  }

  function galaxy(px,py,radius,rand) {
    const phi=rand()*TAU, c=cos(phi), s=sin(phi);
    const spiral=rand()<.56 && radius>12;
    const q=(spiral?.23:.34)+rand()*(spiral?.68:.65);
    const a=radius*scale, b=Math.max(.76,a*q);
    const spiralPhase=TAU*rand(), pitch=(rand()>.5?1:-1)*(3.4+rand()*3.4);
    const arms=rand()<.78?2:3, bar=rand()*.13, seed=rand()*213;
    const flux=(.64+rand()*.83)*clamp((radius+1)/7);
    const red=rand();
    const x0=Math.max(0,floor(px-a)), x1=Math.min(size-1,px+a);
    const y0=Math.max(0,floor(py-a)), y1=Math.min(size-1,py+a);
    for(let j=y0;j<=y1;j++) {
      let k=(j*size+x0)*3;
      for(let i=x0;i<=x1;i++,k+=3) {
        const x=((i-px)*c+(j-py)*s)/a, y=((j-py)*c-(i-px)*s)/b;
        const r=sqrt(x*x+y*y);
        if(r>=1)continue;
        const taper=clamp((1-r)*4)*flux;
        if(!spiral) {
          const halo=taper*(213*exp(-5.3*r)+96*exp(-31*r*r));
          rgb[k]+=halo*(.67+.52*red);
          rgb[k+1]+=halo*(.96-.24*red);
          rgb[k+2]+=halo*(1.1-.77*red);
          continue;
        }
        const fract=cloud(x*10+seed,y*10,3,.54);
        const winding=arms*Math.atan2(y,x)+spiralPhase+pitch*Math.log(r+.055)+.41*fract;
        const resolved=clamp(b*r*.23);
        const arm=(.5+.5*cos(winding))**3*resolved+.24*(1-resolved);
        const dust=1-.68*(.5+.5*cos(winding+1.06))**6*clamp(1.5-r)*resolved;
        const bulge=taper*exp(-5.5*r)*(82+217*exp(-6*r)+96*exp(-(x*x+9*y*y)/(bar+.003)));
        const disk=taper*exp(-2.73*r)*(44+arm*(137+96*fract));
        const knots=taper*arm*clamp((fract-.46)*2.6)*clamp((.82-r)*2.2)*resolved;
        rgb[k]+=dust*(bulge*1.33+disk*.66)+knots*135;
        rgb[k+1]+=dust*(bulge*1.05+disk*.95)+knots*26;
        rgb[k+2]+=dust*(bulge*.75+disk*1.31)+knots*55;
      }
    }
  }

  // One cell is one field-width. Sampling a unit-thick shell avoids a
  // longitude seam and the excess source density of a polar RA/Dec grid.
  function scatter(salt,count,margin,draw) {
    for(let i=floor(cx)-2;i<=floor(cx)+2;i++)
      for(let j=floor(cy)-2;j<=floor(cy)+2;j++)
        for(let k=floor(cz)-2;k<=floor(cz)+2;k++) {
          const rand=randomStream(imul(i,73856093)^imul(j,19349663)^imul(k,83492791)^salt);
          for(let n=0;n<Math.round(count);n++) {
            const x=i+rand()-cx, y=j+rand()-cy, z=k+rand()-cz;
            const seed=rand()*4294967296;
            if(abs(x*nx+y*ny+z*nz)>.5) continue;
            const u=sa*x-ca*y, v=sd*(ca*x+sa*y)-cd*z;
            if(abs(u)>.5+margin || abs(v)>.5+margin) continue;
            draw((u+.5)*size,(v+.5)*size,randomStream(seed));
          }
        }
  }
  scatter(0x62178, 1015*(1-plane)**2, .04, (x,y,r)=>galaxy(x,y,2.5+19*r()**7,r));
  scatter(0x45121, 10*(1-plane)**2, .17, (x,y,r)=>galaxy(x,y,25+101*r()**2,r));
  scatter(0x42513, 4*(1-plane)**2, .24, (x,y,r)=>{
    const width=.04+.11*r(), total=35+80*r();
    for(let i=0;i<total;i++) {
      const t=TAU*r(), d=width*size*sqrt(-Math.log(.003+r()*.997));
      galaxy(x+cos(t)*d,y+sin(t)*d,2.8+15*r()**3,r);
    }
  });
  scatter(0x33155, 660+3300*plane, .04, (x,y,r)=>{
    star(x,y,.043+.89*r()**7,r()*1.92-.98);
  });
  scatter(0x52012, 5*plane, .29, (x,y,r)=>{
    const radius=(.05+r()*.116)*size, density=130+floor(470*r());
    for(let i=0;i<density;i++) {
      const t=r()*TAU, d=radius*sqrt(-Math.log(.001+r()*.999))*r();
      star(x+cos(t)*d,y+sin(t)*d,.082+1.99*r()**8,r()*1.64-1);
    }
  });
  scatter(0x23841, 21+89*plane, .1, (x,y,r)=>{
    star(x,y,.57+2*r()**3+7.8*r()**18,r()*1.79-.9);
  });

  // Overlay actual catalog positions on the generated field. The star
  // profiles and colours are illustrative and intentionally compressed.
  for(const [a,d,m,ci] of stars){
    if(abs(d-dec)>.055)continue;
    const da=a*RAD-alpha,lat=d*RAD,cs=cos(lat);
    const depth=cd*cs*cos(da)+sd*sin(lat);
    if(depth<1-FIELD*FIELD)continue;
    const x=.5-cs*sin(da)/(depth*FIELD),y=.5+(sd*cs*cos(da)-cd*sin(lat))/(depth*FIELD);
    star(x*size,y*size,16+3*(6.5-m),Math.min(.98,Math.max(-1,((ci??.4)-.44)*.85)));
  }
  const out=ctx.createImageData(size,size), data=out.data;
  function shoulder(x) {
    return x<150?x:255-105*exp((150-x)/105);
  }
  for(let i=0,k=0;i<data.length;i+=4) {
    data[i]=shoulder(rgb[k++]);
    data[i+1]=shoulder(rgb[k++]);
    data[i+2]=shoulder(rgb[k++]);
    data[i+3]=255;
  }
  ctx.putImageData(out,0,0);
}
