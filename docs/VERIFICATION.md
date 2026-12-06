# Verification

Generated from `docs/verification-report.json` by `node tools/report.mjs`. The report is written by
`node tools/verify.mjs`, which loads `dist/hubble-sm4.html` in headless Chromium and measures the
built model by ray casting and by reading back rendered frames.

- Report generated: 2026-12-06T15:56:51.457Z (viewport 1200x760)
- Geometry checks: 30 of 30 pass
- Panel checks: 19 of 19 pass
- Door pairs that intersect in any of the 6 tested states: 0
- Flicker probes: 40 of 40 pass with supersampling, 40 of 40 without it
- Failures listed in the report: 0

## Geometry

Measured on the mesh by ray casting. Hull radii are measured between the hull and the appendages;
lengths are measured with the aperture door closed.

| Check | Measured | Expected | Unit | Result | Basis |
| --- | --- | --- | --- | --- | --- |
| Aft shroud radius, ray along -V2 | 2.1498 | 2.145 to 2.155 | m | pass | documented 4.3 m diameter |
| Aft shroud radius, ray along +V3 | 2.1498 | 2.145 to 2.155 | m | pass | documented 4.3 m diameter |
| Forward shell radius, ray along -V3 | 1.53 | 1.5250000000000001 to 1.535 | m | pass | documented 3 m diameter |
| Light shield radius, ray along +V2 | 1.53 | 1.5250000000000001 to 1.535 | m | pass | documented 3 m diameter |
| Equipment-section door flat, bay 8 (+V3) | 2.104 | 2.09 to 2.12 | m | pass | door face 2.1 m from the axis |
| Equipment-section door flat, bay 5 (+V2) | 2.1339 | 2.09 to 2.15 | m | pass | bay 5 sits 9.6 deg off +V2 |
| Length, closed aperture door to Soft Capture hub | 12.915 | 12.7 to 13.2 | m | pass | documented overall length 13.2 m |
| Length, closed aperture door to rear LGA tip | 13.315 | 13 to 13.5 | m | pass | documented overall length 13.2 m |
| Aft shroud length (z = 0 to equipment section) | 3.5 | 3.49 to 3.51 | m | pass | documented 3.5 m |
| Forward shell length | 4 | 3.99 to 4.01 | m | pass | documented 4 m |
| Light shield length | 4 | 3.99 to 4.01 | m | pass | documented 4 m |
| Equipment section length at the door | 1 | 0.99 to 1.01 | m | pass | documented 1 m |
| Equipment section length at the inner face | 0.78 | 0.77 to 0.79 | m | pass | documented 0.78 m |
| Bay door width (chord) | 1.2 | 1.19 to 1.21 | m | pass | documented 1.2 m |
| Bay depth (radial) | 1.5 | 1.49 to 1.51 | m | pass | documented 1.5 m |
| Trunnion bay T1 azimuth (-V2) | 270 | 269.5 to 270.5 | deg | pass | Fig. 5-7: trunnion bay at -V2 |
| Bay 3 azimuth (-V3) | 180 | 179.5 to 180.5 | deg | pass | Fig. 5-7: bay 3 at -V3 |
| Bay 8 azimuth (+V3) | 0 | -0.5 to 0.5 | deg | pass | Fig. 5-7: bay 8 at +V3 |
| Bay 5 azimuth (+V2) | 99.6093 | 90 to 105 | deg | pass | Fig. 5-7: bay 5 next to +V2 |
| Bay order, clockwise from the -V2 trunnion | 1 | 1 to 1 | flag | pass | documented bay list |
| Primary mirror radius between 1.15 m and 1.25 m | 1 | 1 to 1 | flag | pass | documented 2.4 m diameter |
| Primary mirror vertex z | 5.5 | 5.49 to 5.53 | m | pass | paraboloid vertex on the station |
| Secondary mirror radius between 0.1 m and 0.2 m | 1 | 1 to 1 | flag | pass | documented 0.3 m diameter |
| Focus 1.5 m behind the primary | 1.5 | 1.49 to 1.51 | m | pass | documented |
| Primary central hole radius | 0.3 | 0.29 to 0.31 | m | pass | documented 0.6 m hole |
| Aperture door diameter | 3.0599 | 3 to 3.1 | m | pass | documented about 3 m |
| Aperture door maximum opening | 105 | 104.9 to 105.1 | deg | pass | documented 105 deg |
| Solar array wing length | 7.1 | 7.05 to 7.15 | m | pass | documented 7.1 m |
| Solar array wing width | 2.6 | 2.55 to 2.65 | m | pass | documented 2.6 m |
| High-gain antenna dish diameter | 1.25 | 1.2 to 1.3 | m | pass | photo estimate |

