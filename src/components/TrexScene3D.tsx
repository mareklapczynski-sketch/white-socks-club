import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import { TREX_BANDS } from '../data/trexExercises';
import { TrexBandColor, TrexExercise } from '../types/training';

interface TrexScene3DProps {
  exercise: TrexExercise;
  selectedBands: TrexBandColor[];
  /** Klasa wysokości kontenera (domyślnie 520 px). */
  heightClass?: string;
  /** Zwinięty panel sterowania na starcie (np. w trybie ćwiczeń). */
  compact?: boolean;
}

type ViewMode = 'exercise' | 'mounting';
type CameraPreset = 'iso' | 'side' | 'front' | 'anchor';

// Pre-allocated math helpers outside render loop (zero GC)
const _vAnchor = new THREE.Vector3();
const _vTargetL = new THREE.Vector3();
const _vTargetR = new THREE.Vector3();
const _vMidL = new THREE.Vector3();
const _vMidR = new THREE.Vector3();
const _camPosTarget = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function tryCreateWebGLRenderer(): THREE.WebGLRenderer | null {
  if (typeof window === 'undefined' || typeof window.WebGL2RenderingContext === 'undefined') {
    return null;
  }

  const attempts: Array<{ antialias: boolean; powerPreference: WebGLPowerPreference }> = [
    { antialias: true, powerPreference: 'default' },
    { antialias: false, powerPreference: 'low-power' },
  ];

  for (const opts of attempts) {
    const canvas = document.createElement('canvas');
    const onCreationError = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextcreationerror', onCreationError, false);

    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: opts.antialias,
        powerPreference: opts.powerPreference,
        failIfMajorPerformanceCaveat: false,
      }) as WebGL2RenderingContext | null;
    } catch {
      gl = null;
    } finally {
      canvas.removeEventListener('webglcontextcreationerror', onCreationError, false);
    }

    if (gl && !gl.isContextLost()) {
      try {
        return new THREE.WebGLRenderer({
          canvas,
          context: gl,
          antialias: opts.antialias,
          powerPreference: opts.powerPreference,
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        return null;
      }
    }
  }

  return null;
}

