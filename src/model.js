/**
 * Hubble Space Telescope, post-SM4 configuration — model builder.
 *
 * Builds a three.js scene graph from the parametric spec (src/spec.js).
 * Everything is derived from the spec, so editing dimensions and rebuilding
 * keeps the model consistent.
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { DEFAULT_SPEC } from './spec.js';
import {
  TAU, DEG, dir, arcSurface, annulus, paraboloid, wedgeBox, cylBetween, discAt, torusArc,
  handrailBetween, handrailAxial, handrailArc, scaleBoxFaceUV, flipGeometry, Batcher,
  gridSurface, curvedSlab, radialFace, discOnCylinder,
} from './geom.js';
import { makeTextDecal } from './textures.js';

/** Axial stations and bay angles derived from the spec. */
export function computeLayout(spec) {
  const H = spec.hull;
  const E = H.equipSection;
  const zEq0 = H.aftShroud.length;
  const zEq1 = zEq0 + E.length;
  const zFs0 = zEq1 + H.flare.length;
  const zLs0 = zFs0 + H.forwardShell.length;
  const zTop = zLs0 + H.lightShield.length;
  const rAs = H.aftShroud.radius;
  const rEq = E.doorRadius;
  const rFs = H.forwardShell.radius;
  const rEqIn = rEq - E.bayDepth;
  const zP = zEq1 + spec.ota.primaryAheadOfEquip;
  const zS = zP + spec.ota.secondarySpacing;
  const zFocus = zP - spec.ota.focusBehindPrimary;

  // Bay ring: clockwise as seen from the aft end looking forward, starting at
  // the trunnion bay at -V2 (phi = 270 deg). theta -> phi = 270 deg - theta.
  const half = Math.asin(E.bayWidth / 2 / rEq);
  const baySpan = 2 * half;
  const nT = spec.bays.filter((b) => b.kind === 'trunnion').length;
  const nB = spec.bays.length - nT;
  const tSpan = (TAU - nB * baySpan) / nT;
  let cursor = -tSpan / 2;
  const bays = spec.bays.map((b) => {
    const span = b.kind === 'trunnion' ? tSpan : baySpan;
    const theta = cursor + span / 2;
    cursor += span;
    const phi = (((1.5 * Math.PI - theta) % TAU) + TAU) % TAU;
    return { ...b, span, theta, phi, half: span / 2 };
  });

  return {
    zEq0, zEq1, zFs0, zLs0, zTop, rAs, rEq, rFs, rEqIn, zP, zS, zFocus, bays,
    zMastSA: zEq1 + spec.solarArrays.mastOffset,
    zMastHGA: zEq1 + spec.hga.mastOffset,
  };
}

const MATERIAL_LABELS = {
  mli: 'Aluminised MLI blanket (silver)',
  quilt: 'Aft-shroud thermal blanket',
  gold: 'Gold-anodised handrail / fitting',
  anodized: 'Anodised aluminium structure',
  silver: 'Silver / bare aluminium',
  white: 'White thermal paint',
  bayWall: 'Equipment-section bay structure',
  shroudInner: 'Aft-shroud interior',
  blackInner: 'Flat-black baffle paint',
  truss: 'OTA metering truss',
  mirrorCell: 'Mirror cell structure',
  darkGray: 'Soft Capture Mechanism (SM4)',
  bulkhead: 'Aft bulkhead',
  hgaBoom: 'High-gain antenna mast',
  arrayFrame: 'Solar array frame',
  mast: 'Solar array mast (satin aluminium)',
  patch: 'Forward LGA thermal patch (black blanket)',
  fhst: 'Fixed Head Star Tracker aperture',
};

