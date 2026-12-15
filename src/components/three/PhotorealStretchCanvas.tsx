import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { Gender, type Language } from '../../domain/types';
import { createDarkStudioFloorTextures } from './photorealMaterials';
import {
  createPhotorealHumanRig,
  type PhotorealHumanRig,
  type PhotorealPoseMode,
} from './PhotorealHumanRig';

export type StudioCameraPreset = 'studio' | 'side' | 'front';

interface PhotorealStretchCanvasProps {
  lang: Language;
  defaultGender?: Gender;
  initialPose?: PhotorealPoseMode;
  compact?: boolean;
  paused?: boolean;
  onPoseChange?: (pose: PhotorealPoseMode) => void;
}

let rectAreaUniformsInitialized = false;

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(
      rendererStr
    );
  } catch {
    return false;
  }
}

function getStudioCameraConfig(
  pose: PhotorealPoseMode,
  preset: StudioCameraPreset
): { position: [number, number, number]; target: [number, number, number] } {
  if (pose === 'fold') {
    if (preset === 'side') {
      return { position: [1.95, 0.42, 0.02], target: [0, 0.22, 0.02] };
    }
    if (preset === 'front') {
      return { position: [0.06, 0.62, 1.85], target: [0, 0.22, 0.05] };
    }
    return { position: [1.42, 0.78, 1.28], target: [0, 0.22, 0.0] };
  }

  if (preset === 'side') {
    return { position: [2.65, 1.05, 0.12], target: [0, 0.92, 0] };
  }
  if (preset === 'front') {
    return { position: [0, 1.08, 2.75], target: [0, 0.92, 0] };
  }
  return { position: [1.92, 1.28, 2.25], target: [0, 0.92, 0] };
}

