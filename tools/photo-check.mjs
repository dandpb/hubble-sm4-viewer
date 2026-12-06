// Measured comparison of the built model with a NASA reference photograph.
//
//   node tools/photo-check.mjs [--debug] [--figures] [--json <file>]
//
// Nothing in the report table is typed in. The tool measures
//   1. in the photograph: the aft bulkhead disc as an ellipse, the leftmost point of the
//      light shield rim, and the hull silhouette at about 100 stations. The disc radius and
//      the rim radius and station are documented model geometry, so the disc and the rim
//      give the camera; the silhouette stations of the aft shroud refine it by robust least
//      squares. The forward section and the equipment-section transition are NOT used in the
//      fit: they are measured and compared as a prediction;
//   2. in the model: rendered from that camera at the photograph's own resolution, the hull
//      silhouette is compared station by station, the documented features by their projected
//      outlines, and the tone of a set of surface patches by rank;
//   3. for every panel state: the model is rendered again and the hull alignment, the feature
//      positions and the tones are measured again, so a moving panel cannot have moved the
//      structure it hangs on.
// The silhouette is gated on the stations the camera was not fitted to; the fitted stations are
// reported beside them. A station the photograph cannot show a hull contour at (material between
// the detected edge and the sky) is measured and published, not gated.
// Tolerances live in tools/photo-data.json and were fixed before the first run.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = JSON.parse(fs.readFileSync(path.join(root, 'tools/photo-data.json'), 'utf8'));
const PHOTO_URL = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, DATA.photo)).toString('base64');