/** Planar reflection shader for the primary mirror: reflectance times the mirrored scene. */
const MIRROR_SHADER = {
  name: 'HubbleMirrorShader',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec4 base = texture2DProj( tDiffuse, vUv );
      gl_FragColor = vec4( base.rgb * color, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function buildModel(spec, M) {
  const L = computeLayout(spec);
  const H = spec.hull, E = H.equipSection, LS = H.lightShield;
  const { zEq0, zEq1, zFs0, zLs0, zTop, rAs, rEq, rFs, rEqIn, zP, zS, zFocus } = L;

  const root = new THREE.Group();
  root.name = 'hubble';
  const hull = new THREE.Group(); hull.name = 'hull';
  const appendages = new THREE.Group(); appendages.name = 'appendages';
  const wedge = new THREE.Group(); wedge.name = 'cutawayWedge';
  root.add(hull, appendages, wedge);

  const BM = new Batcher(), BW = new Batcher();
  const panels = [];
  const labels = [];
  const anchors = {};

  const c0 = spec.cutaway.phi0 * DEG, c1 = spec.cutaway.phi1 * DEG;
  const inWedge = (phi) => { const p = ((phi % TAU) + TAU) % TAU; return p > c0 && p < c1; };
  const arcParts = (a, b) => {
    const s = ((a % TAU) + TAU) % TAU;
    const e = s + (b - a);
    const cuts = [];
    const test = (lo, hi) => { const x = Math.max(s, lo), y = Math.min(e, hi); if (y - x > 1e-6) cuts.push([x, y]); };
    test(c0, c1); test(c0 + TAU, c1 + TAU);
    const out = [];
    let cur = s;
    for (const [x, y] of cuts.sort((p, q) => p[0] - q[0])) {
      if (x - cur > 1e-6) out.push([cur, x, false]);
      out.push([x, y, true]);
      cur = y;
    }
    if (e - cur > 1e-6) out.push([cur, e, false]);
    return out;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const fb = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  const add = (key, g, toWedge = false) => { (toWedge ? BW : BM).add(key, g); };
  const addAll = (key, list, toWedge = false) => { for (const g of list) add(key, g, toWedge); };
  const addArc = (key, o) => { for (const [a, b, w] of arcParts(o.phi0, o.phi1)) add(key, arcSurface({ ...o, phi0: a, phi1: b }), w); };
  const addRing = (key, o) => addArc(key, { ...o, phi0: 0, phi1: TAU });
  // elliptical patch on the hull skin (halfPhi in radians, halfZ in metres), split at the cutaway wedge
  const addDisc = (key, phi, zc, halfPhi, halfZ, r, n = 12) => {
    const s = phi - halfPhi;
    for (const [a, b, w] of arcParts(s, phi + halfPhi)) {
      add(key, discOnCylinder({ r, phiC: phi, zC: zc, halfPhi, halfZ, u0: -1 + (a - s) / halfPhi, u1: -1 + (b - s) / halfPhi, n }), w);
    }
  };
  const addAnnulus = (key, o) => { for (const [a, b, w] of arcParts(o.phi0 || 0, o.phi1 || TAU)) add(key, annulus({ ...o, phi0: a, phi1: b }), w); };
  const mesh = (g, mat, parent, label, extra) => {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    if (label) m.userData.label = label;
    if (extra) Object.assign(m.userData, extra);
    parent.add(m);
    return m;
  };
  const registerPanel = (p) => { p.set(0); panels.push(p); return p; };
  const label = (name, pos, kind = 'hull') => labels.push({ name, pos, kind });

  // ======================================================================
  // Aft shroud
  // ======================================================================
  const rIn = rAs - 0.05;
  const dr = spec.radialDoor, da = spec.axialDoor;
  const halfR = Math.asin(dr.width / 2 / rAs), halfA = Math.asin(da.width / 2 / rAs);
  const phiR = spec.radialInstruments.map((i) => i.phi * DEG);
  const phiA = spec.axialInstruments.map((i) => i.phi * DEG);
  const Q = { ku: H.aftShroud.quiltCols / 4 / TAU, kv: H.aftShroud.quiltRows / 4 / H.aftShroud.length };
  const gaps = (list, half) => {
    const s = [...list].sort((x, y) => x - y);
    const out = [];
    for (let k = 0; k < s.length; k++) out.push([s[k] + half, (k + 1 < s.length ? s[k + 1] : s[0] + TAU) - half]);
    return out;
  };
  const band = (z0, z1, phi0, phi1) => {
    addArc('quilt', { r0: rAs, r1: rAs, z0, z1, phi0, phi1, uv: Q });
    addArc('shroudInner', { r0: rIn, r1: rIn, z0, z1, phi0, phi1, inward: true, uv: Q });
  };
  band(0, da.z0, 0, TAU);
  for (const [a, b] of gaps(phiA, halfA)) band(da.z0, da.z1, a, b);
  band(da.z1, dr.z0, 0, TAU);
  for (const [a, b] of gaps(phiR, halfR)) band(dr.z0, dr.z1, a, b);
  band(dr.z1, zEq0, 0, TAU);

  // Fixed Head Star Trackers: three apertures in the aft-shroud skin on the -V3 side
  {
    const F = { ...DEFAULT_SPEC.fhst, ...(spec.fhst || {}) };
    const phiC = F.phi * DEG;
    const rim = 0.03;
    const aperture = (phi, zc, halfPhi, halfZ) => {
      addDisc('anodized', phi, zc, halfPhi + rim / rAs, halfZ + rim, rAs + 0.004);
      addDisc('fhst', phi, zc, halfPhi, halfZ, rAs + 0.007);
    };
    for (const s of [-1, 1]) aperture(phiC + s * F.ovalOffset * DEG, F.ovalZ, F.ovalHalfCirc / rAs, F.ovalHalfAxial);
    aperture(phiC + F.roundOffset * DEG, F.roundZ, F.roundRadius / rAs, F.roundRadius);
    label('Fixed Head Star Trackers (3)', () => dir(phiC, rAs + 0.25, (F.ovalZ + F.roundZ) / 2), 'detail');
  }

  // science-instrument doors on the aft shroud: curved panels that follow the hull skin
  function shroudDoor(inst, d, phi, half, hingeAtTop, id, kind) {
    const h = d.z1 - d.z0;
    const dirZ = hingeAtTop ? -1 : 1;            // the door runs from its hinge toward dirZ * Z
    const R = rAs + 0.02, T = 0.035;             // outer skin radius and thickness of the door
    const g = new THREE.Group();
    g.rotation.z = -phi;
    (inWedge(phi) ? wedge : hull).add(g);
    const hinge = new THREE.Group();
    hinge.position.set(0, R, hingeAtTop ? d.z1 : d.z0);
    g.add(hinge);
    const pg = curvedSlab({ R, half, z0: 0, z1: dirZ * h, thickness: T, yOffset: -R });
    const dm = mesh(pg, inst.radiator ? M.radiator : M.siDoor, hinge, inst.name + ' — access door', { panelId: id });
    const hb = new Batcher();
    const surf = (x, z) => V(x, Math.sqrt(R * R - x * x) - R, z);
    for (const z of [dirZ * (h - 0.12), dirZ * h * 0.45]) {
      addAllTo(hb, 'gold', handrailBetween(surf(-0.38, z), surf(0.38, z), V(0, 1, 0), 0.08));
    }
    for (const x of [-0.4, 0.4]) hb.add('gold', fb(0.16, 0.07, 0.1, x, surf(x, 0).y + 0.02, dirZ * 0.05));
    hb.buildAll(M, hinge, MATERIAL_LABELS);
    // opening reveal: aft, forward and side edges of the opening in the shroud skin
    addAnnulus('anodized', { rIn: rIn, rOut: rAs, z: d.z0, phi0: phi - half, phi1: phi + half, facing: 1 });
    addAnnulus('anodized', { rIn: rIn, rOut: rAs, z: d.z1, phi0: phi - half, phi1: phi + half, facing: -1 });
    add('anodized', radialFace({ r0: rIn, r1: rAs, z0: d.z0, z1: d.z1, phi: phi - half, sign: 1 }), inWedge(phi - half));
    add('anodized', radialFace({ r0: rIn, r1: rAs, z0: d.z0, z1: d.z1, phi: phi + half, sign: -1 }), inWedge(phi + half));
    return registerPanel({
      id, name: inst.name + ' door', kind, instrument: inst.id,
      desc: (kind === 'radial' ? 'Radial science instrument door at the forward end of the aft shroud. Reveals ' : 'Axial science instrument door. Reveals ') + inst.name + (inst.note ? ' — ' + inst.note : '') + '.',
      object: hinge, mesh: dm, max: kind === 'radial' ? spec.radialDoorMaxAngle : spec.axialDoorMaxAngle, value: 0,
      set(deg) {
        this.value = Math.max(0, Math.min(this.max, deg));
        hinge.rotation.x = -dirZ * this.value * DEG;
      },
      anchor: () => { hinge.updateWorldMatrix(true, false); return hinge.localToWorld(surf(0, (dirZ * h) / 2)); },
    });
  }
  function addAllTo(batcher, key, list) { for (const g of list) batcher.add(key, g); }

  // radial instruments and their doors
  spec.radialInstruments.forEach((inst, k) => {
    const phi = inst.phi * DEG;
    const g = new THREE.Group();
    g.rotation.z = -phi;
    g.userData.instrument = inst.id;
    hull.add(g);
    const zc = (dr.z0 + dr.z1) / 2;
    const body = wedgeBox({ rOut: rAs - 0.14, rIn: 0.75, hwOut: 0.5, hwIn: 0.2, z0: dr.z0 + 0.06, z1: dr.z1 - 0.06, zIn0: dr.z0 + 0.06, zIn1: dr.z1 - 0.06 });
    mesh(body, M.instrument, g, inst.name + ' (' + (inst.note || 'radial instrument') + ')');
    mesh(fb(0.84, 0.02, dr.z1 - dr.z0 - 0.3, 0, rAs - 0.13, zc), inst.radiator ? M.radiator : M.instrumentDark, g, inst.name + ' — outer face');
    for (const x of [-0.28, 0.28]) mesh(fb(0.1, 0.05, 0.14, x, rAs - 0.1, zc - 0.25), M.gold, g, inst.name + ' — connector');
    mesh(fb(0.09, 0.5, 0.14, 0, 0.5, zFocus - 0.64), M.instrumentDark, g, inst.name + ' — pick-off mirror arm');
    const pm = new THREE.PlaneGeometry(0.13, 0.13);
    pm.rotateX(-Math.PI / 4);
    pm.translate(0, 0.3, zFocus - 0.5);
    mesh(pm, M.pickoff, g, inst.name + ' — pick-off mirror');
    shroudDoor(inst, dr, phi, halfR, true, 'radial' + k, 'radial');
    label(inst.id, () => dir(phi, rAs + 0.25, zc), 'instrument');
  });

  // axial instruments and their doors
  spec.axialInstruments.forEach((inst, k) => {
    const phi = inst.phi * DEG;
    const g = new THREE.Group();
    g.rotation.z = -phi;
    g.userData.instrument = inst.id;
    hull.add(g);
    const zc = (da.z0 + da.z1) / 2;
    const len = da.z1 - da.z0 + 0.3;
    mesh(fb(1.1, 1.1, len, 0, 0.86, zc), M.instrument, g, inst.name + ' (' + (inst.note || 'axial instrument') + ')');
    const zs0 = da.z1 + 0.15, zs1 = zFocus - 0.05;
    mesh(fb(0.34, 0.34, zs1 - zs0, 0, 0.3, (zs0 + zs1) / 2), M.instrumentDark, g, inst.name + ' — aperture snout');
    mesh(fb(0.9, 0.02, len - 0.3, 0, 1.42, zc), M.instrumentDark, g, inst.name + ' — outer face');
    for (const z of [zc - 0.45, zc + 0.45]) mesh(fb(0.14, 0.05, 0.14, -0.22, 1.45, z), M.gold, g, inst.name + ' — connector');
    shroudDoor(inst, da, phi, halfA, false, 'axial' + k, 'axial');
    label(inst.id, () => dir(phi, rAs + 0.25, zc), 'instrument');
  });

  // aft bulkhead inner structure: three radial support beams
  addAnnulus('shroudInner', { rIn: 0, rOut: rIn, z: 0.03, facing: 1 });
  for (const d of [90, 210, 330]) {
    const b = fb(0.2, rIn - 0.1, 0.2, 0, (rIn + 0.1) / 2, 0.14);
    b.rotateZ(-d * DEG);
    add('anodized', b);
  }

  // ======================================================================
  // Equipment section
  // ======================================================================
  const dzIn = (E.length - E.innerLength) / 2;
  for (const bay of L.bays) {
    const toWedge = inWedge(bay.phi);
    const g = new THREE.Group();
    g.rotation.z = -bay.phi;
    hull.add(g);
    const isBay = bay.kind === 'bay';
    const hwOut = isBay ? E.bayWidth / 2 : rEq * Math.tan(bay.half);
    const hwIn = hwOut * (rEqIn / rEq);
    const walls = wedgeBox({
      rOut: rEq - 0.006, rIn: rEqIn, hwOut: hwOut - 0.005, hwIn,
      z0: zEq0 + 0.006, z1: zEq1 - 0.006, zIn0: zEq0 + dzIn, zIn1: zEq1 - dzIn,
      skip: isBay ? ['outer'] : [],
    });
    walls.rotateZ(-bay.phi);
    add('bayWall', walls, toWedge);

    if (!isBay) {
      // trunnion pin and scuff plates
      const pin = cylBetween(V(0, rEq - 0.1, zEq0 + E.length / 2), V(0, rEq + 0.32, zEq0 + E.length / 2), 0.11, 20);
      pin.rotateZ(-bay.phi);
      add('anodized', pin, toWedge);
      for (const x of [-0.16, 0.16]) {
        const p = fb(0.14, 0.012, 0.62, x, rEq + 0.002, zEq0 + E.length / 2);
        p.rotateZ(-bay.phi);
        add('silver', p, toWedge);
      }
      const cap = cylBetween(V(0, rEq + 0.32, zEq0 + E.length / 2), V(0, rEq + 0.36, zEq0 + E.length / 2), 0.07, 16);
      cap.rotateZ(-bay.phi);
      add('gold', cap, toWedge);
      continue;
    }

    // contents (simplified from the block diagram in Fig. 5-7 of the NASA guide)
    for (const it of bay.items || []) {
      let m = null;
      if (it.t === 'box') {
        m = mesh(fb(it.s[0], it.s[1], it.s[2], it.p[0], rEq + it.p[1], zEq0 + it.p[2]), M[it.c || 'boxGray'], g, bay.name + ' — ' + it.n);
      } else if (it.t === 'battery') {
        const cg = new THREE.CylinderGeometry(it.r, it.r, it.l, 20);
        cg.rotateX(Math.PI / 2);
        cg.translate(it.p[0], rEq + it.p[1], zEq0 + it.p[2]);
        m = mesh(cg, M.battery, g, bay.name + ' — ' + it.n);
        for (const s of [-1, 1]) {
          const cap = new THREE.CylinderGeometry(it.r * 0.9, it.r * 0.9, 0.03, 20);
          cap.rotateX(Math.PI / 2);
          cap.translate(it.p[0], rEq + it.p[1], zEq0 + it.p[2] + s * (it.l / 2 + 0.015));
          mesh(cap, M.gold, g, bay.name + ' — ' + it.n + ' terminal');
        }
      } else if (it.t === 'rwa') {
        const cg = new THREE.CylinderGeometry(it.r, it.r, it.l, 28);
        cg.translate(it.p[0], rEq + it.p[1], zEq0 + it.p[2]);
        m = mesh(cg, M.rwa, g, bay.name + ' — ' + it.n);
        const cv = new THREE.CylinderGeometry(it.r * 0.45, it.r * 0.95, 0.08, 28);
        cv.translate(it.p[0], rEq + it.p[1] + it.l / 2 + 0.04, zEq0 + it.p[2]);
        mesh(cv, M.boxDark, g, bay.name + ' — ' + it.n + ' cover');
      }
      if (m) m.userData.bay = bay.name;
    }

    // door (hinged on the aft edge)
    const gd = new THREE.Group();
    gd.rotation.z = -bay.phi;
    (toWedge ? wedge : hull).add(gd);
    const hinge = new THREE.Group();
    hinge.position.set(0, rEq + 0.004, zEq0 + 0.012);
    gd.add(hinge);
    const id = 'bay' + bay.id;
    const pg = new THREE.BoxGeometry(E.bayWidth - 0.03, 0.04, E.length - 0.03);
    pg.translate(0, -0.02, (E.length - 0.03) / 2);
    const dm = mesh(pg, bay.nobl ? M.nobl : M.bayDoor, hinge, bay.name + ' — ' + bay.fn + (bay.nobl ? ' (NOBL, ' + bay.noblMission + ')' : ''), { panelId: id });
    const hb = new Batcher();
    const n = V(0, 1, 0);
    if (bay.nobl) addAllTo(hb, 'gold', handrailBetween(V(-0.42, 0, E.length - 0.12), V(0.42, 0, E.length - 0.12), n, 0.07));
    for (const x of [-0.42, 0.42]) hb.add('gold', fb(0.12, 0.06, 0.08, x, 0.015, 0.04));
    if (bay.vents) {
      for (const x of [-0.26, 0.26]) {
        const vd = annulus({ rIn: 0, rOut: 0.125, z: 0, facing: 1, uvScale: 1 / 0.25 });
        vd.rotateX(-Math.PI / 2);
        vd.translate(x, 0.004, E.length * 0.42);
        const vm = new THREE.Mesh(vd, M.ventGlass);
        vm.userData.label = bay.name + ' — light-tight purge vent';
        hinge.add(vm);
        const rim = new THREE.TorusGeometry(0.125, 0.012, 8, 32);
        rim.rotateX(-Math.PI / 2);
        rim.translate(x, 0.008, E.length * 0.42);
        hb.add('anodized', rim);
      }
    }
    hb.buildAll(M, hinge, MATERIAL_LABELS);
    // bay number stencil
    const tg = new THREE.PlaneGeometry(0.2, 0.1);
    tg.rotateX(-Math.PI / 2);
    tg.rotateY(Math.PI);
    tg.translate(-0.44, 0.003, E.length - 0.1);
    const tm = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({
      map: makeTextDecal(bay.id), transparent: true, depthWrite: false, roughness: 0.6, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    tm.userData.label = bay.name + ' — ' + bay.fn;
    hinge.add(tm);
    // fixed handrail on the frame, aft edge
    const fr = handrailBetween(V(-0.4, rEq, zEq0 + 0.03), V(0.4, rEq, zEq0 + 0.03), n, 0.07);
    for (const f of fr) { f.rotateZ(-bay.phi); add('gold', f, toWedge); }

    registerPanel({
      id, name: bay.name + ' door', kind: 'bay',
      desc: bay.name + ' — ' + bay.fn + (bay.nobl ? '. New Outer Blanket Layer installed on ' + bay.noblMission + '.' : '.') + ' Contents: ' + (bay.items || []).map((i) => i.n).join(', ') + '.',
      object: hinge, mesh: dm, max: spec.bayDoorMaxAngle, value: 0,
      set(deg) {
        this.value = Math.max(0, Math.min(this.max, deg));
        hinge.rotation.x = -this.value * DEG;
      },
      anchor: () => { hinge.updateWorldMatrix(true, false); return hinge.localToWorld(V(0, 0.05, E.length / 2)); },
    });
    label(bay.name + ' — ' + bay.fn, () => dir(bay.phi, rEq + 0.3, zEq0 + E.length / 2), 'bay');
  }

  // equipment-section bulkheads, central hole liner and conical flare
  addAnnulus('shroudInner', { rIn: rEqIn, rOut: rAs, z: zEq0, facing: -1 });
  addAnnulus('bayWall', { rIn: rEqIn, rOut: rFs, z: zEq1 - dzIn, facing: 1 });
  addRing('bayWall', { r0: rEqIn, r1: rEqIn, z0: zEq0, z1: zEq1 - dzIn, inward: true });
  {
    // conical flare: its base follows the faceted equipment section, its top is round
    const rPoly = (phi) => {
      const p = ((phi % TAU) + TAU) % TAU;
      let bd = 9, half = 0;
      for (const b of L.bays) {
        let d = Math.abs(p - b.phi);
        d = Math.min(d, TAU - d);
        if (d < bd) { bd = d; half = b.half; }
      }
      return rEq / Math.cos(Math.min(bd, half));
    };
    const slope = (rEq - rFs) / (zFs0 - zEq1);
    const l = Math.hypot(slope, 1);
    for (const [a, b, w] of arcParts(0, TAU)) {
      const n = Math.max(2, Math.ceil(((b - a) / TAU) * 144));
      add('mli', gridSurface(n, 1, (u, v) => {
        const phi = a + (b - a) * u, s = Math.sin(phi), c = Math.cos(phi);
        const r0 = rPoly(phi), r = r0 + (rFs - r0) * v, z = zEq1 + (zFs0 - zEq1) * v;
        return { p: [r * s, r * c, z], n: [(slope * s) / l, (slope * c) / l, 1 / l], uv: [phi * (rFs / 1.2), z / 1.2] };
      }), w);
    }
  }

  // ======================================================================
  // Forward shell and light shield
  // ======================================================================
  const MLI = { ku: rFs / 2.0, kv: 1 / 2.0 };
  addRing('mli', { r0: rFs, r1: rFs, z0: zFs0, z1: zLs0, uv: MLI });
  addRing('mli', { r0: rFs, r1: rFs, z0: zLs0, z1: zTop, uv: MLI });
  addRing('blackInner', { r0: LS.innerRadius, r1: LS.innerRadius, z0: zFs0, z1: zTop, inward: true });
  addAnnulus('anodized', { rIn: LS.innerRadius, rOut: rFs, z: zTop, facing: 1 });
  for (let k = 0; k < LS.baffles; k++) {
    const z = zLs0 + 0.35 + (k * (LS.length - 0.7)) / Math.max(1, LS.baffles - 1);
    addAnnulus('blackInner', { rIn: LS.baffleInnerRadius, rOut: LS.innerRadius, z, facing: 1 });
    addAnnulus('blackInner', { rIn: LS.baffleInnerRadius, rOut: LS.innerRadius, z: z - 0.004, facing: -1 });
    addRing('blackInner', { r0: LS.baffleInnerRadius, r1: LS.baffleInnerRadius, z0: z - 0.004, z1: z });
  }

  // rings, magnetic torquers, handrails, grapple fixtures, NASA logotype
  add('gold', torusArc(rFs + 0.015, zFs0, 0, TAU, 0.024, 10));
  add('gold', torusArc(rFs + 0.015, zLs0, 0, TAU, 0.024, 10));
  add('gold', torusArc(rFs + 0.015, zTop, 0, TAU, 0.024, 10));
  const fsLen = zLs0 - zFs0;
  for (let k = 0; k < 4; k++) {
    const phi = (45 + k * 90) * DEG;
    const w = inWedge(phi);
    const body = fb(0.11, 0.12, fsLen - 0.7, 0, rFs + 0.11, zFs0 + fsLen / 2);
    body.rotateZ(-phi);
    add('silver', body, w);
    for (const f of [0.12, 0.5, 0.88]) {
      const st = fb(0.07, 0.1, 0.07, 0, rFs + 0.05, zFs0 + 0.35 + f * (fsLen - 0.7));
      st.rotateZ(-phi);
      add('anodized', st, w);
    }
    for (const s of [-1, 1]) {
      const cap = fb(0.14, 0.15, 0.07, 0, rFs + 0.11, zFs0 + fsLen / 2 + (s * (fsLen - 0.7)) / 2);
      cap.rotateZ(-phi);
      add('gold', cap, w);
    }
    label('Magnetic torquer', () => dir(phi, rFs + 0.3, zFs0 + fsLen / 2), 'detail');
  }
  for (const d of [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]) {
    const phi = d * DEG;
    const w = inWedge(phi);
    const segs = d === 22.5 || d === 337.5 ? [[2.1, 3.3]] : [[0.6, 1.6], [2.2, 3.2]];
    for (const [a, b] of segs) addAll('gold', handrailAxial(rFs, phi, zFs0 + a, zFs0 + b, 0.09), w);
  }
  for (const d of [0, 90, 180, 270]) addAll('gold', handrailArc(rFs, zFs0 + 1.95, (d - 14) * DEG, (d + 14) * DEG, 0.09));
  for (const d of [67.5, 292.5]) {
    const phi = d * DEG;
    const t = dir(phi);
    const c = dir(phi, rFs + 0.03, zFs0 + 0.28);
    add('anodized', discAt(c, t, 0.17, 0.05, 28));
    add('gold', cylBetween(dir(phi, rFs, zFs0 + 0.28), dir(phi, rFs + 0.11, zFs0 + 0.28), 0.035, 12));
    const u = V(0, 0, 1);
    const v = new THREE.Vector3().crossVectors(t, u);
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3;
      const p = c.clone().addScaledVector(t, 0.05).addScaledVector(v, Math.cos(a) * 0.08).addScaledVector(u, Math.sin(a) * 0.08);
      add('gold', cylBetween(p, c.clone().addScaledVector(t, 0.05), 0.014, 8));
    }
    label('Grapple fixture', () => dir(phi, rFs + 0.25, zFs0 + 0.28), 'detail');
  }
  {
    // [PHOTO] on the light shield, -V3 side, letter tops toward the aperture
    const LG = { ...DEFAULT_SPEC.logotype, ...(spec.logotype || {}) };
    const span = LG.width / rFs;
    const h = LG.height;
    const phiC = LG.phi * DEG;
    const phi0 = phiC - span / 2, phi1 = phiC + span / 2;
    const z0 = zTop - LG.centreFromTop - h / 2;
    const decal = arcSurface({ r0: rFs + 0.014, r1: rFs + 0.014, z0, z1: z0 + h, phi0, phi1, uv: { ku: -1 / span, au: phi1 / span, kv: 1 / h, av: -z0 / h } });
    const dm = new THREE.Mesh(decal, M.worm);
    dm.userData.label = 'NASA logotype';
    dm.receiveShadow = true;
    hull.add(dm);
  }
  // light shield handrails, forward LGA, aperture-door hinge supports
  for (const d of [45, 135, 225, 315]) {
    const phi = d * DEG;
    const w = inWedge(phi);
    addAll('gold', handrailAxial(rFs, phi, zLs0 + 0.6, zLs0 + 1.6, 0.09), w);
    addAll('gold', handrailAxial(rFs, phi, zLs0 + 2.3, zLs0 + 3.3, 0.09), w);
  }
  {
    // [PHOTO] forward low-gain antenna on a black thermal patch, waveguide running aft
    const F = { ...DEFAULT_SPEC.forwardLga, ...(spec.forwardLga || {}) };
    const phi = F.phi * DEG;
    const zc = zTop - F.centreFromTop;
    const half = F.patchRadius / rFs;
    const rp = rFs + 0.006;
    addDisc('patch', phi, zc, half, F.patchRadius, rp, 16);
    const lp = dir(phi, rp, zc);
    add('white', cylBetween(lp, lp.clone().addScaledVector(dir(phi), 0.2), 0.06, 14, 0.03), inWedge(phi));
    add('silver', cylBetween(dir(phi, rFs + 0.03, zc), dir(phi, rFs + 0.03, zFs0 + F.waveguideEnd), 0.018, 10));
    label('Forward low-gain antenna', () => dir(phi, rFs + 0.3, zc), 'detail');
  }
  const yHinge = rFs + spec.apertureDoor.hingeOffset;
  for (const x of [-0.45, 0.45]) add('gold', fb(0.16, 0.17, 0.34, x, rFs + 0.06, zTop - 0.12));

  // ======================================================================
  // Aperture door
  // ======================================================================
  {
    const D = spec.apertureDoor;
    const R = D.diameter / 2;
    const hw = D.hingeWidth / 2;
    const cy = -yHinge;
    const dist = Math.hypot(hw, yHinge);
    // the editor allows a door wider than the hinge geometry (up to 4 m): clamp the
    // ratio so the corner angle stays real instead of producing NaN geometry
    const ta = Math.atan2(yHinge, hw) - Math.acos(Math.min(1, R / dist));
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(R * Math.cos(ta), cy + R * Math.sin(ta));
    shape.absarc(0, cy, R, ta, Math.PI - ta, true);
    shape.lineTo(-hw, 0);
    const outer = new THREE.ShapeGeometry(shape, 48);
    outer.translate(0, 0, D.thickness / 2);
    const inner = new THREE.ShapeGeometry(shape, 48);
    flipGeometry(inner);
    inner.translate(0, 0, -D.thickness / 2);
    const rim = new THREE.ExtrudeGeometry(shape, { depth: D.thickness - 0.006, bevelEnabled: false, curveSegments: 48 });
    rim.translate(0, 0, -(D.thickness - 0.006) / 2);

    const pivot = new THREE.Group();
    pivot.position.set(0, yHinge, zTop + 0.035);
    hull.add(pivot);
    const mo = mesh(outer, M.doorOuter, pivot, 'Aperture door — sun-facing side (solar-reflecting)', { panelId: 'apertureDoor' });
    mesh(inner, M.doorInner, pivot, 'Aperture door — inside (flat black)', { panelId: 'apertureDoor' });
    mesh(rim, M.doorEdge, pivot, 'Aperture door — honeycomb edge', { panelId: 'apertureDoor' });
    // [ASSUME] gold handrails on the sun-facing side: the guide documents the handrail
    // colour and the FOSR outer surface, not a layout on the door
    const hb = new Batcher();
    for (let k = 0; k < 4; k++) {
      const a = k * 90 * DEG;
      const c = V(Math.cos(a) * 0.9, cy + Math.sin(a) * 0.9, D.thickness / 2);
      const t = V(-Math.sin(a), Math.cos(a), 0);
      addAllTo(hb, 'gold', handrailBetween(c.clone().addScaledVector(t, -0.35), c.clone().addScaledVector(t, 0.35), V(0, 0, 1), 0.08));
    }
    const hm = hb.build('gold', M.gold, pivot, MATERIAL_LABELS.gold);
    if (hm) hm.userData.panelId = 'apertureDoor';
    for (const x of [-0.45, 0.45]) mesh(fb(0.2, 0.16, 0.1, x, -0.07, 0), M.gold, pivot, 'Aperture door hinge block');
    registerPanel({
      id: 'apertureDoor', name: 'Aperture door', kind: 'door',
      desc: 'Honeycombed aluminium door, about 3 m across, hinged at the rim of the light shield. Opens to 105 degrees. Opening it exposes the light-shield baffles, the secondary mirror and the 2.4 m primary mirror.',
      object: pivot, mesh: mo, max: D.maxAngle, value: 0,
      set(deg) {
        this.value = Math.max(0, Math.min(this.max, deg));
        pivot.rotation.x = -this.value * DEG;
      },
      anchor: () => { pivot.updateWorldMatrix(true, false); return pivot.localToWorld(V(0, -yHinge, 0)); },
    });
  }

  // ======================================================================
  // Optical Telescope Assembly
  // ======================================================================
  let mirror = null;
  {
    const O = spec.ota;
    const rp = O.primaryDiameter / 2, rh = O.primaryHole / 2, rs = O.secondaryDiameter / 2;
    // Primary mirror. The real surface is an f/57.6 paraboloid whose sag at the
    // edge is 6 mm, so a planar reflection through the vertex plane is exact to
    // that tolerance and shows what the mirror really reflects (the secondary
    // baffle, the truss, the light-shield baffles and, through the aperture,
    // the Earth limb).
    mirror = new Reflector(new THREE.RingGeometry(rh, rp, 96, 1), {
      color: 0xeef2f8, textureWidth: 1024, textureHeight: 1024, clipBias: 0.003, multisample: 4, shader: MIRROR_SHADER,
    });
    mirror.position.z = zP;
    mirror.userData.label = 'Primary mirror (2.4 m, aluminised with MgF2)';
    hull.add(mirror);
    addRing('silver', { r0: rp, r1: rp, z0: zP - 0.22, z1: zP + 0.006 });
    addAnnulus('mirrorCell', { rIn: rh, rOut: rp, z: zP - 0.22, facing: -1 });
    addRing('mirrorCell', { r0: 1.45, r1: 1.45, z0: zEq1 + 0.08, z1: zP - 0.22 });
    addAnnulus('mirrorCell', { rIn: 0, rOut: 1.45, z: zP - 0.22, facing: 1 });
    // primary central baffle
    addRing('blackInner', { r0: rh, r1: rh, z0: zP, z1: zP + 1.05 });
    addRing('blackInner', { r0: rh - 0.02, r1: rh - 0.02, z0: zP - 0.2, z1: zP + 1.05, inward: true });
    addAnnulus('blackInner', { rIn: rh - 0.02, rOut: rh, z: zP + 1.05, facing: 1 });
    // metering truss
    const zA = zP - 0.15, zB = zS + 0.1, rA = O.trussRadius, rB = 0.98;
    const zM = (zA + zB) / 2, rM = (rA + rB) / 2;
    for (let k = 0; k < 4; k++) {
      const p0 = (45 + k * 90) * DEG, p1 = (45 + (k + 1) * 90) * DEG;
      add('truss', cylBetween(dir(p0, rA, zA), dir(p0, rB, zB), 0.035, 10));
      add('truss', cylBetween(dir(p0, rA, zA), dir(p1, rM, zM), 0.02, 8));
      add('truss', cylBetween(dir(p1, rA, zA), dir(p0, rM, zM), 0.02, 8));
      add('truss', cylBetween(dir(p0, rM, zM), dir(p1, rB, zB), 0.02, 8));
      add('truss', cylBetween(dir(p1, rM, zM), dir(p0, rB, zB), 0.02, 8));
    }
    add('truss', torusArc(rA, zA, 0, TAU, 0.035, 8));
    add('truss', torusArc(rM, zM, 0, TAU, 0.028, 8));
    add('truss', torusArc(rB, zB, 0, TAU, 0.035, 8));
    // secondary mirror, housing, baffle and spider
    mesh(paraboloid({ rIn: 0, rOut: rs, zVertex: zS, f: 1.0, facing: -1, rings: 4, segs: 48 }), M.mirror, hull, 'Secondary mirror (0.3 m)');
    addRing('mirrorCell', { r0: rs + 0.04, r1: rs + 0.04, z0: zS - 0.02, z1: zS + 0.32 });
    addAnnulus('mirrorCell', { rIn: 0, rOut: rs + 0.04, z: zS + 0.32, facing: 1 });
    addRing('blackInner', { r0: rs + 0.1, r1: rs + 0.1, z0: zS - 0.95, z1: zS - 0.02 });
    addRing('blackInner', { r0: rs + 0.08, r1: rs + 0.08, z0: zS - 0.95, z1: zS - 0.02, inward: true });
    addAnnulus('blackInner', { rIn: rs + 0.08, rOut: rs + 0.1, z: zS - 0.95, facing: -1 });
    for (let k = 0; k < 4; k++) {
      const v = fb(0.012, rB - rs - 0.04, 0.22, 0, (rB + rs + 0.04) / 2, zS + 0.1);
      v.rotateZ(-k * 90 * DEG);
      add('truss', v);
    }
    label('Primary mirror (2.4 m)', () => V(0.9, 0.9, zP), 'optics');
    label('Secondary mirror (0.3 m)', () => V(0, 0.4, zS), 'optics');
  }

  // ======================================================================
  // Solar arrays (SA3)
  // ======================================================================
  const wingGroups = [];
  for (const side of [1, -1]) {
    const S = spec.solarArrays;
    const zM = L.zMastSA;
    const xIn = rEq + S.boomGap, xOut = xIn + S.width, xH = xIn + S.hingeInboard;
    const xc = (xIn + xOut) / 2;
    add('silver', cylBetween(V(side * (rEq - 0.3), 0, zM), V(side * xH, 0, zM), S.boomRadius, 16));
    add('anodized', cylBetween(V(side * (rEq - 0.08), 0, zM), V(side * (rEq + 0.28), 0, zM), 0.13, 20));
    add('gold', cylBetween(V(side * (rEq + 0.28), 0, zM), V(side * (rEq + 0.32), 0, zM), 0.15, 20));
    const wing = new THREE.Group();
    wing.position.set(0, 0, zM);
    appendages.add(wing);
    wingGroups.push(wing);
    // [PHOTO] four panels along V1, each split into two sub-panels across the width.
    // The documented 7.1 x 2.6 m is the overall wing: the outer faces of the frame are
    // the envelope and the cell field sits inside the frame rails.
    const half = S.length / 2;
    const rail = 0.05, gapZ = 0.1, gapX = 0.16;
    const nAlong = S.panelsAlong || 4, nAcross = S.subPanelsAcross || 2;
    const inL = S.length - 2 * rail, inW = S.width - 2 * rail;
    const pitchZ = (inL - gapZ) / nAlong, pl = pitchZ - gapZ;
    const pw = (inW - (nAcross - 1) * gapX) / nAcross;
    for (let ix = 0; ix < nAcross; ix++) {
      for (let iz = 0; iz < nAlong; iz++) {
        const bg = new THREE.BoxGeometry(pw, 0.025, pl);
        scaleBoxFaceUV(bg, 2, pw / 0.4, pl / 0.4);
        bg.translate(side * (xIn + rail + pw / 2 + ix * (pw + gapX)), 0, (iz - (nAlong - 1) / 2) * pitchZ);
        mesh(bg, [M.arrayFrame, M.arrayFrame, M.cells, M.arrayBack, M.arrayFrame, M.arrayFrame], wing, 'SA3 solar array panel (GaAs cells)', { arrayCell: true });
      }
    }
    const wb = new Batcher();
    wb.add('arrayFrame', fb(rail, 0.05, S.length, side * (xIn + rail / 2), 0, 0));
    wb.add('arrayFrame', fb(rail, 0.05, S.length, side * (xOut - rail / 2), 0, 0));
    wb.add('arrayFrame', fb(S.width, 0.05, rail, side * xc, 0, half - rail / 2));
    wb.add('arrayFrame', fb(S.width, 0.05, rail, side * xc, 0, -(half - rail / 2)));
    for (let iz = 1; iz < nAlong; iz++) wb.add('arrayFrame', fb(inW, 0.04, 0.05, side * xc, 0, (iz - nAlong / 2) * pitchZ));
    wb.add('mast', fb(0.12, 0.07, inL, side * xc, 0, 0));
    wb.add('mast', fb(inW, 0.06, 0.09, side * xc, 0, 0));
    wb.add('anodized', fb(0.3, 0.16, 0.22, side * xH, 0, 0));
    wb.add('gold', fb(0.14, 0.2, 0.12, side * (xH + 0.08), 0, 0));
    // central mast through the wing to the outer edge, V-braces from the
    // inner-edge centre to the outer edge at the first and last panel junctions
    wb.add('white', cylBetween(V(side * xIn, -0.05, 0), V(side * xOut, -0.05, 0), 0.025, 8));
    wb.add('anodized', cylBetween(V(side * (xIn + 0.022), -0.05, 0), V(side * (xIn + 0.022), 0, 0), 0.022, 8));
    const zJ = nAlong > 2 ? pitchZ : half - 0.05;
    for (const s of [-1, 1]) {
      wb.add('white', cylBetween(V(side * (xIn + 0.018), -0.05, 0), V(side * (xOut - 0.05), -0.05, s * zJ), 0.018, 8));
      wb.add('anodized', cylBetween(V(side * (xOut - 0.05), -0.05, s * zJ), V(side * (xOut - 0.05), 0, s * zJ), 0.022, 8));
    }
    wb.buildAll(M, wing, MATERIAL_LABELS);
    label('SA3 solar array (' + (side > 0 ? '+V2' : '-V2') + ')', () => V(side * xc, 0.1, zM + half * 0.6), 'appendage');
  }

  // ======================================================================
  // High-gain antennas
  // ======================================================================
  const gimbals = [];
  for (const side of [1, -1]) {
    const A = spec.hga;
    const zM = L.zMastHGA;
    const yEnd = rEq + A.boomLength;
    add('hgaBoom', cylBetween(V(0, side * (rEq - 0.3), zM), V(0, side * yEnd, zM), A.boomRadius, 14));
    add('anodized', cylBetween(V(0, side * (rEq - 0.08), zM), V(0, side * (rEq + 0.3), zM), 0.12, 18));
    add('gold', cylBetween(V(0.075, side * (rEq + 0.3), zM), V(0.075, side * (yEnd - 0.25), zM), 0.012, 6));
    for (const f of [0.35, 0.6, 0.85]) {
      add('gold', cylBetween(V(0, side * (rEq + A.boomLength * f - 0.02), zM), V(0, side * (rEq + A.boomLength * f + 0.02), zM), A.boomRadius + 0.008, 14));
    }
    const gA = new THREE.Group();
    gA.position.set(0, side * yEnd, zM);
    appendages.add(gA);
    const gB = new THREE.Group();
    gA.add(gB);
    gimbals.push({ gA, gB });
    const hb = new Batcher();
    hb.add('gold', fb(0.22, 0.2, 0.22, 0, side * 0.02, 0));
    hb.add('white', fb(0.3, 0.14, 0.2, 0, side * 0.02, -0.2));
    hb.add('anodized', cylBetween(V(0, 0, 0.05), V(0, 0, 0.3), 0.05, 12));
    const rd = A.dishDiameter / 2;
    const f = (rd * rd) / (4 * A.dishDepth);
    const prof = [];
    for (let i = 0; i <= 12; i++) { const r = (rd * i) / 12; prof.push(new THREE.Vector2(r, (r * r) / (4 * f))); }
    const dish = new THREE.LatheGeometry(prof, 64);
    dish.rotateX(Math.PI / 2);
    dish.translate(0, 0, 0.3);
    hb.add('hgaDish', dish);
    hb.add('white', cylBetween(V(0, 0, 0.3), V(0, 0, 0.3 + f), 0.012, 8));
    hb.add('white', cylBetween(V(0, 0, 0.3 + f - 0.05), V(0, 0, 0.3 + f + 0.03), 0.035, 12));
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3 + 0.5;
      hb.add('white', cylBetween(V(Math.cos(a) * rd * 0.9, Math.sin(a) * rd * 0.9, 0.3 + A.dishDepth * 0.8), V(0, 0, 0.3 + f), 0.006, 6));
    }
    hb.buildAll(M, gB, MATERIAL_LABELS);
    label('High-gain antenna (' + (side > 0 ? '+V3' : '-V3') + ')', () => V(0, side * (yEnd + 0.3), zM + 0.5), 'appendage');
  }

  // ======================================================================
  // Aft bulkhead
  // ======================================================================
  {
    const B = spec.aftBulkhead;
    addAnnulus('bulkhead', { rIn: 0, rOut: rAs, z: 0, facing: -1, uvScale: 1 / (2 * rAs), flipU: true });
    add('gold', torusArc(rAs + 0.012, 0.0, 0, TAU, 0.045, 10));
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8 + 0.2;
      addAll('gold', handrailArc(rAs, 0.16, a, a + 0.44, 0.09));
    }
    const ro = B.scrsOuterDiameter / 2, ri = B.scrsInnerDiameter / 2, t = 0.08;
    addAnnulus('darkGray', { rIn: ri, rOut: ro, z: -t, facing: -1 });
    addRing('darkGray', { r0: ro, r1: ro, z0: -t, z1: 0 });
    addRing('darkGray', { r0: ri, r1: ri, z0: -t, z1: 0, inward: true });
    for (let k = 0; k < 3; k++) {
      const a = (30 + k * 120) * DEG;
      const b = fb(0.12, 0.16, 0.06, 0, ro + 0.06, -0.03);
      b.rotateZ(-a);
      add('darkGray', b);
      const s = fb(0.05, ri - 0.1, 0.03, 0, (ri + 0.1) / 2, -0.045);
      s.rotateZ(-(a + 60 * DEG));
      add('anodized', s);
      const tg = fb(0.1, 0.2, 0.012, 0, 0.3, -0.066);
      tg.rotateZ(-(a + 60 * DEG));
      add('boxDark', tg);
    }
    add('darkGray', cylBetween(V(0, 0, 0), V(0, 0, -0.07), 0.11, 24));
    add('white', cylBetween(V(0, 0, -0.07), V(0, 0, -0.075), 0.05, 20));
    for (const p of [[20, 1.42], [70, 1.42], [200, 1.42], [250, 1.42]]) {
      const c = dir(p[0] * DEG, p[1]);
      const vd = annulus({ rIn: 0, rOut: B.ventDiameter / 2, z: -0.012, facing: -1, uvScale: 1 / B.ventDiameter });
      vd.translate(c.x, c.y, 0);
      add('vent', vd);
      const rim = torusArc(B.ventDiameter / 2, -0.014, 0, TAU, 0.016, 8);
      rim.translate(c.x, c.y, 0);
      add('anodized', rim);
    }
    const lc = dir(100 * DEG, 1.78);
    add('white', cylBetween(V(lc.x, lc.y, 0), V(lc.x, lc.y, -0.3), B.lgaDiameter / 2, 20));
    add('white', new THREE.SphereGeometry(B.lgaDiameter / 2, 20, 12).translate(lc.x, lc.y, -0.3));
    add('gold', cylBetween(V(lc.x, lc.y, 0), V(lc.x, lc.y, -0.04), B.lgaDiameter / 2 + 0.03, 20));
    for (const a of [300, 322]) {
      const c = dir(a * DEG, 1.55);
      const b = new THREE.BoxGeometry(0.26, 0.18, 0.12);
      b.rotateZ(-a * DEG);
      b.translate(c.x, c.y, -0.06);
      add('anodized', b);
      const cap = new THREE.BoxGeometry(0.14, 0.1, 0.04);
      cap.rotateZ(-a * DEG);
      cap.translate(c.x, c.y, -0.14);
      add('gold', cap);
    }
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6 + 0.3;
      addAll('gold', handrailBetween(dir(a - 0.14, 1.0, 0), dir(a + 0.14, 1.0, 0), V(0, 0, -1), 0.09));
    }
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4 + 0.9;
      addAll('gold', handrailBetween(dir(a - 0.07, 1.85, 0), dir(a + 0.07, 1.85, 0), V(0, 0, -1), 0.09));
    }
    for (const a of [140, 160, 180]) {
      const c = dir(a * DEG, 1.95);
      const b = new THREE.BoxGeometry(0.14, 0.1, 0.08);
      b.rotateZ(-a * DEG);
      b.translate(c.x, c.y, -0.04);
      add('boxDark', b);
    }
    label('Soft Capture Mechanism (SM4)', () => V(0, ro + 0.1, -0.1), 'detail');
    label('Rear low-gain antenna', () => V(lc.x, lc.y, -0.35), 'detail');
  }

  // ======================================================================
  // Labels and anchors
  // ======================================================================
  label('Light shield', () => dir(30 * DEG, rFs + 0.1, (zLs0 + zTop) / 2), 'hull');
  label('Forward shell', () => dir(60 * DEG, rFs + 0.1, (zFs0 + zLs0) / 2), 'hull');
  label('Equipment section', () => dir(20 * DEG, rEq + 0.1, (zEq0 + zEq1) / 2), 'hull');
  label('Aft shroud', () => dir(60 * DEG, rAs + 0.1, 1.2), 'hull');
  label('Aft bulkhead', () => dir(250 * DEG, 1.2, -0.05), 'hull');
  Object.assign(anchors, {
    aperture: V(0, 0, zTop), aft: V(0, 0, 0), primary: V(0, 0, zP), secondary: V(0, 0, zS), focus: V(0, 0, zFocus),
    eqAft: V(0, 0, zEq0), eqFwd: V(0, 0, zEq1), fsStart: V(0, 0, zFs0), lsStart: V(0, 0, zLs0),
    mastSA: V(rEq, 0, L.zMastSA), mastHGA: V(0, rEq, L.zMastHGA),
    rimPlusY: V(0, rFs, zTop), rimMinusY: V(0, -rFs, zTop), rimPlusX: V(rFs, 0, zTop),
    aftPlusY: V(0, rAs, 0), aftMinusY: V(0, -rAs, 0),
  });

  // ======================================================================
  // Finalise merged meshes
  // ======================================================================
  BM.buildAll(M, hull, MATERIAL_LABELS);
  BW.buildAll(M, wedge, MATERIAL_LABELS);

  // initial state
  const ap = panels.find((p) => p.id === 'apertureDoor');
  ap.set(spec.apertureDoor.open);
  const setArrayRotation = (deg) => { for (const w of wingGroups) w.rotation.x = deg * DEG; };
  const setGimbal = (a, b) => { for (const g of gimbals) { g.gA.rotation.y = a * DEG; g.gB.rotation.x = b * DEG; }; };
  setArrayRotation(spec.solarArrays.rotation);
  setGimbal(spec.hga.gimbalA, spec.hga.gimbalB);

  // The reflection pass doubles the draw calls, so the viewer switches it off
  // while the mirror cannot be seen (door closed, hull opaque, camera outside).
  const renderReflection = mirror.onBeforeRender;
  const setMirrorActive = (on) => { mirror.onBeforeRender = on ? renderReflection : () => {}; };

  function dispose() {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isReflector) o.dispose();
    });
  }

  /** Measured dimensions of the built geometry (for verification). */
  function measure() {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    hull.traverse((o) => {
      if (o.isMesh && !o.userData.panelId && o.parent !== wingGroups[0] && o.parent !== wingGroups[1]) box.expandByObject(o);
    });
    const wing = new THREE.Box3().setFromObject(wingGroups[0]);
    const cells = new THREE.Box3();
    wingGroups[0].traverse((o) => { if (o.isMesh && o.userData.arrayCell) cells.expandByObject(o); });
    const dish = new THREE.Box3().setFromObject(gimbals[0].gB);
    return {
      hullZMin: +box.min.z.toFixed(4), hullZMax: +box.max.z.toFixed(4),
      hullXMax: +box.max.x.toFixed(4), hullYMax: +box.max.y.toFixed(4),
      wingLength: +(wing.max.z - wing.min.z).toFixed(4),
      wingWidth: +(wing.max.x - wing.min.x).toFixed(4),
      wingInnerEdge: +wing.min.x.toFixed(4),
      cellLength: +(cells.max.z - cells.min.z).toFixed(4), cellWidth: +(cells.max.x - cells.min.x).toFixed(4),
      dishDiameter: +(dish.max.x - dish.min.x).toFixed(4),
    };
  }

  return {
    root, hull, appendages, wedge, wings: wingGroups, panels, labels, anchors, layout: L, mirror, setMirrorActive,
    setArrayRotation, setGimbal, setCutaway: (on) => { wedge.visible = !on; }, measure, dispose,
  };
}
