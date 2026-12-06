/**
 * Procedural textures for the Hubble SM4 model.
 * Everything is generated on <canvas> at start-up, so the viewer stays a single
 * self-contained HTML file with no external image assets.
 */
import * as THREE from 'three';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finish(tex, { srgb = false, repeat = null, aniso = 8 } = {}) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = aniso;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Height field (Float32Array, tileable) -> tangent-space normal map canvas. */
function normalCanvas(h, w, hgt, strength = 1) {
  const c = canvas(w, hgt);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, hgt);
  const d = img.data;
  for (let y = 0; y < hgt; y++) {
    const ym = ((y - 1 + hgt) % hgt) * w;
    const yp = ((y + 1) % hgt) * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (h[y * w + xp] - h[y * w + xm]) * 0.5 * strength;
      const dy = (h[yp + x] - h[ym + x]) * 0.5 * strength;
      // canvas y runs downward, texture v runs upward (flipY)
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Crumpled-foil height field: each Voronoi cell is a tilted facet. Neighbouring
 * facets are blended with smooth weights, so creases stay soft instead of
 * forming a hard-edged mosaic.
 */
function facetField(size, G, rand, tiltDeg, sharpness = 7) {
  const pts = [];
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      pts.push({
        x: (i + rand()) / G,
        y: (j + rand()) / G,
        a: (rand() - 0.5) * 2,
        b: (rand() - 0.5) * 2,
        r: rand(),
      });
    }
  }
  const k = size * Math.tan((tiltDeg * Math.PI) / 180);
  const s = G * G * sharpness;
  const out = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    const v = py / size;
    const cj = Math.floor(v * G);
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const ci = Math.floor(u * G);
      let sum = 0, hh = 0, rr = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const p = pts[((cj + dj + G) % G) * G + ((ci + di + G) % G)];
          let dx = u - p.x, dy = v - p.y;
          dx -= Math.round(dx); dy -= Math.round(dy);
          const w = Math.exp(-(dx * dx + dy * dy) * s);
          sum += w;
          hh += w * (p.a * dx + p.b * dy);
          rr += w * p.r;
        }
      }
      out[py * size + px] = (hh / sum) * k;
      rough[py * size + px] = rr / sum;
    }
  }
  return { h: out, r: rough };
}

function valueNoise(size, cells, rand) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells;
    const y0 = Math.floor(fy), ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const x0 = Math.floor(fx), tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = g[(y0 % cells) * cells + (x0 % cells)];
      const b = g[(y0 % cells) * cells + ((x0 + 1) % cells)];
      const c = g[((y0 + 1) % cells) * cells + (x0 % cells)];
      const d = g[((y0 + 1) % cells) * cells + ((x0 + 1) % cells)];
      out[y * size + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}

/** Crinkled aluminised blanket (forward shell, light shield, flare). */
function makeCrinkle(aniso) {
  const size = 512;
  const rand = rng(20090511);
  const big = facetField(size, 5, rand, 14);
  const mid = facetField(size, 13, rand, 11);
  const fine = facetField(size, 34, rand, 7);
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = big.h[i] + mid.h[i] + fine.h[i];
  const normal = finish(new THREE.CanvasTexture(normalCanvas(h, size, size, 1)), { aniso });

  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const r = 0.14 + 0.16 * big.r[i] + 0.07 * mid.r[i] + 0.04 * fine.r[i];
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = Math.min(255, r * 255);       // G = roughness
    img.data[i * 4 + 2] = 200;                          // B = metalness (~0.78)
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const rm = finish(new THREE.CanvasTexture(c), { aniso });
  return { normal, rm };
}

/**
 * Aft-shroud outer skin: 4 x 4 flat silvered panels per tile with taped seams and a faint
 * crinkle. The STS-125 photograph shows smooth panels with seams, not a stitched quilt.
 */
