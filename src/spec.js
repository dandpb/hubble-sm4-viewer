/**
 * Hubble Space Telescope — post-SM4 (STS-125, May 2009) configuration.
 * Parametric model specification. All lengths are metres, angles degrees.
 *
 * Axes (three.js): X = V2 (solar-array masts), Y = V3 (HGA masts),
 * Z = V1 (optical axis, aperture at +Z). Origin: Z = 0 at the aft face of the
 * aft shroud.
 *
 * Azimuth convention used everywhere: phi is measured from +Y (V3) toward +X (V2),
 * i.e. x = r sin(phi), y = r cos(phi).
 *
 * Every number below is either
 *   [DOC]  documented in a NASA source (see SOURCES), or
 *   [PHOTO] estimated from NASA mission photographs (see reference/), or
 *   [ASSUME] a modelling assumption that is not documented in the sources used.
 * Edit freely: the viewer rebuilds the model from this object.
 */

export const DEFAULT_SPEC = {
  meta: {
    title: 'Hubble Space Telescope — post-SM4 (2009) configuration',
    units: 'metres',
    axes: 'X = V2 (solar arrays), Y = V3 (HGA), Z = V1 (aperture at +Z)',
  },

  // ---- Support Systems Module hull -------------------------------------
  hull: {
    // [DOC] aft shroud: 11.5 ft (3.5 m) long, 14 ft (4.3 m) diameter
    aftShroud: { length: 3.5, radius: 2.15, quiltCols: 24, quiltRows: 4 },
    // [DOC] equipment section: door face 3.6 ft (1 m), inner face 2.6 ft (0.78 m),
    // bays 4 ft (1.2 m) wide and 5 ft (1.5 m) deep; outer diameter 4.2 m follows
    // from 10 bays x 1.2 m + 2 trunnion bays around the ring
    equipSection: {
      length: 1.0, innerLength: 0.78, doorRadius: 2.1,
      bayWidth: 1.2, bayDepth: 1.5, wall: 0.03,
    },
    // [PHOTO] conical flare between the equipment section and the 3 m forward shell
    flare: { length: 0.35 },
    // [DOC] forward shell 4 m long, 3 m diameter (cylindrical part)
    forwardShell: { length: 4.0, radius: 1.53 },
    // [DOC] light shield 4 m long, 3 m internal diameter, 10 internal baffles
    lightShield: { length: 4.0, radius: 1.53, innerRadius: 1.5, baffles: 10, baffleInnerRadius: 1.2 },
  },

  // ---- Optical Telescope Assembly --------------------------------------
  ota: {
    // [DOC] 6.4 m long, primary 2.4 m with 60 cm central hole, secondary 0.3 m,
    // focus 1.5 m behind the primary
    primaryDiameter: 2.4, primaryHole: 0.6, secondaryDiameter: 0.3,
    primaryAheadOfEquip: 1.0,      // [ASSUME] primary surface 1.0 m ahead of the equipment section
    secondarySpacing: 4.9,         // [ASSUME] secondary 4.9 m ahead of the primary
    focusBehindPrimary: 1.5,
    trussRadius: 1.32,             // [PHOTO] metering truss longerons
  },

  // ---- Aperture door ---------------------------------------------------
  apertureDoor: {
    diameter: 3.06,        // [DOC] ~3 m
    hingeWidth: 1.5,       // [PHOTO] straight hinge edge of the "tongue"
    thickness: 0.06,       // [PHOTO] honeycomb panel
    hingeOffset: 0.09,     // [PHOTO] hinge axis stands off the tube rim
    maxAngle: 105,         // [DOC] 105 degrees maximum
    open: 100,             // default state
  },

  // ---- Solar arrays (SA3, rigid, installed SM3B 2002, still on orbit) ----
  solarArrays: {
    length: 7.1,           // [DOC] 7.1 m along V1
    width: 2.6,            // [DOC] 2.6 m radial
    boomGap: 1.15,         // [PHOTO] hull surface to wing inner edge
    hingeInboard: 0.6,     // [PHOTO] boom continues to a fitting 0.6 m inboard of the inner edge
    boomRadius: 0.07,      // [PHOTO]
    mastOffset: 0.1,       // [PHOTO] mast root at the equipment-section / forward-shell interface
    panelsAlong: 4,        // [PHOTO] four panels in a row along V1 ...
    subPanelsAcross: 2,    // [PHOTO] ... each split into two sub-panels across the width
    rotation: 0,           // SADM angle about the boom axis (deg)
  },

  // ---- High-gain antennas -----------------------------------------------
  hga: {
    boomLength: 3.2,       // [PHOTO] hull surface to gimbal
    boomRadius: 0.06,      // [PHOTO]
    dishDiameter: 1.25,    // [PHOTO] ~1.25 m
    dishDepth: 0.2,        // [PHOTO]
    mastOffset: 0.1,       // [PHOTO] same interface ring as the solar arrays
    gimbalA: 0,            // deg, about the boom axis
    gimbalB: 0,            // deg, tilt
  },

  // ---- Aft bulkhead -----------------------------------------------------
  aftBulkhead: {
    scrsOuterDiameter: 1.2,   // [PHOTO] Soft Capture and Rendezvous System ring (SM4)
    scrsInnerDiameter: 0.96,  // [PHOTO]
    ventDiameter: 0.36,       // [PHOTO] light-tight purge vents
    lgaDiameter: 0.2,         // [PHOTO] rear low-gain antenna
  },

  // ---- Equipment section bays ------------------------------------------
  // Order is clockwise as seen from the aft end looking forward, starting at the
  // trunnion bay at -V2. [DOC] NASA HST systems guide, Fig. 5-7 and bay list.
  bays: [
    { id: 'T1', kind: 'trunnion', name: 'Trunnion support bay', fn: 'Aft trunnion pin and scuff plates' },
    { id: '1', kind: 'bay', name: 'Bay 1', fn: 'Data management', nobl: true, noblMission: 'SM3B',
      items: [
        { t: 'box', n: 'DF-224 computer', s: [0.5, 0.3, 0.42], p: [-0.2, -0.42, 0.52], c: 'boxGray' },
        { t: 'box', n: 'Data Management Unit', s: [0.42, 0.3, 0.38], p: [0.24, -0.42, 0.5], c: 'boxDark' },
        { t: 'box', n: 'GEA', s: [0.22, 0.2, 0.2], p: [0.26, -0.9, 0.62], c: 'boxGray' },
      ] },
    { id: '2', kind: 'bay', name: 'Bay 2', fn: 'Electrical power', items: [
        { t: 'battery', n: 'NiH2 battery (Type 41)', r: 0.14, l: 0.62, p: [-0.36, -0.36, 0.5] },
        { t: 'battery', n: 'NiH2 battery (Type 41)', r: 0.14, l: 0.62, p: [0.0, -0.36, 0.5] },
        { t: 'battery', n: 'NiH2 battery (Type 41)', r: 0.14, l: 0.62, p: [0.36, -0.36, 0.5] },
        { t: 'box', n: 'Power conditioning (PCCC)', s: [0.26, 0.2, 0.5], p: [-0.16, -0.74, 0.5], c: 'boxDark' },
        { t: 'box', n: 'Oscillator', s: [0.22, 0.2, 0.3], p: [0.2, -0.74, 0.55], c: 'boxGray' },
      ] },
    { id: '3', kind: 'bay', name: 'Bay 3', fn: 'Electrical power', items: [
        { t: 'battery', n: 'NiH2 battery (Type 41)', r: 0.14, l: 0.62, p: [-0.36, -0.36, 0.5] },
        { t: 'battery', n: 'NiH2 battery (Type 41)', r: 0.14, l: 0.62, p: [0.0, -0.36, 0.5] },
        { t: 'battery', n: 'NiH2 battery (Type 41)', r: 0.14, l: 0.62, p: [0.36, -0.36, 0.5] },
        { t: 'box', n: 'Data Interface Unit', s: [0.3, 0.25, 0.4], p: [0.0, -0.8, 0.5], c: 'boxDark' },
      ] },
    { id: '4', kind: 'bay', name: 'Bay 4', fn: 'Electrical power', items: [
        { t: 'box', n: 'Power conditioning unit', s: [0.46, 0.4, 0.7], p: [-0.24, -0.45, 0.5], c: 'boxGray' },
        { t: 'box', n: 'Battery charge unit', s: [0.42, 0.4, 0.7], p: [0.27, -0.45, 0.5], c: 'boxDark' },
      ] },
    { id: 'T2', kind: 'trunnion', name: 'Trunnion support bay', fn: 'Aft trunnion pin and scuff plates' },
    { id: '5', kind: 'bay', name: 'Bay 5', fn: 'Communications', nobl: true, noblMission: 'SM4', vents: 2, items: [
        { t: 'box', n: 'S-band Single Access Transmitter', s: [0.4, 0.3, 0.5], p: [-0.24, -0.42, 0.5], c: 'boxGray' },
        { t: 'box', n: 'Data Processing Unit', s: [0.35, 0.3, 0.4], p: [0.25, -0.42, 0.5], c: 'boxDark' },
        { t: 'box', n: 'Transponder', s: [0.3, 0.25, 0.3], p: [0.0, -0.86, 0.55], c: 'boxGray' },
      ] },
    { id: '6', kind: 'bay', name: 'Bay 6', fn: 'Reaction wheel assemblies', items: [
        { t: 'rwa', n: 'Reaction Wheel Assembly', r: 0.27, l: 0.3, p: [0, -0.42, 0.5] },
        { t: 'rwa', n: 'Reaction Wheel Assembly', r: 0.27, l: 0.3, p: [0, -1.0, 0.5] },
      ] },
    { id: '7', kind: 'bay', name: 'Bay 7', fn: 'Mechanism control', nobl: true, noblMission: 'SM4', items: [
        { t: 'box', n: 'Drive control electronics', s: [0.35, 0.25, 0.4], p: [-0.25, -0.4, 0.55], c: 'boxGray' },
        { t: 'box', n: 'Optical control electronics', s: [0.35, 0.25, 0.4], p: [0.25, -0.4, 0.55], c: 'boxDark' },
        { t: 'box', n: 'GEA', s: [0.25, 0.2, 0.25], p: [-0.12, -0.8, 0.5], c: 'boxGray' },
        { t: 'box', n: 'Electronics control unit', s: [0.3, 0.25, 0.35], p: [0.18, -0.8, 0.5], c: 'boxDark' },
      ] },
    { id: '8', kind: 'bay', name: 'Bay 8', fn: 'Pointing control', nobl: true, noblMission: 'SM4', items: [
        { t: 'box', n: 'Rate gyro assembly', s: [0.28, 0.3, 0.3], p: [-0.28, -0.4, 0.25], c: 'boxDark' },
        { t: 'box', n: 'Rate gyro assembly', s: [0.28, 0.3, 0.3], p: [-0.28, -0.4, 0.75], c: 'boxDark' },
        { t: 'box', n: 'Instrument control unit', s: [0.4, 0.3, 0.45], p: [0.2, -0.4, 0.5], c: 'boxGray' },
        { t: 'box', n: 'Rate Sensor Unit (replaced SM4)', s: [0.2, 0.2, 0.2], p: [-0.2, -0.8, 0.25], c: 'gold' },
        { t: 'box', n: 'Rate Sensor Unit (replaced SM4)', s: [0.2, 0.2, 0.2], p: [-0.2, -0.8, 0.5], c: 'gold' },
        { t: 'box', n: 'Rate Sensor Unit (replaced SM4)', s: [0.2, 0.2, 0.2], p: [-0.2, -0.8, 0.75], c: 'gold' },
        { t: 'box', n: 'Pointing system electronics', s: [0.3, 0.25, 0.4], p: [0.18, -0.85, 0.5], c: 'boxGray' },
      ] },
    { id: '9', kind: 'bay', name: 'Bay 9', fn: 'Reaction wheel assemblies', nobl: true, noblMission: 'SM3B', items: [
        { t: 'rwa', n: 'Reaction Wheel Assembly', r: 0.27, l: 0.3, p: [0, -0.42, 0.5] },
        { t: 'rwa', n: 'Reaction Wheel Assembly', r: 0.27, l: 0.3, p: [0, -1.0, 0.5] },
      ] },
    { id: '10', kind: 'bay', name: 'Bay 10', fn: 'SI C&DH (replaced SM4)', nobl: true, noblMission: 'SM3B', items: [
        { t: 'box', n: 'SI Control and Data Handling unit', s: [0.72, 0.45, 0.6], p: [-0.04, -0.5, 0.5], c: 'boxGray' },
        { t: 'box', n: 'Harness', s: [0.3, 0.2, 0.25], p: [0.0, -0.95, 0.5], c: 'boxDark' },
      ] },
  ],
  // [ASSUME] Hinge edges and opening angles are not given in the sources used:
  // bay doors hinge on the aft edge, radial instrument doors on the forward edge
  // and axial instrument doors on the aft edge. The limits keep doors that share
  // an azimuth (bay 8 with WFC3, bay 3 with FGS-2) from running into each other.
  bayDoorMaxAngle: 90,
  radialDoorMaxAngle: 90,
  axialDoorMaxAngle: 110,

  // ---- Aft shroud science instruments ----------------------------------
  // [DOC] instrument complement after SM4; [ASSUME] azimuth assignment (the
  // sources used do not give the clock positions of each instrument).
  radialInstruments: [
    { id: 'WFC3', name: 'Wide Field Camera 3', phi: 0, note: 'Replaced WFPC2 in the radial bay (SM4)', radiator: true },
    { id: 'FGS-1', name: 'Fine Guidance Sensor 1', phi: 90, note: '' },
    { id: 'FGS-2', name: 'Fine Guidance Sensor 2', phi: 180, note: 'Replaced in SM4' },
    { id: 'FGS-3', name: 'Fine Guidance Sensor 3', phi: 270, note: '' },
  ],
  axialInstruments: [
    { id: 'ACS', name: 'Advanced Camera for Surveys', phi: 45, note: 'Installed SM3B; repaired in SM4' },
    // [ASSUME] 124 deg rather than 135: the photographed star-tracker aperture at 153 deg
    // in reference/commons-02.jpg bounds this door on the -V3 side.
    { id: 'COS', name: 'Cosmic Origins Spectrograph', phi: 124, note: 'Installed SM4 in the former COSTAR bay' },
    { id: 'STIS', name: 'Space Telescope Imaging Spectrograph', phi: 225, note: 'Repaired in SM4 (LVPS-2 board)' },
    { id: 'NICMOS', name: 'Near Infrared Camera and Multi-Object Spectrometer', phi: 315, note: '' },
  ],
  radialDoor: { z0: 2.3, z1: 3.43, width: 1.2 },   // [PHOTO]/[DOC] 1.2 m wide doors
  axialDoor: { z0: 0.4, z1: 1.9, width: 1.2 },

  // ---- Forward shell and light shield details, -V3 side (phi = 180 deg) ----
  // [PHOTO] STS-125 on-orbit photograph and the NASA/STScI paper model
  logotype: { phi: 180, centreFromTop: 2.0, width: 1.552, height: 0.457 },
  forwardLga: { phi: 161.82, centreFromTop: 3.0, patchRadius: 0.778, waveguideEnd: 0.5 },

  // ---- Fixed Head Star Trackers ------------------------------------------
  // [DOC] three FHSTs in the aft shroud on the -V3 side; [PHOTO] aperture shapes
  // and stations, measured with tools/photo-check.mjs: the two ovals sit either
  // side of a line 7 deg off -V3, 1.61 m forward of the aft face, and the small
  // round aperture is 0.65 m forward of them, on that line.
  fhst: {
    phi: 173.0,
    ovalOffset: 20.2, ovalZ: 1.61, ovalHalfAxial: 0.5, ovalHalfCirc: 0.3,
    roundOffset: 0.0, roundZ: 2.26, roundRadius: 0.185,
  },

  // ---- View helpers -----------------------------------------------------
  cutaway: { phi0: 100, phi1: 170 },   // wedge removed by the "Cutaway" toggle
};

