import * as THREE from 'three';
import type { Exercise } from '../../domain/types';
import type { ExerciseHumanoidRig } from './ExerciseHumanoidRig';
import { solveTwoBoneLimbIK } from './ikSolver';

export type MovementPhase = 'eccentric' | 'concentric' | 'hold' | 'isometric';

export type CameraPresetId = 'isometric' | 'side' | 'front';

export interface CameraPresetConfig {
  position: [number, number, number];
  target: [number, number, number];
}

export interface ExercisePoseResult {
  phase: MovementPhase;
  repProgress: number;
  contraction: number;
  cycleDurationSec: number;
}

const UPPER_ARM_LEN = 0.27;
const FOREARM_LEN = 0.297;
const THIGH_LEN = 0.41;
const SHIN_LEN = 0.405;

// Pre-allocated scratch vectors/matrices (zero GC allocations during RAF)
const _handL = new THREE.Vector3();
const _handR = new THREE.Vector3();
const _poleL = new THREE.Vector3();
const _poleR = new THREE.Vector3();
const _footL = new THREE.Vector3();
const _footR = new THREE.Vector3();
const _kneePoleL = new THREE.Vector3();
const _kneePoleR = new THREE.Vector3();

const _matAnkleInv = new THREE.Matrix4();
const _quatDesiredFoot = new THREE.Quaternion();
const _quatKnee = new THREE.Quaternion();
const _eulerFoot = new THREE.Euler(0, 0, 0, 'YXZ');
const _quatReachL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.55, 0, 0.18));
const _quatReachR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.55, 0, -0.18));

function easeInOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function repCurve(tNorm: number): { val: number; phase: MovementPhase } {
  const t = ((tNorm % 1) + 1) % 1;
  if (t < 0.42) return { val: easeInOut(t / 0.42), phase: 'eccentric' };
  if (t < 0.54) return { val: 1, phase: 'hold' };
  if (t < 0.92) return { val: 1 - easeInOut((t - 0.54) / 0.38), phase: 'concentric' };
  return { val: 0, phase: 'hold' };
}

function peakCurve(tNorm: number): { val: number; phase: MovementPhase } {
  const t = ((tNorm % 1) + 1) % 1;
  if (t < 0.4) return { val: easeInOut(t / 0.4), phase: 'concentric' };
  if (t < 0.52) return { val: 1, phase: 'hold' };
  if (t < 0.92) return { val: 1 - easeInOut((t - 0.52) / 0.4), phase: 'eccentric' };
  return { val: 0, phase: 'hold' };
}

function poseArmIK(
  rig: ExerciseHumanoidRig,
  side: 'L' | 'R',
  targetRig: THREE.Vector3,
  poleDirRig: THREE.Vector3
) {
  const j = rig.joints;
  solveTwoBoneLimbIK({
    rigRoot: rig.group,
    upperJoint: side === 'L' ? j.shoulderL : j.shoulderR,
    lowerJoint: side === 'L' ? j.elbowL : j.elbowR,
    endTargetRig: targetRig,
    poleDirRig,
    upperLen: UPPER_ARM_LEN,
    lowerLen: FOREARM_LEN,
    mode: 'arm',
  });
}

function poseLegIK(
  rig: ExerciseHumanoidRig,
  side: 'L' | 'R',
  ankleTargetRig: THREE.Vector3,
  kneePoleDirRig: THREE.Vector3,
  keepFlatOnFloor = true
) {
  const j = rig.joints;
  const knee = side === 'L' ? j.kneeL : j.kneeR;
  const ankle = side === 'L' ? j.ankleL : j.ankleR;

  solveTwoBoneLimbIK({
    rigRoot: rig.group,
    upperJoint: side === 'L' ? j.hipL : j.hipR,
    lowerJoint: knee,
    endTargetRig: ankleTargetRig,
    poleDirRig: kneePoleDirRig,
    upperLen: THIGH_LEN,
    lowerLen: SHIN_LEN,
    mode: 'leg',
  });

  if (keepFlatOnFloor) {
    rig.group.updateMatrixWorld(true);
    _matAnkleInv.copy(rig.group.matrixWorld).invert().multiply(knee.matrixWorld);
    _quatKnee.setFromRotationMatrix(_matAnkleInv);
    _eulerFoot.set(0, 0, 0, 'YXZ');
    _quatDesiredFoot.setFromEuler(_eulerFoot);
    // ankle world quat (relative to rig) = _quatKnee * ankle.quaternion = identity => ankle.quaternion = inverse(_quatKnee)
    ankle.quaternion.copy(_quatKnee).invert().multiply(_quatDesiredFoot);
  }
}

export function getRecommendedCameraPresets(exercise: Exercise): {
  defaultPreset: CameraPresetId;
  presets: Record<CameraPresetId, CameraPresetConfig>;
} {
  const id = exercise.id;
  const floorHorizontal =
    id === 'bench_press' ||
    id === 'flat_db_press' ||
    id === 'decline_barbell_press' ||
    id === 'skull_crusher' ||
    id === 'seated_cable_row' ||
    id === 'single_arm_db_row' ||
    id === 'cable_crunch' ||
    id === 'home_pushups' ||
    id === 'home_incline_pushups' ||
    id === 'home_diamond_pushup' ||
    id === 'home_pike_pushup' ||
    id === 'home_plank' ||
    id === 'home_side_plank' ||
    id === 'home_mountain_climbers' ||
    id === 'home_burpees' ||
    id === 'home_superman' ||
    id === 'home_prone_ytw' ||
    id === 'home_glute_bridge' ||
    id === 'home_bicycle_crunch' ||
    id === 'home_tricep_dips_chair' ||
    id === 'rehab_bird_dog' ||
    id === 'rehab_dead_bug' ||
    id === 'lying_leg_curl' ||
    id === 'inverted_row' ||
    id === 'ab_wheel_rollout' ||
    id === 'russian_twist' ||
    id === 'seated_forward_fold';

  const centerY = id === 'seated_forward_fold' ? 0.36 : floorHorizontal ? 0.5 : 0.96;
  const defaultPreset: CameraPresetId =
    id === 'seated_forward_fold' ? 'side' : 'isometric';

  return {
    defaultPreset,
    presets: {
      isometric: {
        position:
          id === 'seated_forward_fold'
            ? [1.85, 0.98, 1.55]
            : floorHorizontal
              ? [2.15, 1.35, 1.9]
              : [1.98, 1.45, 2.25],
        target: [0, centerY, id === 'seated_forward_fold' ? 0.14 : 0],
      },
      side: {
        position:
          id === 'seated_forward_fold'
            ? [2.25, 0.72, 0.14]
            : floorHorizontal
              ? [2.6, 0.95, 0.08]
              : [2.55, 1.15, 0.05],
        target: [0, centerY, id === 'seated_forward_fold' ? 0.14 : 0],
      },
      front: {
        position:
          id === 'seated_forward_fold'
            ? [0.05, 1.05, 2.2]
            : floorHorizontal
              ? [0.05, 1.4, 2.55]
              : [0.05, 1.24, 2.65],
        target: [0, centerY, id === 'seated_forward_fold' ? 0.14 : 0],
      },
    },
  };
}

export function getExerciseCycleDuration(exercise: Exercise): number {
  const id = exercise.id;
  if (id === 'seated_forward_fold') return 4.4;
  if (id === 'home_plank' || id === 'home_side_plank' || id === 'rehab_wall_sit') return 3.6;
  if (id === 'home_jumping_jacks') return 1.3;
  if (id === 'home_burpees') return 3.0;
  if (id === 'home_mountain_climbers' || id === 'rehab_step_march') return 1.6;
  if (id === 'home_bicycle_crunch') return 2.2;
  if (id === 'rehab_bird_dog' || id === 'rehab_dead_bug' || id === 'russian_twist') {
    return 3.4;
  }
  if (id === 'home_reverse_lunge' || id === 'hammer_curl') return 3.2;
  return 2.6;
}

