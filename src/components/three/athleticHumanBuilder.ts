import * as THREE from 'three';
import type { PhotorealMaterialSet } from './photorealMaterials';

export type MuscleZoneKey =
  | 'chest'
  | 'back'
  | 'legs'
  | 'shoulders'
  | 'arms'
  | 'core';

export interface CrossSection {
  y: number;
  /** Half-width along +X/-X */
  rx: number;
  /** Half-depth along +Z/-Z */
  rz: number;
  /** Optional center X offset */
  ox?: number;
  /** Optional center Z offset */
  oz?: number;
  /** Optional asymmetric front (+Z) multiplier */
  frontScale?: number;
  /** Optional asymmetric back (-Z) multiplier */
  backScale?: number;
  /** Optional radial shaping in local cross-section plane.
   * theta = 0 is +X, theta = PI/2 is +Z (front), theta = PI is -X, theta = 3PI/2 is -Z (back).
   * Return radial multiplier offset (1 = base ellipse).
   */
  mod?: (theta: number, cosT: number, sinT: number) => number;
  /** Optional direct XY/Z displacement after ellipse evaluation */
  disp?: (
    theta: number,
    cosT: number,
    sinT: number
  ) => [dx: number, dy: number, dz: number];
}

export interface LoftOptions {
  radialSegments?: number;
  capBottom?: boolean;
  capTop?: boolean;
  /** UV vertical tile scale */
  vScale?: number;
  /** UV horizontal tile scale */
  uScale?: number;
  /** Uniform radius inflation for conformal muscle highlight shells */
  inflate?: number;
  /** Only generate a specific angular band (radians) for muscle highlights */
  thetaStart?: number;
  thetaLength?: number;
  /** If true, reverse orientation around Z (for horizontal foot loft) */
  axis?: 'y' | 'z';
}

/**
 * Generates a smooth, watertight, outward-facing lofted BufferGeometry from
 * anatomical cross-sections. Automatically welds normals across the u=0/u=1 seam
 * so there is zero visible shading crease on the back of limbs or torso.
 */
export function createLoftedGeometry(
  sections: CrossSection[],
  options: LoftOptions = {}
): THREE.BufferGeometry {
  const {
    radialSegments = 28,
    capBottom = true,
    capTop = true,
    vScale = 2.2,
    uScale = 1.0,
    inflate = 0,
    thetaStart = 0,
    thetaLength = Math.PI * 2,
    axis = 'y',
  } = options;

  const isClosedRing = Math.abs(thetaLength - Math.PI * 2) < 1e-4;
  const doCapBottom = capBottom && isClosedRing;
  const doCapTop = capTop && isClosedRing;

  // Ensure sections are strictly ascending in axial coordinate (guarantee outward winding)
  const ordered =
    sections[0].y <= sections[sections.length - 1].y
      ? sections
      : [...sections].reverse();

  const rowCount = ordered.length;
  const ringVerts = radialSegments + 1;

  // Precompute arc-length V coordinates for uniform texture tiling
  const arcV: number[] = new Array(rowCount).fill(0);
  for (let s = 1; s < rowCount; s++) {
    const prev = ordered[s - 1];
    const curr = ordered[s];
    const dy = curr.y - prev.y;
    const dx = (curr.ox ?? 0) - (prev.ox ?? 0);
    const dz = (curr.oz ?? 0) - (prev.oz ?? 0);
    arcV[s] = arcV[s - 1] + Math.sqrt(dy * dy + dx * dx + dz * dz);
  }
  const totalLen = Math.max(arcV[rowCount - 1], 1e-4);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < rowCount; s++) {
    const sec = ordered[s];
    const ox = sec.ox ?? 0;
    const oz = sec.oz ?? 0;
    const fScale = sec.frontScale ?? 1;
    const bScale = sec.backScale ?? 1;
    const vCoord = (arcV[s] / totalLen) * vScale;

    for (let i = 0; i <= radialSegments; i++) {
      const uFrac = i / radialSegments;
      const theta = thetaStart + uFrac * thetaLength;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const m = sec.mod ? sec.mod(theta, cosT, sinT) : 1;
      const rx = Math.max(0.0005, sec.rx * m + inflate);
      const rzBase = sec.rz * (sinT >= 0 ? fScale : bScale);
      const rz = Math.max(0.0005, rzBase * m + inflate);

      let lx = ox + cosT * rx;
      let ly = sec.y;
      let lz = oz + sinT * rz;

      if (sec.disp) {
        const [dx, dy, dz] = sec.disp(theta, cosT, sinT);
        lx += dx;
        ly += dy;
        lz += dz;
      }

      if (axis === 'z') {
        // Horizontal loft (e.g. foot running along +Z from heel to toe)
        // Map sec.y -> Z, sec.ox/cosT -> X, sec.oz/sinT -> Y (upward when sinT > 0)
        positions.push(lx, lz, ly);
      } else {
        positions.push(lx, ly, lz);
      }
      uvs.push(uFrac * uScale, vCoord);
    }
  }

  // Side quads — outward winding verified:
  // For axis === 'y': (a, d, b) and (d, c, b) produce (up x +theta) = OUTWARD
  // For axis === 'z': mapping (x, z, y) flips handedness once, so reverse winding
  for (let s = 0; s < rowCount - 1; s++) {
    for (let i = 0; i < radialSegments; i++) {
      const a = s * ringVerts + i;
      const b = a + 1;
      const d = (s + 1) * ringVerts + i;
      const c = d + 1;
      if (axis === 'z') {
        indices.push(a, b, d, d, b, c);
      } else {
        indices.push(a, d, b, d, c, b);
      }
    }
  }

  // Bottom cap (outward normal points -Y for axis='y', -Z for axis='z')
  if (doCapBottom) {
    const sec = ordered[0];
    const centerIdx = positions.length / 3;
    const capOffset = Math.min(sec.rx, sec.rz) * 0.16;
    if (axis === 'z') {
      positions.push(sec.ox ?? 0, sec.oz ?? 0, sec.y - capOffset);
    } else {
      positions.push(sec.ox ?? 0, sec.y - capOffset, sec.oz ?? 0);
    }
    uvs.push(0.5, 0);
    for (let i = 0; i < radialSegments; i++) {
      const a = i;
      const b = i + 1;
      if (axis === 'z') {
        indices.push(centerIdx, b, a);
      } else {
        indices.push(centerIdx, a, b);
      }
    }
  }

  // Top cap (outward normal points +Y for axis='y', +Z for axis='z')
  if (doCapTop) {
    const sec = ordered[rowCount - 1];
    const centerIdx = positions.length / 3;
    const topBase = (rowCount - 1) * ringVerts;
    const capOffset = Math.min(sec.rx, sec.rz) * 0.16;
    if (axis === 'z') {
      positions.push(sec.ox ?? 0, sec.oz ?? 0, sec.y + capOffset);
    } else {
      positions.push(sec.ox ?? 0, sec.y + capOffset, sec.oz ?? 0);
    }
    uvs.push(0.5, vScale);
    for (let i = 0; i < radialSegments; i++) {
      const a = topBase + i;
      const b = topBase + i + 1;
      if (axis === 'z') {
        indices.push(centerIdx, a, b);
      } else {
        indices.push(centerIdx, b, a);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld normals across u=0 / u=1 seam for completely invisible seam shading
  if (isClosedRing) {
    const nAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let s = 0; s < rowCount; s++) {
      const i0 = s * ringVerts;
      const i1 = s * ringVerts + radialSegments;
      const nx = nAttr.getX(i0) + nAttr.getX(i1);
      const ny = nAttr.getY(i0) + nAttr.getY(i1);
      const nz = nAttr.getZ(i0) + nAttr.getZ(i1);
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
      nAttr.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    nAttr.needsUpdate = true;
  }

  return geo;
}

/** Smooth gaussian bell bump helper for muscle sculpting */
function bump(val: number, center: number, width: number): number {
  const d = (val - center) / width;
  return Math.exp(-d * d);
}

/** Symmetric angular bump around +X/-X angles */
function symAngleBump(sinT: number, cosT: number, targetCos: number, targetSin: number, width: number): number {
  const dot = Math.max(-1, Math.min(1, Math.abs(cosT) * targetCos + sinT * targetSin));
  const ang = Math.acos(dot);
  return bump(ang, 0, width);
}

/** Helper to attach a mesh cleanly */
function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

/**
 * Shared builder context passed from ExerciseHumanoidRig and PhotorealHumanRig.
 */
export interface AthleticBuilderContext {
  pm: PhotorealMaterialSet;
  muscleBaseMat: THREE.Material;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  registerMuscle?: (zone: MuscleZoneKey, mesh: THREE.Mesh) => void;
  registerFlexMesh?: (zone: MuscleZoneKey, mesh: THREE.Mesh) => void;
}

/**
 * Adds a smooth, boundary-zero GPU morph target for realistic volume-conserving
 * muscle contraction without seam tearing or sudden protrusions.
 */
function attachMuscleFlexMorph(
  geo: THREE.BufferGeometry,
  offsetFn: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number, number]
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const target = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = nrm.getX(i);
    const ny = nrm.getY(i);
    const nz = nrm.getZ(i);
    const [dx, dy, dz] = offsetFn(x, y, z, nx, ny, nz);
    target[i * 3] = x + dx;
    target[i * 3 + 1] = y + dy;
    target[i * 3 + 2] = z + dz;
  }
  geo.morphAttributes.position = [new THREE.Float32BufferAttribute(target, 3)];
}