export const SOURCES = {
  'hull.aftShroud': 'NASA HST systems guide (SM3A media guide, section 5.1.1), p. 5-6: "11.5-ft (3.5 m) long and 14-ft (4.3 m) in diameter".',
  'hull.equipSection': 'Same guide, p. 5-6: bays are trapezoidal, outer (door) 3.6 ft (1 m), inner 2.6 ft (0.78 m), 4 ft (1.2 m) wide, 5 ft (1.5 m) deep; 10 bays + 2 trunnion bays.',
  'hull.forwardShell': 'Same guide: forward shell 4 m long, 3 m diameter, aluminium, external reinforcing rings, 4 magnetic torquers 90 deg apart, 2 grapple fixtures.',
  'hull.lightShield': 'Same guide: light shield 4 m long, 3 m internal diameter, magnesium, 10 internal baffles painted flat black.',
  'apertureDoor': 'Same guide: ~3 m honeycombed aluminium door, solar-reflecting outside, black inside, 105 deg maximum opening.',
  'ota': 'Same guide / NASA fact sheets: 2.4 m primary, 0.3 m secondary, 60 cm central hole, focus 1.5 m behind the primary, OTA 6.4 m long.',
  'solarArrays': 'NASA SM3B / ESA: SA3 rigid arrays 7.1 x 2.6 m per wing, 4 panels per wing, GaAs cells; installed 2002, on orbit after SM4. STS-125 on-orbit photograph (reference/commons-02.jpg): each panel is split into two sub-panels across the width, the mast runs through the wing to the outer edge, and V-braces run from the inner-edge centre to the outer edge at the first and last panel junctions.',
  'logotype': 'STS-125 on-orbit photograph (reference/commons-02.jpg) and the NASA/STScI paper model: the NASA logotype is on the light shield on the -V3 side, letter tops toward the aperture, in line with the star-tracker apertures on the aft shroud. Size and station are photo estimates.',
  'forwardLga': 'Same photograph: a black circular thermal patch of about 1.55 m diameter on the light shield with the forward low-gain antenna at its centre and a waveguide running aft along the hull to the forward shell.',
  'fhst': 'NASA HST systems guide: "Three FHSTs are located in the aft shroud behind the FPS, next to the RSUs" and "The -V3 side of the structure, away from the Sun in space, supports the FHSTs and RSUs". Aperture shapes and stations are estimates from the STS-125 photograph and the NASA/STScI paper model (three black circles on the aft shroud).',
  'hga': 'NASA guide, p. 5-7: parabolic reflector on a mast with a two-axis gimbal, 100 deg each way. Dish and boom sizes are photo estimates.',
  'bays': 'NASA guide, p. 5-6 and Fig. 5-7 (bay contents list): "Eight bays have flat honeycombed aluminum doors mounted with equipment. In Bays 6 and 9, thermal-stiffened panel doors cover the reaction wheels."',
  'instruments': 'NASA guide, p. 5-6: "The three FGSs and the Wide Field and Planetary Camera 2 (WFPC2) are housed radially near the connecting point between the aft shroud and SSM Equipment Section." SM4 media guide and science.nasa.gov: WFC3, COS, ACS, STIS, NICMOS, 3 FGS after SM4. Clock positions of the individual instruments are assumed.',
  'aftBulkhead': 'NASA guide, p. 5-6: "The aft bulkhead contains the umbilical connections ... The rear LGA attaches to the bulkhead, which is made of 2-in.-thick honeycombed aluminum panels and has three radial aluminum support beams."',
  'scrs': 'NASA SM4 media guide: Soft Capture Mechanism installed on the aft bulkhead. Ring size is a photo estimate.',
  'nobl': 'NASA SM3B / SM4 media guides: New Outer Blanket Layers on bays 1, 9, 10 (SM3B) and 5, 7, 8 (SM4).',
};

export function cloneSpec(spec = DEFAULT_SPEC) {
  return JSON.parse(JSON.stringify(spec));
}
