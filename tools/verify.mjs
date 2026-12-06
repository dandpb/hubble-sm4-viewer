// Numeric alignment, panel-kinematics and flicker checks for dist/hubble-sm4.html.
// usage: node tools/verify.mjs [--json <file>] [--diff <dir>] [--quick]
//
//   --json <file>  where to write the full report (default docs/verification-report.json)
//   --diff <dir>   also write a heat map of the worst frame pair of every flicker probe
//   --quick        skip the orbit and panel-motion flicker probes
//   --only <text>  run only the flicker probes whose name contains <text>
//   --pairs        print the frame-to-frame change of every probe
//
// Everything is measured on the built model inside the real viewer page
// (window.hubble test hooks), so the numbers describe what a visitor sees.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { photoCheck } from './photo-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const jsonOut = arg('--json', path.join(root, 'docs', 'verification-report.json'));
const diffDir = arg('--diff', null);
const quick = process.argv.includes('--quick');
const interactiveOnly = process.argv.includes('--interactive');
const only = interactiveOnly ? '__none__' : arg('--only', null);
const showPairs = process.argv.includes('--pairs');
const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
const url = pathToFileURL(path.join(root, 'dist/hubble-sm4.html')).href + '?test=1&ui=0&smap=' + (process.env.SMAP || '2048');

// ---------------------------------------------------------------- in-page checks
function geometryChecks() {
  const h = window.hubble, m = h.model, L = h.layout(), S = h.spec, A = m.anchors, H = S.hull, E = H.equipSection;
  const rows = [];
  const add = (name, value, lo, hi, unit, note) => rows.push({
    name, value: Number.isFinite(value) ? +value.toFixed(4) : null, lo, hi, unit, note: note || '',
    pass: Number.isFinite(value) && value >= lo && value <= hi,
  });
  const deg = (r) => ((r * 180) / Math.PI % 360 + 360) % 360;
  const hit = (o, d) => h.probe(o, d);
  const coord = (o, d, k) => { const p = hit(o, d); return p ? p.point[k] : NaN; };
  const abs = (o, d, k) => Math.abs(coord(o, d, k));
  const label = (o, d) => { const p = hit(o, d); return p ? p.label : ''; };

  // hull radii, measured on the mesh by ray casting from between the hull and the appendages
  add('Aft shroud radius, ray along -V2', abs([3, 0, 1.75], [-1, 0, 0], 0), H.aftShroud.radius - 0.005, H.aftShroud.radius + 0.005, 'm', 'documented 4.3 m diameter');
  add('Aft shroud radius, ray along +V3', abs([0, -3, 1.75], [0, 1, 0], 1), H.aftShroud.radius - 0.005, H.aftShroud.radius + 0.005, 'm', 'documented 4.3 m diameter');
  add('Forward shell radius, ray along -V3', abs([0, 3, 7.2], [0, -1, 0], 1), H.forwardShell.radius - 0.005, H.forwardShell.radius + 0.005, 'm', 'documented 3 m diameter');
  add('Light shield radius, ray along +V2', abs([-3, 0, 11.0], [1, 0, 0], 0), H.lightShield.radius - 0.005, H.lightShield.radius + 0.005, 'm', 'documented 3 m diameter');
  add('Equipment-section door flat, bay 8 (+V3)', abs([0, 3, 4.0], [0, -1, 0], 1), 2.09, 2.12, 'm', 'door face 2.1 m from the axis');
  add('Equipment-section door flat, bay 5 (+V2)', abs([3, 0, 4.3], [-1, 0, 0], 0), 2.09, 2.15, 'm', 'bay 5 sits 9.6 deg off +V2');

  // lengths (aperture door closed)
  h.setPanel('apertureDoor', 0, true); m.root.updateMatrixWorld(true);
  const zF = coord([0.6, 0.6, 30], [0, 0, -1], 2);
  const zA = coord([0.6, 0.6, -30], [0, 0, 1], 2);
  add('Length, closed aperture door to Soft Capture hub', zF - zA, 12.7, 13.2, 'm', 'documented overall length 13.2 m');
  const lga = [1.78 * Math.sin(100 * Math.PI / 180), 1.78 * Math.cos(100 * Math.PI / 180)];
  const zL = coord([lga[0], lga[1], -30], [0, 0, 1], 2);
  add('Length, closed aperture door to rear LGA tip', zF - zL, 13.0, 13.5, 'm', 'documented overall length 13.2 m');
  add('Aft shroud length (z = 0 to equipment section)', L.zEq0, 3.49, 3.51, 'm', 'documented 3.5 m');
  add('Forward shell length', L.zLs0 - L.zFs0, 3.99, 4.01, 'm', 'documented 4 m');
  add('Light shield length', L.zTop - L.zLs0, 3.99, 4.01, 'm', 'documented 4 m');
  add('Equipment section length at the door', E.length, 0.99, 1.01, 'm', 'documented 1 m');
  add('Equipment section length at the inner face', E.innerLength, 0.77, 0.79, 'm', 'documented 0.78 m');

  // bays
  const bay = (id) => L.bays.find((b) => b.id === id);
  add('Bay door width (chord)', 2 * L.rEq * Math.sin(bay('8').half), 1.19, 1.21, 'm', 'documented 1.2 m');
  add('Bay depth (radial)', L.rEq - L.rEqIn, 1.49, 1.51, 'm', 'documented 1.5 m');
  add('Trunnion bay T1 azimuth (-V2)', deg(bay('T1').phi), 269.5, 270.5, 'deg', 'Fig. 5-7: trunnion bay at -V2');
  add('Bay 3 azimuth (-V3)', deg(bay('3').phi), 179.5, 180.5, 'deg', 'Fig. 5-7: bay 3 at -V3');
  add('Bay 8 azimuth (+V3)', deg(bay('8').phi) > 180 ? deg(bay('8').phi) - 360 : deg(bay('8').phi), -0.5, 0.5, 'deg', 'Fig. 5-7: bay 8 at +V3');
  add('Bay 5 azimuth (+V2)', deg(bay('5').phi), 90, 105, 'deg', 'Fig. 5-7: bay 5 next to +V2');
  const order = L.bays.map((b) => b.id).join(' ');
  add('Bay order, clockwise from the -V2 trunnion', order === 'T1 1 2 3 4 T2 5 6 7 8 9 10' ? 1 : 0, 1, 1, 'flag', 'documented bay list');

  // optics
  const zP = A.primary.z, zS = A.secondary.z;
  const p1 = label([0.9, 0, zP + 0.5], [0, 0, -1]), p2 = label([1.15, 0, zP + 0.5], [0, 0, -1]), p3 = label([1.25, 0, zP + 0.5], [0, 0, -1]);
  add('Primary mirror radius between 1.15 m and 1.25 m', p1.startsWith('Primary') && p2.startsWith('Primary') && !p3.startsWith('Primary') ? 1 : 0, 1, 1, 'flag', 'documented 2.4 m diameter');
  add('Primary mirror vertex z', coord([0.9, 0, zP + 0.5], [0, 0, -1], 2), zP - 0.01, zP + 0.03, 'm', 'paraboloid vertex on the station');
  const s1 = label([0.1, 0, zS - 3], [0, 0, 1]), s2 = label([0.2, 0, zS - 3], [0, 0, 1]);
  add('Secondary mirror radius between 0.1 m and 0.2 m', s1.startsWith('Secondary') && !s2.startsWith('Secondary') ? 1 : 0, 1, 1, 'flag', 'documented 0.3 m diameter');
  add('Focus 1.5 m behind the primary', zP - A.focus.z, 1.49, 1.51, 'm', 'documented');
  add('Primary central hole radius', S.ota.primaryHole / 2, 0.29, 0.31, 'm', 'documented 0.6 m hole');
  add('Aperture door diameter', (() => { const p = m.panels.find((q) => q.id === 'apertureDoor'); p.mesh.geometry.computeBoundingBox(); const b = p.mesh.geometry.boundingBox; return b.max.x - b.min.x; })(), 3.0, 3.1, 'm', 'documented about 3 m');
  add('Aperture door maximum opening', m.panels.find((q) => q.id === 'apertureDoor').max, 104.9, 105.1, 'deg', 'documented 105 deg');

  // appendages
  const ms = m.measure();
  add('Solar array wing length', ms.wingLength, 7.05, 7.15, 'm', 'documented 7.1 m');
  add('Solar array wing width', ms.wingWidth, 2.55, 2.65, 'm', 'documented 2.6 m');
  add('High-gain antenna dish diameter', ms.dishDiameter, 1.2, 1.3, 'm', 'photo estimate');
  h.setPanel('apertureDoor', S.apertureDoor.open, true); m.root.updateMatrixWorld(true);
  return { rows, measure: ms };
}

