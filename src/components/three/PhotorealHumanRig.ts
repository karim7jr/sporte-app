import * as THREE from 'three';
import { Gender } from '../../domain/types';
import { solveTwoBoneLimbIK } from './ikSolver';
import { createPhotorealMaterials } from './photorealMaterials';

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

  const sphereGeo = trackGeo(new THREE.SphereGeometry(1, 22, 18));
  const capsuleGeo = trackGeo(new THREE.CapsuleGeometry(1, 1, 8, 18));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 18));
  const torusGeo = trackGeo(new THREE.TorusGeometry(1, 0.2, 8, 22));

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
  // 1. PELVIS & SHORTS / FULL-BODY COMPRESSION WEAR
  // =========================================================
  {
    const { maleG, femaleG } = createVariantPair(pelvis);

    // Male: Charcoal athletic compression shorts + fold seams
    addPart(maleG, cylGeo, pm.wearSeam, [0, 0.068, 0], [0.156, 0.036, 0.114]);
    addPart(maleG, torusGeo, pm.wear, [0, 0.052, 0], [0.154, 0.112, 0.028], [Math.PI / 2, 0, 0]);
    addPart(maleG, sphereGeo, pm.wear, [0, -0.005, -0.006], [0.16, 0.105, 0.122]);
    for (const side of [-1, 1]) {
      addPart(maleG, sphereGeo, pm.wear, [side * 0.072, -0.024, -0.064], [0.084, 0.092, 0.08], [0.18, 0, 0]);
      addPart(maleG, torusGeo, pm.wear, [side * 0.078, 0.012, 0.054], [0.068, 0.044, 0.026], [1.24, side * -0.25, side * 0.2]);
    }

    // Female: High-waisted sleek full-body charcoal compression wear
    addPart(femaleG, cylGeo, pm.wearSeam, [0, 0.072, 0], [0.132, 0.04, 0.1]);
    addPart(femaleG, sphereGeo, pm.wear, [0, -0.004, -0.006], [0.156, 0.106, 0.122]);
    for (const side of [-1, 1]) {
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.074, -0.022, -0.066], [0.084, 0.094, 0.084], [0.18, 0, 0]);
      addPart(femaleG, torusGeo, pm.wear, [side * 0.076, 0.012, 0.052], [0.064, 0.04, 0.024], [1.24, side * -0.22, side * 0.18]);
    }
  }

  // =========================================================
  // 2. LOWER & UPPER TORSO (Compression Top + Muscular Contour)
  // =========================================================
  {
    const { maleG, femaleG } = createVariantPair(spineLower);

    // Male: Fitted matte charcoal compression top waist
    addPart(maleG, cylGeo, pm.wear, [0, 0.078, 0], [0.138, 0.165, 0.102]);
    addPart(maleG, torusGeo, pm.wearSeam, [0, 0.008, 0], [0.142, 0.102, 0.024], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      addPart(maleG, capsuleGeo, pm.wear, [side * 0.046, 0.085, -0.068], [0.038, 0.07, 0.034]);
    }

    // Female: Slim tapered charcoal full-body compression torso
    addPart(femaleG, cylGeo, pm.wear, [0, 0.08, 0], [0.118, 0.165, 0.092]);
    addPart(femaleG, torusGeo, pm.wearSeam, [0, 0.008, 0], [0.124, 0.092, 0.022], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      addPart(femaleG, capsuleGeo, pm.wear, [side * 0.04, 0.085, -0.06], [0.034, 0.068, 0.03]);
    }
  }

  {
    const { maleG, femaleG } = createVariantPair(spineUpper);

    // Male upper torso (fitted compression top)
    addPart(maleG, sphereGeo, pm.wear, [0, 0.115, 0.002], [0.162, 0.155, 0.118]);
    addPart(maleG, torusGeo, pm.wearSeam, [0, 0.242, 0.008], [0.068, 0.066, 0.024], [Math.PI / 2 + 0.18, 0, 0]);
    for (const side of [-1, 1]) {
      addPart(maleG, sphereGeo, pm.wear, [side * 0.082, 0.142, 0.076], [0.086, 0.064, 0.052], [-0.12, side * 0.2, 0]);
      addPart(maleG, sphereGeo, pm.wear, [side * 0.12, 0.095, -0.058], [0.074, 0.11, 0.054], [0.1, side * -0.22, side * -0.2]);
      addPart(maleG, capsuleGeo, pm.wear, [side * 0.084, 0.236, -0.03], [0.044, 0.068, 0.04], [-0.22, 0, side * 1.1]);
    }

    // Female upper torso (sleek fitted compression top)
    addPart(femaleG, sphereGeo, pm.wear, [0, 0.115, 0.002], [0.142, 0.15, 0.106]);
    addPart(femaleG, torusGeo, pm.wearSeam, [0, 0.24, 0.008], [0.062, 0.06, 0.022], [Math.PI / 2 + 0.2, 0, 0]);
    for (const side of [-1, 1]) {
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.068, 0.138, 0.07], [0.072, 0.062, 0.056], [0.06, side * 0.14, 0]);
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.098, 0.098, -0.05], [0.058, 0.098, 0.046], [0.08, side * -0.2, side * -0.2]);
      addPart(femaleG, capsuleGeo, pm.wear, [side * 0.07, 0.232, -0.024], [0.036, 0.06, 0.034], [-0.2, 0, side * 1.14]);
    }
  }

  // =========================================================
  // 3. NECK & HEAD (Male short crop vs Female neat low bun)
  // =========================================================
  {
    const { maleG, femaleG } = createVariantPair(neck);
    addPart(maleG, capsuleGeo, pm.skin, [0, 0.046, 0], [0.055, 0.052, 0.058]);
    addPart(femaleG, capsuleGeo, pm.skin, [0, 0.046, 0], [0.045, 0.052, 0.047]);
  }

  {
    const { maleG, femaleG } = createVariantPair(head);

    // Male Head
    addPart(maleG, sphereGeo, pm.skin, [0, 0.095, 0.002], [0.088, 0.114, 0.102]);
    addPart(maleG, sphereGeo, pm.skin, [0, 0.038, 0.032], [0.064, 0.048, 0.068]);
    addPart(maleG, sphereGeo, pm.skin, [0, 0.008, 0.072], [0.028, 0.022, 0.024]);
    addPart(maleG, sphereGeo, pm.skin, [0, 0.115, 0.076], [0.058, 0.026, 0.028]);
    addPart(maleG, capsuleGeo, pm.skin, [0, 0.072, 0.095], [0.012, 0.022, 0.016], [-0.22, 0, 0]);
    addPart(maleG, sphereGeo, pm.skin, [0, 0.052, 0.104], [0.014, 0.012, 0.014]);
    addPart(maleG, capsuleGeo, pm.lip, [0, 0.028, 0.094], [0.008, 0.024, 0.01], [0, 0, Math.PI / 2]);
    for (const side of [-1, 1]) {
      addPart(maleG, sphereGeo, pm.skin, [side * 0.091, 0.076, -0.004], [0.014, 0.032, 0.022], [0.08, side * 0.18, 0]);
      addPart(maleG, capsuleGeo, pm.hair, [side * 0.032, 0.102, 0.092], [0.0055, 0.02, 0.006], [0, side * 0.14, Math.PI / 2 - side * 0.08]);
      addPart(maleG, sphereGeo, pm.eyeWhite, [side * 0.031, 0.084, 0.089], [0.012, 0.008, 0.01]);
      addPart(maleG, sphereGeo, pm.eyeDark, [side * 0.031, 0.084, 0.096], [0.0065, 0.0065, 0.005]);
    }
    addPart(maleG, sphereGeo, pm.hair, [0, 0.132, -0.01], [0.09, 0.086, 0.104], [-0.08, 0, 0]);
    addPart(maleG, sphereGeo, pm.hair, [0, 0.172, 0.02], [0.076, 0.044, 0.082], [0.12, 0, 0]);
    addPart(maleG, sphereGeo, pm.hair, [0, 0.094, -0.045], [0.084, 0.068, 0.07]);

    // Female Head + Neat Low Hair Bun
    addPart(femaleG, sphereGeo, pm.skin, [0, 0.095, 0.002], [0.081, 0.106, 0.096]);
    addPart(femaleG, sphereGeo, pm.skin, [0, 0.038, 0.028], [0.054, 0.044, 0.062]);
    addPart(femaleG, sphereGeo, pm.skin, [0, 0.01, 0.066], [0.022, 0.018, 0.02]);
    addPart(femaleG, capsuleGeo, pm.skin, [0, 0.072, 0.089], [0.0095, 0.019, 0.013], [-0.2, 0, 0]);
    addPart(femaleG, sphereGeo, pm.skin, [0, 0.054, 0.097], [0.011, 0.009, 0.011]);
    addPart(femaleG, capsuleGeo, pm.lip, [0, 0.028, 0.088], [0.0085, 0.021, 0.0095], [0, 0, Math.PI / 2]);
    for (const side of [-1, 1]) {
      addPart(femaleG, sphereGeo, pm.skin, [side * 0.084, 0.076, -0.004], [0.013, 0.028, 0.019], [0.08, side * 0.16, 0]);
      addPart(femaleG, capsuleGeo, pm.hair, [side * 0.029, 0.1, 0.085], [0.0042, 0.018, 0.0045], [0, side * 0.12, Math.PI / 2 - side * 0.1]);
      addPart(femaleG, sphereGeo, pm.eyeWhite, [side * 0.029, 0.083, 0.083], [0.0115, 0.008, 0.0095]);
      addPart(femaleG, sphereGeo, pm.eyeDark, [side * 0.029, 0.083, 0.089], [0.0062, 0.0062, 0.0048]);
    }
    addPart(femaleG, sphereGeo, pm.hair, [0, 0.128, -0.012], [0.084, 0.082, 0.098], [-0.08, 0, 0]);
    addPart(femaleG, sphereGeo, pm.hair, [0, 0.092, -0.044], [0.08, 0.066, 0.07]);
    addPart(femaleG, sphereGeo, pm.wearSeam, [0, 0.058, -0.094], [0.028, 0.028, 0.018]); // Hair band
    addPart(femaleG, sphereGeo, pm.hair, [0, 0.054, -0.118], [0.042, 0.044, 0.04]); // Neat low bun
  }

  // =========================================================
  // 4. ARMS & HANDS
  // =========================================================
  for (const isLeft of [true, false]) {
    const side = isLeft ? 1 : -1;
    const sh = isLeft ? shoulderL : shoulderR;
    const el = isLeft ? elbowL : elbowR;
    const ha = isLeft ? handL : handR;

    {
      const { maleG, femaleG } = createVariantPair(sh);
      // Male: Charcoal compression short sleeve + bare muscular upper arm & vein
      addPart(maleG, sphereGeo, pm.wear, [side * 0.014, -0.012, 0.002], [0.064, 0.068, 0.062]);
      addPart(maleG, cylGeo, pm.wear, [0, -0.07, 0], [0.056, 0.085, 0.056]);
      addPart(maleG, torusGeo, pm.wearSeam, [0, -0.11, 0], [0.052, 0.052, 0.016], [Math.PI / 2, 0, 0]);
      addPart(maleG, capsuleGeo, pm.skin, [0, -UPPER_ARM_LEN * 0.65, 0], [0.046, 0.072, 0.048]);
      addPart(maleG, sphereGeo, pm.skin, [0, -UPPER_ARM_LEN * 0.56, 0.024], [0.039, 0.074, 0.036]);
      addVeinCurve(
        maleG,
        [
          [side * 0.014, -0.11, 0.046],
          [side * 0.008, -0.178, 0.048],
          [side * -0.004, -0.242, 0.038],
        ],
        0.0022
      );

      // Female: Sleek full-sleeve charcoal compression top on upper arm
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.008, -0.012, 0.002], [0.05, 0.054, 0.048]);
      addPart(femaleG, capsuleGeo, pm.wear, [0, -UPPER_ARM_LEN * 0.5, 0], [0.04, UPPER_ARM_LEN * 0.36, 0.042]);
    }

    {
      const { maleG, femaleG } = createVariantPair(el);
      // Male: Bare muscular forearm & veins
      addPart(maleG, sphereGeo, pm.skin, [side * 0.006, -0.076, 0.004], [0.046, 0.094, 0.046]);
      addPart(maleG, cylGeo, pm.skin, [0, -FOREARM_LEN * 0.56, 0], [0.035, FOREARM_LEN * 0.48, 0.033]);
      addVeinCurve(
        maleG,
        [
          [side * 0.012, -0.026, 0.034],
          [side * 0.022, -0.096, 0.038],
          [side * 0.012, -0.23, 0.026],
        ],
        0.0021
      );

      // Female: Charcoal compression long sleeve tapering to wrist cuff
      addPart(femaleG, sphereGeo, pm.wear, [0, -0.004, -0.008], [0.03, 0.028, 0.028]);
      addPart(femaleG, cylGeo, pm.wear, [0, -FOREARM_LEN * 0.5, 0], [0.032, FOREARM_LEN * 0.48, 0.031]);
      addPart(femaleG, torusGeo, pm.wearSeam, [0, -FOREARM_LEN * 0.92, 0], [0.026, 0.025, 0.012], [Math.PI / 2, 0, 0]);
    }

    {
      const { maleG, femaleG } = createVariantPair(ha);
      const buildHand = (targetG: THREE.Group, wScale: number) => {
        addPart(targetG, sphereGeo, pm.skin, [0, -0.038, 0.002], [0.024 * wScale, 0.044, 0.034 * wScale]);
        addPart(targetG, capsuleGeo, pm.tendonSkin, [side * -0.006, -0.036, 0.032], [0.01 * wScale, 0.018, 0.01 * wScale], [0.55, 0, side * 0.35]);
        for (let f = 0; f < 4; f++) {
          const fz = -0.018 + f * 0.012;
          addPart(targetG, capsuleGeo, pm.skin, [side * -0.006, -0.088, fz], [0.0072 * wScale, 0.022, 0.0072 * wScale], [0.08, 0, side * -0.28]);
        }
      };
      buildHand(maleG, 1.0);
      buildHand(femaleG, 0.86);
    }
  }

  // =========================================================
  // 5. LEGS & BAREFOOT FEET
  // =========================================================
  for (const isLeft of [true, false]) {
    const side = isLeft ? 1 : -1;
    const hi = isLeft ? hipL : hipR;
    const kn = isLeft ? kneeL : kneeR;
    const an = isLeft ? ankleL : ankleR;

    {
      const { maleG, femaleG } = createVariantPair(hi);
      // Male: Charcoal shorts sleeves + bare quads/VMO/hamstrings + quad vein
      addPart(maleG, cylGeo, pm.wear, [0, -0.105, 0], [0.092, 0.21, 0.09]);
      addPart(maleG, torusGeo, pm.wearSeam, [0, -0.206, 0], [0.075, 0.073, 0.022], [Math.PI / 2, 0, 0]);
      addPart(maleG, capsuleGeo, pm.skin, [0, -0.28, 0], [0.068, 0.13, 0.068]);
      addPart(maleG, sphereGeo, pm.skin, [side * 0.018, -0.27, 0.028], [0.048, 0.105, 0.045]);
      addPart(maleG, sphereGeo, pm.skin, [side * -0.022, -0.345, 0.034], [0.036, 0.056, 0.036]);
      addVeinCurve(
        maleG,
        [
          [side * -0.014, -0.225, 0.058],
          [side * -0.022, -0.285, 0.062],
          [side * -0.016, -0.348, 0.056],
        ],
        0.002
      );

      // Female: Full-length matte charcoal compression leggings
      addPart(femaleG, cylGeo, pm.wear, [0, -0.205, 0], [0.074, 0.39, 0.076]);
      addPart(femaleG, sphereGeo, pm.wear, [side * 0.012, -0.18, 0.024], [0.046, 0.115, 0.046]);
      addPart(femaleG, torusGeo, pm.wear, [0, -0.378, 0], [0.052, 0.052, 0.015], [Math.PI / 2 + 0.08, 0, 0]);
    }

    {
      const { maleG, femaleG } = createVariantPair(kn);
      // Male: Bare calves, patella, Achilles tendon & vein
      addPart(maleG, sphereGeo, pm.tendonSkin, [0, 0.002, 0.036], [0.042, 0.044, 0.036]);
      addPart(maleG, cylGeo, pm.skin, [0, -SHIN_LEN * 0.52, 0], [0.046, SHIN_LEN * 0.45, 0.048]);
      addPart(maleG, sphereGeo, pm.skin, [side * -0.018, -0.128, -0.028], [0.038, 0.078, 0.042]);
      addPart(maleG, sphereGeo, pm.skin, [side * 0.022, -0.142, -0.026], [0.035, 0.074, 0.04]);
      addPart(maleG, capsuleGeo, pm.tendonSkin, [0, -0.288, -0.036], [0.017, 0.088, 0.018]);

      // Female: Matte charcoal compression leggings tapering to ankle cuff
      addPart(femaleG, sphereGeo, pm.wear, [0, 0.002, 0.008], [0.042, 0.044, 0.042]);
      addPart(femaleG, cylGeo, pm.wear, [0, -SHIN_LEN * 0.49, 0], [0.04, SHIN_LEN * 0.44, 0.042]);
      addPart(femaleG, torusGeo, pm.wearSeam, [0, -SHIN_LEN * 0.92, 0], [0.034, 0.034, 0.012], [Math.PI / 2, 0, 0]);
    }

    {
      const { maleG, femaleG } = createVariantPair(an);
      const buildFoot = (targetG: THREE.Group, wf: number) => {
        addPart(targetG, cylGeo, pm.skin, [0, 0.004, 0], [0.032 * wf, 0.04, 0.033 * wf]);
        addPart(targetG, sphereGeo, pm.tendonSkin, [side * 0.022 * wf, -0.008, 0], [0.016, 0.018, 0.018]);
        addPart(targetG, sphereGeo, pm.tendonSkin, [side * -0.024 * wf, -0.005, 0], [0.016, 0.018, 0.018]);
        addPart(targetG, sphereGeo, pm.skin, [0, -0.038, -0.018], [0.034 * wf, 0.032, 0.042]);
        addPart(targetG, capsuleGeo, pm.skin, [0, -0.044, 0.056], [0.035 * wf, 0.062, 0.024], [Math.PI / 2, 0, 0]);
        for (let t = 0; t < 5; t++) {
          const tx = side * (-0.024 + t * 0.012) * wf;
          const tScale = (t === 0 ? 0.011 : 0.0072) * wf;
          const tLen = t === 0 ? 0.024 : 0.019 - t * 0.0015;
          addPart(targetG, capsuleGeo, pm.skin, [tx, -0.05, 0.132], [tScale, tLen, tScale * 0.88], [Math.PI / 2, 0, 0]);
        }
      };
      buildFoot(maleG, 1.0);
      buildFoot(femaleG, 0.88);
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
    _vPos.y += arcClearance * 0.08;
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
