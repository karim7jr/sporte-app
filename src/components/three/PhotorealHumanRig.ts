import * as THREE from 'three';
import { Gender } from '../../domain/types';
import { solveTwoBoneLimbIK } from './ikSolver';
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
} from './athleticHumanBuilder';

export type PhotorealPoseMode = 'fold' | 'apose';

export interface PhotorealJointMap {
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

export interface PhotorealHumanRig {
  group: THREE.Group;
  joints: PhotorealJointMap;
  setGender: (gender: Gender) => void;
  applyBlendedPose: (poseBlend: number, elapsedSec: number) => void;
  dispose: () => void;
}

export interface CreatePhotorealHumanRigOptions {
  maxAnisotropy?: number;
  initialGender?: Gender;
}

const UPPER_ARM_LEN = 0.27;
const FOREARM_LEN = 0.297;
const THIGH_LEN = 0.41;
const SHIN_LEN = 0.405;
const ANKLE_SOLE_OFFSET = 0.068;

// Pre-allocated scratch math helpers (zero GC inside RAF)
const _vEndL = new THREE.Vector3();
const _vEndR = new THREE.Vector3();
const _vPoleL = new THREE.Vector3();
const _vPoleR = new THREE.Vector3();
const _pelvisPosFold = new THREE.Vector3();
const _pelvisPosApose = new THREE.Vector3();
const _vPos = new THREE.Vector3();
const _qBlend = new THREE.Quaternion();

interface JointSnapshot {
  pelvisPos: THREE.Vector3;
  pelvis: THREE.Quaternion;
  spineLower: THREE.Quaternion;
  spineUpper: THREE.Quaternion;
  neck: THREE.Quaternion;
  head: THREE.Quaternion;
  shoulderL: THREE.Quaternion;
  elbowL: THREE.Quaternion;
  handL: THREE.Quaternion;
  shoulderR: THREE.Quaternion;
  elbowR: THREE.Quaternion;
  handR: THREE.Quaternion;
  hipL: THREE.Quaternion;
  kneeL: THREE.Quaternion;
  ankleL: THREE.Quaternion;
  hipR: THREE.Quaternion;
  kneeR: THREE.Quaternion;
  ankleR: THREE.Quaternion;
}

function createJointSnapshot(): JointSnapshot {
  return {
    pelvisPos: new THREE.Vector3(),
    pelvis: new THREE.Quaternion(),
    spineLower: new THREE.Quaternion(),
    spineUpper: new THREE.Quaternion(),
    neck: new THREE.Quaternion(),
    head: new THREE.Quaternion(),
    shoulderL: new THREE.Quaternion(),
    elbowL: new THREE.Quaternion(),
    handL: new THREE.Quaternion(),
    shoulderR: new THREE.Quaternion(),
    elbowR: new THREE.Quaternion(),
    handR: new THREE.Quaternion(),
    hipL: new THREE.Quaternion(),
    kneeL: new THREE.Quaternion(),
    ankleL: new THREE.Quaternion(),
    hipR: new THREE.Quaternion(),
    kneeR: new THREE.Quaternion(),
    ankleR: new THREE.Quaternion(),
  };
}

function captureSnapshot(joints: PhotorealJointMap, out: JointSnapshot): void {
  out.pelvisPos.copy(joints.pelvis.position);
  out.pelvis.copy(joints.pelvis.quaternion);
  out.spineLower.copy(joints.spineLower.quaternion);
  out.spineUpper.copy(joints.spineUpper.quaternion);
  out.neck.copy(joints.neck.quaternion);
  out.head.copy(joints.head.quaternion);
  out.shoulderL.copy(joints.shoulderL.quaternion);
  out.elbowL.copy(joints.elbowL.quaternion);
  out.handL.copy(joints.handL.quaternion);
  out.shoulderR.copy(joints.shoulderR.quaternion);
  out.elbowR.copy(joints.elbowR.quaternion);
  out.handR.copy(joints.handR.quaternion);
  out.hipL.copy(joints.hipL.quaternion);
  out.kneeL.copy(joints.kneeL.quaternion);
  out.ankleL.copy(joints.ankleL.quaternion);
  out.hipR.copy(joints.hipR.quaternion);
  out.kneeR.copy(joints.kneeR.quaternion);
  out.ankleR.copy(joints.ankleR.quaternion);
}

export function createPhotorealHumanRig(
  options: CreatePhotorealHumanRigOptions = {}
): PhotorealHumanRig {
  const { maxAnisotropy = 4, initialGender = Gender.MALE } = options;
  let currentGender: Gender = initialGender;

  const pm = createPhotorealMaterials(maxAnisotropy);
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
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
    muscleBaseMat: pm.wear,
    trackGeo,
  };