function makeQuilt(aniso) {
  const size = 1024;
  const cells = 4;
  const rand = rng(199312);
  const h = new Float32Array(size * size);
  const noise = valueNoise(size, 48, rand);
  const fine = valueNoise(size, 160, rand);
  const tint = [];
  for (let i = 0; i < cells * cells; i++) tint.push(0.93 + rand() * 0.14);

  const col = canvas(size, size);
  const cctx = col.getContext('2d');
  const rm = canvas(size, size);
  const rctx = rm.getContext('2d');
  const cimg = cctx.createImageData(size, size);
  const rimg = rctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const cv = (v * cells) % 1;
    const j = Math.floor(v * cells);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cu = (u * cells) % 1;
      const i = Math.floor(u * cells);
      const edge = Math.min(cu, 1 - cu, cv, 1 - cv);          // 0 at the seam
      const fold = Math.min(1, edge / 0.08);                    // shallow fold either side of the seam
      h[y * size + x] = fold * 3 + noise[y * size + x] * 4 + fine[y * size + x] * 1.2;

      const t = tint[j * cells + i] * (0.96 + 0.04 * noise[y * size + x]);
      let r = 214 * t, g = 220 * t, b = 228 * t;
      let rough = 0.34 + 0.08 * noise[y * size + x];
      let metal = 0.25;
      if (edge < 0.014) { r *= 0.62; g *= 0.63; b *= 0.66; rough = 0.6; }     // seam
      else if (edge < 0.05) { r = Math.min(255, r * 1.05); g = Math.min(255, g * 1.05); b = Math.min(255, b * 1.05); rough = 0.3; }  // tape
      const k = (y * size + x) * 4;
      cimg.data[k] = r; cimg.data[k + 1] = g; cimg.data[k + 2] = b; cimg.data[k + 3] = 255;
      rimg.data[k] = 255; rimg.data[k + 1] = rough * 255; rimg.data[k + 2] = metal * 255; rimg.data[k + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  return {
    map: finish(new THREE.CanvasTexture(col), { srgb: true, aniso }),
    rm: finish(new THREE.CanvasTexture(rm), { aniso }),
    normal: finish(new THREE.CanvasTexture(normalCanvas(h, size, size, 1)), { aniso }),
  };
}

/**
 * Solar array front: dark GaAs cells with a fine interconnect grid.
 * The pattern is band-limited on purpose. Seen from 10 m one cell covers about 5 x 10 pixels,
 * so a hard seam or a bright interconnect line is a sub-pixel feature that beats against the
 * pixel grid and shimmers while the camera moves. The seams are wide and soft, the grid lines
 * are only slightly brighter than the cells, and the sheen runs once across the tile instead
 * of once per cell, so the mip chain averages the pattern out at a distance.
 */
function makeSolarCells(aniso) {
  const size = 512;
  const cols = 5, rows = 10;
  const rand = rng(20020301);
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const cw = size / cols, ch = size / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const t = rand();
      const r = Math.round(10 + t * 2), g = Math.round(13 + t * 2), b = Math.round(26 + t * 4);
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(i * cw, j * ch, cw, ch);
    }
  }
  // one cover-glass sheen across the tile
  const grd = ctx.createLinearGradient(0, 0, size, size);
  grd.addColorStop(0, 'rgba(120,150,210,0.05)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0)');
  grd.addColorStop(1, 'rgba(120,150,210,0.03)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, size, size);
  // seams: wide and soft, only slightly darker than the cells
  ctx.strokeStyle = 'rgba(3,5,9,0.5)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, size); ctx.stroke(); }
  for (let j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(0, j * ch); ctx.lineTo(size, j * ch); ctx.stroke(); }
  // interconnect lines along the seams, barely brighter than the cells
  ctx.strokeStyle = 'rgba(34,42,54,0.5)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, size); ctx.stroke(); }
  for (let j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(0, j * ch); ctx.lineTo(size, j * ch); ctx.stroke(); }
  return { map: finish(new THREE.CanvasTexture(c), { srgb: true, aniso: Math.min(aniso, 2) }) };
}

/**
 * Solar array back, one tile per sub-panel (1.22 m x 1.70 m): light beige-grey
 * blanket with a row of orange square markers along the centre line.
 */
function makeArrayBack(aniso) {
  const w = 256, h = 356;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dcd9cf';
  ctx.fillRect(0, 0, w, h);
  const rand = rng(77);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = 'rgba(118,116,108,' + (0.03 + rand() * 0.05) + ')';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 10, 1 + rand() * 3);
  }
  ctx.strokeStyle = '#a3a59f';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  ctx.fillStyle = '#d9782b';
  const s = 15;
  for (let k = 0; k < 7; k++) ctx.fillRect(w / 2 - s / 2, ((k + 0.5) / 7) * h - s / 2, s, s);
  return { map: finish(new THREE.CanvasTexture(c), { srgb: true, aniso }) };
}

/**
 * Aft bulkhead: silver-grey taped panels with radial seams, lighter and darker
 * patches. It reads silver-grey in sunlight and dark when it is in shadow and
 * reflecting space, as in the two STS-125 photographs.
 */