function panelChecks() {
  const h = window.hubble, m = h.model, L = h.layout(), S = h.spec;
  const root = m.root;
  const zEq0 = L.zEq0, zEq1 = L.zEq1, zFs0 = L.zFs0, zTop = L.zTop;
  const envR = (z) => {
    if (z < zEq0) return L.rAs;
    if (z < zEq1) return L.rEq;
    if (z < zFs0) return L.rEq + ((L.rFs - L.rEq) * (z - zEq1)) / (zFs0 - zEq1);
    if (z < zTop) return L.rFs;
    return 0;
  };
  const mastSegs = [[[1.8, 0, L.zMastSA], [5.4, 0, L.zMastSA]], [[-1.8, 0, L.zMastSA], [-5.4, 0, L.zMastSA]], [[0, 1.8, L.zMastHGA], [0, 5.4, L.zMastHGA]], [[0, -1.8, L.zMastHGA], [0, -5.4, L.zMastHGA]]];
  const distSeg = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2));
    return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
  };
  const deg = (r) => (r * 180) / Math.PI;
  const out = [];
  for (const p of m.panels) {
    const pos = p.mesh.geometry.attributes.position;
    const n = pos.count;
    const hinge = p.object;
    const angles = [...new Set([0, 15, 30, 45, 60, 75, 90, p.max].filter((a) => a <= p.max))];
    const frames = [];
    for (const a of angles) {
      p.set(a); root.updateMatrixWorld(true);
      const mw = p.mesh.matrixWorld.elements, hw = hinge.matrixWorld.elements;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        pts.push([mw[0] * x + mw[4] * y + mw[8] * z + mw[12], mw[1] * x + mw[5] * y + mw[9] * z + mw[13], mw[2] * x + mw[6] * y + mw[10] * z + mw[14]]);
      }
      frames.push({ a, origin: [hw[12], hw[13], hw[14]], axis: [hw[0], hw[1], hw[2]], pts });
    }
    const cyl = (f, q) => {
      const d = [q[0] - f.origin[0], q[1] - f.origin[1], q[2] - f.origin[2]];
      const t = d[0] * f.axis[0] + d[1] * f.axis[1] + d[2] * f.axis[2];
      return [t, Math.hypot(d[0] - t * f.axis[0], d[1] - t * f.axis[1], d[2] - t * f.axis[2])];
    };
    const f0 = frames[0];
    let rigid = 0, slide = 0, clear = Infinity, mast = Infinity;
    const c0 = f0.pts.map((q) => cyl(f0, q));
    let far = 0;
    for (let i = 0; i < n; i++) if (c0[i][1] > c0[far][1]) far = i;
    for (const f of frames) {
      for (let i = 0; i < n; i++) {
        const c = cyl(f, f.pts[i]);
        rigid = Math.max(rigid, Math.abs(c[1] - c0[i][1]));
        slide = Math.max(slide, Math.abs(c[0] - c0[i][0]));
        const q = f.pts[i];
        clear = Math.min(clear, Math.hypot(q[0], q[1]) - envR(q[2]));
        for (const s of mastSegs) mast = Math.min(mast, distSeg(q, s[0], s[1]));
      }
    }
    const rr = frames.map((f) => Math.hypot(f.pts[far][0], f.pts[far][1]));
    let outward = true;
    if (p.id === 'apertureDoor') {
      // the free edge must move away from the centre of the aperture
      const dd = frames.map((f) => Math.hypot(f.pts[far][0], f.pts[far][1], f.pts[far][2] - zTop));
      for (let i = 1; i < dd.length; i++) if (dd[i] < dd[i - 1] - 1e-9) outward = false;
    } else {
      for (let i = 1; i < rr.length; i++) {
        if (frames[i].a <= 90 && rr[i] < rr[i - 1] - 1e-9) outward = false;
        if (rr[i] <= rr[0] + 1e-9) outward = false;
      }
    }
    // closed fit against the opening it covers (door geometry is built in the hinge frame)
    if (!p.mesh.geometry.boundingBox) p.mesh.geometry.computeBoundingBox();
    const bb = p.mesh.geometry.boundingBox;
    const width = bb.max.x - bb.min.x, length = bb.max.z - bb.min.z;
    const proud = Math.hypot(f0.origin[0], f0.origin[1]) + bb.max.y;
    let zMin = Infinity, zMax = -Infinity;
    for (let i = 0; i < n; i++) { zMin = Math.min(zMin, f0.pts[i][2]); zMax = Math.max(zMax, f0.pts[i][2]); }
    let fit = null;
    if (p.kind === 'bay') {
      fit = { width: +width.toFixed(4), openingWidth: S.hull.equipSection.bayWidth, length: +length.toFixed(4), openingLength: S.hull.equipSection.length, proudBy: +(proud - L.rEq).toFixed(4), z: [+zMin.toFixed(4), +zMax.toFixed(4)], zOpening: [zEq0, zEq1] };
      fit.pass = width <= S.hull.equipSection.bayWidth && width >= S.hull.equipSection.bayWidth - 0.06 && length <= S.hull.equipSection.length && length >= S.hull.equipSection.length - 0.06
        && fit.proudBy <= 0.03 && fit.proudBy >= -0.001 && zMin >= zEq0 - 0.005 && zMax <= zEq1 + 0.005;
    } else if (p.kind === 'radial' || p.kind === 'axial') {
      const d = p.kind === 'radial' ? S.radialDoor : S.axialDoor;
      const ow = 2 * (L.rAs + 0.02) * Math.sin(Math.asin(d.width / 2 / L.rAs));
      fit = { width: +width.toFixed(4), openingWidth: +ow.toFixed(4), length: +length.toFixed(4), openingLength: d.z1 - d.z0, proudBy: +(proud - L.rAs).toFixed(4), z: [+zMin.toFixed(4), +zMax.toFixed(4)], zOpening: [d.z0, d.z1] };
      fit.pass = Math.abs(width - ow) < 0.02 && Math.abs(length - (d.z1 - d.z0)) < 0.01 && fit.proudBy <= 0.03 && fit.proudBy >= 0
        && zMin >= d.z0 - 0.005 && zMax <= d.z1 + 0.005;
    }
    // round trip: open fully, close again, compare with the initial pose
    p.set(p.max); p.set(0); root.updateMatrixWorld(true);
    const mw = p.mesh.matrixWorld.elements;
    let rt = 0;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const q = [mw[0] * x + mw[4] * y + mw[8] * z + mw[12], mw[1] * x + mw[5] * y + mw[9] * z + mw[13], mw[2] * x + mw[6] * y + mw[10] * z + mw[14]];
      rt = Math.max(rt, Math.hypot(q[0] - f0.pts[i][0], q[1] - f0.pts[i][1], q[2] - f0.pts[i][2]));
    }
    out.push({
      id: p.id, name: p.name, kind: p.kind, max: p.max, vertices: n, angles: angles.length,
      rigid: +rigid.toExponential(2), slide: +slide.toExponential(2), outward, clearance: +clear.toFixed(4), mast: +mast.toFixed(4), roundTrip: +rt.toExponential(2),
      fit,
      pass: rigid < 1e-6 && slide < 1e-6 && outward && clear > -0.05 && mast > 0.2 && rt < 1e-9 && (!fit || fit.pass),
    });
  }
  return out;
}