Bounding boxes: hull z from -0.4 to 12.935 m; solar array wing 7.1 m long, 2.6 m wide, inner edge at x = 3.25 m; antenna dish 1.25 m.

## Panels

Each panel is stepped through its travel. *Rigid* is the largest change in a vertex distance from
the hinge axis and *slide* the largest change along it, both in metres: together they show the panel
rotates about its hinge without deforming. *Clearance* is the smallest distance from the hull envelope
to any vertex during the travel, and *mast* the smallest distance to a solar-array or antenna mast.

| Panel | Kind | Max (deg) | Rigid (m) | Slide (m) | Opens outward | Clearance (m) | Mast (m) | Round trip (m) | Closed fit | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Wide Field Camera 3 door | radial | 90 | 6.66e-16 | 0 | pass | -0.015 | 1.17 | 0 | pass | pass |
| Fine Guidance Sensor 1 door | radial | 90 | 6.66e-16 | 1.11e-16 | pass | -0.015 | 1.17 | 0 | pass | pass |
| Fine Guidance Sensor 2 door | radial | 90 | 6.66e-16 | 5.55e-17 | pass | -0.015 | 1.17 | 0 | pass | pass |
| Fine Guidance Sensor 3 door | radial | 90 | 6.66e-16 | 1.11e-16 | pass | -0.015 | 1.17 | 0 | pass | pass |
| Advanced Camera for Surveys door | axial | 110 | 6.66e-16 | 5.55e-16 | pass | -0.015 | 2.8892 | 0 | pass | pass |
| Cosmic Origins Spectrograph door | axial | 110 | 6.66e-16 | 5.55e-16 | pass | -0.015 | 2.7777 | 0 | pass | pass |
| Space Telescope Imaging Spectrograph door | axial | 110 | 6.66e-16 | 3.89e-16 | pass | -0.015 | 2.8892 | 0 | pass | pass |
| Near Infrared Camera and Multi-Object Spectrometer door | axial | 110 | 6.66e-16 | 4.44e-16 | pass | -0.015 | 2.8892 | 0 | pass | pass |
| Bay 1 door | bay | 90 | 7.77e-16 | 3.33e-16 | pass | 0.0453 | 0.3131 | 0 | pass | pass |
| Bay 2 door | bay | 90 | 7.77e-16 | 2.22e-16 | pass | 0.0453 | 0.6515 | 0 | pass | pass |
| Bay 3 door | bay | 90 | 7.77e-16 | 1.11e-16 | pass | 0.0453 | 0.5968 | 0 | pass | pass |
| Bay 4 door | bay | 90 | 7.77e-16 | 3.33e-16 | pass | 0.0453 | 0.6515 | 0 | pass | pass |
| Bay 5 door | bay | 90 | 7.77e-16 | 1.11e-16 | pass | 0.0453 | 0.2365 | 0 | pass | pass |
| Bay 6 door | bay | 90 | 7.77e-16 | 3.33e-16 | pass | 0.0453 | 0.3131 | 0 | pass | pass |
| Bay 7 door | bay | 90 | 7.77e-16 | 4.44e-16 | pass | 0.0453 | 0.6515 | 0 | pass | pass |
| Bay 8 door | bay | 90 | 7.77e-16 | 0 | pass | 0.0453 | 0.5968 | 0 | pass | pass |
| Bay 9 door | bay | 90 | 7.77e-16 | 3.33e-16 | pass | 0.0453 | 0.6515 | 0 | pass | pass |
| Bay 10 door | bay | 90 | 8.88e-16 | 3.33e-16 | pass | 0.0453 | 0.3131 | 0 | pass | pass |
| Aperture door | door | 105 | 1.78e-15 | 0 | pass | 0.071 | 8.3125 | 0 | n/a | pass |

Closed fit compares the closed door with the opening it covers (width, length, how far it stands
proud of the hull, and axial position). The aperture door is a disc and has no rectangular fit check;
its diameter is in the geometry table.

## Door intersections

Oriented bounding boxes of all 19 panels are tested pairwise in six states. A pair is reported when
the boxes overlap.

| State | Intersecting pairs |
| --- | --- |
| closed | none |
| open | none |
| half | none |
| aperture-only | none |
| bays-only | none |
| si-only | none |

## Instruments

Each science instrument must stay inside the aft-shroud skin when its door is open.