// ============================================================================
// 1. PELVIS & GLUTES / COMPRESSION SHORTS & HIGH-WAISTED LEGGINGS
// ============================================================================
export function buildAthleticPelvis(
  parent: THREE.Object3D,
  isMale: boolean,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;

  const sections: CrossSection[] = isMale
    ? [
        {
          y: -0.095,
          rx: 0.132,
          rz: 0.092,
          oz: -0.008,
          frontScale: 0.88,
          backScale: 1.12,
          mod: (_t, c, s) =>
            1 +
            0.08 * bump(s, -0.82, 0.42) * bump(Math.abs(c), 0.56, 0.34) -
            0.07 * bump(s, -1, 0.16) * bump(c, 0, 0.14) -
            0.12 * bump(s, 0.9, 0.35) * bump(c, 0, 0.25),
        },
        {
          y: -0.055,
          rx: 0.156,
          rz: 0.112,
          oz: -0.012,
          frontScale: 0.88,
          backScale: 1.2,
          mod: (_t, c, s) =>
            1 +
            0.13 * bump(s, -0.86, 0.4) * bump(Math.abs(c), 0.56, 0.36) -
            0.085 * bump(s, -1, 0.16) * bump(c, 0, 0.12),
        },
        {
          y: -0.01,
          rx: 0.164,
          rz: 0.116,
          oz: -0.01,
          frontScale: 0.9,
          backScale: 1.2,
          mod: (_t, c, s) =>
            1 +
            0.14 * bump(s, -0.86, 0.42) * bump(Math.abs(c), 0.55, 0.38) -
            0.08 * bump(s, -1, 0.16) * bump(c, 0, 0.13),
        },
        {
          y: 0.036,
          rx: 0.154,
          rz: 0.106,
          oz: -0.004,
          frontScale: 0.94,
          backScale: 1.08,
          mod: (_t, c, s) =>
            1 +
            0.055 * bump(s, -0.82, 0.42) * bump(Math.abs(c), 0.52, 0.36) +
            0.03 * bump(Math.abs(c), 0.95, 0.26),
        },
        {
          y: 0.078,
          rx: 0.141,
          rz: 0.098,
          oz: 0,
          frontScale: 0.97,
          backScale: 1.02,
        },
      ]
    : [
        {
          y: -0.098,
          rx: 0.138,
          rz: 0.098,
          oz: -0.01,
          frontScale: 0.86,
          backScale: 1.22,
          mod: (_t, c, s) =>
            1 +
            0.12 * bump(s, -0.86, 0.42) * bump(Math.abs(c), 0.55, 0.35) -
            0.09 * bump(s, -1, 0.15) * bump(c, 0, 0.12) -
            0.1 * bump(s, 0.92, 0.32) * bump(c, 0, 0.22),
        },
        {
          y: -0.052,
          rx: 0.164,
          rz: 0.118,
          oz: -0.015,
          frontScale: 0.85,
          backScale: 1.28,
          mod: (_t, c, s) =>
            1 +
            0.16 * bump(s, -0.88, 0.42) * bump(Math.abs(c), 0.54, 0.36) -
            0.1 * bump(s, -1, 0.14) * bump(c, 0, 0.12),
        },
        {
          y: 0.0,
          rx: 0.168,
          rz: 0.118,
          oz: -0.012,
          frontScale: 0.88,
          backScale: 1.24,
          mod: (_t, c, s) =>
            1 +
            0.15 * bump(s, -0.86, 0.42) * bump(Math.abs(c), 0.54, 0.36) -
            0.085 * bump(s, -1, 0.14) * bump(c, 0, 0.12),
        },
        {
          y: 0.048,
          rx: 0.146,
          rz: 0.102,
          oz: -0.005,
          frontScale: 0.92,
          backScale: 1.1,
        },
        {
          y: 0.09,
          rx: 0.124,
          rz: 0.089,
          oz: 0.0,
          frontScale: 0.96,
          backScale: 1.02,
        },
      ];

  const pelvisGeo = trackGeo(
    createLoftedGeometry(sections, { radialSegments: 32, vScale: 0.9, uScale: 1.5 })
  );
  addMesh(parent, pelvisGeo, pm.wear);

  // Subtle compression waistband seam & teal athletic accent stripe
  const wbY = isMale ? 0.064 : 0.078;
  const wbRx = isMale ? 0.143 : 0.127;
  const wbRz = isMale ? 0.10 : 0.091;
  const wbGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: wbY - 0.014, rx: wbRx + 0.004, rz: wbRz + 0.004 },
        { y: wbY + 0.012, rx: wbRx + 0.002, rz: wbRz + 0.002 },
      ],
      { radialSegments: 30, capBottom: false, capTop: false, vScale: 0.4 }
    )
  );
  addMesh(parent, wbGeo, pm.wearSeam);

  // Thin emerald athletic piping right below waistband top
  const pipeGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: wbY + 0.002, rx: wbRx + 0.0055, rz: wbRz + 0.0055 },
        { y: wbY + 0.0085, rx: wbRx + 0.005, rz: wbRz + 0.005 },
      ],
      { radialSegments: 30, capBottom: false, capTop: false, vScale: 0.2 }
    )
  );
  addMesh(parent, pipeGeo, pm.wearAccent, false);

  // Athletic glute muscle highlight shell (conformal!)
  if (registerMuscle) {
    const hlGeo = trackGeo(
      createLoftedGeometry(sections.slice(0, 4), {
        radialSegments: 24,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
        thetaStart: Math.PI * 1.12,
        thetaLength: Math.PI * 0.76,
      })
    );
    const hl = addMesh(parent, hlGeo, muscleBaseMat, false, false);
    registerMuscle('legs', hl);
  }
}

// ============================================================================
// 2. LOWER TORSO (WAIST / ABS / OBLIQUES / LUMBAR)
// ============================================================================
export function buildAthleticLowerTorso(
  parent: THREE.Object3D,
  isMale: boolean,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;

  const sections: CrossSection[] = isMale
    ? [
        {
          y: -0.025,
          rx: 0.141,
          rz: 0.098,
          frontScale: 0.98,
          backScale: 1.0,
        },
        {
          y: 0.032,
          rx: 0.136,
          rz: 0.097,
          frontScale: 1.02,
          backScale: 0.98,
          mod: (_t, c, s) =>
            1 +
            0.036 * bump(s, 0.95, 0.34) * bump(Math.abs(c), 0.3, 0.24) -
            0.028 * bump(s, 1, 0.2) * bump(c, 0, 0.09) +
            0.024 * bump(Math.abs(c), 0.9, 0.28) * bump(s, 0.15, 0.5) -
            0.026 * bump(s, -1, 0.24) * bump(c, 0, 0.16),
        },
        {
          y: 0.092,
          rx: 0.14,
          rz: 0.1,
          frontScale: 1.04,
          backScale: 0.98,
          mod: (_t, c, s) =>
            1 +
            0.045 * bump(s, 0.94, 0.32) * bump(Math.abs(c), 0.28, 0.22) -
            0.03 * bump(s, 1, 0.18) * bump(c, 0, 0.09) +
            0.038 * bump(s, -0.88, 0.32) * bump(Math.abs(c), 0.38, 0.26) -
            0.034 * bump(s, -1, 0.16) * bump(c, 0, 0.14),
        },
        {
          y: 0.15,
          rx: 0.15,
          rz: 0.105,
          frontScale: 1.05,
          backScale: 1.0,
          mod: (_t, c, s) =>
            1 +
            0.042 * bump(s, 0.94, 0.32) * bump(Math.abs(c), 0.3, 0.23) -
            0.026 * bump(s, 1, 0.18) * bump(c, 0, 0.1) +
            0.035 * bump(s, -0.88, 0.34) * bump(Math.abs(c), 0.42, 0.28) -
            0.03 * bump(s, -1, 0.18) * bump(c, 0, 0.14),
        },
        {
          y: 0.205,
          rx: 0.162,
          rz: 0.11,
          frontScale: 1.06,
          backScale: 1.02,
          mod: (_t, c, s) =>
            1 - 0.028 * bump(s, -1, 0.18) * bump(c, 0, 0.14),
        },
      ]
    : [
        {
          y: -0.025,
          rx: 0.125,
          rz: 0.089,
          frontScale: 0.96,
          backScale: 1.02,
        },
        {
          y: 0.035,
          rx: 0.114,
          rz: 0.083,
          frontScale: 0.98,
          backScale: 0.98,
          mod: (_t, c, s) =>
            1 +
            0.022 * bump(s, 0.94, 0.35) * bump(Math.abs(c), 0.25, 0.22) -
            0.024 * bump(s, -1, 0.2) * bump(c, 0, 0.16),
        },
        {
          y: 0.095,
          rx: 0.118,
          rz: 0.086,
          frontScale: 1.0,
          backScale: 0.98,
          mod: (_t, c, s) =>
            1 +
            0.026 * bump(s, 0.94, 0.35) * bump(Math.abs(c), 0.25, 0.22) +
            0.026 * bump(s, -0.88, 0.34) * bump(Math.abs(c), 0.36, 0.25) -
            0.028 * bump(s, -1, 0.18) * bump(c, 0, 0.14),
        },
        {
          y: 0.15,
          rx: 0.132,
          rz: 0.094,
          frontScale: 1.02,
          backScale: 1.0,
        },
        {
          y: 0.205,
          rx: 0.146,
          rz: 0.1,
          frontScale: 1.04,
          backScale: 1.02,
        },
      ];

  const abGeo = trackGeo(
    createLoftedGeometry(sections, { radialSegments: 32, vScale: 1.1, uScale: 1.5 })
  );
  attachMuscleFlexMorph(abGeo, (x, y, z, nx, ny, nz) => {
    // Subtle core brace centered on front abdominal wall (zero at top/bottom seams)
    const yEnv = bump(y, 0.095, 0.068) * Math.min(1, Math.max(0, (y + 0.015) / 0.035)) * Math.min(1, Math.max(0, (0.195 - y) / 0.035));
    const frontEnv = z > 0 ? Math.pow(Math.max(0, nz), 1.4) * bump(Math.abs(x), 0.038, 0.055) : 0;
    const swell = 0.0028 * yEnv * frontEnv;
    return [nx * swell, ny * swell * 0.2, nz * swell];
  });
  const abMesh = addMesh(parent, abGeo, pm.wear);
  ctx.registerFlexMesh?.('core', abMesh);

  // Subtle side athletic panel gussets for sharp silhouette definition
  for (const side of [1, -1]) {
    const thetaMid = side === 1 ? 0 : Math.PI;
    const panelGeo = trackGeo(
      createLoftedGeometry(sections, {
        radialSegments: 10,
        capBottom: false,
        capTop: false,
        inflate: 0.0014,
        thetaStart: thetaMid - 0.28,
        thetaLength: 0.56,
        vScale: 0.8,
      })
    );
    addMesh(parent, panelGeo, pm.wearPanel, false);
  }

  // Conformal core highlight shell (front abs/obliques)
  if (registerMuscle) {
    const hlGeo = trackGeo(
      createLoftedGeometry(sections.slice(1, 5), {
        radialSegments: 22,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
        thetaStart: Math.PI * 0.16,
        thetaLength: Math.PI * 0.68,
      })
    );
    const hl = addMesh(parent, hlGeo, muscleBaseMat, false, false);
    registerMuscle('core', hl);
  }
}