function doorIntersections(mode) {
  const h = window.hubble, THREE = h.THREE, m = h.model;
  const set = (p) => {
    if (mode === 'closed') return 0;
    if (mode === 'open') return p.max;
    if (mode === 'half') return p.max / 2;
    if (mode === 'aperture-only') return p.id === 'apertureDoor' ? p.max : 0;
    if (mode === 'bays-only') return p.kind === 'bay' ? p.max : 0;
    if (mode === 'si-only') return p.kind === 'radial' || p.kind === 'axial' ? p.max : 0;
    return 0;
  };
  for (const p of m.panels) p.set(set(p));
  m.root.updateMatrixWorld(true);
  const obb = new Map();
  for (const p of m.panels) {
    if (!p.mesh.geometry.boundingBox) p.mesh.geometry.computeBoundingBox();
    const b = p.mesh.geometry.boundingBox, e = p.mesh.matrixWorld.elements;
    const c = new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2).applyMatrix4(p.mesh.matrixWorld);
    obb.set(p.id, {
      c, axes: [new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[4], e[5], e[6]), new THREE.Vector3(e[8], e[9], e[10])],
      h: [(b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2, (b.max.z - b.min.z) / 2],
    });
  }
  const cross = (u, v) => new THREE.Vector3(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x);
  const overlap = (A, B) => {
    const d = B.c.clone().sub(A.c);
    const axes = [...A.axes, ...B.axes];
    for (const a of A.axes) for (const b of B.axes) { const x = cross(a, b); if (x.lengthSq() > 1e-10) axes.push(x.normalize()); }
    for (const L of axes) {
      const ra = A.h[0] * Math.abs(A.axes[0].dot(L)) + A.h[1] * Math.abs(A.axes[1].dot(L)) + A.h[2] * Math.abs(A.axes[2].dot(L));
      const rb = B.h[0] * Math.abs(B.axes[0].dot(L)) + B.h[1] * Math.abs(B.axes[1].dot(L)) + B.h[2] * Math.abs(B.axes[2].dot(L));
      if (Math.abs(d.dot(L)) > ra + rb + 0.001) return false;
    }
    return true;
  };
  const ids = m.panels.map((p) => p.id);
  const pairs = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (overlap(obb.get(ids[i]), obb.get(ids[j]))) pairs.push(ids[i] + ' x ' + ids[j]);
  return pairs;
}