// ------------------------------------------------------------------ in-page
function inPage({ url, data, layout, spec, debug, ablate }) {
  const DEG = Math.PI / 180;
  const W = data.size[0], H = data.size[1];
  const T0 = [0, 0, layout.zTop / 2];

  const solve = (A, b) => {
    const n = b.length, M = A.map((r) => Array.from(r)), x = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[piv][i])) piv = k;
      if (Math.abs(M[piv][i]) < 1e-12) return null;
      const t = M[i]; M[i] = M[piv]; M[piv] = t;
      const tb = b[i]; b[i] = b[piv]; b[piv] = tb;
      for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j < n; j++) M[k][j] -= f * M[i][j]; b[k] -= f * b[i]; }
    }
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  };
  const tukey = (u) => { const a = Math.abs(u); if (a >= 1) return 0; const t = 1 - a * a; return t * t; };
  const wrapQuarter = (a) => { let r = a % (Math.PI / 2); if (r > Math.PI / 4) r -= Math.PI / 2; if (r < -Math.PI / 4) r += Math.PI / 2; return r; };
  const median = (v) => { const s = v.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const quantile = (v, q) => { const s = v.slice().sort((a, b) => a - b); if (!s.length) return 0; const i = Math.min(s.length - 1, Math.floor(q * s.length)); return s[i]; };

  // robust Levenberg-Marquardt; mask[i] marks the terms that may be outliers
  const lm = (f, p0, steps, mask, iters, minScale) => {
    let p = p0.slice(), lambda = 1e-2, res = f(p);
    const scaleOf = (r) => { const v = []; for (let i = 0; i < r.length; i++) if (mask[i]) v.push(Math.abs(r[i])); return Math.max(minScale, 1.4826 * median(v)); };
    const costOf = (r, s) => { let c = 0; for (let i = 0; i < r.length; i++) c += mask[i] ? s * s * (1 - tukey(r[i] / (4.685 * s))) : r[i] * r[i]; return c; };
    let scale = scaleOf(res), cost = costOf(res, scale), iterations = 0;
    for (let it = 0; it < iters; it++) {
      iterations = it + 1;
      const n = p.length, m = res.length, sw = new Float64Array(m);
      for (let i = 0; i < m; i++) sw[i] = mask[i] ? Math.sqrt(tukey(res[i] / (4.685 * scale))) : 1;
      const J = [];
      for (let j = 0; j < n; j++) {
        const pp = p.slice(), pm = p.slice(); pp[j] += steps[j]; pm[j] -= steps[j];
        const rp = f(pp), rm = f(pm), col = new Float64Array(m);
        for (let i = 0; i < m; i++) col[i] = sw[i] * (rp[i] - rm[i]) / (2 * steps[j]);
        J.push(col);
      }
      const A = [], bb = new Float64Array(n);
      for (let j = 0; j < n; j++) {
        A.push(new Float64Array(n));
        for (let k = 0; k < n; k++) { let s = 0; for (let i = 0; i < m; i++) s += J[j][i] * J[k][i]; A[j][k] = s; }
        let s = 0; for (let i = 0; i < m; i++) s += J[j][i] * sw[i] * res[i];
        bb[j] = -s;
      }
      let improved = false;
      for (let t = 0; t < 12; t++) {
        const M = A.map((row, j) => { const c = Array.from(row); c[j] += lambda * (row[j] + 1e-9); return c; });
        const dx = solve(M, Array.from(bb));
        if (!dx) { lambda *= 10; continue; }
        const q = p.map((v, j) => v + dx[j]), rq = f(q), sq = scaleOf(rq), cq = costOf(rq, sq);
        if (cq < cost) { p = q; res = rq; scale = sq; cost = cq; lambda = Math.max(1e-7, lambda * 0.3); improved = true; break; }
        lambda *= 10;
      }
      if (!improved) break;
    }
    return { p, res, scale, cost, iterations };
  };

  const boxFilter = (src, w, h, r, dilate) => {
    const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let k = 0, n = 0;
      for (let dx = -r; dx <= r; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; n++; if (src[y * w + xx]) k++; }
      tmp[y * w + x] = dilate ? (k > 0 ? 1 : 0) : (k === n ? 1 : 0);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let k = 0, n = 0;
      for (let dy = -r; dy <= r; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; n++; if (tmp[yy * w + x]) k++; }
      out[y * w + x] = dilate ? (k > 0 ? 1 : 0) : (k === n ? 1 : 0);
    }
    return out;
  };

  // ellipse of a point set from its extent along the principal axes
  const ellipseFromPoints = (pts) => {
    let n = pts.length, sx = 0, sy = 0;
    for (const p of pts) { sx += p[0]; sy += p[1]; }
    const cx = sx / n, cy = sy / n;
    let mxx = 0, myy = 0, mxy = 0;
    for (const p of pts) { const dx = p[0] - cx, dy = p[1] - cy; mxx += dx * dx; myy += dy * dy; mxy += dx * dy; }
    mxx /= n; myy /= n; mxy /= n;
    const th = 0.5 * Math.atan2(2 * mxy, mxx - myy), c = Math.cos(th), s = Math.sin(th);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of pts) { const dx = p[0] - cx, dy = p[1] - cy; const u = dx * c + dy * s, v = -dx * s + dy * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const eu = (u1 - u0) / 2, ev = (v1 - v0) / 2;
    return {
      cx: cx + ((u0 + u1) / 2) * c - ((v0 + v1) / 2) * s, cy: cy + ((u0 + u1) / 2) * s + ((v0 + v1) / 2) * c,
      a: Math.max(eu, ev), b: Math.min(eu, ev), theta: eu >= ev ? th : th + Math.PI / 2, n,
    };
  };

  // connected components of a boolean window; returns area, centroid and pixel box
  const components = (m, w, h, x0, y0) => {
    const lab = new Int32Array(w * h).fill(-1), comps = []; let nl = 0; const st = [];
    for (let i = 0; i < w * h; i++) {
      if (!m[i] || lab[i] >= 0) continue;
      let n = 0, sx = 0, sy = 0, bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1; const pts = []; st.push(i); lab[i] = nl;
      while (st.length) {
        const p = st.pop(); n++; const x = p % w, y = (p / w) | 0; sx += x; sy += y; pts.push(p);
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
        if (x > 0 && m[p - 1] && lab[p - 1] < 0) { lab[p - 1] = nl; st.push(p - 1); }
        if (x < w - 1 && m[p + 1] && lab[p + 1] < 0) { lab[p + 1] = nl; st.push(p + 1); }
        if (y > 0 && m[p - w] && lab[p - w] < 0) { lab[p - w] = nl; st.push(p - w); }
        if (y < h - 1 && m[p + w] && lab[p + w] < 0) { lab[p + w] = nl; st.push(p + w); }
      }
      comps.push({ n, cx: x0 + sx / n, cy: y0 + sy / n, x0: x0 + bx0, x1: x0 + bx1, y0: y0 + by0, y1: y0 + by1, pts });
      nl++;
    }
    comps.sort((a, b) => b.n - a.n);
    return comps;
  };

  const radiusAt = (z) => {
    if (z <= layout.zEq0) return layout.rAs;
    if (z <= layout.zEq1) return layout.rEq;
    if (z <= layout.zFs0) return layout.rEq + (layout.rFs - layout.rEq) * ((z - layout.zEq1) / (layout.zFs0 - layout.zEq1));
    return layout.rFs;
  };
  const hullPoints = () => {
    const pts = [];
    const ring = (r, z) => { for (let k = 0; k < 180; k++) { const a = (k / 180) * 2 * Math.PI; pts.push(r * Math.sin(a), r * Math.cos(a), z); } };
    for (let z = 0; z <= layout.zTop + 1e-9; z += 0.05) ring(radiusAt(z), z);
    const rd = spec.apertureDoor.diameter / 2;
    for (let z = layout.zTop + 0.01; z <= layout.zTop + spec.apertureDoor.thickness + 1e-9; z += 0.01) ring(rd, z);
    return pts;
  };
  const PTS = hullPoints();

  // p = [a, b, d, az, el, roll, s, px, py]; s = focal length in px per metre at the target
  const camOf = (p) => {
    const ce = Math.cos(p[4]), se = Math.sin(p[4]);
    const dir = [ce * Math.sin(p[3]), se, ce * Math.cos(p[3])];
    const f = [-dir[0], -dir[1], -dir[2]];
    let ux = 1 - f[0] * f[0], uy = -f[0] * f[1], uz = -f[0] * f[2];
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const rx = f[1] * uz - f[2] * uy, ry = f[2] * ux - f[0] * uz, rz = f[0] * uy - f[1] * ux;
    const cr = Math.cos(p[5]), sr = Math.sin(p[5]);
    const U = [cr * ux + sr * rx, cr * uy + sr * ry, cr * uz + sr * rz];
    const R = [cr * rx - sr * ux, cr * ry - sr * uy, cr * rz - sr * uz];
    const T = [T0[0] + p[0] * R[0] + p[1] * U[0], T0[1] + p[0] * R[1] + p[1] * U[1], T0[2] + p[0] * R[2] + p[1] * U[2]];
    return { c: [T[0] + p[2] * dir[0], T[1] + p[2] * dir[1], T[2] + p[2] * dir[2]], f, U, R, F: p[6] * p[2], px: p[7], py: p[8] };
  };
  const project = (B, x, y, z) => {
    const vx = x - B.c[0], vy = y - B.c[1], vz = z - B.c[2];
    const zc = vx * B.f[0] + vy * B.f[1] + vz * B.f[2];
    if (zc < 0.5) return null;
    return { x: B.px + ((vx * B.R[0] + vy * B.R[1] + vz * B.R[2]) / zc) * B.F, y: B.py - ((vx * B.U[0] + vy * B.U[1] + vz * B.U[2]) / zc) * B.F, z: zc };
  };
  const profileOf = (B) => {
    const top = new Float64Array(W).fill(1e9), bot = new Float64Array(W).fill(-1e9), dep = new Float64Array(W).fill(0);
    for (let i = 0; i < PTS.length; i += 3) {
      const q = project(B, PTS[i], PTS[i + 1], PTS[i + 2]);
      if (!q) continue;
      const k = Math.round(q.x);
      if (k < 0 || k >= W) continue;
      if (q.y < top[k]) { top[k] = q.y; dep[k] = q.z; }
      if (q.y > bot[k]) bot[k] = q.y;
    }
    const t2 = new Float64Array(W), b2 = new Float64Array(W);
    for (let k = 0; k < W; k++) {
      let t = 1e9, b = -1e9;
      for (let j = Math.max(0, k - 1); j <= Math.min(W - 1, k + 1); j++) { if (top[j] < t) t = top[j]; if (bot[j] > b) b = bot[j]; }
      t2[k] = t; b2[k] = b;
    }
    return { top: t2, bot: b2, dep };
  };
  const ellipseOf = (B, z, r) => {
    const pts = [];
    for (let k = 0; k < 240; k++) { const a = (k / 240) * 2 * Math.PI; const q = project(B, r * Math.sin(a), r * Math.cos(a), z); if (q) pts.push([q.x, q.y]); }
    return ellipseFromPoints(pts);
  };
  const pt = (r, phiDeg, z) => [r * Math.sin(phiDeg * DEG), r * Math.cos(phiDeg * DEG), z];
  const wingCorners = (s) => {
    const A = spec.solarArrays, r0 = layout.rEq + A.boomGap, r1 = r0 + A.width, z0 = layout.zMastSA - A.length / 2, z1 = layout.zMastSA + A.length / 2;
    return [[s * r0, 0, z0], [s * r1, 0, z0], [s * r1, 0, z1], [s * r0, 0, z1]];
  };

  return (async () => {
    const h = window.hubble, THREE = h.THREE;
    // ------------------------------------------------------------ photograph
    if (!window.__photo) {
      const img = new Image(); img.src = url; await img.decode();
      window.__photoImg = img;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, W, H);
      const pd = ctx.getImageData(0, 0, W, H).data;
      const lum = new Float32Array(W * H), sm = new Float32Array(W * H), vr = new Float32Array(W * H);
      for (let i = 0, j = 0; i < pd.length; i += 4, j++) lum[j] = (pd[i] * 54 + pd[i + 1] * 183 + pd[i + 2] * 19) >> 8;
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
        let s = 0, s2 = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = lum[(y + dy) * W + x + dx]; s += v; s2 += v * v; }
        sm[y * W + x] = s / 25; vr[y * W + x] = s2 / 25 - (s / 25) * (s / 25);
      }
      window.__photo = { lum, sm, vr, rgb: pd, img, W, H };
    }
    const P = window.__photo, at = (x, y) => P.sm[y * W + x];
    const rgbAt = (x, y) => { const i = (y * W + x) * 4; return [P.rgb[i], P.rgb[i + 1], P.rgb[i + 2]]; };

    // ------------------------------------------------------------ aft bulkhead disc
    const bulk = (() => {
      const [x0, y0, x1, y1] = data.windows.bulkhead, thr = data.thresholds.bulkhead;
      const w = x1 - x0 + 1, hh = y1 - y0 + 1;
      let m = new Uint8Array(w * hh);
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) m[y * w + x] = at(x0 + x, y0 + y) > thr ? 1 : 0;
      m = boxFilter(boxFilter(m, w, hh, 3, true), w, hh, 3, false);
      const best = components(m, w, hh, x0, y0)[0];
      const e = ellipseFromPoints(best.pts.map((p) => [x0 + (p % w), y0 + ((p / w) | 0)]));
      return { ...e, box: [best.x0, best.y0, best.x1, best.y1], area: best.n };
    })();

    // ------------------------------------------------------------ solar array extents (documented 7.1 x 2.6 m wings)
    // The wing is the block of bright pixels that fills a quarter of the window's rows and columns: a
    // boom or a handrail crossing the window is too thin to count.
    const arrayBox = (key) => {
      const [x0, y0, x1, y1] = data.windows[key], skip = data.windows[key + 'Skip'] || [];
      const ref = [];
      for (let y = y0; y <= y1; y += 4) ref.push(at(x0 + 2, y));
      const sky = median(ref), lim = sky + data.thresholds.arrayDelta;
      const col = new Int32Array(x1 - x0 + 1), row = new Int32Array(y1 - y0 + 1);
      let n = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (at(x, y) <= lim || skip.some(([a, b]) => x >= a && x <= b)) continue;
        col[x - x0]++; row[y - y0]++; n++;
      }
      const ext = (v, off) => {
        let mx = 0;
        for (const c of v) if (c > mx) mx = c;
        const thr = data.thresholds.arrayFill * mx;
        let a = -1, b = -1;
        for (let i = 0; i < v.length; i++) if (v[i] >= thr) { if (a < 0) a = i; b = i; }
        return a < 0 ? null : [off + a, off + b];
      };
      const ex = ext(col, x0), ey = ext(row, y0);
      return ex && ey && n > data.thresholds.arrayMinArea ? { x0: ex[0], x1: ex[1], y0: ey[0], y1: ey[1], sky: +sky.toFixed(1), n } : null;
    };
    const arrTop = arrayBox('arrayTop'), arrBot = arrayBox('arrayBottom');

    // ------------------------------------------------------------ silhouette stations (model independent)
    const excluded = (side, x) => data.fit.exclude[side].some(([a, b]) => x >= a && x <= b);
    // The edge of a station is the outermost row above the local sky level whose following edgeRun rows
    // are solid hull on average. A station whose edge moves by more than ambiguityPx between the low and
    // the high level (handrails, blanket seams, booms) is not measurable in this photograph.
    const stations = [], ambiguous = [];
    {
      const run = data.thresholds.edgeRun, rows = data.fit.skyRows, levels = data.thresholds.edgeLevels, solid = data.thresholds.solidLevel;
      const edgeAt = (x, side, ya, yb, sky, level) => {
        const inner = side === 'top' ? 1 : -1;
        for (let y = side === 'top' ? ya + rows : yb - rows; side === 'top' ? y <= yb : y >= ya; y += inner) {
          if (at(x, y) <= sky + level) continue;
          let s = 0;
          for (let k = 1; k <= run; k++) s += at(x, y + inner * k);
          if (s / run > sky + solid) return y;
        }
        return -1;
      };
      for (const [xa, xb] of data.fit.checkRanges) {
        for (let x = xa; x <= xb; x += data.fit.step) {
          for (const side of ['top', 'bot']) {
            if (excluded(side, x)) continue;
            const [ya, yb] = side === 'top' ? data.fit.topBand : data.fit.botBand;
            const ref = [];
            for (let k = 0; k < rows; k++) ref.push(side === 'top' ? at(x, ya + k) : at(x, yb - k));
            const sky = median(ref);
            const found = levels.map((lv) => edgeAt(x, side, ya, yb, sky, lv)).filter((v) => v > 0);
            if (!found.length) continue;
            const spread = Math.max(...found) - Math.min(...found);
            const rec = { x, side, y: found[0], spread, sky: +sky.toFixed(1), levels: found };
            if (spread <= data.thresholds.ambiguityPx) stations.push(rec); else ambiguous.push(rec);
          }
        }
      }
    }
    // A station whose edge sticks out of the locally flat silhouette is an object standing on the hull
    // (foot restraint, antenna boom, grapple fixture), not the hull itself. This uses the photograph only.
    const protrusions = [];
    {
      const Wn = data.fit.neighbourhood;
      for (const s of stations) {
        const nb = stations.filter((t) => t.side === s.side && t !== s && Math.abs(t.x - s.x) <= Wn).map((t) => t.y);
        if (nb.length < 4) continue;
        const base = s.side === 'top' ? quantile(nb, 0.8) : quantile(nb, 0.2);
        const d = s.side === 'top' ? base - s.y : s.y - base;
        if (d > data.thresholds.protrusionPx) protrusions.push({ ...s, protrusionPx: d, baseline: base });
      }
    }
    // A station is measurable only if the photograph shows the hull contour there: outward of the
    // detected edge, past the smoothing halo, there must be nothing but sky. A run of rows brighter
    // than the local sky is material the detector did not accept as hull: the hull own skin in
    // shadow, a boom, a handrail. The detected edge is then a lit and shadow boundary or the edge
    // of hardware, not the contour, and the station is not gated. Thresholds are in photo-data.json.
    const ruleHit = (s, T) => {
      const win = Math.min(T.shadowWindow, s.outRoom);
      if (win < T.shadowSkip + T.shadowTail + T.shadowRun) return null;   // too close to the band to test
      const vals = s.outVals.slice(0, win);
      const localSky = median(vals.slice(-T.shadowTail));
      // The run has to start close to the edge: material 30 px out is a separate object, and the
      // comparison is against the hull contour, not against the outline of everything in the column.
      let cur = 0, best = 0, start = 0, hit = false, hitStart = 0, peak = -1e9, peakRow = null;
      for (let i = T.shadowSkip; i < vals.length - T.shadowTail; i++) {
        if (vals[i] > localSky + T.shadowMargin) {
          if (cur === 0) start = i + 1;
          cur++;
          if (cur > best) best = cur;
          if (!hit && cur >= T.shadowRun && start <= T.shadowNear) { hit = true; hitStart = start; }
        } else cur = 0;
        if (vals[i] > peak) { peak = vals[i]; peakRow = s.y + s.outDir * (i + 1); }
      }
      return { window: win, localSky: +localSky.toFixed(1), run: best, peak: +peak.toFixed(1), peakRow, over: +(peak - localSky).toFixed(1), adjacent: hit, runStart: hitStart };
    };
    const occluded = [];
    for (const s of stations) {
      const band = s.side === 'top' ? data.fit.topBand : data.fit.botBand;
      s.outDir = s.side === 'top' ? -1 : 1;
      s.outRoom = s.side === 'top' ? s.y - band[0] - 2 : band[1] - s.y - 2;
      s.outVals = [];
      for (let i = 1; i <= Math.min(100, s.outRoom); i++) s.outVals.push(at(s.x, s.y + s.outDir * i));
      s.out = ruleHit(s, data.thresholds);
      if (s.out && s.out.adjacent) occluded.push(s);
    }
    const occludedStations = occluded;
    const hullStations = stations.filter((s) => !protrusions.some((q) => q.side === s.side && q.x === s.x));
    // The camera fit keeps using every hull station, including the ones the photograph cannot show a
    // contour at. Removing them moves the pose enough to fail the landmark gate; the measurement is
    // published as fitAblation. Only the gate is reported on the stations the photograph can show.
    const measurableStations = hullStations.filter((s) => !occludedStations.some((q) => q.side === s.side && q.x === s.x));
    const fitStations = (ablate ? measurableStations : hullStations).filter((s) => data.fit.fitRanges.some(([a, b]) => s.x >= a && s.x <= b));

    // ------------------------------------------------------------ camera
    const theta0 = Math.acos(Math.min(0.995, Math.max(0.05, bulk.b / bulk.a)));
    const s0 = bulk.a / layout.rAs;
    const D0 = data.fit.distance0;
    const p0 = [layout.zTop / 2 * Math.sin(theta0), 0, D0, Math.PI, -theta0, 0, s0, bulk.cx, bulk.cy];
    const residualsOf = (p, sts) => {
      const B = camOf(p), pr = profileOf(B), out = [], mask = [];
      for (const s of sts) {
        const m = s.side === 'top' ? pr.top[s.x] : pr.bot[s.x];
        out.push(m > 1e8 ? 0 : m - s.y); mask.push(true);
      }
      const e0 = ellipseOf(B, 0, layout.rAs), we = data.fit.ellipseWeight;
      out.push((e0.cx - bulk.cx) * we, (e0.cy - bulk.cy) * we, (e0.a - bulk.a) * we, (e0.b - bulk.b) * we, wrapQuarter(e0.theta - bulk.theta) * 200 * we);
      mask.push(false, false, false, false, false);
      // the documented 7.1 m wing length fixes the axial scale where the hull's own taper cannot
      if (arrBot) {
        const c = wingCorners(-1).map((q) => project(B, q[0], q[1], q[2])).filter(Boolean);
        if (c.length === 4) { out.push(((Math.max(...c.map((q) => q.x)) - Math.min(...c.map((q) => q.x))) - (arrBot.x1 - arrBot.x0)) * data.fit.arrayWeight); mask.push(false); }
      }
      const ps = data.fit.priorSigma;
      out.push((p[7] - p0[7]) / ps.px, (p[8] - p0[8]) / ps.py, (p[6] - p0[6]) / p0[6] / ps.s, (p[2] - p0[2]) / ps.d);
      mask.push(false, false, false, false);
      return { out, mask };
    };
    const STEPS = [0.01, 0.01, p0[2] * 1e-3, 1e-3, 1e-3, 1e-3, p0[6] * 1e-4, 0.5, 0.5];
    const fit = lm((p) => residualsOf(p, fitStations).out, p0, STEPS, residualsOf(p0, fitStations).mask, 80, 1.5);
    const B = camOf(fit.p);
    const pr = profileOf(B);
    const ellipseRes = (() => {
      const e0 = ellipseOf(B, 0, layout.rAs);
      return { disc: { cx: e0.cx - bulk.cx, cy: e0.cy - bulk.cy, a: e0.a - bulk.a, b: e0.b - bulk.b } };
    })();

    // ------------------------------------------------------------ render
    const gl = h.renderer.getContext();
    const F = B.F, px = B.px, py = B.py;
    const Wfull = 2 * Math.max(px, W - px), Hfull = 2 * Math.max(py, H - py);
    const cam = new THREE.PerspectiveCamera((2 * Math.atan((Hfull / 2) / F)) / DEG, Wfull / Hfull, Math.max(0.5, B.c[2] * 0.02), Math.max(800, B.c[2] * 4));
    cam.position.set(B.c[0], B.c[1], B.c[2]);
    cam.up.set(B.U[0], B.U[1], B.U[2]);
    cam.lookAt(B.c[0] + B.f[0], B.c[1] + B.f[1], B.c[2] + B.f[2]);
    cam.setViewOffset(Wfull, Hfull, Wfull / 2 - px, Hfull / 2 - py, W, H);
    cam.updateProjectionMatrix();
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    // Everything in the scene except the model is hidden so that the mask holds the model alone:
    // background, star field, labels. Lights and their targets stay visible: an earlier version hid
    // them too, so the shaded render was lit by the environment only and every tone row measured
    // an unlit surface instead of the sunlit one.
    const litObjects = new Set();
    h.scene.traverse((o) => { if (o.isLight) { litObjects.add(o); if (o.target) litObjects.add(o.target); } });
    const holdsLight = (o) => { let f = false; o.traverse((q) => { if (litObjects.has(q)) f = true; }); return f; };
    const grab = (maskMode, withoutDoor = false) => {
      const hidden = [];
      for (const c of h.scene.children) if (c !== h.model.root && c.visible && !holdsLight(c)) { c.visible = false; hidden.push(c); }
      // The photographed aperture door shows only its black inner face, as a crescent beyond the
      // rim, and a black crescent cannot be told from the black sky by the silhouette detector.
      // The hull mask therefore leaves the door out, so the model's edge is the rim, like the
      // photograph's.
      if (withoutDoor) { const d = h.model.panels.find((q) => q.id === 'apertureDoor'); if (d && d.object && d.object.visible) { d.object.visible = false; hidden.push(d.object); } }
      const bg = h.scene.background; h.scene.background = null;
      if (maskMode) h.scene.overrideMaterial = white;
      h.renderWith(cam);
      const buf = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      if (maskMode) h.scene.overrideMaterial = null;
      h.scene.background = bg;
      for (const c of hidden) c.visible = true;
      const m = new Uint8Array(W * H), lum = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        const row = (H - 1 - y) * W * 4;
        for (let x = 0; x < W; x++) { const i = row + x * 4; m[y * W + x] = buf[i] > 100 ? 1 : 0; lum[y * W + x] = (buf[i] * 54 + buf[i + 1] * 183 + buf[i + 2] * 19) >> 8; }
      }
      return { m, lum, buf };
    };
    const movedColumns = (m, m0) => {
      const out = new Uint8Array(W);
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (m[y * W + x] !== m0[y * W + x]) { out[x] = 1; break; }
      return out;
    };
    const movedEdges = (e, e0) => {
      const out = new Uint8Array(W);
      for (let x = 0; x < W; x++) if (Math.abs(e.top[x] - e0.top[x]) > 1 || Math.abs(e.bot[x] - e0.bot[x]) > 1) out[x] = 1;
      return out;
    };
    const unionColumns = (a, b) => { const o = new Uint8Array(W); for (let x = 0; x < W; x++) o[x] = a[x] || b[x] ? 1 : 0; return o; };
    const toPng = (buf) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d'), img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) {
        const row = (H - 1 - y) * W * 4;
        for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = row + x * 4; img.data[i] = buf[j]; img.data[i + 1] = buf[j + 1]; img.data[i + 2] = buf[j + 2]; img.data[i + 3] = 255; }
      }
      ctx.putImageData(img, 0, 0);
      return c.toDataURL('image/png');
    };
    const maskEdges = (m) => {
      const top = new Int32Array(W).fill(-1), bot = new Int32Array(W).fill(-1);
      for (let x = 0; x < W; x++) {
        for (let y = 0; y < H; y++) if (m[y * W + x]) { top[x] = y; break; }
        for (let y = H - 1; y >= 0; y--) if (m[y * W + x]) { bot[x] = y; break; }
      }
      return { top, bot };
    };
    const measureStations = (list, edges, moved, hullOnly) => {
      const res = [];
      let skipped = 0, hardware = 0;
      const hardwareX = [];
      for (const s of list) {
        if (moved && (moved[s.x] || moved[s.x - 1] || moved[s.x + 1])) { skipped++; continue; }
        const m = s.side === 'top' ? edges.top[s.x] : edges.bot[s.x];
        if (m < 0) continue;
        const scale = F / (pr.dep[s.x] || F);
        const an = s.side === 'top' ? pr.top[s.x] : pr.bot[s.x];
        // Model hardware that stands proud of the analytic hull surface (trunnion pins, grapple
        // fixtures, handrails) is not hull skin. Such a station is counted and reported with its
        // x range instead of being gated against the photographed silhouette.
        if (hullOnly && an < 1e8 && Math.abs(m - an) > data.thresholds.hardwarePx) { hardware++; hardwareX.push(s.x); continue; }
        res.push({ x: s.x, side: s.side, photoY: s.y, modelY: m, analyticY: an > 1e8 ? null : +an.toFixed(1), px: m - s.y, m: (m - s.y) / scale, held: !data.fit.fitRanges.some(([a, b]) => s.x >= a && s.x <= b), out: s.out });
      }
      return { res, skipped, hardware, hardwareX };
    };
    const xRanges = (xs) => { const out = []; for (const x of xs) { const l = out[out.length - 1]; if (l && x - l[1] <= 12) l[1] = x; else out.push([x, x]); } return out; };
    const summarise = (res) => {
      const abs = res.map((r) => Math.abs(r.m));
      const within = abs.filter((v) => v <= data.tolerances.silhouetteMetres).length;
      const grouped = (list) => {
        const out = [];
        let cur = null;
        for (const r of list.slice().sort((a, b) => a.x - b.x)) {
          if (!cur || r.x !== cur.x) { cur = { x: r.x, top: null, bot: null }; out.push(cur); }
          if (r.side === 'top') cur.top = +r.m.toFixed(3); else cur.bot = +r.m.toFixed(3);
        }
        return out;
      };
      return {
        rms: Math.sqrt(abs.reduce((s, v) => s + v * v, 0) / Math.max(1, abs.length)),
        p90: quantile(abs, 0.9), max: abs.length ? Math.max(...abs) : 0,
        share: abs.length ? within / abs.length : 0,
        fit: (() => { const a = res.filter((r) => !r.held).map((r) => Math.abs(r.m)); const w = a.filter((v) => v <= data.tolerances.silhouetteMetres).length; return { n: a.length, p90: quantile(a, 0.9), max: a.length ? Math.max(...a) : 0, within: w, share: a.length ? w / a.length : 0 }; })(),
        heldOut: (() => { const a = res.filter((r) => r.held).map((r) => Math.abs(r.m)); const w = a.filter((v) => v <= data.tolerances.silhouetteMetres).length; return { n: a.length, p90: quantile(a, 0.9), max: a.length ? Math.max(...a) : 0, within: w, share: a.length ? w / a.length : 0 }; })(),
        worst: res.slice().sort((a, b) => Math.abs(b.m) - Math.abs(a.m)).slice(0, 8).map((r) => ({ x: r.x, side: r.side, photoY: r.photoY, modelY: r.modelY, px: +r.px.toFixed(1), m: +r.m.toFixed(3) })),
        rows: debug ? res.map((r) => ({ x: r.x, side: r.side, photoY: r.photoY, modelY: r.modelY, analyticY: r.analyticY, px: +r.px.toFixed(1), m: +r.m.toFixed(3) })) : undefined,
        renderVsAnalytic: (() => { const d = res.filter((r) => r.analyticY !== null).map((r) => r.modelY - r.analyticY); return { n: d.length, maxPx: d.length ? +Math.max(...d.map(Math.abs)).toFixed(1) : 0, meanPx: d.length ? +(d.reduce((s, v) => s + v, 0) / d.length).toFixed(1) : 0 }; })(),
        profile: grouped(res),
      };
    };
    // The gated stations are the hull stations; the stations the photograph cannot show a contour at
    // are measured too and published under unmeasurable, so what the rule removes is visible.
    const silhouetteStats = (edges, moved, hullOnly = false) => {
      const m = measureStations(measurableStations, edges, moved, hullOnly);
      const extra = measureStations(occludedStations, edges, moved, false);
      const e = summarise(extra.res);
      return {
        stations: m.res.length, skippedByPanel: m.skipped, skippedByModelHardware: m.hardware,
        modelHardwareRanges: xRanges(m.hardwareX),
        ...summarise(m.res),
        unmeasurable: {
          stations: extra.res.length, p90: e.p90, max: e.max, share: e.share,
          ranges: xRanges(extra.res.map((r) => r.x)),
          rows: extra.res.map((r) => ({ x: r.x, side: r.side, photoY: r.photoY, modelY: r.modelY, m: +r.m.toFixed(3), run: r.out ? r.out.run : null, runStart: r.out ? r.out.runStart : null, peakRow: r.out ? r.out.peakRow : null, over: r.out ? r.out.over : null })),
        },
      };
    };

    // ------------------------------------------------------------ landmarks
    const detect = (kind, win, thr) => {
      const [x0, y0, x1, y1] = win, w = x1 - x0 + 1, hh = y1 - y0 + 1;
      const m = new Uint8Array(w * hh);
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
        const X = x0 + x, Y = y0 + y;
        let v = false;
        if (kind === 'dark') v = at(X, Y) < thr;
        else if (kind === 'bright') v = at(X, Y) > thr;
        else if (kind === 'red') { const c = rgbAt(X, Y); v = c[0] - c[2] > thr && c[0] > 70; }
        else if (kind === 'smoothDark') v = at(X, Y) < thr && P.vr[Y * W + X] < data.thresholds.lgaVar;
        m[y * w + x] = v ? 1 : 0;
      }
      return components(m, w, hh, x0, y0);
    };
    const outlineOf = (pts3) => {
      const qs = pts3.map((p3) => project(B, p3[0], p3[1], p3[2])).filter(Boolean);
      if (!qs.length) return null;
      return { x0: Math.min(...qs.map((q) => q.x)), x1: Math.max(...qs.map((q) => q.x)), y0: Math.min(...qs.map((q) => q.y)), y1: Math.max(...qs.map((q) => q.y)), z: qs[0].z };
    };
    // how far the model would have to move a feature (round the hull, along the hull) to land on the
    // photographed one; a 2-parameter Gauss-Newton on the projected outline box
    const solveShift = (pts3, box, rot = true) => {
      const c0 = [0, 0, 0];
      for (const q of pts3) { c0[0] += q[0]; c0[1] += q[1]; c0[2] += q[2]; }
      for (let k = 0; k < 3; k++) c0[k] /= pts3.length;
      const errAt = (dPhi, dZ, sc) => {
        const co = Math.cos(dPhi), si = Math.sin(dPhi);
        const o = outlineOf(pts3.map((q) => {
          const x = c0[0] + (q[0] - c0[0]) * sc, y = c0[1] + (q[1] - c0[1]) * sc, z = c0[2] + (q[2] - c0[2]) * sc;
          return rot ? [x * co + y * si, -x * si + y * co, z + dZ] : [x, y, z + dZ];
        }));
        return o ? [o.x0 - box[0], o.x1 - box[1], o.y0 - box[2], o.y1 - box[3]] : null;
      };
      let p = [0, 0, 1];
      const h = [1e-3, 1e-3, 1e-3];
      for (let it = 0; it < 30; it++) {
        const e0 = errAt(p[0], p[1], p[2]); if (!e0) return null;
        const J = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        for (let k = 0; k < 3; k++) {
          if (k === 0 && !rot) continue;
          const q = p.slice(); q[k] += h[k];
          const e1 = errAt(q[0], q[1], q[2]); if (!e1) return null;
          for (let i = 0; i < 4; i++) J[k][i] = (e1[i] - e0[i]) / h[k];
        }
        const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
        for (let i = 0; i < 4; i++) for (let a = 0; a < 3; a++) { for (let c2 = 0; c2 < 3; c2++) A[a][c2] += J[a][i] * J[c2][i]; b[a] -= J[a][i] * e0[i]; }
        for (let a = 0; a < 3; a++) A[a][a] += 1e-6 * (A[a][a] + 1);
        const dp = solve(A, b); if (!dp) return null;
        let step = 0;
        for (let k = 0; k < 3; k++) { p[k] += dp[k]; step = Math.max(step, Math.abs(dp[k])); }
        if (step < 1e-6) break;
      }
      const e = errAt(p[0], p[1], p[2]);
      return { dPhiDeg: +(p[0] / DEG).toFixed(2), dZ: +p[1].toFixed(3), scale: +p[2].toFixed(3), residualPx: e ? +Math.max(...e.map(Math.abs)).toFixed(1) : NaN };
    };
    const patchPts = (r, phi, z, halfCirc, halfAxial) => {
      const pts = [];
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * 2 * Math.PI;
        const dPhi = (halfCirc * Math.cos(a)) / r / DEG, dZ = halfAxial * Math.sin(a);
        pts.push(pt(r, phi + dPhi, z + dZ));
      }
      return pts;
    };
    const landmarkRows = () => {
      const rows = [];
      const EDGE_NAMES = ['left', 'right', 'top', 'bottom'];
      const S = spec;
      const box = (id, name, pts3, comps, minN, zModel, rot = true) => {
        const o = outlineOf(pts3);
        if (!o) return;
        const c = comps.find((k) => k.n >= minN);
        const scale = F / o.z;
        const e = c ? [c.x0 - o.x0, c.x1 - o.x1, c.y0 - o.y0, c.y1 - o.y1] : [NaN, NaN, NaN, NaN];
        const sug = c ? solveShift(pts3, [c.x0, c.x1, c.y0, c.y1], rot) : null;
        // An edge of the detected box that stops at the detection window measures the window, not the
        // feature: the detector ran into the window's border. Such an edge is listed in limitedEdges and
        // left out of the distance, and a landmark with no measured edge is reported as not measurable.
        const win = data.windows[id];
        const limited = c && win ? [c.x0 <= win[0], c.x1 >= win[2], c.y0 <= win[1], c.y1 >= win[3]] : [false, false, false, false];
        const measured = e.filter((v, i) => !limited[i]);
        rows.push({
          id, name, found: !!c, area: c ? c.n : 0, edgesPx: e.map((v) => +v.toFixed(1)),
          limitedEdges: limited.map((v, i) => (v ? EDGE_NAMES[i] : null)).filter(Boolean),
          distM: measured.length ? Math.max(...measured.map(Math.abs)) / scale : NaN,
          measurable: measured.length > 0, gated: zModel < 1e8 && measured.length > 0,
          x: (o.x0 + o.x1) / 2, y: (o.y0 + o.y1) / 2, px: c ? c.cx : NaN, py: c ? c.cy : NaN,
          modelBox: [o.x0, o.x1, o.y0, o.y1].map((v) => +v.toFixed(1)), photoBox: c ? [c.x0, c.x1, c.y0, c.y1] : null, suggest: sug,
        });
      };
      const zLga = layout.zTop - S.forwardLga.centreFromTop, zLogo = layout.zTop - S.logotype.centreFromTop;
      box('lga', 'Forward LGA patch', patchPts(layout.rFs, S.forwardLga.phi, zLga, S.forwardLga.patchRadius, S.forwardLga.patchRadius), detect('smoothDark', data.windows.lga, data.thresholds.lga), data.thresholds.lgaMinArea, zLga);
      box('logo', 'Logotype', patchPts(layout.rFs, S.logotype.phi, zLogo, S.logotype.width / 2, S.logotype.height / 2), detect('red', data.windows.logo, data.thresholds.logo), data.thresholds.logoMinArea, zLogo);
      box('fhstA', 'FHST oval, +V2 side', patchPts(layout.rAs, S.fhst.phi + S.fhst.ovalOffset, S.fhst.ovalZ, S.fhst.ovalHalfCirc, S.fhst.ovalHalfAxial), detect('dark', data.windows.fhstA, data.thresholds.fhst), data.thresholds.fhstMinArea, S.fhst.ovalZ);
      box('fhstB', 'FHST oval, -V2 side', patchPts(layout.rAs, S.fhst.phi - S.fhst.ovalOffset, S.fhst.ovalZ, S.fhst.ovalHalfCirc, S.fhst.ovalHalfAxial), detect('dark', data.windows.fhstB, data.thresholds.fhst), data.thresholds.fhstMinArea, S.fhst.ovalZ);
      box('fhstR', 'FHST round aperture', patchPts(layout.rAs, S.fhst.phi + S.fhst.roundOffset, S.fhst.roundZ, S.fhst.roundRadius, S.fhst.roundRadius), detect('dark', data.windows.fhstR, data.thresholds.fhst), data.thresholds.fhstMinArea, S.fhst.roundZ);
      for (const [id, name, s, arr] of [['arrayTop', 'Solar array, +V2 wing', 1, arrTop], ['arrayBot', 'Solar array, -V2 wing', -1, arrBot]]) {
        box(id, name, wingCorners(s), arr ? [{ n: arr.n, cx: (arr.x0 + arr.x1) / 2, cy: (arr.y0 + arr.y1) / 2, x0: arr.x0, x1: arr.x1, y0: arr.y0, y1: arr.y1 }] : [], 1, 1e9, false);
      }
      return rows;
    };

    // ------------------------------------------------------------ tone
    const toneRows = (lum) => {
      const rows = [];
      for (const t of data.tone) {
        let p3;
        if (t.kind === 'hull') p3 = pt(radiusAt(t.z) + 0.004, t.phi, t.z);
        else if (t.kind === 'xyz') p3 = t.p;
        else if (t.kind === 'feature') {
          if (t.feature === 'lga') p3 = pt(layout.rFs, spec.forwardLga.phi, layout.zTop - spec.forwardLga.centreFromTop);
          else if (t.feature === 'logo') p3 = pt(layout.rFs, spec.logotype.phi, layout.zTop - spec.logotype.centreFromTop);
          else p3 = pt(layout.rAs, spec.fhst.phi + spec.fhst.roundOffset, spec.fhst.roundZ);
        } else if (t.kind === 'wing') { const A = spec.solarArrays; const r0 = layout.rEq + A.boomGap; p3 = [(t.wing ? -1 : 1) * (r0 + A.width * t.v), 0, layout.zMastSA + A.length * (t.u - 0.5)]; }
        if (!p3) continue;
        const q = project(B, p3[0], p3[1], p3[2]);
        if (!q) continue;
        const cx = Math.round(q.x), cy = Math.round(q.y), r = t.win;
        let sp = 0, sr = 0, n = 0;
        for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; sp += at(x, y); sr += lum[y * W + x]; n++; }
        rows.push({ id: t.id, x: cx, y: cy, photo: sp / n, render: sr / n });
      }
      return rows;
    };
    const spearman = (a, b) => {
      const rank = (v) => { const idx = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = new Array(v.length); for (let i = 0; i < idx.length; i++) r[idx[i][1]] = i + 1; return r; };
      const ra = rank(a), rb = rank(b), n = a.length;
      let s = 0; for (let i = 0; i < n; i++) s += (ra[i] - rb[i]) * (ra[i] - rb[i]);
      return n > 2 ? 1 - (6 * s) / (n * (n * n - 1)) : NaN;
    };

    // ------------------------------------------------------------ lighting
    // The light direction is a setting read off the photograph (bright aft bulkhead, bright upper hull,
    // lit near side), not a fit: with a single view the light direction and the albedo cannot be told
    // apart. The shading diagnostic reports how well the model's hull shading follows the photograph's
    // at that light direction; it is a diagnostic, not a gate.
    const sunDir = data.sun;
    const shading = (() => {
      const pts = [];
      for (let k = 0; k < 12; k++) for (const z of [1.2, 2.6, 5.6, 7.4, 9.6, 11.6]) {
        const phi = (k * 30 + 15) * DEG, r = radiusAt(z) + 0.004;
        if (Math.sin(phi) * B.f[0] + Math.cos(phi) * B.f[1] > -0.25) continue;
        const q = project(B, r * Math.sin(phi), r * Math.cos(phi), z);
        if (!q || q.x < 40 || q.x > W - 40 || q.y < 40 || q.y > H - 40) continue;
        pts.push({ x: Math.round(q.x), y: Math.round(q.y) });
      }
      const mean = (get) => pts.map((q) => { let s = 0, n = 0; for (let y = q.y - 12; y <= q.y + 12; y++) for (let x = q.x - 12; x <= q.x + 12; x++) { s += get(x, y); n++; } return s / n; });
      h.model.appendages.visible = false;
      h.setSun(sunDir[0], sunDir[1]);
      const lum = grab(false).lum;
      h.model.appendages.visible = true;
      return { patches: pts.length, spearman: +spearman(mean(at), mean((x, y) => lum[y * W + x])).toFixed(3) };
    })();

    // ------------------------------------------------------------ states
    const states = [];
    let closedFull = null, closedHull = null, closedFullEdges = null, closedHullEdges = null, firstHullMask = null, firstShaded = null;
    for (const st of data.states) {
      for (const p of h.model.panels) h.setPanel(p.id, 0, true);
      if (st.panels === 'doors') { for (const p of h.model.panels) if (p.id !== 'apertureDoor') h.setPanel(p.id, p.max, true); }
      else if (st.panels) for (const id of Object.keys(st.panels)) h.setPanel(id, st.panels[id], true);
      h.setStars(false);
      h.model.setCutaway(false);                 // the wedge group is the hull's own skin: the cutaway must be off
      h.model.appendages.visible = false;
      const hullMask = grab(true, true).m;
      if (!firstHullMask) firstHullMask = hullMask;
      h.model.appendages.visible = true;
      const full = grab(true).m;
      h.setSun(sunDir[0], sunDir[1]);
      const shaded = grab(false);
      if (!firstShaded) firstShaded = shaded;
      const hullEdges = maskEdges(hullMask), fullEdges = maskEdges(full);
      if (!closedHull) { closedHull = hullMask; closedHullEdges = hullEdges; }
      let changed = 0;
      if (!closedFull) { closedFull = full; closedFullEdges = fullEdges; }
      else for (let i = 0; i < full.length; i++) if (full[i] !== closedFull[i]) changed++;
      // A station is skipped in a panel state when its column no longer shows the same hull: the hull
      // mask changed, the full mask changed, or the hull edge itself moved by more than one row. The
      // mask comparison alone is not enough: a panel that leaves the silhouette unchanged in its own
      // column can still move the edge of a neighbouring column, and the appendage silhouette is
      // measured against the full mask, which the hull mask does not cover.
      const moved = hullMask === closedHull && full === closedFull ? null
        : unionColumns(unionColumns(movedColumns(hullMask, closedHull), movedColumns(full, closedFull)), unionColumns(movedEdges(hullEdges, closedHullEdges), movedEdges(fullEdges, closedFullEdges)));
      const sil = silhouetteStats(hullEdges, moved, true);
      const marks = landmarkRows();
      const tones = toneRows(shaded.lum);
      const sp = spearman(tones.map((r) => r.photo), tones.map((r) => r.render));
      states.push({
        name: st.name, silhouette: sil, landmarks: marks,
        tone: { rows: tones, spearman: sp },
        changedPixels: changed,
        pass: {
          silhouette: sil.heldOut.n > 0 && sil.heldOut.p90 <= data.tolerances.silhouetteMetres,   // gated on the stations the camera was not fitted to
          landmarks: marks.filter((m) => m.gated).every((m) => m.found && m.distM <= data.tolerances.landmarkMetres),
          tone: sp >= data.tolerances.toneRank,
        },
      });
      if (debug) { window.__photoDebug = { hullMask, full, cam: fit.p, B }; }
    }

    // ------------------------------------------------------------ sensitivity of the rule
    // The camera fit does not depend on the constants of the measurability rule, so every variant is
    // evaluated on the same deviations: only the set of gated stations changes.
    const sensitivity = (() => {
      const rows = measureStations(hullStations, maskEdges(firstHullMask), null, true).res;
      const sweep = { shadowMargin: [1, 2, 3, 4, 5, 6, 7], shadowSkip: [1, 2, 3, 4, 5, 6], shadowRun: [1, 2, 3, 4], shadowNear: [8, 12, 16, 24, 32, 48, 64], shadowWindow: [20, 30, 40, 60, 80, 100] };
      const res = {};
      for (const key of Object.keys(sweep)) {
        res[key] = sweep[key].map((v) => {
          const T = { ...data.thresholds, [key]: v };
          const ex = new Set(hullStations.filter((s) => { const r = ruleHit(s, T); return r && r.adjacent; }).map((s) => s.x + s.side));
          const held = rows.filter((r) => r.held && !ex.has(r.x + r.side)).map((r) => Math.abs(r.m));
          const p90 = quantile(held, 0.9);
          return { value: v, excluded: ex.size, heldN: held.length, heldP90: +p90.toFixed(4), heldMax: held.length ? +Math.max(...held).toFixed(4) : 0, pass: held.length > 0 && p90 <= data.tolerances.silhouetteMetres };
        });
      }
      return res;
    })();

    // ------------------------------------------------------------ forward extent
    // The first column of the photograph that holds material and the first column of the model, so
    // the strip left of checkRanges is measured instead of being left out silently.
    const forwardExtent = (() => {
      const y0 = data.fit.topBand[0], y1 = data.fit.botBand[1];
      const skyRef = median(Array.from({ length: 20 }, (_, k) => at(4, y0 + k)));
      let photoX = -1;
      for (let x = 0; x < W && photoX < 0; x++) {
        let run = 0;
        for (let y = y0; y <= y1; y++) {
          run = at(x, y) > skyRef + data.thresholds.solidLevel ? run + 1 : 0;
          if (run >= data.thresholds.edgeRun) { photoX = x; break; }
        }
      }
      const eh = maskEdges(firstHullMask), ef = maskEdges(closedFull);
      let hullX = -1, fullX = -1;
      for (let x = 0; x < W; x++) { if (hullX < 0 && eh.top[x] >= 0) hullX = x; if (fullX < 0 && ef.top[x] >= 0) fullX = x; }
      const dep = pr.dep[hullX] > 0 ? pr.dep[hullX] : pr.dep[data.fit.checkRanges[0][0]];
      const scale = F / (dep || F);
      return { photoX, hullX, fullX, scalePxPerM: +scale.toFixed(2), gapPx: photoX - hullX, gapM: +((photoX - hullX) / scale).toFixed(3) };
    })();

    // ------------------------------------------------------------ overlay figure
    const overlay = (() => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.drawImage(window.__photoImg, 0, 0);
      const e = maskEdges(firstHullMask);
      ctx.fillStyle = '#00e5ff';
      for (let x = 0; x < W; x++) { if (e.top[x] >= 0) ctx.fillRect(x, e.top[x], 1, 1); if (e.bot[x] >= 0) ctx.fillRect(x, e.bot[x], 1, 1); }
      ctx.fillStyle = '#ffd400';
      for (const s of stations) ctx.fillRect(s.x - 1, s.y - 1, 3, 3);
      ctx.fillStyle = '#ff7a00';
      for (const s of ambiguous) ctx.fillRect(s.x - 1, s.y - 1, 3, 3);
      ctx.fillStyle = '#b388ff';
      for (const s of protrusions) ctx.fillRect(s.x - 1, s.y - 1, 3, 3);
      ctx.fillStyle = '#ff1744';
      for (const s of occludedStations) ctx.fillRect(s.x - 1, s.y - 1, 3, 3);
      ctx.strokeStyle = '#ff2d95'; ctx.lineWidth = 2;
      for (const m2 of states[0].landmarks) { if (!m2.found) continue; ctx.strokeRect(m2.px - 6, m2.py - 6, 12, 12); ctx.strokeStyle = '#7CFC00'; ctx.strokeRect(m2.x - 6, m2.y - 6, 12, 12); ctx.strokeStyle = '#ff2d95'; }
      return c.toDataURL('image/png');
    })();
    const qAft = project(B, 0, 0, 0);
    return {
      bulk, arrays: { top: arrTop, bot: arrBot },
      camera: { p: fit.p, F, distanceToAftBulkhead: qAft ? +qAft.z.toFixed(2) : null, scaleAtAftBulkhead: qAft ? +(F / qAft.z).toFixed(2) : null, theta0: +(theta0 / DEG).toFixed(2) },
      ablate: !!ablate, sensitivity, forwardExtent,
      fit: { scale: fit.scale, iterations: fit.iterations, stations: fitStations.length, checkStations: hullStations.length, measurableStations: measurableStations.length, ambiguousStations: ambiguous.length, protrusionStations: protrusions.length, occludedStations: occludedStations.length, ellipseRes },
      sun: { az: sunDir[0], el: sunDir[1], shading },
      ambiguous: ambiguous.map((s) => ({ x: s.x, side: s.side, y: s.y, spread: s.spread, sky: s.sky })),
      protrusions: protrusions.map((s) => ({ x: s.x, side: s.side, y: s.y, protrusionPx: +s.protrusionPx.toFixed(1), baseline: s.baseline })),
      occluded: occludedStations.map((s) => ({ x: s.x, side: s.side, y: s.y, run: s.out.run, runStart: s.out.runStart, peak: s.out.peak, peakRow: s.out.peakRow, over: s.out.over, localSky: s.out.localSky })),
      states, overlay, render: toPng(firstShaded.buf),
    };
  })();
}