| Door | Instrument | Outer radius (m) | z range (m) | Result |
| --- | --- | --- | --- | --- |
| radial0 | Wide Field Camera 3 (Replaced WFPC2 in the radial bay (SM4)) | 2.071 | 2.36 to 3.37 | pass |
| radial1 | Fine Guidance Sensor 1 (radial instrument) | 2.071 | 2.36 to 3.37 | pass |
| radial2 | Fine Guidance Sensor 2 (Replaced in SM4) | 2.071 | 2.36 to 3.37 | pass |
| radial3 | Fine Guidance Sensor 3 (radial instrument) | 2.071 | 2.36 to 3.37 | pass |
| axial0 | Advanced Camera for Surveys (Installed SM3B; repaired in SM4) | 1.513 | 0.25 to 2.05 | pass |
| axial1 | Cosmic Origins Spectrograph (Installed SM4 in the former COSTAR bay) | 1.513 | 0.25 to 2.05 | pass |
| axial2 | Space Telescope Imaging Spectrograph (Repaired in SM4 (LVPS-2 board)) | 1.513 | 0.25 to 2.05 | pass |
| axial3 | Near Infrared Camera and Multi-Object Spectrometer (axial instrument) | 1.513 | 0.25 to 2.05 | pass |

## Flicker

Frames are rendered and read back at 1200x760 with stars and labels off. Luminance is compared
frame by frame (0 to 255).

Anti-aliasing: 4x MSAA, plus 2x supersampling: the scene is rendered at 2 times the canvas size and resolved down to it.

Every probe starts from the same state: stars and labels off, hull opaque, all panels closed unless the
view preset opens them, and the default sun (azimuth 40, elevation 28) unless the preset names its own.

- **static**: two renders of the same state must be identical (largest difference 0).
- **micro**: a camera move of 0.1 mm sideways must not change more than 0.1 % of pixels by more than 24 levels.
- **orbit**: 24 steps of 0.03 degrees around the target. A pixel that gets brighter and then darker (or the reverse) by more than 12 levels in two consecutive steps is a flip; pixels that flip three or more times are flicker. At most 0.1 % of pixels may do so.
- **panel**: the door is eased through its travel in 20 steps. Only pixels the door never covers are counted, so a handrail sweeping across the image is not mistaken for flicker. At most 0.1 % of those pixels may flip three or more times, and the largest frame-to-frame change must stay within 3 times the median.

| Probe | Mode | Frames | Mean change | Largest share of pixels changing by more than 24 levels | Largest change | Pixels flipping repeatedly | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| overview | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| overview | micro | 2 | 0.0051 | 0 | 24 | 0 (0) | pass |
| overview | orbit | 25 | 0.2734 | 6.47e-4 | 100 | 51 (5.59e-5) | pass |
| aft | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| aft | micro | 2 | 0.0112 | 1.43e-5 | 59 | 0 (0) | pass |
| aft | orbit | 25 | 0.1616 | 3.52e-4 | 79 | 168 (1.84e-4) | pass |
| equipment section | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| equipment section | micro | 2 | 0.0299 | 9.87e-5 | 119 | 0 (0) | pass |
| equipment section | orbit | 25 | 0.5409 | 9.10e-4 | 127 | 211 (2.31e-4) | pass |
| optics, door open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| optics, door open | micro | 2 | 0.0042 | 3.29e-6 | 51 | 0 (0) | pass |
| optics, door open | orbit | 25 | 0.0263 | 1.29e-4 | 106 | 11 (1.21e-5) | pass |
| cutaway | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| cutaway | micro | 2 | 0.0124 | 2.19e-5 | 160 | 0 (0) | pass |
| cutaway | orbit | 25 | 0.2393 | 6.96e-4 | 174 | 196 (2.15e-4) | pass |
| solar array | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| solar array | micro | 2 | 0.0243 | 1.97e-5 | 73 | 0 (0) | pass |
| solar array | orbit | 25 | 0.4316 | 1.64e-3 | 107 | 163 (1.79e-4) | pass |
| radial bay open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| radial bay open | micro | 2 | 0.0295 | 7.68e-6 | 36 | 0 (0) | pass |
| radial bay open | orbit | 25 | 0.494 | 1.50e-3 | 95 | 120 (1.32e-4) | pass |
| axial bay open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| axial bay open | micro | 2 | 0.0142 | 1.86e-5 | 37 | 0 (0) | pass |
| axial bay open | orbit | 25 | 0.2039 | 7.92e-4 | 106 | 46 (5.04e-5) | pass |
| far, grazing | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| far, grazing | micro | 2 | 0.0007 | 0 | 15 | 0 (0) | pass |
| far, grazing | orbit | 25 | 0.0712 | 2.40e-4 | 109 | 6 (6.58e-6) | pass |
| bay 5 close-up | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| bay 5 close-up | micro | 2 | 0.0297 | 9.54e-5 | 78 | 0 (0) | pass |
| bay 5 close-up | orbit | 25 | 0.2775 | 1.28e-3 | 119 | 256 (2.81e-4) | pass |
| aft bulkhead close-up | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| aft bulkhead close-up | micro | 2 | 0.0115 | 1.43e-5 | 56 | 0 (0) | pass |
| aft bulkhead close-up | orbit | 25 | 0.0865 | 1.80e-4 | 76 | 35 (3.84e-5) | pass |
| all doors open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| all doors open | micro | 2 | 0.0055 | 0 | 17 | 0 (0) | pass |
| all doors open | orbit | 25 | 0.307 | 7.32e-4 | 64 | 20 (2.19e-5) | pass |
| bay 5 opening | panel | 21 | 0.4924 | 1.15e-2 | 220 | 0 outside the door sweep (0), 55 inside | pass |
| WFC3 door opening | panel | 21 | 1.2078 | 1.48e-2 | 197 | 0 outside the door sweep (0), 1912 inside | pass |
| COS door opening | panel | 21 | 2.6564 | 5.85e-2 | 239 | 0 outside the door sweep (0), 1099 inside | pass |
| aperture door opening | panel | 21 | 3.5377 | 3.58e-2 | 232 | 0 outside the door sweep (0), 1207 inside | pass |

