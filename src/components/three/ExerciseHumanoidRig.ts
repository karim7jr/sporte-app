import * as THREE from 'three';
import { Gender, type MuscleGroup } from '../../domain/types';
import { createPhotorealMaterials } from './photorealMaterials';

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
  muscleBase: THREE.MeshStandardMaterial;
  muscleHighlight: THREE.MeshStandardMaterial;
  equipmentMetal: THREE.MeshStandardMaterial;
  equipmentRubber: THREE.MeshStandardMaterial;
  equipmentPad: THREE.MeshStandardMaterial;
  equipmentWall: THREE.MeshStandardMaterial;
  cableLine: THREE.MeshStandardMaterial;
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
  setGender: (gender: Gender) => void;
  getGender: () => Gender;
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
  initialGender?: Gender;
}

// Pre-allocated scratch math helpers (zero GC inside RAF)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

function createOrganicLimbGeometry(
  profile: Array<[radius: number, y: number]>,
  radialSegments = 20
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
  group.name = 'PhotorealHumanoidSceneRig';

  let currentGender: Gender = options.initialGender ?? Gender.MALE;
  const pm = createPhotorealMaterials(options.maxAnisotropy ?? 4);

  const materials: HumanoidMaterials = {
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
      color: 0x1a2228,
      roughness: 0.68,
      metalness: 0.05,
    }),
    equipmentWall: new THREE.MeshStandardMaterial({
      color: 0x3b4856,
      roughness: 0.68,
      metalness: 0.08,
      transparent: true,
      opacity: 0.44,
    }),
    cableLine: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.35,
      metalness: 0.75,
    }),
    muscleBase: new THREE.MeshStandardMaterial({
      color: 0x1e2b33,
      roughness: 0.6,
      metalness: 0.08,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
    // Subtle emerald-teal engagement overlay highlighting active muscles over compression wear / skin
    muscleHighlight: new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: new THREE.Color(0x0d9488),
      emissiveIntensity: 0.55,
      roughness: 0.34,
      metalness: 0.1,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };

  const trackedGeos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeos.push(g);
    return g;
  };

  // Shared lightweight primitive geometries (maximizes mobile batching)
  const sphereGeo = trackGeo(new THREE.SphereGeometry(1, 20, 16));
  const capsuleGeo = trackGeo(new THREE.CapsuleGeometry(1, 1, 8, 16));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 18));
  const torusGeo = trackGeo(new THREE.TorusGeometry(1, 0.2, 8, 20));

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

  const maleVariantGroups: THREE.Group[] = [];
  const femaleVariantGroups: THREE.Group[] = [];

  const createVariantPair = (parent: THREE.Object3D) => {
    const maleG = new THREE.Group();
    const femaleG = new THREE.Group();
    maleG.visible = currentGender === Gender.MALE;
    femaleG.visible = currentGender === Gender.FEMALE;
    parent.add(maleG, femaleG);
    maleVariantGroups.push(maleG);
    femaleVariantGroups.push(femaleG);
    return { maleG, femaleG };
  };

  const addPart = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    scale: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    castShadow = true
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addVeinCurve = (
    parent: THREE.Object3D,
    points: [number, number, number][],
    radius = 0.0022
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
    );
    const geo = trackGeo(new THREE.TubeGeometry(curve, 12, radius, 6, false));
    const mesh = new THREE.Mesh(geo, pm.veinSkin);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // --- UNIFIED SKELETAL HIERARCHY (compatible with ALL 56 exercises in exerciseAnimations.ts) ---
  const root = new THREE.Group();
  group.add(root);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.92, 0);
  root.add(pelvis);

  const spineLower = new THREE.Group();
  spineLower.position.set(0, 0.065, 0);
  pelvis.add(spineLower);

  const spineUpper = new THREE.Group();
  spineUpper.position.set(0, 0.19, 0);
  spineLower.add(spineUpper);

  const neck = new THREE.Group();
  neck.position.set(0, 0.258, 0.002);
  spineUpper.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.155, 0.014);
  neck.add(head);

  // =========================================================================
  // 1. PELVIS & LOWER TORSO (Male: charcoal compression shorts + fitted top | Female: sleek full-body charcoal compression)
  // =========================================================================
  {
    const { maleG, femaleG } = createVariantPair(pelvis);

    // --- MALE PELVIS (Charcoal Compression Shorts) ---
    const malePelvisLathe = trackGeo(
      createOrganicLimbGeometry(
        [
          [0.086, -0.082],
          [0.144, -0.032],
          [0.152, 0.024],
          [0.135, 0.084],
        ],
        22
      )
    );
    addPart(maleG, malePelvisLathe, pm.wear, [0, 0, 0], [1.04, 1.0, 0.76]);
    addPart(maleG, cylGeo, pm.wearSeam, [0, 0.068, 0], [0.146, 0.034, 0.106]); // Waistband seam
    addPart(maleG, torusGeo, pm.wear, [0, 0.052, 0], [0.144, 0.104, 0.025], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      addPart(maleG, sphereGeo, pm.wear, [s * 0.07, -0.018, -0.058], [0.082, 0.088, 0.074], [0.16, 0, 0]);
      // Subtle hip-flexion fold rings on shorts
      addPart(maleG, torusGeo, pm.wear, [s * 0.078, 0.014, 0.05], [0.064, 0.04, 0.022], [1.24, s * -0.22, s * 0.18]);
      const gHl = addPart(maleG, sphereGeo, materials.muscleBase, [s * 0.07, -0.018, -0.056], [0.086, 0.092, 0.078], [0, 0, 0], false);
      registerMuscle('legs', gHl);
    }

    // --- FEMALE PELVIS (High-waisted sleek full-body charcoal compression) ---
    const femPelvisLathe = trackGeo(
      createOrganicLimbGeometry(
        [
          [0.086, -0.082],
          [0.15, -0.028],
          [0.158, 0.024],
          [0.124, 0.086],
        ],
        22
      )
    );
    addPart(femaleG, femPelvisLathe, pm.wear, [0, 0, 0], [1.02, 1.0, 0.79]);
    addPart(femaleG, cylGeo, pm.wearSeam, [0, 0.074, 0], [0.13, 0.038, 0.098]);
    for (const s of [-1, 1]) {
      // Contoured athletic female glutes under sleek compression fabric
      addPart(femaleG, sphereGeo, pm.wear, [s * 0.072, -0.02, -0.064], [0.084, 0.092, 0.082], [0.16, 0, 0]);
      addPart(femaleG, torusGeo, pm.wear, [s * 0.076, 0.012, 0.052], [0.062, 0.04, 0.022], [1.25, s * -0.2, s * 0.16]);
      const gHl = addPart(femaleG, sphereGeo, materials.muscleBase, [s * 0.072, -0.02, -0.062], [0.088, 0.096, 0.086], [0, 0, 0], false);
      registerMuscle('legs', gHl);
    }
  }

  // Lower Spine (Abdomen + Compression Shirt/Bodysuit Waist)
  {
    const { maleG, femaleG } = createVariantPair(spineLower);

    // --- MALE LOWER TORSO (Fitted Matte Charcoal Compression Top) ---
    const maleAbLathe = trackGeo(
      createOrganicLimbGeometry(
        [
          [0.13, -0.01],
          [0.124, 0.06],
          [0.132, 0.13],
          [0.144, 0.195],
        ],
        22
      )
    );
    addPart(maleG, maleAbLathe, pm.wear, [0, 0, 0], [1.03, 1.0, 0.74]);
    // Hem seam where compression top overlaps shorts waistband
    addPart(maleG, torusGeo, pm.wearSeam, [0, 0.008, 0], [0.134, 0.096, 0.024], [Math.PI / 2, 0, 0]);
    // Subtle athletic ab & oblique definition contoured through tight compression fabric
    for (let row = 0; row < 3; row++) {
      for (const s of [-1, 1]) {
        addPart(maleG, sphereGeo, pm.wear, [s * 0.036, 0.044 + row * 0.052, 0.084], [0.034, 0.024, 0.02], [0, s * 0.12, 0]);
      }
    }
    // Lumbar spinal flexion contour (visible when bending forward)
    for (const s of [-1, 1]) {
      addPart(maleG, capsuleGeo, pm.wear, [s * 0.048, 0.092, -0.072], [0.036, 0.068, 0.032]);
    }
    const maleAbHl = addPart(maleG, capsuleGeo, materials.muscleBase, [0, 0.095, 0.066], [0.095, 0.065, 0.044], [0, 0, 0], false);
    registerMuscle('core', maleAbHl);

    // --- FEMALE LOWER TORSO (Tapered Slim Athletic Waist in Charcoal Compression) ---
    const femAbLathe = trackGeo(
      createOrganicLimbGeometry(
        [
          [0.12, -0.01],
          [0.104, 0.065],
          [0.112, 0.13],
          [0.128, 0.195],
        ],
        22
      )
    );
    addPart(femaleG, femAbLathe, pm.wear, [0, 0, 0], [1.0, 1.0, 0.72]);
    addPart(femaleG, torusGeo, pm.wearSeam, [0, 0.012, 0], [0.12, 0.088, 0.022], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      addPart(femaleG, capsuleGeo, pm.wear, [s * 0.04, 0.09, -0.064], [0.032, 0.065, 0.03]);
    }
    const femAbHl = addPart(femaleG, capsuleGeo, materials.muscleBase, [0, 0.095, 0.058], [0.082, 0.062, 0.04], [0, 0, 0], false);
    registerMuscle('core', femAbHl);
  }

  // =========================================================================
  // 2. UPPER TORSO (Compression Top + Pecs/Bust + V-Taper Lats + Spinal Curvature)
  // =========================================================================
  {
    const { maleG, femaleG } = createVariantPair(spineUpper);

    // --- MALE UPPER TORSO ---
    const maleChestLathe = trackGeo(
      createOrganicLimbGeometry(
        [
          [0.138, -0.01],
          [0.154, 0.07],
          [0.174, 0.16],
          [0.166, 0.22],
          [0.096, 0.255],
          [0.062, 0.265],
        ],
        24
      )
    );
    addPart(maleG, maleChestLathe, pm.wear, [0, 0, 0], [1.12, 1.0, 0.72]);
    // Crew-neck collar seam showing bare skin neck above
    addPart(maleG, torusGeo, pm.wearSeam, [0, 0.255, 0.006], [0.068, 0.066, 0.026], [Math.PI / 2 + 0.18, 0, 0]);
    for (const s of [-1, 1]) {
      // Sculpted pec contour beneath matte charcoal compression fabric
      addPart(maleG, sphereGeo, pm.wear, [s * 0.078, 0.16, 0.074], [0.092, 0.068, 0.052], [-0.08, s * 0.16, s * -0.08]);
      // Trapezius & V-taper lats
      addPart(maleG, capsuleGeo, pm.wear, [s * 0.074, 0.232, -0.028], [0.042, 0.065, 0.038], [-0.2, 0, s * 1.12]);
      addPart(maleG, capsuleGeo, pm.wear, [s * 0.112, 0.115, -0.052], [0.056, 0.082, 0.044], [0.1, s * -0.22, s * -0.26]);

      registerMuscle('chest', addPart(maleG, sphereGeo, materials.muscleBase, [s * 0.078, 0.16, 0.082], [0.096, 0.072, 0.054], [0, 0, 0], false));
      registerMuscle('back', addPart(maleG, capsuleGeo, materials.muscleBase, [s * 0.09, 0.145, -0.074], [0.068, 0.08, 0.045], [0, 0, s * -0.22], false));
    }

    // --- FEMALE UPPER TORSO (Fitted Compression Athletic Top) ---
    const femChestLathe = trackGeo(
      createOrganicLimbGeometry(
        [
          [0.122, -0.01],
          [0.136, 0.07],
          [0.15, 0.16],
          [0.144, 0.22],
          [0.084, 0.255],
          [0.055, 0.265],
        ],
        24
      )
    );
    addPart(femaleG, femChestLathe, pm.wear, [0, 0, 0], [1.06, 1.0, 0.72]);
    addPart(femaleG, torusGeo, pm.wearSeam, [0, 0.255, 0.008], [0.064, 0.062, 0.022], [Math.PI / 2 + 0.22, 0, 0]);
    for (const s of [-1, 1]) {
      // Natural athletic female chest & shoulder-blade silhouette
      addPart(femaleG, sphereGeo, pm.wear, [s * 0.068, 0.154, 0.068], [0.074, 0.064, 0.058], [0.06, s * 0.15, 0]);
      addPart(femaleG, capsuleGeo, pm.wear, [s * 0.066, 0.228, -0.024], [0.034, 0.058, 0.032], [-0.18, 0, s * 1.15]);
      addPart(femaleG, capsuleGeo, pm.wear, [s * 0.096, 0.12, -0.046], [0.048, 0.074, 0.038], [0.08, s * -0.2, s * -0.24]);

      registerMuscle('chest', addPart(femaleG, sphereGeo, materials.muscleBase, [s * 0.068, 0.154, 0.076], [0.078, 0.068, 0.06], [0, 0, 0], false));
      registerMuscle('back', addPart(femaleG, capsuleGeo, materials.muscleBase, [s * 0.078, 0.145, -0.068], [0.058, 0.072, 0.04], [0, 0, s * -0.2], false));
    }
  }

  // =========================================================================
  // 3. NECK & METAHUMAN HEADS (Male short hair vs Female neat low bun)
  // =========================================================================
  {
    const { maleG, femaleG } = createVariantPair(neck);

    // Male muscular neck
    addPart(maleG, capsuleGeo, pm.skin, [0, 0.048, 0], [0.054, 0.048, 0.056]);
    for (const s of [-1, 1]) {
      addPart(maleG, capsuleGeo, pm.skin, [s * 0.03, 0.046, 0.026], [0.015, 0.048, 0.015], [0.22, 0, s * 0.32]);
    }
    addPart(maleG, sphereGeo, pm.skin, [0, 0.046, 0.048], [0.014, 0.015, 0.014]); // Adam's apple

    // Female graceful slender neck
    addPart(femaleG, capsuleGeo, pm.skin, [0, 0.048, 0], [0.045, 0.048, 0.047]);
    for (const s of [-1, 1]) {
      addPart(femaleG, capsuleGeo, pm.skin, [s * 0.024, 0.046, 0.022], [0.011, 0.046, 0.011], [0.2, 0, s * 0.28]);
    }
  }

  {
    const { maleG, femaleG } = createVariantPair(head);

    // --- MALE HEAD (Defined Jawline + Brow + Short Dark Athletic Hair) ---
    addPart(maleG, sphereGeo, pm.skin, [0, 0.02, -0.008], [0.084, 0.104, 0.098]);
    addPart(maleG, sphereGeo, pm.skin, [0, -0.04, 0.016], [0.062, 0.046, 0.068]); // Jaw
    addPart(maleG, sphereGeo, pm.skin, [0, -0.068, 0.058], [0.028, 0.022, 0.024]); // Chin
    addPart(maleG, sphereGeo, pm.skin, [0, 0.038, 0.072], [0.056, 0.024, 0.024]); // Brow ridge
    addPart(maleG, capsuleGeo, pm.skin, [0, 0.0, 0.09], [0.011, 0.018, 0.015], [-0.22, 0, 0]);
    addPart(maleG, sphereGeo, pm.skin, [0, -0.018, 0.098], [0.013, 0.011, 0.013]);
    addPart(maleG, capsuleGeo, pm.lip, [0, -0.044, 0.088], [0.0075, 0.022, 0.009], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) {
      addPart(maleG, sphereGeo, pm.skin, [s * 0.05, -0.008, 0.064], [0.024, 0.02, 0.024]);
      addPart(maleG, sphereGeo, pm.skin, [s * 0.084, -0.002, -0.006], [0.013, 0.03, 0.02], [0.08, s * 0.16, 0]); // Ears (SSS)
      addPart(maleG, capsuleGeo, pm.hair, [s * 0.029, 0.026, 0.086], [0.005, 0.019, 0.005], [0, s * 0.12, Math.PI / 2 - s * 0.08]);
      addPart(maleG, sphereGeo, pm.eyeWhite, [s * 0.029, 0.009, 0.084], [0.011, 0.007, 0.009]);
      addPart(maleG, sphereGeo, pm.eyeDark, [s * 0.029, 0.009, 0.09], [0.006, 0.006, 0.0045]);
    }
    // Short dark athletic hair crop
    addPart(maleG, sphereGeo, pm.hair, [0, 0.056, -0.016], [0.085, 0.08, 0.098], [-0.08, 0, 0]);
    addPart(maleG, sphereGeo, pm.hair, [0, 0.096, 0.012], [0.072, 0.04, 0.076], [0.12, 0, 0]);
    addPart(maleG, sphereGeo, pm.hair, [0, 0.02, -0.048], [0.078, 0.062, 0.066]);

    // --- FEMALE HEAD (Refined Sculpted Features + Neat Low Hair Bun) ---
    addPart(femaleG, sphereGeo, pm.skin, [0, 0.02, -0.008], [0.078, 0.098, 0.092]);
    addPart(femaleG, sphereGeo, pm.skin, [0, -0.038, 0.015], [0.052, 0.042, 0.06]); // Tapered soft jaw
    addPart(femaleG, sphereGeo, pm.skin, [0, -0.065, 0.052], [0.022, 0.018, 0.02]); // Delicate chin
    addPart(femaleG, capsuleGeo, pm.skin, [0, 0.0, 0.084], [0.009, 0.016, 0.012], [-0.2, 0, 0]);
    addPart(femaleG, sphereGeo, pm.skin, [0, -0.016, 0.091], [0.011, 0.009, 0.011]);
    addPart(femaleG, capsuleGeo, pm.lip, [0, -0.042, 0.082], [0.008, 0.02, 0.009], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) {
      addPart(femaleG, sphereGeo, pm.skin, [s * 0.045, -0.006, 0.06], [0.022, 0.018, 0.022]);
      addPart(femaleG, sphereGeo, pm.skin, [s * 0.078, -0.002, -0.006], [0.012, 0.026, 0.018], [0.08, s * 0.16, 0]);
      addPart(femaleG, capsuleGeo, pm.hair, [s * 0.027, 0.025, 0.08], [0.004, 0.018, 0.004], [0, s * 0.12, Math.PI / 2 - s * 0.1]);
      addPart(femaleG, sphereGeo, pm.eyeWhite, [s * 0.027, 0.008, 0.078], [0.011, 0.0075, 0.009]);
      addPart(femaleG, sphereGeo, pm.eyeDark, [s * 0.027, 0.008, 0.084], [0.006, 0.006, 0.0045]);
    }
    // Sleek pulled-back hair cap + neat low bun at nape + charcoal hair tie
    addPart(femaleG, sphereGeo, pm.hair, [0, 0.052, -0.016], [0.081, 0.078, 0.096], [-0.08, 0, 0]);
    addPart(femaleG, sphereGeo, pm.hair, [0, 0.018, -0.046], [0.076, 0.064, 0.068]);
    addPart(femaleG, sphereGeo, pm.wearSeam, [0, -0.015, -0.095], [0.028, 0.028, 0.018]); // Hair band
    addPart(femaleG, sphereGeo, pm.hair, [0, -0.018, -0.12], [0.042, 0.044, 0.04]); // Neat low bun
  }

  // =========================================================================
  // 4. ARMS (Male: short-sleeve compression shoulder + bare muscular arms/veins | Female: full-sleeve compression + bare hands)
  // =========================================================================
  const buildArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(
      side * (currentGender === Gender.FEMALE ? 0.175 : 0.205),
      0.212,
      0
    );
    spineUpper.add(shoulder);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const hand = new THREE.Group();
    hand.position.set(0, -0.245, 0);
    elbow.add(hand);

    // Shoulder + Upper Arm meshes
    {
      const { maleG, femaleG } = createVariantPair(shoulder);

      // MALE: Compression short-sleeve over deltoid cap -> exposed muscular biceps/triceps + veins
      addPart(maleG, sphereGeo, pm.wear, [side * 0.01, -0.012, 0.002], [0.062, 0.066, 0.06]);
      addPart(maleG, cylGeo, pm.wear, [0, -0.068, 0], [0.056, 0.082, 0.056]);
      addPart(maleG, torusGeo, pm.wearSeam, [0, -0.108, 0], [0.052, 0.052, 0.016], [Math.PI / 2, 0, 0]);
      addPart(maleG, capsuleGeo, pm.skin, [0, -0.185, 0], [0.045, 0.065, 0.048]);
      addPart(maleG, sphereGeo, pm.skin, [0, -0.145, 0.024], [0.038, 0.072, 0.035]); // Bicep peak
      addPart(maleG, sphereGeo, pm.skin, [side * -0.006, -0.145, -0.024], [0.039, 0.068, 0.034]); // Tricep
      addVeinCurve(
        maleG,
        [
          [side * 0.012, -0.112, 0.044],
          [side * 0.008, -0.175, 0.046],
          [side * -0.002, -0.238, 0.036],
        ],
        0.0021
      );
      registerMuscle('shoulders', addPart(maleG, sphereGeo, materials.muscleBase, [side * 0.01, -0.012, 0.002], [0.066, 0.07, 0.064], [0, 0, 0], false));
      registerMuscle('arms', addPart(maleG, capsuleGeo, materials.muscleBase, [0, -0.145, 0.002], [0.053, 0.07, 0.056], [0, 0, 0], false));

      // FEMALE: Sleek full-body charcoal compression shoulder & toned upper arm sleeve
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.006, -0.012, 0.002], [0.05, 0.054, 0.048]);
      addPart(femaleG, capsuleGeo, pm.wear, [0, -0.135, 0], [0.039, 0.095, 0.041]);
      registerMuscle('shoulders', addPart(femaleG, sphereGeo, materials.muscleBase, [side * 0.006, -0.012, 0.002], [0.054, 0.058, 0.052], [0, 0, 0], false));
      registerMuscle('arms', addPart(femaleG, capsuleGeo, materials.muscleBase, [0, -0.135, 0], [0.044, 0.095, 0.046], [0, 0, 0], false));
    }

    // Forearm meshes
    {
      const { maleG, femaleG } = createVariantPair(elbow);

      // MALE: Bare muscular forearm + cephalic/basilic forearm veins
      addPart(maleG, sphereGeo, pm.skin, [0, -0.004, -0.01], [0.034, 0.032, 0.032]);
      addPart(maleG, sphereGeo, pm.skin, [side * 0.005, -0.07, 0.004], [0.044, 0.084, 0.044]);
      addPart(maleG, cylGeo, pm.skin, [0, -0.135, 0], [0.033, 0.19, 0.031]);
      addVeinCurve(
        maleG,
        [
          [side * 0.012, -0.025, 0.032],
          [side * 0.02, -0.09, 0.035],
          [side * 0.01, -0.195, 0.024],
        ],
        0.0019
      );
      registerMuscle('arms', addPart(maleG, capsuleGeo, materials.muscleBase, [0, -0.11, 0], [0.044, 0.08, 0.044], [0, 0, 0], false));

      // FEMALE: Sleek charcoal compression sleeve tapering to wrist cuff
      addPart(femaleG, sphereGeo, pm.wear, [0, -0.004, -0.008], [0.029, 0.028, 0.028]);
      addPart(femaleG, cylGeo, pm.wear, [0, -0.118, 0], [0.031, 0.215, 0.03]);
      addPart(femaleG, torusGeo, pm.wearSeam, [0, -0.222, 0], [0.026, 0.025, 0.012], [Math.PI / 2, 0, 0]);
      registerMuscle('arms', addPart(femaleG, capsuleGeo, materials.muscleBase, [0, -0.11, 0], [0.036, 0.08, 0.036], [0, 0, 0], false));
    }

    // Bare Hands (shared skin realism on both Male & Female, scaled subtly per variant)
    {
      const { maleG, femaleG } = createVariantPair(hand);
      const buildHandContent = (targetG: THREE.Group, wScale: number) => {
        addPart(targetG, sphereGeo, pm.skin, [0, -0.034, 0.002], [0.02 * wScale, 0.041, 0.031 * wScale]);
        addPart(targetG, capsuleGeo, pm.tendonSkin, [-side * 0.01, -0.036, 0.026], [0.008 * wScale, 0.014, 0.008 * wScale], [-0.46, 0, 0]);
        for (let f = 0; f < 4; f++) {
          const zOff = -0.014 + f * 0.01;
          const fLen = f === 1 || f === 2 ? 0.019 : 0.015;
          addPart(targetG, capsuleGeo, pm.skin, [side * 0.002, -0.072, zOff + 0.008], [0.0055 * wScale, fLen, 0.0055 * wScale], [0.08, 0, -side * 0.14]);
        }
      };
      buildHandContent(maleG, 1.0);
      buildHandContent(femaleG, 0.86);
    }

    const grip = new THREE.Object3D();
    grip.position.set(0, -0.052, 0.014);
    hand.add(grip);

    return { shoulder, elbow, hand, grip };
  };

  const armL = buildArm(1);
  const armR = buildArm(-1);

  // =========================================================================
  // 5. LEGS & BAREFOOT FEET (Male: charcoal shorts + bare defined legs/veins | Female: full-length compression leggings + bare ankles & barefoot feet)
  // =========================================================================
  const buildLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(
      side * (currentGender === Gender.FEMALE ? 0.102 : 0.098),
      -0.025,
      0
    );
    pelvis.add(hip);

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.405, 0);
    knee.add(ankle);

    // Thigh meshes
    {
      const { maleG, femaleG } = createVariantPair(hip);

      // MALE: Compression shorts mid-thigh sleeve + exposed quads/VMO/hamstrings + quad vein
      addPart(maleG, sphereGeo, pm.wear, [0, 0, 0], [0.074, 0.076, 0.072]);
      addPart(maleG, cylGeo, pm.wear, [0, -0.118, 0], [0.078, 0.225, 0.079]);
      addPart(maleG, torusGeo, pm.wearSeam, [0, -0.226, 0], [0.068, 0.068, 0.018], [Math.PI / 2, 0, 0]);
      addPart(maleG, capsuleGeo, pm.skin, [0, -0.315, 0], [0.058, 0.072, 0.06]);
      addPart(maleG, sphereGeo, pm.skin, [side * 0.014, -0.285, 0.024], [0.044, 0.088, 0.042]);
      addPart(maleG, sphereGeo, pm.skin, [-side * 0.02, -0.345, 0.032], [0.034, 0.052, 0.034]); // VMO teardrop
      addVeinCurve(
        maleG,
        [
          [-side * 0.012, -0.24, 0.056],
          [-side * 0.018, -0.305, 0.058],
          [-side * 0.012, -0.36, 0.052],
        ],
        0.0019
      );
      registerMuscle('legs', addPart(maleG, capsuleGeo, materials.muscleBase, [0, -0.24, 0.005], [0.074, 0.11, 0.078], [0, 0, 0], false));

      // FEMALE: Sleek charcoal compression leggings hugging thigh cleanly to knee
      addPart(femaleG, sphereGeo, pm.wear, [0, 0, 0], [0.076, 0.078, 0.076]);
      addPart(femaleG, cylGeo, pm.wear, [0, -0.205, 0], [0.068, 0.38, 0.07]);
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.012, -0.18, 0.022], [0.044, 0.11, 0.044]);
      addPart(femaleG, torusGeo, pm.wear, [0, -0.378, 0], [0.05, 0.05, 0.014], [Math.PI / 2 + 0.08, 0, 0]); // Knee compression fold
      registerMuscle('legs', addPart(femaleG, capsuleGeo, materials.muscleBase, [0, -0.22, 0.004], [0.068, 0.115, 0.072], [0, 0, 0], false));
    }

    // Shin / Calf meshes
    {
      const { maleG, femaleG } = createVariantPair(knee);

      // MALE: Bare athletic calves, patella, patellar tendon, Achilles tendon, saphenous vein
      addPart(maleG, sphereGeo, pm.tendonSkin, [0, 0.002, 0.01], [0.044, 0.046, 0.044]);
      addPart(maleG, capsuleGeo, pm.tendonSkin, [0, -0.042, 0.034], [0.016, 0.026, 0.012]); // Patellar tendon
      addPart(maleG, cylGeo, pm.skin, [0, -0.205, 0], [0.042, 0.37, 0.044]);
      for (const cSide of [-1, 1]) {
        addPart(maleG, sphereGeo, pm.skin, [cSide * 0.016, -0.132, -0.026], [0.034, 0.074, 0.038]);
      }
      addPart(maleG, capsuleGeo, pm.tendonSkin, [0, -0.29, -0.032], [0.015, 0.082, 0.016]); // Achilles tendon
      addVeinCurve(
        maleG,
        [
          [-side * 0.024, -0.09, 0.032],
          [-side * 0.03, -0.175, 0.022],
          [-side * 0.02, -0.275, 0.018],
        ],
        0.0018
      );
      registerMuscle('legs', addPart(maleG, sphereGeo, materials.muscleBase, [0, -0.14, -0.016], [0.052, 0.09, 0.054], [0, 0, 0], false));

      // FEMALE: Matte charcoal full-length compression leggings tapering cleanly to ankle cuff seam
      addPart(femaleG, sphereGeo, pm.wear, [0, 0.002, 0.008], [0.04, 0.042, 0.04]);
      addPart(femaleG, cylGeo, pm.wear, [0, -0.195, 0], [0.038, 0.36, 0.04]);
      addPart(femaleG, sphereGeo, pm.wear, [0, -0.132, -0.022], [0.04, 0.072, 0.038]);
      addPart(femaleG, torusGeo, pm.wearSeam, [0, -0.372, 0], [0.033, 0.033, 0.012], [Math.PI / 2, 0, 0]);
      registerMuscle('legs', addPart(femaleG, sphereGeo, materials.muscleBase, [0, -0.14, -0.014], [0.046, 0.088, 0.048], [0, 0, 0], false));
    }

    // Barefoot Feet (shared photoreal skin + tendons + 5 toes on BOTH Male & Female, grounded cleanly at sole y = -0.068)
    {
      const { maleG, femaleG } = createVariantPair(ankle);
      const buildBareFoot = (targetG: THREE.Group, widthFactor: number) => {
        // Exposed bare ankle skin & malleolus ankle bones
        addPart(targetG, cylGeo, pm.skin, [0, 0.004, 0], [0.032 * widthFactor, 0.042, 0.033 * widthFactor]);
        addPart(targetG, sphereGeo, pm.tendonSkin, [side * 0.02 * widthFactor, -0.006, 0], [0.014, 0.016, 0.016]);
        addPart(targetG, sphereGeo, pm.tendonSkin, [-side * 0.022 * widthFactor, -0.004, 0], [0.014, 0.016, 0.016]);
        // Heel pad + bare arch & dorsal skin
        addPart(targetG, sphereGeo, pm.skin, [0, -0.036, -0.01], [0.032 * widthFactor, 0.03, 0.038]);
        addPart(targetG, capsuleGeo, pm.skin, [0, -0.046, 0.054], [0.033 * widthFactor, 0.044, 0.02], [Math.PI / 2 - 0.12, 0, 0]);
        addPart(targetG, capsuleGeo, pm.tendonSkin, [0, -0.034, 0.052], [0.022 * widthFactor, 0.04, 0.01], [Math.PI / 2 - 0.16, 0, 0]);
        // 5 natural toes grounded smoothly down to y = -0.068
        for (let t = 0; t < 5; t++) {
          const xOff = -side * (0.022 - t * 0.011) * widthFactor;
          const tLen = t === 0 ? 0.018 : 0.014 - t * 0.0012;
          const tRad = (t === 0 ? 0.0095 : 0.0065) * widthFactor;
          addPart(targetG, capsuleGeo, pm.skin, [xOff, -0.057, 0.118 - t * 0.003], [tRad, tLen, tRad * 0.85], [Math.PI / 2, 0, 0]);
        }
      };
      buildBareFoot(maleG, 1.0);
      buildBareFoot(femaleG, 0.88);
    }

    const sole = new THREE.Object3D();
    sole.position.set(0, -0.068, 0.04);
    ankle.add(sole);

    return { hip, knee, ankle, sole };
  };

  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  // =========================================================================
  // 6. GYM EQUIPMENT PROPS (Styled cleanly for #12181B Dark Studio + Emerald Accent)
  // =========================================================================
  const equipmentContainer = new THREE.Group();
  group.add(equipmentContainer);

  // 1. Sleek Dark Slate-Charcoal Exercise Mat
  const mat = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.88, 0.02, 2.0)),
    new THREE.MeshStandardMaterial({
      color: 0x1a2227,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  mat.position.set(0, 0.01, 0);
  mat.receiveShadow = true;
  mat.visible = false;
  equipmentContainer.add(mat);

  // 2. Adjustable Bench
  const benchGroup = new THREE.Group();
  benchGroup.visible = false;
  const benchFrameBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.04, 1.15)), materials.equipmentMetal);
  benchFrameBase.position.set(0, 0.02, 0);
  const benchPostRear = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.4, 10)), materials.equipmentMetal);
  benchPostRear.position.set(0, 0.21, -0.38);
  const benchPostFront = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.4, 10)), materials.equipmentMetal);
  benchPostFront.position.set(0, 0.21, 0.38);
  const benchSeatPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.065, 0.36)), materials.equipmentPad);
  benchSeatPad.position.set(0, 0.43, 0.35);
  benchSeatPad.castShadow = true;
  benchSeatPad.receiveShadow = true;

  const benchBackrestPivot = new THREE.Group();
  benchBackrestPivot.position.set(0, 0.43, 0.14);
  const benchBackPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.065, 0.78)), materials.equipmentPad);
  benchBackPad.position.set(0, 0, -0.4);
  benchBackPad.castShadow = true;
  benchBackPad.receiveShadow = true;
  benchBackrestPivot.add(benchBackPad);

  benchGroup.add(benchFrameBase, benchPostRear, benchPostFront, benchSeatPad, benchBackrestPivot);
  equipmentContainer.add(benchGroup);

  // 3. Barbell + Plates
  const barbellGroup = new THREE.Group();
  barbellGroup.visible = false;
  const barShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 1.65, 14)), materials.equipmentMetal);
  barShaft.rotation.z = Math.PI / 2;
  barShaft.castShadow = true;
  barbellGroup.add(barShaft);

  const plateGeoOuter = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 24));
  const plateGeoInner = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.032, 24));
  const plateAccentMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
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
  const dumbbellsL = createDumbbellMesh(materials.equipmentMetal, materials.equipmentRubber);
  dumbbellsL.visible = false;
  armL.grip.add(dumbbellsL);

  const dumbbellsR = createDumbbellMesh(materials.equipmentMetal, materials.equipmentRubber);
  dumbbellsR.visible = false;
  armR.grip.add(dumbbellsR);

  // 5. Tall Pull-Up Rig
  const pullupRig = new THREE.Group();
  pullupRig.visible = false;
  for (const s of [-1, 1]) {
    const upright = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 2.35, 12)), materials.equipmentMetal);
    upright.position.set(s * 0.62, 1.175, 0.02);
    upright.castShadow = true;
    const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.03, 0.72)), materials.equipmentRubber);
    foot.position.set(s * 0.62, 0.015, 0.02);
    pullupRig.add(upright, foot);
  }
  const topBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.32, 12)), materials.equipmentRubber);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 2.26, 0.02);
  topBar.castShadow = true;
  pullupRig.add(topBar);
  equipmentContainer.add(pullupRig);

  // 5b. Low Rack Bar
  const lowBarRig = new THREE.Group();
  lowBarRig.visible = false;
  for (const s of [-1, 1]) {
    const upright = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 1.06, 10)), materials.equipmentMetal);
    upright.position.set(s * 0.58, 0.53, -0.06);
    upright.castShadow = true;
    const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.03, 0.55)), materials.equipmentRubber);
    foot.position.set(s * 0.58, 0.015, -0.06);
    lowBarRig.add(upright, foot);
  }
  const lowRackBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.24, 12)), materials.equipmentRubber);
  lowRackBar.rotation.z = Math.PI / 2;
  lowRackBar.position.set(0, 0.96, -0.06);
  lowRackBar.castShadow = true;
  lowBarRig.add(lowRackBar);
  equipmentContainer.add(lowBarRig);

  // 6. Dip Bars Rig
  const dipRig = new THREE.Group();
  dipRig.visible = false;
  for (const s of [-1, 1]) {
    const postF = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 1.18, 10)), materials.equipmentMetal);
    postF.position.set(s * 0.29, 0.59, 0.3);
    const postB = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 1.18, 10)), materials.equipmentMetal);
    postB.position.set(s * 0.29, 0.59, -0.3);
    const rail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 10)), materials.equipmentRubber);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(s * 0.29, 1.18, 0);
    rail.castShadow = true;
    dipRig.add(postF, postB, rail);
  }
  equipmentContainer.add(dipRig);

  // 7. Cable Pulley Rig
  const cableRig = new THREE.Group();
  cableRig.visible = false;
  const cableColumnL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 2.25, 0.14)), materials.equipmentMetal);
  cableColumnL.position.set(0, 1.125, 0.92);
  cableColumnL.castShadow = true;
  const cableColumnR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 2.25, 0.14)), materials.equipmentMetal);
  cableColumnR.position.set(-0.72, 1.125, 0.92);
  cableColumnR.castShadow = true;
  cableColumnR.visible = false;
  const cableCrossbar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.09, 0.09)), materials.equipmentMetal);
  cableCrossbar.position.set(0, 2.22, 0.92);
  cableCrossbar.visible = false;

  const cablePulleyL = new THREE.Object3D();
  cablePulleyL.position.set(0, 1.9, 0.85);
  const cablePulleyR = new THREE.Object3D();
  cablePulleyR.position.set(0, 1.9, 0.85);
  cableRig.add(cableColumnL, cableColumnR, cableCrossbar, cablePulleyL, cablePulleyR);

  const strandGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 1, 6));
  const cableStrandL = new THREE.Mesh(strandGeo, materials.cableLine);
  const cableStrandR = new THREE.Mesh(strandGeo, materials.cableLine);
  cableRig.add(cableStrandL, cableStrandR);

  const cableHandleBar = new THREE.Group();
  cableHandleBar.visible = false;
  const handleShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.88, 10)), materials.equipmentMetal);
  handleShaft.rotation.z = Math.PI / 2;
  cableHandleBar.add(handleShaft);
  equipmentContainer.add(cableRig, cableHandleBar);

  // 8. Architectural Wall
  const wallPanel = new THREE.Group();
  wallPanel.visible = false;
  const wallBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 2.2, 0.08)), materials.equipmentWall);
  wallBox.position.set(0, 1.1, 0);
  wallBox.receiveShadow = true;
  wallPanel.add(wallBox);
  equipmentContainer.add(wallPanel);

  // 9. Plyo Step Box
  const stepBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.34, 0.44)), materials.equipmentPad);
  stepBox.position.set(0, 0.17, 0.82);
  stepBox.castShadow = true;
  stepBox.receiveShadow = true;
  stepBox.visible = false;
  equipmentContainer.add(stepBox);

  // 10. Ab Wheel Roller
  const abWheelGroup = new THREE.Group();
  abWheelGroup.visible = false;
  const abTire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.048, 20)), materials.equipmentRubber);
  abTire.rotation.z = Math.PI / 2;
  abTire.castShadow = true;
  const abAxle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10)), materials.equipmentMetal);
  abAxle.rotation.z = Math.PI / 2;
  abWheelGroup.add(abTire, abAxle);
  equipmentContainer.add(abWheelGroup);

  // 11. Machine Seat & Leg Pad
  const machineSeatGroup = new THREE.Group();
  machineSeatGroup.visible = false;
  const mSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.07, 0.4)), materials.equipmentPad);
  mSeat.position.set(0, 0.46, 0.04);
  const mBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.56, 0.07)), materials.equipmentPad);
  mBack.position.set(0, 0.78, -0.17);
  const mPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.46, 10)), materials.equipmentMetal);
  mPost.position.set(0, 0.23, -0.02);
  const machineLegPadPivot = new THREE.Group();
  machineLegPadPivot.position.set(0, 0.48, 0.18);
  const legPadBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 12)), plateAccentMat);
  legPadBar.rotation.z = Math.PI / 2;
  legPadBar.position.set(0, -0.34, 0.08);
  machineLegPadPivot.add(legPadBar);
  machineSeatGroup.add(mSeat, mBack, mPost, machineLegPadPivot);
  equipmentContainer.add(machineSeatGroup);

  const machineProneBench = new THREE.Group();
  machineProneBench.visible = false;
  const pronePad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.08, 1.15)), materials.equipmentPad);
  pronePad.position.set(0, 0.56, 0.05);
  const proneSupportF = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10)), materials.equipmentMetal);
  proneSupportF.position.set(0, 0.275, 0.42);
  const proneSupportB = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10)), materials.equipmentMetal);
  proneSupportB.position.set(0, 0.275, -0.36);
  machineProneBench.add(pronePad, proneSupportF, proneSupportB);
  equipmentContainer.add(machineProneBench);

  // 12. Dedicated 45-degree Leg Press Machine
  const legPressGroup = new THREE.Group();
  legPressGroup.visible = false;
  const lpRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.06, 1.45)), materials.equipmentMetal);
  lpRail.position.set(0, 0.72, 0.42);
  lpRail.rotation.x = -0.62;
  const lpSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.07, 0.36)), materials.equipmentPad);
  lpSeat.position.set(0, 0.44, -0.02);
  const lpBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.55, 0.07)), materials.equipmentPad);
  lpBack.position.set(0, 0.68, -0.32);
  lpBack.rotation.x = -0.68;
  const lpPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.44, 10)), materials.equipmentMetal);
  lpPost.position.set(0, 0.22, -0.08);
  const legPressSled = new THREE.Group();
  legPressSled.position.set(0, 0.88, 0.72);
  const sledPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.42, 0.06)), materials.equipmentPad);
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

  const setGender = (nextGender: Gender) => {
    currentGender = nextGender;
    const isMale = nextGender === Gender.MALE;
    for (const g of maleVariantGroups) g.visible = isMale;
    for (const g of femaleVariantGroups) g.visible = !isMale;

    const shoulderX = isMale ? 0.205 : 0.175;
    const hipX = isMale ? 0.098 : 0.102;
    armL.shoulder.position.x = shoulderX;
    armR.shoulder.position.x = -shoulderX;
    legL.hip.position.x = hipX;
    legR.hip.position.x = -hipX;
  };

  const getGender = () => currentGender;

  const setActiveMuscle = (
    muscle: MuscleGroup,
    contractionIntensity: number
  ) => {
    const targetZone: MuscleZoneKey = muscle;
    const clamped = THREE.MathUtils.clamp(contractionIntensity, 0, 1);
    materials.muscleHighlight.emissiveIntensity = 0.35 + clamped * 0.55;
    materials.muscleHighlight.opacity = 0.2 + clamped * 0.24;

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

  const _dirSafe = (v: THREE.Vector3) =>
    v.lengthSq() < 1e-6 ? _vUp : v;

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

    for (const g of trackedGeos) {
      if (!disposedGeos.has(g)) {
        disposedGeos.add(g);
        g.dispose();
      }
    }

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

    pm.dispose();
  };

  return {
    group,
    joints,
    equipment,
    materials,
    muscleMeshes,
    setGender,
    getGender,
    setActiveMuscle,
    setEquipmentMode,
    resetPose,
    snapBarToHands,
    updateCableStrands,
    dispose,
  };
}