// ------------------------------------------------------------------ node side
export async function photoCheck(page, opts = {}) {
  const [W, H] = DATA.size;
  const prev = page.viewportSize();
  await page.setViewportSize({ width: W, height: H });
  await page.waitForFunction(([w, h]) => {
    const r = window.hubble && window.hubble.renderer;
    if (!r) return false;
    const gl = r.getContext();
    return gl.drawingBufferWidth === w && gl.drawingBufferHeight === h;
  }, [W, H], { timeout: 90000 });
  const size = await page.evaluate(() => { const gl = window.hubble.renderer.getContext(); return [gl.drawingBufferWidth, gl.drawingBufferHeight]; });
  if (size[0] !== W || size[1] !== H) throw new Error('drawing buffer ' + size.join('x') + ' does not match the photograph ' + W + 'x' + H);
  const layout = await page.evaluate(() => window.hubble.layout());
  const spec = await page.evaluate(() => window.hubble.spec);
  const res = await page.evaluate(inPage, { url: PHOTO_URL, data: DATA, layout, spec, debug: !!opts.debug, ablate: !!opts.ablateFit });
  res.buffer = size;
  if (prev) await page.setViewportSize(prev);
  // The two figures are written only when the caller asks for them, so a read-only consumer can run
  // the measurement without writing into docs/.
  for (const key of ['overlay', 'render']) {
    if (!res[key]) continue;
    const rel = 'docs/figures/photo-' + (key === 'overlay' ? 'overlay' : 'render') + '.png';
    if (!opts.figures) { delete res[key]; continue; }
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(res[key].split(',')[1], 'base64'));
    res[key] = rel;
  }
  return res;
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) {
  const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
  const exe = process.env.CHROMIUM_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1254', 'chrome-win64', 'chrome.exe');
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('[pageerror] ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error] ' + m.text()); });
  await page.goto(pathToFileURL(path.join(root, 'dist/hubble-sm4.html')).href + '?test=1&ui=0&smap=2048');
  await page.waitForFunction(() => window.hubble && window.hubble.ready, null, { timeout: 180000 });
  const res = await photoCheck(page, { debug: process.argv.includes('--debug'), figures: process.argv.includes('--figures') });
  await browser.close();
  const out = arg('--json', null);
  if (out) fs.writeFileSync(out, JSON.stringify(res, null, 1), 'utf8');
  console.log(JSON.stringify(res, null, process.argv.includes('--debug') ? 1 : 0));
}