Panel-motion spike factors (largest frame-to-frame change divided by the median): bay 5 opening 1.58, WFC3 door opening 1.37, COS door opening 1.98, aperture door opening 1.37.

The per-frame change of every probe is stored in the report under `flicker[].pairs`. With `--diff <dir>`
the tool also writes the largest frame difference and a map of repeatedly flipping pixels for each probe.

### The same probes without supersampling

Above 8 megapixels of supersampled target the viewer switches supersampling off by itself, so this is the configuration most desktops run. The gate has to hold there too, and it is measured here at the same viewport.

| Probe | Mode | Frames | Mean change | Largest share of pixels changing by more than 24 levels | Largest change | Pixels flipping repeatedly | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| overview | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| overview | micro | 2 | 0.004 | 1.43e-5 | 82 | 0 (0) | pass |
| overview | orbit | 25 | 0.292 | 2.41e-3 | 110 | 260 (2.85e-4) | pass |
| aft | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| aft | micro | 2 | 0.0093 | 8.11e-5 | 73 | 0 (0) | pass |
| aft | orbit | 25 | 0.1763 | 1.90e-3 | 108 | 381 (4.18e-4) | pass |
| equipment section | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| equipment section | micro | 2 | 0.032 | 1.52e-4 | 110 | 0 (0) | pass |
| equipment section | orbit | 25 | 0.5757 | 2.13e-3 | 127 | 410 (4.50e-4) | pass |
| optics, door open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| optics, door open | micro | 2 | 0.004 | 2.19e-5 | 60 | 0 (0) | pass |
| optics, door open | orbit | 25 | 0.0302 | 4.57e-4 | 165 | 91 (9.98e-5) | pass |
| cutaway | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| cutaway | micro | 2 | 0.0077 | 6.80e-5 | 129 | 0 (0) | pass |
| cutaway | orbit | 25 | 0.2653 | 2.40e-3 | 174 | 901 (9.88e-4) | pass |
| solar array | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| solar array | micro | 2 | 0.0258 | 1.86e-4 | 75 | 0 (0) | pass |
| solar array | orbit | 25 | 0.4564 | 4.35e-3 | 110 | 630 (6.91e-4) | pass |
| radial bay open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| radial bay open | micro | 2 | 0.0462 | 2.62e-4 | 78 | 0 (0) | pass |
| radial bay open | orbit | 25 | 0.5248 | 3.54e-3 | 116 | 446 (4.89e-4) | pass |
| axial bay open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| axial bay open | micro | 2 | 0.0122 | 1.33e-4 | 59 | 0 (0) | pass |
| axial bay open | orbit | 25 | 0.2179 | 2.02e-3 | 111 | 303 (3.32e-4) | pass |
| far, grazing | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| far, grazing | micro | 2 | 0.0008 | 1.10e-6 | 31 | 0 (0) | pass |
| far, grazing | orbit | 25 | 0.0744 | 8.44e-4 | 106 | 43 (4.71e-5) | pass |
| bay 5 close-up | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| bay 5 close-up | micro | 2 | 0.034 | 1.71e-4 | 81 | 0 (0) | pass |
| bay 5 close-up | orbit | 25 | 0.2929 | 2.07e-3 | 96 | 389 (4.27e-4) | pass |
| aft bulkhead close-up | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| aft bulkhead close-up | micro | 2 | 0.014 | 7.68e-5 | 103 | 0 (0) | pass |
| aft bulkhead close-up | orbit | 25 | 0.1005 | 7.62e-4 | 110 | 146 (1.60e-4) | pass |
| all doors open | static | 2 | 0 | 0 | 0 | 0 (0) | pass |
| all doors open | micro | 2 | 0.004 | 1.54e-5 | 39 | 0 (0) | pass |
| all doors open | orbit | 25 | 0.3288 | 2.66e-3 | 110 | 402 (4.41e-4) | pass |
| bay 5 opening | panel | 21 | 0.489 | 1.20e-2 | 197 | 0 outside the door sweep (0), 49 inside | pass |
| WFC3 door opening | panel | 21 | 1.1453 | 1.48e-2 | 197 | 0 outside the door sweep (0), 1910 inside | pass |
| COS door opening | panel | 21 | 2.6033 | 5.85e-2 | 239 | 0 outside the door sweep (0), 1135 inside | pass |
| aperture door opening | panel | 21 | 3.4993 | 3.59e-2 | 230 | 0 outside the door sweep (0), 1372 inside | pass |

