/**
 * Material library. Colours and finishes are matched to the NASA STS-125
 * photographs in reference/ (see docs/VERIFICATION.md for the comparison).
 */
import * as THREE from 'three';

/**
 * Specular anti-aliasing for normal-mapped metals: where the shading normal
 * changes faster than the pixel grid, widen the highlight instead of letting
 * sub-pixel glints flicker when the camera or a panel moves.
 */
function specularAA(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_physical_fragment>',
    `#include <lights_physical_fragment>
    {
      vec3 dndu = dFdx( normal ), dndv = dFdy( normal );
      float variance = 0.25 * ( dot( dndu, dndu ) + dot( dndv, dndv ) );
      float a2 = material.roughness * material.roughness;
      material.roughness = sqrt( min( 1.0, a2 + min( 2.0 * variance, 0.18 ) ) );
    }`,
  );
}

export function createMaterials(T, mirrorEnv) {
  const M = {};
  const std = (o) => new THREE.MeshStandardMaterial(o);

  // --- hull ---------------------------------------------------------------
  // crinkled aluminised Kapton/Teflon blanket (forward shell, light shield, flare). The
  // photograph shows large folds: broad dark areas that reflect space beside bright sunlit crests.
  M.mli = std({
    color: 0xe4eaf4, metalness: 1, roughness: 1,
    roughnessMap: T.crinkle.rm, metalnessMap: T.crinkle.rm,
    normalMap: T.crinkle.normal, normalScale: new THREE.Vector2(1.35, 1.35),
    envMapIntensity: 1.1,
  });
  // aft-shroud outer skin: flat silvered panels with taped seams, bright in sunlight
  M.quilt = std({
    color: 0xffffff, map: T.quilt.map, metalness: 1, roughness: 1,
    roughnessMap: T.quilt.rm, metalnessMap: T.quilt.rm,
    normalMap: T.quilt.normal, normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: 1.0,
  });
  // New Outer Blanket Layer: smooth light grey panels
  M.nobl = std({ color: 0xc6ccd3, metalness: 0.55, roughness: 0.3, envMapIntensity: 1.0 });
  // equipment-section door without a NOBL
  M.bayDoor = std({ color: 0xffffff, map: T.bayDoor.map, metalness: 0.5, roughness: 0.46 });
  // aft-shroud science-instrument doors
  M.siDoor = std({ color: 0xb7bec6, metalness: 0.55, roughness: 0.38 });
  // WFC3 radiator panel (smooth, bright)
  M.radiator = std({ color: 0xd9dde1, metalness: 0.4, roughness: 0.3 });
  // aft bulkhead: silvered FOSR tape over honeycomb panels, near white in sunlight
  M.bulkhead = std({ color: 0xffffff, map: T.bulkhead.map, metalness: 0.15, roughness: 0.5 });
  // dark thermal patch around the forward low-gain antenna; star-tracker apertures
  M.patch = std({ color: 0x1b1d21, metalness: 0.1, roughness: 0.82 });
  M.fhst = std({ color: 0x040405, metalness: 0, roughness: 0.95 });
  // flat-black interior of the light shield and forward shell
  M.blackInner = std({ color: 0x0a0b0c, metalness: 0, roughness: 0.94 });
  M.shroudInner = std({ color: 0x2a2d31, metalness: 0.4, roughness: 0.7 });
  M.bayWall = std({ color: 0x70777e, metalness: 0.65, roughness: 0.5, side: THREE.DoubleSide });

  // --- metals and paint ----------------------------------------------------
  M.gold = std({ color: 0xcf9f33, metalness: 1, roughness: 0.33 });
  M.anodized = std({ color: 0x8e959c, metalness: 0.85, roughness: 0.42 });
  M.silver = std({ color: 0xd8dce1, metalness: 1, roughness: 0.26 });
  // structural mast of the solar-array wing: satin aluminium. A mirror-like bar 7 m long turns
  // the sun into a narrow specular band that travels along it while the camera moves.
  M.mast = std({ color: 0xd0d5da, metalness: 1, roughness: 0.8 });
  M.white = std({ color: 0xf0f0ec, metalness: 0, roughness: 0.55 });
  M.darkGray = std({ color: 0x3b3e42, metalness: 0.7, roughness: 0.46 });
  M.vent = std({ color: 0xffffff, map: T.vent.map, metalness: 0.5, roughness: 0.5 });
  M.ventGlass = std({ color: 0xffffff, map: T.ventGlass.map, metalness: 0.7, roughness: 0.25 });

  // --- optics --------------------------------------------------------------
  M.mirror = std({ color: 0xe9eef5, metalness: 1, roughness: 0.03, envMap: mirrorEnv, envMapIntensity: 1.0 });
  M.mirrorCell = std({ color: 0x23262a, metalness: 0.7, roughness: 0.5 });
  M.truss = std({ color: 0x1b1d20, metalness: 0.6, roughness: 0.55 });

  // --- solar arrays --------------------------------------------------------
  M.cells = std({ color: 0xffffff, map: T.cells.map, metalness: 0.35, roughness: 0.22, envMapIntensity: 0.9 });
  M.arrayFrame = std({ color: 0xc9cdd1, metalness: 0.6, roughness: 0.45 });
  M.arrayBack = std({ color: 0xffffff, map: T.arrayBack.map, metalness: 0.1, roughness: 0.6 });

  // --- high-gain antennas --------------------------------------------------
  M.hgaDish = std({ color: 0x767d84, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
  M.hgaBoom = std({ color: 0xdde1e5, metalness: 0.7, roughness: 0.36 });

  // --- equipment and instruments -------------------------------------------
  M.boxGray = std({ color: 0x8f969d, metalness: 0.55, roughness: 0.5 });
  M.boxDark = std({ color: 0x2d3136, metalness: 0.45, roughness: 0.55 });
  M.battery = std({ color: 0xb7bcc2, metalness: 0.85, roughness: 0.3 });
  M.rwa = std({ color: 0x9aa1a8, metalness: 0.85, roughness: 0.34 });
  M.instrument = std({ color: 0x858c93, metalness: 0.6, roughness: 0.45 });
  M.instrumentDark = std({ color: 0x24272b, metalness: 0.5, roughness: 0.55 });
  M.pickoff = std({ color: 0xe6ecf4, metalness: 1, roughness: 0.03, envMap: mirrorEnv, envMapIntensity: 1.0 });

  // --- aperture door -------------------------------------------------------
  // sun-facing side: silvered Teflon (FOSR) tape, bright and mirror-like with a faint crinkle
  M.doorOuter = std({
    color: 0xf5f7f9, metalness: 0.45, roughness: 0.28,
    normalMap: T.crinkle.normal, normalScale: new THREE.Vector2(0.22, 0.22), envMapIntensity: 1.15,
  });
  M.doorInner = std({ color: 0x0b0c0d, metalness: 0, roughness: 0.9 });
  M.doorEdge = std({ color: 0xc9a24a, metalness: 1, roughness: 0.36 });

  // --- decals --------------------------------------------------------------
  M.worm = std({
    color: 0xffffff, map: T.worm.map, transparent: true, metalness: 0.1, roughness: 0.55,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false,
  });

  // Specular anti-aliasing on every surface. Thin hardware (rims, handrails, truss members, the array
  // frame) changes its normal faster than the pixel grid, and without this its highlights sparkle as the
  // camera or a panel moves. Measured with the orbit flicker probes.
  for (const k of Object.keys(M)) {
    const mat = M[k];
    if (mat && mat.isMeshStandardMaterial && mat !== M.worm) mat.onBeforeCompile = specularAA;
  }

  // textures that are tiled by geometry UVs in metres
  T.quilt.map.repeat.set(1, 1);
  T.quilt.rm.repeat.set(1, 1);
  T.quilt.normal.repeat.set(1, 1);

  // materials that become translucent in "ghost hull" mode
  M.ghostable = [M.quilt, M.nobl, M.bayDoor, M.siDoor, M.radiator, M.bayWall, M.shroudInner];
  return M;
}

export function setGhost(list, alpha) {
  const on = alpha < 0.999;
  for (const m of list) {
    if (m.transparent !== on || m.opacity !== alpha) {
      m.transparent = on;
      m.opacity = on ? alpha : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    }
  }
}
