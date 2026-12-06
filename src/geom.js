/**
 * Small geometry toolkit used by the Hubble model builder.
 *
 * Azimuth convention: phi is measured from +Y toward +X, so a point on a
 * cylinder of radius r is (r sin phi, r cos phi, z). The telescope axis is Z.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const dir = (phi, r = 1, z = 0) => new THREE.Vector3(r * Math.sin(phi), r * Math.cos(phi), z);

/**
 * Indexed grid surface from a parametric function (a, b in 0..1) -> { p, n, uv }.
 * The triangle winding is chosen so that front faces agree with the supplied normals.
 */
export function gridSurface(nu, nv, fn) {
  const w = nu + 1;
  const count = w * (nv + 1);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let k = 0, q = 0;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const v = fn(i / nu, j / nv);
      pos[k] = v.p[0]; pos[k + 1] = v.p[1]; pos[k + 2] = v.p[2];
      nor[k] = v.n[0]; nor[k + 1] = v.n[1]; nor[k + 2] = v.n[2];
      uv[q] = v.uv[0]; uv[q + 1] = v.uv[1];
      k += 3; q += 2;
    }
  }
  // orientation test on a middle quad
  const i0 = Math.min(nu - 1, Math.floor(nu / 2));
  const j0 = Math.min(nv - 1, Math.floor(nv / 2));
  const a = j0 * w + i0, b = a + 1, c = a + w, e = c + 1;
  const facing = (p, q, r) => {
    const e1x = pos[q * 3] - pos[p * 3], e1y = pos[q * 3 + 1] - pos[p * 3 + 1], e1z = pos[q * 3 + 2] - pos[p * 3 + 2];
    const e2x = pos[r * 3] - pos[p * 3], e2y = pos[r * 3 + 1] - pos[p * 3 + 1], e2z = pos[r * 3 + 2] - pos[p * 3 + 2];
    return (e1y * e2z - e1z * e2y) * nor[p * 3] + (e1z * e2x - e1x * e2z) * nor[p * 3 + 1] + (e1x * e2y - e1y * e2x) * nor[p * 3 + 2];
  };
  // The first triangle can be degenerate (every vertex at the centre of a disc),
  // so fall back to the second triangle of the quad.
  let d = facing(a, b, c);
  if (Math.abs(d) < 1e-14) d = facing(b, e, c);
  const flip = d < 0;
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const A = j * w + i, B = A + 1, C = A + w, D = C + 1;
      if (!flip) idx.push(A, B, C, B, D, C);
      else idx.push(A, C, B, B, C, D);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Cylinder or cone arc between (r0, z0) and (r1, z1). */
export function arcSurface({ r0, r1, z0, z1, phi0 = 0, phi1 = TAU, segs, inward = false, uv = {} }) {
  const n = segs || Math.max(2, Math.ceil((Math.abs(phi1 - phi0) / TAU) * 144));
  const dr = r1 - r0, dz = z1 - z0;
  const len = Math.hypot(dr, dz) || 1;
  let nr = dz / len, nz = -dr / len;
  if (inward) { nr = -nr; nz = -nz; }
  const ku = uv.ku || 0, kv = uv.kv || 0, au = uv.au || 0, av = uv.av || 0;
  return gridSurface(n, 1, (a, b) => {
    const phi = phi0 + (phi1 - phi0) * a;
    const s = Math.sin(phi), c = Math.cos(phi);
    const r = r0 + (r1 - r0) * b;
    const z = z0 + (z1 - z0) * b;
    return { p: [r * s, r * c, z], n: [nr * s, nr * c, nz], uv: [phi * ku + au, z * kv + av] };
  });
}

/** Flat ring (or disc when rIn = 0) in the plane z = const. */
export function annulus({ rIn, rOut, z, phi0 = 0, phi1 = TAU, facing = 1, segs, uvScale = 0, flipU = false }) {
  const n = segs || Math.max(2, Math.ceil((Math.abs(phi1 - phi0) / TAU) * 144));
  return gridSurface(n, 1, (a, b) => {
    const phi = phi0 + (phi1 - phi0) * a;
    const s = Math.sin(phi), c = Math.cos(phi);
    const r = rIn + (rOut - rIn) * b;
    const x = r * s, y = r * c;
    // flipU keeps text readable on faces that are seen from -Z
    return { p: [x, y, z], n: [0, 0, facing], uv: uvScale ? [0.5 + (flipU ? -x : x) * uvScale, y * uvScale + 0.5] : [a, b] };
  });
}

/**
 * Elliptical (or circular) patch on a cylinder about Z, centred at (phiC, zC)
 * with half extents halfPhi (radians) and halfZ (metres). The square grid
 * (u, v in -1..1) is mapped onto the disc, so u0..u1 selects an angular slice
 * of the patch (used to split a patch at the cutaway wedge).
 */