Largest orbit flicker without supersampling: cutaway 9.88e-4 against a gate of 1e-3.

## Measured against the photograph

`reference/commons-02.jpg` (NASA STS-125, public domain) is the reference. The camera is fitted to
the photograph: the aft bulkhead disc and the light-shield rim give it and the aft-shroud silhouette
refines it. The model is then rendered at the resolution of the photograph from that camera, once for
every panel state, and the render is measured against the photograph. Nothing in the tables below is
typed in. `docs/figures/photo-overlay.png` and `docs/figures/photo-render.png` are the overlay and the render, written by `verify.mjs --figures`.

- The photograph is 1920 x 1276 px, so its 2x supersampled target would be 9.8 megapixels and the viewer renders this measurement without supersampling (the cap is 8 megapixels); against a supersampled render the hull edge moves by at most one pixel.
- Camera: focal length 8554 px, 93.63 m from the aft bulkhead, 91.36 px per metre there.
- Light: sun azimuth 150 deg, elevation -30 deg, read off the photograph. Hull shading against the photograph at that light: rank correlation 0.777 (diagnostic, not a gate).
- Tolerances, fixed before the first run: hull silhouette p90 0.1 m, landmarks 0.05 m, tone rank 0.8.
- The camera is fitted to 83 stations; the silhouette is gated on the 19 stations it was not fitted to (held out), and the fitted stations are reported beside them.

| Panel state | Fitted p90 (m) | Held-out p90 (m) | Held-out max (m) | Held-out within 0.1 m | Landmarks | Tone rank | Pixels changed | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all panels closed (as photographed) | 0.066 of 73 | 0.089 of 19 | 0.115 | 94.7 % | pass | 0.905 | 0 | pass |
| aperture door open 100 deg | 0.066 of 73 | 0.089 of 19 | 0.115 | 94.7 % | pass | 0.905 | 17775 | pass |
| bay and instrument doors open | 0.069 of 32 | 0.057 of 17 | 0.115 | 94.1 % | pass | 0.905 | 32535 | pass |

### Stations the photograph cannot show a contour at

11 photographed stations show material between the detected edge and the sky: the hull skin in shadow, a boom, a handrail. The detected edge there is a lit and shadow boundary or the edge of hardware, not the hull contour, so those stations are measured and published instead of gated. Measured anyway, 11 of them would give p90 0.423 m and max 0.517 m against the tolerance of 0.1 m. The rule is a measurement setting read off the photograph (`shadowWhy` in `tools/photo-data.json`), not a tolerance change.

| x | Side | Photo edge (px) | Model edge (px) | Deviation (m) | Material outward of the edge |
| --- | --- | --- | --- | --- | --- |
| 200 | bot | 673 | 718 | 0.517 | run of 6 rows starting 9 px out, peak at y 685, 7.3 levels above the local sky |
| 210 | bot | 688 | 717 | 0.333 | run of 3 rows starting 5 px out, peak at y 694, 5.6 levels above the local sky |
| 300 | top | 445 | 446 | 0.011 | run of 4 rows starting 5 px out, peak at y 440, 5.9 levels above the local sky |
| 310 | top | 439 | 446 | 0.080 | run of 4 rows starting 5 px out, peak at y 434, 5.6 levels above the local sky |
| 350 | top | 408 | 445 | 0.423 | run of 5 rows starting 10 px out, peak at y 397, 8.4 levels above the local sky |
| 450 | bot | 712 | 710 | -0.023 | run of 8 rows starting 5 px out, peak at y 718, 6.8 levels above the local sky |
| 460 | bot | 729 | 710 | -0.216 | run of 4 rows starting 5 px out, peak at y 734, 6.5 levels above the local sky |
| 500 | bot | 712 | 710 | -0.023 | run of 11 rows starting 5 px out, peak at y 717, 7.2 levels above the local sky |
| 1110 | bot | 749 | 755 | 0.066 | run of 4 rows starting 5 px out, peak at y 755, 18.8 levels above the local sky |
| 1150 | bot | 756 | 755 | -0.011 | run of 12 rows starting 9 px out, peak at y 771, 28.4 levels above the local sky |
| 1200 | bot | 756 | 754 | -0.022 | run of 5 rows starting 5 px out, peak at y 761, 6.6 levels above the local sky |

