// Writes docs/VERIFICATION.md from docs/verification-report.json plus the photo-comparison notes.
// usage: node tools/report.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SPEC } from '../src/spec.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = JSON.parse(fs.readFileSync(path.join(root, 'docs/verification-report.json'), 'utf8'));
const S = DEFAULT_SPEC;
const DATA = JSON.parse(fs.readFileSync(path.join(root, 'tools/photo-data.json'), 'utf8'));
const tol = DATA.tolerances;
const out = [];
const L = (s = '') => out.push(s);
const yn = (b) => (b ? 'pass' : 'FAIL');
const sci = (v) => (v === 0 ? '0' : Number(v).toExponential(2));
const flickPass = (f) => {
  if (f.mode === 'static') return f.max === 0;
  if (f.mode === 'micro') return f.fracBig <= 1e-3;
  if (f.mode === 'orbit') return f.multiFrac <= 1e-3;
  return f.multiBgFrac <= 1e-3 && f.spike <= 3;
};

L('# Verification');
L();
L('Generated from `docs/verification-report.json` by `node tools/report.mjs`. The report is written by');
L('`node tools/verify.mjs`, which loads `dist/hubble-sm4.html` in headless Chromium and measures the');
L('built model by ray casting and by reading back rendered frames.');
L();
L('- Report generated: ' + r.generated + ' (viewport ' + r.viewport + ')');
L('- Geometry checks: ' + r.geometry.rows.filter((x) => x.pass).length + ' of ' + r.geometry.rows.length + ' pass');
L('- Panel checks: ' + r.panels.filter((x) => x.pass).length + ' of ' + r.panels.length + ' pass');
L('- Door pairs that intersect in any of the ' + Object.keys(r.doorIntersections).length + ' tested states: ' + Object.values(r.doorIntersections).reduce((s, p) => s + p.length, 0));
L('- Flicker probes: ' + r.flicker.filter(flickPass).length + ' of ' + r.flicker.length + ' pass with supersampling, ' + (r.flickerNoSupersample || []).filter(flickPass).length + ' of ' + (r.flickerNoSupersample || []).length + ' without it');
L('- Failures listed in the report: ' + r.summary.failures.length);
L();
if (r.summary.failures.length) { L('## Failures'); L(); for (const f of r.summary.failures) L('- ' + f); L(); }
L('## Geometry');
L();
L('Measured on the mesh by ray casting. Hull radii are measured between the hull and the appendages;');
L('lengths are measured with the aperture door closed.');
L();
L('| Check | Measured | Expected | Unit | Result | Basis |');
L('| --- | --- | --- | --- | --- | --- |');
for (const g of r.geometry.rows) L('| ' + g.name + ' | ' + g.value + ' | ' + g.lo + ' to ' + g.hi + ' | ' + g.unit + ' | ' + yn(g.pass) + ' | ' + g.note + ' |');
L();
const m = r.geometry.measure;
L('Bounding boxes: hull z from ' + m.hullZMin + ' to ' + m.hullZMax + ' m; solar array wing ' + m.wingLength + ' m long, ' + m.wingWidth + ' m wide, inner edge at x = ' + m.wingInnerEdge + ' m; antenna dish ' + m.dishDiameter + ' m.');
L();
L('## Panels');
L();
L('Each panel is stepped through its travel. *Rigid* is the largest change in a vertex distance from');
L('the hinge axis and *slide* the largest change along it, both in metres: together they show the panel');
L('rotates about its hinge without deforming. *Clearance* is the smallest distance from the hull envelope');
L('to any vertex during the travel, and *mast* the smallest distance to a solar-array or antenna mast.');
L();
L('| Panel | Kind | Max (deg) | Rigid (m) | Slide (m) | Opens outward | Clearance (m) | Mast (m) | Round trip (m) | Closed fit | Result |');
L('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const p of r.panels) L('| ' + p.name + ' | ' + p.kind + ' | ' + p.max + ' | ' + p.rigid + ' | ' + p.slide + ' | ' + yn(p.outward) + ' | ' + p.clearance + ' | ' + p.mast + ' | ' + p.roundTrip + ' | ' + (p.fit ? yn(p.fit.pass) : 'n/a') + ' | ' + yn(p.pass) + ' |');
L();
L('Closed fit compares the closed door with the opening it covers (width, length, how far it stands');
L('proud of the hull, and axial position). The aperture door is a disc and has no rectangular fit check;');
L('its diameter is in the geometry table.');
L();
L('## Door intersections');
L();
L('Oriented bounding boxes of all ' + r.panels.length + ' panels are tested pairwise in six states. A pair is reported when');
L('the boxes overlap.');
L();
L('| State | Intersecting pairs |');
L('| --- | --- |');
for (const [mode, pairs] of Object.entries(r.doorIntersections)) L('| ' + mode + ' | ' + (pairs.length ? pairs.join(', ') : 'none') + ' |');
L();
L('## Instruments');
L();
L('Each science instrument must stay inside the aft-shroud skin when its door is open.');
L();
L('| Door | Instrument | Outer radius (m) | z range (m) | Result |');
L('| --- | --- | --- | --- | --- |');
for (const i of r.instruments) L('| ' + i.id + ' | ' + i.name + ' | ' + i.rMax + ' | ' + i.zMin + ' to ' + i.zMax + ' | ' + yn(i.pass) + ' |');
L();
L('## Flicker');
L();
L('Frames are rendered and read back at ' + r.viewport + ' with stars and labels off. Luminance is compared');
L('frame by frame (0 to 255).');
L();
if (r.supersample) {
  L('Anti-aliasing: ' + r.supersample.msaa + 'x MSAA' + (r.supersample.on ? ', plus ' + r.supersample.factor + 'x supersampling: the scene is rendered at ' + r.supersample.factor + ' times the canvas size and resolved down to it' : ' (supersampling off)') + '.');
  L();
}
L('Every probe starts from the same state: stars and labels off, hull opaque, all panels closed unless the');
L('view preset opens them, and the default sun (azimuth 40, elevation 28) unless the preset names its own.');
L();
L('- **static**: two renders of the same state must be identical (largest difference 0).');
L('- **micro**: a camera move of 0.1 mm sideways must not change more than 0.1 % of pixels by more than 24 levels.');
L('- **orbit**: 24 steps of 0.03 degrees around the target. A pixel that gets brighter and then darker (or the reverse) by more than 12 levels in two consecutive steps is a flip; pixels that flip three or more times are flicker. At most 0.1 % of pixels may do so.');
L('- **panel**: the door is eased through its travel in 20 steps. Only pixels the door never covers are counted, so a handrail sweeping across the image is not mistaken for flicker. At most 0.1 % of those pixels may flip three or more times, and the largest frame-to-frame change must stay within 3 times the median.');
L();
const flickHead = '| Probe | Mode | Frames | Mean change | Largest share of pixels changing by more than 24 levels | Largest change | Pixels flipping repeatedly | Result |';
const flickSep = '| --- | --- | --- | --- | --- | --- | --- | --- |';
const flickRow = (f) => {
  const rep = f.mode === 'panel' ? f.multiBg + ' outside the door sweep (' + sci(f.multiBgFrac) + '), ' + f.multiSwept + ' inside' : f.multi + ' (' + sci(f.multiFrac) + ')';
  return '| ' + f.name + ' | ' + f.mode + ' | ' + f.frames + ' | ' + f.mean + ' | ' + sci(f.fracBig) + ' | ' + f.max + ' | ' + rep + ' | ' + yn(flickPass(f)) + ' |';
};
L(flickHead);
L(flickSep);
for (const f of r.flicker) L(flickRow(f));
L();
const panelProbes = r.flicker.filter((f) => f.mode === 'panel');
if (panelProbes.length) {
  L('Panel-motion spike factors (largest frame-to-frame change divided by the median): ' + panelProbes.map((f) => f.name + ' ' + f.spike).join(', ') + '.');
  L();
}
L('The per-frame change of every probe is stored in the report under `flicker[].pairs`. With `--diff <dir>`');
L('the tool also writes the largest frame difference and a map of repeatedly flipping pixels for each probe.');
L();
if (r.flickerNoSupersample && r.flickerNoSupersample.length) {
  L('### The same probes without supersampling');
  L();
  L('Above 8 megapixels of supersampled target the viewer switches supersampling off by itself, so this is the configuration most desktops run. The gate has to hold there too, and it is measured here at the same viewport.');
  L();
  L(flickHead);
  L(flickSep);
  for (const f of r.flickerNoSupersample) L(flickRow(f));
  L();
  const worstOrbit = r.flickerNoSupersample.filter((f) => f.mode === 'orbit').sort((a, b) => b.multiFrac - a.multiFrac)[0];
  if (worstOrbit) { L('Largest orbit flicker without supersampling: ' + worstOrbit.name + ' ' + sci(worstOrbit.multiFrac) + ' against a gate of 1e-3.'); L(); }
}
if (r.logs && r.logs.length) { L('## Page log'); L(); L('```'); for (const l of r.logs) L(l); L('```'); L(); }

// ---------------------------------------------------------------- photograph
const pc = r.photoCheck;
L('## Measured against the photograph');
L();
if (!pc) {
  L('Not run in this report. `node tools/verify.mjs` renders `reference/commons-02.jpg` at its own');
  L('resolution for every panel state and measures the render against it.');
  L();
} else {
  L('`reference/commons-02.jpg` (NASA STS-125, public domain) is the reference. The camera is fitted to');
  L('the photograph: the aft bulkhead disc and the light-shield rim give it and the aft-shroud silhouette');
  L('refines it. The model is then rendered at the resolution of the photograph from that camera, once for');
  L('every panel state, and the render is measured against the photograph. Nothing in the tables below is');
  L('typed in.' + (pc.overlay ? ' `' + pc.overlay + '` and `' + pc.render + '` are the overlay and the render, written by `verify.mjs --figures`.' : ' The overlay and the render figures are written only by `verify.mjs --figures`.'));
  L();
  L('- The photograph is ' + pc.buffer[0] + ' x ' + pc.buffer[1] + ' px, so its ' + 2 + 'x supersampled target would be ' + (pc.buffer[0] * 2 * pc.buffer[1] * 2 / 1e6).toFixed(1) + ' megapixels and the viewer renders this measurement without supersampling (the cap is 8 megapixels); against a supersampled render the hull edge moves by at most one pixel.');
  L('- Camera: focal length ' + pc.camera.F.toFixed(0) + ' px, ' + pc.camera.distanceToAftBulkhead + ' m from the aft bulkhead, ' + pc.camera.scaleAtAftBulkhead + ' px per metre there.');
  L('- Light: sun azimuth ' + pc.sun.az + ' deg, elevation ' + pc.sun.el + ' deg, read off the photograph. Hull shading against the photograph at that light: rank correlation ' + pc.sun.shading.spearman + ' (diagnostic, not a gate).');
  L('- Tolerances, fixed before the first run: hull silhouette p90 ' + tol.silhouetteMetres + ' m, landmarks ' + tol.landmarkMetres + ' m, tone rank ' + tol.toneRank + '.');
  L('- The camera is fitted to ' + pc.fit.stations + ' stations; the silhouette is gated on the ' + pc.states[0].silhouette.heldOut.n + ' stations it was not fitted to (held out), and the fitted stations are reported beside them.');
  L();
  L('| Panel state | Fitted p90 (m) | Held-out p90 (m) | Held-out max (m) | Held-out within ' + tol.silhouetteMetres + ' m | Landmarks | Tone rank | Pixels changed | Result |');
  L('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const st of pc.states) {
    const s = st.silhouette;
    L('| ' + st.name + ' | ' + s.fit.p90.toFixed(3) + ' of ' + s.fit.n + ' | ' + s.heldOut.p90.toFixed(3) + ' of ' + s.heldOut.n + ' | ' + s.heldOut.max.toFixed(3) + ' | ' + (s.heldOut.share * 100).toFixed(1) + ' % | ' + yn(st.pass.landmarks) + ' | ' + st.tone.spearman.toFixed(3) + ' | ' + st.changedPixels + ' | ' + yn(st.pass.silhouette && st.pass.landmarks && st.pass.tone) + ' |');
  }
  L();
  const s0 = pc.states[0].silhouette;
  const un = s0.unmeasurable;
  L('### Stations the photograph cannot show a contour at');
  L();
  L(pc.fit.occludedStations + ' photographed stations show material between the detected edge and the sky: the hull skin in shadow, a boom, a handrail. The detected edge there is a lit and shadow boundary or the edge of hardware, not the hull contour, so those stations are measured and published instead of gated. Measured anyway, ' + un.stations + ' of them would give p90 ' + un.p90.toFixed(3) + ' m and max ' + un.max.toFixed(3) + ' m against the tolerance of ' + tol.silhouetteMetres + ' m. The rule is a measurement setting read off the photograph (`shadowWhy` in `tools/photo-data.json`), not a tolerance change.');
  L();
  L('| x | Side | Photo edge (px) | Model edge (px) | Deviation (m) | Material outward of the edge |');
  L('| --- | --- | --- | --- | --- | --- |');
  for (const r of un.rows) L('| ' + r.x + ' | ' + r.side + ' | ' + r.photoY + ' | ' + r.modelY + ' | ' + r.m.toFixed(3) + ' | run of ' + r.run + ' rows starting ' + r.runStart + ' px out, peak at y ' + r.peakRow + ', ' + r.over + ' levels above the local sky |');
  L();
  L('Other stations are left out with their own reason: ' + s0.skippedByModelHardware + ' stations carry model hardware that stands proud of the hull skin (x ' + s0.modelHardwareRanges.map((q) => q[0] + (q[1] !== q[0] ? ' to ' + q[1] : '')).join(', ') + '), and ' + pc.fit.protrusionStations + ' photographed stations are protrusions standing on the hull rather than the hull itself. In a panel state a station is also skipped when the panel moved the hull edge in its column: ' + pc.states.map((st) => st.name + ' ' + st.silhouette.skippedByPanel).join(', ') + ' stations skipped. The render is compared with the analytic hull at ' + s0.renderVsAnalytic.n + ' stations: largest difference ' + s0.renderVsAnalytic.maxPx + ' px.');
  L();
  L('In the overlay figure the stations are drawn in yellow, the ones whose edge moves between the two edge levels in orange, the protrusions in purple and the ones with material outward of the edge in red.');
  L();
  L('### How much the gate depends on the rule');
  L();
  L('The camera fit does not use the constants of the rule, so every variant below is evaluated on the same deviations: only the set of gated stations changes. The chosen value is marked, and the table shows where the gate would fail.');
  L();
  L('| Constant | Value | Stations excluded | Held-out stations gated | Held-out p90 (m) | Held-out max (m) | Gate |');
  L('| --- | --- | --- | --- | --- | --- | --- |');
  for (const key of Object.keys(pc.sensitivity)) {
    for (const v of pc.sensitivity[key]) {
      L('| ' + key + (v.value === DATA.thresholds[key] ? ' (chosen)' : '') + ' | ' + v.value + ' | ' + v.excluded + ' | ' + v.heldN + ' | ' + v.heldP90.toFixed(3) + ' | ' + v.heldMax.toFixed(3) + ' | ' + yn(v.pass) + ' |');
    }
  }
  L();
  if (r.photoCheckAblation) {
    const ab = r.photoCheckAblation;
    L('### The unmeasurable stations and the camera fit');
    L();
    L('The camera fit keeps using the stations the photograph cannot show a contour at, and that is a measured decision rather than a robustness argument. The same measurement with those stations removed from the fit gives focal length ' + ab.camera.F.toFixed(0) + ' px and ' + ab.camera.distanceToAftBulkhead + ' m from the aft bulkhead (instead of ' + pc.camera.F.toFixed(0) + ' px and ' + pc.camera.distanceToAftBulkhead + ' m), hull shading rank correlation ' + ab.sun.shading.spearman + ' (instead of ' + pc.sun.shading.spearman + '), and landmark distances ' + ab.states[0].landmarks.filter((m) => m.gated).map((m) => m.distM.toFixed(3)).join(' / ') + ' m against a tolerance of ' + tol.landmarkMetres + ' m. That run is a diagnostic, not a gate, and is stored under `photoCheckAblation` in the JSON report.');
    L();
  }
  if (pc.forwardExtent) {
    const fe = pc.forwardExtent;
    L('### The forward end');
    L();
    L('The silhouette stations start at x = ' + DATA.fit.checkRanges[0][0] + ', so the strip left of it is not compared station by station. Measured as an extent: the first column of the photograph that holds material is x = ' + fe.photoX + ', the first column of the model hull is x = ' + fe.hullX + ' (' + fe.scalePxPerM + ' px per metre there), so the gap is ' + fe.gapPx + ' px = ' + fe.gapM.toFixed(3) + ' m' + (fe.gapPx > 0 ? ', the model reaching further forward than the photograph shows material.' : '.'));
    L();
  }
  L('### Landmarks');
  L();
  L('The model outline of each documented feature is projected into the photograph and compared with the');
  L('feature detected in the photograph. An edge of a detected box that stops at its detection window');
  L('measures the window, not the feature; such edges are listed and left out of the distance. The two');
  L('solar-array wings are reported but not gated: the photographed wing boxes are clipped and differ');
  L('between the wings by 27 px, so no rigid model can match both.');
  L();
  L('| Feature | Model box x0, x1, y0, y1 (px) | Photo box x0, x1, y0, y1 (px) | Distance (m) | Window-limited edges | Result |');
  L('| --- | --- | --- | --- | --- | --- |');
  for (const k of pc.states[0].landmarks) {
    const res = k.gated ? yn(k.found && k.distM <= tol.landmarkMetres) : 'reported';
    L('| ' + k.name + ' | ' + k.modelBox.join(', ') + ' | ' + (k.photoBox ? k.photoBox.join(', ') : 'not found') + ' | ' + (Number.isFinite(k.distM) ? k.distM.toFixed(3) : 'n/a') + ' | ' + (k.limitedEdges && k.limitedEdges.length ? k.limitedEdges.join(', ') : 'none') + ' | ' + res + ' |');
  }
  L();
  L('### Tone');
  L();
  L('Each row is a patch of the named surface. The photo column is the mean luminance of the patch in the');
  L('photograph, the render column the same patch in the render at the same pixels. The gate is the rank');
  L('correlation of the two columns, not their absolute values.');
  L();
  L('| Patch | Photo (0 to 255) | Render (0 to 255) |');
  L('| --- | --- | --- |');
  for (const t of pc.states[0].tone.rows) L('| ' + t.id + ' | ' + t.photo.toFixed(1) + ' | ' + t.render.toFixed(1) + ' |');
  L();
  L('Rank correlation ' + pc.states[0].tone.spearman.toFixed(3) + ', tolerance ' + tol.toneRank + '. The landmark and tone values of every panel state are in `docs/verification-report.json` under `photoCheck.states`.');
  L();
}

// ---------------------------------------------------------------- interactive
if (r.interactive) {
  const it = r.interactive;
  L('## Interactive mode');
  L();
  L('The page a visitor gets is driven without the test flag: frames come from requestAnimationFrame,');
  L('input from real mouse, wheel and keyboard events, and the result is read from the state of the viewer');
  L('and from a screenshot of the canvas.');
  L();
  L('| Check | Measured | Result |');
  L('| --- | --- | --- |');
  L('| Side panel and controls | ' + it.ui.rows + ' panel rows, ' + it.ui.views + ' view buttons, status "' + it.ui.status + '" | ' + yn(it.pass.ui) + ' |');
  L('| Frame loop | ' + it.frames.rafIn6s + ' animation frames in 6 s (' + it.frames.fps + ' fps), ' + it.frames.rendererFrames + ' renderer frames | ' + yn(it.pass.frames) + ' |');
  L();
  L('The frame rate is that of headless Chromium with software rendering (SwiftShader) at 2x supersampling;');
  L('it is not the rate on a GPU. The check is that the page drives its own loop and responds to input.');
  L('| Orbit by dragging | azimuth ' + it.orbit.az0 + ' to ' + it.orbit.az1 + ' rad, polar ' + it.orbit.pol0 + ' to ' + it.orbit.pol1 + ' rad | ' + yn(it.pass.orbit) + ' |');
  L('| Zoom by wheel | distance ' + it.zoom.dist0 + ' to ' + it.zoom.dist1 + ' m | ' + yn(it.pass.zoom) + ' |');
  L('| Panel buttons | Close all: aperture door ' + it.panels.before.target + ' to ' + it.panels.afterCloseAll.target + ' deg; first panel button: ' + it.panels.afterOpen.target + ' of ' + it.panels.afterOpen.max + ' deg | ' + yn(it.pass.panels) + ' |');
  L('| Keyboard | cutaway ' + it.keyboard.cutaway0 + ' to ' + it.keyboard.cutaway1 + ' | ' + yn(it.pass.keyboard) + ' |');
  L('| Canvas | screenshot differs before and after: ' + it.canvasChanged + ' | ' + yn(it.pass.canvas) + ' |');
  L('| Console | ' + (it.logs.length ? it.logs.length + ' messages: ' + it.logs.join(' | ') : 'no warnings or errors') + ' | ' + yn(it.pass.logs) + ' |');
  L();
}

// ---------------------------------------------------------------- what the photographs show
const f = S.fhst, lg = S.logotype, lga = S.forwardLga, sa = S.solarArrays, ad = S.apertureDoor;
L('## What the photographs show and what the model does');
L();
L('Reference material is in `reference/`: STS-125 and on-orbit photographs (NASA images), the NASA HST');
L('systems guide (`HST-systems.pdf`) and the NASA/STScI paper-model instructions (`paper-model.pdf`).');
L('The numbers in the model column are read from `src/spec.js` by this script.');
L();
L('| Feature | What the reference shows | What the model does | Confidence |');
L('| --- | --- | --- | --- |');
L('| Logotype | `commons-02.jpg`: the NASA worm logotype on the light shield on the side away from the sun, letter tops toward the aperture; the paper model puts the logos in line with the three black circles on the aft shroud | Logotype on the light shield at azimuth ' + lg.phi + ' deg (-V3), ' + lg.centreFromTop + ' m aft of the rim, ' + lg.width + ' m wide by ' + lg.height + ' m | Position and size measured against the photograph; the letter strokes are drawn, not traced |');
L('| Forward low-gain antenna | `commons-02.jpg`: a black circular patch of about 1.55 m on the light shield with a white fitting at its centre and a silver waveguide running aft | Black patch of radius ' + lga.patchRadius + ' m at azimuth ' + lga.phi + ' deg, ' + lga.centreFromTop + ' m aft of the rim, with the antenna at its centre and a waveguide rod to the aft end of the forward shell | Position and size measured against the photograph |');
L('| Fixed Head Star Trackers | `commons-02.jpg`: three dark apertures on the aft shroud, two ovals either side of a centre line and a smaller round one forward of them; the systems guide places the three FHSTs on the -V3 side | Two oval apertures (' + (2 * f.ovalHalfAxial).toFixed(1) + ' m axial by ' + (2 * f.ovalHalfCirc).toFixed(1) + ' m) at ' + f.phi + ' plus or minus ' + f.ovalOffset + ' deg, z = ' + f.ovalZ + ' m, and a round one (' + (2 * f.roundRadius).toFixed(2) + ' m) at ' + (f.phi + f.roundOffset).toFixed(1) + ' deg, z = ' + f.roundZ + ' m | Shapes and stations measured against the photograph |');
L('| Solar arrays | `commons-02.jpg`: four panels in a row along the boom axis, each split into two sub-panels across the width; a mast through the wing to the outer edge; V-braces from the inner-edge centre to the outer edge at the first and last panel junctions; a light beige-grey back with orange square markers | ' + sa.panelsAlong + ' x ' + sa.subPanelsAcross + ' sub-panels, ' + sa.length + ' x ' + sa.width + ' m per wing, full-length mast, V-braces to the 1-2 and 3-4 junctions, beige back with orange markers along each sub-panel centre line | Documented overall size and panel count; layout and back from the photograph |');
L('| Aperture door | Systems guide: outside covered with solar-reflecting material, inside painted black, ' + ad.maxAngle + ' degrees maximum; `commons-02.jpg` shows only the black inner face, as a crescent beyond the light-shield rim | Bright, slightly crinkled sun-facing material; flat-black inside; four gold handrails; opens to ' + ad.maxAngle + ' degrees | Documented material and limit; handrail count and layout are assumed, not measured |');
L('| Aft bulkhead | `commons-01.jpg`: dark with a gold rim when in shadow; `commons-10.jpg` and `commons-02.jpg`: near-white panels with equipment when sunlit | Near-white taped panels with seams, patches and stencil numbers; the Aft bulkhead view puts the sun behind the telescope | Tone measured against `commons-02.jpg` |');
L('| Primary mirror | Servicing photographs show a mirror that reflects the Earth and the dark silhouette of the secondary baffle, not a painted disc | Planar reflection of the live scene: the secondary baffle, spider, truss and tube wall, and an Earth-limb sky seen through the aperture | Physics-based; the sky is a fixed gradient |');
L('| Hull blankets | `commons-02.jpg`: crinkled silver blankets on the forward shell and light shield, flat silvered panels with taped seams on the aft shroud between two dark axial stripes, smooth grey NOBL panels on the bay doors | Crinkled aluminised material on the forward shell and light shield, flat silvered panels with taped seams on the aft shroud, NOBL panels on bays 1, 5, 7, 8, 9 and 10 | Tone measured against `commons-02.jpg`; the dark axial stripes are not modelled |');
L();
L('### Not modelled or assumed');
L();
L('- The two dark axial stripes on the aft shroud in `commons-02.jpg` (about 133 to 143 deg and 202 to 214 deg, 0.2 to 2.4 m from the aft face) are not modelled.');
L('- The star-tracker apertures are dark surface patches with a 3 cm bezel, not openings with baffles; the photograph shows a rim and baffle rings inside each aperture.');
L('- The gold A-frame fittings seen either side of the antenna patch in `commons-02.jpg` are not modelled.');
L('- The mirror is a flat reflector at the vertex plane. The real surface is an f/57.6 paraboloid whose edge is 6 mm higher, which slightly enlarges the part of the mirror that reflects the sky.');
L('- The sky seen in the mirror is a fixed Earth-limb gradient on the +Z horizon; it is visible only to the mirror.');
L('- In `shots/optics.png` the sky covers only a patch of about 0.8 m radius on the 2.4 m mirror. A reflected ray leaving the mirror further out than that meets the light-shield baffles (1.2 m inner radius, the last of them 0.35 m below the rim) or the tube wall, which are painted flat black, so the rest of the mirror shows black hardware. The mirror is not dimmed: its shader multiplies the mirrored scene by about 0.9, the tint of the aluminised coating.');
L('- Clock positions of the individual instruments, hinge edges of the bay and instrument doors, and their opening limits are modelling assumptions, marked `[ASSUME]` in `src/spec.js`. The photograph cannot confirm them: no door outline is visible on the aft shroud in `commons-02.jpg`.');
L('- The count of orange markers on the array back and the layout of the door handrails are plausible choices, not measurements.');
L('- The worm logotype is drawn from the proportions of the logo, not traced from the photograph, so the logotype tone row differs from the photograph.');
L();
fs.writeFileSync(path.join(root, 'docs/VERIFICATION.md'), out.join('\n'), 'utf8');
console.log('wrote docs/VERIFICATION.md (' + out.length + ' lines)');