function makeBulkhead(aniso) {
  const size = 1024;
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const rand = rng(125);
  ctx.fillStyle = '#dfe3e8';
  ctx.fillRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2, R = size / 2;
  // lighter and darker rectangular patches (tape / panel repairs seen in the photos)
  for (let i = 0; i < 30; i++) {
    const a = rand() * Math.PI * 2, rr = (0.25 + rand() * 0.7) * R;
    const w = 40 + rand() * 110, h = 25 + rand() * 70;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    ctx.rotate(a + Math.PI / 2 + (rand() - 0.5) * 0.3);
    const v = i % 4 === 3 ? 120 + Math.floor(rand() * 30) : 190 + Math.floor(rand() * 40);
    ctx.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 7) + ',0.55)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(38,40,44,0.85)';
  ctx.lineWidth = 3;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
  }
  for (const f of [0.2, 0.42, 0.62, 0.8, 0.93]) {
    ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke();
  }
  // stencil marks
  ctx.fillStyle = 'rgba(225,228,232,0.8)';
  ctx.font = 'bold 20px sans-serif';
  for (let k = 0; k < 10; k++) {
    const a = rand() * Math.PI * 2, rr = (0.3 + rand() * 0.6) * R;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(String(20 + Math.floor(rand() * 60)), 0, 0);
    ctx.restore();
  }
  return { map: finish(new THREE.CanvasTexture(c), { srgb: true, aniso }) };
}

/** NASA "worm" logotype, drawn as red strokes on a transparent canvas. */
function makeWorm(aniso) {
  const c = canvas(880, 260);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#e5392b';
  ctx.lineWidth = 36;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const y0 = 55, y1 = 205;
  const path = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  };
  path([[70, y1], [70, y0], [200, y1], [200, y0]]);            // N
  path([[275, y1], [345, y0], [415, y1]]);                      // A
  ctx.beginPath();                                              // S
  ctx.moveTo(612, y0 + 30);
  ctx.bezierCurveTo(596, y0 - 8, 508, y0 - 6, 504, y0 + 48);
  ctx.bezierCurveTo(500, y0 + 92, 606, y0 + 74, 616, y0 + 112);
  ctx.bezierCurveTo(624, y1 + 2, 522, y1 + 10, 496, y1 - 30);
  ctx.stroke();
  path([[690, y1], [760, y0], [830, y1]]);                      // A
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return { map: tex };
}

/** Light-tight purge vent: dark mesh centre with a lighter rim (or glassy variant). */
function makeVent(aniso, glassy) {
  const size = 256;
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  ctx.fillStyle = glassy ? '#aeb9c6' : '#b9bdc2';
  ctx.fillRect(0, 0, size, size);
  const g = ctx.createRadialGradient(cx, cx, 10, cx, cx, size * 0.46);
  if (glassy) { g.addColorStop(0, '#3d5f8f'); g.addColorStop(0.7, '#2b4266'); g.addColorStop(1, '#1c2a40'); }
  else { g.addColorStop(0, '#3c3f43'); g.addColorStop(1, '#25272a'); }
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cx, size * 0.44, 0, Math.PI * 2); ctx.fill();
  if (!glassy) {
    ctx.strokeStyle = 'rgba(110,114,120,0.55)';
    ctx.lineWidth = 1;
    for (let k = -12; k <= 12; k++) {
      ctx.beginPath(); ctx.moveTo(cx + k * 8, 0); ctx.lineTo(cx + k * 8, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, cx + k * 8); ctx.lineTo(size, cx + k * 8); ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#c9d2dc';
    ctx.lineWidth = 9;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(cx, cx); ctx.lineTo(cx + Math.cos(a) * size * 0.42, cx + Math.sin(a) * size * 0.42); ctx.stroke();
    }
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.arc(cx, cx, 16, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#6d7278';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cx, size * 0.45, 0, Math.PI * 2); ctx.stroke();
  return { map: finish(new THREE.CanvasTexture(c), { srgb: true, aniso }) };
}

/** Equipment-section bay door without a NOBL: grey panel with two dark access doors. */
function makeBayDoor(aniso) {
  const size = 256;
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7f868e';
  ctx.fillRect(0, 0, size, size);
  const rand = rng(5);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = 'rgba(255,255,255,' + rand() * 0.04 + ')';
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 14, 1 + rand() * 2);
  }
  ctx.strokeStyle = '#5d646b';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  for (const x0 of [26, 136]) {
    ctx.fillStyle = '#2a2e33';
    ctx.fillRect(x0, 46, 94, 164);
    ctx.strokeStyle = '#aab0b6';
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, 46, 94, 164);
    ctx.fillStyle = '#c8ccd0';
    ctx.fillRect(x0 + 70, 118, 14, 22);
  }
  return { map: finish(new THREE.CanvasTexture(c), { srgb: true, aniso }) };
}

/** Small white stencil text on a transparent canvas (bay numbers etc.). */
export function makeTextDecal(text, aniso = 4) {
  const c = canvas(128, 64);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 64);
  ctx.fillStyle = '#eef0f2';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

export function createTextures(aniso = 8) {
  return {
    crinkle: makeCrinkle(aniso),
    quilt: makeQuilt(aniso),
    cells: makeSolarCells(aniso),
    arrayBack: makeArrayBack(aniso),
    bulkhead: makeBulkhead(aniso),
    worm: makeWorm(aniso),
    vent: makeVent(aniso, false),
    ventGlass: makeVent(aniso, true),
    bayDoor: makeBayDoor(aniso),
  };
}