export function discOnCylinder({ r, phiC, zC, halfPhi, halfZ, u0 = -1, u1 = 1, n = 12 }) {
  const nu = Math.max(2, Math.round((n * (u1 - u0)) / 2));
  return gridSurface(nu, n, (a, b) => {
    const u = u0 + (u1 - u0) * a, v = -1 + 2 * b;
    const x = u * Math.sqrt(1 - (v * v) / 2), y = v * Math.sqrt(1 - (u * u) / 2);
    const phi = phiC + x * halfPhi;
    const s = Math.sin(phi), c = Math.cos(phi);
    return { p: [r * s, r * c, zC + y * halfZ], n: [s, c, 0], uv: [(x * halfPhi * r) / 0.5, (zC + y * halfZ) / 0.5] };
  });
}

/** Paraboloid z = zVertex + facing * r^2 / (4 f), concave side toward facing * Z. */
export function paraboloid({ rIn = 0, rOut, zVertex, f, facing = 1, rings = 10, segs = 96 }) {
  return gridSurface(segs, rings, (a, b) => {
    const phi = a * TAU;
    const r = rIn + (rOut - rIn) * b;
    const s = Math.sin(phi), c = Math.cos(phi);
    const slope = r / (2 * f);
    const l = Math.hypot(slope, 1);
    return {
      p: [r * s, r * c, zVertex + (facing * r * r) / (4 * f)],
      n: [(-facing * slope * s) / l, (-facing * slope * c) / l, facing / l],
      uv: [a, b],
    };
  });
}