function instrumentChecks() {
  const h = window.hubble, m = h.model, L = h.layout();
  const out = [];
  for (const p of m.panels) {
    if (p.kind !== 'radial' && p.kind !== 'axial') continue;
    // the instrument sits in its own group, tagged with the instrument id by the model builder
    let group = null;
    m.root.traverse((o) => { if (o.userData.instrument === p.instrument) group = o; });
    const body = group ? group.children.find((c) => c.isMesh) : null;
    if (!body) { out.push({ id: p.id, pass: false, note: 'no instrument body' }); continue; }
    const pos = body.geometry.attributes.position, e = body.matrixWorld.elements;
    let rMax = 0, zMin = Infinity, zMax = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const q = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      rMax = Math.max(rMax, Math.hypot(q[0], q[1])); zMin = Math.min(zMin, q[2]); zMax = Math.max(zMax, q[2]);
    }
    out.push({ id: p.id, name: body.userData.label, rMax: +rMax.toFixed(3), zMin: +zMin.toFixed(3), zMax: +zMax.toFixed(3), insideHull: rMax < L.rAs - 0.02, pass: rMax < L.rAs - 0.02 });
  }
  return out;
}

function flickerProbe(cfg) {
  const h = window.hubble;
  const gl = h.renderer.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const lum = (b) => { const o = new Uint8Array(W * H); for (let i = 0, j = 0; i < b.length; i += 4, j++) o[j] = (b[i] * 54 + b[i + 1] * 183 + b[i + 2] * 19) >> 8; return o; };
  const grab = () => { h.render(); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return lum(b); };
  const diff = (a, b) => { let sum = 0, big = 0, mx = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); sum += d; if (d > 24) big++; if (d > mx) mx = d; } return { mean: sum / a.length, fracBig: big / a.length, max: mx }; };

  h.setStars(false); h.setLabels(false); h.setCutaway(!!cfg.cutaway); h.setGhost(1, 1);
  // Every probe starts from the same lighting. A view preset that names a sun sets it; the
  // others inherit whatever the previous probe left, which made the result depend on the order
  // of the probes. Reset to the default sun first, then apply the preset.
  h.setSun(40, 28);
  for (const p of h.panels()) h.setPanel(p.id, 0, true);
  if (cfg.view) h.setView(cfg.view, true);
  if (cfg.camera) h.setCamera(cfg.camera.pos, cfg.camera.target);
  if (cfg.panels) for (const id of Object.keys(cfg.panels)) h.setPanel(id, cfg.panels[id], true);

  const cam = h.camera, ctl = h.controls;
  const save = { p: cam.position.clone(), t: ctl.target.clone() };
  const frames = [];
  const t0 = performance.now();
  if (cfg.mode === 'static') { frames.push(grab()); frames.push(grab()); }
  else if (cfg.mode === 'micro') {
    frames.push(grab());
    const right = new h.THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    cam.position.addScaledVector(right, 1e-4); ctl.update();
    frames.push(grab());
    cam.position.copy(save.p); ctl.update();
  } else if (cfg.mode === 'orbit') {
    const N = cfg.frames || 16, step = (cfg.stepDeg || 0.15) * Math.PI / 180;
    for (let k = 0; k <= N; k++) {
      if (k > 0) { const d = cam.position.clone().sub(ctl.target); const c = Math.cos(step), s = Math.sin(step); cam.position.set(ctl.target.x + d.x * c - d.y * s, ctl.target.y + d.x * s + d.y * c, cam.position.z); ctl.update(); }
      frames.push(grab());
    }
    cam.position.copy(save.p); ctl.update();
  } else if (cfg.mode === 'panel') {
    const N = cfg.frames || 20;
    for (let k = 0; k <= N; k++) {
      const u = k / N, e = u * u * (3 - 2 * u);
      h.setPanel(cfg.panel, cfg.from + (cfg.to - cfg.from) * e, true);
      frames.push(grab());
    }
  }
  const ms = (performance.now() - t0) / frames.length;
  const pairs = [];
  for (let i = 1; i < frames.length; i++) pairs.push({ i, ...diff(frames[i - 1], frames[i]) });
  // A pixel "flips" when it gets brighter and then darker (or the reverse) by more than
  // the threshold in two consecutive steps. For panel motion only pixels that are the
  // same in the first and the last frame count, so a moving door edge is not mistaken
  // for flicker.
  const thr = cfg.flipThreshold || 12;
  let flips = 0, staticCount = W * H;
  const changes = new Uint8Array(W * H);   // sign changes per pixel
  let mask = null;
  if (cfg.mode === 'panel') {
    const a = frames[0], z = frames[frames.length - 1];
    mask = new Uint8Array(W * H); staticCount = 0;
    for (let j = 0; j < a.length; j++) { mask[j] = Math.abs(a[j] - z[j]) <= 8 ? 1 : 0; staticCount += mask[j]; }
  }
  for (let i = 0; i + 2 < frames.length; i++) {
    const a = frames[i], b = frames[i + 1], c = frames[i + 2];
    for (let j = 0; j < a.length; j++) {
      if (mask && !mask[j]) continue;
      const d1 = b[j] - a[j], d2 = c[j] - b[j];
      if (Math.abs(d1) > thr && Math.abs(d2) > thr && d1 * d2 < 0) { flips++; changes[j]++; }
    }
  }
  // pixels that keep reversing are the ones that actually flicker; a thin handrail
  // crossing a pixel reverses it once, which is ordinary motion
  let multi = 0;
  for (let j = 0; j < changes.length; j++) if (changes[j] >= 3) multi++;
  // For panel motion, mark every pixel the moving door and its handrails can cover during
  // the motion: reversals inside that region are hardware sweeping past, not flicker.
  // The pixels the door never covers must stay quiet.
  let multiBg = multi, bgCount = staticCount, multiSwept = 0, sweptCount = 0;
  if (cfg.mode === 'panel') {
    const swept = new Uint8Array(W * H);
    const panel = h.model.panels.find((p) => p.id === cfg.panel);
    const N = frames.length - 1;
    const v = new h.THREE.Vector3();
    const meshes = [];
    panel.object.traverse((o) => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); meshes.push(o); } });
    for (let k = 0; k <= N; k++) {
      const u = k / N, e = u * u * (3 - 2 * u);
      panel.set(cfg.from + (cfg.to - cfg.from) * e);
      h.model.root.updateMatrixWorld(true);
      cam.updateMatrixWorld(true);
      for (const o of meshes) {
        const b = o.geometry.boundingBox;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (let c = 0; c < 8; c++) {
          v.set(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).project(cam);
          const px = (v.x * 0.5 + 0.5) * W, py = (v.y * 0.5 + 0.5) * H;
          x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        }
        const xa = Math.max(0, Math.floor(x0) - 2), xb = Math.min(W - 1, Math.ceil(x1) + 2), ya = Math.max(0, Math.floor(y0) - 2), yb = Math.min(H - 1, Math.ceil(y1) + 2);
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) swept[y * W + x] = 1;
      }
    }
    multiBg = 0; multiSwept = 0; bgCount = 0; sweptCount = 0;
    for (let j = 0; j < changes.length; j++) {
      if (swept[j]) { sweptCount++; if (changes[j] >= 3) multiSwept++; }
      else { bgCount++; if (changes[j] >= 3) multiBg++; }
    }
  }
  let worst = pairs[0];
  for (const p of pairs) if (p.fracBig > worst.fracBig) worst = p;
  let image = null;
  if (cfg.wantImage && worst) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'), img = ctx.createImageData(W, H);
    const a = frames[worst.i - 1], b = frames[worst.i];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const j = (H - 1 - y) * W + x, v = Math.min(255, Math.abs(a[j] - b[j]) * 8), k = (y * W + x) * 4;
      img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    image = c.toDataURL('image/png');
  }
  let multiImage = null;
  if (cfg.wantImage && multi > 0) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'), img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const j = (H - 1 - y) * W + x, v = changes[j] >= 3 ? 255 : changes[j] > 0 ? 70 : 0, k = (y * W + x) * 4;
      img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    multiImage = c.toDataURL('image/png');
  }
  const means = pairs.map((p) => p.mean).sort((x, y) => x - y);
  return {
    name: cfg.name, mode: cfg.mode, view: cfg.view || 'custom', frames: frames.length, msPerFrame: +ms.toFixed(1),
    mean: +(pairs.reduce((s, p) => s + p.mean, 0) / pairs.length).toFixed(4),
    maxMean: +Math.max(...pairs.map((p) => p.mean)).toFixed(4),
    medianMean: +means[Math.floor(means.length / 2)].toFixed(4),
    fracBig: +Math.max(...pairs.map((p) => p.fracBig)).toExponential(2),
    max: Math.max(...pairs.map((p) => p.max)),
    flips, flipFrac: +(flips / staticCount).toExponential(2), multi, multiFrac: +(multi / staticCount).toExponential(2),
    multiBg, multiBgFrac: +(multiBg / Math.max(1, bgCount)).toExponential(2), multiSwept, multiSweptFrac: +(multiSwept / Math.max(1, sweptCount)).toExponential(2), sweptFrac: +(sweptCount / (W * H)).toFixed(3),
    pairs: pairs.map((p) => +p.mean.toFixed(3)),
    spike: +(Math.max(...pairs.map((p) => p.mean)) / Math.max(1e-9, means[Math.floor(means.length / 2)])).toFixed(2),
    image, multiImage,
  };
}

