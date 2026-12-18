import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { getStrings } from '../../domain/i18n';
import { Gender, type Exercise, type Language } from '../../domain/types';
import {
  applyExercisePose,
  type CameraPresetId,
  getRecommendedCameraPresets,
  type MovementPhase,
} from './exerciseAnimations';
import {
  createExerciseHumanoidRig,
  type ExerciseHumanoidRig,
} from './ExerciseHumanoidRig';
import { createDarkStudioFloorTextures } from './photorealMaterials';

interface Exercise3DViewerProps {
  exercise: Exercise;
  lang: Language;
  defaultGender?: Gender;
}

const PHASE_LABELS: Record<Language, Record<MovementPhase, string>> = {
  ar: {
    concentric: 'دفع / انقباض',
    eccentric: 'نزول / تحكم',
    hold: 'ثبات قمة الحركة',
    isometric: 'ثبات متساوي القياس',
  },
  en: {
    concentric: 'Concentric / Drive',
    eccentric: 'Eccentric / Control',
    hold: 'Peak Hold',
    isometric: 'Isometric Hold',
  },
};

let rectAreaLightReady = false;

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

export function Exercise3DViewer({
  exercise,
  lang,
  defaultGender = Gender.MALE,
}: Exercise3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const phaseTextRef = useRef<HTMLSpanElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<ExerciseHumanoidRig | null>(null);

  const [activeGender, setActiveGender] = useState<Gender>(defaultGender);
  const [genderManuallyOverridden, setGenderManuallyOverridden] =
    useState(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('isometric');
  const [hudExpanded, setHudExpanded] = useState(true);
  const [webglError, setWebglError] = useState(false);

  // Sync with User Profile gender automatically unless manually toggled during this open modal
  useEffect(() => {
    if (!genderManuallyOverridden) {
      setActiveGender(defaultGender);
    }
  }, [defaultGender, genderManuallyOverridden]);

  const activeGenderRef = useRef<Gender>(activeGender);
  activeGenderRef.current = activeGender;

  // Real-time zero-hitch mesh swap preserving current animation frame, camera angle & playback
  useEffect(() => {
    rigRef.current?.setGender(activeGender);
  }, [activeGender]);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const speedRef = useRef(speed);
  speedRef.current = speed;

  const phaseDictRef = useRef(PHASE_LABELS[lang]);
  const lastPhaseRef = useRef<MovementPhase>('concentric');

  useEffect(() => {
    phaseDictRef.current = PHASE_LABELS[lang];
    if (phaseTextRef.current) {
      phaseTextRef.current.textContent =
        phaseDictRef.current[lastPhaseRef.current];
    }
  }, [lang]);

  const cameraTransitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  });

  const cameraSetup = useMemo(
    () => getRecommendedCameraPresets(exercise),
    [exercise]
  );

  const handleSelectPreset = useCallback(
    (presetId: CameraPresetId) => {
      setActivePreset(presetId);
      const cfg = cameraSetup.presets[presetId];
      cameraTransitionRef.current.targetPos.set(...cfg.position);
      cameraTransitionRef.current.targetLook.set(...cfg.target);
      cameraTransitionRef.current.active = true;
    },
    [cameraSetup]
  );

  const handleManualGenderToggle = useCallback((nextGender: Gender) => {
    setGenderManuallyOverridden(true);
    setActiveGender(nextGender);
  }, []);

  useEffect(() => {
    setActivePreset(cameraSetup.defaultPreset);
    setIsPlaying(true);
  }, [cameraSetup]);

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
    const initialW = Math.max(container.clientWidth, 300);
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

    // Seamless Dark Slate-Charcoal Studio Atmosphere (#12181B)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x12181b);
    scene.fog = new THREE.FogExp2(0x12181b, 0.052);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(38, initialW / initialH, 0.1, 35);
    const defCfg = cameraSetup.presets[cameraSetup.defaultPreset];
    camera.position.set(...defCfg.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...defCfg.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.068;
    controls.minDistance = 1.3;
    controls.maxDistance = 4.9;
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.enablePan = false;
    controls.update();

    const onControlsStart = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlsStart);

    // Portrait-grade Studio Lighting: Warm 3/4 Key + Cool Soft Fill + Overhead Softbox + Dual Rim Lights
    const hemiLight = new THREE.HemisphereLight(0xdce2e8, 0x12181b, 0.52);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.05);
    keyLight.position.set(2.1, 3.05, 2.85);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -2.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.72);
    fillLight.position.set(-2.6, 1.85, 2.1);
    scene.add(fillLight);

    if (!isSoftwareGl) {
      if (!rectAreaLightReady) {
        RectAreaLightUniformsLib.init();
        rectAreaLightReady = true;
      }
      const overheadSoftbox = new THREE.RectAreaLight(0xfff4ea, 2.4, 2.4, 1.8);
      overheadSoftbox.position.set(0, 3.2, 0.55);
      overheadSoftbox.lookAt(0, 0.7, 0);
      scene.add(overheadSoftbox);
    }

    // Dramatic rim lights sculpting compression fabric folds, muscle definition & hair silhouette
    const rimLeft = new THREE.DirectionalLight(0xcbe6ff, 1.95);
    rimLeft.position.set(-2.5, 2.7, -2.6);
    scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight(0xe0efff, 1.45);
    rimRight.position.set(2.4, 2.1, -2.4);
    scene.add(rimRight);

    // Seamless Matte Dark Slate-Charcoal Floor + Soft Radial Contact Shadow
    const floorTextures = createDarkStudioFloorTextures(
      renderer.capabilities.getMaxAnisotropy()
    );
    const floorGeo = new THREE.CircleGeometry(5.6, 64);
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

    const shadowPlaneGeo = new THREE.PlaneGeometry(1.75, 1.95);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      map: floorTextures?.contactShadowAlpha ?? null,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.002, 0);
    scene.add(shadowPlane);

    // Photorealistic Dual-Gender Humanoid Rig
    const rig = createExerciseHumanoidRig({
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      initialGender: activeGenderRef.current,
    });
    rigRef.current = rig;
    scene.add(rig.group);

    // Pre-compile BOTH Male & Female shaders at init so real-time toggle has zero stutter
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
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let softwareTimerId: number | null = null;
    let activeSync: WebGLSync | null = null;
    let disposed = false;
    let simElapsed = 0;
    let lastTimestamp = performance.now();
    let lastPhaseRendered: MovementPhase | null = null;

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

      const rawDt = Math.min(
        (now - lastTimestamp) / 1000,
        isSoftwareGl ? 0.12 : 0.05
      );
      lastTimestamp = now;

      if (isPlayingRef.current) {
        simElapsed += rawDt * speedRef.current;
      }

      const poseRes = applyExercisePose(rig, exercise, simElapsed);
      lastPhaseRef.current = poseRes.phase;

      if (phaseTextRef.current && poseRes.phase !== lastPhaseRendered) {
        lastPhaseRendered = poseRes.phase;
        phaseTextRef.current.textContent =
          phaseDictRef.current[poseRes.phase];
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${Math.round(
          poseRes.repProgress * 100
        )}%`;
      }

      if (cameraTransitionRef.current.active) {
        const dampAlpha = 1 - Math.exp(-7.5 * rawDt);
        camera.position.lerp(cameraTransitionRef.current.targetPos, dampAlpha);
        controls.target.lerp(cameraTransitionRef.current.targetLook, dampAlpha);
        if (
          camera.position.distanceTo(cameraTransitionRef.current.targetPos) <
          0.018
        ) {
          camera.position.copy(cameraTransitionRef.current.targetPos);
          controls.target.copy(cameraTransitionRef.current.targetLook);
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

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
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
      rig.dispose();
      floorGeo.dispose();
      floorMat.dispose();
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
  }, [exercise, cameraSetup]);

  const catStrings = getStrings(lang).catalog;
  const muscleLabel = catStrings.muscles[exercise.muscle];

  const labels =
    lang === 'ar'
      ? {
          play: 'تشغيل',
          pause: 'إيقاف',
          resetView: 'إعادة الزاوية',
          presetIso: '3/4',
          presetSide: 'جانبي',
          presetFront: 'أمامي',
          maleBtn: 'ذكر',
          femaleBtn: 'أنثى',
          hint: 'اسحب للتدوير 360° · قرّب للتكبير',
          targetMuscle: `العضلة المستهدفة: ${muscleLabel}`,
          toggleControls: hudExpanded ? 'إخفاء التحكم' : 'إظهار التحكم',
          fallback:
            'تعذّر تفعيل العرض ثلاثي الأبعاد على هذا المتصفح. يمكنك اتباع نقاط الأداء أدناه.',
        }
      : {
          play: 'Play',
          pause: 'Pause',
          resetView: 'Reset View',
          presetIso: '3/4',
          presetSide: 'Side',
          presetFront: 'Front',
          maleBtn: 'Male',
          femaleBtn: 'Female',
          hint: 'Drag to orbit 360° · Pinch/scroll to zoom',
          targetMuscle: `Target: ${muscleLabel}`,
          toggleControls: hudExpanded ? 'Hide Controls' : 'Show Controls',
          fallback:
            '3D WebGL preview is unavailable on this device. Follow the form cues below.',
        };

  return (
    <div className="relative w-full aspect-[4/3] sm:aspect-video min-h-[300px] rounded-xl overflow-hidden bg-[#12181B] border border-slate-800 select-none">
      {/* Isolated WebGL Mount Container (kept mounted for context recovery) */}
      <div
        ref={mountRef}
        className={webglError ? 'hidden' : 'w-full h-full'}
      />

      {webglError ? (
        <div className="w-full h-full min-h-[300px] p-6 flex items-center justify-center text-center">
          <p className="text-sm text-slate-200 max-w-md">{labels.fallback}</p>
        </div>
      ) : (
        <>
          {/* Top Overlay: Target Muscle + Live Male/Female Toggle + Movement Phase */}
          <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-semibold text-teal-300">
            <span>{labels.targetMuscle}</span>
          </div>

          <div className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#12181B]/95 border border-slate-700/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200">
            <span ref={phaseTextRef}>{PHASE_LABELS[lang].concentric}</span>
            <div className="w-12 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                ref={progressBarRef}
                className="h-full bg-teal-400 transition-none"
                style={{ width: '0%' }}
              />
            </div>
          </div>
        </div>

        {/* Clean Modern Male / Female Switcher (Solid Dark + Emerald-Teal Accent, no backdrop-blur) */}
        <div
          role="group"
          aria-label="3D Character Model"
          className="pointer-events-auto inline-flex items-center gap-1 rounded-xl bg-[#12181B]/95 border border-slate-700/90 p-1 shadow-md"
        >
          <button
            type="button"
            onClick={() => handleManualGenderToggle(Gender.MALE)}
            aria-pressed={activeGender === Gender.MALE}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              activeGender === Gender.MALE
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {labels.maleBtn}
          </button>
          <button
            type="button"
            onClick={() => handleManualGenderToggle(Gender.FEMALE)}
            aria-pressed={activeGender === Gender.FEMALE}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              activeGender === Gender.FEMALE
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {labels.femaleBtn}
          </button>
        </div>
      </div>

      {/* Collapsible Compact Bottom Dock (#12181B Dark Slate Theme) */}
      <div className="absolute bottom-2.5 inset-x-2.5 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
        {hudExpanded && (
          <div className="pointer-events-auto w-full max-w-xl rounded-xl bg-[#12181B]/95 border border-slate-700/80 px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shadow-xl">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? labels.pause : labels.play}
              className="min-h-[42px] min-w-[44px] px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 shrink-0" />
              ) : (
                <Play className="w-4 h-4 shrink-0" />
              )}
              <span>{isPlaying ? labels.pause : labels.play}</span>
            </button>

            <div className="flex items-center gap-1">
              {([0.5, 1, 1.5] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSpeed(val)}
                  className={`min-h-[42px] min-w-[42px] px-2.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    speed === val
                      ? 'bg-[#1e292e] text-teal-300 border border-teal-500/60'
                      : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                  }`}
                >
                  {val}x
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  ['isometric', labels.presetIso],
                  ['side', labels.presetSide],
                  ['front', labels.presetFront],
                ] as const
              ).map(([presetId, text]) => (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => handleSelectPreset(presetId)}
                  className={`min-h-[42px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    activePreset === presetId
                      ? 'bg-teal-700/85 text-white border border-teal-500/70'
                      : 'bg-[#171f23] text-slate-300 hover:bg-[#1e272c] border border-slate-800'
                  }`}
                >
                  {text}
                </button>
              ))}

              <button
                type="button"
                onClick={() => handleSelectPreset(cameraSetup.defaultPreset)}
                aria-label={labels.resetView}
                title={labels.resetView}
                className="min-h-[42px] min-w-[42px] rounded-lg bg-[#171f23] hover:bg-[#1e272c] text-slate-300 border border-slate-800 flex items-center justify-center transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setHudExpanded(false)}
                aria-label={labels.toggleControls}
                title={labels.toggleControls}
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
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? labels.pause : labels.play}
              className="min-h-[40px] min-w-[44px] px-3 rounded-lg bg-[#12181B]/95 border border-slate-700 text-teal-300 flex items-center justify-center"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setHudExpanded(true)}
              aria-label={labels.toggleControls}
              className="min-h-[40px] px-3 rounded-lg bg-[#12181B]/95 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ChevronUp className="w-4 h-4" />
              <span>{labels.toggleControls}</span>
            </button>
          </div>
        )}

            <p className="text-[11px] font-medium text-slate-300/90 bg-[#12181B]/85 px-2.5 py-0.5 rounded-md">
              {labels.hint}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
