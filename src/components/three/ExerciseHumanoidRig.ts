import * as THREE from 'three';
import type { MuscleGroup } from '../../domain/types';

export type MuscleZoneKey =
  | 'chest'
  | 'back'
  | 'legs'
  | 'shoulders'
  | 'arms'
  | 'core';

export type EquipmentPropMode =
  | 'none'
  | 'mat'
  | 'flat_bench'
  | 'incline_bench'
  | 'decline_bench'
  | 'barbell'
  | 'dumbbells'
  | 'single_dumbbell_right'
  | 'pullup_bar'
  | 'low_bar'
  | 'dip_bars'
  | 'cable_high'
  | 'cable_mid'
  | 'cable_low'
  | 'wall'
  | 'step_box'
  | 'ab_wheel'
  | 'machine_seat'
  | 'machine_prone'
  | 'leg_press_machine';

export interface HumanoidMaterials {
  muscle: THREE.MeshStandardMaterial;
  muscleDeep: THREE.MeshStandardMaterial;
  tendon: THREE.MeshStandardMaterial;
  eyeDark: THREE.MeshStandardMaterial;
  apparelShort: THREE.MeshStandardMaterial;
  apparelBand: THREE.MeshStandardMaterial;
  equipmentMetal: THREE.MeshStandardMaterial;
  equipmentRubber: THREE.MeshStandardMaterial;
  equipmentPad: THREE.MeshStandardMaterial;
  equipmentWall: THREE.MeshStandardMaterial;
  cableLine: THREE.MeshStandardMaterial;
  muscleBase: THREE.MeshStandardMaterial;
  muscleHighlight: THREE.MeshStandardMaterial;
}

export interface JointMap {
  root: THREE.Group;
  pelvis: THREE.Group;
  spineLower: THREE.Group;
  spineUpper: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  handL: THREE.Group;
  gripL: THREE.Object3D;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  handR: THREE.Group;
  gripR: THREE.Object3D;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  soleL: THREE.Object3D;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
  soleR: THREE.Object3D;
}

export interface EquipmentRefs {
  container: THREE.Group;
  mat: THREE.Mesh;
  benchGroup: THREE.Group;
  benchBackrestPivot: THREE.Group;
  barbellGroup: THREE.Group;
  dumbbellsL: THREE.Group;
  dumbbellsR: THREE.Group;
  pullupRig: THREE.Group;
  lowBarRig: THREE.Group;
  dipRig: THREE.Group;
  cableRig: THREE.Group;
  cableColumnL: THREE.Mesh;
  cableColumnR: THREE.Mesh;
  cableCrossbar: THREE.Mesh;
  cablePulleyL: THREE.Object3D;
  cablePulleyR: THREE.Object3D;
  cableStrandL: THREE.Mesh;
  cableStrandR: THREE.Mesh;
  cableHandleBar: THREE.Group;
  wallPanel: THREE.Group;
  stepBox: THREE.Mesh;
  abWheelGroup: THREE.Group;
  machineSeatGroup: THREE.Group;
  machineLegPadPivot: THREE.Group;
  machineProneBench: THREE.Group;
  legPressGroup: THREE.Group;
  legPressSled: THREE.Group;
}

export interface ExerciseHumanoidRig {
  group: THREE.Group;
  joints: JointMap;
  equipment: EquipmentRefs;
  materials: HumanoidMaterials;
  muscleMeshes: Record<MuscleZoneKey, THREE.Mesh[]>;
  setActiveMuscle: (muscle: MuscleGroup, contractionIntensity: number) => void;
  setEquipmentMode: (
    modes: EquipmentPropMode[],
    options?: {
      pulleyY?: number;
      pulleyZ?: number;
      pulleySpreadX?: number;
      showCableHandles?: boolean;
      stepBoxZ?: number;
      benchZ?: number;
      wallZ?: number;
      lowBarY?: number;
    }
  ) => void;
  resetPose: () => void;
  snapBarToHands: (target: 'barbell' | 'cable_bar' | 'ab_wheel') => void;
  updateCableStrands: (
    useSharedCenterBar?: boolean,
    activeArms?: 'both' | 'L' | 'R'
  ) => void;
  dispose: () => void;
}

export interface CreateExerciseHumanoidRigOptions {
  maxAnisotropy?: number;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

interface ProceduralAnatomicalTextures {
  muscleColor: THREE.CanvasTexture;
  muscleBump: THREE.CanvasTexture;
  tendonColor: THREE.CanvasTexture;
  shortsColor: THREE.CanvasTexture;
}

function createProceduralAnatomicalTextures(
  maxAnisotropy = 4
): ProceduralAnatomicalTextures | null {
  if (typeof document === 'undefined') return null;

  const configure = (
    tex: THREE.CanvasTexture,
    isColor: boolean,
    repeatX = 1,
    repeatY = 1
  ) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  // 1. Muscle striation albedo + fiber height bump maps (512x512)
  const mSize = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = mSize;
  colorCanvas.height = mSize;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = mSize;
  bumpCanvas.height = mSize;
  const bCtx = bumpCanvas.getContext('2d');

  if (cCtx && bCtx) {
    // Rich terracotta-crimson anatomical muscle base
    cCtx.fillStyle = '#b64638';
    cCtx.fillRect(0, 0, mSize, mSize);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, mSize, mSize);

    // Longitudinal striated muscle fiber bundles + gentle organic waviness
    for (let i = 0; i < 160; i++) {
      const xBase = (i / 160) * mSize;
      const shadeRoll = (i * 37) % 11;
      const isDeep = shadeRoll < 3;
      const isWarm = shadeRoll > 7;

      cCtx.strokeStyle = isDeep
        ? 'rgba(116, 32, 24, 0.55)'
        : isWarm
          ? 'rgba(218, 108, 88, 0.42)'
          : 'rgba(154, 48, 37, 0.36)';
      cCtx.lineWidth = isDeep ? 1.8 : 1.4;

      bCtx.strokeStyle = isDeep
        ? 'rgba(55, 55, 55, 0.65)'
        : isWarm
          ? 'rgba(225, 225, 225, 0.55)'
          : 'rgba(165, 165, 165, 0.45)';
      bCtx.lineWidth = isDeep ? 2.0 : 1.5;

      cCtx.beginPath();
      bCtx.beginPath();
      for (let y = 0; y <= mSize; y += 16) {
        const wave = Math.sin((y / mSize) * Math.PI * 2 + i * 0.45) * 3.5;
        const px = xBase + wave;
        if (y === 0) {
          cCtx.moveTo(px, y);
          bCtx.moveTo(px, y);
        } else {
          cCtx.lineTo(px, y);
          bCtx.lineTo(px, y);
        }
      }
      cCtx.stroke();
      bCtx.stroke();
    }

    // Fine ivory fascia micro-filaments for realistic écorché sheen
    cCtx.strokeStyle = 'rgba(235, 224, 212, 0.14)';
    cCtx.lineWidth = 0.9;
    for (let j = 0; j < 26; j++) {
      const x = (j / 26) * mSize + 5;
      cCtx.beginPath();
      cCtx.moveTo(x, 0);
      cCtx.bezierCurveTo(x + 8, mSize * 0.33, x - 8, mSize * 0.66, x, mSize);
      cCtx.stroke();
    }
  }