// ---------------------------------------------------------------- interactive pass
// The page a visitor gets: no test flag and no hook driving the loop. Frames come from
// requestAnimationFrame, input from real mouse, wheel and keyboard events, and the result is read
// from the viewer's own state and from a screenshot of the canvas.
async function interactivePass(browser) {
  const ip = await browser.newPage({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: 1 });
  const logs = [];
  // The GPU stall warning is the headless screenshot readback, not the page: the main page log filters it too.
  ip.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall due to ReadPixels/.test(m.text())) logs.push('[' + m.type() + '] ' + m.text()); });
  ip.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  await ip.goto(pathToFileURL(path.join(root, 'dist/hubble-sm4.html')).href);
  await ip.waitForFunction(() => window.hubble && window.hubble.ready, null, { timeout: 180000 });
  const clip = { x: 0, y: 70, width: 900, height: 620 };
  const shot = async () => Buffer.from(await ip.screenshot({ clip }));
  const bytesDiffer = (a, b) => { let n = 0; const len = Math.min(a.length, b.length); for (let i = 0; i < len; i++) if (a[i] !== b[i]) n++; return n + Math.abs(a.length - b.length); };
  const cam = () => ip.evaluate(() => { const c = window.hubble.controls; return { az: c.getAzimuthalAngle(), pol: c.getPolarAngle(), dist: c.getDistance() }; });
  const panel = (id) => ip.evaluate((q) => window.hubble.getPanel(q), id);

  await ip.waitForFunction(() => /fps/.test((document.querySelector('#status') || {}).textContent || ''), null, { timeout: 90000 });
  const ui = await ip.evaluate(() => ({
    side: !!document.querySelector('#side') && getComputedStyle(document.querySelector('#side')).display !== 'none',
    rows: document.querySelectorAll('#tab-panels .panel-row').length,
    views: document.querySelectorAll('#tab-view button').length,
    status: (document.querySelector('#status') || {}).textContent || '',
    help: (document.querySelector('#help') || {}).textContent || '',
  }));

  // frames: count requestAnimationFrame callbacks and renderer frames while the page idles.
  // Headless Chromium here renders with SwiftShader, about one frame per second, so the window
  // is 6 s: the check is that the page keeps its own loop running, not how fast it renders.
  const before = await ip.evaluate(() => window.hubble.renderer.info.render.frame);
  const raf = await ip.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
  const after = await ip.evaluate(() => window.hubble.renderer.info.render.frame);
  const first = await shot();

  // orbit: a real drag across the canvas
  const c0 = await cam();
  await ip.mouse.move(450, 380);
  await ip.mouse.down();
  for (let k = 1; k <= 12; k++) await ip.mouse.move(450 + k * 18, 380 + k * 3);
  await ip.mouse.up();
  await ip.waitForTimeout(400);
  const c1 = await cam();

  // zoom: a real wheel event
  await ip.mouse.wheel(0, -400);
  await ip.waitForTimeout(400);
  const c2 = await cam();

  // panels: the real buttons in the side panel
  const t0 = await panel('apertureDoor');
  await ip.locator('#tab-panels .row button', { hasText: 'Close all' }).click();
  await ip.waitForTimeout(500);
  const t1 = await panel('apertureDoor');
  await ip.locator('#tab-panels .panel-row button.mini').first().click();
  await ip.waitForTimeout(500);
  const t2 = await panel('apertureDoor');

  // keyboard: the cutaway toggle
  const k0 = await ip.evaluate(() => window.hubble.state.cutaway);
  await ip.keyboard.press('x');
  await ip.waitForTimeout(300);
  const k1 = await ip.evaluate(() => window.hubble.state.cutaway);
  await ip.keyboard.press('x');

  const last = await shot();
  const res = {
    ui,
    frames: { rafIn6s: raf, fps: +(raf / 6).toFixed(1), rendererFrames: after - before, softwareRenderer: true },
    orbit: { az0: +c0.az.toFixed(4), az1: +c1.az.toFixed(4), pol0: +c0.pol.toFixed(4), pol1: +c1.pol.toFixed(4) },
    zoom: { dist0: +c1.dist.toFixed(3), dist1: +c2.dist.toFixed(3) },
    panels: { before: t0, afterCloseAll: t1, afterOpen: t2 },
    keyboard: { cutaway0: k0, cutaway1: k1 },
    canvasChanged: bytesDiffer(first, last),
    logs,
  };
  res.pass = {
    ui: res.ui.side && res.ui.rows > 10 && res.ui.views > 3 && /fps/.test(res.ui.status),
    frames: raf >= 2 && res.frames.rendererFrames >= 1,   // the loop is alive and produces frames
    orbit: Math.abs(res.orbit.az1 - res.orbit.az0) > 0.05,
    zoom: res.zoom.dist1 < res.zoom.dist0 - 0.05,
    panels: t1.target === 0 && t2.target === t2.max,
    keyboard: k1 !== k0,
    canvas: res.canvasChanged,
    logs: logs.filter((l) => /pageerror|[error]/.test(l)).length === 0,
  };
  await ip.close();
  return res;
}

