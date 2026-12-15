import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { chooseAvatarAnimationClip } from '../rendering/animationSelection';
import { assessGlbModelStats, morphIndex } from '../rendering/avatarModelValidation';
import {
  captureAvatarGpuEnvironment,
  resolveAvatarGraphicsQuality,
  type AvatarGraphicsProfile,
  type AvatarQualityPreset,
} from '../rendering/avatarQuality';
import type { AvatarState } from '../types/dpc';
import type { ResolvedAvatarContext } from '../utils/avatarContextEngine';

interface HecateAvatar3DProps {
  state: AvatarState;
  mode: 'full' | 'bust';
  renderQuality?: AvatarQualityPreset;
  context: ResolvedAvatarContext;
  accentHex?: string;
  paused?: boolean;
  customGlbUrl?: string | null;
  audioLevelRef?: MutableRefObject<number>;
  onCustomModelError?: (msg: string) => void;
  className?: string;
  resetSignal?: number;
}

const _dummy = new THREE.Object3D();
const _targetCam = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _accentColor = new THREE.Color();
const _bgColor = new THREE.Color();
const _keyColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createAlderTorsoTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;

  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const actx = albedo.getContext('2d')!;

  const grad = actx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#ba8868');
  grad.addColorStop(0.5, '#af7d5e');
  grad.addColorStop(1, '#98674b');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, w, h);

  const shade = (x: number, y: number, rx: number, ry: number, alpha: number, light = false) => {
    actx.save();
    actx.translate(x, y);
    actx.scale(rx, ry);
    const rg = actx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    rg.addColorStop(0, light ? `rgba(240,204,178,${alpha})` : `rgba(68,40,25,${alpha})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = rg;
    actx.beginPath();
    actx.arc(0, 0, 1, 0, Math.PI * 2);
    actx.fill();
    actx.restore();
  };

  // Sculpted pectoral & abdominal contours centered at u = 0.5
  shade(212, 168, 58, 38, 0.22, true);
  shade(300, 168, 58, 38, 0.22, true);
  shade(212, 206, 58, 16, 0.28, false);
  shade(300, 206, 58, 16, 0.28, false);
  shade(256, 280, 10, 130, 0.26, false);
  for (let row = 0; row < 3; row += 1) {
    const ry = 258 + row * 48;
    shade(228, ry, 24, 18, 0.16, true);
    shade(284, ry, 24, 18, 0.16, true);
  }

  // Thick dark chest hair tapering into a pronounced abdominal trail (Alder likeness)
  const hairPatch = (x: number, y: number, rx: number, ry: number, alpha: number) => {
    actx.save();
    actx.translate(x, y);
    actx.scale(rx, ry);
    const rg = actx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    rg.addColorStop(0, `rgba(24,18,14,${alpha})`);
    rg.addColorStop(0.65, `rgba(28,21,16,${alpha * 0.55})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    actx.fillStyle = rg;
    actx.beginPath();
    actx.arc(0, 0, 1, 0, Math.PI * 2);
    actx.fill();
    actx.restore();
  };
  hairPatch(218, 174, 52, 34, 0.62);
  hairPatch(294, 174, 52, 34, 0.62);
  hairPatch(256, 194, 30, 46, 0.68);
  hairPatch(256, 295, 16, 95, 0.54);
  hairPatch(256, 405, 20, 56, 0.62);

  // Fine hair texture strokes across chest & abdominal trail
  actx.strokeStyle = 'rgba(20, 15, 12, 0.42)';
  actx.lineWidth = 1.4;
  for (let i = 0; i < 240; i += 1) {
    const isTrail = i > 175;
    const cx = isTrail
      ? 256 + (((i * 29) % 30) - 15)
      : 256 + (((i * 53) % 160) - 80);
    const cy = isTrail
      ? 220 + ((i * 37) % 210)
      : 140 + ((i * 41) % 82);
    actx.beginPath();
    actx.moveTo(cx, cy);
    actx.lineTo(cx + ((i % 5) - 2) * 2.5, cy + 7);
    actx.stroke();
  }

  // Small dark right-hip/pelvic marking
  actx.strokeStyle = 'rgba(18, 16, 15, 0.78)';
  actx.lineWidth = 4;
  actx.beginPath();
  actx.arc(192, 438, 10, 0.3, Math.PI * 1.45);
  actx.stroke();

  // Emissive emerald botanical rune mask
  const emis = document.createElement('canvas');
  emis.width = w;
  emis.height = h;
  const ectx = emis.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const drawRunes = (ctx: CanvasRenderingContext2D, stroke: string, width: number, glow: number) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = stroke;
    ctx.shadowBlur = glow;

    // Sweeping upper-chest emerald geometric lines matching Alder's photo
    ctx.beginPath();
    ctx.moveTo(166, 128);
    ctx.quadraticCurveTo(194, 160, 214, 188);
    ctx.moveTo(346, 128);
    ctx.quadraticCurveTo(318, 160, 298, 188);
    ctx.stroke();

    // Rib & oblique glowing geometric botanical vines
    ctx.beginPath();
    ctx.moveTo(186, 232);
    ctx.quadraticCurveTo(212, 266, 198, 304);
    ctx.moveTo(206, 260);
    ctx.lineTo(222, 272);
    ctx.moveTo(192, 336);
    ctx.quadraticCurveTo(216, 368, 206, 408);

    ctx.moveTo(326, 232);
    ctx.quadraticCurveTo(300, 266, 314, 304);
    ctx.moveTo(306, 260);
    ctx.lineTo(290, 272);
    ctx.moveTo(320, 336);
    ctx.quadraticCurveTo(296, 368, 306, 408);
    ctx.stroke();

    ctx.restore();
  };

  drawRunes(actx, '#5ce08b', 3.5, 4);
  drawRunes(ectx, '#4ade80', 4.8, 12);

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emis);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

function createAlderFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c08e6e');
  grad.addColorStop(0.55, '#b68364');
  grad.addColorStop(1, '#98684c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Full, neatly shaped dark brown/black beard & sideburns (centered at u = 0.5)
  ctx.fillStyle = '#181310';
  ctx.beginPath();
  ctx.moveTo(126, 232);
  ctx.quadraticCurveTo(160, 298, 204, 314);
  ctx.quadraticCurveTo(256, 304, 308, 314);
  ctx.quadraticCurveTo(352, 298, 386, 232);
  ctx.lineTo(400, 415);
  ctx.quadraticCurveTo(256, 510, 112, 415);
  ctx.closePath();
  ctx.fill();

  // Soft cheek fade gradient into beard
  const beardFade = ctx.createLinearGradient(0, 265, 0, 345);
  beardFade.addColorStop(0, 'rgba(24,19,16,0)');
  beardFade.addColorStop(1, 'rgba(24,19,16,0.92)');
  ctx.fillStyle = beardFade;
  ctx.fillRect(130, 265, 252, 80);

  // Mustache arch & composed mouth slit
  ctx.fillStyle = '#140f0c';
  ctx.beginPath();
  ctx.ellipse(256, 330, 46, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(130, 74, 62, 0.85)';
  ctx.beginPath();
  ctx.ellipse(256, 344, 24, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Strong, watchful dark eyebrows
  ctx.strokeStyle = '#1a1410';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(188, 224);
  ctx.quadraticCurveTo(216, 214, 242, 226);
  ctx.moveTo(270, 226);
  ctx.quadraticCurveTo(296, 214, 324, 224);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createMossyBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#36291e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 150; i += 1) {
    const x = (i * 37) % 256;
    const tone = i % 4 === 0 ? '#231911' : i % 4 === 1 ? '#4a3928' : '#2f2318';
    ctx.strokeStyle = tone;
    ctx.lineWidth = 1.6 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + ((i % 7) - 3) * 4, 85, x - ((i % 5) - 2) * 4, 170, x, 256);
    ctx.stroke();
  }
  // Organic woodland moss patches
  for (let i = 0; i < 28; i += 1) {
    const mx = (i * 61) % 256;
    const my = (i * 89) % 256;
    const r = 10 + (i % 16);
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, r);
    mg.addColorStop(0, 'rgba(62, 102, 52, 0.72)');
    mg.addColorStop(1, 'rgba(62, 102, 52, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPedestalShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  g.addColorStop(0, 'rgba(0,0,0,0.7)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function disposeObject3D(root: THREE.Object3D) {
  const seenGeometries = new Set<THREE.BufferGeometry>();
  const seenMaterials = new Set<THREE.Material>();
  const seenTextures = new Set<THREE.Texture>();
  const textureSlots = [
    'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap',
    'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap',
    'clearcoatMap', 'clearcoatNormalMap', 'transmissionMap',
    'sheenColorMap', 'specularColorMap',
  ];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!seenGeometries.has(mesh.geometry)) {
      seenGeometries.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (seenMaterials.has(material)) continue;
      seenMaterials.add(material);
      const record = material as unknown as Record<string, unknown>;
      for (const slot of textureSlots) {
        const texture = record[slot];
        if (texture instanceof THREE.Texture && !seenTextures.has(texture)) {
          seenTextures.add(texture);
          texture.dispose();
        }
      }
      material.dispose();
    }
  });
}

