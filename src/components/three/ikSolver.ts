import * as THREE from 'three';

const _rootPos = new THREE.Vector3();
const _targetLocal = new THREE.Vector3();
const _poleLocal = new THREE.Vector3();
const _parentQuat = new THREE.Quaternion();
const _parentInv = new THREE.Matrix4();
const _dir = new THREE.Vector3();
const _poleVec = new THREE.Vector3();
const _projPole = new THREE.Vector3();
const _elbowOffset = new THREE.Vector3();
const _elbowPos = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _worldToRig = new THREE.Matrix4();

/**
 * Analytic 2-bone IK solver in rig-root space.
 *
 * Joint conventions on ExerciseHumanoidRig:
 * - Upper segment hangs along local -Y (length L1)
 * - Lower segment hangs along local -Y (length L2)
 * - Arm elbow bends forward (+Z) via elbow.rotation.x = -bendAngle (elbow tip points -Z / toward pole)
 * - Leg knee bends backward (-Z) via knee.rotation.x = +bendAngle (knee cap points +Z / toward pole)
 */
export function solveTwoBoneLimbIK(params: {
  rigRoot: THREE.Object3D;
  upperJoint: THREE.Object3D;
  lowerJoint: THREE.Object3D;
  endTargetRig: THREE.Vector3;
  poleDirRig: THREE.Vector3; // Direction the middle joint (elbow/knee) should point toward
  upperLen: number;
  lowerLen: number;
  mode: 'arm' | 'leg';
}): void {
  const {
    rigRoot,
    upperJoint,
    lowerJoint,
    endTargetRig,
    poleDirRig,
    upperLen,
    lowerLen,
    mode,
  } = params;

  const parent = upperJoint.parent;
  if (!parent) return;

  rigRoot.updateMatrixWorld(true);
  _worldToRig.copy(rigRoot.matrixWorld).invert();

  // Compute upperJoint position in rigRoot space
  upperJoint.getWorldPosition(_rootPos);
  _rootPos.applyMatrix4(_worldToRig);

  // Convert parent world matrix into rigRoot-relative transform so we can work in parent-local space
  _parentInv.copy(parent.matrixWorld).invert().multiply(rigRoot.matrixWorld);

  // Target in parent-local space
  _targetLocal.copy(endTargetRig).applyMatrix4(_parentInv);
  // Start of upperJoint in parent-local space is upperJoint.position
  _dir.subVectors(_targetLocal, upperJoint.position);
  let dist = _dir.length();
  const minDist = Math.abs(upperLen - lowerLen) + 0.02;
  const maxDist = upperLen + lowerLen - 0.008;
  dist = THREE.MathUtils.clamp(dist, minDist, maxDist);

  if (dist < 1e-5) return;
  _dir.normalize();

  // Pole direction in parent-local space (rotation only)
  _parentQuat.setFromRotationMatrix(_parentInv);
  _poleVec.copy(poleDirRig).applyQuaternion(_parentQuat);

  // Project pole perpendicular to _dir
  _projPole
    .copy(_poleVec)
    .addScaledVector(_dir, -_poleVec.dot(_dir));
  if (_projPole.lengthSq() < 1e-5) {
    _projPole.set(0, 0, mode === 'arm' ? -1 : 1);
    _projPole.addScaledVector(_dir, -_projPole.dot(_dir));
    if (_projPole.lengthSq() < 1e-5) {
      _projPole.set(1, 0, 0);
    }
  }
  _projPole.normalize();

  // Triangle law of cosines: upper bone angle from target line toward pole
  const cosAlpha = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) /
      (2 * upperLen * dist),
    -1,
    1
  );
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Elbow/knee position in parent-local space
  _elbowOffset
    .copy(_dir)
    .multiplyScalar(upperLen * cosAlpha)
    .addScaledVector(_projPole, upperLen * sinAlpha);
  _elbowPos.copy(upperJoint.position).add(_elbowOffset);

  // Interior hinge bend angle at middle joint
  const cosBeta = THREE.MathUtils.clamp(
    (upperLen * upperLen + lowerLen * lowerLen - dist * dist) /
      (2 * upperLen * lowerLen),
    -1,
    1
  );
  const bendAngle = Math.PI - Math.acos(cosBeta);

  // Build upperJoint basis in parent-local space:
  // -Y points along upper bone (upperJoint.position -> _elbowPos)
  _yAxis.subVectors(upperJoint.position, _elbowPos).normalize();

  if (mode === 'arm') {
    // For arm: elbow bends toward +Z local, so pole (-Z) is opposite +Z.
    // +Z points from elbow toward target line (i.e. -_projPole roughly).
    // +X = normalize(cross(+Y, -_projPole)) = normalize(cross(_projPole, +Y)) -> wait:
    // Let's verify: cross(_dir_to_target, upper_bone_down)
    // Earlier proved: +X = normalize(cross(target - S, E - S))
    _poleLocal.subVectors(_targetLocal, upperJoint.position);
    _elbowOffset.subVectors(_elbowPos, upperJoint.position);
    _xAxis.crossVectors(_poleLocal, _elbowOffset);
    if (_xAxis.lengthSq() < 1e-6) {
      _xAxis.set(1, 0, 0);
    } else {
      _xAxis.normalize();
    }
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _xAxis.crossVectors(_yAxis, _zAxis).normalize();

    _rotMat.makeBasis(_xAxis, _yAxis, _zAxis);
    upperJoint.quaternion.setFromRotationMatrix(_rotMat);
    lowerJoint.rotation.set(-bendAngle, 0, 0);
  } else {
    // For leg: knee bends backward (-Z local), so knee cap (+Z) points toward _projPole!
    // cross(E - S, target - S) gives +X!
    _poleLocal.subVectors(_targetLocal, upperJoint.position);
    _elbowOffset.subVectors(_elbowPos, upperJoint.position);
    _xAxis.crossVectors(_elbowOffset, _poleLocal);
    if (_xAxis.lengthSq() < 1e-6) {
      _xAxis.set(1, 0, 0);
    } else {
      _xAxis.normalize();
    }
    _zAxis.crossVectors(_xAxis, _yAxis).normalize();
    _xAxis.crossVectors(_yAxis, _zAxis).normalize();

    _rotMat.makeBasis(_xAxis, _yAxis, _zAxis);
    upperJoint.quaternion.setFromRotationMatrix(_rotMat);
    lowerJoint.rotation.set(bendAngle, 0, 0);
  }
}