// ============================================================================
// 3. UPPER TORSO (SCULPTED PECS/BUST, V-TAPER LATS, TRAPS, CLAVICLE, COLLAR)
// ============================================================================
export function buildAthleticUpperTorso(
  parent: THREE.Object3D,
  isMale: boolean,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;

  const sections: CrossSection[] = isMale
    ? [
        {
          y: -0.022,
          rx: 0.162,
          rz: 0.109,
          frontScale: 1.06,
          backScale: 1.02,
          mod: (_t, c, s) =>
            1 - 0.028 * bump(s, -1, 0.18) * bump(c, 0, 0.15),
        },
        {
          y: 0.042,
          rx: 0.178,
          rz: 0.116,
          frontScale: 1.08,
          backScale: 1.05,
          mod: (_t, c, s) =>
            1 +
            // Lower lat V-taper flare
            0.095 * symAngleBump(s, c, 0.86, -0.5, 0.56) +
            // Ribcage serratus curve
            0.04 * bump(s, 0.85, 0.4) * bump(Math.abs(c), 0.36, 0.3) -
            0.035 * bump(s, -1, 0.16) * bump(c, 0, 0.14),
        },
        {
          y: 0.108,
          rx: 0.198,
          rz: 0.122,
          frontScale: 1.15,
          backScale: 1.1,
          mod: (_t, c, s) =>
            1 +
            // Smooth balanced pectoral lower shelf
            0.092 * bump(s, 0.9, 0.4) * bump(Math.abs(c), 0.45, 0.34) -
            0.042 * bump(s, 1, 0.2) * bump(c, 0, 0.12) +
            // Harmonious athletic lats & scapulae
            0.088 * symAngleBump(s, c, 0.82, -0.56, 0.6) -
            0.036 * bump(s, -1, 0.18) * bump(c, 0, 0.15),
        },
        {
          y: 0.168,
          rx: 0.208,
          rz: 0.119,
          frontScale: 1.13,
          backScale: 1.12,
          mod: (_t, c, s) =>
            1 +
            // Smooth upper pectoral fullness
            0.1 * bump(s, 0.92, 0.42) * bump(Math.abs(c), 0.48, 0.36) -
            0.045 * bump(s, 1, 0.2) * bump(c, 0, 0.13) +
            // Upper back rhomboids/traps
            0.075 * bump(s, -0.82, 0.42) * bump(Math.abs(c), 0.48, 0.38) -
            0.034 * bump(s, -1, 0.18) * bump(c, 0, 0.14),
        },
        {
          y: 0.214,
          rx: 0.192,
          rz: 0.104,
          oz: -0.004,
          frontScale: 1.05,
          backScale: 1.12,
          mod: (_t, c, s) =>
            1 +
            0.045 * bump(s, 0.9, 0.38) * bump(Math.abs(c), 0.42, 0.34) +
            0.075 * bump(s, -0.78, 0.4) * bump(Math.abs(c), 0.4, 0.35),
        },
        {
          y: 0.244,
          rx: 0.118,
          rz: 0.082,
          oz: -0.006,
          frontScale: 0.95,
          backScale: 1.12,
          mod: (_t, c, s) =>
            1 + 0.07 * bump(s, -0.65, 0.48) * bump(Math.abs(c), 0.65, 0.35),
        },
        {
          y: 0.264,
          rx: 0.068,
          rz: 0.065,
          oz: 0.002,
        },
      ]
    : [
        {
          y: -0.022,
          rx: 0.146,
          rz: 0.099,
          frontScale: 1.03,
          backScale: 1.02,
          mod: (_t, c, s) =>
            1 - 0.025 * bump(s, -1, 0.18) * bump(c, 0, 0.14),
        },
        {
          y: 0.045,
          rx: 0.158,
          rz: 0.104,
          frontScale: 1.06,
          backScale: 1.04,
          mod: (_t, c, s) =>
            1 +
            0.06 * symAngleBump(s, c, 0.85, -0.5, 0.55) -
            0.03 * bump(s, -1, 0.16) * bump(c, 0, 0.14),
        },
        {
          y: 0.11,
          rx: 0.172,
          rz: 0.112,
          frontScale: 1.24,
          backScale: 1.08,
          mod: (_t, c, s) =>
            1 +
            // Smooth natural athletic female bust contour
            0.14 * bump(s, 0.88, 0.38) * bump(Math.abs(c), 0.44, 0.34) -
            0.07 * bump(s, 1, 0.18) * bump(c, 0, 0.12) +
            0.065 * symAngleBump(s, c, 0.8, -0.55, 0.55) -
            0.036 * bump(s, -1, 0.16) * bump(c, 0, 0.14),
        },
        {
          y: 0.165,
          rx: 0.179,
          rz: 0.11,
          frontScale: 1.22,
          backScale: 1.1,
          mod: (_t, c, s) =>
            1 +
            0.125 * bump(s, 0.9, 0.38) * bump(Math.abs(c), 0.45, 0.34) -
            0.06 * bump(s, 1, 0.18) * bump(c, 0, 0.12) +
            0.065 * bump(s, -0.82, 0.38) * bump(Math.abs(c), 0.45, 0.36) -
            0.032 * bump(s, -1, 0.16) * bump(c, 0, 0.14),
        },
        {
          y: 0.21,
          rx: 0.166,
          rz: 0.094,
          oz: -0.004,
          frontScale: 1.02,
          backScale: 1.08,
        },
        {
          y: 0.242,
          rx: 0.104,
          rz: 0.074,
          oz: -0.004,
          frontScale: 0.96,
          backScale: 1.08,
        },
        {
          y: 0.264,
          rx: 0.058,
          rz: 0.056,
          oz: 0.002,
        },
      ];

  const chestGeo = trackGeo(
    createLoftedGeometry(sections, { radialSegments: 38, vScale: 1.25, uScale: 1.6 })
  );
  attachMuscleFlexMorph(chestGeo, (x, y, z, nx, ny, nz) => {
    // Smooth pectoral contraction (gentle forward/inward firming; zero at collar/waist/sides)
    const yEnv =
      bump(y, 0.138, 0.058) *
      Math.min(1, Math.max(0, (y - 0.04) / 0.04)) *
      Math.min(1, Math.max(0, (0.23 - y) / 0.035));
    const pecEnv =
      z > 0.02
        ? Math.pow(Math.max(0, nz), 1.35) *
          bump(Math.abs(x), isMale ? 0.072 : 0.06, 0.065)
        : 0;
    const swell = (isMale ? 0.0048 : 0.003) * yEnv * pecEnv;
    const pinchX = -Math.sign(x) * 0.0012 * yEnv * pecEnv;
    return [nx * swell + pinchX, ny * swell * 0.25, nz * swell];
  });
  const chestMesh = addMesh(parent, chestGeo, pm.wear);
  ctx.registerFlexMesh?.('chest', chestMesh);

  // Subtle lighter slate side athletic compression panels curving up into armpits
  for (const side of [1, -1]) {
    const thetaMid = side === 1 ? 0 : Math.PI;
    const panelGeo = trackGeo(
      createLoftedGeometry(sections.slice(0, 4), {
        radialSegments: 10,
        capBottom: false,
        capTop: false,
        inflate: 0.0015,
        thetaStart: thetaMid - 0.28,
        thetaLength: 0.56,
        vScale: 0.9,
      })
    );
    addMesh(parent, panelGeo, pm.wearPanel, false);
  }

  // Crew-neck collar seam + crisp subtle emerald athletic collar trim
  const colR = isMale ? 0.068 : 0.059;
  const colGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: 0.248, rx: colR + 0.011, rz: colR + 0.008, oz: 0.004 },
        { y: 0.266, rx: colR + 0.003, rz: colR + 0.002, oz: 0.003 },
      ],
      { radialSegments: 28, capBottom: false, capTop: false, vScale: 0.3 }
    )
  );
  addMesh(parent, colGeo, pm.wearSeam);

  // Small center back emerald athletic badge strip at upper nape
  const napeStripGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: 0.212, rx: 0.194, rz: 0.107, oz: -0.004, backScale: 1.12 },
        { y: 0.236, rx: 0.145, rz: 0.091, oz: -0.005, backScale: 1.12 },
      ],
      {
        radialSegments: 8,
        capBottom: false,
        capTop: false,
        inflate: 0.0022,
        thetaStart: Math.PI * 1.44,
        thetaLength: Math.PI * 0.12,
      }
    )
  );
  addMesh(parent, napeStripGeo, pm.wearAccent, false);

  // Conformal active muscle highlight shells clinging tightly to chest & back
  if (registerMuscle) {
    const chestHlGeo = trackGeo(
      createLoftedGeometry(sections.slice(2, 5), {
        radialSegments: 26,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
        thetaStart: Math.PI * 0.16,
        thetaLength: Math.PI * 0.68,
      })
    );
    registerMuscle('chest', addMesh(parent, chestHlGeo, muscleBaseMat, false, false));

    const backHlGeo = trackGeo(
      createLoftedGeometry(sections.slice(1, 5), {
        radialSegments: 26,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
        thetaStart: Math.PI * 1.14,
        thetaLength: Math.PI * 0.72,
      })
    );
    registerMuscle('back', addMesh(parent, backHlGeo, muscleBaseMat, false, false));
  }
}