  // 2. Tendon / Bone / Aponeurosis ivory fibrous texture (256x256)
  const tSize = 256;
  const tendonCanvas = document.createElement('canvas');
  tendonCanvas.width = tSize;
  tendonCanvas.height = tSize;
  const tCtx = tendonCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = '#e6ddd1';
    tCtx.fillRect(0, 0, tSize, tSize);
    for (let i = 0; i < 72; i++) {
      const x = (i / 72) * tSize;
      tCtx.strokeStyle =
        i % 2 === 0 ? 'rgba(255, 252, 247, 0.38)' : 'rgba(205, 192, 178, 0.28)';
      tCtx.lineWidth = 1.3;
      tCtx.beginPath();
      tCtx.moveTo(x, 0);
      tCtx.lineTo(x + Math.sin(i) * 4, tSize);
      tCtx.stroke();
    }
  }

  // 3. Matte charcoal athletic compression fabric weave (256x256)
  const sSize = 256;
  const shortsCanvas = document.createElement('canvas');
  shortsCanvas.width = sSize;
  shortsCanvas.height = sSize;
  const sCtx = shortsCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#262a31';
    sCtx.fillRect(0, 0, sSize, sSize);
    sCtx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < sSize; y += 4) {
      sCtx.fillRect(0, y, sSize, 1);
    }
    sCtx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x < sSize; x += 4) {
      sCtx.fillRect(x, 0, 1, sSize);
    }
  }

  return {
    muscleColor: configure(new THREE.CanvasTexture(colorCanvas), true, 2, 2),
    muscleBump: configure(new THREE.CanvasTexture(bumpCanvas), false, 2, 2),
    tendonColor: configure(new THREE.CanvasTexture(tendonCanvas), true, 1, 1),
    shortsColor: configure(new THREE.CanvasTexture(shortsCanvas), true, 3, 3),
  };
}

/**
 * Generates an organic tapered anatomical lathe geometry along Y from [yStart..yEnd].
 */
function createOrganicLimbGeometry(
  profile: Array<[radius: number, y: number]>,
  radialSegments = 22
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

function createDumbbellMesh(
  metalMat: THREE.Material,
  rubberMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.14, 12),
    metalMat
  );
  handle.rotation.x = Math.PI / 2;
  handle.castShadow = true;
  group.add(handle);

  const headGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.048, 8);
  const frontWeight = new THREE.Mesh(headGeo, rubberMat);
  frontWeight.rotation.x = Math.PI / 2;
  frontWeight.position.z = 0.075;
  frontWeight.castShadow = true;

  const backWeight = new THREE.Mesh(headGeo, rubberMat);
  backWeight.rotation.x = Math.PI / 2;
  backWeight.position.z = -0.075;
  backWeight.castShadow = true;

  group.add(frontWeight, backWeight);
  return group;
}