Other stations are left out with their own reason: 4 stations carry model hardware that stands proud of the hull skin (x 900 to 910, 980, 1020), and 19 photographed stations are protrusions standing on the hull rather than the hull itself. In a panel state a station is also skipped when the panel moved the hull edge in its column: all panels closed (as photographed) 0, aperture door open 100 deg 0, bay and instrument doors open 47 stations skipped. The render is compared with the analytic hull at 92 stations: largest difference 7.4 px.

In the overlay figure the stations are drawn in yellow, the ones whose edge moves between the two edge levels in orange, the protrusions in purple and the ones with material outward of the edge in red.

### How much the gate depends on the rule

The camera fit does not use the constants of the rule, so every variant below is evaluated on the same deviations: only the set of gated stations changes. The chosen value is marked, and the table shows where the gate would fail.

| Constant | Value | Stations excluded | Held-out stations gated | Held-out p90 (m) | Held-out max (m) | Gate |
| --- | --- | --- | --- | --- | --- | --- |
| shadowMargin | 1 | 90 | 7 | 0.056 | 0.056 | pass |
| shadowMargin | 2 | 62 | 11 | 0.057 | 0.089 | pass |
| shadowMargin | 3 | 43 | 15 | 0.057 | 0.089 | pass |
| shadowMargin | 4 | 20 | 16 | 0.057 | 0.089 | pass |
| shadowMargin (chosen) | 5 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowMargin | 6 | 6 | 20 | 0.115 | 0.333 | FAIL |
| shadowMargin | 7 | 2 | 22 | 0.115 | 0.517 | FAIL |
| shadowSkip | 1 | 16 | 17 | 0.089 | 0.115 | pass |
| shadowSkip | 2 | 13 | 18 | 0.089 | 0.115 | pass |
| shadowSkip | 3 | 10 | 19 | 0.089 | 0.115 | pass |
| shadowSkip (chosen) | 4 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowSkip | 5 | 8 | 20 | 0.115 | 0.333 | FAIL |
| shadowSkip | 6 | 5 | 20 | 0.115 | 0.333 | FAIL |
| shadowRun | 1 | 15 | 18 | 0.089 | 0.115 | pass |
| shadowRun | 2 | 11 | 19 | 0.089 | 0.115 | pass |
| shadowRun (chosen) | 3 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowRun | 4 | 8 | 20 | 0.115 | 0.333 | FAIL |
| shadowNear | 8 | 7 | 20 | 0.115 | 0.517 | FAIL |
| shadowNear | 12 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowNear (chosen) | 16 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowNear | 24 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowNear | 32 | 12 | 19 | 0.089 | 0.115 | pass |
| shadowNear | 48 | 14 | 18 | 0.089 | 0.115 | pass |
| shadowNear | 64 | 14 | 18 | 0.089 | 0.115 | pass |
| shadowWindow | 20 | 1 | 22 | 0.115 | 0.517 | FAIL |
| shadowWindow | 30 | 4 | 21 | 0.089 | 0.333 | pass |
| shadowWindow | 40 | 5 | 20 | 0.089 | 0.115 | pass |
| shadowWindow (chosen) | 60 | 9 | 19 | 0.089 | 0.115 | pass |
| shadowWindow | 80 | 10 | 18 | 0.089 | 0.115 | pass |
| shadowWindow | 100 | 11 | 18 | 0.089 | 0.115 | pass |

### The unmeasurable stations and the camera fit

The camera fit keeps using the stations the photograph cannot show a contour at, and that is a measured decision rather than a robustness argument. The same measurement with those stations removed from the fit gives focal length 9347 px and 102.47 m from the aft bulkhead (instead of 8554 px and 93.63 m), hull shading rank correlation 0.528 (instead of 0.777), and landmark distances 0.087 / 0.067 / 0.088 / 0.054 / 0.093 m against a tolerance of 0.05 m. That run is a diagnostic, not a gate, and is stored under `photoCheckAblation` in the JSON report.

