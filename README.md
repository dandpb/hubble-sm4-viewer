# Hubble Space Telescope — post-SM4 (2009) editable 3D model

An editable, parametric 3D model of the Hubble Space Telescope as it was configured
after Servicing Mission 4 (STS-125, May 2009), with a standalone HTML viewer.

**Open `dist/hubble-sm4.html` in a browser.** The file is self-contained: no network
access, no installation, no external assets.

**Live viewer:** <https://vpoqaovs8idqg.space.mcode.io> — the same standalone file, hosted.

## What is modelled

- **Hull**: aft shroud, equipment section with its ten bays and two trunnion bays, conical
  flare, forward shell and light shield, each at its documented length and diameter.
- **Post-SM4 hardware**: WFC3 in the radial bay, COS in the axial bay, ACS, STIS and
  NICMOS, three FGS, the SA3 rigid solar arrays, New Outer Blanket Layers on bays 1, 5,
  7, 8, 9 and 10, and the Soft Capture and Rendezvous System on the aft bulkhead.
- **Optics**: 2.4 m primary mirror with its central baffle, metering truss, 0.3 m secondary
  mirror with housing, baffle and spider, ten light-shield baffles, pick-off mirrors and
  the focal plane.
- **Photo-matched exterior details**: NASA logotype on the light shield, the black thermal
  patch around the forward low-gain antenna with its waveguide, the three Fixed Head Star
  Tracker apertures on the aft shroud (all on the −V3 side), gold handrails on the
  sun-facing side of the aperture door, and the 4 × 2 solar-array panel layout with the
  mast and V-braces.
- **Materials**: crinkled aluminised blankets, flat silvered aft-shroud panels with taped
  seams, NOBL panels, gold-anodised handrails, anodised structure, gallium-arsenide solar
  cells, and a primary mirror that reflects the scene (secondary baffle, truss, tube wall
  and the Earth limb through the aperture).

## Viewer

| Tab | What it does |
| --- | --- |
| **Panels** | Open or close the 19 movable panels: aperture door, ten bay doors, four radial instrument doors, four axial instrument doors. Each has a button and a slider; tick several to act on them as a group. |
| **View** | Camera presets (Overview, Aperture & optics, Aft bulkhead, Equipment section, Solar array, High-gain antenna, Radial bay, Axial bay, −V3 side, Cutaway), cutaway wedge, labels, stars, auto-rotate, 2x supersampling, hull opacity, solar-array and antenna mechanisms, sun direction and exposure. |
| **Model** | Change any dimension and the model rebuilds live. Export the spec as JSON, import a JSON spec, or reset. |
| **About** | Sources for every documented value, and what is estimated or assumed. |

Controls: drag to rotate, wheel to zoom, right-drag to pan. Click a door to select it,
double-click to open or close it. Keys: `O` open selected, `C` close selected,
`X` cutaway, `L` labels, `R` reset view.

The scene is rendered at twice the canvas size with 4x MSAA and resolved down to the canvas
(the *Supersample 2x* checkbox in the View tab, or `?ss=1` in the URL to switch it off).
That removes the edge crawl on thin hardware such as handrails and array frames during slow
camera moves, at about twice the fill cost. Above 8 megapixels of supersampled target the
checkbox switches itself off: a 4x MSAA half-float target of that size would ask for more
memory than a browser can be expected to give.

## Editing the model

Everything is derived from `src/spec.js`; the viewer rebuilds the model from that object.

| File | Contents |
| --- | --- |
| `src/spec.js` | Every dimension, angle and list. Each value is marked `[DOC]` (documented in a NASA source), `[PHOTO]` (estimated from a NASA photograph) or `[ASSUME]` (modelling assumption). `SOURCES` holds the citations. |
| `src/model.js` | Builds the scene graph from the spec: hull, panels, optics, arrays, antennas, bulkhead. |
| `src/materials.js` | Material library. |
| `src/textures.js` | Procedural textures (generated on canvas at start-up). |
| `src/geom.js` | Geometry helpers. |
| `src/viewer.js` | Renderer, camera, panel animation, UI and test hooks. |

Rebuild the standalone file after editing:

```
npm install
npm run build        # writes dist/hubble-sm4.html
```

## Tools

| Command | Purpose |
| --- | --- |
| `node tools/build.mjs` | Bundle the sources into `dist/hubble-sm4.html`. |
| `node tools/verify.mjs [--diff <dir>] [--quick] [--only <text>] [--pairs] [--interactive] [--no-photo] [--figures]` | Measure the built model, check every panel through its travel, run the flicker probes, measure the render against the reference photograph for every panel state, and run the interactive pass. Writes `docs/verification-report.json`; `--figures` also writes the overlay and the render figure. |
| `node tools/photo-check.mjs [--debug] [--figures] [--json <file>]` | The photograph comparison on its own: fits the camera to `reference/commons-02.jpg`, renders the model at the photograph resolution and measures silhouette, landmarks and tone. Writes nothing unless `--figures` or `--json` is given. |
| `tools/photo-data.json` | Every measurement setting of the photograph comparison: detection windows, thresholds, fit ranges, tolerances, and the reason for each of them. |
| `node tools/shots.mjs <outDir> [shots.json]` | Render screenshots with headless Chromium. |
| `node tools/eval.mjs "<expression using h>"` | Evaluate an expression against the page's `window.hubble` test API. |
| `node tools/report.mjs` | Write `docs/VERIFICATION.md` from the verification report. |
| `node tools/contact.mjs`, `crop.mjs` | Contact sheets and crops for comparing renders with the reference photographs. |
| `node tools/render-pdf.mjs`, `pdf-text.mjs`, `silhouette.mjs` | Helpers used to read the reference PDFs and measure the reference photographs. |

The screenshot and verification tools drive Playwright's Chromium; set `CHROMIUM_PATH` if
it is not in the default Playwright cache.

## Verification

`npm run verify` regenerates `docs/verification-report.json`. `docs/VERIFICATION.md`
summarises the results. It covers four things: the geometry and panel checks, the flicker
probes, the interactive pass (the page render loop answering input), and the measurement
against `reference/commons-02.jpg`, where the camera is fitted to the photograph and the
render is compared with it at the photograph own resolution, once for every panel state, on
the stations the camera was not fitted to.

`node tools/photo-check.mjs` runs the photograph comparison alone and writes nothing unless
`--figures` or `--json` is given, so a read-only consumer can run it.

## Reference material

`reference/` holds the NASA material used to build and check the model: STS-125 and
on-orbit photographs (NASA images, public domain), the NASA HST systems guide
(`HST-systems.pdf`) and the NASA/STScI paper-model instructions (`paper-model.pdf`).

`shots/ref-*.png` are crops of those photographs, cut by hand with `node tools/crop.mjs` while
matching the model to them; they are not model renders and no tool regenerates them.
`ref-02-aft.png` is the aft bulkhead end of `commons-02.jpg` and `ref-02-front.png` its
aperture end.