// ============================================================================
// 4. NECK (SCULPTED SCM LINES + BASE TRAP FLARE)
// ============================================================================
export function buildAthleticNeck(
  parent: THREE.Object3D,
  isMale: boolean,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo } = ctx;
  const rBase = isMale ? 0.062 : 0.05;
  const rMid = isMale ? 0.054 : 0.044;
  const rTop = isMale ? 0.052 : 0.043;

  const sections: CrossSection[] = [
    {
      y: -0.016,
      rx: rBase * 1.24,
      rz: rBase * 1.08,
      oz: -0.004,
      mod: (_t, c, s) =>
        1 +
        0.055 * bump(s, -0.5, 0.45) * bump(Math.abs(c), 0.78, 0.32) -
        // Subtle suprasternal notch dip in front base of neck
        0.045 * bump(s, 0.98, 0.22) * bump(c, 0, 0.2),
    },
    {
      y: 0.024,
      rx: rMid * 1.06,
      rz: rMid * 1.04,
      oz: 0.0,
      mod: (_t, c, s) =>
        1 +
        0.05 * bump(s, 0.78, 0.4) * bump(Math.abs(c), 0.48, 0.24) +
        (isMale ? 0.055 * bump(s, 1, 0.18) * bump(c, 0, 0.16) : 0),
    },
    {
      y: 0.068,
      rx: rMid,
      rz: rMid * 1.02,
      oz: 0.004,
      mod: (_t, c, s) =>
        1 + 0.042 * bump(s, 0.75, 0.38) * bump(Math.abs(c), 0.56, 0.24),
    },
    { y: 0.114, rx: rTop, rz: rTop * 1.05, oz: 0.008 },
  ];

  const neckGeo = trackGeo(
    createLoftedGeometry(sections, { radialSegments: 26, vScale: 0.65 })
  );
  addMesh(parent, neckGeo, pm.skin);

  // Subtle sculpted collarbones (clavicles) resting naturally at neck base
  for (const s of [1, -1]) {
    const clavCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.014, 0.0, 0.054),
      new THREE.Vector3(s * (isMale ? 0.062 : 0.052), 0.006, 0.046),
      new THREE.Vector3(s * (isMale ? 0.106 : 0.09), 0.01, 0.02),
    ]);
    const clavGeo = trackGeo(new THREE.TubeGeometry(clavCurve, 10, 0.0065, 8, false));
    addMesh(parent, clavGeo, pm.skin, false);
  }
}