export function applyExercisePose(
  rig: ExerciseHumanoidRig,
  exercise: Exercise,
  elapsedTimeSec: number
): ExercisePoseResult {
  const duration = getExerciseCycleDuration(exercise);
  const tNorm = (elapsedTimeSec / duration) % 1;
  const j = rig.joints;
  const id = exercise.id;

  rig.resetPose();

  let phase: MovementPhase = 'concentric';
  let contraction = 0.5;

  // =========================================================================
  // CHEST
  // =========================================================================
  if (id === 'bench_press' || id === 'flat_db_press' || id === 'decline_barbell_press') {
    const isDb = id === 'flat_db_press';
    const isDecline = id === 'decline_barbell_press';
    rig.setEquipmentMode(
      [isDecline ? 'decline_bench' : 'flat_bench', isDb ? 'dumbbells' : 'barbell'],
      { benchZ: 0.04 }
    );
    const { val, phase: p } = repCurve(tNorm); // 0 = top lockout, 1 = chest touch
    phase = p;
    contraction = 1 - val;

    j.pelvis.position.set(0, isDecline ? 0.5 : 0.53, isDecline ? 0.22 : 0.24);
    j.pelvis.rotation.x = -Math.PI / 2 - (isDecline ? 0.28 : 0);

    poseLegIK(rig, 'L', _footL.set(0.18, 0.07, 0.68), _kneePoleL.set(0.1, 0.4, 0.9));
    poseLegIK(rig, 'R', _footR.set(-0.18, 0.07, 0.68), _kneePoleR.set(-0.1, 0.4, 0.9));

    const gripX = isDb ? 0.26 + val * 0.08 : 0.3;
    const handY = (isDecline ? 0.56 : 0.67) + (1 - val) * (isDecline ? 0.36 : 0.41);
    const handZ = isDecline ? -0.18 : -0.25;
    // Elbows tucked ~45° toward hips (+Z is toward hips when supine head-at--Z)
    poseArmIK(rig, 'L', _handL.set(gripX, handY, handZ), _poleL.set(0.75, -0.55, 0.45));
    poseArmIK(rig, 'R', _handR.set(-gripX, handY, handZ), _poleR.set(-0.75, -0.55, 0.45));
    if (!isDb) rig.snapBarToHands('barbell');
  } else if (id === 'incline_db_press') {
    rig.setEquipmentMode(['incline_bench', 'dumbbells'], { benchZ: 0.08 });
    const { val, phase: p } = peakCurve(tNorm); // 0 = stretched, 1 = lockout
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.51, 0.24);
    j.pelvis.rotation.x = -0.92;

    poseLegIK(rig, 'L', _footL.set(0.17, 0.07, 0.68), _kneePoleL.set(0.1, 0.4, 0.9));
    poseLegIK(rig, 'R', _footR.set(-0.17, 0.07, 0.68), _kneePoleR.set(-0.1, 0.4, 0.9));

    const gripX = 0.31 - val * 0.1;
    const handY = 0.93 + val * 0.42;
    const handZ = -0.04 + val * 0.02;
    poseArmIK(rig, 'L', _handL.set(gripX, handY, handZ), _poleL.set(0.75, -0.45, 0.4));
    poseArmIK(rig, 'R', _handR.set(-gripX, handY, handZ), _poleR.set(-0.75, -0.45, 0.4));
  } else if (id === 'cable_chest_fly') {
    rig.setEquipmentMode(['cable_mid'], {
      pulleyY: 1.24,
      pulleyZ: -0.78,
      pulleySpreadX: 0.74,
    });
    const { val, phase: p } = peakCurve(tNorm); // 0 = open wide, 1 = squeezed together
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.89, 0.12);
    j.spineLower.rotation.x = 0.16;
    poseLegIK(rig, 'L', _footL.set(0.15, 0.07, 0.32), _kneePoleL.set(0.1, 0.25, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.15, 0.07, -0.1), _kneePoleR.set(-0.1, 0.25, 0.95));

    const angle = (1 - val) * 1.12;
    const radius = 0.48;
    const handX = 0.07 + Math.sin(angle) * radius;
    const handZ = 0.24 + Math.cos(angle) * radius * 0.78;
    const handY = 1.21;
    poseArmIK(rig, 'L', _handL.set(handX, handY, handZ), _poleL.set(0.85, -0.22, -0.35));
    poseArmIK(rig, 'R', _handR.set(-handX, handY, handZ), _poleR.set(-0.85, -0.22, -0.35));
    rig.updateCableStrands(false);
  } else if (id === 'pec_deck_fly') {
    rig.setEquipmentMode(['machine_seat']);
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.52, 0.02);
    poseLegIK(rig, 'L', _footL.set(0.15, 0.07, 0.42), _kneePoleL.set(0.1, 0.3, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.15, 0.07, 0.42), _kneePoleR.set(-0.1, 0.3, 0.95));

    const angle = (1 - val) * 1.05;
    const handX = 0.08 + Math.sin(angle) * 0.42;
    const handZ = 0.2 + Math.cos(angle) * 0.38;
    poseArmIK(rig, 'L', _handL.set(handX, 1.15, handZ), _poleL.set(0.85, -0.22, -0.35));
    poseArmIK(rig, 'R', _handR.set(-handX, 1.15, handZ), _poleR.set(-0.85, -0.22, -0.35));
  } else if (id === 'chest_dip') {
    rig.setEquipmentMode(['dip_bars']);
    const { val, phase: p } = repCurve(tNorm); // 0 = top lockout, 1 = bottom parallel
    phase = p;
    contraction = 1 - val;

    // Hands stay locked onto dip rails at (±0.29, 1.18, 0.05); body elevated above rails
    j.pelvis.position.set(0, 1.24 - val * 0.24, -0.02);
    j.spineLower.rotation.x = 0.2;
    j.hipL.rotation.x = 0.14;
    j.hipR.rotation.x = 0.14;
    j.kneeL.rotation.x = 1.05;
    j.kneeR.rotation.x = 1.05;

    poseArmIK(rig, 'L', _handL.set(0.29, 1.18, 0.05), _poleL.set(0.35, 0.2, -0.9));
    poseArmIK(rig, 'R', _handR.set(-0.29, 1.18, 0.05), _poleR.set(-0.35, 0.2, -0.9));
  } else if (
    id === 'home_pushups' ||
    id === 'home_incline_pushups' ||
    id === 'home_diamond_pushup'
  ) {
    const isDecline = id === 'home_incline_pushups';
    const isDiamond = id === 'home_diamond_pushup';
    rig.setEquipmentMode(isDecline ? ['mat', 'step_box'] : ['mat'], {
      stepBoxZ: -0.82,
    });
    const { val, phase: p } = repCurve(tNorm); // 0 = plank top, 1 = bottom near floor
    phase = p;
    contraction = 1 - val;

    // Rigid straight-body plank pivoted around the planted ankles:
    // hip sits at local -0.025 below pelvis; dHip = 0.812 keeps hip->ankle constant (<= 0.815 leg len)
    // so legs stay athletically straight with zero knee sag throughout the rep.
    const ankleZ = -0.82;
    const footY = isDecline ? 0.487 : 0.167;
    const dPelvis = 0.837;
    const dShoulder = 0.467; // pelvis->spineLower(0.065) + spineUpper(0.19) + shoulder(0.212)

    const pitchTop = isDecline ? 0.052 : 0.305;
    const pitchBot = isDecline ? -0.088 : 0.162;
    const pitch = pitchTop + (pitchBot - pitchTop) * val;

    const pelvisY = footY + dPelvis * Math.sin(pitch);
    const pelvisZ = ankleZ + dPelvis * Math.cos(pitch);
    j.pelvis.position.set(0, pelvisY, pelvisZ);
    j.pelvis.rotation.x = Math.PI / 2 - pitch;
    // Slight neutral cervical extension so head looks calmly toward the floor ahead of hands
    j.neck.rotation.x = -0.32;
    j.head.rotation.x = -0.18;

    poseLegIK(
      rig,
      'L',
      _footL.set(0.105, footY, ankleZ),
      _kneePoleL.set(0.06, 0.9, -0.25),
      false
    );
    poseLegIK(
      rig,
      'R',
      _footR.set(-0.105, footY, ankleZ),
      _kneePoleR.set(-0.06, 0.9, -0.25),
      false
    );

    // Orient feet onto the balls/toes (dorsiflexed so heels stay elevated above toes)
    rig.group.updateMatrixWorld(true);
    _eulerFoot.set(1.18, 0, 0, 'YXZ');
    _quatDesiredFoot.setFromEuler(_eulerFoot);
    _matAnkleInv.copy(rig.group.matrixWorld).invert().multiply(j.kneeL.matrixWorld);
    _quatKnee.setFromRotationMatrix(_matAnkleInv);
    j.ankleL.quaternion.copy(_quatKnee).invert().multiply(_quatDesiredFoot);
    _matAnkleInv.copy(rig.group.matrixWorld).invert().multiply(j.kneeR.matrixWorld);
    _quatKnee.setFromRotationMatrix(_matAnkleInv);
    j.ankleR.quaternion.copy(_quatKnee).invert().multiply(_quatDesiredFoot);

    // Lock hands under top shoulder line; as the torso lowers along the plank arc it drifts
    // slightly forward (+Z), placing elbows naturally ~45° tucked back & out at the bottom.
    const shTopZ = ankleZ + (dPelvis + dShoulder) * Math.cos(pitchTop);
    const spread = isDiamond ? 0.09 : 0.255;
    const handY = 0.016;
    const handZ = shTopZ - (isDiamond ? 0.045 : 0.03);
    poseArmIK(rig, 'L', _handL.set(spread, handY, handZ), _poleL.set(0.7, 0.25, -0.66));
    poseArmIK(rig, 'R', _handR.set(-spread, handY, handZ), _poleR.set(-0.7, 0.25, -0.66));

    // Plant palms flat on the mat with fingers pointing forward (+Z)
    rig.group.updateMatrixWorld(true);
    _eulerFoot.set(-Math.PI / 2, 0, 0, 'YXZ');
    _quatDesiredFoot.setFromEuler(_eulerFoot);
    _matAnkleInv.copy(rig.group.matrixWorld).invert().multiply(j.elbowL.matrixWorld);
    _quatKnee.setFromRotationMatrix(_matAnkleInv);
    j.handL.quaternion.copy(_quatKnee).invert().multiply(_quatDesiredFoot);
    _matAnkleInv.copy(rig.group.matrixWorld).invert().multiply(j.elbowR.matrixWorld);
    _quatKnee.setFromRotationMatrix(_matAnkleInv);
    j.handR.quaternion.copy(_quatKnee).invert().multiply(_quatDesiredFoot);
  } else if (id === 'rehab_wall_pushup') {
    rig.setEquipmentMode(['wall'], { wallZ: 0.56 });
    const { val, phase: p } = repCurve(tNorm);
    phase = p;
    contraction = 1 - val;

    const lean = 0.18 + val * 0.24;
    j.pelvis.position.set(0, 0.89, -0.04);
    j.pelvis.rotation.x = lean;
    poseLegIK(rig, 'L', _footL.set(0.13, 0.07, -0.14), _kneePoleL.set(0.08, 0.2, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.13, 0.07, -0.14), _kneePoleR.set(-0.08, 0.2, 0.95));

    // Palms stay planted flush against wall front face (z = 0.52)
    poseArmIK(rig, 'L', _handL.set(0.24, 1.24, 0.51), _poleL.set(0.55, -0.65, -0.5));
    poseArmIK(rig, 'R', _handR.set(-0.24, 1.24, 0.51), _poleR.set(-0.55, -0.65, -0.5));
  }

  // =========================================================================
  // BACK
  // =========================================================================
  else if (id === 'barbell_row' || id === 't_bar_row') {
    const isMachine = id === 't_bar_row';
    rig.setEquipmentMode(isMachine ? ['incline_bench', 'barbell'] : ['barbell'], {
      benchZ: 0.14,
    });
    const { val, phase: p } = peakCurve(tNorm); // 0 = hang, 1 = pulled to lower ribs
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.84, -0.1);
    j.spineLower.rotation.x = 0.68;
    j.spineUpper.rotation.x = 0.22;

    poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.04), _kneePoleL.set(0.1, 0.25, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, 0.04), _kneePoleR.set(-0.1, 0.25, 0.95));

    const handY = 0.66 + val * 0.28;
    const handZ = 0.3 - val * 0.14;
    poseArmIK(rig, 'L', _handL.set(0.28, handY, handZ), _poleL.set(0.35, 0.85, -0.4));
    poseArmIK(rig, 'R', _handR.set(-0.28, handY, handZ), _poleR.set(-0.35, 0.85, -0.4));
    rig.snapBarToHands('barbell');
  } else if (id === 'single_arm_db_row') {
    rig.setEquipmentMode(['flat_bench', 'single_dumbbell_right'], { benchZ: -0.02 });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0.06, 0.88, -0.2);
    j.spineLower.rotation.x = 1.18;
    j.spineUpper.rotation.x = 0.22;

    // Left knee braced squarely on bench pad (top y = 0.463); shin extends flat along pad
    j.hipL.rotation.set(-0.1, 0, 0);
    j.kneeL.rotation.set(1.54, 0, 0);
    j.ankleL.rotation.set(-0.2, 0, 0);
    // Right foot planted firmly flat on floor beside bench
    poseLegIK(rig, 'R', _footR.set(-0.26, 0.07, -0.22), _kneePoleR.set(-0.15, 0.2, 0.95));

    // Left hand braced on front of bench; right hand rows dumbbell straight up to ribs
    poseArmIK(rig, 'L', _handL.set(0.1, 0.48, 0.34), _poleL.set(0.25, 0.65, -0.6));
    poseArmIK(
      rig,
      'R',
      _handR.set(-0.26, 0.38 + val * 0.42, 0.2 - val * 0.08),
      _poleR.set(-0.32, 0.85, -0.4)
    );
  } else if (id === 'lat_pulldown') {
    rig.setEquipmentMode(['machine_seat', 'cable_high'], {
      pulleyY: 2.16,
      pulleyZ: 0.2,
      showCableHandles: true,
    });
    const { val, phase: p } = peakCurve(tNorm); // 0 = arms up, 1 = bar at upper chest
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.52, 0.02);
    j.spineLower.rotation.x = -0.14;
    poseLegIK(rig, 'L', _footL.set(0.15, 0.07, 0.42), _kneePoleL.set(0.1, 0.3, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.15, 0.07, 0.42), _kneePoleR.set(-0.1, 0.3, 0.95));

    const barY = 1.54 - val * 0.38;
    const barZ = 0.14;
    poseArmIK(rig, 'L', _handL.set(0.36, barY, barZ), _poleL.set(0.65, -0.75, 0.05));
    poseArmIK(rig, 'R', _handR.set(-0.36, barY, barZ), _poleR.set(-0.65, -0.75, 0.05));
    rig.snapBarToHands('cable_bar');
    rig.updateCableStrands(true);
  } else if (id === 'seated_cable_row') {
    rig.setEquipmentMode(['mat', 'cable_mid'], {
      pulleyY: 0.62,
      pulleyZ: 1.08,
      showCableHandles: true,
    });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.14, -0.35);
    j.spineLower.rotation.x = 0.16 - val * 0.2;
    poseLegIK(rig, 'L', _footL.set(0.13, 0.14, 0.52), _kneePoleL.set(0.05, 0.95, 0.15), false);
    poseLegIK(rig, 'R', _footR.set(-0.13, 0.14, 0.52), _kneePoleR.set(-0.05, 0.95, 0.15), false);

    const handZ = 0.22 - val * 0.34;
    poseArmIK(rig, 'L', _handL.set(0.16, 0.42, handZ), _poleL.set(0.3, -0.2, -0.9));
    poseArmIK(rig, 'R', _handR.set(-0.16, 0.42, handZ), _poleR.set(-0.3, -0.2, -0.9));
    rig.snapBarToHands('cable_bar');
    rig.updateCableStrands(true);
  } else if (id === 'straight_arm_pulldown') {
    rig.setEquipmentMode(['cable_high'], {
      pulleyY: 2.08,
      pulleyZ: 0.88,
      showCableHandles: true,
    });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.87, -0.14);
    j.spineLower.rotation.x = 0.24;
    poseLegIK(rig, 'L', _footL.set(0.14, 0.07, -0.06), _kneePoleL.set(0.08, 0.25, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, -0.06), _kneePoleR.set(-0.08, 0.25, 0.95));

    const sweep = -0.3 + val * 1.48;
    const handY = 1.38 - Math.sin(sweep) * 0.48;
    const handZ = 0.18 + Math.cos(sweep) * 0.42;
    poseArmIK(rig, 'L', _handL.set(0.2, handY, handZ), _poleL.set(0.18, 0.55, -0.82));
    poseArmIK(rig, 'R', _handR.set(-0.2, handY, handZ), _poleR.set(-0.18, 0.55, -0.82));
    rig.snapBarToHands('cable_bar');
    rig.updateCableStrands(true);
  } else if (id === 'pull_ups') {
    rig.setEquipmentMode(['pullup_bar']);
    const { val, phase: p } = peakCurve(tNorm); // 0 = dead hang, 1 = chin over bar
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 1.24 + val * 0.44, 0.02);
    j.kneeL.rotation.x = 0.48;
    j.kneeR.rotation.x = 0.48;

    poseArmIK(rig, 'L', _handL.set(0.32, 2.25, 0.02), _poleL.set(0.6, -0.75, 0.28));
    poseArmIK(rig, 'R', _handR.set(-0.32, 2.25, 0.02), _poleR.set(-0.6, -0.75, 0.28));
  } else if (id === 'inverted_row') {
    rig.setEquipmentMode(['mat', 'low_bar'], { lowBarY: 0.96 });
    const { val, phase: p } = peakCurve(tNorm); // 0 = arms straight below bar, 1 = chest at bar
    phase = p;
    contraction = val;

    // Heels grounded at (±0.12, 0.07, 0.80), body supine beneath low bar at (0, 0.96, -0.06)
    const pitch = 0.22 + val * 0.34;
    j.pelvis.position.set(0, 0.3 + val * 0.24, 0.28);
    j.pelvis.rotation.x = -Math.PI / 2 + pitch;

    poseLegIK(rig, 'L', _footL.set(0.12, 0.07, 0.8), _kneePoleL.set(0.08, 0.95, 0.15), false);
    poseLegIK(rig, 'R', _footR.set(-0.12, 0.07, 0.8), _kneePoleR.set(-0.08, 0.95, 0.15), false);

    poseArmIK(rig, 'L', _handL.set(0.28, 0.95, -0.06), _poleL.set(0.55, -0.7, 0.45));
    poseArmIK(rig, 'R', _handR.set(-0.28, 0.95, -0.06), _poleR.set(-0.55, -0.7, 0.45));
  } else if (id === 'home_superman' || id === 'home_prone_ytw') {
    rig.setEquipmentMode(['mat']);
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.11, 0);
    j.pelvis.rotation.x = Math.PI / 2;
    j.spineLower.rotation.x = -val * 0.22;
    j.spineUpper.rotation.x = -val * 0.2;
    j.hipL.rotation.x = val * 0.24;
    j.hipR.rotation.x = val * 0.24;

    if (id === 'home_prone_ytw') {
      // Switch Y -> T -> W cleanly at the bottom of each rep when val === 0 (zero snap!)
      const letterIdx = Math.floor(elapsedTimeSec / duration) % 3;
      const handY = 0.09 + val * 0.24;
      const baseX = 0.38;
      const baseZ = 0.72;
      const tgtX = letterIdx === 0 ? 0.36 : letterIdx === 1 ? 0.68 : 0.42;
      const tgtZ = letterIdx === 0 ? 0.9 : letterIdx === 1 ? 0.46 : 0.62;
      const handX = baseX + (tgtX - baseX) * val;
      const handZ = baseZ + (tgtZ - baseZ) * val;
      poseArmIK(rig, 'L', _handL.set(handX, handY, handZ), _poleL.set(0.42, 0.88, -0.22));
      poseArmIK(rig, 'R', _handR.set(-handX, handY, handZ), _poleR.set(-0.42, 0.88, -0.22));
    } else {
      const handY = 0.08 + val * 0.26;
      poseArmIK(rig, 'L', _handL.set(0.24, handY, 0.95), _poleL.set(0.25, 0.9, -0.2));
      poseArmIK(rig, 'R', _handR.set(-0.24, handY, 0.95), _poleR.set(-0.25, 0.9, -0.2));
    }
  }

  // =========================================================================
  // LEGS
  // =========================================================================
  else if (id === 'back_squat' || id === 'home_air_squat') {
    const isBar = id === 'back_squat';
    rig.setEquipmentMode(isBar ? ['barbell'] : ['none']);
    const { val, phase: p } = repCurve(tNorm); // 0 = standing, 1 = parallel bottom
    phase = p;
    contraction = 0.25 + val * 0.75;

    j.pelvis.position.set(0, 0.91 - val * 0.36, -val * 0.14);
    j.spineLower.rotation.x = val * 0.36;
    j.spineUpper.rotation.x = val * 0.14;

    poseLegIK(rig, 'L', _footL.set(0.16, 0.07, 0.04), _kneePoleL.set(0.28, 0.35, 0.88));
    poseLegIK(rig, 'R', _footR.set(-0.16, 0.07, 0.04), _kneePoleR.set(-0.28, 0.35, 0.88));

    if (isBar) {
      rig.group.updateMatrixWorld(true);
      _handL.set(0, 0.24, -0.09);
      j.spineUpper.localToWorld(_handL);
      rig.group.worldToLocal(_handL);
      const barY = _handL.y;
      const barZ = _handL.z;
      poseArmIK(rig, 'L', _handL.set(0.36, barY, barZ), _poleL.set(0.45, -0.8, -0.45));
      poseArmIK(rig, 'R', _handR.set(-0.36, barY, barZ), _poleR.set(-0.45, -0.8, -0.45));
      rig.equipment.barbellGroup.position.set(0, barY, barZ);
      rig.equipment.barbellGroup.rotation.set(0, 0, 0);
    } else {
      poseArmIK(
        rig,
        'L',
        _handL.set(0.22, 0.82 + val * 0.32, 0.15 + val * 0.34),
        _poleL.set(0.3, -0.8, -0.5)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.22, 0.82 + val * 0.32, 0.15 + val * 0.34),
        _poleR.set(-0.3, -0.8, -0.5)
      );
    }
  } else if (id === 'romanian_deadlift') {
    rig.setEquipmentMode(['barbell']);
    const { val, phase: p } = repCurve(tNorm); // 0 = tall, 1 = hinged at shins
    phase = p;
    contraction = 0.35 + val * 0.65;

    j.pelvis.position.set(0, 0.91 - val * 0.07, -val * 0.16);
    j.spineLower.rotation.x = val * 0.78;
    j.spineUpper.rotation.x = val * 0.18;

    poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.04), _kneePoleL.set(0.1, 0.25, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, 0.04), _kneePoleR.set(-0.1, 0.25, 0.95));

    // Bar glides vertically right along front of thighs/shins
    const handY = 0.78 - val * 0.38;
    const handZ = 0.15 + val * 0.04;
    poseArmIK(rig, 'L', _handL.set(0.26, handY, handZ), _poleL.set(0.25, 0.2, -0.9));
    poseArmIK(rig, 'R', _handR.set(-0.26, handY, handZ), _poleR.set(-0.25, 0.2, -0.9));
    rig.snapBarToHands('barbell');
  } else if (id === 'home_reverse_lunge' || id === 'bulgarian_split_squat') {
    const isBulgarian = id === 'bulgarian_split_squat';
    rig.setEquipmentMode(isBulgarian ? ['step_box', 'dumbbells'] : ['none'], {
      stepBoxZ: -0.66,
    });
    const { val, phase: p } = repCurve(tNorm);
    phase = p;
    contraction = 0.3 + val * 0.7;

    const sideToggle = isBulgarian ? 1 : Math.floor(elapsedTimeSec / duration) % 2 === 0 ? 1 : -1;
    j.pelvis.position.set(0, 0.89 - val * 0.28, 0.02);
    j.spineLower.rotation.x = val * 0.14;

    if (isBulgarian) {
      poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.34), _kneePoleL.set(0.1, 0.35, 0.95));
      poseLegIK(
        rig,
        'R',
        _footR.set(-0.14, 0.4, -0.6),
        _kneePoleR.set(-0.1, -0.45, 0.88),
        false
      );
    } else {
      // Scale split offsets by val so both feet meet neutrally at val=0 when sideToggle alternates
      const frontY = 0.068 + val * 0.002;
      const frontZ = 0.02 + val * 0.32;
      const backY = 0.068 + val * 0.012;
      const backZ = 0.02 - val * 0.54;
      const frontPoleY = 0.15 + val * 0.2;
      const backPoleY = 0.15 - val * 0.6;
      if (sideToggle === 1) {
        poseLegIK(rig, 'L', _footL.set(0.14, frontY, frontZ), _kneePoleL.set(0.1, frontPoleY, 0.95));
        poseLegIK(rig, 'R', _footR.set(-0.14, backY, backZ), _kneePoleR.set(-0.1, backPoleY, 0.9), true);
      } else {
        poseLegIK(rig, 'R', _footR.set(-0.14, frontY, frontZ), _kneePoleR.set(-0.1, frontPoleY, 0.95));
        poseLegIK(rig, 'L', _footL.set(0.14, backY, backZ), _kneePoleL.set(0.1, backPoleY, 0.9), true);
      }
    }

    if (isBulgarian) {
      poseArmIK(rig, 'L', _handL.set(0.24, 0.84 - val * 0.26, 0.04), _poleL.set(0.25, -0.5, -0.7));
      poseArmIK(rig, 'R', _handR.set(-0.24, 0.84 - val * 0.26, 0.04), _poleR.set(-0.25, -0.5, -0.7));
    } else {
      poseArmIK(rig, 'L', _handL.set(0.18, 0.92 - val * 0.2, 0.24), _poleL.set(0.2, -0.75, -0.5));
      poseArmIK(rig, 'R', _handR.set(-0.18, 0.92 - val * 0.2, 0.24), _poleR.set(-0.2, -0.75, -0.5));
    }
  } else if (id === 'home_glute_bridge') {
    rig.setEquipmentMode(['mat']);
    const { val, phase: p } = peakCurve(tNorm); // 0 = hips down, 1 = bridged
    phase = p;
    contraction = val;

    // Shoulders stay anchored flush on the mat (y=0.12, z=-0.57) while hips drive UP
    const bridgeTheta = val * 0.54;
    const torsoLen = 0.467;
    j.pelvis.position.set(
      0,
      0.12 + torsoLen * Math.sin(bridgeTheta),
      -0.57 + torsoLen * Math.cos(bridgeTheta)
    );
    j.pelvis.rotation.x = -Math.PI / 2 - bridgeTheta;
    j.neck.rotation.x = bridgeTheta * 0.65;
    poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.42), _kneePoleL.set(0.08, 0.95, 0.1));
    poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, 0.42), _kneePoleR.set(-0.08, 0.95, 0.1));
    // Arms stay planted flat beside hips on mat without dipping below floor
    poseArmIK(rig, 'L', _handL.set(0.28, 0.07, -0.05), _poleL.set(0.82, 0.35, -0.25));
    poseArmIK(rig, 'R', _handR.set(-0.28, 0.07, -0.05), _poleR.set(-0.82, 0.35, -0.25));
  } else if (id === 'rehab_wall_sit') {
    rig.setEquipmentMode(['wall'], { wallZ: -0.24 });
    phase = 'isometric';
    const pulse = 0.5 + 0.5 * Math.sin(tNorm * Math.PI * 2);
    contraction = 0.55 + pulse * 0.45;

    j.pelvis.position.set(0, 0.55, -0.05);
    poseLegIK(rig, 'L', _footL.set(0.15, 0.07, 0.38), _kneePoleL.set(0.1, 0.45, 0.9));
    poseLegIK(rig, 'R', _footR.set(-0.15, 0.07, 0.38), _kneePoleR.set(-0.1, 0.45, 0.9));
    poseArmIK(rig, 'L', _handL.set(0.2, 0.68, 0.22), _poleL.set(0.28, -0.75, -0.4));
    poseArmIK(rig, 'R', _handR.set(-0.2, 0.68, 0.22), _poleR.set(-0.28, -0.75, -0.4));
  } else if (id === 'rehab_step_march') {
    rig.setEquipmentMode(['mat']);
    const s = Math.sin(tNorm * Math.PI * 2);
    phase = s >= 0 ? 'concentric' : 'eccentric';
    contraction = Math.abs(s);

    const liftL = Math.max(0, s);
    const liftR = Math.max(0, -s);
    j.pelvis.position.set(0, 0.91 + Math.abs(s) * 0.02, 0);

    poseLegIK(
      rig,
      'L',
      _footL.set(0.13, 0.07 + liftL * 0.32, liftL * 0.14),
      _kneePoleL.set(0.08, 0.35, 0.95),
      true
    );
    poseLegIK(
      rig,
      'R',
      _footR.set(-0.13, 0.07 + liftR * 0.32, liftR * 0.14),
      _kneePoleR.set(-0.08, 0.35, 0.95),
      true
    );

    j.shoulderL.rotation.set(-liftR * 0.65 + liftL * 0.35, 0, 0.08);
    j.shoulderR.rotation.set(-liftL * 0.65 + liftR * 0.35, 0, -0.08);
    j.elbowL.rotation.x = -1.1;
    j.elbowR.rotation.x = -1.1;
  } else if (id === 'leg_press') {
    rig.setEquipmentMode(['leg_press_machine']);
    const { val, phase: p } = peakCurve(tNorm); // 0 = flexed deep, 1 = extended
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.5, -0.04);
    j.pelvis.rotation.x = -0.68;

    const sledZ = 0.5 + val * 0.3;
    const sledY = 0.72 + val * 0.22;
    rig.equipment.legPressSled.position.set(0, sledY, sledZ);

    poseLegIK(
      rig,
      'L',
      _footL.set(0.14, sledY - 0.02, sledZ - 0.05),
      _kneePoleL.set(0.1, 0.92, -0.35),
      false
    );
    poseLegIK(
      rig,
      'R',
      _footR.set(-0.14, sledY - 0.02, sledZ - 0.05),
      _kneePoleR.set(-0.1, 0.92, -0.35),
      false
    );
    poseArmIK(rig, 'L', _handL.set(0.24, 0.45, 0.04), _poleL.set(0.25, -0.75, -0.45));
    poseArmIK(rig, 'R', _handR.set(-0.24, 0.45, 0.04), _poleR.set(-0.25, -0.75, -0.45));
  } else if (id === 'leg_extension') {
    rig.setEquipmentMode(['machine_seat'], { showLegPad: true });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.56, 0.02);
    j.hipL.rotation.x = -1.52;
    j.hipR.rotation.x = -1.52;
    const kneeAngle = 1.24 - val * 1.18;
    j.kneeL.rotation.x = kneeAngle;
    j.kneeR.rotation.x = kneeAngle;
    // Sync roller pad pivot directly with shin extension angle (knee = 1.24 -> 0.06)
    rig.equipment.machineLegPadPivot.rotation.x = -val * 1.18;
    poseArmIK(rig, 'L', _handL.set(0.24, 0.52, 0.06), _poleL.set(0.25, -0.75, -0.45));
    poseArmIK(rig, 'R', _handR.set(-0.24, 0.52, 0.06), _poleR.set(-0.25, -0.75, -0.45));
  } else if (id === 'lying_leg_curl') {
    rig.setEquipmentMode(['machine_prone']);
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.66, 0.04);
    j.pelvis.rotation.x = Math.PI / 2;
    j.kneeL.rotation.x = 0.12 + val * 1.68;
    j.kneeR.rotation.x = 0.12 + val * 1.68;
    poseArmIK(rig, 'L', _handL.set(0.26, 0.48, 0.64), _poleL.set(0.45, 0.6, -0.55));
    poseArmIK(rig, 'R', _handR.set(-0.26, 0.48, 0.64), _poleR.set(-0.45, 0.6, -0.55));
  } else if (id === 'standing_calf_raise') {
    rig.setEquipmentMode(['step_box'], { stepBoxZ: 0.22 });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    // Standing on top of step box (top y = 0.34); lift heels while balls of feet stay planted
    const raiseAngle = val * 0.56;
    j.pelvis.position.set(0, 1.25 + 0.11 * Math.sin(raiseAngle), 0.02);
    j.ankleL.rotation.x = raiseAngle;
    j.ankleR.rotation.x = raiseAngle;
    j.shoulderL.rotation.set(0, 0, 0.08);
    j.shoulderR.rotation.set(0, 0, -0.08);
  }

  // =========================================================================
  // SHOULDERS
  // =========================================================================
  else if (
    id === 'overhead_press' ||
    id === 'seated_db_shoulder_press' ||
    id === 'arnold_press'
  ) {
    const isSeated = id !== 'overhead_press';
    rig.setEquipmentMode(
      isSeated ? ['incline_bench', 'dumbbells'] : ['barbell'],
      { benchZ: 0.1 }
    );
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    if (isSeated) {
      j.pelvis.position.set(0, 0.52, 0.24);
      j.pelvis.rotation.x = -0.1;
      poseLegIK(rig, 'L', _footL.set(0.16, 0.07, 0.62), _kneePoleL.set(0.1, 0.3, 0.95));
      poseLegIK(rig, 'R', _footR.set(-0.16, 0.07, 0.62), _kneePoleR.set(-0.1, 0.3, 0.95));
    } else {
      poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.02), _kneePoleL.set(0.1, 0.25, 0.95));
      poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, 0.02), _kneePoleR.set(-0.1, 0.25, 0.95));
    }

    const baseY = isSeated ? 1.12 : 1.4;
    const handY = baseY + val * 0.51;
    const handX = (isSeated ? 0.29 : 0.31) - val * 0.07;
    const handZ = isSeated ? 0.14 - val * 0.1 : 0.11 - val * 0.07;
    poseArmIK(rig, 'L', _handL.set(handX, handY, handZ), _poleL.set(0.55, -0.75, 0.45));
    poseArmIK(rig, 'R', _handR.set(-handX, handY, handZ), _poleR.set(-0.55, -0.75, 0.45));
    if (id === 'arnold_press') {
      j.handL.rotation.y = (1 - val) * 1.45;
      j.handR.rotation.y = -(1 - val) * 1.45;
    }
    if (!isSeated) rig.snapBarToHands('barbell');
  } else if (id === 'lateral_raise' || id === 'cable_lateral_raise') {
    const isCable = id === 'cable_lateral_raise';
    rig.setEquipmentMode(isCable ? ['cable_low'] : ['dumbbells'], {
      pulleyY: 0.25,
      pulleyZ: isCable ? 0.16 : 0.05,
      pulleySpreadX: -0.68,
    });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    const liftAngle = 0.12 + val * 1.4;
    const r = 0.54;
    poseArmIK(
      rig,
      'L',
      _handL.set(0.2 + Math.sin(liftAngle) * r, 1.39 - Math.cos(liftAngle) * r, 0.08),
      _poleL.set(0.35, -0.35, -0.75)
    );
    if (isCable) {
      poseArmIK(rig, 'R', _handR.set(-0.24, 0.9, 0.05), _poleR.set(-0.25, -0.6, -0.6));
      rig.updateCableStrands(false, 'L');
    } else {
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.2 - Math.sin(liftAngle) * r, 1.39 - Math.cos(liftAngle) * r, 0.08),
        _poleR.set(-0.35, -0.35, -0.75)
      );
    }
  } else if (id === 'face_pull') {
    rig.setEquipmentMode(['cable_high'], {
      pulleyY: 1.54,
      pulleyZ: 0.92,
      pulleySpreadX: 0.08,
    });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.89, 0);
    poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.22), _kneePoleL.set(0.1, 0.25, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, -0.14), _kneePoleR.set(-0.1, 0.25, 0.95));

    const handZ = 0.55 - val * 0.44;
    const handX = 0.1 + val * 0.18;
    poseArmIK(rig, 'L', _handL.set(handX, 1.54, handZ), _poleL.set(0.85, 0.15, -0.5));
    poseArmIK(rig, 'R', _handR.set(-handX, 1.54, handZ), _poleR.set(-0.85, 0.15, -0.5));
    rig.updateCableStrands(false);
  } else if (id === 'reverse_pec_deck') {
    rig.setEquipmentMode(['machine_seat']);
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.52, 0.02);
    poseLegIK(rig, 'L', _footL.set(0.15, 0.07, 0.42), _kneePoleL.set(0.1, 0.3, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.15, 0.07, 0.42), _kneePoleR.set(-0.1, 0.3, 0.95));

    const openAngle = val * 1.2;
    const handX = 0.14 + Math.sin(openAngle) * 0.46;
    const handZ = 0.06 + Math.cos(openAngle) * 0.44;
    poseArmIK(rig, 'L', _handL.set(handX, 1.15, handZ), _poleL.set(0.85, -0.25, 0.25));
    poseArmIK(rig, 'R', _handR.set(-handX, 1.15, handZ), _poleR.set(-0.85, -0.25, 0.25));
  } else if (id === 'home_pike_pushup') {
    rig.setEquipmentMode(['mat']);
    const { val, phase: p } = repCurve(tNorm); // 0 = high pike, 1 = head lowers
    phase = p;
    contraction = 1 - val;

    // Inverted V: hips high, feet back at -Z, hands planted firmly on mat at +Z (y=0.05)
    j.pelvis.position.set(0, 0.72 - val * 0.12, -0.04);
    j.pelvis.rotation.x = 1.98;

    poseLegIK(rig, 'L', _footL.set(0.13, 0.07, -0.56), _kneePoleL.set(0.08, -0.35, 0.88));
    poseLegIK(rig, 'R', _footR.set(-0.13, 0.07, -0.56), _kneePoleR.set(-0.08, -0.35, 0.88));

    poseArmIK(rig, 'L', _handL.set(0.24, 0.05, 0.5), _poleL.set(0.45, 0.65, -0.45));
    poseArmIK(rig, 'R', _handR.set(-0.24, 0.05, 0.5), _poleR.set(-0.45, 0.65, -0.45));
  } else if (id === 'rehab_wall_angel') {
    rig.setEquipmentMode(['wall'], { wallZ: -0.2 });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.86, -0.04);
    poseLegIK(rig, 'L', _footL.set(0.14, 0.07, 0.14), _kneePoleL.set(0.1, 0.25, 0.95));
    poseLegIK(rig, 'R', _footR.set(-0.14, 0.07, 0.14), _kneePoleR.set(-0.1, 0.25, 0.95));

    // Hands & elbows slide along the wall plane (z = -0.09)
    poseArmIK(
      rig,
      'L',
      _handL.set(0.42 - val * 0.14, 1.48 + val * 0.36, -0.09),
      _poleL.set(0.7, -0.7, -0.15)
    );
    poseArmIK(
      rig,
      'R',
      _handR.set(-0.42 + val * 0.14, 1.48 + val * 0.36, -0.09),
      _poleR.set(-0.7, -0.7, -0.15)
    );
  }

  // =========================================================================
  // ARMS
  // =========================================================================
  else if (id === 'barbell_curl' || id === 'hammer_curl' || id === 'incline_db_curl') {
    const isBar = id === 'barbell_curl';
    const isIncline = id === 'incline_db_curl';
    rig.setEquipmentMode(
      isBar ? ['barbell'] : isIncline ? ['incline_bench', 'dumbbells'] : ['dumbbells'],
      { benchZ: 0.08 }
    );
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    if (isIncline) {
      j.pelvis.position.set(0, 0.51, 0.24);
      j.pelvis.rotation.x = -0.68;
      poseLegIK(rig, 'L', _footL.set(0.16, 0.07, 0.66), _kneePoleL.set(0.1, 0.35, 0.95));
      poseLegIK(rig, 'R', _footR.set(-0.16, 0.07, 0.66), _kneePoleR.set(-0.1, 0.35, 0.95));
      const curlAngle = 0.12 + val * 2.1;
      poseArmIK(
        rig,
        'L',
        _handL.set(0.24, 0.6 - Math.cos(curlAngle) * 0.29, -0.04 + Math.sin(curlAngle) * 0.29),
        _poleL.set(0.15, -0.9, -0.35)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.24, 0.6 - Math.cos(curlAngle) * 0.29, -0.04 + Math.sin(curlAngle) * 0.29),
        _poleR.set(-0.15, -0.9, -0.35)
      );
    } else {
      const curlAngle = 0.12 + val * 2.1;
      poseArmIK(
        rig,
        'L',
        _handL.set(0.24, 1.12 - Math.cos(curlAngle) * 0.29, 0.03 + Math.sin(curlAngle) * 0.29),
        _poleL.set(0.15, -0.9, -0.35)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.24, 1.12 - Math.cos(curlAngle) * 0.29, 0.03 + Math.sin(curlAngle) * 0.29),
        _poleR.set(-0.15, -0.9, -0.35)
      );
    }

    if (id === 'hammer_curl') {
      j.handL.rotation.y = Math.PI / 2;
      j.handR.rotation.y = -Math.PI / 2;
    }
    if (isBar) rig.snapBarToHands('barbell');
  } else if (id === 'triceps_pushdown' || id === 'overhead_cable_triceps_ext') {
    const isOverhead = id === 'overhead_cable_triceps_ext';
    rig.setEquipmentMode(['cable_high'], {
      pulleyY: isOverhead ? 1.45 : 1.98,
      pulleyZ: isOverhead ? -0.78 : 0.85,
      showCableHandles: true,
    });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.spineLower.rotation.x = 0.14;
    if (isOverhead) {
      // Hands start stretched behind head and extend up & forward away from rear pulley
      const handY = 1.48 + val * 0.38;
      const handZ = -0.1 + val * 0.32;
      poseArmIK(
        rig,
        'L',
        _handL.set(0.14, handY, handZ),
        _poleL.set(0.18, 0.92, 0.32)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.14, handY, handZ),
        _poleR.set(-0.18, 0.92, 0.32)
      );
    } else {
      const pushAngle = 0.2 + val * 1.45;
      poseArmIK(
        rig,
        'L',
        _handL.set(0.21, 1.14 - Math.sin(pushAngle) * 0.27, 0.12 + Math.cos(pushAngle) * 0.22),
        _poleL.set(0.15, -0.7, -0.7)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.21, 1.14 - Math.sin(pushAngle) * 0.27, 0.12 + Math.cos(pushAngle) * 0.22),
        _poleR.set(-0.15, -0.7, -0.7)
      );
    }
    rig.snapBarToHands('cable_bar');
    rig.updateCableStrands(true);
  } else if (id === 'skull_crusher') {
    rig.setEquipmentMode(['flat_bench', 'barbell'], { benchZ: 0.04 });
    const { val, phase: p } = repCurve(tNorm); // 0 = arms vertical, 1 = bent behind forehead
    phase = p;
    contraction = 1 - val;

    j.pelvis.position.set(0, 0.53, 0.24);
    j.pelvis.rotation.x = -Math.PI / 2;
    poseLegIK(rig, 'L', _footL.set(0.17, 0.07, 0.68), _kneePoleL.set(0.1, 0.4, 0.9));
    poseLegIK(rig, 'R', _footR.set(-0.17, 0.07, 0.68), _kneePoleR.set(-0.1, 0.4, 0.9));

    const bend = val * 1.68;
    const handY = 0.8 + Math.cos(bend) * 0.27;
    const handZ = -0.26 - Math.sin(bend) * 0.27;
    poseArmIK(rig, 'L', _handL.set(0.18, handY, handZ), _poleL.set(0.15, 0.92, 0.28));
    poseArmIK(rig, 'R', _handR.set(-0.18, handY, handZ), _poleR.set(-0.15, 0.92, 0.28));
    rig.snapBarToHands('barbell');
  }

  // =========================================================================
  // CORE
  // =========================================================================
  else if (id === 'hanging_leg_raise') {
    rig.setEquipmentMode(['pullup_bar']);
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    // Set pelvis/spine/legs BEFORE poseArmIK so hands stay locked on bar
    j.pelvis.position.set(0, 1.24, 0.02);
    j.hipL.rotation.x = -val * 1.65;
    j.hipR.rotation.x = -val * 1.65;
    j.kneeL.rotation.x = val * 0.25;
    j.kneeR.rotation.x = val * 0.25;
    j.spineLower.rotation.x = val * 0.16;

    poseArmIK(rig, 'L', _handL.set(0.25, 2.25, 0.02), _poleL.set(0.25, -0.8, 0.4));
    poseArmIK(rig, 'R', _handR.set(-0.25, 2.25, 0.02), _poleR.set(-0.25, -0.8, 0.4));
  } else if (id === 'home_plank') {
    rig.setEquipmentMode(['mat']);
    phase = 'isometric';
    const breathe = 0.5 + 0.5 * Math.sin(tNorm * Math.PI * 2);
    contraction = 0.65 + breathe * 0.35;

    const pitch = 0.14;
    j.pelvis.position.set(0, 0.29 + breathe * 0.008, 0.04);
    j.pelvis.rotation.x = Math.PI / 2 - pitch;

    poseLegIK(rig, 'L', _footL.set(0.1, 0.06, -0.76), _kneePoleL.set(0.08, 0.85, -0.25), false);
    poseLegIK(rig, 'R', _footR.set(-0.1, 0.06, -0.76), _kneePoleR.set(-0.08, 0.85, -0.25), false);

    // Forearms resting level flat on top of mat under shoulders (+Z)
    j.shoulderL.rotation.set(-1.38, 0, 0.05);
    j.shoulderR.rotation.set(-1.38, 0, -0.05);
    j.elbowL.rotation.x = -1.62;
    j.elbowR.rotation.x = -1.62;
  } else if (id === 'home_mountain_climbers') {
    rig.setEquipmentMode(['mat']);
    const s = Math.sin(tNorm * Math.PI * 2);
    phase = 'concentric';
    contraction = 0.45 + Math.abs(s) * 0.55;

    const driveL = Math.max(0, s);
    const driveR = Math.max(0, -s);
    j.pelvis.position.set(0, 0.45, 0.02);
    j.pelvis.rotation.x = Math.PI / 2 - 0.3;

    poseArmIK(rig, 'L', _handL.set(0.24, 0.05, 0.44), _poleL.set(0.45, 0.65, -0.55));
    poseArmIK(rig, 'R', _handR.set(-0.24, 0.05, 0.44), _poleR.set(-0.45, 0.65, -0.55));

    // Knees drive forward and downward under the chest (never upward)
    poseLegIK(
      rig,
      'L',
      _footL.set(0.12, 0.08 + driveL * 0.1, -0.74 + driveL * 0.46),
      _kneePoleL.set(0.04, -0.55, 0.83),
      false
    );
    poseLegIK(
      rig,
      'R',
      _footR.set(-0.12, 0.08 + driveR * 0.1, -0.74 + driveR * 0.46),
      _kneePoleR.set(-0.04, -0.55, 0.83),
      false
    );
  } else if (id === 'rehab_bird_dog') {
    rig.setEquipmentMode(['mat']);
    const cycle = (tNorm * 2) % 2;
    const isLeftArm = cycle < 1;
    const { val, phase: p } = peakCurve(cycle % 1);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.52, -0.04);
    j.pelvis.rotation.x = Math.PI / 2;

    // Tabletop: hands under shoulders at +Z (0.40), feet back at -Z (-0.46)
    // Pole (-Y, -Z) stays strictly outside the arm's (-Y -> +Z) sweep to prevent elbow snap
    if (isLeftArm) {
      poseArmIK(rig, 'R', _handR.set(-0.18, 0.05, 0.4), _poleR.set(-0.22, -0.72, -0.66));
      poseArmIK(
        rig,
        'L',
        _handL.set(0.18, 0.05 + val * 0.48, 0.4 + val * 0.54),
        _poleL.set(0.22, -0.72, -0.66)
      );
      poseLegIK(rig, 'L', _footL.set(0.12, 0.07, -0.46), _kneePoleL.set(0.08, -0.85, 0.2), false);
      poseLegIK(
        rig,
        'R',
        _footR.set(-0.12, 0.07 + val * 0.45, -0.46 - val * 0.44),
        _kneePoleR.set(-0.08, -0.65, 0.1),
        false
      );
    } else {
      poseArmIK(rig, 'L', _handL.set(0.18, 0.05, 0.4), _poleL.set(0.22, -0.72, -0.66));
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.18, 0.05 + val * 0.48, 0.4 + val * 0.54),
        _poleR.set(-0.22, -0.72, -0.66)
      );
      poseLegIK(rig, 'R', _footR.set(-0.12, 0.07, -0.46), _kneePoleR.set(-0.08, -0.85, 0.2), false);
      poseLegIK(
        rig,
        'L',
        _footL.set(0.12, 0.07 + val * 0.45, -0.46 - val * 0.44),
        _kneePoleL.set(0.08, -0.65, 0.1),
        false
      );
    }
  } else if (id === 'rehab_dead_bug') {
    rig.setEquipmentMode(['mat']);
    const cycle = (tNorm * 2) % 2;
    const isLeftArm = cycle < 1;
    const { val, phase: p } = repCurve(cycle % 1);
    phase = p;
    contraction = 0.5 + val * 0.5;

    j.pelvis.position.set(0, 0.14, 0.12);
    j.pelvis.rotation.x = -Math.PI / 2;
    j.hipL.rotation.x = -1.52;
    j.hipR.rotation.x = -1.52;
    j.kneeL.rotation.x = 1.48;
    j.kneeR.rotation.x = 1.48;
    j.shoulderL.rotation.set(-1.55, 0, 0.05);
    j.shoulderR.rotation.set(-1.55, 0, -0.05);

    if (isLeftArm) {
      j.shoulderL.rotation.x = -1.55 - val * 1.25;
      j.hipR.rotation.x = -1.52 + val * 1.2;
      j.kneeR.rotation.x = 1.48 - val * 1.2;
    } else {
      j.shoulderR.rotation.x = -1.55 - val * 1.25;
      j.hipL.rotation.x = -1.52 + val * 1.2;
      j.kneeL.rotation.x = 1.48 - val * 1.2;
    }
  } else if (id === 'cable_crunch') {
    rig.setEquipmentMode(['mat', 'cable_high'], {
      pulleyY: 1.85,
      pulleyZ: 0.72,
      showCableHandles: true,
    });
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    j.pelvis.position.set(0, 0.52, -0.05);
    j.kneeL.rotation.x = 1.52;
    j.kneeR.rotation.x = 1.52;
    j.spineLower.rotation.x = 0.1 + val * 0.85;
    j.spineUpper.rotation.x = 0.1 + val * 0.45;
    j.shoulderL.rotation.set(-2.35, 0, 0.14);
    j.shoulderR.rotation.set(-2.35, 0, -0.14);
    j.elbowL.rotation.x = -1.65;
    j.elbowR.rotation.x = -1.65;
    rig.snapBarToHands('cable_bar');
    rig.updateCableStrands(true);
  } else if (id === 'russian_twist') {
    rig.setEquipmentMode(['mat']);
    const twist = Math.sin(tNorm * Math.PI * 2);
    phase = 'concentric';
    contraction = 0.4 + Math.abs(twist) * 0.6;

    j.pelvis.position.set(0, 0.15, -0.04);
    j.pelvis.rotation.x = -0.62;
    j.spineLower.rotation.y = twist * 0.44;
    j.spineUpper.rotation.y = twist * 0.36;

    // Legs in V-sit with heels hovering above mat
    poseLegIK(rig, 'L', _footL.set(0.1, 0.16, 0.66), _kneePoleL.set(0.06, 0.88, 0.25), false);
    poseLegIK(rig, 'R', _footR.set(-0.1, 0.16, 0.66), _kneePoleR.set(-0.06, 0.88, 0.25), false);

    // Hands clasp and rotate side-to-side
    const handX = twist * 0.34;
    poseArmIK(rig, 'L', _handL.set(handX + 0.06, 0.42, 0.2), _poleL.set(0.45, -0.65, -0.45));
    poseArmIK(rig, 'R', _handR.set(handX - 0.06, 0.42, 0.2), _poleR.set(-0.45, -0.65, -0.45));
  } else if (id === 'ab_wheel_rollout') {
    rig.setEquipmentMode(['mat', 'ab_wheel']);
    const { val, phase: p } = repCurve(tNorm);
    phase = p;
    contraction = 0.35 + val * 0.65;

    // Knees remain anchored on mat at z=-0.18, y=0.07; hips arc around knees with extended arms
    const thighPitch = 0.22 + val * 0.72;
    j.pelvis.position.set(
      0,
      0.09 + 0.41 * Math.cos(thighPitch),
      -0.18 + 0.41 * Math.sin(thighPitch)
    );
    j.pelvis.rotation.x = 0.66 + val * 0.58;
    j.spineLower.rotation.x = 0.22 * (1 - val);
    poseLegIK(rig, 'L', _footL.set(0.11, 0.07, -0.58), _kneePoleL.set(0.06, -0.15, 0.98), false);
    poseLegIK(rig, 'R', _footR.set(-0.11, 0.07, -0.58), _kneePoleR.set(-0.06, -0.15, 0.98), false);

    const wheelZ = 0.34 + val * 0.62;
    poseArmIK(rig, 'L', _handL.set(0.15, 0.11, wheelZ), _poleL.set(0.35, 0.65, -0.45));
    poseArmIK(rig, 'R', _handR.set(-0.15, 0.11, wheelZ), _poleR.set(-0.35, 0.65, -0.45));
    rig.snapBarToHands('ab_wheel');
    rig.equipment.abWheelGroup.position.y = 0.1;
  } else if (id === 'seated_forward_fold') {
    rig.setEquipmentMode(['mat']);
    // Smooth exhale-deepening fold: 0.35 preparatory hinge -> 1.0 deep seated fold with head on knees & arms wrapped
    const { val, phase: p } = peakCurve(tNorm);
    phase = p === 'concentric' ? 'eccentric' : p === 'eccentric' ? 'concentric' : 'hold';
    contraction = 0.35 + val * 0.65;

    // Seated pelvis anchored on the mat
    j.pelvis.position.set(0, 0.14, -0.22);
    j.pelvis.rotation.x = 0.25 + val * 0.5;

    // Legs extended straight forward resting comfortably along the mat
    poseLegIK(rig, 'L', _footL.set(0.085, 0.074, 0.6), _kneePoleL.set(0.06, 0.95, 0.2), false);
    poseLegIK(rig, 'R', _footR.set(-0.085, 0.074, 0.6), _kneePoleR.set(-0.06, 0.95, 0.2), false);
    j.ankleL.rotation.x = -0.18;
    j.ankleR.rotation.x = -0.18;

    // Controlled deep spinal flexion keeping forehead resting near knees/shins (above mat)
    j.spineLower.rotation.x = 0.14 + val * 0.24;
    j.spineUpper.rotation.x = 0.12 + val * 0.22;
    j.neck.rotation.x = 0.08 + val * 0.12;
    j.head.rotation.x = 0.06 + val * 0.1;

    // Arms reach forward along legs and wrap around shins/ankles cleanly
    const wrapZ = 0.24 + val * 0.24;
    const wrapY = 0.18 - val * 0.05;
    const wrapX = 0.145 - val * 0.03;
    poseArmIK(rig, 'L', _handL.set(wrapX, wrapY, wrapZ), _poleL.set(0.75, 0.3, -0.45));
    poseArmIK(rig, 'R', _handR.set(-wrapX, wrapY, wrapZ), _poleR.set(-0.75, 0.3, -0.45));
  } else if (id === 'home_jumping_jacks') {
    rig.setEquipmentMode(['mat']);
    const { val, phase: p } = repCurve(tNorm);
    phase = p;
    contraction = 0.25 + val * 0.75;

    // Gentle vertical hop peaking mid-transition while soles stay >= 0
    const hop = Math.sin(val * Math.PI) * 0.085;
    const footSpread = 0.1 + val * 0.24;
    j.pelvis.position.set(0, 0.895 + hop, 0);
    j.spineUpper.rotation.x = 0.04;

    poseLegIK(rig, 'L', _footL.set(footSpread, 0.068 + hop, 0.0), _kneePoleL.set(footSpread * 0.8, 0.0, 1.0), true);
    poseLegIK(rig, 'R', _footR.set(-footSpread, 0.068 + hop, 0.0), _kneePoleR.set(-footSpread * 0.8, 0.0, 1.0), true);

    // Arms sweep wide overhead
    const armZ = 0.18 + val * 2.52;
    j.shoulderL.rotation.set(-0.08 * val, 0, armZ);
    j.shoulderR.rotation.set(-0.08 * val, 0, -armZ);
    j.elbowL.rotation.x = -0.18 * (1 - val * 0.5);
    j.elbowR.rotation.x = -0.18 * (1 - val * 0.5);
  } else if (id === 'home_burpees') {
    rig.setEquipmentMode(['mat']);
    // Smooth 4-stage cycle: 0..0.25 stand->squat, 0.25..0.5 squat->plank, 0.5..0.75 plank->squat, 0.75..1 squat->rise
    let plankT = 0;
    let squatT = 0;
    let reachT = 0;
    if (tNorm < 0.25) {
      squatT = easeInOut(tNorm / 0.25);
      phase = 'eccentric';
      contraction = 0.4 + squatT * 0.3;
    } else if (tNorm < 0.5) {
      const u = easeInOut((tNorm - 0.25) / 0.25);
      squatT = 1 - u;
      plankT = u;
      phase = 'eccentric';
      contraction = 0.7 + u * 0.2;
    } else if (tNorm < 0.75) {
      const u = easeInOut((tNorm - 0.5) / 0.25);
      plankT = 1 - u;
      squatT = u;
      phase = 'concentric';
      contraction = 0.9 - u * 0.1;
    } else {
      const uRaw = (tNorm - 0.75) / 0.25;
      const u = easeInOut(uRaw);
      const reachWave = Math.sin(uRaw * Math.PI);
      squatT = 1 - u;
      reachT = reachWave * reachWave;
      phase = uRaw < 0.7 ? 'concentric' : 'hold';
      contraction = 0.55 + reachT * 0.45;
    }

    if (plankT > 0.001) {
      // Blend smoothly from deep crouch to high plank (matching squatT=1 seam)
      const pY = THREE.MathUtils.lerp(0.56, 0.44, plankT);
      const pZ = THREE.MathUtils.lerp(-0.18, -0.34, plankT);
      j.pelvis.position.set(0, pY, pZ);
      j.pelvis.rotation.x = THREE.MathUtils.lerp(0.58, 1.38, plankT);
      j.spineLower.rotation.x = THREE.MathUtils.lerp(0.24, 0.0, plankT);
      j.spineUpper.rotation.x = THREE.MathUtils.lerp(0.16, 0.0, plankT);
      j.neck.rotation.x = THREE.MathUtils.lerp(-0.45, -0.95, plankT);

      const footZ = THREE.MathUtils.lerp(0.06, -1.04, plankT);
      const footY = THREE.MathUtils.lerp(0.068, 0.072, plankT);
      poseLegIK(rig, 'L', _footL.set(0.15, footY, footZ), _kneePoleL.set(0.24 - plankT * 0.08, plankT * 0.3, 0.96 - plankT * 0.04), false);
      poseLegIK(rig, 'R', _footR.set(-0.15, footY, footZ), _kneePoleR.set(-0.24 + plankT * 0.08, plankT * 0.3, 0.96 - plankT * 0.04), false);
      j.ankleL.rotation.x = THREE.MathUtils.lerp(0.0, -0.95, plankT);
      j.ankleR.rotation.x = THREE.MathUtils.lerp(0.0, -0.95, plankT);

      const handY = THREE.MathUtils.lerp(0.09, 0.075, plankT);
      const handZ = THREE.MathUtils.lerp(0.26, 0.24, plankT);
      const poleX = THREE.MathUtils.lerp(0.55, 0.65, plankT);
      const poleY = THREE.MathUtils.lerp(0.2, 0.4, plankT);
      const poleZ = THREE.MathUtils.lerp(-0.6, -0.55, plankT);
      poseArmIK(rig, 'L', _handL.set(0.21, handY, handZ), _poleL.set(poleX, poleY, poleZ));
      poseArmIK(rig, 'R', _handR.set(-0.21, handY, handZ), _poleR.set(-poleX, poleY, poleZ));
    } else {
      const hop = reachT * 0.09;
      j.pelvis.position.set(0, THREE.MathUtils.lerp(0.905, 0.56, squatT) + hop, THREE.MathUtils.lerp(0, -0.18, squatT));
      j.pelvis.rotation.x = squatT * 0.58;
      j.spineLower.rotation.x = squatT * 0.24;
      j.spineUpper.rotation.x = squatT * 0.16;
      j.neck.rotation.x = -squatT * 0.45;

      poseLegIK(rig, 'L', _footL.set(0.15, 0.068 + hop, 0.06), _kneePoleL.set(0.24, 0.0, 0.96), true);
      poseLegIK(rig, 'R', _footR.set(-0.15, 0.068 + hop, 0.06), _kneePoleR.set(-0.24, 0.0, 0.96), true);

      // Continuous IK hand trajectory from deep crouch mat to standing sides
      const baseHandX = THREE.MathUtils.lerp(0.24, 0.21, squatT);
      const baseHandY = THREE.MathUtils.lerp(0.68, 0.09, squatT);
      const baseHandZ = THREE.MathUtils.lerp(0.08, 0.26, squatT);
      const poleX = THREE.MathUtils.lerp(0.45, 0.55, squatT);
      const poleY = THREE.MathUtils.lerp(0.0, 0.2, squatT);
      poseArmIK(rig, 'L', _handL.set(baseHandX, baseHandY, baseHandZ), _poleL.set(poleX, poleY, -0.6));
      poseArmIK(rig, 'R', _handR.set(-baseHandX, baseHandY, baseHandZ), _poleR.set(-poleX, poleY, -0.6));

      // Smoothly slerp shoulders overhead during the jump reach (avoids IK pole flip)
      if (reachT > 0.001) {
        j.shoulderL.quaternion.slerp(_quatReachL, reachT);
        j.shoulderR.quaternion.slerp(_quatReachR, reachT);
        j.elbowL.rotation.x = THREE.MathUtils.lerp(j.elbowL.rotation.x, -0.16, reachT);
        j.elbowR.rotation.x = THREE.MathUtils.lerp(j.elbowR.rotation.x, -0.16, reachT);
      }
    }
  } else if (id === 'home_sumo_squat') {
    rig.setEquipmentMode(['mat']);
    const { val, phase: p } = repCurve(tNorm);
    phase = p;
    contraction = 0.25 + val * 0.75;

    j.pelvis.position.set(0, 0.875 - val * 0.36, -val * 0.06);
    j.pelvis.rotation.x = 0.08 + val * 0.28;
    j.spineLower.rotation.x = val * 0.12;
    j.spineUpper.rotation.x = 0.04 + val * 0.06;
    j.neck.rotation.x = -val * 0.2;

    // Wide sumo stance with toes angled out ~35°
    poseLegIK(rig, 'L', _footL.set(0.32, 0.068, 0.02), _kneePoleL.set(0.68, 0.0, 0.72), true);
    poseLegIK(rig, 'R', _footR.set(-0.32, 0.068, 0.02), _kneePoleR.set(-0.68, 0.0, 0.72), true);
    j.ankleL.rotation.y += 0.42;
    j.ankleR.rotation.y -= 0.42;

    // Hands clasped calmly in front of chest for counterbalance
    const hY = 1.06 - val * 0.34;
    const hZ = 0.24 + val * 0.1;
    poseArmIK(rig, 'L', _handL.set(0.065, hY, hZ), _poleL.set(0.55, -0.4, -0.4));
    poseArmIK(rig, 'R', _handR.set(-0.065, hY, hZ), _poleR.set(-0.55, -0.4, -0.4));
  } else if (id === 'home_side_plank') {
    rig.setEquipmentMode(['mat']);
    const breath = Math.sin(tNorm * Math.PI * 2);
    phase = 'isometric';
    contraction = 0.86 + breath * 0.1;

    // Crisp side-plank supported on right forearm & stacked feet
    j.root.rotation.z = 0;
    j.pelvis.position.set(0, 0.34 + breath * 0.012, -0.02);
    j.pelvis.rotation.set(0, -Math.PI * 0.5, 1.38);
    j.spineLower.rotation.set(0, 0, -0.04);
    j.spineUpper.rotation.set(0, 0, -0.04);
    j.neck.rotation.set(0, 0.2, 0.12);

    // Legs straight & stacked smoothly on mat
    j.hipL.rotation.set(0.03, 0, 0.06);
    j.hipR.rotation.set(-0.03, 0, -0.02);
    j.kneeL.rotation.set(0.04, 0, 0);
    j.kneeR.rotation.set(0.04, 0, 0);

    // Supporting right elbow planted vertically beneath right shoulder
    j.shoulderR.rotation.set(-0.1, 0, -1.35);
    j.elbowR.rotation.set(-1.5, 0, 0);
    // Top left arm reaches straight up toward ceiling
    j.shoulderL.rotation.set(0, 0, 1.55);
    j.elbowL.rotation.set(-0.08, 0, 0);
  } else if (id === 'home_bicycle_crunch') {
    rig.setEquipmentMode(['mat']);
    const wave = Math.sin(tNorm * Math.PI * 2);
    const LActive = Math.max(0, wave);
    const RActive = Math.max(0, -wave);
    phase = 'concentric';
    contraction = 0.4 + Math.abs(wave) * 0.6;

    j.pelvis.position.set(0, 0.12, -0.14);
    j.pelvis.rotation.x = -1.42;
    j.spineLower.rotation.set(0.28, wave * 0.36, 0);
    j.spineUpper.rotation.set(0.32, wave * 0.42, 0);
    j.neck.rotation.set(0.22, 0, 0);

    // Hands resting gently beside temples
    j.shoulderL.rotation.set(-2.15, 0, 0.92);
    j.shoulderR.rotation.set(-2.15, 0, -0.92);
    j.elbowL.rotation.x = -1.85;
    j.elbowR.rotation.x = -1.85;

    // Alternating knee drive toward opposite elbow while other leg extends cleanly above mat
    const footLY = 0.24 + LActive * 0.12;
    const footLZ = THREE.MathUtils.lerp(0.66, 0.34, LActive);
    const footRY = 0.24 + RActive * 0.12;
    const footRZ = THREE.MathUtils.lerp(0.66, 0.34, RActive);
    poseLegIK(rig, 'L', _footL.set(0.11, footLY, footLZ), _kneePoleL.set(0.08, 0.94, 0.22), false);
    poseLegIK(rig, 'R', _footR.set(-0.11, footRY, footRZ), _kneePoleR.set(-0.08, 0.94, 0.22), false);
  } else if (id === 'home_tricep_dips_chair') {
    rig.setEquipmentMode(['step_box'], { stepBoxZ: -0.44 });
    const { val, phase: p } = repCurve(tNorm);
    phase = p;
    contraction = 0.3 + val * 0.7;

    // Hands firmly planted on sturdy bench/step edge behind torso
    j.pelvis.position.set(0, 0.46 - val * 0.22, 0.04 + val * 0.04);
    j.pelvis.rotation.x = -0.06 + val * 0.06;
    j.spineLower.rotation.x = 0.06;
    j.spineUpper.rotation.x = 0.08;
    j.neck.rotation.x = -0.08;

    // Feet planted firmly ahead on floor
    poseLegIK(rig, 'L', _footL.set(0.12, 0.068, 0.62), _kneePoleL.set(0.08, 0.9, 0.35), true);
    poseLegIK(rig, 'R', _footR.set(-0.12, 0.068, 0.62), _kneePoleR.set(-0.08, 0.9, 0.35), true);

    // Hands anchored onto step_box top surface (y=0.34, z=-0.26)
    poseArmIK(rig, 'L', _handL.set(0.24, 0.38, -0.26), _poleL.set(0.32, 0.45, -0.85));
    poseArmIK(rig, 'R', _handR.set(-0.24, 0.38, -0.26), _poleR.set(-0.32, 0.45, -0.85));
  }

  // =========================================================================
  // FALLBACK FOR CUSTOM EXERCISES
  // =========================================================================
  else {
    const eq = exercise.equipment;
    rig.setEquipmentMode(
      eq === 'barbell'
        ? ['barbell']
        : eq === 'dumbbell'
          ? ['dumbbells']
          : ['mat']
    );
    const { val, phase: p } = peakCurve(tNorm);
    phase = p;
    contraction = val;

    if (exercise.muscle === 'legs') {
      j.pelvis.position.set(0, 0.91 - val * 0.32, -val * 0.1);
      poseLegIK(rig, 'L', _footL.set(0.15, 0.07, 0.04), _kneePoleL.set(0.15, 0.3, 0.9));
      poseLegIK(rig, 'R', _footR.set(-0.15, 0.07, 0.04), _kneePoleR.set(-0.15, 0.3, 0.9));
    } else if (exercise.muscle === 'chest') {
      poseArmIK(
        rig,
        'L',
        _handL.set(0.45 - val * 0.36, 1.25, 0.35 + val * 0.18),
        _poleL.set(0.85, -0.22, -0.35)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.45 + val * 0.36, 1.25, 0.35 + val * 0.18),
        _poleR.set(-0.85, -0.22, -0.35)
      );
    } else if (exercise.muscle === 'back') {
      j.spineLower.rotation.x = 0.45;
      poseArmIK(
        rig,
        'L',
        _handL.set(0.26, 0.72 + val * 0.28, 0.22 - val * 0.1),
        _poleL.set(0.32, 0.85, -0.4)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.26, 0.72 + val * 0.28, 0.22 - val * 0.1),
        _poleR.set(-0.32, 0.85, -0.4)
      );
    } else if (exercise.muscle === 'shoulders') {
      poseArmIK(
        rig,
        'L',
        _handL.set(0.28 - val * 0.05, 1.38 + val * 0.42, 0.08),
        _poleL.set(0.55, -0.75, 0.45)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.28 + val * 0.05, 1.38 + val * 0.42, 0.08),
        _poleR.set(-0.55, -0.75, 0.45)
      );
    } else {
      const curlAngle = 0.15 + val * 1.9;
      poseArmIK(
        rig,
        'L',
        _handL.set(0.24, 1.15 - Math.cos(curlAngle) * 0.27, 0.04 + Math.sin(curlAngle) * 0.27),
        _poleL.set(0.15, -0.9, -0.35)
      );
      poseArmIK(
        rig,
        'R',
        _handR.set(-0.24, 1.15 - Math.cos(curlAngle) * 0.27, 0.04 + Math.sin(curlAngle) * 0.27),
        _poleR.set(-0.15, -0.9, -0.35)
      );
    }
    if (eq === 'barbell') rig.snapBarToHands('barbell');
  }

  rig.setActiveMuscle(exercise.muscle, contraction);

  return {
    phase,
    repProgress: tNorm,
    contraction,
    cycleDurationSec: duration,
  };
}