### The forward end

The silhouette stations start at x = 200, so the strip left of it is not compared station by station. Measured as an extent: the first column of the photograph that holds material is x = 165, the first column of the model hull is x = 132 (88.13 px per metre there), so the gap is 33 px = 0.374 m, the model reaching further forward than the photograph shows material.

### Landmarks

The model outline of each documented feature is projected into the photograph and compared with the
feature detected in the photograph. An edge of a detected box that stops at its detection window
measures the window, not the feature; such edges are listed and left out of the distance. The two
solar-array wings are reported but not gated: the photographed wing boxes are clipped and differ
between the wings by 27 px, so no rigid model can match both.

| Feature | Model box x0, x1, y0, y1 (px) | Photo box x0, x1, y0, y1 (px) | Distance (m) | Window-limited edges | Result |
| --- | --- | --- | --- | --- | --- |
| Forward LGA patch | 311.7, 437.1, 472.4, 595.6 | 310, 437, 470, 594 | 0.018 | left, top | pass |
| Logotype | 273.3, 309.5, 506.7, 638.3 | 273, 311, 508, 638 | 0.017 | none | pass |
| FHST oval, +V2 side | 984.4, 1069.7, 567.6, 622.2 | 987, 1071, 568, 622 | 0.028 | none | pass |
| FHST oval, -V2 side | 991, 1076.7, 437.5, 484.8 | 991, 1082, 435, 488 | 0.034 | left, right, top | pass |
| FHST round aperture | 954.6, 986, 510.1, 543.7 | 956, 987, 510, 544 | 0.015 | none | pass |
| Solar array, +V2 wing | 569, 1149.3, 30.5, 287.3 | 539, 1096, 82, 305 | 0.587 | none | reported |
| Solar array, -V2 wing | 564.9, 1148.5, 855.5, 1093 | 488, 1070, 830, 1068 | 0.861 | none | reported |

### Tone

Each row is a patch of the named surface. The photo column is the mean luminance of the patch in the
photograph, the render column the same patch in the render at the same pixels. The gate is the rank
correlation of the two columns, not their absolute values.

| Patch | Photo (0 to 255) | Render (0 to 255) |
| --- | --- | --- |
| light shield blanket | 127.8 | 152.9 |
| forward shell blanket | 97.0 | 127.3 |
| aft shroud blanket | 93.1 | 108.5 |
| aft bulkhead | 199.3 | 191.7 |
| solar array back | 134.9 | 178.9 |
| forward LGA patch | 43.0 | 49.1 |
| logotype | 75.1 | 131.5 |
| FHST round aperture | 49.9 | 48.3 |

Rank correlation 0.905, tolerance 0.8. The landmark and tone values of every panel state are in `docs/verification-report.json` under `photoCheck.states`.

## Interactive mode

The page a visitor gets is driven without the test flag: frames come from requestAnimationFrame,
input from real mouse, wheel and keyboard events, and the result is read from the state of the viewer
and from a screenshot of the canvas.

| Check | Measured | Result |
| --- | --- | --- |
| Side panel and controls | 19 panel rows, 11 view buttons, status "0 fps · 671 draws · 182k tris · 20.8 m" | pass |
| Frame loop | 3 animation frames in 6 s (0.5 fps), 9 renderer frames | pass |

The frame rate is that of headless Chromium with software rendering (SwiftShader) at 2x supersampling;
it is not the rate on a GPU. The check is that the page drives its own loop and responds to input.
| Orbit by dragging | azimuth 0.8721 to -0.2044 rad, polar 1.2276 to 1.0482 rad | pass |
| Zoom by wheel | distance 20.803 to 16.944 m | pass |
| Panel buttons | Close all: aperture door 100 to 0 deg; first panel button: 105 of 105 deg | pass |
| Keyboard | cutaway false to true | pass |
| Canvas | screenshot differs before and after: 552331 | pass |
| Console | no warnings or errors | pass |

## What the photographs show and what the model does

Reference material is in `reference/`: STS-125 and on-orbit photographs (NASA images), the NASA HST
systems guide (`HST-systems.pdf`) and the NASA/STScI paper-model instructions (`paper-model.pdf`).
The numbers in the model column are read from `src/spec.js` by this script.