/** Helper to create a smooth tapered curved tube for brows, lashes, lips, and hair locks */
function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  radialSegments: number,
  radiusAt: (t: number) => number,
  scaleY = 1.0
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const ringVerts = radialSegments + 1;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.00025, radiusAt(t));
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const ang = u * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang) * scaleY;
      positions.push(
        pt.x + r * (cosA * N.x + sinA * B.x),
        pt.y + r * (cosA * N.y + sinA * B.y),
        pt.z + r * (cosA * N.z + sinA * B.z)
      );
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringVerts + j;
      const b = a + 1;
      const d = (i + 1) * ringVerts + j;
      const c = d + 1;
      indices.push(a, b, d, d, b, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 5. LIFELIKE SCULPTED HUMAN HEAD, ANATOMICAL FACE & LAYERED COMBED HAIR
// ============================================================================
export function buildAthleticHead(
  parent: THREE.Object3D,
  isMale: boolean,
  offsetY: number,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo } = ctx;
  const g = new THREE.Group();
  g.position.set(0, offsetY, 0);
  parent.add(g);

  const sx = isMale ? 1.0 : 0.92;
  const sy = isMale ? 1.0 : 0.95;
  const sz = isMale ? 1.0 : 0.94;

  // Anatomically proportioned skull + chiseled jaw + recessed orbits + labiomental dip
  // Lower face is gently recessed behind the nose tip for a true human side profile!
  const headSections: CrossSection[] = [
    // Chin base
    {
      y: -0.092 * sy,
      rx: (isMale ? 0.022 : 0.017) * sx,
      rz: 0.024 * sz,
      oz: 0.056 * sz,
    },
    // Chin & lower jawline
    {
      y: -0.072 * sy,
      rx: (isMale ? 0.049 : 0.04) * sx,
      rz: 0.052 * sz,
      oz: 0.026 * sz,
      frontScale: 1.06,
      backScale: 0.88,
      mod: (_t, c, s) =>
        1 +
        (isMale ? 0.075 : 0.02) * bump(s, 0.45, 0.48) * bump(Math.abs(c), 0.86, 0.3) +
        (isMale ? 0.025 : 0.01) * bump(s, 0.96, 0.25) * bump(c, 0, 0.22),
    },
    // Labiomental hollow just below lower lip
    {
      y: -0.056 * sy,
      rx: (isMale ? 0.059 : 0.052) * sx,
      rz: 0.062 * sz,
      oz: 0.016 * sz,
      frontScale: 0.98,
      backScale: 0.94,
    },
    // Mouth plane & lower cheeks
    {
      y: -0.036 * sy,
      rx: (isMale ? 0.067 : 0.059) * sx,
      rz: 0.073 * sz,
      oz: 0.01 * sz,
      frontScale: 1.0,
      backScale: 0.96,
      mod: (_t, c, s) =>
        1 +
        0.02 * bump(s, 0.95, 0.28) * bump(c, 0, 0.32) +
        (isMale ? 0.055 : 0.015) * bump(s, -0.08, 0.48) * bump(Math.abs(c), 0.94, 0.24),
    },
    // Cheekbones (zygomatic arch) & subtle buccal curve
    {
      y: -0.002 * sy,
      rx: 0.076 * sx,
      rz: 0.087 * sz,
      oz: -0.002 * sz,
      frontScale: 0.96,
      backScale: 1.02,
      mod: (_t, c, s) =>
        1 +
        0.065 * bump(s, 0.72, 0.36) * bump(Math.abs(c), 0.62, 0.3) -
        0.025 * bump(s, 0.92, 0.22) * bump(Math.abs(c), 0.35, 0.16),
    },
    // Eye sockets & temples
    {
      y: 0.024 * sy,
      rx: 0.078 * sx,
      rz: 0.092 * sz,
      oz: -0.008 * sz,
      frontScale: 0.94,
      backScale: 1.05,
      mod: (_t, c, s) =>
        1 -
        // True recessed orbital sockets so eyeballs sit naturally deep inside face
        0.088 * bump(s, 0.95, 0.2) * bump(Math.abs(c), 0.35, 0.15) +
        0.045 * bump(s, 1, 0.12) * bump(c, 0, 0.1),
    },
    // Brow ridge / lower forehead
    {
      y: 0.052 * sy,
      rx: 0.079 * sx,
      rz: 0.095 * sz,
      oz: -0.01 * sz,
      frontScale: isMale ? 1.0 : 0.95,
      backScale: 1.07,
      mod: (_t, c, s) =>
        1 + (isMale ? 0.036 : 0.012) * bump(s, 0.92, 0.28) * bump(c, 0, 0.48),
    },
    // Upper forehead & parietal curve
    {
      y: 0.084 * sy,
      rx: 0.073 * sx,
      rz: 0.088 * sz,
      oz: -0.012 * sz,
      frontScale: 0.94,
      backScale: 1.08,
    },
    // Crown
    {
      y: 0.112 * sy,
      rx: 0.045 * sx,
      rz: 0.058 * sz,
      oz: -0.01 * sz,
    },
  ];

  const headGeo = trackGeo(
    createLoftedGeometry(headSections, { radialSegments: 36, vScale: 0.95 })
  );
  addMesh(g, headGeo, pm.skin);

  // Sculpted Multi-Part Human Nose (continuous bridge + rounded tip + alae wings + recessed nostrils)
  const noseBridgeGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: -0.019 * sy, rx: 0.0082 * sx, rz: 0.0085 * sz, oz: 0.088 * sz },
        { y: -0.012 * sy, rx: 0.0108 * sx, rz: 0.0115 * sz, oz: 0.093 * sz },
        { y: -0.004 * sy, rx: 0.0095 * sx, rz: 0.0118 * sz, oz: 0.091 * sz },
        { y: 0.014 * sy, rx: 0.0074 * sx, rz: 0.01 * sz, oz: 0.084 * sz },
        { y: 0.033 * sy, rx: 0.0068 * sx, rz: 0.008 * sz, oz: 0.076 * sz },
      ],
      { radialSegments: 16, vScale: 0.35 }
    )
  );
  addMesh(g, noseBridgeGeo, pm.skin, false);

  const noseWingGeo = trackGeo(new THREE.SphereGeometry(0.0072, 12, 10));
  const nostrilGeo = trackGeo(new THREE.SphereGeometry(0.0036, 10, 8));
  for (const s of [1, -1]) {
    const wing = addMesh(g, noseWingGeo, pm.skin, false);
    wing.position.set(s * 0.0098 * sx, -0.0135 * sy, 0.0865 * sz);
    wing.scale.set(0.92 * sx, 0.85 * sy, 1.15 * sz);

    const nostril = addMesh(g, nostrilGeo, pm.cavity, false);
    nostril.position.set(s * 0.006 * sx, -0.0172 * sy, 0.0895 * sz);
    nostril.scale.set(0.92 * sx, 0.45 * sy, 1.25 * sz);
    nostril.rotation.y = s * 0.35;
  }

  // Sculpted Anatomical Lips (cupid's bow upper lip + fuller lower lip + subtle parting line)
  const mouthHalfW = (isMale ? 0.0235 : 0.0215) * sx;
  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mouthHalfW, -0.04 * sy, 0.076 * sz),
    new THREE.Vector3(-mouthHalfW * 0.56, -0.0365 * sy, 0.0835 * sz),
    new THREE.Vector3(-mouthHalfW * 0.22, -0.0358 * sy, 0.0862 * sz),
    new THREE.Vector3(0, -0.0372 * sy, 0.0868 * sz), // Cupid's bow center dip
    new THREE.Vector3(mouthHalfW * 0.22, -0.0358 * sy, 0.0862 * sz),
    new THREE.Vector3(mouthHalfW * 0.56, -0.0365 * sy, 0.0835 * sz),
    new THREE.Vector3(mouthHalfW, -0.04 * sy, 0.076 * sz),
  ]);
  const upperLipGeo = trackGeo(
    createTaperedTube(
      upperLipCurve,
      20,
      10,
      (t) => 0.0014 + Math.sin(t * Math.PI) * (isMale ? 0.0033 : 0.0038),
      0.85
    )
  );
  addMesh(g, upperLipGeo, pm.lip, false);

  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mouthHalfW * 0.96, -0.0402 * sy, 0.076 * sz),
    new THREE.Vector3(-mouthHalfW * 0.5, -0.0445 * sy, 0.0822 * sz),
    new THREE.Vector3(0, -0.0458 * sy, 0.0848 * sz),
    new THREE.Vector3(mouthHalfW * 0.5, -0.0445 * sy, 0.0822 * sz),
    new THREE.Vector3(mouthHalfW * 0.96, -0.0402 * sy, 0.076 * sz),
  ]);
  const lowerLipGeo = trackGeo(
    createTaperedTube(
      lowerLipCurve,
      20,
      10,
      (t) => 0.0014 + Math.sin(t * Math.PI) * (isMale ? 0.004 : 0.0046),
      0.82
    )
  );
  addMesh(g, lowerLipGeo, pm.lip, false);

  const mouthPartCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mouthHalfW * 0.98, -0.04 * sy, 0.0765 * sz),
    new THREE.Vector3(-mouthHalfW * 0.45, -0.0408 * sy, 0.0845 * sz),
    new THREE.Vector3(0, -0.0406 * sy, 0.0868 * sz),
    new THREE.Vector3(mouthHalfW * 0.45, -0.0408 * sy, 0.0845 * sz),
    new THREE.Vector3(mouthHalfW * 0.98, -0.04 * sy, 0.0765 * sz),
  ]);
  const mouthPartGeo = trackGeo(
    createTaperedTube(mouthPartCurve, 18, 6, (t) => 0.0005 + Math.sin(t * Math.PI) * 0.0008, 0.7)
  );
  addMesh(g, mouthPartGeo, pm.cavity, false);

  // Recessed Human Eyes (sclera + radial iris disc + upper/lower eyelids + dark lash line)
  const scleraGeo = trackGeo(new THREE.SphereGeometry(0.0118, 18, 14));
  const irisDiscGeo = trackGeo(new THREE.CircleGeometry(0.0059, 24));
  const upperLidGeo = trackGeo(
    new THREE.SphereGeometry(0.0132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44)
  );
  const lowerLidGeo = trackGeo(
    new THREE.SphereGeometry(0.013, 18, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.34)
  );

  for (const s of [1, -1]) {
    const ex = s * 0.0272 * sx;
    const ey = 0.0205 * sy;
    const ez = (isMale ? 0.0635 : 0.0625) * sz;

    const sclera = addMesh(g, scleraGeo, pm.eyeWhite, false);
    sclera.position.set(ex, ey, ez);

    // Flat radial iris + pupil + catchlight facing straight forward (+Z)
    const iris = addMesh(g, irisDiscGeo, pm.eyeIris, false);
    iris.position.set(ex, ey, ez + 0.0121);
    iris.rotation.y = s * -0.06;

    // Upper & lower skin eyelids giving a calm realistic human almond gaze
    const upperLid = addMesh(g, upperLidGeo, pm.skin, false);
    upperLid.position.set(ex, ey + 0.0006, ez + 0.0006);
    upperLid.rotation.x = 0.24;

    const lowerLid = addMesh(g, lowerLidGeo, pm.skin, false);
    lowerLid.position.set(ex, ey - 0.0004, ez + 0.0005);
    lowerLid.rotation.x = -0.14;

    // Fine upper eyelash curve hugging the lid opening
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex - s * 0.0115, ey - 0.0008, ez + 0.0075),
      new THREE.Vector3(ex - s * 0.0035, ey + 0.0046, ez + 0.0126),
      new THREE.Vector3(ex + s * 0.0055, ey + 0.0042, ez + 0.0118),
      new THREE.Vector3(ex + s * 0.0122, ey - 0.0004, ez + 0.0068),
    ]);
    const lashGeo = trackGeo(
      createTaperedTube(
        lashCurve,
        14,
        6,
        (t) => 0.0006 + Math.sin(t * Math.PI) * (isMale ? 0.00095 : 0.00145)
      )
    );
    addMesh(g, lashGeo, pm.lash, false);

    // Sculpted arched eyebrow contoured flush onto the actual brow bone surface
    const browZf = isMale ? 1.0 : 0.92;
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.0095 * sx, 0.0365 * sy, 0.077 * sz * browZf),
      new THREE.Vector3(s * 0.021 * sx, 0.041 * sy, 0.0762 * sz * browZf),
      new THREE.Vector3(s * 0.034 * sx, (isMale ? 0.041 : 0.043) * sy, 0.072 * sz * browZf),
      new THREE.Vector3(s * 0.048 * sx, 0.0355 * sy, 0.062 * sz * browZf),
    ]);
    const browGeo = trackGeo(
      createTaperedTube(
        browCurve,
        14,
        8,
        (t) =>
          (isMale ? 0.0036 : 0.0024) * (1 - t * 0.65) +
          (t < 0.15 ? -0.001 * (1 - t / 0.15) : 0),
        0.58
      )
    );
    addMesh(g, browGeo, pm.lash, false);

    // Detailed Anatomical Ear (outer curved helix rim + inner concha shadow + soft earlobe)
    const earGroup = new THREE.Group();
    earGroup.position.set(s * 0.074 * sx, 0.006 * sy, -0.008 * sz);
    earGroup.rotation.set(0.06, s * 0.24, s * -0.08);
    g.add(earGroup);

    const earBaseGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: -0.022 * sy, rx: 0.0055, rz: 0.011, oz: -0.002 },
          { y: -0.002 * sy, rx: 0.007, rz: 0.016, oz: -0.005 },
          { y: 0.018 * sy, rx: 0.0065, rz: 0.014, oz: -0.008 },
        ],
        { radialSegments: 12 }
      )
    );
    addMesh(earGroup, earBaseGeo, pm.skin, false);

    const helixCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.002, 0.006 * sy, 0.006),
      new THREE.Vector3(s * 0.005, 0.019 * sy, -0.004),
      new THREE.Vector3(s * 0.006, 0.004 * sy, -0.018),
      new THREE.Vector3(s * 0.004, -0.016 * sy, -0.012),
      new THREE.Vector3(s * 0.002, -0.021 * sy, 0.001),
    ]);
    const helixGeo = trackGeo(createTaperedTube(helixCurve, 14, 7, () => 0.0038));
    addMesh(earGroup, helixGeo, pm.skin, false);

    const conchaGeo = trackGeo(new THREE.SphereGeometry(0.007, 10, 8));
    const concha = addMesh(earGroup, conchaGeo, pm.cavity, false);
    concha.position.set(s * 0.0045, 0.0, -0.004);
    concha.scale.set(0.35, 1.15, 0.72);
  }

  // Layered Textured Human Hair (with combed strand texture & normal map — NO helmet!)
  if (isMale) {
    // Tapered athletic fade base cap with curved natural hairline
    const hairSections: CrossSection[] = [
      {
        y: 0.0 * sy,
        rx: 0.077 * sx,
        rz: 0.094 * sz,
        oz: -0.025 * sz,
        frontScale: 0.42,
        backScale: 1.05,
      },
      {
        y: 0.032 * sy,
        rx: 0.081 * sx,
        rz: 0.099 * sz,
        oz: -0.017 * sz,
        frontScale: 0.62,
        backScale: 1.08,
      },
      {
        y: 0.068 * sy,
        rx: 0.083 * sx,
        rz: 0.1 * sz,
        oz: -0.012 * sz,
        frontScale: 0.96,
        backScale: 1.08,
        mod: (_t, c, s) =>
          1 + 0.07 * bump(s, 0.9, 0.35) * bump(c, -0.06, 0.52),
      },
      {
        y: 0.102 * sy,
        rx: 0.073 * sx,
        rz: 0.09 * sz,
        oz: -0.008 * sz,
        frontScale: 1.08,
        backScale: 1.04,
      },
      {
        y: 0.124 * sy,
        rx: 0.044 * sx,
        rz: 0.056 * sz,
        oz: -0.004 * sz,
      },
    ];
    const hairGeo = trackGeo(
      createLoftedGeometry(hairSections, { radialSegments: 32, vScale: 1.0, uScale: 2.0 })
    );
    addMesh(g, hairGeo, pm.hair);

    // Sideburns neatly framing the ears
    for (const s of [1, -1]) {
      const burnCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.075 * sx, 0.035 * sy, 0.014 * sz),
        new THREE.Vector3(s * 0.074 * sx, 0.012 * sy, 0.014 * sz),
        new THREE.Vector3(s * 0.07 * sx, -0.006 * sy, 0.012 * sz),
      ]);
      const burnGeo = trackGeo(
        createTaperedTube(burnCurve, 6, 6, (t) => 0.0075 * (1 - t * 0.45), 0.42)
      );
      addMesh(g, burnGeo, pm.hair, false);
    }

    // Layered textured athletic crop locks swept forward/sideways for natural silhouette breakup
    for (let i = -4; i <= 4; i++) {
      const xOff = i * 0.0135 * sx;
      const arch = 1 - Math.abs(i) * 0.11;
      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff * 0.85, (0.088 + arch * 0.022) * sy, -0.068 * sz),
        new THREE.Vector3(xOff * 1.05, (0.112 + arch * 0.024) * sy, -0.012 * sz),
        new THREE.Vector3(xOff * 1.0 + 0.008, (0.096 + arch * 0.022) * sy, 0.048 * sz),
        new THREE.Vector3(xOff * 0.92 + 0.014, (0.072 + arch * 0.014) * sy, 0.082 * sz),
      ]);
      const lockGeo = trackGeo(
        createTaperedTube(
          lockCurve,
          12,
          7,
          (t) => 0.008 + Math.sin(t * Math.PI) * 0.0095 * arch,
          0.55
        )
      );
      addMesh(g, lockGeo, pm.hair, false);
    }
  } else {
    // Sleek center-parted female athletic hair + side layers + matte hairband + flowing ponytail
    const hairSections: CrossSection[] = [
      {
        y: -0.002 * sy,
        rx: 0.074 * sx,
        rz: 0.093 * sz,
        oz: -0.024 * sz,
        frontScale: 0.56,
        backScale: 1.08,
      },
      {
        y: 0.032 * sy,
        rx: 0.078 * sx,
        rz: 0.097 * sz,
        oz: -0.016 * sz,
        frontScale: 0.74,
        backScale: 1.09,
      },
      {
        y: 0.068 * sy,
        rx: 0.078 * sx,
        rz: 0.098 * sz,
        oz: -0.012 * sz,
        frontScale: 0.94,
        backScale: 1.08,
      },
      {
        y: 0.098 * sy,
        rx: 0.065 * sx,
        rz: 0.082 * sz,
        oz: -0.01 * sz,
      },
      {
        y: 0.118 * sy,
        rx: 0.036 * sx,
        rz: 0.048 * sz,
        oz: -0.01 * sz,
      },
    ];
    const hairGeo = trackGeo(
      createLoftedGeometry(hairSections, { radialSegments: 30, vScale: 1.0, uScale: 2.0 })
    );
    addMesh(g, hairGeo, pm.hair);

    // Soft curved temple strands sweeping gracefully back behind ears
    for (const s of [1, -1]) {
      const sideLock = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.012 * sx, 0.092 * sy, 0.064 * sz),
        new THREE.Vector3(s * 0.058 * sx, 0.062 * sy, 0.056 * sz),
        new THREE.Vector3(s * 0.078 * sx, 0.028 * sy, 0.008 * sz),
        new THREE.Vector3(s * 0.068 * sx, 0.018 * sy, -0.062 * sz),
      ]);
      const sideLockGeo = trackGeo(
        createTaperedTube(sideLock, 12, 8, (t) => 0.009 + Math.sin(t * Math.PI) * 0.007, 0.5)
      );
      addMesh(g, sideLockGeo, pm.hair, false);
    }

    // Matte slate-teal athletic hair tie / scrunchie
    const bandGeo = trackGeo(new THREE.TorusGeometry(0.022, 0.0065, 10, 20));
    const band = addMesh(g, bandGeo, pm.wearAccent, false);
    band.position.set(0, 0.006 * sy, -0.102 * sz);
    band.rotation.x = 0.25;

    // Flowing curved sculpted athletic ponytail draping naturally behind nape
    const tailStrands = [
      { dx: 0, dz: 0, rad: 0.025 },
      { dx: 0.012, dz: -0.004, rad: 0.017 },
      { dx: -0.012, dz: -0.004, rad: 0.017 },
      { dx: 0.007, dz: 0.006, rad: 0.014 },
      { dx: -0.007, dz: 0.006, rad: 0.014 },
    ];
    for (const st of tailStrands) {
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(st.dx * 0.5, 0.006 * sy, -0.104 * sz),
        new THREE.Vector3(st.dx * 1.1, -0.018 * sy, -0.145 * sz),
        new THREE.Vector3(st.dx * 1.35, -0.078 * sy, -0.156 * sz),
        new THREE.Vector3(st.dx * 0.9, -0.148 * sy, -0.136 * sz),
      ]);
      const tailGeo = trackGeo(
        createTaperedTube(tailCurve, 14, 10, (t) => st.rad * (1 - t * 0.72) * (0.75 + Math.sin(t * Math.PI) * 0.35))
      );
      addMesh(g, tailGeo, pm.hair);
    }
  }
}

