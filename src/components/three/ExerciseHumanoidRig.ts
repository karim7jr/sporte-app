import * as THREE from 'three';
import { Gender, type MuscleGroup } from '../../domain/types';
import { createPhotorealMaterials } from './photorealMaterials';
import {
  buildAthleticFoot,
  buildAthleticForearm,
  buildAthleticHand,
  buildAthleticHead,
  buildAthleticLowerTorso,
  buildAthleticNeck,
  buildAthleticPelvis,
  buildAthleticShin,
  buildAthleticThigh,
  buildAthleticUpperArm,
  buildAthleticUpperTorso,
  type AthleticBuilderContext,
  type MuscleZoneKey,
} from './athleticHumanBuilder';

export type { MuscleZoneKey };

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
      showLegPad?: boolean;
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

  const muscleMeshes: Record<MuscleZoneKey, THREE.Mesh[]> = {
    chest: [],
    back: [],
    legs: [],
    shoulders: [],
    arms: [],
    core: [],
  };

  const flexMeshes: Record<MuscleZoneKey, THREE.Mesh[]> = {
    chest: [],
    back: [],
    legs: [],
    shoulders: [],
    arms: [],
    core: [],
  };
  const uniqueFlexMeshes: THREE.Mesh[] = [];

  const registerMuscle = (zone: MuscleZoneKey, mesh: THREE.Mesh) => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    muscleMeshes[zone].push(mesh);
    return mesh;
  };

  const registerFlexMesh = (zone: MuscleZoneKey, mesh: THREE.Mesh) => {
    if (!flexMeshes[zone].includes(mesh)) {
      flexMeshes[zone].push(mesh);
    }
    if (!uniqueFlexMeshes.includes(mesh)) {
      uniqueFlexMeshes.push(mesh);
    }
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

  const builderCtx: AthleticBuilderContext = {
    pm,
    muscleBaseMat: materials.muscleBase,
    trackGeo,
    registerMuscle,
    registerFlexMesh,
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
  // 1. SCULPTED ATHLETIC TORSO, PELVIS, NECK & HEAD (Male & Female variants)
  // =========================================================================
  {
    const { maleG, femaleG } = createVariantPair(pelvis);
    buildAthleticPelvis(maleG, true, builderCtx);
    buildAthleticPelvis(femaleG, false, builderCtx);
  }
  {
    const { maleG, femaleG } = createVariantPair(spineLower);
    buildAthleticLowerTorso(maleG, true, builderCtx);
    buildAthleticLowerTorso(femaleG, false, builderCtx);
  }
  {
    const { maleG, femaleG } = createVariantPair(spineUpper);
    buildAthleticUpperTorso(maleG, true, builderCtx);
    buildAthleticUpperTorso(femaleG, false, builderCtx);
  }
  {
    const { maleG, femaleG } = createVariantPair(neck);
    buildAthleticNeck(maleG, true, builderCtx);
    buildAthleticNeck(femaleG, false, builderCtx);
  }
  {
    const { maleG, femaleG } = createVariantPair(head);
    buildAthleticHead(maleG, true, 0.0, builderCtx);
    buildAthleticHead(femaleG, false, 0.0, builderCtx);
  }

  // =========================================================================
  // 2. ARMS & SCULPTED HANDS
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

    {
      const { maleG, femaleG } = createVariantPair(shoulder);
      buildAthleticUpperArm(maleG, side, true, 0.27, builderCtx);
      buildAthleticUpperArm(femaleG, side, false, 0.27, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(elbow);
      buildAthleticForearm(maleG, side, true, 0.245, builderCtx);
      buildAthleticForearm(femaleG, side, false, 0.245, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(hand);
      buildAthleticHand(maleG, side, true, builderCtx);
      buildAthleticHand(femaleG, side, false, builderCtx);
    }

    const grip = new THREE.Object3D();
    grip.position.set(0, -0.052, 0.014);
    hand.add(grip);

    return { shoulder, elbow, hand, grip };
  };

  const armL = buildArm(1);
  const armR = buildArm(-1);

  // =========================================================================
  // 3. LEGS & SCULPTED BAREFOOT FEET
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

    {
      const { maleG, femaleG } = createVariantPair(hip);
      buildAthleticThigh(maleG, side, true, 0.41, builderCtx);
      buildAthleticThigh(femaleG, side, false, 0.41, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(knee);
      buildAthleticShin(maleG, side, true, 0.405, builderCtx);
      buildAthleticShin(femaleG, side, false, 0.405, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(ankle);
      buildAthleticFoot(maleG, side, true, builderCtx);
      buildAthleticFoot(femaleG, side, false, builderCtx);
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
  machineLegPadPivot.position.set(0, 0.51, 0.43);
  const legPadBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 12)), plateAccentMat);
  legPadBar.rotation.z = Math.PI / 2;
  legPadBar.position.set(0, -0.36, 0.06);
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

    // Zero all unique flex meshes first so shared meshes (e.g. chest + arms) are never clobbered
    for (const mesh of uniqueFlexMeshes) {
      if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
        mesh.morphTargetInfluences[0] = 0;
      }
    }
    const activeFlex = flexMeshes[targetZone];
    if (activeFlex) {
      for (const mesh of activeFlex) {
        if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
          mesh.morphTargetInfluences[0] = clamped;
        }
      }
    }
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
    machineLegPadPivot.visible = Boolean(eqOptions.showLegPad);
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

    for (const mesh of uniqueFlexMeshes) {
      if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
        mesh.morphTargetInfluences[0] = 0;
      }
    }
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