export function createExerciseHumanoidRig(
  options: CreateExerciseHumanoidRigOptions = {}
): ExerciseHumanoidRig {
  const group = new THREE.Group();
  group.name = 'ExerciseHumanoidSceneRig';

  const textures = createProceduralAnatomicalTextures(options.maxAnisotropy ?? 4);

  const materials: HumanoidMaterials = {
    muscle: new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0xb64638,
      map: textures?.muscleColor ?? null,
      bumpMap: textures?.muscleBump ?? null,
      bumpScale: 0.0085,
      roughness: 0.48,
      metalness: 0.04,
    }),
    muscleDeep: new THREE.MeshStandardMaterial({
      color: textures ? 0xd8b8b0 : 0x943227,
      map: textures?.muscleColor ?? null,
      bumpMap: textures?.muscleBump ?? null,
      bumpScale: 0.009,
      roughness: 0.52,
      metalness: 0.04,
    }),
    tendon: new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0xe6ddd1,
      map: textures?.tendonColor ?? null,
      roughness: 0.42,
      metalness: 0.03,
    }),
    eyeDark: new THREE.MeshStandardMaterial({
      color: 0x1e1918,
      roughness: 0.25,
      metalness: 0.1,
    }),
    apparelShort: new THREE.MeshStandardMaterial({
      color: textures ? 0xffffff : 0x262a31,
      map: textures?.shortsColor ?? null,
      roughness: 0.74,
      metalness: 0.05,
    }),
    apparelBand: new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      roughness: 0.78,
      metalness: 0.06,
    }),
    equipmentMetal: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.85,
    }),
    equipmentRubber: new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.78,
      metalness: 0.12,
    }),
    equipmentPad: new THREE.MeshStandardMaterial({
      color: 0x1e2532,
      roughness: 0.65,
      metalness: 0.05,
    }),
    equipmentWall: new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.68,
      metalness: 0.08,
      transparent: true,
      opacity: 0.46,
    }),
    cableLine: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.35,
      metalness: 0.75,
    }),
    muscleBase: new THREE.MeshStandardMaterial({
      color: 0x2b394d,
      roughness: 0.62,
      metalness: 0.08,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
    // Translucent cyan-teal target highlight so red striated muscle fibers show cleanly underneath!
    muscleHighlight: new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: new THREE.Color(0x0d9488),
      emissiveIntensity: 0.62,
      roughness: 0.32,
      metalness: 0.12,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };

  const muscleMeshes: Record<MuscleZoneKey, THREE.Mesh[]> = {
    chest: [],
    back: [],
    legs: [],
    shoulders: [],
    arms: [],
    core: [],
  };

  const registerMuscle = (zone: MuscleZoneKey, mesh: THREE.Mesh) => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    muscleMeshes[zone].push(mesh);
    return mesh;
  };

  // --- SKELETAL JOINTS (Natural 1.76m Anatomical Proportions) ---
  const root = new THREE.Group();
  group.add(root);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.92, 0);
  root.add(pelvis);

  // Pelvis / Matte Charcoal Athletic Compression Shorts
  const pelvisShell = new THREE.Mesh(
    createOrganicLimbGeometry(
      [
        [0.084, -0.082],
        [0.142, -0.032],
        [0.15, 0.024],
        [0.132, 0.082],
      ],
      24
    ),
    materials.apparelShort
  );
  pelvisShell.scale.set(1.04, 1.0, 0.75);
  pelvisShell.castShadow = true;
  pelvis.add(pelvisShell);

  // Athletic Waistband Seam
  const waistBand = new THREE.Mesh(
    createOrganicLimbGeometry(
      [
        [0.134, 0.058],
        [0.135, 0.084],
        [0.129, 0.088],
      ],
      24
    ),
    materials.apparelBand
  );
  waistBand.scale.set(1.04, 1.0, 0.75);
  pelvis.add(waistBand);

  // Sculpted Glute Highlight Shells (under shorts when targeting legs/glutes)
  const gluteGeo = new THREE.SphereGeometry(0.084, 16, 12);
  const gluteL = new THREE.Mesh(gluteGeo, materials.muscleBase);
  gluteL.position.set(0.068, -0.015, -0.052);
  gluteL.scale.set(0.95, 1.05, 0.74);
  const gluteR = new THREE.Mesh(gluteGeo, materials.muscleBase);
  gluteR.position.set(-0.068, -0.015, -0.052);
  gluteR.scale.set(0.95, 1.05, 0.74);
  pelvis.add(registerMuscle('legs', gluteL), registerMuscle('legs', gluteR));

  // --- LOWER SPINE: ABDOMINALS, LINEA ALBA, OBLIQUES & THORACOLUMBAR FASCIA ---
  const spineLower = new THREE.Group();
  spineLower.position.set(0, 0.065, 0);
  pelvis.add(spineLower);

  const abdomenCore = new THREE.Mesh(
    createOrganicLimbGeometry(
      [
        [0.126, -0.01],
        [0.12, 0.06],
        [0.127, 0.13],
        [0.138, 0.195],
      ],
      24
    ),
    materials.muscle
  );
  abdomenCore.scale.set(1.03, 1.0, 0.72);
  abdomenCore.castShadow = true;
  spineLower.add(abdomenCore);

  // Central Ivory Linea Alba Tendon Strip
  const lineaAlba = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0085, 0.175, 4, 8),
    materials.tendon
  );
  lineaAlba.position.set(0, 0.095, 0.092);
  lineaAlba.scale.set(1.0, 1.0, 0.48);
  spineLower.add(lineaAlba);

  // Sculpted 6-Pack Rectus Abdominis Blocks + Horizontal Ivory Tendinous Intersections
  const abBlockGeo = new THREE.SphereGeometry(0.032, 12, 10);
  const abYLevels = [0.155, 0.1, 0.044];
  for (const abY of abYLevels) {
    for (const s of [-1, 1]) {
      const abPad = new THREE.Mesh(abBlockGeo, materials.muscle);
      abPad.position.set(s * 0.034, abY, 0.076);
      abPad.scale.set(1.08, 0.74, 0.56);
      abPad.rotation.y = s * 0.12;
      spineLower.add(abPad);
    }
  }
  for (const tendY of [0.127, 0.072]) {
    const abTendonBand = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0055, 0.11, 4, 8),
      materials.tendon
    );
    abTendonBand.rotation.z = Math.PI / 2;
    abTendonBand.position.set(0, tendY, 0.091);
    abTendonBand.scale.set(1.0, 1.0, 0.45);
    spineLower.add(abTendonBand);
  }

  // External Oblique & Serratus Flank Ridges
  const obliqueGeo = new THREE.CapsuleGeometry(0.034, 0.11, 6, 10);
  for (const s of [-1, 1]) {
    const oblique = new THREE.Mesh(obliqueGeo, materials.muscleDeep);
    oblique.position.set(s * 0.106, 0.082, 0.032);
    oblique.rotation.set(0.22, 0, s * 0.24);
    oblique.scale.set(0.74, 1.0, 0.92);
    spineLower.add(oblique);
  }

  // Iconic Ivory Thoracolumbar Fascia Diamond on Lower Back (135° / 180° views)
  const fasciaShape = new THREE.Shape();
  fasciaShape.moveTo(0, 0.125);
  fasciaShape.lineTo(0.068, 0.045);
  fasciaShape.lineTo(0.045, -0.055);
  fasciaShape.lineTo(0, -0.075);
  fasciaShape.lineTo(-0.045, -0.055);
  fasciaShape.lineTo(-0.068, 0.045);
  fasciaShape.closePath();
  const thoracolumbarFascia = new THREE.Mesh(
    new THREE.ExtrudeGeometry(fasciaShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    }),
    materials.tendon
  );
  thoracolumbarFascia.position.set(0, 0.065, -0.086);
  thoracolumbarFascia.rotation.y = Math.PI;
  thoracolumbarFascia.rotation.x = 0.08;
  spineLower.add(thoracolumbarFascia);

  // Erector Spinae Lower Back Muscle Pillars flanking the fascia
  for (const s of [-1, 1]) {
    const erector = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.034, 0.13, 6, 10),
      materials.muscle
    );
    erector.position.set(s * 0.052, 0.09, -0.074);
    erector.scale.set(0.95, 1.0, 0.72);
    spineLower.add(erector);
  }

  // Flush Core/Abs Highlight Overlay
  const abOverlay = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.076, 0.12, 8, 14),
    materials.muscleBase
  );
  abOverlay.position.set(0, 0.095, 0.066);
  abOverlay.scale.set(1.25, 1.0, 0.56);
  spineLower.add(registerMuscle('core', abOverlay));

  // --- UPPER SPINE: PECTORALS, STERNUM, CLAVICLES, TRAPS & LATS ---
  const spineUpper = new THREE.Group();
  spineUpper.position.set(0, 0.19, 0);
  spineLower.add(spineUpper);

  const chestTorsoMesh = new THREE.Mesh(
    createOrganicLimbGeometry(
      [
        [0.132, -0.01],
        [0.15, 0.07],
        [0.17, 0.16],
        [0.162, 0.22],
        [0.092, 0.255],
        [0.056, 0.27],
      ],
      26
    ),
    materials.muscle
  );
  chestTorsoMesh.scale.set(1.12, 1.0, 0.71);
  chestTorsoMesh.castShadow = true;
  spineUpper.add(chestTorsoMesh);

  // Upper Trap / Shoulder Girdle Collar
  const trapCollar = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.048, 0.29, 8, 14),
    materials.muscleDeep
  );
  trapCollar.rotation.z = Math.PI / 2;
  trapCollar.position.set(0, 0.222, -0.01);
  trapCollar.scale.set(0.84, 1.0, 0.85);
  trapCollar.castShadow = true;
  spineUpper.add(trapCollar);

  // Sculpted Pectoralis Major Halves (Front 0° / 45°)
  const pecDomeGeo = new THREE.SphereGeometry(0.088, 18, 14);
  for (const s of [-1, 1]) {
    const pecMain = new THREE.Mesh(pecDomeGeo, materials.muscle);
    pecMain.position.set(s * 0.078, 0.162, 0.072);
    pecMain.scale.set(1.06, 0.78, 0.58);
    pecMain.rotation.y = s * 0.16;
    pecMain.rotation.z = -s * 0.08;
    pecMain.castShadow = true;
    spineUpper.add(pecMain);
  }

  // Ivory Sternum + Clavicle V-Tendon Bridge
  const sternum = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.011, 0.125, 4, 8),
    materials.tendon
  );
  sternum.position.set(0, 0.155, 0.118);
  sternum.scale.set(0.95, 1.0, 0.52);
  spineUpper.add(sternum);

  for (const s of [-1, 1]) {
    const clavicle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.009, 0.155, 4, 8),
      materials.tendon
    );
    clavicle.position.set(s * 0.09, 0.222, 0.078);
    clavicle.rotation.set(0.18, s * 0.22, s * 1.38);
    spineUpper.add(clavicle);
  }

  // Posterior Upper Back: Trapezius Diamond + Ivory Vertebral & Scapular Fascia + Lats (135° / 180°)
  const trapDiamondShape = new THREE.Shape();
  trapDiamondShape.moveTo(0, 0.275);
  trapDiamondShape.lineTo(0.11, 0.21);
  trapDiamondShape.lineTo(0.048, 0.07);
  trapDiamondShape.lineTo(0, 0.045);
  trapDiamondShape.lineTo(-0.048, 0.07);
  trapDiamondShape.lineTo(-0.11, 0.21);
  trapDiamondShape.closePath();

  const trapBackFascia = new THREE.Mesh(
    new THREE.ExtrudeGeometry(trapDiamondShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    }),
    materials.tendon
  );
  trapBackFascia.position.set(0, 0.0, -0.114);
  trapBackFascia.rotation.y = Math.PI;
  trapBackFascia.scale.set(0.32, 1.0, 1.0); // Narrow crisp central trap aponeurosis
  spineUpper.add(trapBackFascia);

  for (const s of [-1, 1]) {
    // Scapular Spine Tendon Wing
    const scapTendon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.011, 0.125, 4, 8),
      materials.tendon
    );
    scapTendon.position.set(s * 0.098, 0.195, -0.102);
    scapTendon.rotation.set(-0.15, -s * 0.24, s * 1.24);
    spineUpper.add(scapTendon);

    // Sculpted Trap / Rhomboid Muscle Belly
    const trapWing = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.042, 0.135, 6, 10),
      materials.muscle
    );
    trapWing.position.set(s * 0.058, 0.19, -0.08);
    trapWing.rotation.z = s * 0.32;
    trapWing.scale.set(1.05, 1.0, 0.68);
    spineUpper.add(trapWing);

    // Sculpted Sweeping Latissimus Dorsi Wing
    const latMuscle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.058, 0.145, 8, 12),
      materials.muscleDeep
    );
    latMuscle.position.set(s * 0.106, 0.108, -0.054);
    latMuscle.rotation.set(0.1, -s * 0.28, -s * 0.26);
    latMuscle.scale.set(0.92, 1.0, 0.72);
    spineUpper.add(latMuscle);
  }

  // Flush Chest & Back Highlight Overlays
  const chestHlGeo = new THREE.SphereGeometry(0.092, 16, 12);
  const pecL = new THREE.Mesh(chestHlGeo, materials.muscleBase);
  pecL.position.set(0.078, 0.162, 0.078);
  pecL.scale.set(1.08, 0.82, 0.58);
  const pecR = new THREE.Mesh(chestHlGeo, materials.muscleBase);
  pecR.position.set(-0.078, 0.162, 0.078);
  pecR.scale.set(1.08, 0.82, 0.58);
  spineUpper.add(registerMuscle('chest', pecL), registerMuscle('chest', pecR));

  const backHlGeo = new THREE.CapsuleGeometry(0.072, 0.15, 8, 12);
  const latL = new THREE.Mesh(backHlGeo, materials.muscleBase);
  latL.position.set(0.088, 0.14, -0.074);
  latL.rotation.z = -0.22;
  latL.scale.set(0.95, 1.0, 0.65);
  const latR = new THREE.Mesh(backHlGeo, materials.muscleBase);
  latR.position.set(-0.088, 0.14, -0.074);
  latR.rotation.z = 0.22;
  latR.scale.set(0.95, 1.0, 0.65);
  spineUpper.add(registerMuscle('back', latL), registerMuscle('back', latR));

  // --- NECK: STERNOCLEIDOMASTOID V-MUSCLES & CERVICAL ANATOMY ---
  const neck = new THREE.Group();
  neck.position.set(0, 0.258, 0.002);
  spineUpper.add(neck);

  const neckCore = new THREE.Mesh(
    createOrganicLimbGeometry(
      [
        [0.06, -0.02],
        [0.048, 0.03],
        [0.045, 0.075],
        [0.048, 0.105],
      ],
      18
    ),
    materials.muscle
  );
  neckCore.scale.set(0.94, 1.0, 1.02);
  neckCore.castShadow = true;
  neck.add(neckCore);

  for (const s of [-1, 1]) {
    const scm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.015, 0.092, 6, 8),
      materials.muscleDeep
    );
    scm.position.set(s * 0.03, 0.046, 0.03);
    scm.rotation.set(-0.22, 0, -s * 0.34);
    neck.add(scm);
  }
  const throatTendon = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.013, 0.065, 4, 8),
    materials.tendon
  );
  throatTendon.position.set(0, 0.036, 0.042);
  throatTendon.scale.set(0.85, 1.0, 0.55);
  neck.add(throatTendon);

  // --- ANATOMICAL HEAD: IVORY CRANIUM CAP + STRIATED MUSCLE FACE & JAW ---
  const head = new THREE.Group();
  head.position.set(0, 0.155, 0.014);
  neck.add(head);

  // Ivory Cranium Dome & Occiput (matches skull cap in 0°, 45°, 90°, 135°, 180° views)
  const craniumDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 22, 18),
    materials.tendon
  );
  craniumDome.position.set(0, 0.022, -0.012);
  craniumDome.scale.set(0.84, 1.04, 0.99);
  craniumDome.castShadow = true;
  head.add(craniumDome);

  // Crimson Frontalis / Brow & Facial Muscle Mask (centered directly on +Z front face)
  const faceMuscleMask = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.091,
      20,
      16,
      Math.PI * 0.08,
      Math.PI * 0.84,
      Math.PI * 0.2,
      Math.PI * 0.65
    ),
    materials.muscle
  );
  faceMuscleMask.position.set(0, 0.01, -0.004);
  faceMuscleMask.scale.set(0.84, 1.0, 0.98);
  head.add(faceMuscleMask);

  // Occipital Neck-Skull Transition Muscles (back of head, 135° / 180°)
  const occiputMuscle = new THREE.Mesh(
    new THREE.SphereGeometry(0.066, 14, 12),
    materials.muscleDeep
  );
  occiputMuscle.position.set(0, -0.028, -0.036);
  occiputMuscle.scale.set(0.98, 0.78, 0.75);
  head.add(occiputMuscle);

  // Sculpted Jaw / Masseter & Chin Musculature
  const jawMuscle = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 18, 14),
    materials.muscle
  );
  jawMuscle.position.set(0, -0.04, 0.014);
  jawMuscle.scale.set(0.76, 0.92, 0.88);
  jawMuscle.castShadow = true;
  head.add(jawMuscle);

  // Subtle Cheekbone Zygomaticus + Ivory Tendon Accents
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 10, 8),
      materials.muscleDeep
    );
    cheek.position.set(s * 0.036, -0.014, 0.062);
    cheek.scale.set(1.0, 0.76, 0.72);
    head.add(cheek);

    // Recessed Eye Socket + Dark Realistic Eye
    const eyeSocket = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 10, 8),
      materials.eyeDark
    );
    eyeSocket.position.set(s * 0.027, 0.006, 0.076);
    eyeSocket.scale.set(1.1, 0.68, 0.55);
    head.add(eyeSocket);
  }

  // Sculpted Anatomical Nose (Ivory nasal bridge + crimson nasal tip/cartilage)
  const noseBridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0085, 0.022, 6, 8),
    materials.tendon
  );
  noseBridge.position.set(0, 0.002, 0.088);
  noseBridge.rotation.x = -0.25;
  head.add(noseBridge);

  const noseTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 10, 8),
    materials.muscle
  );
  noseTip.position.set(0, -0.014, 0.091);
  noseTip.scale.set(0.9, 0.85, 1.0);
  head.add(noseTip);

  // Brow / Glabella Ivory Tendon Accent + Lips Contour
  const browTendon = new THREE.Mesh(
    new THREE.BoxGeometry(0.062, 0.009, 0.012),
    materials.tendon
  );
  browTendon.position.set(0, 0.021, 0.079);
  head.add(browTendon);

  const mouth = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.007, 0.024, 4, 8),
    materials.muscleDeep
  );
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.044, 0.076);
  head.add(mouth);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.018, 10, 8);
  const earL = new THREE.Mesh(earGeo, materials.muscle);
  earL.position.set(0.078, -0.006, -0.008);
  earL.scale.set(0.45, 1.12, 0.72);
  const earR = new THREE.Mesh(earGeo, materials.muscle);
  earR.position.set(-0.078, -0.006, -0.008);
  earR.scale.set(0.45, 1.12, 0.72);
  head.add(earL, earR);

  // --- ORGANIC SCULPTED ANATOMICAL ARMS & HANDS ---
  const buildArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.205, 0.212, 0);
    spineUpper.add(shoulder);

    // Multi-head Deltoid Cap (Lateral + Anterior/Posterior teardrop fullness)
    const deltCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.061, 18, 14),
      materials.muscle
    );
    deltCore.scale.set(0.98, 1.12, 0.96);
    deltCore.castShadow = true;
    shoulder.add(deltCore);

    const deltLateralTail = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.012, -0.095],
          [0.045, -0.048],
          [0.056, 0.0],
          [0.042, 0.04],
        ],
        16
      ),
      materials.muscle
    );
    deltLateralTail.position.set(side * 0.012, -0.018, 0);
    deltLateralTail.scale.set(0.92, 1.0, 0.96);
    shoulder.add(deltLateralTail);

    // Ivory Acromion Shoulder Tendon Cap
    const acromionTendon = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 10),
      materials.tendon
    );
    acromionTendon.position.set(0, 0.048, -0.004);
    acromionTendon.scale.set(1.1, 0.45, 1.15);
    shoulder.add(acromionTendon);

    // Deltoid Target Highlight Shell
    const deltHighlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 16, 12),
      materials.muscleBase
    );
    deltHighlight.scale.set(1.0, 1.14, 0.98);
    shoulder.add(registerMuscle('shoulders', deltHighlight));

    // Tapered Upper Arm (Biceps front + Triceps back)
    const upperArm = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.036, -0.275],
          [0.042, -0.22],
          [0.05, -0.14],
          [0.053, -0.06],
          [0.049, 0.0],
        ],
        20
      ),
      materials.muscle
    );
    upperArm.scale.set(0.96, 1.0, 1.05);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    // Sculpted Biceps Belly (+Z) & Triceps Horseshoe (-Z)
    const bicepBelly = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.031, 0.095, 6, 10),
      materials.muscle
    );
    bicepBelly.position.set(0, -0.14, 0.028);
    bicepBelly.scale.set(0.95, 1.0, 0.78);
    shoulder.add(bicepBelly);

    const tricepBelly = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.031, 0.1, 6, 10),
      materials.muscleDeep
    );
    tricepBelly.position.set(0, -0.125, -0.026);
    tricepBelly.scale.set(0.98, 1.0, 0.78);
    shoulder.add(tricepBelly);

    // Ivory Triceps Distal Tendon above Elbow
    const tricepTendon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.021, 0.058, 6, 10),
      materials.tendon
    );
    tricepTendon.position.set(0, -0.228, -0.02);
    tricepTendon.scale.set(0.95, 1.0, 0.56);
    shoulder.add(tricepTendon);

    const bicepHighlight = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.04, -0.235],
          [0.055, -0.14],
          [0.056, -0.065],
        ],
        16
      ),
      materials.muscleBase
    );
    bicepHighlight.scale.set(1.0, 1.0, 1.1);
    shoulder.add(registerMuscle('arms', bicepHighlight));

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    // Ivory Olecranon / Elbow Joint Tendon
    const elbowTendon = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 14, 12),
      materials.tendon
    );
    elbowTendon.scale.set(0.94, 0.95, 0.96);
    elbow.add(elbowTendon);

    // Sculpted Forearm (Brachioradialis Crimson Muscle -> Ivory Wrist Tendons)
    const forearmMuscle = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.026, -0.195],
          [0.034, -0.14],
          [0.041, -0.08],
          [0.042, -0.038],
          [0.035, 0.0],
        ],
        18
      ),
      materials.muscle
    );
    forearmMuscle.scale.set(0.96, 1.0, 1.03);
    forearmMuscle.castShadow = true;
    elbow.add(forearmMuscle);

    const forearmTendonWrist = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.024, -0.245],
          [0.026, -0.215],
          [0.028, -0.175],
        ],
        16
      ),
      materials.tendon
    );
    forearmTendonWrist.scale.set(0.98, 1.0, 0.92);
    forearmTendonWrist.castShadow = true;
    elbow.add(forearmTendonWrist);

    const forearmHighlight = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.03, -0.18],
          [0.044, -0.075],
          [0.038, -0.02],
        ],
        14
      ),
      materials.muscleBase
    );
    forearmHighlight.scale.set(0.98, 1.0, 1.05);
    elbow.add(registerMuscle('arms', forearmHighlight));

    const hand = new THREE.Group();
    hand.position.set(0, -0.245, 0);
    elbow.add(hand);

    // Anatomical Ivory-Tendon Dorsal Hand + Crimson Thenar Palm + Fingers
    const dorsalHand = new THREE.Mesh(
      new THREE.SphereGeometry(0.033, 12, 10),
      materials.tendon
    );
    dorsalHand.position.set(0, -0.034, 0.002);
    dorsalHand.scale.set(0.56, 1.24, 0.88);
    dorsalHand.castShadow = true;
    hand.add(dorsalHand);

    const palmMuscle = new THREE.Mesh(
      new THREE.SphereGeometry(0.027, 10, 8),
      materials.muscleDeep
    );
    palmMuscle.position.set(-side * 0.006, -0.035, 0.009);
    palmMuscle.scale.set(0.55, 1.05, 0.82);
    hand.add(palmMuscle);

    // 4 Articulated-Look Tendon Fingers
    for (let f = 0; f < 4; f++) {
      const zOff = -0.015 + f * 0.011;
      const len = f === 1 || f === 2 ? 0.042 : 0.035;
      const finger = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0055, len, 4, 8),
        materials.tendon
      );
      finger.position.set(side * 0.002, -0.074, zOff + 0.009);
      finger.rotation.z = -side * 0.16;
      finger.rotation.x = 0.08;
      hand.add(finger);
    }

    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0085, 0.028, 4, 8),
      materials.tendon
    );
    thumb.position.set(-side * 0.01, -0.038, 0.028);
    thumb.rotation.x = -0.48;
    hand.add(thumb);

    const grip = new THREE.Object3D();
    grip.position.set(0, -0.052, 0.014);
    hand.add(grip);

    return { shoulder, elbow, hand, grip };
  };

  const armL = buildArm(1);
  const armR = buildArm(-1);

  // --- ORGANIC SCULPTED LEGS: SHORTS + QUADS/HAMSTRINGS/IT-BAND + KNEE + CALVES/ACHILLES + BARE FEET ---
  const buildLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.098, -0.025, 0);
    pelvis.add(hip);

    const hipBridge = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 12),
      materials.apparelShort
    );
    hipBridge.scale.set(0.96, 1.06, 0.95);
    hip.add(hipBridge);

    // Upper Thigh in Charcoal Compression Shorts (matches exact reference shorts length)
    const thighUpperShorts = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.068, -0.235],
          [0.077, -0.15],
          [0.082, -0.07],
          [0.076, 0.0],
        ],
        22
      ),
      materials.apparelShort
    );
    thighUpperShorts.scale.set(0.96, 1.0, 1.04);
    thighUpperShorts.castShadow = true;
    hip.add(thighUpperShorts);

    // Lower Thigh Exposed Striated Muscle (Quads & Hamstrings)
    const thighLowerMuscle = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.049, -0.405],
          [0.058, -0.34],
          [0.068, -0.23],
        ],
        20
      ),
      materials.muscle
    );
    thighLowerMuscle.scale.set(0.96, 1.0, 1.04);
    thighLowerMuscle.castShadow = true;
    hip.add(thighLowerMuscle);

    // Vastus Medialis (Teardrop) & Rectus Femoris Belly + Vastus Lateralis
    const quadRectus = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.032, 0.135, 6, 10),
      materials.muscle
    );
    quadRectus.position.set(0, -0.295, 0.034);
    quadRectus.scale.set(0.92, 1.0, 0.72);
    hip.add(quadRectus);

    const vastusMedialis = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 12, 10),
      materials.muscle
    );
    vastusMedialis.position.set(-side * 0.024, -0.34, 0.03);
    vastusMedialis.scale.set(0.84, 1.35, 0.75);
    hip.add(vastusMedialis);

    // Posterior Hamstrings
    const hamstring = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.135, 6, 10),
      materials.muscleDeep
    );
    hamstring.position.set(0, -0.295, -0.032);
    hamstring.scale.set(0.98, 1.0, 0.75);
    hip.add(hamstring);

    // Ivory Lateral IT-Band Fascia Strip (visible in 45°, 90°, 135° views)
    const itBand = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.011, 0.165, 4, 8),
      materials.tendon
    );
    itBand.position.set(side * 0.056, -0.31, 0.002);
    itBand.scale.set(0.45, 1.0, 1.25);
    hip.add(itBand);

    // Ivory Quadriceps Suprapatellar Tendon + Sculpted Patella (Kneecap)
    const quadTendon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.022, 0.048, 6, 8),
      materials.tendon
    );
    quadTendon.position.set(0, -0.382, 0.038);
    quadTendon.scale.set(1.05, 1.0, 0.45);
    hip.add(quadTendon);

    // Flush Quad Highlight Overlay
    const quadHighlight = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.056, -0.375],
          [0.075, -0.235],
          [0.083, -0.11],
        ],
        18
      ),
      materials.muscleBase
    );
    quadHighlight.scale.set(0.99, 1.0, 1.07);
    hip.add(registerMuscle('legs', quadHighlight));

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    // Ivory Kneecap / Joint Tendon Capsule
    const kneePatella = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 16, 12),
      materials.tendon
    );
    kneePatella.scale.set(0.95, 1.05, 1.04);
    knee.add(kneePatella);

    // Lower Leg Muscle Core (Tibialis Anterior + Calf Bellies)
    const shinMuscle = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.032, -0.405],
          [0.035, -0.32],
          [0.048, -0.21],
          [0.056, -0.13],
          [0.052, -0.05],
          [0.045, 0.0],
        ],
        20
      ),
      materials.muscle
    );
    shinMuscle.scale.set(0.92, 1.0, 1.06);
    shinMuscle.castShadow = true;
    knee.add(shinMuscle);

    // Dual-Headed Gastrocnemius Calf Muscle Bellies (back of lower leg)
    for (const cSide of [-1, 1]) {
      const calfHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.034, 12, 10),
        materials.muscle
      );
      calfHead.position.set(cSide * 0.017, -0.128, -0.034);
      calfHead.scale.set(0.84, 2.05, 0.88);
      knee.add(calfHead);
    }

    // Ivory Anterior Tibia Shin Crest (Front)
    const shinCrest = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.011, 0.31, 4, 8),
      materials.tendon
    );
    shinCrest.position.set(-side * 0.008, -0.215, 0.042);
    shinCrest.scale.set(0.75, 1.0, 0.55);
    knee.add(shinCrest);

    // Unmistakable Ivory Achilles Tendon (Back 90° / 135° / 180°)
    const achillesTendon = new THREE.Mesh(
      createOrganicLimbGeometry(
        [
          [0.014, -0.405],
          [0.016, -0.31],
          [0.024, -0.2],
        ],
        12
      ),
      materials.tendon
    );
    achillesTendon.position.set(0, 0, -0.025);
    achillesTendon.scale.set(0.85, 1.0, 0.72);
    knee.add(achillesTendon);

    const calfHighlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.056, 14, 12),
      materials.muscleBase
    );
    calfHighlight.position.set(0, -0.14, -0.018);
    calfHighlight.scale.set(0.9, 1.65, 0.92);
    knee.add(registerMuscle('legs', calfHighlight));

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.405, 0);
    knee.add(ankle);

    // --- ANATOMICAL BARE FOOT (Ivory Extensor Tendons + Muscle Arch + Sculpted Toes) ---
    // Ivory Ankle Retinaculum Strap
    const ankleBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, 0.028, 16),
      materials.tendon
    );
    ankleBand.position.set(0, -0.006, 0.002);
    ankleBand.scale.set(0.95, 1.0, 1.05);
    ankle.add(ankleBand);

    // Heel / Calcaneus Pad
    const heelPad = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 14, 10),
      materials.muscle
    );
    heelPad.position.set(0, -0.036, -0.008);
    heelPad.scale.set(0.92, 0.88, 1.12);
    heelPad.castShadow = true;
    ankle.add(heelPad);

    // Midfoot & Instep (Crimson Lateral Foot + Ivory Dorsal Tendons)
    const footBody = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.095, 6, 12),
      materials.muscleDeep
    );
    footBody.rotation.x = Math.PI / 2 - 0.14;
    footBody.position.set(0, -0.044, 0.055);
    footBody.scale.set(1.06, 1.0, 0.52);
    footBody.castShadow = true;
    ankle.add(footBody);

    const dorsalFootTendon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.025, 0.092, 6, 10),
      materials.tendon
    );
    dorsalFootTendon.rotation.x = Math.PI / 2 - 0.18;
    dorsalFootTendon.position.set(0, -0.031, 0.052);
    dorsalFootTendon.scale.set(1.08, 1.0, 0.36);
    ankle.add(dorsalFootTendon);

    // Forefoot & Toes (planted cleanly down to y = -0.068)
    for (let t = 0; t < 4; t++) {
      const xOff = -side * (0.022 - t * 0.015);
      const tLen = t === 0 ? 0.032 : 0.026 - t * 0.002;
      const toe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0085 - t * 0.0008, tLen, 4, 8),
        materials.tendon
      );
      toe.rotation.x = Math.PI / 2;
      toe.position.set(xOff, -0.058, 0.118 - t * 0.004);
      toe.scale.set(1.0, 1.0, 0.78);
      ankle.add(toe);
    }

    // Sole reference point at y = -0.068 below ankle (preserves 100% IK grounding!)
    const sole = new THREE.Object3D();
    sole.position.set(0, -0.068, 0.04);
    ankle.add(sole);

    return { hip, knee, ankle, sole };
  };

  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  // --- EQUIPMENT PROPS ---
  const equipmentContainer = new THREE.Group();
  group.add(equipmentContainer);

  // 1. Exercise Mat
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.02, 2.0),
    new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  mat.position.set(0, 0.01, 0);
  mat.receiveShadow = true;
  mat.visible = false;
  equipmentContainer.add(mat);

  // 2. Adjustable Bench
  const benchGroup = new THREE.Group();
  benchGroup.visible = false;
  const benchFrameBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.04, 1.15),
    materials.equipmentMetal
  );
  benchFrameBase.position.set(0, 0.02, 0);
  const benchPostRear = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.4, 10),
    materials.equipmentMetal
  );
  benchPostRear.position.set(0, 0.21, -0.38);
  const benchPostFront = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.4, 10),
    materials.equipmentMetal
  );
  benchPostFront.position.set(0, 0.21, 0.38);
  const benchSeatPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.065, 0.36),
    materials.equipmentPad
  );
  benchSeatPad.position.set(0, 0.43, 0.35);
  benchSeatPad.castShadow = true;
  benchSeatPad.receiveShadow = true;

  const benchBackrestPivot = new THREE.Group();
  benchBackrestPivot.position.set(0, 0.43, 0.14);
  const benchBackPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.065, 0.78),
    materials.equipmentPad
  );
  benchBackPad.position.set(0, 0, -0.4);
  benchBackPad.castShadow = true;
  benchBackPad.receiveShadow = true;
  benchBackrestPivot.add(benchBackPad);

  benchGroup.add(
    benchFrameBase,
    benchPostRear,
    benchPostFront,
    benchSeatPad,
    benchBackrestPivot
  );
  equipmentContainer.add(benchGroup);

  // 3. Barbell + Plates
  const barbellGroup = new THREE.Group();
  barbellGroup.visible = false;
  const barShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 1.65, 14),
    materials.equipmentMetal
  );
  barShaft.rotation.z = Math.PI / 2;
  barShaft.castShadow = true;
  barbellGroup.add(barShaft);

  const plateGeoOuter = new THREE.CylinderGeometry(0.18, 0.18, 0.04, 24);
  const plateGeoInner = new THREE.CylinderGeometry(0.14, 0.14, 0.032, 24);
  const plateAccentMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.42,
    metalness: 0.22,
  });
  for (const s of [-1, 1]) {
    const p1 = new THREE.Mesh(plateGeoOuter, materials.equipmentRubber);
    p1.rotation.z = Math.PI / 2;
    p1.position.x = s * 0.64;
    p1.castShadow = true;
    const p2 = new THREE.Mesh(plateGeoInner, plateAccentMat);
    p2.rotation.z = Math.PI / 2;
    p2.position.x = s * 0.69;
    p2.castShadow = true;
    barbellGroup.add(p1, p2);
  }
  equipmentContainer.add(barbellGroup);

  // 4. Dumbbells attached to hand grips
  const dumbbellsL = createDumbbellMesh(
    materials.equipmentMetal,
    materials.equipmentRubber
  );
  dumbbellsL.visible = false;
  armL.grip.add(dumbbellsL);

  const dumbbellsR = createDumbbellMesh(
    materials.equipmentMetal,
    materials.equipmentRubber
  );
  dumbbellsR.visible = false;
  armR.grip.add(dumbbellsR);

  // 5. Tall Pull-Up Rig (y = 2.28)
  const pullupRig = new THREE.Group();
  pullupRig.visible = false;
  for (const s of [-1, 1]) {
    const upright = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 2.35, 12),
      materials.equipmentMetal
    );
    upright.position.set(s * 0.62, 1.175, 0.02);
    upright.castShadow = true;
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.03, 0.72),
      materials.equipmentRubber
    );
    foot.position.set(s * 0.62, 0.015, 0.02);
    pullupRig.add(upright, foot);
  }
  const topBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 1.32, 12),
    materials.equipmentRubber
  );
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 2.26, 0.02);
  topBar.castShadow = true;
  pullupRig.add(topBar);
  equipmentContainer.add(pullupRig);

  // 5b. Low Rack Bar (y = 0.96, for Inverted Row)
  const lowBarRig = new THREE.Group();
  lowBarRig.visible = false;
  for (const s of [-1, 1]) {
    const upright = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 1.06, 10),
      materials.equipmentMetal
    );
    upright.position.set(s * 0.58, 0.53, -0.06);
    upright.castShadow = true;
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.03, 0.55),
      materials.equipmentRubber
    );
    foot.position.set(s * 0.58, 0.015, -0.06);
    lowBarRig.add(upright, foot);
  }
  const lowRackBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1.24, 12),
    materials.equipmentRubber
  );
  lowRackBar.rotation.z = Math.PI / 2;
  lowRackBar.position.set(0, 0.96, -0.06);
  lowRackBar.castShadow = true;
  lowBarRig.add(lowRackBar);
  equipmentContainer.add(lowBarRig);

  // 6. Dip Bars Rig (y = 1.18)
  const dipRig = new THREE.Group();
  dipRig.visible = false;
  for (const s of [-1, 1]) {
    const postF = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 1.18, 10),
      materials.equipmentMetal
    );
    postF.position.set(s * 0.29, 0.59, 0.3);
    const postB = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 1.18, 10),
      materials.equipmentMetal
    );
    postB.position.set(s * 0.29, 0.59, -0.3);
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.76, 10),
      materials.equipmentRubber
    );
    rail.rotation.x = Math.PI / 2;
    rail.position.set(s * 0.29, 1.18, 0);
    rail.castShadow = true;
    dipRig.add(postF, postB, rail);
  }
  equipmentContainer.add(dipRig);

  // 7. Cable Pulley Rig
  const cableRig = new THREE.Group();
  cableRig.visible = false;
  const cableColumnL = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.25, 0.14),
    materials.equipmentMetal
  );
  cableColumnL.position.set(0, 1.125, 0.92);
  cableColumnL.castShadow = true;
  const cableColumnR = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.25, 0.14),
    materials.equipmentMetal
  );
  cableColumnR.position.set(-0.72, 1.125, 0.92);
  cableColumnR.castShadow = true;
  cableColumnR.visible = false;
  const cableCrossbar = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.09, 0.09),
    materials.equipmentMetal
  );
  cableCrossbar.position.set(0, 2.22, 0.92);
  cableCrossbar.visible = false;

  const cablePulleyL = new THREE.Object3D();
  cablePulleyL.position.set(0, 1.9, 0.85);
  const cablePulleyR = new THREE.Object3D();
  cablePulleyR.position.set(0, 1.9, 0.85);
  cableRig.add(
    cableColumnL,
    cableColumnR,
    cableCrossbar,
    cablePulleyL,
    cablePulleyR
  );

  const strandGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 6);
  const cableStrandL = new THREE.Mesh(strandGeo, materials.cableLine);
  const cableStrandR = new THREE.Mesh(strandGeo, materials.cableLine);
  cableRig.add(cableStrandL, cableStrandR);

  const cableHandleBar = new THREE.Group();
  cableHandleBar.visible = false;
  const handleShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.88, 10),
    materials.equipmentMetal
  );
  handleShaft.rotation.z = Math.PI / 2;
  cableHandleBar.add(handleShaft);
  equipmentContainer.add(cableRig, cableHandleBar);

  // 8. Architectural Support Wall
  const wallPanel = new THREE.Group();
  wallPanel.visible = false;
  const wallBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.2, 0.08),
    materials.equipmentWall
  );
  wallBox.position.set(0, 1.1, 0);
  wallBox.receiveShadow = true;
  wallPanel.add(wallBox);
  equipmentContainer.add(wallPanel);

  // 9. Elevated Plyo Step Box
  const stepBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.34, 0.44),
    materials.equipmentPad
  );
  stepBox.position.set(0, 0.17, 0.82);
  stepBox.castShadow = true;
  stepBox.receiveShadow = true;
  stepBox.visible = false;
  equipmentContainer.add(stepBox);

  // 10. Ab Wheel Roller
  const abWheelGroup = new THREE.Group();
  abWheelGroup.visible = false;
  const abTire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.048, 20),
    materials.equipmentRubber
  );
  abTire.rotation.z = Math.PI / 2;
  abTire.castShadow = true;
  const abAxle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10),
    materials.equipmentMetal
  );
  abAxle.rotation.z = Math.PI / 2;
  abWheelGroup.add(abTire, abAxle);
  equipmentContainer.add(abWheelGroup);

  // 11. Machine Seat & Leg Pad
  const machineSeatGroup = new THREE.Group();
  machineSeatGroup.visible = false;
  const mSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.07, 0.4),
    materials.equipmentPad
  );
  mSeat.position.set(0, 0.46, 0.04);
  const mBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.56, 0.07),
    materials.equipmentPad
  );
  mBack.position.set(0, 0.78, -0.17);
  const mPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.46, 10),
    materials.equipmentMetal
  );
  mPost.position.set(0, 0.23, -0.02);
  const machineLegPadPivot = new THREE.Group();
  machineLegPadPivot.position.set(0, 0.48, 0.18);
  const legPadBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.42, 12),
    plateAccentMat
  );
  legPadBar.rotation.z = Math.PI / 2;
  legPadBar.position.set(0, -0.34, 0.08);
  machineLegPadPivot.add(legPadBar);
  machineSeatGroup.add(mSeat, mBack, mPost, machineLegPadPivot);
  equipmentContainer.add(machineSeatGroup);

  const machineProneBench = new THREE.Group();
  machineProneBench.visible = false;
  const pronePad = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.08, 1.15),
    materials.equipmentPad
  );
  pronePad.position.set(0, 0.56, 0.05);
  const proneSupportF = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10),
    materials.equipmentMetal
  );
  proneSupportF.position.set(0, 0.275, 0.42);
  const proneSupportB = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10),
    materials.equipmentMetal
  );
  proneSupportB.position.set(0, 0.275, -0.36);
  machineProneBench.add(pronePad, proneSupportF, proneSupportB);
  equipmentContainer.add(machineProneBench);

  // 12. Dedicated 45-degree Leg Press Machine with Moving Sled
  const legPressGroup = new THREE.Group();
  legPressGroup.visible = false;
  const lpRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.06, 1.45),
    materials.equipmentMetal
  );
  lpRail.position.set(0, 0.72, 0.42);
  lpRail.rotation.x = -0.62;
  const lpSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.07, 0.36),
    materials.equipmentPad
  );
  lpSeat.position.set(0, 0.44, -0.02);
  const lpBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.55, 0.07),
    materials.equipmentPad
  );
  lpBack.position.set(0, 0.68, -0.32);
  lpBack.rotation.x = -0.68;
  const lpPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.44, 10),
    materials.equipmentMetal
  );
  lpPost.position.set(0, 0.22, -0.08);
  const legPressSled = new THREE.Group();
  legPressSled.position.set(0, 0.88, 0.72);
  const sledPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.42, 0.06),
    materials.equipmentPad
  );
  sledPlate.rotation.x = -0.62;
  sledPlate.castShadow = true;
  legPressSled.add(sledPlate);
  legPressGroup.add(lpRail, lpSeat, lpBack, lpPost, legPressSled);
  equipmentContainer.add(legPressGroup);

  const joints: JointMap = {
    root,
    pelvis,
    spineLower,
    spineUpper,
    neck,
    head,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    handL: armL.hand,
    gripL: armL.grip,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    handR: armR.hand,
    gripR: armR.grip,
    hipL: legL.hip,
    kneeL: legL.knee,
    ankleL: legL.ankle,
    soleL: legL.sole,
    hipR: legR.hip,
    kneeR: legR.knee,
    ankleR: legR.ankle,
    soleR: legR.sole,
  };

  const equipment: EquipmentRefs = {
    container: equipmentContainer,
    mat,
    benchGroup,
    benchBackrestPivot,
    barbellGroup,
    dumbbellsL,
    dumbbellsR,
    pullupRig,
    lowBarRig,
    dipRig,
    cableRig,
    cableColumnL,
    cableColumnR,
    cableCrossbar,
    cablePulleyL,
    cablePulleyR,
    cableStrandL,
    cableStrandR,
    cableHandleBar,
    wallPanel,
    stepBox,
    abWheelGroup,
    machineSeatGroup,
    machineLegPadPivot,
    machineProneBench,
    legPressGroup,
    legPressSled,
  };

  const setActiveMuscle = (
    muscle: MuscleGroup,
    contractionIntensity: number
  ) => {
    const targetZone: MuscleZoneKey = muscle;
    const clamped = THREE.MathUtils.clamp(contractionIntensity, 0, 1);
    materials.muscleHighlight.emissiveIntensity = 0.4 + clamped * 0.6;
    materials.muscleHighlight.opacity = 0.28 + clamped * 0.28;

    (Object.keys(muscleMeshes) as MuscleZoneKey[]).forEach((zone) => {
      const active = zone === targetZone;
      for (const mesh of muscleMeshes[zone]) {
        mesh.visible = active;
        if (active && mesh.material !== materials.muscleHighlight) {
          mesh.material = materials.muscleHighlight;
        }
      }
    });
  };

  const setEquipmentMode: ExerciseHumanoidRig['setEquipmentMode'] = (
    modes,
    eqOptions = {}
  ) => {
    const has = (m: EquipmentPropMode) => modes.includes(m);
    mat.visible = has('mat');
    benchGroup.visible =
      has('flat_bench') || has('incline_bench') || has('decline_bench');
    benchGroup.position.set(0, 0, eqOptions.benchZ ?? 0);

    if (has('incline_bench')) {
      benchBackrestPivot.rotation.x = 0.56;
    } else if (has('decline_bench')) {
      benchBackrestPivot.rotation.x = -0.3;
    } else {
      benchBackrestPivot.rotation.x = 0;
    }

    barbellGroup.visible = has('barbell');
    dumbbellsL.visible = has('dumbbells');
    dumbbellsR.visible = has('dumbbells') || has('single_dumbbell_right');
    pullupRig.visible = has('pullup_bar');
    lowBarRig.visible = has('low_bar');
    if (eqOptions.lowBarY !== undefined) {
      lowBarRig.position.y = eqOptions.lowBarY - 0.96;
    } else {
      lowBarRig.position.y = 0;
    }
    dipRig.visible = has('dip_bars');

    const hasCable = has('cable_high') || has('cable_mid') || has('cable_low');
    cableRig.visible = hasCable;
    if (hasCable) {
      const py =
        eqOptions.pulleyY ??
        (has('cable_high') ? 2.08 : has('cable_mid') ? 1.25 : 0.35);
      const pz = eqOptions.pulleyZ ?? 0.92;
      const px = eqOptions.pulleySpreadX ?? 0;
      const isDual = Math.abs(px) > 0.25;
      cableColumnL.position.set(isDual ? Math.abs(px) + 0.08 : 0, 1.125, pz + 0.08);
      cableColumnR.visible = isDual;
      cableCrossbar.visible = isDual;
      if (isDual) {
        cableColumnR.position.set(-Math.abs(px) - 0.08, 1.125, pz + 0.08);
        cableCrossbar.position.set(0, 2.22, pz + 0.08);
      }
      cablePulleyL.position.set(px, py, pz);
      cablePulleyR.position.set(-px, py, pz);
    }
    cableHandleBar.visible = Boolean(eqOptions.showCableHandles);

    wallPanel.visible = has('wall');
    wallPanel.position.set(0, 0, eqOptions.wallZ ?? -0.28);

    stepBox.visible = has('step_box');
    stepBox.position.set(0, 0.17, eqOptions.stepBoxZ ?? 0.84);

    abWheelGroup.visible = has('ab_wheel');
    machineSeatGroup.visible = has('machine_seat');
    machineProneBench.visible = has('machine_prone');
    legPressGroup.visible = has('leg_press_machine');
  };

  const resetPose = () => {
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    pelvis.position.set(0, 0.92, 0);
    pelvis.rotation.set(0, 0, 0);
    spineLower.rotation.set(0, 0, 0);
    spineUpper.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);

    armL.shoulder.rotation.set(0, 0, 0);
    armL.elbow.rotation.set(0, 0, 0);
    armL.hand.rotation.set(0, 0, 0);
    armR.shoulder.rotation.set(0, 0, 0);
    armR.elbow.rotation.set(0, 0, 0);
    armR.hand.rotation.set(0, 0, 0);

    legL.hip.rotation.set(0, 0, 0);
    legL.knee.rotation.set(0, 0, 0);
    legL.ankle.rotation.set(0, 0, 0);
    legR.hip.rotation.set(0, 0, 0);
    legR.knee.rotation.set(0, 0, 0);
    legR.ankle.rotation.set(0, 0, 0);
    machineLegPadPivot.rotation.set(0, 0, 0);
  };

  const snapBarToHands: ExerciseHumanoidRig['snapBarToHands'] = (target) => {
    group.updateMatrixWorld(true);
    armL.grip.getWorldPosition(_vA);
    armR.grip.getWorldPosition(_vB);
    group.worldToLocal(_vA);
    group.worldToLocal(_vB);
    _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);

    const mesh =
      target === 'barbell'
        ? barbellGroup
        : target === 'ab_wheel'
          ? abWheelGroup
          : cableHandleBar;
    mesh.position.copy(_vMid);
    mesh.rotation.set(0, 0, 0);
  };

  const updateStrand = (
    strand: THREE.Mesh,
    fromWorld: THREE.Vector3,
    toWorld: THREE.Vector3
  ) => {
    equipmentContainer.worldToLocal(fromWorld);
    equipmentContainer.worldToLocal(toWorld);
    _vMid.addVectors(fromWorld, toWorld).multiplyScalar(0.5);
    _vDir.subVectors(toWorld, fromWorld);
    const len = Math.max(0.01, _vDir.length());
    strand.position.copy(_vMid);
    strand.scale.set(1, len, 1);
    _vDir.normalize();
    _quat.setFromUnitVectors(_vUp, _dirSafe(_vDir));
    strand.quaternion.copy(_quat);
  };

  const _dirSafe = (v: THREE.Vector3) =>
    v.lengthSq() < 1e-6 ? _vUp : v;

  const updateCableStrands: ExerciseHumanoidRig['updateCableStrands'] = (
    useSharedCenterBar = false,
    activeArms = 'both'
  ) => {
    group.updateMatrixWorld(true);
    if (useSharedCenterBar) {
      cableStrandL.visible = true;
      cablePulleyL.getWorldPosition(_vA);
      cableHandleBar.getWorldPosition(_vB);
      updateStrand(cableStrandL, _vA, _vB);
      cableStrandR.visible = false;
    } else {
      const showL = activeArms === 'both' || activeArms === 'L';
      const showR = activeArms === 'both' || activeArms === 'R';
      cableStrandL.visible = showL;
      cableStrandR.visible = showR;
      if (showL) {
        cablePulleyL.getWorldPosition(_vA);
        armL.grip.getWorldPosition(_vB);
        updateStrand(cableStrandL, _vA, _vB);
      }
      if (showR) {
        cablePulleyR.getWorldPosition(_vA);
        armR.grip.getWorldPosition(_vB);
        updateStrand(cableStrandR, _vA, _vB);
      }
    }
  };

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry && !disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry);
          m.geometry.dispose();
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const matItem of mats) {
          if (matItem && !disposedMats.has(matItem)) {
            disposedMats.add(matItem);
            matItem.dispose();
          }
        }
      }
    });

    Object.values(materials).forEach((m) => {
      if (!disposedMats.has(m)) {
        disposedMats.add(m);
        m.dispose();
      }
    });

    if (textures) {
      textures.muscleColor.dispose();
      textures.muscleBump.dispose();
      textures.tendonColor.dispose();
      textures.shortsColor.dispose();
    }
  };

  return {
    group,
    joints,
    equipment,
    materials,
    muscleMeshes,
    setActiveMuscle,
    setEquipmentMode,
    resetPose,
    snapBarToHands,
    updateCableStrands,
    dispose,
  };
}