// ============================================================================
// 6. UPPER ARM (DELTOID CAP, SLEEVE, BICEPS, TRICEPS, BRACHIALIS)
// ============================================================================
export function buildAthleticUpperArm(
  parent: THREE.Object3D,
  side: 1 | -1,
  isMale: boolean,
  upperArmLen: number,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;
  const L = upperArmLen;
  const rScale = isMale ? 1.0 : 0.78;
  const sleeveBottomY = isMale ? -L * 0.42 : -L - 0.018;

  const deltoidSections: CrossSection[] = [
    {
      y: -L * 0.42,
      rx: 0.052 * rScale,
      rz: 0.052 * rScale,
      mod: (_t, _c, s) =>
        1 +
        0.045 * bump(s, 0.85, 0.45) +
        0.045 * bump(s, -0.82, 0.45),
    },
    {
      y: -L * 0.26,
      rx: 0.057 * rScale,
      rz: 0.056 * rScale,
      ox: side * 0.003,
    },
    {
      y: -L * 0.08,
      rx: 0.061 * rScale,
      rz: 0.059 * rScale,
      ox: side * 0.006,
      mod: (_t, c) =>
        1 + 0.06 * bump(c * side, 0.85, 0.48),
    },
    {
      y: 0.022 * rScale,
      rx: 0.048 * rScale,
      rz: 0.047 * rScale,
      ox: side * 0.002,
    },
    {
      y: 0.048 * rScale,
      rx: 0.022 * rScale,
      rz: 0.021 * rScale,
    },
  ];

  // Smooth continuous bicep/tricep taper (zero harsh balloon step or sharp rim!)
  const lowerArmSections: CrossSection[] = [
    {
      y: -L - 0.01,
      rx: 0.036 * rScale,
      rz: 0.036 * rScale,
      oz: -0.002,
    },
    {
      y: -L * 0.86,
      rx: 0.041 * rScale,
      rz: 0.042 * rScale,
    },
    {
      y: -L * 0.68,
      rx: 0.048 * rScale,
      rz: 0.05 * rScale,
      mod: (_t, c, s) =>
        1 +
        (isMale ? 0.085 : 0.04) * bump(s, 0.94, 0.4) * bump(c, 0, 0.5) +
        (isMale ? 0.08 : 0.04) * bump(s, -0.92, 0.42) * bump(Math.abs(c), 0.35, 0.48),
    },
    {
      y: -L * 0.52,
      rx: 0.05 * rScale,
      rz: 0.051 * rScale,
      mod: (_t, _c, s) =>
        1 + (isMale ? 0.05 : 0.02) * bump(s, 0.9, 0.45) + (isMale ? 0.05 : 0.02) * bump(s, -0.9, 0.45),
    },
    {
      y: -L * 0.41,
      rx: 0.05 * rScale,
      rz: 0.05 * rScale,
    },
  ];

  // Seamless spherical shoulder & elbow joint caps (prevent flat rim popping out at 90-100deg push-up bend!)
  const shCapGeo = trackGeo(new THREE.SphereGeometry(0.056 * rScale, 20, 14));
  const shCap = addMesh(parent, shCapGeo, pm.wear, false);
  shCap.position.set(side * 0.004, -0.01, 0);
  shCap.scale.set(1.06, 0.96, 1.0);

  const elCapGeo = trackGeo(new THREE.SphereGeometry(0.0365 * rScale, 18, 12));
  const elCap = addMesh(parent, elCapGeo, isMale ? pm.skin : pm.wear, false);
  elCap.position.set(0, -L, -0.002);
  elCap.scale.set(0.98, 1.0, 1.0);

  const applyArmFlexMorph = (geo: THREE.BufferGeometry) => {
    attachMuscleFlexMorph(geo, (_x, y, _z, nx, ny, nz) => {
      // Volume-conserving swell focused strictly on bicep/tricep belly (zero at sleeve/elbow seams)
      const yEnv =
        bump(y, -L * 0.64, L * 0.14) *
        Math.min(1, Math.max(0, (-y - L * 0.42) / (L * 0.1))) *
        Math.min(1, Math.max(0, (y + L * 0.94) / (L * 0.1)));
      const radialEnv = Math.max(0, Math.abs(nz) * 0.9 + Math.abs(nx) * 0.25);
      const swell = (isMale ? 0.0044 : 0.0024) * yEnv * radialEnv;
      return [nx * swell * 0.45, ny * swell * 0.1, nz * swell];
    });
  };

  if (isMale) {
    // Short-sleeve compression shoulder + bare muscular bicep/tricep
    const sleeveGeo = trackGeo(
      createLoftedGeometry(deltoidSections, { radialSegments: 26, vScale: 0.85 })
    );
    addMesh(parent, sleeveGeo, pm.wear);

    // Subtle crisp cuff seam + tiny emerald accent stripe on sleeve hem
    const cuffGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: sleeveBottomY - 0.008, rx: 0.053 * rScale, rz: 0.053 * rScale },
          { y: sleeveBottomY + 0.006, rx: 0.054 * rScale, rz: 0.054 * rScale },
        ],
        { radialSegments: 24, capBottom: false, capTop: false }
      )
    );
    addMesh(parent, cuffGeo, pm.wearSeam);

    const pipeGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: sleeveBottomY - 0.002, rx: 0.0545 * rScale, rz: 0.0545 * rScale },
          { y: sleeveBottomY + 0.0025, rx: 0.0548 * rScale, rz: 0.0548 * rScale },
        ],
        { radialSegments: 24, capBottom: false, capTop: false }
      )
    );
    addMesh(parent, pipeGeo, pm.wearAccent, false);

    // Exposed sculpted bare upper arm with smooth contraction morph
    const bareGeo = trackGeo(
      createLoftedGeometry(lowerArmSections, { radialSegments: 28, vScale: 0.9 })
    );
    applyArmFlexMorph(bareGeo);
    const bareMesh = addMesh(parent, bareGeo, pm.skin);
    ctx.registerFlexMesh?.('arms', bareMesh);
    ctx.registerFlexMesh?.('chest', bareMesh);
  } else {
    // Female: sleek continuous full-length compression sleeve from shoulder to elbow
    const fullSections = [...lowerArmSections.slice(0, 4), ...deltoidSections];
    const fullGeo = trackGeo(
      createLoftedGeometry(fullSections, { radialSegments: 26, vScale: 1.25 })
    );
    applyArmFlexMorph(fullGeo);
    const fullMesh = addMesh(parent, fullGeo, pm.wear);
    ctx.registerFlexMesh?.('arms', fullMesh);
    ctx.registerFlexMesh?.('chest', fullMesh);
  }

  // Conformal shoulder & upper-arm highlight overlays clinging flush to contour
  if (registerMuscle) {
    const shHlGeo = trackGeo(
      createLoftedGeometry(deltoidSections.slice(1, 4), {
        radialSegments: 22,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
      })
    );
    registerMuscle('shoulders', addMesh(parent, shHlGeo, muscleBaseMat, false, false));

    const armHlGeo = trackGeo(
      createLoftedGeometry(lowerArmSections.slice(0, 5), {
        radialSegments: 22,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
      })
    );
    registerMuscle('arms', addMesh(parent, armHlGeo, muscleBaseMat, false, false));
  }
}