// ---------------------------------------------------------------- run
const browser = await chromium.launch({
  executablePath: exe, headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (msg) => { if (!/GPU stall due to ReadPixels/.test(msg.text())) logs.push('[' + msg.type() + '] ' + msg.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(url);
await page.waitForFunction(() => window.hubble && window.hubble.ready, null, { timeout: 180000 });
if (diffDir) fs.mkdirSync(diffDir, { recursive: true });

const report = { generated: new Date().toISOString(), page: 'dist/hubble-sm4.html?test=1&ui=0', viewport: '1200x760' };
report.supersample = await page.evaluate(() => (window.hubble.supersample ? window.hubble.supersample() : { on: false, factor: 1, msaa: 4 }));
report.geometry = await page.evaluate(geometryChecks);
report.panels = await page.evaluate(panelChecks);
report.doorIntersections = {};
for (const mode of ['closed', 'open', 'half', 'aperture-only', 'bays-only', 'si-only']) report.doorIntersections[mode] = await page.evaluate(doorIntersections, mode);
report.instruments = await page.evaluate(instrumentChecks);

const probes = [];
const views = [
  { name: 'overview', view: 'overview' },
  { name: 'aft', view: 'aft' },
  { name: 'equipment section', view: 'equip' },
  { name: 'optics, door open', view: 'optics' },
  { name: 'cutaway', view: 'cutaway', cutaway: true },
  { name: 'solar array', view: 'array' },
  { name: 'radial bay open', view: 'radial' },
  { name: 'axial bay open', view: 'axial' },
  { name: 'far, grazing', camera: { pos: [34, 3, 8], target: [0, 0, 6.4] } },
  { name: 'bay 5 close-up', camera: { pos: [5.2, 0.9, 5.6], target: [2.1, 0.35, 4.0] } },
  { name: 'aft bulkhead close-up', camera: { pos: [2.2, 1.2, -5.2], target: [0.3, 0.2, 0] } },
  { name: 'all doors open', view: 'overview', panels: 'all-open' },
];
for (const v of views) {
  const base = { ...v };
  if (v.panels === 'all-open') {
    delete base.panels;
    const ids = await page.evaluate(() => window.hubble.panels().map((p) => p.id));
    base.panels = Object.fromEntries(ids.map((id) => [id, 999]));
  }
  probes.push({ ...base, mode: 'static', wantImage: false });
  probes.push({ ...base, mode: 'micro', wantImage: !!diffDir });
  if (!quick) probes.push({ ...base, mode: 'orbit', frames: 24, stepDeg: 0.03, wantImage: !!diffDir });
}
if (!quick) {
  probes.push({ name: 'bay 5 opening', mode: 'panel', panel: 'bay5', from: 0, to: 90, frames: 20, camera: { pos: [6.4, 2.4, 6.8], target: [0.8, 0.5, 4.2] }, wantImage: !!diffDir });
  probes.push({ name: 'WFC3 door opening', mode: 'panel', panel: 'radial0', from: 0, to: 90, frames: 20, view: 'radial', wantImage: !!diffDir });
  probes.push({ name: 'COS door opening', mode: 'panel', panel: 'axial1', from: 0, to: 110, frames: 20, view: 'axial', wantImage: !!diffDir });
  // seen from the side, so the change per frame follows the easing of the hinge
  probes.push({ name: 'aperture door opening', mode: 'panel', panel: 'apertureDoor', from: 0, to: 105, frames: 20, camera: { pos: [9, 2, 15], target: [0, 0.5, 13.5] }, wantImage: !!diffDir });
}
report.flicker = [];
for (const cfg of probes.filter((p) => !only || p.name.includes(only))) {
  const r = await page.evaluate(flickerProbe, cfg);
  if (r.image) { fs.writeFileSync(path.join(diffDir, 'flicker-' + cfg.name.replace(/[^a-z0-9]+/gi, '-') + '-' + cfg.mode + '.png'), Buffer.from(r.image.split(',')[1], 'base64')); }
  if (r.multiImage) { fs.writeFileSync(path.join(diffDir, 'multiflip-' + cfg.name.replace(/[^a-z0-9]+/gi, '-') + '.png'), Buffer.from(r.multiImage.split(',')[1], 'base64')); }
  delete r.image; delete r.multiImage;
  report.flicker.push(r);
  console.log('probe ' + r.name.padEnd(26) + ' ' + r.mode.padEnd(7) + ' mean ' + String(r.mean).padEnd(8) + ' fracBig ' + String(r.fracBig).padEnd(9) + ' max ' + String(r.max).padEnd(4) + ' flips ' + r.flips + ' (' + r.flipFrac + ')  multi ' + r.multi + ' (' + r.multiFrac + ')' + (r.mode === 'panel' ? '  outside door sweep ' + r.multiBg + ' (' + r.multiBgFrac + ')  inside ' + r.multiSwept + ' (' + r.multiSweptFrac + ')  spike ' + r.spike : '') + '  ' + r.msPerFrame + ' ms/frame');
  if (showPairs) console.log('   per-frame change: ' + r.pairs.join(' '));
}
// The same probes with supersampling off. Above 8 megapixels of supersampled target the viewer
// switches supersampling off by itself, so this is the configuration most desktops run; the gate
// has to hold there too.
report.flickerNoSupersample = [];
if (!quick && !only) {
  await page.evaluate(() => window.hubble.setSupersample(false));
  for (const cfg of probes) {
    const r = await page.evaluate(flickerProbe, { ...cfg, wantImage: false });
    delete r.image; delete r.multiImage;
    report.flickerNoSupersample.push(r);
    console.log('probe (no supersampling) ' + r.name.padEnd(26) + ' ' + r.mode.padEnd(7) + ' fracBig ' + String(r.fracBig).padEnd(9) + ' multi ' + r.multi + ' (' + r.multiFrac + ')' + (r.mode === 'panel' ? '  outside door sweep ' + r.multiBg + ' (' + r.multiBgFrac + ')  spike ' + r.spike : ''));
  }
  await page.evaluate(() => window.hubble.setSupersample(true));
}
report.logs = logs;

// ---------------------------------------------------------------- photograph
// The same page and the same build, rendered from the camera fitted to reference/commons-02.jpg at
// the photograph's own resolution, once for every panel state.
if (!only && !process.argv.includes('--no-photo')) {
  report.photoCheck = await photoCheck(page, { debug: false, figures: process.argv.includes('--figures') });
  // Diagnostic, not a gate: the same measurement with the stations the photograph cannot show a
  // contour at removed from the camera fit.
  report.photoCheckAblation = await photoCheck(page, { debug: false, figures: false, ablateFit: true });
  console.log('photo check, unmeasurable stations out of the fit: ' + report.photoCheckAblation.states.map((s) => s.name + ' held-out p90 ' + s.silhouette.heldOut.p90.toFixed(3) + ' m, landmarks ' + (s.pass.landmarks ? 'ok' : 'fail')).join(' | '));
  console.log('photo check: ' + report.photoCheck.states.map((s) => s.name + ' held-out p90 ' + s.silhouette.heldOut.p90.toFixed(3) + ' m of ' + s.silhouette.heldOut.n + ', landmarks ' + (s.pass.landmarks ? 'ok' : 'fail') + ', tone rank ' + s.tone.spearman).join(' | '));
}

// ---------------------------------------------------------------- interactive pass
if (!quick && (!only || interactiveOnly)) {
  report.interactive = await interactivePass(browser);
  console.log('interactive: ' + JSON.stringify(report.interactive.pass) + ' fps ' + report.interactive.frames.fps);
}

await browser.close();

// ---------------------------------------------------------------- summary
const fails = [];
for (const r of report.geometry.rows) if (!r.pass) fails.push('geometry: ' + r.name + ' = ' + r.value + ' (expected ' + r.lo + '..' + r.hi + ' ' + r.unit + ')');
for (const p of report.panels) if (!p.pass) fails.push('panel: ' + p.id + ' ' + JSON.stringify({ rigid: p.rigid, slide: p.slide, outward: p.outward, clearance: p.clearance, mast: p.mast, roundTrip: p.roundTrip, fit: p.fit }));
for (const [mode, pairs] of Object.entries(report.doorIntersections)) if (pairs.length) fails.push('door intersection (' + mode + '): ' + pairs.join(', '));
for (const i of report.instruments) if (!i.pass) fails.push('instrument: ' + i.id + ' rMax ' + i.rMax);
for (const f of report.flicker) {
  if (f.mode === 'static' && f.max !== 0) fails.push('flicker: static frame differs, max ' + f.max + ' (' + f.name + ')');
  if (f.mode === 'micro' && f.fracBig > 1e-3) fails.push('flicker: sub-pixel camera move changes ' + f.fracBig + ' of pixels by > 24 levels (' + f.name + ')');
  if (f.mode === 'orbit' && f.multiFrac > 1e-3) fails.push('flicker: ' + f.multiFrac + ' of pixels keep reversing during slow orbit (' + f.name + ')');
  if (f.mode === 'panel' && f.multiBgFrac > 1e-3) fails.push('flicker: ' + f.multiBgFrac + ' of the pixels the door never covers keep reversing during panel motion (' + f.name + ')');
  if (f.mode === 'panel' && f.spike > 3) fails.push('flicker: frame-to-frame change spikes by a factor ' + f.spike + ' during panel motion (' + f.name + ')');
}
if (report.photoCheck) {
  const tol = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'photo-data.json'), 'utf8')).tolerances;
  for (const st of report.photoCheck.states) {
    if (!st.pass.silhouette) fails.push('photo: held-out hull silhouette p90 ' + st.silhouette.heldOut.p90.toFixed(3) + ' m of ' + st.silhouette.heldOut.n + ' stations exceeds ' + tol.silhouetteMetres + ' m (' + st.name + ')');
    if (!st.pass.landmarks) fails.push('photo: landmarks outside ' + tol.landmarkMetres + ' m: ' + st.landmarks.filter((m) => m.gated && !(m.found && m.distM <= tol.landmarkMetres)).map((m) => m.id + ' ' + m.distM.toFixed(3) + ' m').join(', ') + ' (' + st.name + ')');
    if (!st.pass.tone) fails.push('photo: tone rank ' + st.tone.spearman + ' below ' + tol.toneRank + ' (' + st.name + ')');
  }
}
for (const f of report.flickerNoSupersample || []) {
  if (f.mode === 'static' && f.max !== 0) fails.push('flicker without supersampling: static frame differs, max ' + f.max + ' (' + f.name + ')');
  if (f.mode === 'micro' && f.fracBig > 1e-3) fails.push('flicker without supersampling: sub-pixel camera move changes ' + f.fracBig + ' of pixels by > 24 levels (' + f.name + ')');
  if (f.mode === 'orbit' && f.multiFrac > 1e-3) fails.push('flicker without supersampling: ' + f.multiFrac + ' of pixels keep reversing during slow orbit (' + f.name + ')');
  if (f.mode === 'panel' && f.multiBgFrac > 1e-3) fails.push('flicker without supersampling: ' + f.multiBgFrac + ' of the pixels the door never covers keep reversing during panel motion (' + f.name + ')');
  if (f.mode === 'panel' && f.spike > 3) fails.push('flicker without supersampling: frame-to-frame change spikes by a factor ' + f.spike + ' during panel motion (' + f.name + ')');
}
if (report.interactive) for (const [k, v] of Object.entries(report.interactive.pass)) if (!v) fails.push('interactive: ' + k + ' failed');
report.summary = { checks: report.geometry.rows.length + report.panels.length + report.instruments.length, failures: fails };
fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
fs.writeFileSync(jsonOut, JSON.stringify(report, null, 2), 'utf8');
console.log('geometry rows: ' + report.geometry.rows.length + ', panels: ' + report.panels.length + ', flicker probes: ' + report.flicker.length + ' + ' + report.flickerNoSupersample.length + ' without supersampling');
console.log('wrote ' + jsonOut);
if (fails.length) { console.log('FAILURES (' + fails.length + ')'); for (const f of fails) console.log('  ' + f); process.exitCode = 1; } else console.log('all checks passed');
for (const l of logs) console.log(l);