/** Flat-shaded geometry from a list of quads { pts: [p0..p3], n: [x,y,z] }. */
export function facesGeometry(faces) {
  const pos = [], nor = [], uv = [];
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  for (const f of faces) {
    const [p0, p1, p2, p3] = f.pts;
    const c = cross(sub(p1, p0), sub(p2, p0));
    const fwd = dot(c, f.n) >= 0;
    const order = fwd ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const uvs = f.uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const k of order) {
      const p = f.pts[k];
      pos.push(p[0], p[1], p[2]);
      nor.push(f.n[0], f.n[1], f.n[2]);
      uv.push(uvs[k][0], uvs[k][1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Curved slab that follows a cylinder of radius R about the Z axis, used for the
 * science-instrument doors on the aft shroud. The outer skin is at R, the inner
 * skin at R - thickness, spanning azimuth -half..half and z0..z1.
 * yOffset shifts the cylinder axis (the hinge frame puts the axis at y = -R).
 */
export function curvedSlab({ R, half, z0, z1, thickness, yOffset = 0, segs = 12 }) {
  const Ri = R - thickness;
  const zl = Math.min(z0, z1), zh = Math.max(z0, z1);
  const P = (r, a, z) => [r * Math.sin(a), r * Math.cos(a) + yOffset, z];
  const faces = [];
  for (let k = 0; k < segs; k++) {
    const a0 = -half + (2 * half * k) / segs, a1 = -half + (2 * half * (k + 1)) / segs;
    const am = (a0 + a1) / 2;
    const n = [Math.sin(am), Math.cos(am), 0];
    const u0 = a0 * R, u1 = a1 * R;
    faces.push({ pts: [P(R, a0, zl), P(R, a1, zl), P(R, a1, zh), P(R, a0, zh)], n, uv: [[u0, zl], [u1, zl], [u1, zh], [u0, zh]] });
    faces.push({ pts: [P(Ri, a0, zl), P(Ri, a1, zl), P(Ri, a1, zh), P(Ri, a0, zh)], n: [-n[0], -n[1], 0], uv: [[u0, zl], [u1, zl], [u1, zh], [u0, zh]] });
    faces.push({ pts: [P(R, a0, zl), P(R, a1, zl), P(Ri, a1, zl), P(Ri, a0, zl)], n: [0, 0, -1] });
    faces.push({ pts: [P(R, a0, zh), P(R, a1, zh), P(Ri, a1, zh), P(Ri, a0, zh)], n: [0, 0, 1] });
  }
  for (const s of [-1, 1]) {
    const a = s * half;
    faces.push({ pts: [P(R, a, zl), P(R, a, zh), P(Ri, a, zh), P(Ri, a, zl)], n: [s * Math.cos(a), -s * Math.sin(a), 0] });
  }
  return facesGeometry(faces);
}

/** Flat quad in the (r, z) plane at azimuth phi; sign = +1 faces the +phi direction. */
export function radialFace({ r0, r1, z0, z1, phi, sign = 1 }) {
  const s = Math.sin(phi), c = Math.cos(phi);
  const P = (r, z) => [r * s, r * c, z];
  return facesGeometry([{ pts: [P(r0, z0), P(r1, z0), P(r1, z1), P(r0, z1)], n: [sign * c, -sign * s, 0] }]);
}

/**
 * Trapezoidal prism for one equipment-section bay, in the bay frame:
 * x tangential, y radial (outward), z axial.
 */
export function wedgeBox({ rOut, rIn, hwOut, hwIn, z0, z1, zIn0, zIn1, skip = [] }) {
  const A = [-hwOut, rOut, z0], B = [hwOut, rOut, z0], C = [hwOut, rOut, z1], D = [-hwOut, rOut, z1];
  const E = [-hwIn, rIn, zIn0], F = [hwIn, rIn, zIn0], G = [hwIn, rIn, zIn1], H = [-hwIn, rIn, zIn1];
  const faces = [];
  const sl = Math.hypot(rOut - rIn, (z1 - z0 - (zIn1 - zIn0)) / 2);
  const ny = (rOut - rIn) / sl, nz = ((z1 - z0 - (zIn1 - zIn0)) / 2) / sl;
  const add = (name, pts, n) => { if (!skip.includes(name)) faces.push({ pts, n }); };
  add('outer', [A, B, C, D], [0, 1, 0]);
  add('inner', [E, F, G, H], [0, -1, 0]);
  add('sideL', [A, D, H, E], [-1, 0, 0]);
  add('sideR', [B, C, G, F], [1, 0, 0]);
  add('fwd', [D, C, G, H], [0, ny, nz]);
  add('aft', [A, B, F, E], [0, ny, -nz]);
  return facesGeometry(faces);
}

/** Cylinder between two points. */
export function cylBetween(a, b, r, radial = 10, rTop = r) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(rTop, r, len, radial, 1, false);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

/** Short cylinder (disc) centred at c with its axis along n. */
export function discAt(c, n, radius, thickness, radial = 24) {
  const nn = n.clone().normalize().multiplyScalar(thickness / 2);
  return cylBetween(c.clone().sub(nn), c.clone().add(nn), radius, radial);
}

/** Torus arc lying in the plane z = const, spanning azimuth phi0..phi1. */
export function torusArc(radius, z, phi0, phi1, tube, radial = 8) {
  const arc = phi1 - phi0;
  const g = new THREE.TorusGeometry(radius, tube, radial, Math.max(4, Math.ceil((arc / TAU) * 96)), arc);
  g.rotateZ(Math.PI / 2 - phi1);
  g.translate(0, 0, z);
  return g;
}

/** U-shaped handrail between two surface points a, b with surface normal n. */
export function handrailBetween(a, b, n, height = 0.08, tube = 0.013) {
  const a2 = a.clone().addScaledVector(n, height);
  const b2 = b.clone().addScaledVector(n, height);
  return [cylBetween(a, a2, tube, 8), cylBetween(b, b2, tube, 8), cylBetween(a2, b2, tube, 8)];
}

export function handrailAxial(radius, phi, z0, z1, height = 0.08, tube = 0.013) {
  const n = dir(phi);
  return handrailBetween(dir(phi, radius, z0), dir(phi, radius, z1), n, height, tube);
}

export function handrailArc(radius, z, phi0, phi1, height = 0.08, tube = 0.013) {
  const out = [torusArc(radius + height, z, phi0, phi1, tube)];
  const arcLen = (phi1 - phi0) * radius;
  const steps = Math.max(1, Math.round(arcLen / 0.5));
  for (let i = 0; i <= steps; i++) {
    const phi = phi0 + ((phi1 - phi0) * i) / steps;
    out.push(cylBetween(dir(phi, radius - 0.01, z), dir(phi, radius + height, z), tube, 8));
  }
  return out;
}

export function scaleUV(g, su, sv) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return g;
}

/** Scale the UVs of one face (0..5 = +x, -x, +y, -y, +z, -z) of a 1-segment BoxGeometry. */
export function scaleBoxFaceUV(g, face, su, sv) {
  const uv = g.attributes.uv;
  for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return g;
}

export function flipGeometry(g) {
  const idx = g.index;
  if (idx) {
    const a = idx.array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    idx.needsUpdate = true;
  }
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  n.needsUpdate = true;
  return g;
}

/** Collects many small geometries per material and merges them into one mesh each. */
export class Batcher {
  constructor() { this.bins = new Map(); }

  add(key, geom, matrix) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (matrix) g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!this.bins.has(key)) this.bins.set(key, []);
    this.bins.get(key).push(g);
    return g;
  }

  build(key, material, parent, label) {
    const list = this.bins.get(key);
    if (!list || !list.length) return null;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    this.bins.delete(key);
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (label) mesh.userData.label = label;
    parent.add(mesh);
    return mesh;
  }

  buildAll(materials, parent, labels = {}) {
    for (const key of [...this.bins.keys()]) this.build(key, materials[key], parent, labels[key]);
  }
}