// ============================================================================
// 7. FOREARM (BRACHIORADIALIS FLARE TAPERING TO SCULPTED WRIST)
// ============================================================================
export function buildAthleticForearm(
  parent: THREE.Object3D,
  side: 1 | -1,
  isMale: boolean,
  forearmLen: number,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;
  const L = forearmLen;
  const rScale = isMale ? 1.0 : 0.78;

  const sections: CrossSection[] = [
    {
      y: -L - 0.006,
      rx: 0.025 * rScale,
      rz: 0.03 * rScale,
    },
    {
      y: -L * 0.76,
      rx: 0.031 * rScale,
      rz: 0.032 * rScale,
    },
    {
      y: -L * 0.44,
      rx: 0.041 * rScale,
      rz: 0.042 * rScale,
      ox: side * 0.003,
      mod: (_t, c, s) =>
        1 +
        (isMale ? 0.1 : 0.04) * bump(s, 0.72, 0.45) * bump(c * side, 0.65, 0.42),
    },
    {
      y: -L * 0.18,
      rx: 0.045 * rScale,
      rz: 0.044 * rScale,
      ox: side * 0.002,
      oz: 0.002,
    },
    {
      y: 0.012,
      rx: 0.036 * rScale,
      rz: 0.037 * rScale,
      oz: -0.006,
    },
  ];

  const geo = trackGeo(
    createLoftedGeometry(sections, { radialSegments: 24, vScale: 1.0 })
  );
  addMesh(parent, geo, isMale ? pm.skin : pm.wear);

  if (!isMale) {
    // Sleek wrist cuff seam on female long sleeve
    const cuffGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: -L + 0.002, rx: 0.027 * rScale, rz: 0.031 * rScale },
          { y: -L + 0.016, rx: 0.029 * rScale, rz: 0.033 * rScale },
        ],
        { radialSegments: 20, capBottom: false, capTop: false }
      )
    );
    addMesh(parent, cuffGeo, pm.wearSeam);
  }

  if (registerMuscle) {
    const hlGeo = trackGeo(
      createLoftedGeometry(sections.slice(1, 4), {
        radialSegments: 18,
        capBottom: false,
        capTop: false,
        inflate: 0.0045,
      })
    );
    registerMuscle('arms', addMesh(parent, hlGeo, muscleBaseMat, false, false));
  }
}

// ============================================================================
// 8. SCULPTED ANATOMICAL HAND (LOFTED PALM + ANGLED THUMB + 4 TAPERED FINGERS)
// ============================================================================
export function buildAthleticHand(
  parent: THREE.Object3D,
  side: 1 | -1,
  isMale: boolean,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo } = ctx;
  const s = isMale ? 1.0 : 0.85;

  // Lofted slightly-cupped anatomical palm bridging wrist to knuckles
  const palmGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: -0.068 * s, rx: 0.013 * s, rz: 0.038 * s, ox: side * -0.003 },
        { y: -0.044 * s, rx: 0.016 * s, rz: 0.041 * s, ox: side * -0.001 },
        { y: -0.018 * s, rx: 0.019 * s, rz: 0.037 * s },
        { y: 0.006, rx: 0.02 * s, rz: 0.027 * s },
      ],
      { radialSegments: 18, vScale: 0.4 }
    )
  );
  addMesh(parent, palmGeo, pm.skin);

  // Thenar muscle pad at thumb base
  const thenarGeo = trackGeo(new THREE.SphereGeometry(0.014 * s, 10, 8));
  const thenar = addMesh(parent, thenarGeo, pm.skin, false);
  thenar.position.set(side * -0.007 * s, -0.025 * s, 0.022 * s);
  thenar.scale.set(0.85, 1.35, 1.0);

  // Curved opposable thumb with subtle nail
  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * -0.008 * s, -0.026 * s, 0.026 * s),
    new THREE.Vector3(side * -0.018 * s, -0.048 * s, 0.042 * s),
    new THREE.Vector3(side * -0.025 * s, -0.068 * s, 0.046 * s),
  ]);
  const thumbGeo = trackGeo(
    createTaperedTube(thumbCurve, 10, 9, (t) => (0.0096 - t * 0.0028) * s)
  );
  addMesh(parent, thumbGeo, pm.skin, false);

  const nailGeo = trackGeo(new THREE.SphereGeometry(0.0046 * s, 8, 6));
  const tNail = addMesh(parent, nailGeo, pm.nail, false);
  tNail.position.set(side * -0.023 * s, -0.065 * s, 0.05 * s);
  tNail.scale.set(0.6, 1.1, 0.9);

  // 4 naturally relaxed curved tapered fingers with dorsal fingernails
  const fLengths = [0.052, 0.06, 0.055, 0.044];
  for (let f = 0; f < 4; f++) {
    const fz = (0.025 - f * 0.0165) * s;
    const fL = fLengths[f] * s;
    const fRad = (f === 3 ? 0.0056 : 0.0066) * s;
    const knuckleGeo = trackGeo(new THREE.SphereGeometry(fRad * 1.18, 8, 6));
    const knuckle = addMesh(parent, knuckleGeo, pm.skin, false);
    knuckle.position.set(side * 0.002 * s, -0.066 * s, fz);

    const fCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * -0.002 * s, -0.064 * s, fz),
      new THREE.Vector3(side * -0.01 * s, -0.064 * s - fL * 0.5, fz * 0.98),
      new THREE.Vector3(side * -0.022 * s, -0.064 * s - fL * 0.94, fz * 0.94),
    ]);
    const fingerGeo = trackGeo(
      createTaperedTube(fCurve, 10, 9, (t) => fRad * (1.06 - t * 0.34))
    );
    addMesh(parent, fingerGeo, pm.skin, false);

    const fNail = addMesh(parent, nailGeo, pm.nail, false);
    fNail.position.set(side * -0.018 * s, -0.061 * s - fL * 0.87, fz * 0.94);
    fNail.scale.set(0.35, 1.0, 0.72);
    fNail.rotation.z = side * -0.35;
  }
}

// ============================================================================
// 9. THIGH (SHORTS/LEGGINGS, QUADS, VMO TEARDROP, HAMSTRINGS)
// ============================================================================
export function buildAthleticThigh(
  parent: THREE.Object3D,
  side: 1 | -1,
  isMale: boolean,
  thighLen: number,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;
  const L = thighLen;
  const shortHemY = -L * 0.52;

  const upperSections: CrossSection[] = isMale
    ? [
        {
          y: shortHemY,
          rx: 0.08 * 1.0,
          rz: 0.084,
          frontScale: 1.06,
          backScale: 1.02,
          mod: (_t, c, s) =>
            1 +
            0.06 * bump(s, 0.85, 0.4) * bump(c * side, 0.25, 0.45) +
            0.05 * bump(s, -0.88, 0.4),
        },
        {
          y: -L * 0.32,
          rx: 0.088,
          rz: 0.092,
          frontScale: 1.07,
          backScale: 1.06,
          mod: (_t, c, s) =>
            1 +
            0.075 * bump(s, 0.78, 0.42) * bump(c * side, 0.35, 0.45) +
            0.065 * bump(s, -0.85, 0.42),
        },
        {
          y: -L * 0.1,
          rx: 0.094,
          rz: 0.096,
          oz: -0.004,
          frontScale: 1.02,
          backScale: 1.12,
        },
        {
          y: 0.04,
          rx: 0.086,
          rz: 0.088,
          oz: -0.006,
        },
      ]
    : [
        {
          y: -L - 0.012,
          rx: 0.048,
          rz: 0.05,
          oz: 0.004,
        },
        {
          y: -L * 0.82,
          rx: 0.056,
          rz: 0.059,
          frontScale: 1.08,
          backScale: 1.02,
          mod: (_t, c, s) =>
            1 + 0.055 * bump(s, 0.82, 0.4) * bump(-c * side, 0.42, 0.35),
        },
        {
          y: -L * 0.56,
          rx: 0.071,
          rz: 0.074,
          frontScale: 1.07,
          backScale: 1.05,
        },
        {
          y: -L * 0.3,
          rx: 0.085,
          rz: 0.089,
          frontScale: 1.04,
          backScale: 1.1,
        },
        {
          y: -L * 0.08,
          rx: 0.096,
          rz: 0.098,
          oz: -0.006,
          frontScale: 0.96,
          backScale: 1.18,
        },
        {
          y: 0.042,
          rx: 0.086,
          rz: 0.088,
          oz: -0.008,
        },
      ];

  if (isMale) {
    // Charcoal compression shorts leg
    const shortsGeo = trackGeo(
      createLoftedGeometry(upperSections, { radialSegments: 28, vScale: 0.95 })
    );
    addMesh(parent, shortsGeo, pm.wear);

    // Subtle outer thigh slate compression panel + thin emerald hem trim
    const hemSeamGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: shortHemY - 0.01, rx: 0.0815, rz: 0.086, frontScale: 1.06, backScale: 1.02 },
          { y: shortHemY + 0.01, rx: 0.0825, rz: 0.087, frontScale: 1.06, backScale: 1.02 },
        ],
        { radialSegments: 26, capBottom: false, capTop: false }
      )
    );
    addMesh(parent, hemSeamGeo, pm.wearSeam);

    const hemPipeGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: shortHemY - 0.003, rx: 0.0832, rz: 0.088, frontScale: 1.06, backScale: 1.02 },
          { y: shortHemY + 0.003, rx: 0.0834, rz: 0.0882, frontScale: 1.06, backScale: 1.02 },
        ],
        { radialSegments: 26, capBottom: false, capTop: false }
      )
    );
    addMesh(parent, hemPipeGeo, pm.wearAccent, false);

    // Exposed sculpted bare lower quad (rectus femoris, vastus lateralis, teardrop VMO, hamstrings)
    const bareThighSections: CrossSection[] = [
      {
        y: -L - 0.008,
        rx: 0.05 * 1.0,
        rz: 0.051,
        oz: 0.004,
      },
      {
        y: -L * 0.85,
        rx: 0.06,
        rz: 0.063,
        oz: 0.004,
        frontScale: 1.08,
        backScale: 1.02,
        mod: (_t, c, s) =>
          1 +
          // Balanced VMO teardrop on inner knee (+Z, toward midline = -side)
          0.075 * bump(s, 0.78, 0.38) * bump(-c * side, 0.56, 0.38),
      },
      {
        y: -L * 0.68,
        rx: 0.071,
        rz: 0.074,
        frontScale: 1.08,
        backScale: 1.04,
        mod: (_t, c, s) =>
          1 +
          0.07 * bump(s, 0.68, 0.44) * bump(c * side, 0.56, 0.4) +
          0.055 * bump(s, -0.88, 0.4),
      },
      {
        y: shortHemY + 0.016,
        rx: 0.077,
        rz: 0.08,
        frontScale: 1.05,
        backScale: 1.02,
      },
    ];
    const bareThighGeo = trackGeo(
      createLoftedGeometry(bareThighSections, { radialSegments: 28, vScale: 0.9 })
    );
    addMesh(parent, bareThighGeo, pm.skin);

    // Smooth rounded knee joint cap blending thigh & shin cleanly during squats/lunges
    const kneeCapGeo = trackGeo(new THREE.SphereGeometry(0.05, 18, 12));
    const kneeCap = addMesh(parent, kneeCapGeo, pm.skin, false);
    kneeCap.position.set(0, -L, 0.004);
    kneeCap.scale.set(0.98, 1.0, 1.02);

    if (registerMuscle) {
      const hlGeo = trackGeo(
        createLoftedGeometry(bareThighSections.slice(0, 4), {
          radialSegments: 22,
          capBottom: false,
          capTop: false,
          inflate: 0.0018,
        })
      );
      registerMuscle('legs', addMesh(parent, hlGeo, muscleBaseMat, false, false));
    }
  } else {
    // Female: sleek full-length charcoal compression leggings with athletic outer stripe
    const leggingGeo = trackGeo(
      createLoftedGeometry(upperSections, { radialSegments: 28, vScale: 1.4 })
    );
    addMesh(parent, leggingGeo, pm.wear);

    const kneeCapGeo = trackGeo(new THREE.SphereGeometry(0.047, 16, 12));
    const kneeCap = addMesh(parent, kneeCapGeo, pm.wear, false);
    kneeCap.position.set(0, -L, 0.004);
    kneeCap.scale.set(0.96, 1.0, 1.02);

    const thetaOuter = side === 1 ? 0 : Math.PI;
    const stripeGeo = trackGeo(
      createLoftedGeometry(upperSections.slice(0, 5), {
        radialSegments: 8,
        capBottom: false,
        capTop: false,
        inflate: 0.0015,
        thetaStart: thetaOuter - 0.2,
        thetaLength: 0.4,
      })
    );
    addMesh(parent, stripeGeo, pm.wearPanel, false);

    if (registerMuscle) {
      const hlGeo = trackGeo(
        createLoftedGeometry(upperSections.slice(1, 5), {
          radialSegments: 22,
          capBottom: false,
          capTop: false,
          inflate: 0.0018,
        })
      );
      registerMuscle('legs', addMesh(parent, hlGeo, muscleBaseMat, false, false));
    }
  }
}