export function PhotorealStretchCanvas({
  lang,
  defaultGender = Gender.MALE,
  initialPose = 'fold',
  compact = false,
  paused = false,
  onPoseChange,
}: PhotorealStretchCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<PhotorealHumanRig | null>(null);

  const [activeGender, setActiveGender] = useState<Gender>(defaultGender);
  const [genderOverridden, setGenderOverridden] = useState(false);

  const [poseMode, setPoseMode] = useState<PhotorealPoseMode>(initialPose);
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('studio');
  const [hudExpanded, setHudExpanded] = useState(!compact);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    if (!genderOverridden) {
      setActiveGender(defaultGender);
    }
  }, [defaultGender, genderOverridden]);

  const activeGenderRef = useRef<Gender>(activeGender);
  activeGenderRef.current = activeGender;

  useEffect(() => {
    rigRef.current?.setGender(activeGender);
  }, [activeGender]);

  const targetPoseBlendRef = useRef<number>(initialPose === 'fold' ? 0 : 1);
  const currentPoseBlendRef = useRef<number>(initialPose === 'fold' ? 0 : 1);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const dirtyRenderRef = useRef(true);

  useEffect(() => {
    dirtyRenderRef.current = true;
  }, [activeGender, paused]);

  const cameraTransitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  });

  const handleTogglePose = useCallback(
    (nextPose: PhotorealPoseMode) => {
      setPoseMode(nextPose);
      targetPoseBlendRef.current = nextPose === 'fold' ? 0 : 1;
      onPoseChange?.(nextPose);

      const cfg = getStudioCameraConfig(nextPose, cameraPreset);
      cameraTransitionRef.current.targetPos.set(...cfg.position);
      cameraTransitionRef.current.targetLook.set(...cfg.target);
      cameraTransitionRef.current.active = true;
      dirtyRenderRef.current = true;
    },
    [cameraPreset, onPoseChange]
  );

  const handleSelectCameraPreset = useCallback(
    (nextPreset: StudioCameraPreset) => {
      setCameraPreset(nextPreset);
      const cfg = getStudioCameraConfig(poseMode, nextPreset);
      cameraTransitionRef.current.targetPos.set(...cfg.position);
      cameraTransitionRef.current.targetLook.set(...cfg.target);
      cameraTransitionRef.current.active = true;
      dirtyRenderRef.current = true;
    },
    [poseMode]
  );

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.key.toLowerCase() === 'h' &&
        !(ev.target instanceof HTMLInputElement) &&
        !(ev.target instanceof HTMLTextAreaElement)
      ) {
        setHudExpanded((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setWebglError(false);

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const gl = renderer.getContext();
    const initialW = Math.max(container.clientWidth, 280);
    const initialH = Math.max(container.clientHeight, 220);

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(initialW, initialH, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored
    );

    // Seamless #12181B Dark Slate-Charcoal Studio Backdrop
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x12181b);
    scene.fog = new THREE.FogExp2(0x12181b, 0.052);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(36, initialW / initialH, 0.1, 30);
    const startCfg = getStudioCameraConfig(initialPose, 'studio');
    camera.position.set(...startCfg.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...startCfg.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.068;
    controls.minDistance = 1.05;
    controls.maxDistance = 4.6;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.enablePan = false;
    controls.update();

    const onControlsStart = () => {
      cameraTransitionRef.current.active = false;
      dirtyRenderRef.current = true;
    };
    const onControlsChange = () => {
      dirtyRenderRef.current = true;
    };
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('change', onControlsChange);

    const hemiLight = new THREE.HemisphereLight(0xd1d5db, 0x12181b, 0.45);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.02);
    keyLight.position.set(1.15, 4.3, 1.95);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2.1;
    keyLight.shadow.camera.right = 2.1;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -2.1;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    if (!isSoftwareGl) {
      if (!rectAreaUniformsInitialized) {
        RectAreaLightUniformsLib.init();
        rectAreaUniformsInitialized = true;
      }
      const softboxLight = new THREE.RectAreaLight(0xfff3e6, 3.0, 2.2, 1.6);
      softboxLight.position.set(0, 3.05, 0.45);
      softboxLight.lookAt(0, 0.35, 0);
      scene.add(softboxLight);
    }

    const rimLeft = new THREE.DirectionalLight(0xcbe6ff, 2.25);
    rimLeft.position.set(-2.5, 2.6, -2.55);
    scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight(0xe2edff, 1.6);
    rimRight.position.set(2.35, 2.0, -2.35);
    scene.add(rimRight);

    const floorTextures = createDarkStudioFloorTextures(
      renderer.capabilities.getMaxAnisotropy()
    );
    const floorGeo = new THREE.CircleGeometry(5.2, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x151c20,
      roughness: 0.88,
      roughnessMap: floorTextures?.floorRoughness ?? null,
      metalness: 0.04,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const matGeo = new THREE.BoxGeometry(0.68, 0.012, 1.68);
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x1a2227,
      roughness: 0.9,
      metalness: 0.02,
    });
    const matMesh = new THREE.Mesh(matGeo, matMat);
    matMesh.position.set(0, 0.006, 0.0);
    matMesh.receiveShadow = true;
    scene.add(matMesh);

    const shadowPlaneGeo = new THREE.PlaneGeometry(1.5, 1.9);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      map: floorTextures?.contactShadowAlpha ?? null,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.013, 0.0);
    scene.add(shadowPlane);

    const rig = createPhotorealHumanRig({
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      initialGender: activeGenderRef.current,
    });
    rigRef.current = rig;
    rig.applyBlendedPose(currentPoseBlendRef.current, 0);
    scene.add(rig.group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 100);
        const h = Math.max(Math.floor(entry.contentRect.height), 100);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        dirtyRenderRef.current = true;
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let softwareTimerId: number | null = null;
    let activeSync: WebGLSync | null = null;
    let disposed = false;
    let simElapsed = 0;
    let lastTimestamp = performance.now();

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (
        typeof WebGL2RenderingContext !== 'undefined' &&
        gl instanceof WebGL2RenderingContext
      ) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        activeSync = sync;
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) {
              gl.deleteSync(sync);
              if (activeSync === sync) activeSync = null;
            }
            return;
          }
          const state = sync
            ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
            : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            softwareTimerId = window.setTimeout(poll, 5);
          } else {
            if (sync) {
              gl.deleteSync(sync);
              if (activeSync === sync) activeSync = null;
            }
            softwareTimerId = window.setTimeout(cb, 80);
          }
        };
        softwareTimerId = window.setTimeout(poll, 5);
      } else {
        softwareTimerId = window.setTimeout(cb, 80);
      }
    };

    const stepFrame = (now: number) => {
      if (disposed) return;

      const dt = Math.min(
        (now - lastTimestamp) / 1000,
        isSoftwareGl ? 0.12 : 0.05
      );
      lastTimestamp = now;

      const isPaused = pausedRef.current;
      if (!isPaused) {
        simElapsed += dt;
      }

      const blendDiff = Math.abs(
        currentPoseBlendRef.current - targetPoseBlendRef.current
      );
      const isBlendingPose = blendDiff >= 0.0005;
      const isCameraAnimating = cameraTransitionRef.current.active;

      if (!isPaused || isBlendingPose) {
        const nextBlend = THREE.MathUtils.damp(
          currentPoseBlendRef.current,
          targetPoseBlendRef.current,
          6.2,
          dt
        );
        currentPoseBlendRef.current =
          Math.abs(nextBlend - targetPoseBlendRef.current) < 0.0005
            ? targetPoseBlendRef.current
            : nextBlend;
      }

      if (isCameraAnimating) {
        const dampAlpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(cameraTransitionRef.current.targetPos, dampAlpha);
        controls.target.lerp(
          cameraTransitionRef.current.targetLook,
          dampAlpha
        );
        if (
          camera.position.distanceTo(cameraTransitionRef.current.targetPos) <
          0.015
        ) {
          camera.position.copy(cameraTransitionRef.current.targetPos);
          controls.target.copy(cameraTransitionRef.current.targetLook);
          cameraTransitionRef.current.active = false;
        }
      }

      const controlsMoved = controls.update();
      const shouldRender =
        !isPaused ||
        dirtyRenderRef.current ||
        isBlendingPose ||
        isCameraAnimating ||
        controlsMoved;

      if (shouldRender) {
        rig.applyBlendedPose(currentPoseBlendRef.current, simElapsed);

        const foldRatio = 1 - currentPoseBlendRef.current;
        shadowPlane.position.z = -0.02 * foldRatio;
        shadowPlane.scale.set(
          1 + foldRatio * 0.12,
          1 + foldRatio * 0.25,
          1
        );

        renderer.render(scene, camera);
        dirtyRenderRef.current = false;
      }

      if (isSoftwareGl) {
        afterDraw(() => {
          if (!disposed) rafId = requestAnimationFrame(stepFrame);
        });
      } else {
        rafId = requestAnimationFrame(stepFrame);
      }
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      disposed = true;
      rigRef.current = null;
      cancelAnimationFrame(rafId);
      if (softwareTimerId !== null) {
        window.clearTimeout(softwareTimerId);
        softwareTimerId = null;
      }
      if (
        activeSync &&
        typeof WebGL2RenderingContext !== 'undefined' &&
        gl instanceof WebGL2RenderingContext
      ) {
        gl.deleteSync(activeSync);
        activeSync = null;
      }
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
      rig.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      matGeo.dispose();
      matMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      floorTextures?.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [initialPose]);

  const labels =
    lang === 'ar'
      ? {
          badgeFold: 'استوديو 3D · الانحناء الأمامي العميق',
          badgeApose: 'استوديو 3D · وقفة التشريح القياسية A-Pose',
          foldBtn: 'وضعية الانحناء',
          aposeBtn: 'وقفة A-Pose',
          maleBtn: 'ذكر',
          femaleBtn: 'أنثى',
          presetStudio: 'استوديو 3/4',
          presetSide: 'جانبي',
          presetFront: 'أمامي',
          resetView: 'إعادة الزاوية',
          toggleHud: hudExpanded ? 'إخفاء التحكم' : 'التحكم 3D',
          orbitHint: 'اسحب للتدوير 360° · قرّب للتكبير',
          fallback:
            'تعذّر تفعيل العرض ثلاثي الأبعاد الواقعي على هذا المتصفح.',
        }
      : {
          badgeFold: '3D Studio · Deep Seated Forward Fold',
          badgeApose: '3D Studio · Neutral Athletic A-Pose',
          foldBtn: 'Seated Fold',
          aposeBtn: 'Neutral A-Pose',
          maleBtn: 'Male',
          femaleBtn: 'Female',
          presetStudio: '3/4 Studio',
          presetSide: 'Side',
          presetFront: 'Front',
          resetView: 'Reset View',
          toggleHud: hudExpanded ? 'Hide Dock' : '3D Controls',
          orbitHint: 'Drag to orbit 360° · Pinch/scroll to zoom',
          fallback:
            'Photorealistic WebGL 3D view is unavailable on this browser.',
        };

  return (
    <div
      className={`relative w-full ${
        compact ? 'h-full min-h-[260px]' : 'aspect-[4/3] sm:aspect-video min-h-[300px]'
      } rounded-xl overflow-hidden bg-[#12181B] border border-slate-800 select-none`}
    >
      <div
        ref={mountRef}
        className={webglError ? 'hidden' : 'w-full h-full'}
      />

      {webglError ? (
        <div className="w-full h-full min-h-[260px] p-6 flex items-center justify-center text-center">
          <p className="text-sm text-slate-300 max-w-md">{labels.fallback}</p>
        </div>
      ) : (
        <>
          {/* Top Overlay: Status Label + Real-Time Male/Female Switch */}
          <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
          <span className="truncate">
            {poseMode === 'fold' ? labels.badgeFold : labels.badgeApose}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Character Model"
            className="inline-flex items-center gap-1 rounded-xl bg-[#12181B]/95 border border-slate-700/90 p-0.5"
          >
            <button
              type="button"
              onClick={() => {
                setGenderOverridden(true);
                setActiveGender(Gender.MALE);
              }}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                activeGender === Gender.MALE
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {labels.maleBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setGenderOverridden(true);
                setActiveGender(Gender.FEMALE);
              }}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                activeGender === Gender.FEMALE
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {labels.femaleBtn}
            </button>
          </div>

          {compact && (
            <button
              type="button"
              onClick={() =>
                handleTogglePose(poseMode === 'fold' ? 'apose' : 'fold')
              }
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#171f23] hover:bg-[#1e272c] border border-slate-700 text-[11px] font-semibold text-white whitespace-nowrap transition-colors"
            >
              {poseMode === 'fold' ? labels.aposeBtn : labels.foldBtn}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-2.5 inset-x-2.5 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
        {hudExpanded && (
          <div className="pointer-events-auto w-full max-w-2xl rounded-xl bg-[#12181B]/95 border border-slate-700/80 px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shadow-xl">
            <div
              role="group"
              aria-label="Character Pose"
              className="flex items-center gap-1"
            >
              <button
                type="button"
                onClick={() => handleTogglePose('fold')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  poseMode === 'fold'
                    ? 'bg-teal-600 text-white border border-teal-500'
                    : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                }`}
              >
                {labels.foldBtn}
              </button>
              <button
                type="button"
                onClick={() => handleTogglePose('apose')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  poseMode === 'apose'
                    ? 'bg-teal-600 text-white border border-teal-500'
                    : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                }`}
              >
                {labels.aposeBtn}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  ['studio', labels.presetStudio],
                  ['side', labels.presetSide],
                  ['front', labels.presetFront],
                ] as const
              ).map(([presetId, label]) => (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => handleSelectCameraPreset(presetId)}
                  className={`min-h-[42px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    cameraPreset === presetId
                      ? 'bg-teal-700/85 text-white border border-teal-500/70'
                      : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => handleSelectCameraPreset('studio')}
                aria-label={labels.resetView}
                title={labels.resetView}
                className="min-h-[42px] min-w-[42px] rounded-lg bg-[#171f23] hover:bg-[#1e272c] text-slate-300 border border-slate-800 flex items-center justify-center transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setHudExpanded(false)}
                aria-label={labels.toggleHud}
                title={labels.toggleHud}
                className="min-h-[42px] min-w-[42px] rounded-lg bg-[#171f23] hover:bg-[#1e272c] text-slate-300 border border-slate-800 flex items-center justify-center transition-colors"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {!hudExpanded && (
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleTogglePose(poseMode === 'fold' ? 'apose' : 'fold')
              }
              className="min-h-[40px] px-3 rounded-lg bg-[#12181B]/95 border border-slate-700 text-teal-300 text-xs font-semibold whitespace-nowrap"
            >
              {poseMode === 'fold' ? labels.aposeBtn : labels.foldBtn}
            </button>
            <button
              type="button"
              onClick={() => setHudExpanded(true)}
              aria-label={labels.toggleHud}
              className="min-h-[40px] px-3 rounded-lg bg-[#12181B]/95 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ChevronUp className="w-4 h-4" />
              <span>{labels.toggleHud}</span>
            </button>
          </div>
        )}

            {!compact && (
              <p className="text-[11px] font-medium text-slate-300/90 bg-[#12181B]/85 px-2.5 py-0.5 rounded-md">
                {labels.orbitHint}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