export function HecateAvatar3D({
  state,
  mode,
  renderQuality = 'auto',
  context,
  accentHex = '#34D399',
  paused = false,
  customGlbUrl = null,
  audioLevelRef,
  onCustomModelError,
  className = '',
  resetSignal = 0,
}: HecateAvatar3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AvatarState>(state);
  const modeRef = useRef<'full' | 'bust'>(mode);
  const contextRef = useRef<ResolvedAvatarContext>(context);
  const accentRef = useRef<string>(accentHex);
  const pausedRef = useRef<boolean>(paused);
  const qualityRef = useRef<AvatarQualityPreset>(renderQuality);
  const transitionCamRef = useRef<boolean>(false);
  const onErrorRef = useRef(onCustomModelError);

  // Refs linking GLB loader effect into the active Three.js scene without tearing down WebGL
  const sceneBundleRef = useRef<{
    scene: THREE.Scene;
    alderRoot: THREE.Group;
    customRoot: THREE.Group;
    setMixer: (mixer: THREE.AnimationMixer | null, clips?: THREE.AnimationClip[]) => void;
    setSpeechTargets: (targets: Array<{ mesh: THREE.Mesh; index: number }>) => void;
    getGraphicsProfile: () => AvatarGraphicsProfile;
    isSoftwareGl: boolean;
  } | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (modeRef.current !== mode) {
      modeRef.current = mode;
      transitionCamRef.current = true;
    }
  }, [mode]);

  useEffect(() => {
    contextRef.current = context;
  }, [context]);

  useEffect(() => {
    accentRef.current = accentHex;
  }, [accentHex]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    onErrorRef.current = onCustomModelError;
  }, [onCustomModelError]);

  qualityRef.current = renderQuality;

  useEffect(() => {
    if (resetSignal > 0) {
      transitionCamRef.current = true;
    }
  }, [resetSignal]);

  // Load or clear custom .glb/.gltf model without recreating WebGLRenderer
  useEffect(() => {
    const bundle = sceneBundleRef.current;
    if (!bundle) return;

    // Clear previous custom model
    while (bundle.customRoot.children.length > 0) {
      const child = bundle.customRoot.children[0];
      bundle.customRoot.remove(child);
      disposeObject3D(child);
    }
    bundle.setMixer(null);
    bundle.setSpeechTargets([]);

    if (!customGlbUrl) {
      bundle.alderRoot.visible = true;
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      customGlbUrl,
      (gltf) => {
        if (cancelled) {
          disposeObject3D(gltf.scene);
          return;
        }
        const model = gltf.scene;
        const modelStats = { triangles: 0, meshes: 0, bones: 0, morphTargets: 0, pbrMaterials: 0 };
        const seenMaterials = new Set<THREE.Material>();
        model.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) modelStats.bones += 1;
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            modelStats.meshes += 1;
            const geo = mesh.geometry;
            if (geo) {
              const count = geo.index ? geo.index.count : (geo.attributes.position?.count ?? 0);
              modelStats.triangles += Math.floor(count / 3);
            }
            if (mesh.morphTargetDictionary) {
              modelStats.morphTargets += Object.keys(mesh.morphTargetDictionary).length;
            }
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (mat && !seenMaterials.has(mat)) {
                seenMaterials.add(mat);
                if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
                  modelStats.pbrMaterials += 1;
                }
              }
            }
          }
        });
        const stats = assessGlbModelStats(modelStats, bundle.getGraphicsProfile());
        if (!stats.valid) {
          disposeObject3D(model);
          bundle.alderRoot.visible = true;
          onErrorRef.current?.(stats.reason ?? 'Custom 3D model exceeds device rendering budget.');
          return;
        }

        const speechTargets: Array<{ mesh: THREE.Mesh; index: number }> = [];
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = !bundle.isSoftwareGl;
            mesh.receiveShadow = !bundle.isSoftwareGl;
            const jawIdx = morphIndex(mesh.morphTargetDictionary, [
              'jawOpen',
              'mouthOpen',
              'viseme_aa',
              'A',
            ]);
            if (jawIdx !== null) {
              speechTargets.push({ mesh, index: jawIdx });
            }
          }
        });

        // Auto-normalize height to ~1.85 units and seat flush on pedestal (y = 0)
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.y, size.x, size.z, 0.001);
        const scale = 1.85 / maxDim;
        model.scale.setScalar(scale);
        model.position.set(
          -center.x * scale,
          -box.min.y * scale,
          -center.z * scale
        );

        bundle.customRoot.add(model);
        bundle.alderRoot.visible = false;
        bundle.setSpeechTargets(speechTargets);

        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          const names = gltf.animations.map((c) => c.name);
          const initialIndex = chooseAvatarAnimationClip(names, stateRef.current) ?? 0;
          mixer.clipAction(gltf.animations[initialIndex]).play();
          bundle.setMixer(mixer, gltf.animations);
        }
      },
      undefined,
      () => {
        if (cancelled) return;
        bundle.alderRoot.visible = true;
        onErrorRef.current?.('Unable to parse 3D model file. Use a valid self-contained .glb asset.');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [customGlbUrl]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 240);
    let activePreset = qualityRef.current;
    let graphics = resolveAvatarGraphicsQuality(
      activePreset,
      captureAvatarGpuEnvironment(width, height, isSoftwareGl)
    );

    const initCtx = contextRef.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initCtx.scene.bgHex);
    const fog = new THREE.FogExp2(initCtx.scene.bgHex, initCtx.scene.fogDensity);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    if (modeRef.current === 'bust') {
      camera.position.set(0.08, 1.56, 1.16);
    } else {
      camera.position.set(0.24, 1.12, 3.35);
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: graphics.antialias,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(graphics.pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = graphics.shadowMapSize > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), graphics.maxAnisotropy);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.6;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.72;
    controls.maxDistance = 5.0;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, modeRef.current === 'bust' ? 1.5 : 0.96, 0);
    controls.update();

    const onControlStart = () => {
      transitionCamRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // 3-point warm/cool studio rig + arcane hand point light
    const hemi = new THREE.HemisphereLight(
      initCtx.scene.hemiSkyHex,
      initCtx.scene.hemiGroundHex,
      initCtx.scene.hemiIntensity
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(initCtx.scene.keyHex, initCtx.scene.keyIntensity);
    keyLight.position.set(2.2, 3.4, 2.6);
    keyLight.castShadow = graphics.shadowMapSize > 0;
    keyLight.shadow.mapSize.set(
      Math.max(graphics.shadowMapSize, 1),
      Math.max(graphics.shadowMapSize, 1)
    );
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -0.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#34d399', initCtx.scene.rimIntensity);
    rimLight.position.set(-2.4, 2.2, -2.0);
    scene.add(rimLight);

    const handGlowLight = new THREE.PointLight('#34d399', 2.2, 3.4, 1.8);
    scene.add(handGlowLight);

    // Procedural textures & PBR materials
    const { map: torsoMap, emissiveMap: torsoEmissive } = createAlderTorsoTextures(maxAniso);
    const faceMap = createAlderFaceTexture(maxAniso);
    const barkMap = createMossyBarkTexture(maxAniso);
    const shadowTex = createPedestalShadowTexture();

    const skinMat = new THREE.MeshStandardMaterial({
      color: '#ae7c5e',
      roughness: 0.42,
      metalness: 0.04,
    });
    const torsoMat = new THREE.MeshStandardMaterial({
      map: torsoMap,
      emissive: new THREE.Color('#34d399'),
      emissiveMap: torsoEmissive,
      emissiveIntensity: 1.5,
      roughness: 0.42,
      metalness: 0.05,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceMap,
      roughness: 0.45,
      metalness: 0.03,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: '#17120f',
      roughness: 0.42,
      metalness: 0.12,
    });
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkMap,
      bumpMap: barkMap,
      bumpScale: 0.025,
      roughness: 0.86,
      metalness: 0.04,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#342419',
      roughness: 0.54,
      metalness: 0.14,
    });
    const tattooMat = new THREE.MeshStandardMaterial({
      color: '#171615',
      roughness: 0.5,
      metalness: 0.08,
    });
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      color: '#b88b4a',
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.25,
    });
    const briefMat = new THREE.MeshStandardMaterial({
      color: '#183022',
      roughness: 0.72,
      metalness: 0.05,
    });
    const cloakMat = new THREE.MeshStandardMaterial({
      color: '#1c2b21',
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: '#20262e',
      roughness: 0.78,
      metalness: 0.08,
    });
    const trouserMat = new THREE.MeshStandardMaterial({
      color: '#161a20',
      roughness: 0.84,
      metalness: 0.06,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: '#1e1915',
      map: barkMap,
      roughness: 0.58,
      metalness: 0.34,
    });
    const energyMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color('#34d399'),
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color('#34d399'),
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.65,
      transparent: true,
      opacity: 0.72,
    });
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#121714',
      roughness: 0.55,
      metalness: 0.28,
    });

    // Subtle dark wet-stone floor horizon plane
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(12, 48),
      new THREE.MeshStandardMaterial({ color: '#070a09', roughness: 0.62, metalness: 0.12 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.14;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Carved mossy obsidian rune pedestal (top surface flush at y = 0)
    const pedestalGroup = new THREE.Group();
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.1, 40), pedestalMat);
    pedBase.position.y = -0.09;
    pedBase.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(pedBase);

    const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.04, 40), pedestalMat);
    pedTop.position.y = -0.02;
    pedTop.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(pedTop);

    const pedTrim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.008, 12, 64), bronzeMat);
    pedTrim.rotation.x = Math.PI / 2;
    pedTrim.position.y = -0.005;
    pedestalGroup.add(pedTrim);

    const baseRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.006, 10, 72), ringMat);
    baseRingOuter.rotation.x = Math.PI / 2;
    baseRingOuter.position.y = 0.02;
    pedestalGroup.add(baseRingOuter);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.002;
    pedestalGroup.add(contactShadow);
    scene.add(pedestalGroup);

    // Custom GLB container
    const customRoot = new THREE.Group();
    scene.add(customRoot);

    // === BUILT-IN ALDER COMPOSITE 3D FIGURE (grounded at y = 0) ===
    const character = new THREE.Group();
    scene.add(character);

    const enableShadow = (mesh: THREE.Mesh) => {
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      return mesh;
    };

    const makeLimb = (radii: [number, number][], mat: THREE.Material, segs = 22) => {
      const pts = radii.map(([r, y]) => new THREE.Vector2(r, y));
      const geo = new THREE.LatheGeometry(pts, segs);
      geo.computeVertexNormals();
      return enableShadow(new THREE.Mesh(geo, mat));
    };

    // Dynamic outfit groups
    const outfitTrousersGroup = new THREE.Group();
    const outfitTunicGroup = new THREE.Group();
    const outfitCloakGroup = new THREE.Group();
    const outfitArmorGroup = new THREE.Group();

    // Barefoot legs + optional fitted field trousers overlay
    [-1, 1].forEach((side) => {
      const x = side * 0.128;
      const leg = new THREE.Group();
      leg.position.set(x, 0, side === -1 ? 0.015 : -0.015);

      const foot = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.048, 0.215), skinMat));
      foot.position.set(0, 0.024, 0.045);
      leg.add(foot);

      const calf = makeLimb(
        [
          [0.042, 0.04],
          [0.052, 0.14],
          [0.072, 0.3],
          [0.068, 0.4],
          [0.062, 0.47],
        ],
        skinMat
      );
      leg.add(calf);

      const knee = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), skinMat));
      knee.position.set(0, 0.48, 0.01);
      knee.scale.set(0.95, 1.0, 0.92);
      leg.add(knee);

      const thigh = makeLimb(
        [
          [0.062, 0.48],
          [0.084, 0.62],
          [0.102, 0.78],
          [0.106, 0.91],
        ],
        skinMat
      );
      thigh.scale.set(0.98, 1, 1.05);
      leg.add(thigh);

      // Trouser leg sleeve (visible only in field_tunic outfit)
      const pantLeg = makeLimb(
        [
          [0.052, 0.07],
          [0.078, 0.32],
          [0.074, 0.48],
          [0.109, 0.88],
        ],
        trouserMat
      );
      pantLeg.position.copy(leg.position);
      outfitTrousersGroup.add(pantLeg);

      character.add(leg);
    });
    character.add(outfitTrousersGroup);

    // Minimalist dark forest-green DOUBLE-STRAPPED briefs (solid waist + parallel hip strap cutout)
    const pelvisGroup = new THREE.Group();
    pelvisGroup.position.set(0, 0.91, 0);
    const briefCore = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, 0.15, 24), briefMat)
    );
    briefCore.scale.set(1.12, 1, 0.84);
    briefCore.position.y = -0.025;
    pelvisGroup.add(briefCore);

    // Solid upper waistband strap
    const waistStrap = enableShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.014, 10, 36), briefMat)
    );
    waistStrap.rotation.x = Math.PI / 2;
    waistStrap.scale.set(1.07, 0.76, 1);
    waistStrap.position.y = 0.062;
    pelvisGroup.add(waistStrap);

    // Second parallel horizontal lower hip strap (skin cutout gap visible between them)
    const lowerHipStrap = enableShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.011, 10, 36), briefMat)
    );
    lowerHipStrap.rotation.x = Math.PI / 2;
    lowerHipStrap.scale.set(1.06, 0.77, 1);
    lowerHipStrap.position.y = 0.015;
    pelvisGroup.add(lowerHipStrap);
    character.add(pelvisGroup);

    // Upper body pivot (breathing & posture kinematics)
    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.985, 0);
    character.add(upperBody);

    // Broad muscular torso with thick chest hair + emerald geometric runes facing +Z
    const torso = makeLimb(
      [
        [0.168, -0.04],
        [0.164, 0.08],
        [0.184, 0.2],
        [0.228, 0.33],
        [0.252, 0.44],
        [0.218, 0.51],
        [0.122, 0.545],
      ],
      torsoMat,
      40
    );
    torso.rotation.y = Math.PI;
    torso.scale.set(1.08, 1, 0.74);
    upperBody.add(torso);

    // === OUTFIT: Modern Charcoal Field Tunic ===
    const tunicBody = makeLimb(
      [
        [0.184, -0.06],
        [0.178, 0.09],
        [0.198, 0.21],
        [0.242, 0.34],
        [0.264, 0.45],
        [0.228, 0.515],
        [0.128, 0.55],
      ],
      tunicMat,
      36
    );
    tunicBody.scale.set(1.08, 1, 0.76);
    outfitTunicGroup.add(tunicBody);
    const tunicBelt = enableShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.015, 10, 32), leatherMat)
    );
    tunicBelt.rotation.x = Math.PI / 2;
    tunicBelt.scale.set(1.06, 0.76, 1);
    tunicBelt.position.y = 0.02;
    outfitTunicGroup.add(tunicBelt);
    const tunicTrim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.004, 8, 32), ringMat);
    tunicTrim.rotation.x = Math.PI / 2;
    tunicTrim.position.y = 0.542;
    outfitTunicGroup.add(tunicTrim);
    upperBody.add(outfitTunicGroup);

    // === OUTFIT: Weathered Moss-Green Woodland Cloak (Open-Front Tailored Drape) ===
    const cloakMantle = enableShadow(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.285, 0.19, 32, 1, true, Math.PI * 0.24, Math.PI * 1.52),
        cloakMat
      )
    );
    cloakMantle.position.set(0, 0.455, -0.015);
    cloakMantle.scale.set(1.06, 1, 0.84);
    outfitCloakGroup.add(cloakMantle);

    // Rolled woodland hood resting behind neck
    const cloakHood = enableShadow(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.132, 0.036, 12, 26, Math.PI * 1.38),
        cloakMat
      )
    );
    cloakHood.position.set(0, 0.545, -0.035);
    cloakHood.rotation.set(Math.PI * 0.56, 0, Math.PI * 0.81);
    outfitCloakGroup.add(cloakHood);

    // Sculpted bronze shoulder clasps connected by a fine chain across collar
    [-1, 1].forEach((side) => {
      const clasp = enableShadow(new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), bronzeMat));
      clasp.position.set(side * 0.125, 0.485, 0.118);
      clasp.scale.set(1.1, 0.9, 0.45);
      outfitCloakGroup.add(clasp);

      // Draped front side-scarf framing the glowing emerald chest runes
      const lapel = enableShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.42, 0.02), cloakMat)
      );
      lapel.position.set(side * 0.148, 0.27, 0.088);
      lapel.rotation.set(-0.08, side * 0.34, side * 0.08);
      outfitCloakGroup.add(lapel);
    });

    const claspChain = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.0045, 8, 24, Math.PI * 0.55),
      bronzeMat
    );
    claspChain.position.set(0, 0.555, 0.128);
    claspChain.rotation.z = -Math.PI * 0.775;
    outfitCloakGroup.add(claspChain);

    // Flowing pleated back cape that billows gently in the wind
    const cloakCape = enableShadow(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.39, 1.18, 28, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        cloakMat
      )
    );
    cloakCape.position.set(0, -0.14, -0.045);
    cloakCape.scale.set(1.12, 1, 0.82);
    outfitCloakGroup.add(cloakCape);
    upperBody.add(outfitCloakGroup);

    // === OUTFIT: Bark & Obsidian Chest Mantle (Security / Night Armor) ===
    const armorPlate = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.36, 12), armorMat)
    );
    armorPlate.position.set(0, 0.32, 0.0);
    armorPlate.scale.set(1.08, 1, 0.78);
    outfitArmorGroup.add(armorPlate);
    const armorCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), energyMat);
    armorCore.position.set(0, 0.37, 0.19);
    armorCore.scale.set(0.85, 1.25, 0.35);
    outfitArmorGroup.add(armorCore);
    const armorBand = enableShadow(
      new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.012, 8, 32), bronzeMat)
    );
    armorBand.rotation.x = Math.PI / 2;
    armorBand.scale.set(1.08, 0.78, 1);
    armorBand.position.y = 0.16;
    outfitArmorGroup.add(armorBand);
    upperBody.add(outfitArmorGroup);

    // Trapezius & strong neck
    const traps = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.19, 0.095, 20), skinMat)
    );
    traps.position.set(0, 0.53, -0.01);
    traps.scale.set(1.16, 1, 0.68);
    upperBody.add(traps);

    const neck = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.125, 20), skinMat)
    );
    neck.position.set(0, 0.585, 0.005);
    upperBody.add(neck);

    // === MOSSY GNARLED DARK WOOD SHOULDER PAULDRONS ===
    const buildPauldron = (side: -1 | 1) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(side * 0.262, 0.47, 0);

      const cap = enableShadow(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
          barkMat
        )
      );
      cap.scale.set(1.2, 0.76, 1.06);
      cap.rotation.z = -side * 0.32;
      pGroup.add(cap);

      const branchDefs: [number, number, number][][] = [
        [
          [0, 0.02, 0],
          [side * 0.09, 0.09, -0.02],
          [side * 0.18, 0.18, -0.04],
          [side * 0.24, 0.27, -0.03],
        ],
        [
          [side * 0.05, 0.05, -0.01],
          [side * 0.15, 0.09, 0.05],
          [side * 0.25, 0.12, 0.07],
        ],
        [
          [-side * 0.02, 0.04, 0.03],
          [side * 0.04, 0.14, 0.01],
          [side * 0.07, 0.25, -0.02],
        ],
        [
          [-side * 0.03, 0.01, 0.06],
          [-side * 0.1, -0.03, 0.09],
          [-side * 0.16, -0.05, 0.1],
        ],
        [
          [side * 0.02, 0.03, -0.05],
          [side * 0.12, 0.1, -0.11],
          [side * 0.21, 0.2, -0.14],
        ],
        [
          [side * 0.09, 0.01, 0.02],
          [side * 0.19, -0.02, 0.01],
          [side * 0.27, 0.03, -0.02],
        ],
      ];

      branchDefs.forEach((pts, idx) => {
        const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        const radius = idx === 0 ? 0.018 : idx < 3 ? 0.013 : 0.009;
        pGroup.add(
          enableShadow(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, radius, 7, false), barkMat))
        );
      });

      return pGroup;
    };
    const pauldronL = buildPauldron(1);
    const pauldronR = buildPauldron(-1);
    upperBody.add(pauldronR, pauldronL);

    // === ARMS, LEATHER BRACERS, LEFT FOREARM BANDED TATTOO & EMERALD ORB ===
    const rightArm = new THREE.Group();
    rightArm.position.set(-0.285, 0.44, 0);
    rightArm.rotation.set(0.06, 0, -0.16);
    rightArm.add(enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 14), skinMat)));
    rightArm.add(
      makeLimb(
        [
          [0.062, -0.28],
          [0.074, -0.16],
          [0.076, -0.04],
        ],
        skinMat
      )
    );
    // Faint glowing upper-arm emerald rune band
    const rArmRune = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.004, 8, 28), energyMat);
    rArmRune.rotation.x = Math.PI / 2;
    rArmRune.position.y = -0.16;
    rightArm.add(rArmRune);

    const rForearmGroup = new THREE.Group();
    rForearmGroup.position.set(0, -0.28, 0);
    rForearmGroup.rotation.set(-0.24, 0, 0.08);
    rForearmGroup.add(
      makeLimb(
        [
          [0.043, -0.25],
          [0.056, -0.12],
          [0.061, 0.0],
        ],
        skinMat
      )
    );
    const rBracer = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.049, 0.19, 18), leatherMat)
    );
    rBracer.position.y = -0.13;
    rForearmGroup.add(rBracer);
    const rTrimTop = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.005, 8, 24), bronzeMat));
    rTrimTop.rotation.x = Math.PI / 2;
    rTrimTop.position.y = -0.04;
    rForearmGroup.add(rTrimTop);
    const rTrimBot = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.005, 8, 24), bronzeMat));
    rTrimBot.rotation.x = Math.PI / 2;
    rTrimBot.position.y = -0.22;
    rForearmGroup.add(rTrimBot);
    const rHand = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), skinMat));
    rHand.position.set(0, -0.285, 0.01);
    rHand.scale.set(0.84, 1.15, 0.65);
    rForearmGroup.add(rHand);
    rightArm.add(rForearmGroup);
    upperBody.add(rightArm);

    const leftArm = new THREE.Group();
    leftArm.position.set(0.285, 0.44, 0);
    leftArm.rotation.set(-0.18, 0.14, 0.34);
    leftArm.add(enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 14), skinMat)));
    leftArm.add(
      makeLimb(
        [
          [0.062, -0.28],
          [0.074, -0.16],
          [0.076, -0.04],
        ],
        skinMat
      )
    );
    const lArmRune = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.004, 8, 28), energyMat);
    lArmRune.rotation.x = Math.PI / 2;
    lArmRune.position.y = -0.16;
    leftArm.add(lArmRune);

    const lForearmGroup = new THREE.Group();
    lForearmGroup.position.set(0, -0.28, 0);
    lForearmGroup.rotation.set(-1.18, -0.22, 0.25);
    lForearmGroup.add(
      makeLimb(
        [
          [0.043, -0.25],
          [0.056, -0.12],
          [0.061, 0.0],
        ],
        skinMat
      )
    );
    const lBracer = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.049, 0.17, 18), leatherMat)
    );
    lBracer.position.y = -0.12;
    lForearmGroup.add(lBracer);
    // Dark geometric banded tattoo around lower left forearm
    const tattooBand1 = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.004, 8, 24), tattooMat);
    tattooBand1.rotation.x = Math.PI / 2;
    tattooBand1.position.y = -0.225;
    lForearmGroup.add(tattooBand1);
    const tattooBand2 = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.003, 8, 24), tattooMat);
    tattooBand2.rotation.x = Math.PI / 2;
    tattooBand2.position.y = -0.24;
    lForearmGroup.add(tattooBand2);

    const lHand = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), skinMat));
    lHand.position.set(0, -0.285, 0.01);
    lHand.scale.set(0.92, 0.65, 1.1);
    lForearmGroup.add(lHand);

    const orbGroup = new THREE.Group();
    orbGroup.position.set(0.02, -0.36, 0.06);
    const orbCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.048, 2), energyMat);
    orbGroup.add(orbCore);
    const orbHalo = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.0045, 8, 36), ringMat);
    orbHalo.rotation.x = Math.PI * 0.35;
    orbGroup.add(orbHalo);
    const orbHalo2 = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.0035, 8, 36), ringMat);
    orbHalo2.rotation.y = Math.PI * 0.4;
    orbGroup.add(orbHalo2);
    lForearmGroup.add(orbGroup);

    leftArm.add(lForearmGroup);
    upperBody.add(leftArm);

    // === ALDER'S SCULPTED HEAD, FULL DARK BEARD & WET-TOUSLED HAIR ===
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.655, 0.008);
    upperBody.add(headGroup);

    const headMesh = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.118, 36, 28), faceMat));
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.scale.set(0.92, 1.22, 0.88);
    headMesh.position.y = 0.06;
    headGroup.add(headMesh);

    // Full, neatly contoured 3D dark beard (articulates gently with audio level during speech)
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.008, 0.008);
    const beardCore = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.084, 24, 18), hairMat));
    beardCore.position.set(0, -0.018, 0.024);
    beardCore.scale.set(1.02, 0.88, 0.86);
    jawGroup.add(beardCore);
    const beardChin = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 14), hairMat));
    beardChin.position.set(0, -0.052, 0.042);
    beardChin.scale.set(0.95, 0.92, 0.78);
    jawGroup.add(beardChin);
    headGroup.add(jawGroup);

    const nose = enableShadow(new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.052, 8), skinMat));
    nose.position.set(0, 0.048, 0.11);
    nose.rotation.x = 0.22;
    nose.scale.set(0.82, 1, 0.72);
    headGroup.add(nose);

    [-1, 1].forEach((side) => {
      const ear = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.023, 12, 10), skinMat));
      ear.position.set(side * 0.104, 0.055, -0.005);
      ear.scale.set(0.4, 1.25, 0.62);
      headGroup.add(ear);
    });

    // Sharp, watchful dark eyes
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#e6e9ec', roughness: 0.14 });
    const irisMat = new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 0.08, metalness: 0.15 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#090909', roughness: 0.05 });
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 14, 12), eyeWhiteMat);
      eye.position.set(side * 0.036, 0.072, 0.098);
      eye.scale.set(1.18, 0.58, 0.46);
      headGroup.add(eye);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10), irisMat);
      iris.position.set(side * 0.036, 0.072, 0.103);
      iris.scale.set(1, 0.88, 0.28);
      headGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 10, 8), pupilMat);
      pupil.position.set(side * 0.036, 0.072, 0.105);
      pupil.scale.set(1, 1, 0.22);
      headGroup.add(pupil);
    });

    // Short, neatly cropped, wet-tousled dark brown hair
    const hairCap = enableShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.119, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.45),
        hairMat
      )
    );
    hairCap.position.set(0, 0.106, -0.01);
    hairCap.rotation.x = -0.06;
    hairCap.scale.set(0.92, 1.0, 0.98);
    headGroup.add(hairCap);

    // Tousled forward damp hair locks
    for (let i = 0; i < 8; i += 1) {
      const ox = (i - 3.5) * 0.018;
      const strandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ox, 0.152 + (i % 2) * 0.008, 0.086 - Math.abs(ox) * 0.45),
        new THREE.Vector3(ox * 0.92 + ((i % 3) - 1) * 0.006, 0.198 - Math.abs(ox) * 0.22, 0.025),
        new THREE.Vector3(ox * 0.85, 0.188 - Math.abs(ox) * 0.22, -0.075),
      ]);
      headGroup.add(
        enableShadow(
          new THREE.Mesh(
            new THREE.TubeGeometry(strandCurve, 10, 0.016 - Math.abs(ox) * 0.05, 7, false),
            hairMat
          )
        )
      );
    }

    const hairBack = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 14), hairMat));
    hairBack.position.set(0, 0.095, -0.034);
    hairBack.scale.set(0.92, 0.98, 0.86);
    headGroup.add(hairBack);

    // Orbiting arcane shoulder astrolabe ring
    const shoulderRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.004, 10, 72), ringMat);
    shoulderRing.position.set(0, 1.44, -0.08);
    scene.add(shoulderRing);

    // Floating emerald & warm-gold forest spores (InstancedMesh)
    const particleCount = 34;
    const particles = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.011, 0),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }),
      particleCount
    );
    particles.frustumCulled = false;
    const pSeeds = Array.from({ length: particleCount }, (_, i) => {
      const col = i % 4 === 0 ? new THREE.Color('#f5c97a') : new THREE.Color('#34d399');
      particles.setColorAt(i, col);
      return {
        angle: (i / particleCount) * Math.PI * 2 * 2.3,
        radius: 0.44 + ((i * 19) % 100) / 140,
        baseY: 0.08 + ((i * 31) % 100) / 52,
        speed: 0.2 + ((i * 13) % 10) * 0.035,
        scale: 0.55 + ((i * 7) % 10) * 0.09,
      };
    });
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
    scene.add(particles);

    // Falling 3D rain streaks for 'rain' & 'storm' weather (InstancedMesh)
    const rainCount = 80;
    const rainMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.0022, 0.0022, 0.19, 4),
      new THREE.MeshBasicMaterial({ color: '#b7d6cb', transparent: true, opacity: 0.34 }),
      rainCount
    );
    rainMesh.frustumCulled = false;
    const rSeeds = Array.from({ length: rainCount }, (_, i) => ({
      x: (((i * 73) % 240) - 120) / 70,
      z: (((i * 41) % 240) - 120) / 70,
      yOffset: (i * 0.37) % 2.9,
      speed: 2.6 + (i % 5) * 0.35,
    }));
    scene.add(rainMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let customMixer: THREE.AnimationMixer | null = null;
    let activeRigAction: THREE.AnimationAction | null = null;
    let rigActions: Partial<Record<AvatarState, THREE.AnimationAction>> = {};
    let speechTargets: Array<{ mesh: THREE.Mesh; index: number }> = [];
    sceneBundleRef.current = {
      scene,
      alderRoot: character,
      customRoot,
      setMixer: (m, clips = []) => {
        customMixer?.stopAllAction();
        customMixer = m;
        activeRigAction = null;
        rigActions = {};
        if (!m) return;
        const names = clips.map((c) => c.name);
        for (const st of ['idle', 'listening', 'thinking', 'acting', 'speaking'] as const) {
          const index = chooseAvatarAnimationClip(names, st);
          if (index !== null) rigActions[st] = m.clipAction(clips[index]);
        }
      },
      setSpeechTargets: (targets) => {
        speechTargets = targets;
      },
      getGraphicsProfile: () => graphics,
      isSoftwareGl,
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 120);
        const h = Math.max(Math.floor(entry.contentRect.height), 120);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        graphics = resolveAvatarGraphicsQuality(
          qualityRef.current,
          captureAvatarGpuEnvironment(w, h, isSoftwareGl)
        );
        renderer.setPixelRatio(graphics.pixelRatio);
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const orbWorldPos = new THREE.Vector3();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      if (qualityRef.current !== activePreset) {
        activePreset = qualityRef.current;
        graphics = resolveAvatarGraphicsQuality(
          activePreset,
          captureAvatarGpuEnvironment(container.clientWidth, container.clientHeight, isSoftwareGl)
        );
        renderer.setPixelRatio(graphics.pixelRatio);
        renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
        renderer.shadowMap.enabled = graphics.shadowMapSize > 0;
        keyLight.castShadow = graphics.shadowMapSize > 0;
        const shadowSize = Math.max(1, graphics.shadowMapSize);
        keyLight.shadow.mapSize.set(shadowSize, shadowSize);
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
        keyLight.shadow.needsUpdate = true;
      }
      if (!isSoftwareGl && now - lastTime < 1000 / graphics.frameCap - 1) {
        frameId = window.requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const curState = stateRef.current;
      const curMode = modeRef.current;
      const ctx = contextRef.current;
      const isPaused = pausedRef.current;

      const speedMult =
        curState === 'acting'
          ? 2.1
          : curState === 'thinking'
            ? 1.6
            : curState === 'speaking'
              ? 1.3
              : ctx.mood === 'protective'
                ? 0.72
                : ctx.mood === 'wry'
                  ? 1.05
                  : 0.85;

      if (!isPaused) {
        elapsed += dt * speedMult;
        if (customMixer) {
          const nextAction = rigActions[curState] ?? rigActions.idle;
          if (nextAction && nextAction !== activeRigAction) {
            activeRigAction?.fadeOut(0.25);
            nextAction.reset().setEffectiveWeight(1).fadeIn(0.25).play();
            activeRigAction = nextAction;
          }
          customMixer.update(dt);
        }
      }

      // Toggle active 3D outfit geometry
      outfitTunicGroup.visible = ctx.outfit === 'field_tunic';
      outfitTrousersGroup.visible = ctx.outfit === 'field_tunic';
      outfitCloakGroup.visible = ctx.outfit === 'rain_cloak';
      outfitArmorGroup.visible = ctx.outfit === 'night_armor';
      pauldronL.visible = ctx.outfit !== 'field_tunic';
      pauldronR.visible = ctx.outfit !== 'field_tunic';

      // Smooth time-of-day & weather lighting transitions
      const lerpAlpha = Math.min(1, dt * 4);
      _bgColor.set(ctx.scene.bgHex);
      (scene.background as THREE.Color).lerp(_bgColor, lerpAlpha);
      fog.color.lerp(_bgColor, lerpAlpha);
      fog.density = THREE.MathUtils.damp(fog.density, ctx.scene.fogDensity, 4, dt);

      _keyColor.set(ctx.scene.keyHex);
      keyLight.color.lerp(_keyColor, lerpAlpha);
      const lightningFlash =
        ctx.scene.lightningEnabled && Math.sin(elapsed * 2.7) > 0.985 ? 2.4 : 0;
      keyLight.intensity =
        THREE.MathUtils.damp(keyLight.intensity, ctx.scene.keyIntensity, 4, dt) + lightningFlash;

      _hemiSky.set(ctx.scene.hemiSkyHex);
      _hemiGround.set(ctx.scene.hemiGroundHex);
      hemi.color.lerp(_hemiSky, lerpAlpha);
      hemi.groundColor.lerp(_hemiGround, lerpAlpha);
      hemi.intensity = THREE.MathUtils.damp(hemi.intensity, ctx.scene.hemiIntensity, 4, dt);

      // Wet rain sheen on skin & tousled hair
      const targetSkinRough = ctx.scene.wetSheen ? 0.34 : 0.54;
      skinMat.roughness = THREE.MathUtils.damp(skinMat.roughness, targetSkinRough, 4, dt);
      torsoMat.roughness = THREE.MathUtils.damp(torsoMat.roughness, targetSkinRough, 4, dt);
      hairMat.roughness = THREE.MathUtils.damp(hairMat.roughness, ctx.scene.wetSheen ? 0.3 : 0.65, 4, dt);

      // Accent energy sync
      _accentColor.set(curState === 'acting' ? '#34D399' : accentRef.current);
      torsoMat.emissive.lerp(_accentColor, lerpAlpha);
      energyMat.color.lerp(_accentColor, lerpAlpha);
      energyMat.emissive.lerp(_accentColor, lerpAlpha);
      ringMat.color.lerp(_accentColor, lerpAlpha);
      ringMat.emissive.lerp(_accentColor, lerpAlpha);
      rimLight.color.lerp(_accentColor, lerpAlpha);
      rimLight.intensity =
        THREE.MathUtils.damp(rimLight.intensity, ctx.scene.rimIntensity, 4, dt) + lightningFlash * 0.7;
      handGlowLight.color.lerp(_accentColor, lerpAlpha);

      // Emotion & mood posture kinematics
      const breath = Math.sin(elapsed * 1.55);
      upperBody.position.y = 0.985 + breath * 0.008;
      upperBody.scale.x = 1 + breath * 0.012;

      const emotionTiltZ =
        ctx.emotion === 'amused' ? 0.065 : ctx.emotion === 'focused' ? -0.025 : 0;
      const targetHeadY =
        curState === 'listening'
          ? 0.14
          : curState === 'thinking'
            ? Math.sin(elapsed * 0.9) * 0.16
            : ctx.emotion === 'vigilant'
              ? Math.sin(elapsed * 0.8) * 0.18
              : Math.sin(elapsed * 0.5) * 0.06;
      const targetHeadX =
        curState === 'thinking'
          ? -0.05
          : ctx.emotion === 'steadying'
            ? 0.04
            : curState === 'speaking'
              ? Math.sin(elapsed * 2.6) * 0.024
              : 0;
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 4.5, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 4.5, dt);
      headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, emotionTiltZ, 4.5, dt);

      const liveAudio = audioLevelRef?.current ?? 0;
      for (const target of speechTargets) {
        const influence = target.mesh.morphTargetInfluences;
        if (!influence) continue;
        const speaking = curState === 'speaking' && !isPaused;
        const open = speaking
          ? Math.min(0.82, Math.max(0.12 + Math.abs(Math.sin(elapsed * 10)) * 0.14, liveAudio * 0.8))
          : 0;
        influence[target.index] = THREE.MathUtils.damp(influence[target.index] ?? 0, open, 14, dt);
      }
      const jawOpen =
        curState === 'speaking' && !isPaused
          ? Math.max(
              liveAudio * 0.022,
              Math.abs(Math.sin(elapsed * 9.2) * Math.cos(elapsed * 4.1)) * 0.012
            )
          : 0;
      jawGroup.position.y = THREE.MathUtils.damp(jawGroup.position.y, 0.008 - jawOpen, 15, dt);

      // Gentle wind billow on the woodland cloak cape
      if (outfitCloakGroup.visible && !isPaused) {
        const windAmp = ctx.weather === 'storm' ? 0.095 : ctx.weather === 'rain' ? 0.055 : 0.028;
        cloakCape.rotation.x = 0.06 + Math.sin(elapsed * (ctx.weather === 'storm' ? 4.2 : 1.9)) * windAmp;
      }

      // Gentle breathing fallback on static custom GLB
      if (customRoot.children.length > 0 && !customMixer && !isPaused) {
        customRoot.position.y = Math.sin(elapsed * 1.4) * 0.01;
      }

      // Left arm arcane channeling
      leftArm.rotation.z =
        (ctx.emotion === 'vigilant' ? 0.42 : 0.34) + Math.sin(elapsed * 1.35) * 0.03;
      orbCore.rotation.y = elapsed * 1.6;
      orbCore.rotation.x = elapsed * 0.9;
      orbHalo.rotation.z = elapsed * 2.1;
      orbHalo2.rotation.x = -elapsed * 1.8;
      const orbBase =
        (curState === 'acting' ? 1.25 : ctx.emotion === 'vigilant' ? 1.15 : 1.0) +
        (curState === 'speaking' ? liveAudio * 0.32 : 0);
      orbCore.scale.setScalar(orbBase + Math.sin(elapsed * 3.6) * 0.08);

      const runeBase =
        (curState === 'acting' ? 2.1 : curState === 'thinking' ? 1.7 : 1.25) *
          ctx.scene.runeMultiplier +
        (curState === 'speaking' ? liveAudio * 1.4 : 0);
      torsoMat.emissiveIntensity = runeBase + Math.sin(elapsed * 2.3) * 0.25;
      handGlowLight.intensity =
        (curState === 'acting' ? 3.8 : 2.3) * ctx.scene.runeMultiplier +
        (curState === 'speaking' ? liveAudio * 2.2 : 0) +
        Math.sin(elapsed * 3.6) * 0.4;

      orbGroup.getWorldPosition(orbWorldPos);
      handGlowLight.position.copy(orbWorldPos);

      baseRingOuter.rotation.z = elapsed * 0.26;
      shoulderRing.rotation.z = -elapsed * 0.3;
      shoulderRing.rotation.y = Math.sin(elapsed * 0.42) * 0.14;

      // Floating forest spores
      for (let i = 0; i < particleCount; i += 1) {
        const seed = pSeeds[i];
        const a = seed.angle + elapsed * seed.speed * 0.4;
        const y = ((seed.baseY + elapsed * seed.speed * 0.24) % 2.15) + 0.05;
        _dummy.position.set(Math.cos(a) * seed.radius, y, Math.sin(a) * seed.radius);
        _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        _dummy.scale.setScalar(seed.scale * (0.7 + 0.3 * Math.sin(elapsed * 3 + i)));
        _dummy.updateMatrix();
        particles.setMatrixAt(i, _dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;

      // Falling rain streaks when rain/storm active
      rainMesh.visible = ctx.scene.rainIntensity > 0;
      if (rainMesh.visible) {
        const activeCount = Math.floor(rainCount * ctx.scene.rainIntensity);
        for (let i = 0; i < rainCount; i += 1) {
          if (i >= activeCount) {
            _dummy.scale.setScalar(0);
          } else {
            const rs = rSeeds[i];
            const y = 2.6 - ((elapsed * rs.speed + rs.yOffset) % 2.8);
            _dummy.position.set(rs.x, y, rs.z);
            _dummy.rotation.set(0, 0, ctx.scene.lightningEnabled ? 0.12 : 0.04);
            _dummy.scale.set(1, ctx.scene.lightningEnabled ? 1.35 : 1, 1);
          }
          _dummy.updateMatrix();
          rainMesh.setMatrixAt(i, _dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }

      if (transitionCamRef.current) {
        if (curMode === 'bust') {
          _targetCam.set(0.08, 1.56, 1.16);
          _targetLook.set(0, 1.5, 0);
        } else {
          _targetCam.set(0.24, 1.12, 3.35);
          _targetLook.set(0, 0.96, 0);
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCam.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCam.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCam.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 6, dt);
        if (camera.position.distanceTo(_targetCam) < 0.015) {
          transitionCamRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      sceneBundleRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      disposeObject3D(scene);
      torsoMap.dispose();
      torsoEmissive.dispose();
      faceMap.dispose();
      barkMap.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-white/15 bg-[#06080b] ${className}`}
      data-avatar-3d="true"
      data-avatar-mode={mode}
      data-avatar-state={state}
      data-avatar-outfit={context.outfit}
      data-avatar-weather={context.weather}
      aria-label={`Interactive 3D avatar (${mode === 'bust' ? '3D bust' : 'full 3D model'})`}
    >
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
    </div>
  );
}