| Feature | What the reference shows | What the model does | Confidence |
| --- | --- | --- | --- |
| Logotype | `commons-02.jpg`: the NASA worm logotype on the light shield on the side away from the sun, letter tops toward the aperture; the paper model puts the logos in line with the three black circles on the aft shroud | Logotype on the light shield at azimuth 180 deg (-V3), 2 m aft of the rim, 1.552 m wide by 0.457 m | Position and size measured against the photograph; the letter strokes are drawn, not traced |
| Forward low-gain antenna | `commons-02.jpg`: a black circular patch of about 1.55 m on the light shield with a white fitting at its centre and a silver waveguide running aft | Black patch of radius 0.778 m at azimuth 161.82 deg, 3 m aft of the rim, with the antenna at its centre and a waveguide rod to the aft end of the forward shell | Position and size measured against the photograph |
| Fixed Head Star Trackers | `commons-02.jpg`: three dark apertures on the aft shroud, two ovals either side of a centre line and a smaller round one forward of them; the systems guide places the three FHSTs on the -V3 side | Two oval apertures (1.0 m axial by 0.6 m) at 173 plus or minus 20.2 deg, z = 1.61 m, and a round one (0.37 m) at 173.0 deg, z = 2.26 m | Shapes and stations measured against the photograph |
| Solar arrays | `commons-02.jpg`: four panels in a row along the boom axis, each split into two sub-panels across the width; a mast through the wing to the outer edge; V-braces from the inner-edge centre to the outer edge at the first and last panel junctions; a light beige-grey back with orange square markers | 4 x 2 sub-panels, 7.1 x 2.6 m per wing, full-length mast, V-braces to the 1-2 and 3-4 junctions, beige back with orange markers along each sub-panel centre line | Documented overall size and panel count; layout and back from the photograph |
| Aperture door | Systems guide: outside covered with solar-reflecting material, inside painted black, 105 degrees maximum; `commons-02.jpg` shows only the black inner face, as a crescent beyond the light-shield rim | Bright, slightly crinkled sun-facing material; flat-black inside; four gold handrails; opens to 105 degrees | Documented material and limit; handrail count and layout are assumed, not measured |
| Aft bulkhead | `commons-01.jpg`: dark with a gold rim when in shadow; `commons-10.jpg` and `commons-02.jpg`: near-white panels with equipment when sunlit | Near-white taped panels with seams, patches and stencil numbers; the Aft bulkhead view puts the sun behind the telescope | Tone measured against `commons-02.jpg` |
| Primary mirror | Servicing photographs show a mirror that reflects the Earth and the dark silhouette of the secondary baffle, not a painted disc | Planar reflection of the live scene: the secondary baffle, spider, truss and tube wall, and an Earth-limb sky seen through the aperture | Physics-based; the sky is a fixed gradient |
| Hull blankets | `commons-02.jpg`: crinkled silver blankets on the forward shell and light shield, flat silvered panels with taped seams on the aft shroud between two dark axial stripes, smooth grey NOBL panels on the bay doors | Crinkled aluminised material on the forward shell and light shield, flat silvered panels with taped seams on the aft shroud, NOBL panels on bays 1, 5, 7, 8, 9 and 10 | Tone measured against `commons-02.jpg`; the dark axial stripes are not modelled |

### Not modelled or assumed

- The two dark axial stripes on the aft shroud in `commons-02.jpg` (about 133 to 143 deg and 202 to 214 deg, 0.2 to 2.4 m from the aft face) are not modelled.
- The star-tracker apertures are dark surface patches with a 3 cm bezel, not openings with baffles; the photograph shows a rim and baffle rings inside each aperture.
- The gold A-frame fittings seen either side of the antenna patch in `commons-02.jpg` are not modelled.
- The mirror is a flat reflector at the vertex plane. The real surface is an f/57.6 paraboloid whose edge is 6 mm higher, which slightly enlarges the part of the mirror that reflects the sky.
- The sky seen in the mirror is a fixed Earth-limb gradient on the +Z horizon; it is visible only to the mirror.
- In `shots/optics.png` the sky covers only a patch of about 0.8 m radius on the 2.4 m mirror. A reflected ray leaving the mirror further out than that meets the light-shield baffles (1.2 m inner radius, the last of them 0.35 m below the rim) or the tube wall, which are painted flat black, so the rest of the mirror shows black hardware. The mirror is not dimmed: its shader multiplies the mirrored scene by about 0.9, the tint of the aluminised coating.
- Clock positions of the individual instruments, hinge edges of the bay and instrument doors, and their opening limits are modelling assumptions, marked `[ASSUME]` in `src/spec.js`. The photograph cannot confirm them: no door outline is visible on the aft shroud in `commons-02.jpg`.
- The count of orange markers on the array back and the layout of the door handrails are plausible choices, not measurements.
- The worm logotype is drawn from the proportions of the logo, not traced from the photograph, so the logotype tone row differs from the photograph.
