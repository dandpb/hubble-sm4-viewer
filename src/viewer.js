/**
 * Hubble SM4 viewer: renderer, camera, panel animation, UI and test hooks.
 * Bundled by tools/build.mjs into one self-contained HTML file.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { DEFAULT_SPEC, SOURCES, cloneSpec } from './spec.js';
import { createTextures } from './textures.js';
import { createMaterials, setGhost } from './materials.js';
import { buildModel } from './model.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const qs = new URLSearchParams(location.search);
const TEST = qs.has('test');
const NOUI = qs.get('ui') === '0';
if (NOUI) document.documentElement.classList.add('noui');
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, kids = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const kid of [].concat(kids)) if (kid) e.append(kid);
  return e;
};
const button = (text, onclick, cls = '') => el('button', { class: cls, text, onclick });

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ state
const state = {
  spec: cloneSpec(DEFAULT_SPEC),
  targets: {},
  selected: new Set(),
  hovered: null,
  cutaway: false,
  ghost: 1,
  fwdGhost: 1,
  labels: true,
  stars: true,
  autoRotate: false,
  ssaa: true,
  sunAz: 40,
  sunEl: 28,
  exposure: 1.0,
};

// ------------------------------------------------------------------ three
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: TEST, powerPreference: 'high-performance' });
} catch (err) {
  $('fatal').hidden = false;
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = state.exposure;
renderer.info.autoReset = false;   // the mirror's reflection pass is a second render call per frame
renderer.shadowMap.enabled = qs.get('shadow') !== '0';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020203);
const camera = new THREE.PerspectiveCamera(32, 1, 0.2, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = !TEST;
controls.dampingFactor = 0.08;
controls.minDistance = 1.2;
controls.maxDistance = 90;
controls.autoRotateSpeed = 0.7;

// Supersampling. 4x MSAA alone still leaves edge crawl on the thin hardware (handrails,
// array frames, truss) when the camera moves slowly: one sample flipping on a high-contrast
// edge changes the pixel by a quarter of the contrast. Rendering the scene at SS times the
// canvas size with 4x MSAA and resolving it down removes most of that.
const SS = Math.max(1, Math.min(3, Math.round(Number(qs.get('ss')) || 2)));

// The supersampled frame is resolved in display space: every output pixel averages the SS x SS
// texels of the target after tone mapping, which is what a browser or a camera does with a
// supersampled frame. Averaging in linear HDR instead lets one bright sample of a specular
// highlight dominate a pixel that is mostly dark, so the edges of bright hardware over the dark
// solar cells keep reversing while the camera moves.
class DisplayResolvePass extends Pass {
  constructor(taps) {
    super();
    this.material = new THREE.ShaderMaterial({
      defines: { TAPS: taps },
      uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() }, toneMappingExposure: { value: 1 } },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform vec2 texel;',
        'varying vec2 vUv;',
        '#include <tonemapping_pars_fragment>',   // the colour-space functions come from the program prefix
        'vec3 toDisplay(vec3 c) { return sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb; }',
        'void main() {',
        '  vec3 sum = vec3(0.0);',
        '  for (int j = 0; j < TAPS; j++) {',
        '    for (int i = 0; i < TAPS; i++) {',
        '      vec2 o = vec2(float(i), float(j)) + 0.5 - 0.5 * float(TAPS);',
        '      sum += toDisplay(texture2D(tDiffuse, vUv + texel * o).rgb);',
        '    }',
        '  }',
        '  gl_FragColor = vec4(sum / float(TAPS * TAPS), 1.0);',
        '}',
      ].join('\n'),
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.texel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    if (this.renderToScreen) { renderer.setRenderTarget(null); this.fsQuad.render(renderer); }
    else { renderer.setRenderTarget(writeBuffer); this.fsQuad.render(renderer); }
  }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}

// A 4x MSAA HalfFloat target costs about 32 bytes a texel and the composer holds two of them, so a
// 2x supersampled 5600 x 3600 canvas would ask for 1.2 GB. Above MAX_SS_PX the supersampling is
// switched off instead of allocated: the edges are then only as steady as 4x MSAA, but nothing is
// requested that a browser cannot be expected to give.
const MAX_SS_PX = 8e6;
let composer = null, renderPass = null, composerKey = "", ssCapped = false, ssaaUi = null;
function syncSsaaUi() {
  if (!ssaaUi) return;
  ssaaUi.input.disabled = ssCapped;
  ssaaUi.label.textContent = ssCapped ? 'Supersample off: the canvas is too large for ' + SS + 'x' : 'Supersample ' + SS + 'x (steadier edges, slower)';
}
function buildComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const px = Math.round(size.x * SS) * Math.round(size.y * SS);
  ssCapped = state.ssaa && SS >= 2 && px > MAX_SS_PX;
  const key = state.ssaa && SS >= 2 && !ssCapped ? [size.x, size.y, SS].join('x') : 'off';
  syncSsaaUi();
  if (key === composerKey) return;   // same size and factor: the targets are still valid
  composerKey = key;
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; renderPass = null; }
  if (key === 'off') return;
  const rt = new THREE.WebGLRenderTarget(Math.round(size.x * SS), Math.round(size.y * SS), { samples: 4, type: THREE.HalfFloatType });
  composer = new EffectComposer(renderer, rt);
  renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  composer.addPass(new DisplayResolvePass(SS));
}

const pmrem = new THREE.PMREMGenerator(renderer);
const sun = new THREE.DirectionalLight(0xfff4e2, 3.3);
sun.castShadow = true;
sun.shadow.mapSize.set(Number(qs.get('smap')) || 4096, Number(qs.get('smap')) || 4096);
sun.shadow.camera.left = -10; sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 90;
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.02;
sun.target.position.set(0, 0, 6.5);
scene.add(sun, sun.target);
const earthshine = new THREE.HemisphereLight(0x161c26, 0x8b97a6, 0.5);
scene.add(earthshine);

const T = createTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

// environment for the hull (black space, Earth below, sun glow) and for the mirrors
function gradientSphere(stops, clouds) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [p, col] of stops) g.addColorStop(p, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  if (clouds) {
    const rand = rng(42);
    ctx.filter = 'blur(3px)';
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = 'rgba(240,246,252,' + (0.1 + rand() * 0.3) + ')';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, 150 + rand() * 106, 8 + rand() * 30, 3 + rand() * 7, rand() * 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.filter = 'none';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
}
function buildSpaceEnv(sunDir) {
  const s = new THREE.Scene();
  s.add(gradientSphere([[0, '#030405'], [0.38, '#07090c'], [0.5, '#232a33'], [0.56, '#a9b3be'], [0.63, '#7f8fa3'], [0.8, '#56677c'], [1, '#27323f']], true));
  const m = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 12.5, 10.5) }));
  m.position.copy(sunDir).multiplyScalar(50);
  s.add(m);
  // soft glow around the sun so crinkled foil sparkles away from the mirror direction
  const glow = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.92, 0.8) }));
  glow.position.copy(sunDir).multiplyScalar(52);
  s.add(glow);
  return s;
}
function buildMirrorEnv() {
  const s = new THREE.Scene();
  s.add(gradientSphere([[0, '#dfe7f0'], [0.2, '#f7fafd'], [0.36, '#a9b9cc'], [0.5, '#eef2f7'], [0.58, '#8798ae'], [0.72, '#3d4a5c'], [1, '#12171f']], false));
  const box = (x, y, z, w, h, col) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  box(-30, 25, 30, 26, 14, new THREE.Color(2.2, 2.2, 2.2));
  box(35, 10, 20, 16, 10, new THREE.Color(1.6, 1.7, 1.9));
  box(0, -35, 25, 30, 10, new THREE.Color(0.9, 1.1, 1.5));
  return s;
}
const mirrorEnv = pmrem.fromScene(buildMirrorEnv(), 0.03).texture;
const M = createMaterials(T, mirrorEnv);
M.ghostFwd = [M.mli];

let envRT = null;
function updateEnvironment() {
  const az = state.sunAz * DEG, elv = state.sunEl * DEG;
  const d = new THREE.Vector3(Math.cos(elv) * Math.sin(az), Math.sin(elv), Math.cos(elv) * Math.cos(az));
  sun.position.copy(d).multiplyScalar(45).add(sun.target.position);
  sun.target.updateMatrixWorld();
  const rt = pmrem.fromScene(buildSpaceEnv(d), 0.02);
  if (envRT) envRT.dispose();
  envRT = rt;
  scene.environment = rt.texture;
}

// starfield
const starGeo = new THREE.BufferGeometry();
{
  const rand = rng(7);
  const n = 1400;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = rand() * 2 - 1, a = rand() * TAU, r = Math.sqrt(1 - u * u);
    pos[i * 3] = r * Math.cos(a) * 300; pos[i * 3 + 1] = u * 300; pos[i * 3 + 2] = r * Math.sin(a) * 300;
    const b = 0.25 + Math.pow(rand(), 3) * 0.75;
    col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b * (0.9 + rand() * 0.1);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
stars.frustumCulled = false;
scene.add(stars);

// Sky seen only by the primary mirror's reflection camera (layer 1). The Earth
// limb sits exactly on the +Z horizon: a mirror point reflects a ray back along
// the tube axis when the camera is near the axis, so this is what the mirror
// shows when it is seen through the aperture, as in the STS-125 photographs.
const mirrorSky = gradientSphere([[0, '#030405'], [0.45, '#07090c'], [0.5, '#e3ecf5'], [0.57, '#cfdcec'], [0.8, '#a9bcd2'], [1, '#7c92a9']], true);
mirrorSky.layers.set(1);
scene.add(mirrorSky);

// ------------------------------------------------------------------ model
let model = null;
const outlines = new Map();
function rebuild() {
  const oldTargets = { ...state.targets };
  if (model) {
    scene.remove(model.root);
    model.dispose();
  }
  outlines.clear();
  model = buildModel(state.spec, M);
  scene.add(model.root);
  if (model.mirror) model.mirror.camera.layers.enable(1);
  for (const p of model.panels) {
    const t = p.id in oldTargets ? oldTargets[p.id] : p.value;
    state.targets[p.id] = Math.max(0, Math.min(p.max, t));
    p.set(state.targets[p.id]);
  }
  model.setArrayRotation(state.spec.solarArrays.rotation);
  model.setGimbal(state.spec.hga.gimbalA, state.spec.hga.gimbalB);
  model.setCutaway(state.cutaway);
  setGhost(M.ghostable, state.ghost);
  setGhost(M.ghostFwd, state.fwdGhost);
  buildPanelUI();
  buildLabelElements();
  syncSelectedOutlines();
  if (window.hubble) window.hubble.model = model;
}

const getPanel = (id) => model.panels.find((p) => p.id === id);
function setPanel(id, deg, immediate = TEST) {
  const p = getPanel(id);
  if (!p) return;
  state.targets[id] = Math.max(0, Math.min(p.max, deg));
  if (immediate) p.set(state.targets[id]);
  syncPanelUI(p);
}
function togglePanel(id) {
  const p = getPanel(id);
  if (!p) return;
  setPanel(id, state.targets[id] > p.max * 0.5 ? 0 : p.max);
}
function setSelected(open) {
  for (const id of state.selected) {
    const p = getPanel(id);
    if (p) setPanel(id, open ? p.max : 0);
  }
}
function setAll(open) {
  for (const p of model.panels) setPanel(p.id, open ? p.max : 0);
}

// ------------------------------------------------------------------ views
function views() {
  const L = model.layout;
  return {
    overview: { label: 'Overview', pos: [15, 7, 19], target: [0, 0, 6.4], sun: [40, 28] },
    optics: { label: 'Aperture & optics', pos: [0.5, 1.0, L.zTop + 9.5], target: [0, 0, L.zP + 0.5], panels: { apertureDoor: 105 } },
    aft: { label: 'Aft bulkhead', pos: [4.6, 2.6, -9.5], target: [0, 0, 0.6], sun: [130, 25] },
    equip: { label: 'Equipment section', pos: [6.4, 2.4, 6.8], target: [0.8, 0.5, 4.2] },
    array: { label: 'Solar array', pos: [9.5, 6, 11.5], target: [4.3, 0, 4.8] },
    hga: { label: 'High-gain antenna', pos: [7, 7.5, 10], target: [0, 4.3, 4.9] },
    radial: { label: 'Radial bay (WFC3)', pos: [3.4, 5.8, 6.4], target: [0, 1.9, 2.9], panels: { radial0: 90 } },
    axial: { label: 'Axial bay (COS)', pos: [5.6, -4.6, 3.0], target: [1.4, -1.4, 1.15], panels: { axial1: 110 }, sun: [70, -35] },
    v3: { label: '−V3 side (logotype, FHST)', pos: [3.5, -16, 10.5], target: [0, 0, 6.8], sun: [-60, -35] },
    cutaway: { label: 'Cutaway', pos: [14.5, -14, 13], target: [0, 0, 6.4], cutaway: true, sun: [70, -35] },
  };
}
let camTween = null;
function setView(name, immediate = TEST) {
  const v = views()[name];
  if (!v) return false;
  if (v.panels) for (const [id, deg] of Object.entries(v.panels)) setPanel(id, deg, immediate);
  if (v.cutaway !== undefined) { state.cutaway = v.cutaway; model.setCutaway(state.cutaway); syncViewUI(); }
  if (v.sun && (state.sunAz !== v.sun[0] || state.sunEl !== v.sun[1])) {
    state.sunAz = v.sun[0];
    state.sunEl = v.sun[1];
    updateEnvironment();
    syncSunUI();
  }
  const pos = new THREE.Vector3(...v.pos), tgt = new THREE.Vector3(...v.target);
  if (immediate) {
    camera.position.copy(pos);
    controls.target.copy(tgt);
    controls.update();
    camTween = null;
  } else {
    camTween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt };
  }
  return true;
}
function focusOn(p) {
  const a = p.anchor();
  const n = p.id === 'apertureDoor' ? new THREE.Vector3(0, 0.35, 1).normalize() : new THREE.Vector3(a.x, a.y, 0).normalize();
  const pos = a.clone().addScaledVector(n, 7.5).add(new THREE.Vector3(0, 0, 1.5));
  if (TEST) { camera.position.copy(pos); controls.target.copy(a); controls.update(); return; }
  camTween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: a };
}

// ------------------------------------------------------------------ selection
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObject(model.root, true);
  for (const h of hits) {
    let o = h.object, vis = true, panel = null;
    while (o) { if (!o.visible) vis = false; if (o.userData.panelId && !panel) panel = o.userData.panelId; o = o.parent; }
    if (!vis) continue;
    return { panel, label: h.object.userData.label || '', point: h.point };
  }
  return null;
}
function outlineFor(p, color) {
  const key = p.id + color;
  if (!outlines.has(key)) {
    const ls = new THREE.LineSegments(
      new THREE.EdgesGeometry(p.mesh.geometry, 25),
      new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }),
    );
    ls.renderOrder = 10;
    outlines.set(key, ls);
  }
  return outlines.get(key);
}
function syncSelectedOutlines() {
  for (const p of model.panels) {
    const sel = state.selected.has(p.id), hov = state.hovered === p.id;
    for (const [key, ls] of outlines) if (key.startsWith(p.id + '#')) ls.removeFromParent();
    if (sel) p.mesh.add(outlineFor(p, '#4fd8ff'));
    if (hov) p.mesh.add(outlineFor(p, '#ffffff'));
  }
}
function toggleSelect(id, on = !state.selected.has(id)) {
  if (on) state.selected.add(id); else state.selected.delete(id);
  syncSelectedOutlines();
  for (const p of model.panels) if (p.ui) p.ui.cb.checked = state.selected.has(p.id);
  showCard();
}

// ------------------------------------------------------------------ UI
const side = $('side');
function buildPanelUI() {
  const host = $('tab-panels');
  host.innerHTML = '';
  const bar = el('div', { class: 'row' }, [
    button('Open selected', () => setSelected(true)),
    button('Close selected', () => setSelected(false)),
    button('Open all', () => setAll(true)),
    button('Close all', () => setAll(false)),
  ]);
  host.append(bar, el('p', { class: 'hint', text: 'Tick panels to act on them as a group, or click a door in the 3D view to select it. Double-click a door to open or close it. Click a name to fly to it.' }));
  const groups = [
    ['door', 'Aperture'],
    ['bay', 'Equipment section bays'],
    ['radial', 'Radial instrument doors (aft shroud)'],
    ['axial', 'Axial instrument doors (aft shroud)'],
  ];
  for (const [kind, title] of groups) {
    const list = model.panels.filter((q) => q.kind === kind);
    if (!list.length) continue;
    host.append(el('h3', { text: title }));
    for (const p of list) {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = state.selected.has(p.id);
      cb.addEventListener('change', () => toggleSelect(p.id, cb.checked));
      const name = el('span', { class: 'pname', text: p.name, title: p.desc });
      name.addEventListener('click', () => focusOn(p));
      const btn = button('Open', () => togglePanel(p.id), 'mini');
      const rng = el('input', { type: 'range', min: 0, max: p.max, step: 0.5, value: p.value });
      rng.addEventListener('input', () => setPanel(p.id, Number(rng.value)));
      const val = el('span', { class: 'pval' });
      const row = el('div', { class: 'panel-row' }, [cb, name, btn, rng, val]);
      host.append(row);
      p.ui = { cb, btn, rng, val, row };
      syncPanelUI(p);
    }
  }
}
function syncPanelUI(p) {
  if (!p.ui) return;
  const t = state.targets[p.id];
  p.ui.btn.textContent = t > p.max * 0.5 ? 'Close' : 'Open';
  if (document.activeElement !== p.ui.rng) p.ui.rng.value = t;
  p.ui.val.textContent = Math.round(t) + '°';
}
function showCard() {
  const card = $('card');
  const ids = [...state.selected];
  if (!ids.length) { card.hidden = true; return; }
  card.innerHTML = '';
  if (ids.length === 1) {
    const p = getPanel(ids[0]);
    if (!p) { card.hidden = true; return; }
    const rng = el('input', { type: 'range', min: 0, max: p.max, step: 0.5, value: state.targets[p.id] });
    rng.addEventListener('input', () => setPanel(p.id, Number(rng.value)));
    const val = el('span', { class: 'pval' });
    card.append(
      el('div', { class: 'card-title', text: p.name }),
      el('div', { class: 'card-desc', text: p.desc }),
      el('div', { class: 'row' }, [button(p.value > p.max * 0.5 ? 'Close' : 'Open', () => togglePanel(p.id)), button('Focus', () => focusOn(p)), val]),
      rng,
    );
    p.cardUI = { rng, val };
  } else {
    card.append(
      el('div', { class: 'card-title', text: ids.length + ' panels selected' }),
      el('div', { class: 'row' }, [button('Open', () => setSelected(true)), button('Close', () => setSelected(false))]),
    );
  }
  card.hidden = false;
}

const slider = (label, min, max, step, value, oninput, id) => {
  const out = el('span', { class: 'pval', text: String(value) });
  const r = el('input', { type: 'range', min, max, step, value });
  if (id) { r.id = id; out.id = id + '-val'; }
  r.addEventListener('input', () => { out.textContent = r.value; oninput(Number(r.value)); });
  return el('label', { class: 'slider' }, [el('span', { text: label }), r, out]);
};
function buildViewUI() {
  const host = $('tab-view');
  host.innerHTML = '';
  host.append(el('h3', { text: 'Camera' }));
  const grid = el('div', { class: 'grid' });
  for (const [name, v] of Object.entries(views())) grid.append(button(v.label, () => setView(name)));
  host.append(grid, button('Reset view', () => setView('overview'), 'wide'));
  host.append(el('h3', { text: 'Inspection' }));
  const chk = (label, key, onchange) => {
    const c = el('input', { type: 'checkbox' });
    c.checked = state[key];
    c.addEventListener('change', () => { state[key] = c.checked; onchange(c.checked); });
    c.id = 'chk-' + key;
    return el('label', { class: 'check' }, [c, el('span', { text: label })]);
  };
  const ssaaBox = chk('Supersample ' + SS + 'x (steadier edges, slower)', 'ssaa', () => { buildComposer(); if (TEST) render(); });
  ssaaUi = { input: ssaaBox.querySelector('input'), label: ssaaBox.querySelector('span') };
  host.append(
    chk('Cutaway hull wedge (shows the optics and instruments)', 'cutaway', (v) => model.setCutaway(v)),
    chk('Labels', 'labels', () => {}),
    chk('Stars', 'stars', (v) => { stars.visible = v; }),
    chk('Auto-rotate', 'autoRotate', (v) => { controls.autoRotate = v; }),
    ssaaBox,
  );
  syncSsaaUi();
  host.append(el('h3', { text: 'Hull opacity' }));
  host.append(
    slider('Aft shroud + equipment section', 0.05, 1, 0.01, state.ghost, (v) => { state.ghost = v; setGhost(M.ghostable, v); }),
    slider('Forward shell + light shield', 0.05, 1, 0.01, state.fwdGhost, (v) => { state.fwdGhost = v; setGhost(M.ghostFwd, v); }),
  );
  host.append(el('h3', { text: 'Mechanisms' }));
  host.append(
    slider('Solar array rotation (SADM)', -180, 180, 1, state.spec.solarArrays.rotation, (v) => { state.spec.solarArrays.rotation = v; model.setArrayRotation(v); }),
    slider('HGA gimbal about mast', -100, 100, 1, state.spec.hga.gimbalA, (v) => { state.spec.hga.gimbalA = v; model.setGimbal(v, state.spec.hga.gimbalB); }),
    slider('HGA gimbal tilt', -100, 100, 1, state.spec.hga.gimbalB, (v) => { state.spec.hga.gimbalB = v; model.setGimbal(state.spec.hga.gimbalA, v); }),
  );
  host.append(el('h3', { text: 'Lighting' }));
  host.append(
    slider('Sun azimuth', -180, 180, 1, state.sunAz, (v) => { state.sunAz = v; scheduleEnv(); }, 'sun-az'),
    slider('Sun elevation', -80, 80, 1, state.sunEl, (v) => { state.sunEl = v; scheduleEnv(); }, 'sun-el'),
    slider('Exposure', 0.3, 2.5, 0.01, state.exposure, (v) => { state.exposure = v; renderer.toneMappingExposure = v; }),
  );
}
function syncSunUI() {
  for (const [id, v] of [['sun-az', state.sunAz], ['sun-el', state.sunEl]]) {
    const r = $(id), o = $(id + '-val');
    if (r) r.value = v;
    if (o) o.textContent = String(v);
  }
}
function syncViewUI() {
  const c = $('chk-cutaway');
  if (c) c.checked = state.cutaway;
}

const SPEC_FIELDS = [
  ['Hull', [
    ['hull.aftShroud.length', 'Aft shroud length', 2, 6, 0.05],
    ['hull.aftShroud.radius', 'Aft shroud radius', 1.5, 3, 0.01],
    ['hull.equipSection.length', 'Equipment section length', 0.5, 2, 0.05],
    ['hull.equipSection.doorRadius', 'Equipment section door radius', 1.5, 3, 0.01],
    ['hull.equipSection.bayWidth', 'Bay width', 0.6, 1.6, 0.01],
    ['hull.equipSection.bayDepth', 'Bay depth', 0.6, 1.9, 0.01],
    ['hull.flare.length', 'Flare length', 0.1, 1, 0.01],
    ['hull.forwardShell.length', 'Forward shell length', 2, 6, 0.05],
    ['hull.forwardShell.radius', 'Forward shell radius', 1, 2.5, 0.01],
    ['hull.lightShield.length', 'Light shield length', 2, 6, 0.05],
    ['hull.lightShield.radius', 'Light shield radius', 1, 2.5, 0.01],
  ]],
  ['Optics', [
    ['ota.primaryDiameter', 'Primary mirror diameter', 1, 2.8, 0.01],
    ['ota.primaryHole', 'Primary central hole', 0.2, 1.2, 0.01],
    ['ota.secondaryDiameter', 'Secondary mirror diameter', 0.1, 0.8, 0.01],
    ['ota.secondarySpacing', 'Mirror spacing', 3, 6.5, 0.01],
  ]],
  ['Aperture door', [
    ['apertureDoor.diameter', 'Door diameter', 2, 4, 0.01],
    ['apertureDoor.hingeWidth', 'Hinge edge width', 0.6, 2.6, 0.01],
    ['apertureDoor.maxAngle', 'Maximum opening', 60, 130, 1],
  ]],
  ['Solar arrays', [
    ['solarArrays.length', 'Wing length', 3, 10, 0.05],
    ['solarArrays.width', 'Wing width', 1, 4, 0.05],
    ['solarArrays.boomGap', 'Boom gap', 0.3, 3, 0.01],
    ['solarArrays.mastOffset', 'Mast offset from section', -0.5, 1, 0.01],
  ]],
  ['High-gain antennas', [
    ['hga.boomLength', 'Boom length', 1, 6, 0.05],
    ['hga.dishDiameter', 'Dish diameter', 0.6, 2.5, 0.01],
    ['hga.dishDepth', 'Dish depth', 0.05, 0.6, 0.01],
  ]],
  ['Cutaway wedge', [
    ['cutaway.phi0', 'Start azimuth', 0, 360, 1],
    ['cutaway.phi1', 'End azimuth', 0, 360, 1],
  ]],
];
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
function buildModelUI() {
  const host = $('tab-model');
  host.innerHTML = '';
  host.append(el('p', { class: 'hint', text: 'Every dimension below comes from src/spec.js. Change a value to rebuild the model live; export the spec as JSON to keep your version.' }));
  for (const [title, fields] of SPEC_FIELDS) {
    host.append(el('h3', { text: title }));
    for (const [path, label, min, max, step] of fields) {
      const v = getPath(state.spec, path);
      const inp = el('input', { type: 'number', min, max, step, value: v });
      inp.addEventListener('change', () => {
        const n = Number(inp.value);
        if (!Number.isFinite(n)) return;
        setPath(state.spec, path, Math.max(min, Math.min(max, n)));
        scheduleRebuild();
      });
      host.append(el('label', { class: 'field' }, [el('span', { text: label }), inp]));
    }
  }
  host.append(el('h3', { text: 'Spec JSON' }));
  const ta = el('textarea', { id: 'spec-json', spellcheck: 'false' });
  ta.value = JSON.stringify(state.spec, null, 2);
  host.append(ta);
  const file = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    try { applySpec(JSON.parse(await file.files[0].text())); } catch (e) { alert('Could not read spec JSON: ' + e.message); }
  });
  host.append(el('div', { class: 'row' }, [
    button('Apply JSON', () => { try { applySpec(JSON.parse(ta.value)); } catch (e) { alert('Invalid JSON: ' + e.message); } }),
    button('Export JSON', () => {
      const blob = new Blob([JSON.stringify(state.spec, null, 2)], { type: 'application/json' });
      const a = el('a', { href: URL.createObjectURL(blob), download: 'hubble-sm4-spec.json' });
      document.body.append(a); a.click(); a.remove();
    }),
    button('Import JSON', () => file.click()),
    button('Reset', () => applySpec(cloneSpec(DEFAULT_SPEC))),
    file,
  ]));
}
function applySpec(spec) {
  if (!spec || !spec.hull || !spec.bays || !spec.radialInstruments || !spec.axialInstruments) {
    alert('This JSON is not a Hubble spec (missing hull, bays or instrument lists).');
    return;
  }
  state.spec = spec;
  rebuild();
  buildViewUI();
  buildModelUI();
}
let rebuildTimer = null, envTimer = null;
function scheduleRebuild() { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(() => { rebuild(); buildViewUI(); }, 150); }
function scheduleEnv() { clearTimeout(envTimer); envTimer = setTimeout(updateEnvironment, 60); }

function buildAboutUI() {
  const host = $('tab-about');
  host.innerHTML = '';
  host.append(
    el('h3', { text: 'What this is' }),
    el('p', { text: 'An editable 3D model of the Hubble Space Telescope as it was configured after Servicing Mission 4 (STS-125, May 2009): WFC3 in the radial bay, COS in the axial bay, ACS, STIS and NICMOS, three FGS, SA3 rigid solar arrays, NOBL blankets on bays 1, 5, 7, 8, 9 and 10, and the Soft Capture Mechanism on the aft bulkhead.' }),
    el('h3', { text: 'Axes' }),
    el('p', { text: 'X = V2 (solar-array masts), Y = V3 (high-gain antenna masts), Z = V1 (optical axis, aperture at +Z). Origin at the aft face of the aft shroud. Units are metres.' }),
    el('h3', { text: 'Sources' }),
  );
  for (const [k, v] of Object.entries(SOURCES)) host.append(el('p', { class: 'src' }, [el('b', { text: k + ': ' }), el('span', { text: v })]));
  host.append(
    el('h3', { text: 'Documented vs estimated' }),
    el('p', { text: 'Segment lengths, diameters, bay sizes, the bay list and instrument complement are documented. Mast positions, boom lengths, dish and vent sizes, the SCRS ring diameter, hinge edges and the clock positions of the instruments are estimated from photographs or assumed; each is marked in src/spec.js and can be edited here.' }),
    el('h3', { text: 'Controls' }),
    el('p', { text: 'Drag to rotate, wheel to zoom, right-drag to pan. Click a door to select it, double-click to open or close. Keys: O open selected, C close selected, X cutaway, L labels, R reset view.' }),
  );
}

// labels
function buildLabelElements() {
  const host = $('labels');
  host.innerHTML = '';
  for (const L of model.labels) {
    L.el = el('div', { class: 'lbl lbl-' + L.kind, text: L.name });
    host.append(L.el);
  }
}
const tmpV = new THREE.Vector3();
function updateLabels() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dist = camera.position.distanceTo(controls.target);
  const L0 = model.layout;
  const opticsVisible = state.cutaway || (camera.position.z > L0.zTop + 1 && getPanel('apertureDoor').value > 30);
  for (const L of model.labels) {
    let show = state.labels;
    if (show && (L.kind === 'bay' || L.kind === 'detail' || L.kind === 'instrument') && dist > 32) show = false;
    if (show && L.kind === 'optics' && !opticsVisible) show = false;
    const p = typeof L.pos === 'function' ? L.pos() : L.pos;
    if (show) {
      const r2 = p.x * p.x + p.y * p.y;
      if (r2 > 0.04) {
        tmpV.copy(camera.position).sub(p);
        if ((p.x * tmpV.x + p.y * tmpV.y) / Math.sqrt(r2) < 0) show = false;
      }
    }
    if (show) {
      tmpV.copy(p).project(camera);
      if (tmpV.z > 1 || tmpV.z < -1 || Math.abs(tmpV.x) > 1.02 || Math.abs(tmpV.y) > 1.02) show = false;
      else L.el.style.transform = 'translate(' + Math.round((tmpV.x * 0.5 + 0.5) * w) + 'px,' + Math.round((-tmpV.y * 0.5 + 0.5) * h) + 'px)';
    }
    L.el.style.display = show ? '' : 'none';
  }
}

// ------------------------------------------------------------------ events
let downPos = null;
canvas.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
  const hit = pick(e.clientX, e.clientY);
  if (hit && hit.panel) {
    if (e.shiftKey) toggleSelect(hit.panel); else { state.selected.clear(); toggleSelect(hit.panel, true); }
  } else if (!e.shiftKey) { state.selected.clear(); syncSelectedOutlines(); for (const p of model.panels) if (p.ui) p.ui.cb.checked = false; showCard(); }
});
canvas.addEventListener('dblclick', (e) => {
  const hit = pick(e.clientX, e.clientY);
  if (hit && hit.panel) togglePanel(hit.panel);
});
canvas.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.dirty = true; });
canvas.addEventListener('pointerleave', () => { pointer.dirty = false; if (state.hovered) { state.hovered = null; syncSelectedOutlines(); } $('hover').textContent = ''; });
const pointer = { x: 0, y: 0, dirty: false, t: 0 };
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === 'o') setSelected(true);
  else if (k === 'c') setSelected(false);
  else if (k === 'x') { state.cutaway = !state.cutaway; model.setCutaway(state.cutaway); syncViewUI(); }
  else if (k === 'l') { state.labels = !state.labels; const c = $('chk-labels'); if (c) c.checked = state.labels; }
  else if (k === 'r') setView('overview');
});
for (const b of document.querySelectorAll('#tabs button')) {
  b.addEventListener('click', () => {
    for (const o of document.querySelectorAll('#tabs button')) o.classList.toggle('on', o === b);
    for (const s of document.querySelectorAll('.tab')) s.classList.toggle('on', s.id === 'tab-' + b.dataset.tab);
  });
}
$('toggle-side').addEventListener('click', () => side.classList.toggle('closed'));
side.addEventListener('transitionend', resize);
window.addEventListener('resize', resize);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  buildComposer();
  // keep the telescope centred in the area to the left of the side panel
  const open = !NOUI && !side.classList.contains('closed') && getComputedStyle(side).display !== 'none';
  const sideW = open ? side.getBoundingClientRect().width : 0;
  if (sideW > 0) {
    camera.aspect = (w + sideW) / h;
    camera.setViewOffset(w + sideW, h, sideW, 0, w, h);
  } else {
    camera.clearViewOffset();
    camera.aspect = w / h;
  }
  camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------ loop
let last = performance.now(), fps = 0, frameNo = 0, lastStatus = 0;
function step(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.1, Math.max(0, raw));   // the animation step is clamped, the frame rate is not
  last = now;
  if (raw > 0) fps = fps ? fps * 0.92 + (1 / raw) * 0.08 : 1 / raw;
  frameNo++;

  // panels ease toward their targets
  const k = 1 - Math.exp(-dt * 4.5);
  for (const p of model.panels) {
    const t = state.targets[p.id];
    if (Math.abs(t - p.value) > 0.02) {
      p.set(p.value + (t - p.value) * k);
      if (Math.abs(t - p.value) < 0.05) p.set(t);
    }
    if (p.ui && frameNo % 6 === 0) syncPanelUI(p);
    if (p.cardUI) { p.cardUI.val.textContent = Math.round(p.value) + '°'; if (document.activeElement !== p.cardUI.rng) p.cardUI.rng.value = p.value; }
  }
  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dt / 0.7);
    const e = camTween.t * camTween.t * (3 - 2 * camTween.t);
    camera.position.lerpVectors(camTween.p0, camTween.p1, e);
    controls.target.lerpVectors(camTween.t0, camTween.t1, e);
    if (camTween.t >= 1) camTween = null;
  }
  controls.update();

  // hover picking, a few times per second
  if (pointer.dirty && now - pointer.t > 110) {
    pointer.t = now;
    pointer.dirty = false;
    const hit = pick(pointer.x, pointer.y);
    const hov = hit && hit.panel ? hit.panel : null;
    if (hov !== state.hovered) { state.hovered = hov; syncSelectedOutlines(); }
    canvas.style.cursor = hov ? 'pointer' : '';
    $('hover').textContent = hit && hit.label ? hit.label : '';
  }
  render();
}
function render() {
  const d = camera.position.distanceTo(controls.target);
  camera.near = Math.max(0.05, d * 0.02);
  camera.far = Math.max(d + 120, 320);
  camera.updateProjectionMatrix();
  stars.position.copy(camera.position);
  stars.visible = state.stars;
  // The primary mirror reflects the scene from a second camera, which doubles
  // the draw calls; skip that pass while the mirror cannot be seen.
  const L = model.layout, cp = camera.position;
  const inTube = cp.z > L.zP - 0.5 && cp.z < L.zTop + 0.3 && cp.x * cp.x + cp.y * cp.y < (L.rFs + 0.1) * (L.rFs + 0.1);
  model.setMirrorActive(getPanel('apertureDoor').value > 0.01 || state.cutaway || state.ghost < 0.999 || state.fwdGhost < 0.999 || inTube);
  renderer.info.reset();
  if (composer) composer.render(); else renderer.render(scene, camera);
  updateLabels();
  // The status line refreshes on a timer rather than every tenth frame, so it still updates
  // when the browser renders slowly (software rendering, very large windows).
  const nowMs = performance.now();
  if (frameNo <= 1 || nowMs - lastStatus > 400) {
    lastStatus = nowMs;
    const i = renderer.info.render;
    $('status').textContent = (TEST ? 'test mode' : fps.toFixed(0) + ' fps') + ' · ' + i.calls + ' draws · ' + (i.triangles / 1000).toFixed(0) + 'k tris · ' + d.toFixed(1) + ' m';
  }
}
function loop(now) { step(now); requestAnimationFrame(loop); }

// ------------------------------------------------------------------ init
updateEnvironment();
rebuild();
buildViewUI();
buildModelUI();
buildAboutUI();
resize();
setView('overview', true);
if (!TEST) requestAnimationFrame(loop); else render();

// ------------------------------------------------------------------ test hooks
window.hubble = {
  ready: true,
  get model() { return model; },
  get spec() { return state.spec; },
  camera, controls, renderer, scene, state,
  THREE: { Vector3: THREE.Vector3, Raycaster: THREE.Raycaster, PerspectiveCamera: THREE.PerspectiveCamera, MeshBasicMaterial: THREE.MeshBasicMaterial, Color: THREE.Color },
  setPanel, togglePanel, setSelected, setAll, setView, views,
  probe: (origin, direction) => {
    const rc = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction).normalize());
    for (const hit of rc.intersectObject(model.root, true)) {
      let o = hit.object, vis = true;
      while (o) { if (!o.visible) vis = false; o = o.parent; }
      if (!vis) continue;
      return { point: [hit.point.x, hit.point.y, hit.point.z], distance: hit.distance, label: hit.object.userData.label || '', panel: hit.object.userData.panelId || null };
    }
    return null;
  },
  getPanel: (id) => { const p = getPanel(id); return p ? { id: p.id, name: p.name, value: p.value, max: p.max, target: state.targets[p.id] } : null; },
  panels: () => model.panels.map((p) => ({ id: p.id, name: p.name, kind: p.kind, value: p.value, max: p.max, target: state.targets[p.id] })),
  setCutaway: (v) => { state.cutaway = !!v; model.setCutaway(state.cutaway); syncViewUI(); },
  setGhost: (a, f) => { state.ghost = a; setGhost(M.ghostable, a); if (f !== undefined) { state.fwdGhost = f; setGhost(M.ghostFwd, f); } },
  setSun: (az, elv) => { state.sunAz = az; state.sunEl = elv; updateEnvironment(); },
  setStars: (v) => { state.stars = !!v; },
  setLabels: (v) => { state.labels = !!v; },
  select: (ids) => { state.selected = new Set(ids); syncSelectedOutlines(); showCard(); },
  setCamera: (pos, target) => { camera.position.set(...pos); controls.target.set(...target); controls.update(); },
  render: () => { render(); return renderer.info.render.triangles; },
  // render from an explicit camera without the orbit controls (photo comparison)
  renderWith: (cam) => {
    stars.position.copy(cam.position); stars.visible = state.stars; model.setMirrorActive(false); renderer.info.reset();
    if (composer) { renderPass.camera = cam; composer.render(); renderPass.camera = camera; } else renderer.render(scene, cam);
  },
  supersample: () => ({ on: !!composer, factor: composer ? SS : 1, msaa: 4, capped: ssCapped, maxPx: MAX_SS_PX }),
  setSupersample: (on) => { state.ssaa = !!on; buildComposer(); },
  step: (ms) => step(performance.now() + (ms || 0)),
  project: (name) => {
    const p = model.anchors[name];
    if (!p) return null;
    const v = p.clone().project(camera);
    return { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight, z: v.z };
  },
  projectPoint: (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight, z: v.z };
  },
  layout: () => model.layout,
  measure: () => model.measure(),
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
};