// ============================================================================
// 10. SHIN & CALF (PATELLA, GASTROCNEMIUS DIAMOND, ACHILLES)
// ============================================================================
export function buildAthleticShin(
  parent: THREE.Object3D,
  side: 1 | -1,
  isMale: boolean,
  shinLen: number,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo, muscleBaseMat, registerMuscle } = ctx;
  const L = shinLen;
  const rScale = isMale ? 1.0 : 0.86;

  const sections: CrossSection[] = [
    {
      y: -L - 0.008,
      rx: 0.032 * rScale,
      rz: 0.035 * rScale,
      oz: -0.002,
    },
    {
      y: -L * 0.78,
      rx: 0.035 * rScale,
      rz: 0.041 * rScale,
      oz: -0.004,
      frontScale: 0.92,
      backScale: 1.18,
      mod: (_t, c, s) =>
        1 +
        // Achilles tendon ridge at rear
        (isMale ? 0.12 : 0.06) * bump(s, -1, 0.26) * bump(c, 0, 0.22),
    },
    {
      y: -L * 0.48,
      rx: 0.046 * rScale,
      rz: 0.052 * rScale,
      oz: -0.006,
      frontScale: 0.88,
      backScale: 1.24,
      mod: (_t, c, s) =>
        1 +
        // Soleus / lower calf fullness
        0.085 * bump(s, -0.82, 0.42) * bump(Math.abs(c), 0.36, 0.36),
    },
    {
      y: -L * 0.28,
      rx: 0.054 * rScale,
      rz: 0.06 * rScale,
      oz: -0.008,
      frontScale: 0.84,
      backScale: 1.28,
      mod: (_t, c, s) =>
        1 +
        // Prominent gastrocnemius medial/lateral diamond heads
        (isMale ? 0.16 : 0.08) * bump(s, -0.84, 0.4) * bump(Math.abs(c), 0.42, 0.32) -
        0.04 * bump(s, -1, 0.15) * bump(c, 0, 0.14),
    },
    {
      y: -L * 0.1,
      rx: 0.048 * rScale,
      rz: 0.052 * rScale,
      oz: 0.002,
      frontScale: 1.05,
      backScale: 1.02,
    },
    {
      y: 0.018,
      rx: 0.047 * rScale,
      rz: 0.049 * rScale,
      oz: 0.006,
      frontScale: 1.12,
      backScale: 0.94,
    },
  ];

  const shinGeo = trackGeo(
    createLoftedGeometry(sections, { radialSegments: 26, vScale: 1.25 })
  );
  addMesh(parent, shinGeo, isMale ? pm.skin : pm.wear);

  if (!isMale) {
    // Sleek ankle legging cuff seam + subtle emerald stripe at outer ankle
    const thetaOuter = side === 1 ? 0 : Math.PI;
    const stripeGeo = trackGeo(
      createLoftedGeometry(sections.slice(1, 6), {
        radialSegments: 8,
        capBottom: false,
        capTop: false,
        inflate: 0.0022,
        thetaStart: thetaOuter - 0.18,
        thetaLength: 0.36,
      })
    );
    addMesh(parent, stripeGeo, pm.wearPanel, false);

    const cuffGeo = trackGeo(
      createLoftedGeometry(
        [
          { y: -L + 0.004, rx: 0.034 * rScale, rz: 0.037 * rScale, oz: -0.002 },
          { y: -L + 0.02, rx: 0.0355 * rScale, rz: 0.039 * rScale, oz: -0.002 },
        ],
        { radialSegments: 22, capBottom: false, capTop: false }
      )
    );
    addMesh(parent, cuffGeo, pm.wearSeam);
  }

  if (registerMuscle) {
    const hlGeo = trackGeo(
      createLoftedGeometry(sections.slice(1, 5), {
        radialSegments: 20,
        capBottom: false,
        capTop: false,
        inflate: 0.0018,
        thetaStart: Math.PI * 1.12,
        thetaLength: Math.PI * 0.76,
      })
    );
    registerMuscle('legs', addMesh(parent, hlGeo, muscleBaseMat, false, false));
  }
}

// ============================================================================
// 11. SCULPTED BAREFOOT FOOT (HEEL, ARCH, INSTEP, 5 FLUSH TOES AT y = -0.068)
// ============================================================================
export function buildAthleticFoot(
  parent: THREE.Object3D,
  side: 1 | -1,
  isMale: boolean,
  ctx: AthleticBuilderContext
): void {
  const { pm, trackGeo } = ctx;
  const wf = isMale ? 1.0 : 0.88;

  // Exposed bare ankle transition with medial & lateral malleolus bone contour
  const ankleGeo = trackGeo(
    createLoftedGeometry(
      [
        { y: -0.028, rx: 0.031 * wf, rz: 0.034 * wf },
        {
          y: -0.004,
          rx: 0.033 * wf,
          rz: 0.035 * wf,
          mod: (_t, c, s) =>
            1 +
            0.09 * bump(Math.abs(c), 0.95, 0.25) * bump(s, 0.05, 0.45) +
            0.07 * bump(s, -0.95, 0.22) * bump(c, 0, 0.28),
        },
        { y: 0.014, rx: 0.031 * wf, rz: 0.034 * wf },
      ],
      { radialSegments: 20, vScale: 0.3 }
    )
  );
  addMesh(parent, ankleGeo, pm.skin);

  // Sculpted continuous horizontal foot loft along +Z (bottom flat at y = -0.068)
  const footSections: CrossSection[] = [
    { y: -0.044, rx: 0.024 * wf, rz: 0.018, oz: -0.048 },
    { y: -0.01, rx: 0.032 * wf, rz: 0.031, oz: -0.037, frontScale: 1.05, backScale: 1.0 },
    {
      y: 0.032,
      rx: 0.034 * wf,
      rz: 0.027,
      oz: -0.04,
      frontScale: 1.15,
      backScale: 0.96,
      mod: (_t, c, s) =>
        1 - (s < 0 && c * side < 0 ? 0.16 : 0),
    },
    { y: 0.072, rx: 0.038 * wf, rz: 0.02, oz: -0.049 },
    { y: 0.105, rx: 0.04 * wf, rz: 0.014, oz: -0.054 },
  ];

  const footGeo = trackGeo(
    createLoftedGeometry(footSections, {
      axis: 'z',
      radialSegments: 24,
      vScale: 0.7,
    })
  );
  addMesh(parent, footGeo, pm.skin);

  // 5 snug sculpted curved toes seated flush at y = -0.068 with subtle toenails
  const toeNailGeo = trackGeo(new THREE.SphereGeometry(0.0042 * wf, 8, 6));
  for (let t = 0; t < 5; t++) {
    const tx = -side * (0.023 - t * 0.0112) * wf;
    const tLen = (t === 0 ? 0.036 : 0.031 - t * 0.0036) * wf;
    const tRad = (t === 0 ? 0.0102 : 0.007 - t * 0.00035) * wf;
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx, -0.068 + tRad * 0.92, 0.095 - t * 0.0035),
      new THREE.Vector3(tx, -0.068 + tRad * 0.88, 0.095 - t * 0.0035 + tLen * 0.55),
      new THREE.Vector3(tx, -0.068 + tRad * 0.62, 0.095 - t * 0.0035 + tLen),
    ]);
    const toeGeo = trackGeo(
      createTaperedTube(tCurve, 8, 10, (u) => tRad * (1.0 - u * 0.28), 0.78)
    );
    addMesh(parent, toeGeo, pm.skin, false);

    const nailScale = t === 0 ? 1.15 : 0.72 - t * 0.06;
    const nail = addMesh(parent, toeNailGeo, pm.nail, false);
    nail.position.set(
      tx,
      -0.068 + tRad * 1.12,
      0.095 - t * 0.0035 + tLen * 0.84
    );
    nail.scale.set(nailScale, 0.35, nailScale * 0.95);
    nail.rotation.x = 0.24;
  }
}