  const group = new THREE.Group();
  const root = new THREE.Group();
  group.add(root);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.908, 0);
  root.add(pelvis);

  const spineLower = new THREE.Group();
  spineLower.position.set(0, 0.09, 0);
  pelvis.add(spineLower);

  const spineUpper = new THREE.Group();
  spineUpper.position.set(0, 0.17, 0);
  spineLower.add(spineUpper);

  const neck = new THREE.Group();
  neck.position.set(0, 0.25, 0);
  spineUpper.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.095, 0.006);
  neck.add(head);

  const shoulderL = new THREE.Group();
  shoulderL.position.set(currentGender === Gender.FEMALE ? 0.175 : 0.202, 0.208, -0.006);
  spineUpper.add(shoulderL);
  const elbowL = new THREE.Group();
  elbowL.position.set(0, -UPPER_ARM_LEN, 0);
  shoulderL.add(elbowL);
  const handL = new THREE.Group();
  handL.position.set(0, -FOREARM_LEN, 0);
  elbowL.add(handL);
  const gripL = new THREE.Object3D();
  gripL.position.set(0, -0.055, 0.015);
  handL.add(gripL);

  const shoulderR = new THREE.Group();
  shoulderR.position.set(currentGender === Gender.FEMALE ? -0.175 : -0.202, 0.208, -0.006);
  spineUpper.add(shoulderR);
  const elbowR = new THREE.Group();
  elbowR.position.set(0, -UPPER_ARM_LEN, 0);
  shoulderR.add(elbowR);
  const handR = new THREE.Group();
  handR.position.set(0, -FOREARM_LEN, 0);
  elbowR.add(handR);
  const gripR = new THREE.Object3D();
  gripR.position.set(0, -0.055, 0.015);
  handR.add(gripR);

  const hipL = new THREE.Group();
  hipL.position.set(currentGender === Gender.FEMALE ? 0.102 : 0.098, -0.025, 0.004);
  pelvis.add(hipL);
  const kneeL = new THREE.Group();
  kneeL.position.set(0, -THIGH_LEN, 0);
  hipL.add(kneeL);
  const ankleL = new THREE.Group();
  ankleL.position.set(0, -SHIN_LEN, 0);
  kneeL.add(ankleL);
  const soleL = new THREE.Object3D();
  soleL.position.set(0, -ANKLE_SOLE_OFFSET, 0.02);
  ankleL.add(soleL);

  const hipR = new THREE.Group();
  hipR.position.set(currentGender === Gender.FEMALE ? -0.102 : -0.098, -0.025, 0.004);
  pelvis.add(hipR);
  const kneeR = new THREE.Group();
  kneeR.position.set(0, -THIGH_LEN, 0);
  hipR.add(kneeR);
  const ankleR = new THREE.Group();
  ankleR.position.set(0, -SHIN_LEN, 0);
  kneeR.add(ankleR);
  const soleR = new THREE.Object3D();
  soleR.position.set(0, -ANKLE_SOLE_OFFSET, 0.02);
  ankleR.add(soleR);

  // =========================================================
  // 1. SCULPTED ATHLETIC TORSO, PELVIS, NECK & HEAD
  // =========================================================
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
    buildAthleticHead(maleG, true, 0.092, builderCtx);
    buildAthleticHead(femaleG, false, 0.092, builderCtx);
  }

  // =========================================================
  // 2. ARMS & SCULPTED HANDS
  // =========================================================
  for (const isLeft of [true, false]) {
    const side = isLeft ? 1 : -1;
    const sh = isLeft ? shoulderL : shoulderR;
    const el = isLeft ? elbowL : elbowR;
    const ha = isLeft ? handL : handR;

    {
      const { maleG, femaleG } = createVariantPair(sh);
      buildAthleticUpperArm(maleG, side, true, UPPER_ARM_LEN, builderCtx);
      buildAthleticUpperArm(femaleG, side, false, UPPER_ARM_LEN, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(el);
      buildAthleticForearm(maleG, side, true, FOREARM_LEN, builderCtx);
      buildAthleticForearm(femaleG, side, false, FOREARM_LEN, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(ha);
      buildAthleticHand(maleG, side, true, builderCtx);
      buildAthleticHand(femaleG, side, false, builderCtx);
    }
  }

  // =========================================================
  // 3. LEGS & SCULPTED BAREFOOT FEET
  // =========================================================
  for (const isLeft of [true, false]) {
    const side = isLeft ? 1 : -1;
    const hi = isLeft ? hipL : hipR;
    const kn = isLeft ? kneeL : kneeR;
    const an = isLeft ? ankleL : ankleR;

    {
      const { maleG, femaleG } = createVariantPair(hi);
      buildAthleticThigh(maleG, side, true, THIGH_LEN, builderCtx);
      buildAthleticThigh(femaleG, side, false, THIGH_LEN, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(kn);
      buildAthleticShin(maleG, side, true, SHIN_LEN, builderCtx);
      buildAthleticShin(femaleG, side, false, SHIN_LEN, builderCtx);
    }
    {
      const { maleG, femaleG } = createVariantPair(an);
      buildAthleticFoot(maleG, side, true, builderCtx);
      buildAthleticFoot(femaleG, side, false, builderCtx);
    }
  }

  const joints: PhotorealJointMap = {
    root,
    pelvis,
    spineLower,
    spineUpper,
    neck,
    head,
    shoulderL,
    elbowL,
    handL,
    gripL,
    shoulderR,
    elbowR,
    handR,
    gripR,
    hipL,
    kneeL,
    ankleL,
    soleL,
    hipR,
    kneeR,
    ankleR,
    soleR,
  };

  const resetJointRotations = () => {
    pelvis.rotation.set(0, 0, 0);
    spineLower.rotation.set(0, 0, 0);
    spineUpper.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    shoulderL.rotation.set(0, 0, 0);
    elbowL.rotation.set(0, 0, 0);
    handL.rotation.set(0, 0, 0);
    shoulderR.rotation.set(0, 0, 0);
    elbowR.rotation.set(0, 0, 0);
    handR.rotation.set(0, 0, 0);
    hipL.rotation.set(0, 0, 0);
    kneeL.rotation.set(0, 0, 0);
    ankleL.rotation.set(0, 0, 0);
    hipR.rotation.set(0, 0, 0);
    kneeR.rotation.set(0, 0, 0);
    ankleR.rotation.set(0, 0, 0);
  };

  // Key Pose 1: Deep Seated Forward Fold
  resetJointRotations();
  _pelvisPosFold.set(0, 0.128, -0.44);
  pelvis.position.copy(_pelvisPosFold);
  pelvis.rotation.x = 0.74;
  spineLower.rotation.x = 0.28;
  spineUpper.rotation.x = 0.34;
  neck.rotation.x = 0.26;
  head.rotation.x = 0.28;

  _vEndL.set(0.088, 0.084, 0.39);
  _vEndR.set(-0.088, 0.084, 0.39);
  _vPoleL.set(0.02, 0.96, 0.18);
  _vPoleR.set(-0.02, 0.96, 0.18);
  solveTwoBoneLimbIK({ rigRoot: root, upperJoint: hipL, lowerJoint: kneeL, endTargetRig: _vEndL, poleDirRig: _vPoleL, upperLen: THIGH_LEN, lowerLen: SHIN_LEN, mode: 'leg' });
  solveTwoBoneLimbIK({ rigRoot: root, upperJoint: hipR, lowerJoint: kneeR, endTargetRig: _vEndR, poleDirRig: _vPoleR, upperLen: THIGH_LEN, lowerLen: SHIN_LEN, mode: 'leg' });
  ankleL.rotation.set(-0.14, 0, 0);
  ankleR.rotation.set(-0.14, 0, 0);

  _vEndL.set(0.112, 0.086, 0.382);
  _vEndR.set(-0.112, 0.086, 0.382);
  _vPoleL.set(0.68, 0.24, -0.32);
  _vPoleR.set(-0.68, 0.24, -0.32);
  solveTwoBoneLimbIK({ rigRoot: root, upperJoint: shoulderL, lowerJoint: elbowL, endTargetRig: _vEndL, poleDirRig: _vPoleL, upperLen: UPPER_ARM_LEN, lowerLen: FOREARM_LEN, mode: 'arm' });
  solveTwoBoneLimbIK({ rigRoot: root, upperJoint: shoulderR, lowerJoint: elbowR, endTargetRig: _vEndR, poleDirRig: _vPoleR, upperLen: UPPER_ARM_LEN, lowerLen: FOREARM_LEN, mode: 'arm' });
  handL.rotation.set(0.32, -0.44, -0.22);
  handR.rotation.set(0.32, 0.44, 0.22);

  const foldSnapshot = createJointSnapshot();
  captureSnapshot(joints, foldSnapshot);

  // Key Pose 2: Neutral A-Pose
  resetJointRotations();
  _pelvisPosApose.set(0, 0.908, 0);
  pelvis.position.copy(_pelvisPosApose);
  spineLower.rotation.x = -0.03;
  spineUpper.rotation.x = 0.04;
  neck.rotation.x = 0.02;
  head.rotation.x = 0.0;

  hipL.rotation.set(-0.02, 0.04, 0.055);
  hipR.rotation.set(-0.02, -0.04, -0.055);
  kneeL.rotation.set(0.035, 0, 0);
  kneeR.rotation.set(0.035, 0, 0);
  ankleL.rotation.set(-0.02, 0.04, -0.04);
  ankleR.rotation.set(-0.02, -0.04, 0.04);

  shoulderL.rotation.set(0.05, -0.08, 0.64);
  shoulderR.rotation.set(0.05, 0.08, -0.64);
  elbowL.rotation.set(-0.14, 0, 0);
  elbowR.rotation.set(-0.14, 0, 0);
  handL.rotation.set(0, 0.2, -0.08);
  handR.rotation.set(0, -0.2, 0.08);

  const aposeSnapshot = createJointSnapshot();
  captureSnapshot(joints, aposeSnapshot);

  const slerpJoint = (
    joint: THREE.Group,
    qA: THREE.Quaternion,
    qB: THREE.Quaternion,
    t: number
  ) => {
    _qBlend.copy(qA).slerp(qB, t);
    joint.quaternion.copy(_qBlend);
  };

  const applyBlendedPose = (poseBlend: number, elapsedSec: number) => {
    const t = THREE.MathUtils.clamp(poseBlend, 0, 1);
    const breath = Math.sin(elapsedSec * 1.55);
    const arcClearance = Math.sin(t * Math.PI);

    _vPos.lerpVectors(foldSnapshot.pelvisPos, aposeSnapshot.pelvisPos, t);
    _vPos.y += arcClearance * 0.19;
    pelvis.position.copy(_vPos);

    slerpJoint(pelvis, foldSnapshot.pelvis, aposeSnapshot.pelvis, t);
    slerpJoint(spineLower, foldSnapshot.spineLower, aposeSnapshot.spineLower, t);
    slerpJoint(spineUpper, foldSnapshot.spineUpper, aposeSnapshot.spineUpper, t);
    slerpJoint(neck, foldSnapshot.neck, aposeSnapshot.neck, t);
    slerpJoint(head, foldSnapshot.head, aposeSnapshot.head, t);

    slerpJoint(shoulderL, foldSnapshot.shoulderL, aposeSnapshot.shoulderL, t);
    slerpJoint(elbowL, foldSnapshot.elbowL, aposeSnapshot.elbowL, t);
    slerpJoint(handL, foldSnapshot.handL, aposeSnapshot.handL, t);
    slerpJoint(shoulderR, foldSnapshot.shoulderR, aposeSnapshot.shoulderR, t);
    slerpJoint(elbowR, foldSnapshot.elbowR, aposeSnapshot.elbowR, t);
    slerpJoint(handR, foldSnapshot.handR, aposeSnapshot.handR, t);

    slerpJoint(hipL, foldSnapshot.hipL, aposeSnapshot.hipL, t);
    slerpJoint(kneeL, foldSnapshot.kneeL, aposeSnapshot.kneeL, t);
    slerpJoint(ankleL, foldSnapshot.ankleL, aposeSnapshot.ankleL, t);
    slerpJoint(hipR, foldSnapshot.hipR, aposeSnapshot.hipR, t);
    slerpJoint(kneeR, foldSnapshot.kneeR, aposeSnapshot.kneeR, t);
    slerpJoint(ankleR, foldSnapshot.ankleR, aposeSnapshot.ankleR, t);

    if (arcClearance > 0.005) {
      shoulderL.rotation.z += arcClearance * 0.34;
      shoulderR.rotation.z -= arcClearance * 0.34;
    }

    spineUpper.rotation.x += breath * (t < 0.5 ? 0.012 : 0.008);
    neck.rotation.x += breath * 0.006;
  };

  const setGender = (nextGender: Gender) => {
    currentGender = nextGender;
    const isMale = nextGender === Gender.MALE;
    for (const g of maleVariantGroups) g.visible = isMale;
    for (const g of femaleVariantGroups) g.visible = !isMale;
    shoulderL.position.x = isMale ? 0.202 : 0.175;
    shoulderR.position.x = isMale ? -0.202 : -0.175;
    hipL.position.x = isMale ? 0.098 : 0.102;
    hipR.position.x = isMale ? -0.098 : -0.102;
  };

  applyBlendedPose(0, 0);

  return {
    group,
    joints,
    setGender,
    applyBlendedPose,
    dispose: () => {
      for (const g of geometriesToDispose) g.dispose();
      pm.dispose();
    },
  };
}