export const TrexScene3D: React.FC<TrexScene3DProps> = ({ exercise, selectedBands, heightClass = 'h-[520px]', compact = false }) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<ViewMode>('exercise');
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [explode, setExplode] = useState<number>(0.45);
  const [preset, setPreset] = useState<CameraPreset>('iso');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(compact);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [usingCanvasFallback, setUsingCanvasFallback] = useState<boolean>(false);

  // Mutable state refs so UI updates never tear down the 3D loop
  const stateRef = useRef({
    exercise,
    selectedBands,
    mode,
    playing,
    speed,
    explode,
    preset,
    cameraTransitionActive: true,
    orbitYaw: 0.65,
    orbitPitch: 0.34,
  });

  useEffect(() => {
    stateRef.current.exercise = exercise;
    stateRef.current.selectedBands = selectedBands;
    stateRef.current.mode = mode;
    stateRef.current.playing = playing;
    stateRef.current.speed = speed;
    stateRef.current.explode = explode;
    stateRef.current.preset = preset;
  }, [exercise, selectedBands, mode, playing, speed, explode, preset]);

  const triggerPreset = (nextPreset: CameraPreset) => {
    setPreset(nextPreset);
    stateRef.current.preset = nextPreset;
    stateRef.current.cameraTransitionActive = true;
    if (nextPreset === 'side') {
      stateRef.current.orbitYaw = Math.PI / 2;
      stateRef.current.orbitPitch = 0.22;
    } else if (nextPreset === 'front') {
      stateRef.current.orbitYaw = 0.04;
      stateRef.current.orbitPitch = 0.24;
    } else if (nextPreset === 'anchor') {
      stateRef.current.orbitYaw = 0.55;
      stateRef.current.orbitPitch = 0.28;
    } else {
      stateRef.current.orbitYaw = 0.65;
      stateRef.current.orbitPitch = 0.34;
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = tryCreateWebGLRenderer();
    if (!renderer) {
      setUsingCanvasFallback(true);
      return start2DCanvas3DFallback(container, stateRef);
    }

    setUsingCanvasFallback(false);
    const isSoftwareGl = isSoftwareRenderer(renderer.getContext());
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);
    scene.fog = new THREE.FogExp2(0xf1f5f9, 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(2.6, 1.85, 3.1);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    // Studio reflection environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Studio Lighting (Warm key + Cool Hemisphere + Rim)
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.75);
    keyLight.position.set(3.5, 5.2, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.85);
    rimLight.position.set(-3.2, 3.0, -3.0);
    scene.add(rimLight);

    // Orbit Controls
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.7;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 1.0, 0.5);
    controls.addEventListener('start', () => {
      stateRef.current.cameraTransitionActive = false;
    });

    // Materials (varied roughness & metalness >= 0.25 delta)
    const matFloor = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9, metalness: 0.02 });
    const matMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.04 });
    const matWall = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82, metalness: 0.02 });
    const matDoorFrame = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.15 });
    const matDoorPanel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.52, metalness: 0.06 });
    const matSteel = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.18, metalness: 0.92 });
    const matFoam = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.02 });
    const matWebbing = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 });
    const matJersey = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78, metalness: 0.04 });
    const matOrangeAccent = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.1 });
    const matSkin = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.62, metalness: 0.02 });
    const matShoes = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.08 });

    // Procedural floor grid & studio base
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), matFloor);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(12, 24, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = 0.005;
    scene.add(grid);

    const exerciseMat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.018, 2.2), matMat);
    exerciseMat.position.set(0, 0.012, 0.95);
    exerciseMat.receiveShadow = true;
    scene.add(exerciseMat);

    // 1. Composite Door & Wall Assembly (anchored at z = -0.85)
    const doorGroup = new THREE.Group();
    doorGroup.position.set(0, 0, -0.85);
    scene.add(doorGroup);

    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 0.12), matWall);
    wallBack.position.set(0, 1.3, -0.08);
    wallBack.receiveShadow = true;
    doorGroup.add(wallBack);

    const jambLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.16), matDoorFrame);
    jambLeft.position.set(-0.48, 1.075, 0);
    jambLeft.castShadow = true;
    doorGroup.add(jambLeft);

    const jambRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.16), matDoorFrame);
    jambRight.position.set(0.48, 1.075, 0);
    jambRight.castShadow = true;
    doorGroup.add(jambRight);

    const jambTop = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 0.16), matDoorFrame);
    jambTop.position.set(0, 2.11, 0);
    jambTop.castShadow = true;
    doorGroup.add(jambTop);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.04, 0.06), matDoorPanel);
    doorPanel.position.set(0, 1.03, 0);
    doorPanel.castShadow = true;
    doorPanel.receiveShadow = true;
    doorGroup.add(doorPanel);

    const doorHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 16), matSteel);
    doorHandle.rotation.z = Math.PI / 2;
    doorHandle.position.set(0.32, 1.02, 0.06);
    doorGroup.add(doorHandle);

    // 2. TREX Door Anchor & Exploded Mounting Rig Group
    const anchorGroup = new THREE.Group();
    scene.add(anchorGroup);

    const anchorStopper = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 24), matFoam);
    anchorStopper.rotation.x = Math.PI / 2;
    anchorGroup.add(anchorStopper);

    const anchorWebbing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.14), matWebbing);
    anchorGroup.add(anchorWebbing);

    const anchorDRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 12, 24), matSteel);
    anchorGroup.add(anchorDRing);

    // Exploded mounting demonstration group (Carabiner + Band stack + Attachment)
    const mountingRigGroup = new THREE.Group();
    scene.add(mountingRigGroup);

    const carabinerA = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 10, 20), matSteel);
    carabinerA.scale.set(0.75, 1.35, 1);
    mountingRigGroup.add(carabinerA);

    const carabinerB = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 10, 20), matSteel);
    carabinerB.scale.set(0.75, 1.35, 1);
    mountingRigGroup.add(carabinerB);

    const mountBandMeshes: THREE.Mesh[] = [];
    const bandMatMap = new Map<TrexBandColor, THREE.MeshStandardMaterial>();
    for (const spec of TREX_BANDS) {
      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(spec.hex),
        roughness: 0.42,
        metalness: 0.05,
      });
      bandMatMap.set(spec.id, m);

      const tubeGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.34, 16);
      tubeGeo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(tubeGeo, m);
      mesh.castShadow = true;
      mountingRigGroup.add(mesh);
      mountBandMeshes.push(mesh);
    }

    const handleRig = new THREE.Group();
    const handleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.007, 10, 24, Math.PI), matWebbing);
    handleStrap.rotation.x = Math.PI / 2;
    const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 20), matFoam);
    handleGrip.rotation.z = Math.PI / 2;
    handleGrip.position.z = 0.055;
    handleRig.add(handleStrap, handleGrip);
    mountingRigGroup.add(handleRig);

    const ankleRig = new THREE.Group();
    const ankleCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.07, 24, 1, true), matWebbing);
    ankleCuff.material = matWebbing.clone();
    ankleCuff.material.side = THREE.DoubleSide;
    const ankleRing = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 10, 20), matSteel);
    ankleRing.position.set(0, 0, -0.052);
    ankleRig.add(ankleCuff, ankleRing);
    mountingRigGroup.add(ankleRig);

    // 3. Articulated 12-Part 3D Cyclist Athlete Model
    const athleteGroup = new THREE.Group();
    athleteGroup.position.set(0, 0, 0.85);
    scene.add(athleteGroup);

    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.94, 0);
    athleteGroup.add(pelvis);

    const pelvisMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.17), matJersey);
    pelvisMesh.castShadow = true;
    pelvis.add(pelvisMesh);

    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.07, 0);
    pelvis.add(torsoPivot);

    const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.42, 20), matJersey);
    torsoMesh.position.set(0, 0.22, 0);
    torsoMesh.castShadow = true;
    torsoPivot.add(torsoMesh);

    const jerseyStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.138, 0.06, 20), matOrangeAccent);
    jerseyStripe.position.set(0, 0.31, 0);
    torsoPivot.add(jerseyStripe);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.46, 0);
    torsoPivot.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 16), matSkin);
    neck.position.set(0, 0.03, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 24), matSkin);
    head.position.set(0, 0.14, 0);
    head.castShadow = true;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.108, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      matOrangeAccent
    );
    cap.position.set(0, 0.145, 0);
    headPivot.add(neck, head, cap);

    function createArm(side: -1 | 1) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.19, 0.39, 0);
      torsoPivot.add(shoulder);

      const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), matJersey);
      shoulder.add(shoulderJoint);

      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.26, 16), matJersey);
      upperArm.position.set(0, -0.13, 0);
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.26, 0);
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.24, 16), matSkin);
      forearm.position.set(0, -0.12, 0);
      forearm.castShadow = true;
      elbow.add(forearm);

      const hand = new THREE.Group();
      hand.position.set(0, -0.25, 0);
      elbow.add(hand);

      const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 14), matSkin);
      hand.add(handMesh);

      const handGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 14), matFoam);
      handGrip.rotation.z = Math.PI / 2;
      hand.add(handGrip);

      return { shoulder, elbow, hand, handGrip };
    }

    const leftArm = createArm(-1);
    const rightArm = createArm(1);

    function createLeg(side: -1 | 1) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.095, -0.04, 0);
      pelvis.add(hip);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.42, 18), matJersey);
      thigh.position.set(0, -0.21, 0);
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.035, 0.40, 18), matSkin);
      shin.position.set(0, -0.20, 0);
      shin.castShadow = true;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.40, 0);
      knee.add(ankle);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.065, 0.19), matShoes);
      shoe.position.set(0, -0.03, -0.035);
      shoe.castShadow = true;
      ankle.add(shoe);

      const ankleBandRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.042, 0.01, 10, 20),
        matOrangeAccent
      );
      ankleBandRing.rotation.x = Math.PI / 2;
      ankleBandRing.position.set(0, 0.03, 0);
      ankle.add(ankleBandRing);

      return { hip, knee, ankle, ankleBandRing };
    }

    const leftLeg = createLeg(-1);
    const rightLeg = createLeg(1);

    const dynamicBandGroup = new THREE.Group();
    scene.add(dynamicBandGroup);

    const activeBandLeft = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 1)),
        12,
        0.0085,
        10,
        false
      ),
      bandMatMap.get('red')!
    );
    const activeBandRight = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 1)),
        12,
        0.0085,
        10,
        false
      ),
      bandMatMap.get('red')!
    );
    activeBandLeft.castShadow = true;
    activeBandRight.castShadow = true;
    dynamicBandGroup.add(activeBandLeft, activeBandRight);

    let animTime = 0;
    let lastTimestamp = performance.now();
    let frameId = 0;
    let disposed = false;

    const updateDynamicTube = (
      mesh: THREE.Mesh,
      start: THREE.Vector3,
      mid: THREE.Vector3,
      end: THREE.Vector3
    ) => {
      mid.copy(start).lerp(end, 0.5);
      mid.y -= 0.04;
      const curve = new THREE.QuadraticBezierCurve3(start.clone(), mid.clone(), end.clone());
      const newGeo = new THREE.TubeGeometry(curve, 14, 0.009, 8, false);
      mesh.geometry.dispose();
      mesh.geometry = newGeo;
    };

    const resetAthletePose = () => {
      athleteGroup.position.set(0, 0, 0.85);
      athleteGroup.rotation.set(0, 0, 0);
      pelvis.position.set(0, 0.94, 0);
      pelvis.rotation.set(0, 0, 0);
      torsoPivot.rotation.set(0, 0, 0);
      headPivot.rotation.set(0, 0, 0);
      leftArm.shoulder.rotation.set(0, 0, 0.08);
      leftArm.elbow.rotation.set(0, 0, 0);
      rightArm.shoulder.rotation.set(0, 0, -0.08);
      rightArm.elbow.rotation.set(0, 0, 0);
      leftLeg.hip.rotation.set(0, 0, 0);
      leftLeg.knee.rotation.set(0, 0, 0);
      rightLeg.hip.rotation.set(0, 0, 0);
      rightLeg.knee.rotation.set(0, 0, 0);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 75);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      const s = stateRef.current;
      if (s.playing && s.mode === 'exercise') {
        animTime += dt * s.speed;
      }

      const phase = (Math.sin(animTime * 2.1 - Math.PI / 2) + 1) * 0.5;

      const anchorY =
        s.exercise.anchorHeight === 'top'
          ? 2.02
          : s.exercise.anchorHeight === 'chest'
            ? 1.3
            : s.exercise.anchorHeight === 'low'
              ? 0.16
              : 0.03;

      const isUnderfoot = s.exercise.anchorHeight === 'underfoot';
      anchorGroup.visible = !isUnderfoot;
      anchorGroup.position.set(0, anchorY, -0.85);
      anchorStopper.position.set(0, 0, -0.055);
      anchorWebbing.position.set(0, 0, 0.04);
      anchorDRing.position.set(0, 0, 0.115);

      const primaryColor = s.selectedBands[0] || 'red';
      const secondaryColor = s.selectedBands[1] || primaryColor;
      const matL = bandMatMap.get(primaryColor) || bandMatMap.get('red')!;
      const matR = bandMatMap.get(secondaryColor) || matL;
      activeBandLeft.material = matL;
      activeBandRight.material = matR;

      const isMounting = s.mode === 'mounting';
      athleteGroup.visible = !isMounting;
      dynamicBandGroup.visible = !isMounting;
      mountingRigGroup.visible = isMounting;

      if (isMounting) {
        const baseZ = isUnderfoot ? 0.2 : -0.73;
        const baseY = isUnderfoot ? 0.15 : anchorY;
        const ex = s.explode;

        mountingRigGroup.position.set(0, baseY, baseZ);
        carabinerA.position.set(0, 0, 0.06 + ex * 0.16);

        TREX_BANDS.forEach((b, idx) => {
          const mesh = mountBandMeshes[idx];
          const isSelected = s.selectedBands.includes(b.id);
          mesh.visible = isSelected;
          if (isSelected) {
            const selIdx = s.selectedBands.indexOf(b.id);
            const spreadX = (selIdx - (s.selectedBands.length - 1) / 2) * (0.03 + ex * 0.035);
            mesh.position.set(spreadX, 0, 0.28 + ex * 0.36);
          }
        });

        carabinerB.position.set(0, 0, 0.50 + ex * 0.56);
        const useHandles = s.exercise.attachment === 'handles';
        handleRig.visible = useHandles;
        ankleRig.visible = !useHandles;
        handleRig.position.set(0, 0, 0.62 + ex * 0.78);
        ankleRig.position.set(0, 0, 0.62 + ex * 0.78);
      } else {
        resetAthletePose();
        const anim = s.exercise.animationType;
        const useHandles = s.exercise.attachment === 'handles';
        leftArm.handGrip.visible = useHandles;
        rightArm.handGrip.visible = useHandles && anim !== 'pallof';
        leftLeg.ankleBandRing.visible = !useHandles;
        rightLeg.ankleBandRing.visible = false;

        if (anim === 'row') {
          athleteGroup.rotation.y = Math.PI;
          torsoPivot.rotation.x = 0.18;
          leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(1.25, 0.1, phase);
          rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(1.25, 0.1, phase);
          leftArm.elbow.rotation.x = THREE.MathUtils.lerp(0.15, 1.45, phase);
          rightArm.elbow.rotation.x = THREE.MathUtils.lerp(0.15, 1.45, phase);
        } else if (anim === 'face_pull') {
          athleteGroup.rotation.y = Math.PI;
          torsoPivot.rotation.x = -0.08;
          leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(1.7, 1.15, phase);
          rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(1.7, 1.15, phase);
          leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(0.15, 0.9, phase);
          rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(-0.15, -0.9, phase);
          leftArm.elbow.rotation.x = THREE.MathUtils.lerp(0.15, 1.55, phase);
          rightArm.elbow.rotation.x = THREE.MathUtils.lerp(0.15, 1.55, phase);
        } else if (anim === 'pallof') {
          athleteGroup.rotation.y = Math.PI / 2;
          leftLeg.knee.rotation.x = 0.18;
          rightLeg.knee.rotation.x = 0.18;
          leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(0.55, 1.45, phase);
          rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(0.55, 1.45, phase);
          leftArm.shoulder.rotation.z = -0.22;
          rightArm.shoulder.rotation.z = 0.22;
          leftArm.elbow.rotation.x = THREE.MathUtils.lerp(1.5, 0.15, phase);
          rightArm.elbow.rotation.x = THREE.MathUtils.lerp(1.5, 0.15, phase);
        } else if (anim === 'chest_press') {
          athleteGroup.rotation.y = 0;
          leftLeg.hip.rotation.x = -0.28;
          rightLeg.hip.rotation.x = 0.25;
          leftLeg.knee.rotation.x = 0.3;
          torsoPivot.rotation.x = 0.14;
          leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(0.25, 1.38, phase);
          rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(0.25, 1.38, phase);
          leftArm.elbow.rotation.x = THREE.MathUtils.lerp(1.45, 0.1, phase);
          rightArm.elbow.rotation.x = THREE.MathUtils.lerp(1.45, 0.1, phase);
        } else if (anim === 'hip_abduction') {
          athleteGroup.rotation.y = -Math.PI / 2;
          leftLeg.hip.rotation.z = THREE.MathUtils.lerp(0.05, 0.65, phase);
          rightArm.shoulder.rotation.z = -0.4;
        } else if (anim === 'hip_flexor') {
          athleteGroup.rotation.y = 0;
          torsoPivot.rotation.x = 0.12;
          leftLeg.hip.rotation.x = THREE.MathUtils.lerp(-0.08, 1.35, phase);
          leftLeg.knee.rotation.x = THREE.MathUtils.lerp(0.1, -1.35, phase);
          rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(0.1, 0.55, phase);
        } else if (anim === 'kickback') {
          athleteGroup.rotation.y = Math.PI;
          torsoPivot.rotation.x = 0.22;
          leftLeg.hip.rotation.x = THREE.MathUtils.lerp(0.05, -0.68, phase);
        } else if (anim === 'rdl') {
          athleteGroup.rotation.y = 0;
          pelvis.position.y = THREE.MathUtils.lerp(0.89, 0.94, phase);
          torsoPivot.rotation.x = THREE.MathUtils.lerp(1.05, 0.06, phase);
          leftLeg.hip.rotation.x = THREE.MathUtils.lerp(0.22, 0.04, phase);
          rightLeg.hip.rotation.x = THREE.MathUtils.lerp(0.22, 0.04, phase);
          leftLeg.knee.rotation.x = THREE.MathUtils.lerp(-0.22, -0.05, phase);
          rightLeg.knee.rotation.x = THREE.MathUtils.lerp(-0.22, -0.05, phase);
          leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(-0.9, 0.05, phase);
          rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(-0.9, 0.05, phase);
        }

        athleteGroup.updateMatrixWorld(true);

        if (isUnderfoot) {
          _vAnchor.set(-0.12, 0.03, 0.85);
          leftArm.hand.getWorldPosition(_vTargetL);
          updateDynamicTube(activeBandLeft, _vAnchor, _vMidL, _vTargetL);

          _vAnchor.set(0.12, 0.03, 0.85);
          rightArm.hand.getWorldPosition(_vTargetR);
          activeBandRight.visible = true;
          updateDynamicTube(activeBandRight, _vAnchor, _vMidR, _vTargetR);
        } else {
          _vAnchor.set(0, anchorY, -0.73);
          if (useHandles) {
            leftArm.hand.getWorldPosition(_vTargetL);
            updateDynamicTube(activeBandLeft, _vAnchor, _vMidL, _vTargetL);
            if (anim === 'pallof') {
              activeBandRight.visible = false;
            } else {
              activeBandRight.visible = true;
              rightArm.hand.getWorldPosition(_vTargetR);
              updateDynamicTube(activeBandRight, _vAnchor, _vMidR, _vTargetR);
            }
          } else {
            leftLeg.ankle.getWorldPosition(_vTargetL);
            updateDynamicTube(activeBandLeft, _vAnchor, _vMidL, _vTargetL);
            activeBandRight.visible = false;
          }
        }
      }

      if (s.cameraTransitionActive) {
        if (s.mode === 'mounting' || s.preset === 'anchor') {
          const focusY = s.exercise.anchorHeight === 'underfoot' ? 0.25 : anchorY;
          const focusZ = s.exercise.anchorHeight === 'underfoot' ? 0.45 : -0.35;
          _camLookTarget.set(0, focusY, focusZ);
          _camPosTarget.set(0.85, focusY + 0.35, focusZ + 1.05);
        } else if (s.preset === 'side') {
          _camLookTarget.set(0, 0.95, 0.2);
          _camPosTarget.set(3.2, 1.35, 0.25);
        } else if (s.preset === 'front') {
          _camLookTarget.set(0, 1.0, 0.3);
          _camPosTarget.set(0.05, 1.4, 3.25);
        } else {
          _camLookTarget.set(0, 0.95, 0.2);
          _camPosTarget.set(2.45, 1.75, 2.75);
        }

        const dampFactor = 1 - Math.exp(-6.5 * dt);
        camera.position.lerp(_camPosTarget, dampFactor);
        controls.target.lerp(_camLookTarget, dampFactor);

        if (camera.position.distanceTo(_camPosTarget) < 0.015) {
          s.cameraTransitionActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => {
          lastTimestamp = performance.now();
          tick(lastTimestamp);
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []);

  const switchMode = (nextMode: ViewMode) => {
    setMode(nextMode);
    stateRef.current.mode = nextMode;
    stateRef.current.cameraTransitionActive = true;
    if (nextMode === 'mounting') {
      triggerPreset('anchor');
    } else {
      triggerPreset('iso');
    }
  };

  return (
    <div className={`relative w-full ${heightClass} rounded-xl border border-line bg-slate-100 overflow-hidden select-none`}>
      {/* Isolated 3D mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 bg-slate-900/90 text-white flex flex-col items-center justify-center p-6 text-center">
          <p className="text-sm font-semibold">Kontekst grafiki 3D został wstrzymany.</p>
          <p className="mt-1 text-xs text-slate-300">Odśwież stronę, aby przywrócić model 3D.</p>
        </div>
      )}

      {/* Minimal Top-Left Spec Label (no backdrop-filter over 3D viewport) */}
      <div className="absolute top-4 left-4 pointer-events-none bg-slate-900/90 text-white px-3.5 py-2 rounded-lg border border-slate-700/80">
        <div className="text-xs font-semibold">{exercise.title}</div>
        <div className="text-[11px] text-slate-300 font-mono-tabular">
          {mode === 'mounting' ? 'Tryb montażu kotwicy 3D' : 'Symulacja ruchu 3D'} · {exercise.tempo}
          {usingCanvasFallback ? ' · Tryb Canvas 3D' : ''}
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 transition-transform duration-200 ${
          dockCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-4 translate-y-0'
        }`}
        style={{ maxWidth: 'min(920px, 95%)' }}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-slate-900 text-slate-200 rounded-t-lg border border-b-0 border-slate-700 hover:text-white whitespace-nowrap"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Pokaż sterowanie 3D' : 'Ukryj sterowanie'}</span>
          </button>
        </div>

        <div className="bg-slate-900/95 text-white border border-slate-700 rounded-xl px-3.5 py-2.5 shadow-lg flex flex-wrap items-center justify-center gap-3 text-xs">
          {/* Mode Switcher */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => switchMode('exercise')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                mode === 'exercise' ? 'bg-orange-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Ćwiczenie 3D
            </button>
            <button
              type="button"
              onClick={() => switchMode('mounting')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                mode === 'mounting' ? 'bg-orange-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Montaż taśmy 3D
            </button>
          </div>

          {/* Playback or Exploded Slider */}
          {mode === 'exercise' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-md whitespace-nowrap"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pauza' : 'Start'}</span>
              </button>

              <div className="flex items-center gap-1 bg-slate-800 rounded-md p-0.5 font-mono-tabular">
                {[0.5, 1, 1.5].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className={`px-2 py-0.5 rounded text-[11px] ${
                      speed === sp ? 'bg-slate-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="trex-explode" className="text-[11px] text-slate-300 whitespace-nowrap">
                Rozstrzał elementów:
              </label>
              <input
                id="trex-explode"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explode}
                onChange={(e) => setExplode(Number(e.target.value))}
                className="w-24 accent-orange-500"
              />
            </div>
          )}

          {/* Camera Presets */}
          <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-0.5">
            {(
              [
                { id: 'iso', label: 'Izometria' },
                { id: 'side', label: 'Bok' },
                { id: 'front', label: 'Przód' },
                { id: 'anchor', label: 'Kotwica' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => triggerPreset(cam.id)}
                className={`px-2 py-1 rounded-md text-[11px] whitespace-nowrap ${
                  preset === cam.id ? 'bg-slate-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {cam.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => triggerPreset('iso')}
              className="p-1 text-slate-300 hover:text-white"
              title="Resetuj kamerę"
              aria-label="Resetuj kamerę"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Interactive 3D-projected 2D Canvas fallback when WebGL context creation is unavailable
function start2DCanvas3DFallback(
  container: HTMLDivElement,
  stateRef: React.MutableRefObject<{
    exercise: TrexExercise;
    selectedBands: TrexBandColor[];
    mode: ViewMode;
    playing: boolean;
    speed: number;
    explode: number;
    preset: CameraPreset;
    orbitYaw: number;
    orbitPitch: number;
  }>
): () => void {
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.cursor = 'grab';
  container.innerHTML = '';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let animTime = 0;
  let lastTs = performance.now();
  let rafId = 0;
  let disposed = false;

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.style.cursor = 'grabbing';
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    stateRef.current.orbitYaw += dx * 0.008;
    stateRef.current.orbitPitch = Math.max(0.08, Math.min(0.95, stateRef.current.orbitPitch + dy * 0.006));
  };
  const onPointerUp = () => {
    dragging = false;
    canvas.style.cursor = 'grab';
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  type Vec3 = [number, number, number];
  const project = (p: Vec3, yaw: number, pitch: number, w: number, h: number, zoom: number, focusY: number, focusZ: number) => {
    const x = p[0];
    const y = p[1] - focusY;
    const z = p[2] - focusZ;

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;

    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;

    const dist = 4.2;
    const scale = (zoom * Math.min(w, h)) / Math.max(1.2, dist + z2);
    return {
      x: w / 2 + x1 * scale,
      y: h / 2 - y2 * scale,
      z: z2,
      s: scale,
    };
  };

  const drawSeg = (
    a: Vec3,
    b: Vec3,
    color: string,
    lw: number,
    yaw: number,
    pitch: number,
    w: number,
    h: number,
    zoom: number,
    fy: number,
    fz: number
  ) => {
    if (!ctx) return;
    const pa = project(a, yaw, pitch, w, h, zoom, fy, fz);
    const pb = project(b, yaw, pitch, w, h, zoom, fy, fz);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  };

  const render = (now: number) => {
    if (disposed || !ctx) return;
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 520;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const s = stateRef.current;
    if (s.playing && s.mode === 'exercise') {
      animTime += dt * s.speed;
    }
    const phase = (Math.sin(animTime * 2.1 - Math.PI / 2) + 1) * 0.5;

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);

    const anchorY =
      s.exercise.anchorHeight === 'top'
        ? 2.02
        : s.exercise.anchorHeight === 'chest'
          ? 1.3
          : s.exercise.anchorHeight === 'low'
            ? 0.16
            : 0.03;
    const isUnderfoot = s.exercise.anchorHeight === 'underfoot';
    const isMounting = s.mode === 'mounting';

    const zoom = isMounting || s.preset === 'anchor' ? 1.55 : 1.05;
    const fy = isMounting || s.preset === 'anchor' ? (isUnderfoot ? 0.35 : anchorY * 0.8) : 0.95;
    const fz = isMounting || s.preset === 'anchor' ? -0.35 : 0.15;

    // Floor grid
    for (let g = -2; g <= 2; g += 0.5) {
      drawSeg([g, 0, -1.5], [g, 0, 2.0], '#cbd5e1', 1, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
    }
    for (let gz = -1.5; gz <= 2.0; gz += 0.5) {
      drawSeg([-2, 0, gz], [2, 0, gz], '#cbd5e1', 1, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
    }

    // Door frame & panel at z = -0.85
    drawSeg([-0.46, 0, -0.85], [-0.46, 2.1, -0.85], '#1e293b', 7, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
    drawSeg([0.46, 0, -0.85], [0.46, 2.1, -0.85], '#1e293b', 7, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
    drawSeg([-0.46, 2.1, -0.85], [0.46, 2.1, -0.85], '#1e293b', 7, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
    drawSeg([-0.4, 0.04, -0.85], [0.4, 0.04, -0.85], '#94a3b8', 3, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);

    // Door anchor
    if (!isUnderfoot) {
      drawSeg([0, anchorY, -0.88], [0, anchorY, -0.73], '#0f172a', 6, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      const pRing = project([0, anchorY, -0.73], s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pRing.x, pRing.y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    const primaryColor = TREX_BANDS.find((b) => b.id === (s.selectedBands[0] || 'red'))?.hex || '#ef4444';

    if (isMounting) {
      const baseZ = isUnderfoot ? 0.15 : -0.73;
      const baseY = isUnderfoot ? 0.18 : anchorY;
      const ex = s.explode;
      const bandStartZ = baseZ + 0.15 + ex * 0.2;
      const bandEndZ = bandStartZ + 0.35 + ex * 0.15;

      drawSeg([0, baseY, baseZ], [0, baseY, bandStartZ], '#64748b', 4, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      s.selectedBands.forEach((bId, idx) => {
        const hex = TREX_BANDS.find((b) => b.id === bId)?.hex || '#ef4444';
        const ox = (idx - (s.selectedBands.length - 1) / 2) * (0.04 + ex * 0.05);
        drawSeg([ox, baseY, bandStartZ], [ox, baseY, bandEndZ], hex, 6, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      });
      drawSeg([0, baseY, bandEndZ], [0, baseY, bandEndZ + 0.18 + ex * 0.18], '#0f172a', 7, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
    } else {
      // Simplified articulated cyclist figure
      const anim = s.exercise.animationType;
      const az = 0.85;
      const pull = (1 - phase) * 0.28;
      const forward = anim === 'chest_press' || anim === 'hip_flexor' || anim === 'rdl';
      const dirZ = forward ? 1 : -1;

      const hipL: Vec3 = [-0.1, 0.94, az];
      const hipR: Vec3 = [0.1, 0.94, az];
      const shL: Vec3 = [-0.18, 1.38, az + (anim === 'rdl' ? (1 - phase) * 0.25 : 0)];
      const shR: Vec3 = [0.18, 1.38, az + (anim === 'rdl' ? (1 - phase) * 0.25 : 0)];
      const head: Vec3 = [0, anim === 'rdl' ? 1.5 + phase * 0.15 : 1.63, az + (anim === 'rdl' ? (1 - phase) * 0.3 : 0)];

      const footL: Vec3 =
        anim === 'hip_abduction'
          ? [-0.15 - phase * 0.35, 0.05 + phase * 0.22, az]
          : anim === 'hip_flexor'
            ? [-0.1, 0.05 + phase * 0.42, az + phase * 0.25]
            : anim === 'kickback'
              ? [-0.1, 0.05 + phase * 0.25, az + phase * 0.38]
              : [-0.1, 0.05, az];
      const footR: Vec3 = [0.1, 0.05, az];

      const handL: Vec3 =
        s.exercise.attachment === 'ankle_straps'
          ? [-0.24, 1.05, az]
          : anim === 'rdl'
            ? [-0.18, 0.4 + phase * 0.48, az + 0.12]
            : [-0.18, 1.2 + (anim === 'face_pull' ? 0.15 : 0), az + dirZ * (0.25 + pull)];
      const handR: Vec3 =
        s.exercise.attachment === 'ankle_straps'
          ? [0.24, 1.05, az]
          : anim === 'rdl'
            ? [0.18, 0.4 + phase * 0.48, az + 0.12]
            : [0.18, 1.2 + (anim === 'face_pull' ? 0.15 : 0), az + dirZ * (0.25 + pull)];

      // Bands
      const anchorPt: Vec3 = isUnderfoot ? [0, 0.03, az] : [0, anchorY, -0.73];
      if (s.exercise.attachment === 'ankle_straps') {
        drawSeg(anchorPt, footL, primaryColor, 4, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      } else {
        drawSeg(anchorPt, handL, primaryColor, 4, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
        drawSeg(anchorPt, handR, primaryColor, 4, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      }

      // Skeleton
      drawSeg(hipL, footL, '#0f172a', 8, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      drawSeg(hipR, footR, '#0f172a', 8, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      drawSeg(hipL, hipR, '#0f172a', 10, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      drawSeg([0, 0.94, az], [0, shL[1], shL[2]], '#0f172a', 14, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      drawSeg(shL, shR, '#ea580c', 8, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      drawSeg(shL, handL, '#e6b89c', 6, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      drawSeg(shR, handR, '#e6b89c', 6, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);

      const ph = project(head, s.orbitYaw, s.orbitPitch, w, h, zoom, fy, fz);
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(ph.x, ph.y, 13, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(render);
  };

  rafId = requestAnimationFrame(render);
  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
  };
}
