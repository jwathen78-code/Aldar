import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AVATAR_URL } from '../data/dpcPresets';
import {
  captureAvatarGpuEnvironment,
  resolveAvatarGraphicsQuality,
  type AvatarQualityPreset,
} from '../rendering/avatarQuality';
import type { AvatarState } from '../types/dpc';
import type { ResolvedAvatarContext } from '../utils/avatarContextEngine';

interface AlderDepthStage3DProps {
  state: AvatarState;
  context: ResolvedAvatarContext;
  renderQuality?: AvatarQualityPreset;
  accentHex?: string;
  paused?: boolean;
  customImageUrl?: string | null;
  audioLevelRef?: MutableRefObject<number>;
  resetSignal?: number;
  className?: string;
}

const _dummy = new THREE.Object3D();
const _accent = new THREE.Color();
const _tint = new THREE.Color();
const _bg = new THREE.Color();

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

/**
 * Generates a smooth radial glow sprite for arcane hand magic and drifting botanical spores.
 */
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.22, 'rgba(180, 255, 220, 0.78)');
  g.addColorStop(0.55, 'rgba(52, 211, 153, 0.24)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Evaluates a smooth anatomical depth height (0..1) matching Alder's 9:16 portrait silhouette.
 * u: 0 (left) -> 1 (right), v: 0 (bottom) -> 1 (top).
 */
function sampleAlderDepth(u: number, v: number, isCustomImage: boolean): number {
  const ellipse = (cx: number, cy: number, rx: number, ry: number, weight: number) => {
    const dx = (u - cx) / rx;
    const dy = (v - cy) / ry;
    const d2 = dx * dx + dy * dy;
    if (d2 >= 1) return 0;
    const f = 1 - d2;
    return f * f * weight;
  };

  if (isCustomImage) {
    // Generic balanced portrait bust/figure relief
    return Math.min(
      1,
      ellipse(0.5, 0.62, 0.34, 0.36, 0.65) +
        ellipse(0.5, 0.78, 0.16, 0.14, 0.35) +
        ellipse(0.5, 0.32, 0.3, 0.32, 0.35)
    );
  }

  // Exact spatial profile tuned to 1796766516157_3865f9ba.jpg
  let d = 0.04 * (1 - v); // subtle ground slope receding into misty woodland
  // Head & bearded face
  d = Math.max(d, ellipse(0.475, 0.79, 0.095, 0.088, 0.88));
  // Nose/beard central protrusion
  d += ellipse(0.475, 0.785, 0.042, 0.045, 0.14);
  // Broad muscular chest & shoulders
  d = Math.max(d, ellipse(0.495, 0.645, 0.21, 0.115, 0.82));
  // Sculpted pectoral mounds
  d += ellipse(0.42, 0.655, 0.085, 0.048, 0.11);
  d += ellipse(0.56, 0.655, 0.085, 0.048, 0.11);
  // Mossy gnarled branch pauldrons
  d = Math.max(d, ellipse(0.32, 0.69, 0.11, 0.068, 0.78));
  d = Math.max(d, ellipse(0.67, 0.695, 0.11, 0.068, 0.78));
  // Abdominal core & briefs
  d = Math.max(d, ellipse(0.495, 0.51, 0.155, 0.11, 0.74));
  // Right arm hanging forward
  d = Math.max(d, ellipse(0.24, 0.51, 0.08, 0.155, 0.66));
  // Left upper arm & raised open hand channeling emerald energy (closest to camera!)
  d = Math.max(d, ellipse(0.75, 0.59, 0.095, 0.075, 0.84));
  d = Math.max(d, ellipse(0.835, 0.585, 0.08, 0.062, 1.0));
  // Muscular thighs & calves
  d = Math.max(d, ellipse(0.41, 0.30, 0.11, 0.19, 0.68));
  d = Math.max(d, ellipse(0.60, 0.30, 0.11, 0.19, 0.68));
  d = Math.max(d, ellipse(0.40, 0.13, 0.085, 0.10, 0.55));
  d = Math.max(d, ellipse(0.66, 0.12, 0.085, 0.10, 0.55));

  return Math.min(1, d);
}

/**
 * Photorealistic 3D Spatial Relief Stage for Alder.
 * Renders the user's real portrait on a depth-displaced curved WebGL mesh surrounded by
 * live 3D falling rain, rising emerald botanical spores, hand-energy volumetric flare,
 * dynamic time-of-day/weather color grading, lightning flashes, breathing motion,
 * and real-time audio-reactive magic synced to Web Audio API speech amplitude.
 */
export function AlderDepthStage3D({
  state,
  context,
  renderQuality = 'auto',
  accentHex = '#34D399',
  paused = false,
  customImageUrl = null,
  audioLevelRef,
  resetSignal = 0,
  className = '',
}: AlderDepthStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef(state);
  const contextRef = useRef(context);
  const accentRef = useRef(accentHex);
  const pausedRef = useRef(paused);
  const qualityRef = useRef<AvatarQualityPreset>(renderQuality);
  const resetRef = useRef(resetSignal);

  stateRef.current = state;
  contextRef.current = context;
  accentRef.current = accentHex;
  pausedRef.current = paused;
  qualityRef.current = renderQuality;

  const isCustom = Boolean(customImageUrl);
  const imageSrc = customImageUrl || AVATAR_URL;

  useEffect(() => {
    resetRef.current = resetSignal;
  }, [resetSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSw = detectSoftwareWebGL();
    const width = Math.max(240, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    let graphics = resolveAvatarGraphicsQuality(
      qualityRef.current,
      captureAvatarGpuEnvironment(width, height, isSw)
    );
    let activePreset = qualityRef.current;

    const renderer = new THREE.WebGLRenderer({
      antialias: graphics.antialias,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(graphics.pixelRatio);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050809');
    scene.fog = new THREE.FogExp2('#050809', 0.14);

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 20);
    camera.position.set(0, 0.36, 2.48);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.65;
    controls.maxDistance = 3.2;
    controls.minAzimuthAngle = -0.26;
    controls.maxAzimuthAngle = 0.26;
    controls.minPolarAngle = Math.PI / 2 - 0.18;
    controls.maxPolarAngle = Math.PI / 2 + 0.14;
    controls.target.set(0, 0.36, 0.09);

    let lastReset = resetRef.current;

    // Sculpted 3D relief portrait plane (fills vertical stage edge-to-edge)
    const planeW = 1.64;
    const planeH = 2.48;
    const segX = isSw ? 40 : 64;
    const segY = isSw ? 56 : 88;
    const reliefGeo = new THREE.PlaneGeometry(planeW, planeH, segX, segY);
    const posAttr = reliefGeo.attributes.position as THREE.BufferAttribute;
    const uvAttr = reliefGeo.attributes.uv as THREE.BufferAttribute;

    const baseZ = new Float32Array(posAttr.count);
    const breathWeight = new Float32Array(posAttr.count);

    for (let i = 0; i < posAttr.count; i += 1) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      const depth = sampleAlderDepth(u, v, isCustom);
      // Gentle curved wrap with natural anatomical depth so facial proportions stay crisp
      const edgeCurve = -0.055 * Math.pow((u - 0.5) * 2, 2);
      const z = depth * 0.17 + edgeCurve;
      baseZ[i] = z;
      posAttr.setZ(i, z);

      // Subtle breathing lift isolated to chest/shoulders region
      const cdx = (u - 0.495) / 0.24;
      const cdy = (v - 0.62) / 0.17;
      const cDist2 = cdx * cdx + cdy * cdy;
      breathWeight[i] = cDist2 < 1 ? Math.pow(1 - cDist2, 2) : 0;
    }
    reliefGeo.computeVertexNormals();

    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');
    const portraitTex = texLoader.load(imageSrc, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      // Crop slightly vertically so head-to-shin fills the stage with rich presence
      if (!isCustom) {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      }
      tex.needsUpdate = true;
    });

    const reliefMat = new THREE.MeshStandardMaterial({
      map: portraitTex,
      roughness: 0.72,
      metalness: 0.04,
      emissive: new THREE.Color('#0c241b'),
      emissiveIntensity: 0.14,
    });
    const reliefMesh = new THREE.Mesh(reliefGeo, reliefMat);
    scene.add(reliefMesh);

    // Subtle soft obsidian vignette frame bevel around the far outer border
    const frameGeo = new THREE.RingGeometry(1.15, 2.2, 48);
    const frameMat = new THREE.MeshBasicMaterial({
      color: '#050809',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.z = 0.45;
    scene.add(frameMesh);

    // Studio & atmospheric lighting (balanced so natural skin tones stay photorealistic)
    const ambient = new THREE.AmbientLight('#f0f4f2', 2.05);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#fff6eb', 0.85);
    keyLight.position.set(0.9, 1.5, 2.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#34d399', 0.26);
    rimLight.position.set(-1.6, 0.8, 1.4);
    scene.add(rimLight);

    // Local emerald magic point light positioned directly over Alder's open left hand
    const handX = (0.835 - 0.5) * planeW;
    const handY = (0.585 - 0.5) * planeH;
    const handZ = 0.24;

    const handLight = new THREE.PointLight('#34d399', isCustom ? 0.2 : 0.72, 1.45, 2.0);
    handLight.position.set(handX, handY, handZ);
    scene.add(handLight);

    const glowTex = createGlowSpriteTexture();

    // Volumetric arcane glow sprite over raised hand (hidden for custom portraits)
    const handGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#52ffb8',
      transparent: true,
      opacity: isCustom ? 0 : 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const handGlow = new THREE.Sprite(handGlowMat);
    handGlow.position.set(handX - 0.01, handY + 0.05, handZ - 0.02);
    handGlow.scale.set(0.54, 0.54, 1);
    scene.add(handGlow);

    // Subtle chest rune ambient shimmer sprite
    const chestGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#34d399',
      transparent: true,
      opacity: isCustom ? 0 : 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chestGlow = new THREE.Sprite(chestGlowMat);
    chestGlow.position.set(0.0, 0.14, 0.36);
    chestGlow.scale.set(0.68, 0.55, 1);
    scene.add(chestGlow);

    // Delicate 3D orbiting druidic rune ring around Alder's glowing hand
    const runeRingGeo = new THREE.RingGeometry(0.11, 0.122, 40);
    const runeRingMat = new THREE.MeshBasicMaterial({
      color: '#6ee7b7',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isCustom ? 0 : 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat);
    runeRing.position.set(handX - 0.01, handY + 0.05, handZ);
    runeRing.rotation.x = Math.PI * 0.34;
    scene.add(runeRing);

    // Drifting 3D emerald botanical spores / fireflies floating in foreground & around hand
    const sporeCount = isSw ? 38 : 72;
    const sporePositions = new Float32Array(sporeCount * 3);
    const sporeSeeds = new Float32Array(sporeCount * 3);
    for (let i = 0; i < sporeCount; i += 1) {
      const nearHand = !isCustom && i < sporeCount * 0.4;
      sporePositions[i * 3] = nearHand
        ? handX + (Math.random() - 0.5) * 0.42
        : (Math.random() - 0.5) * 1.9;
      sporePositions[i * 3 + 1] = nearHand
        ? handY + (Math.random() - 0.3) * 0.45
        : (Math.random() - 0.5) * 2.2;
      sporePositions[i * 3 + 2] = 0.28 + Math.random() * 0.72;
      sporeSeeds[i * 3] = Math.random() * Math.PI * 2;
      sporeSeeds[i * 3 + 1] = 0.25 + Math.random() * 0.55;
      sporeSeeds[i * 3 + 2] = nearHand ? 1 : 0;
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
    const sporeMat = new THREE.PointsMaterial({
      map: glowTex,
      color: '#6ee7b7',
      size: 0.065,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const spores = new THREE.Points(sporeGeo, sporeMat);
    scene.add(spores);

    // Real 3D foreground & midground falling rain streaks (InstancedMesh)
    const rainCount = isSw ? 75 : 140;
    const rainGeo = new THREE.BoxGeometry(0.0028, 0.14, 0.0028);
    const rainMat = new THREE.MeshBasicMaterial({
      color: '#d8eeff',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    const rainX = new Float32Array(rainCount);
    const rainY = new Float32Array(rainCount);
    const rainZ = new Float32Array(rainCount);
    const rainSpd = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i += 1) {
      rainX[i] = (Math.random() - 0.5) * 2.2;
      rainY[i] = (Math.random() - 0.5) * 2.6;
      rainZ[i] = 0.18 + Math.random() * 1.1;
      rainSpd[i] = 2.6 + Math.random() * 1.8;
    }
    scene.add(rainMesh);

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(200, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      graphics = resolveAvatarGraphicsQuality(
        qualityRef.current,
        captureAvatarGpuEnvironment(w, h, isSw)
      );
      renderer.setPixelRatio(graphics.pixelRatio);
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Track pointer interaction so idle parallax pauses smoothly while dragging
    let userDragging = false;
    const onStart = () => {
      userDragging = true;
    };
    const onEnd = () => {
      userDragging = false;
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);

    let rafId = 0;
    let simTime = 0;
    let lastNow = performance.now();
    let lightningFlash = 0;
    let disposed = false;

    const animate = (now: number) => {
      if (disposed) return;
      if (qualityRef.current !== activePreset) {
        activePreset = qualityRef.current;
        graphics = resolveAvatarGraphicsQuality(
          activePreset,
          captureAvatarGpuEnvironment(container.clientWidth, container.clientHeight, isSw)
        );
        renderer.setPixelRatio(graphics.pixelRatio);
        renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
      }
      if (!isSw && now - lastNow < 1000 / graphics.frameCap - 1) {
        rafId = window.requestAnimationFrame(animate);
        return;
      }
      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;

      if (resetRef.current !== lastReset) {
        lastReset = resetRef.current;
        camera.position.set(0, 0.36, 2.48);
        controls.target.set(0, 0.36, 0.09);
      }

      const activeState = stateRef.current;
      const ctx = contextRef.current;
      const isPaused = pausedRef.current;
      const audioAmp = audioLevelRef?.current ?? 0;

      if (!isPaused) {
        simTime += dt;
      }

      // Smooth accent & time-of-day atmospheric color grading
      _accent.set(accentRef.current || '#34D399');
      _bg.set(ctx.scene.bgHex);
      (scene.background as THREE.Color).lerp(_bg, 0.06);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(_bg, 0.06);
        scene.fog.density += (ctx.scene.fogDensity * 0.42 - scene.fog.density) * 0.06;
      }

      // Subtle cinematic tint per time of day (preserves natural skin warmth)
      if (ctx.timeOfDay === 'dawn') _tint.set('#ffeede');
      else if (ctx.timeOfDay === 'day') _tint.set('#ffffff');
      else if (ctx.timeOfDay === 'dusk') _tint.set('#f8e2cf');
      else _tint.set('#d8e6f2');

      if (ctx.weather === 'storm') {
        _tint.multiplyScalar(0.88);
      }
      ambient.color.lerp(_tint, 0.06);
      const targetAmbient =
        ctx.timeOfDay === 'day'
          ? 2.25
          : ctx.timeOfDay === 'dawn'
            ? 2.08
            : ctx.timeOfDay === 'dusk'
              ? 2.02
              : 1.88;
      ambient.intensity += (targetAmbient - ambient.intensity) * 0.06;

      // Occasional dramatic storm lightning flash
      if (ctx.scene.lightningEnabled && !isPaused) {
        if (Math.random() < dt * 0.28) {
          lightningFlash = 1.0;
        }
      }
      lightningFlash = Math.max(0, lightningFlash - dt * 4.2);
      keyLight.intensity = 0.8 + lightningFlash * 2.1;
      rimLight.color.lerp(_accent, 0.08);
      rimLight.intensity = 0.24 + lightningFlash * 1.1 + (activeState === 'speaking' ? 0.22 : 0);

      // Gentle breathing vertex animation on chest/shoulders
      const breathRate =
        activeState === 'speaking'
          ? 2.8
          : activeState === 'listening'
            ? 1.9
            : activeState === 'thinking'
              ? 2.2
              : 1.25;
      const breathDepth = 0.014 + (activeState === 'speaking' ? audioAmp * 0.02 : 0);
      const breathPhase = Math.sin(simTime * breathRate) * breathDepth;

      if (!isPaused) {
        for (let i = 0; i < posAttr.count; i += 1) {
          const bw = breathWeight[i];
          if (bw > 0.001) {
            posAttr.setZ(i, baseZ[i] + breathPhase * bw);
          }
        }
        posAttr.needsUpdate = true;
      }

      // Subtle living idle camera parallax when not dragging
      if (!userDragging && !isPaused) {
        const swayX = Math.sin(simTime * 0.36) * 0.09;
        const swayY = 0.36 + Math.cos(simTime * 0.27) * 0.028;
        camera.position.x += (swayX - camera.position.x) * 0.018;
        camera.position.y += (swayY - camera.position.y) * 0.018;
      }

      // Arcane emerald hand glow, orbiting rune ring & audio-reactive pulse
      const stateBoost =
        activeState === 'speaking'
          ? 0.42 + audioAmp * 1.1 + Math.sin(simTime * 11) * 0.12
          : activeState === 'acting'
            ? 0.5 + Math.sin(simTime * 7) * 0.16
            : activeState === 'thinking'
              ? 0.28 + Math.sin(simTime * 4.5) * 0.12
              : activeState === 'listening'
                ? 0.18 + Math.sin(simTime * 3) * 0.07
                : Math.sin(simTime * 1.8) * 0.06;

      const runeMult = Math.min(1.35, ctx.scene.runeMultiplier);
      handLight.color.copy(_accent);
      handLight.intensity = isCustom ? 0.18 + stateBoost * 0.3 : (0.62 + stateBoost * 0.85) * runeMult;

      if (!isCustom) {
        handGlowMat.color.copy(_accent).lerp(new THREE.Color('#ffffff'), 0.3);
        handGlowMat.opacity = Math.min(0.85, (0.36 + stateBoost * 0.32) * runeMult);
        const gs = 0.4 + stateBoost * 0.14;
        handGlow.scale.set(gs, gs, 1);

        chestGlowMat.color.copy(_accent);
        chestGlowMat.opacity = Math.min(0.22, (0.04 + stateBoost * 0.09) * runeMult);

        runeRingMat.color.copy(_accent).lerp(new THREE.Color('#ffffff'), 0.22);
        runeRingMat.opacity = Math.min(0.75, 0.24 + stateBoost * 0.32);
        runeRing.rotation.z = simTime * (activeState === 'thinking' ? 2.4 : 0.85);
        runeRing.rotation.x = Math.PI * 0.35 + Math.sin(simTime * 1.1) * 0.16;
        const rs = 0.92 + stateBoost * 0.2;
        runeRing.scale.set(rs, rs, 1);
      }

      // Update drifting emerald botanical spores
      const spAttr = sporeGeo.attributes.position as THREE.BufferAttribute;
      sporeMat.color.copy(_accent).lerp(new THREE.Color('#d1fae5'), 0.3);
      sporeMat.opacity = Math.min(0.95, 0.55 + stateBoost * 0.25);
      if (!isPaused) {
        for (let i = 0; i < sporeCount; i += 1) {
          const seed = sporeSeeds[i * 3];
          const spd = sporeSeeds[i * 3 + 1];
          const nearHand = sporeSeeds[i * 3 + 2] > 0.5;
          let y = spAttr.getY(i) + dt * spd * (nearHand ? 0.42 : 0.22);
          let x = spAttr.getX(i) + Math.sin(simTime * 1.4 + seed) * dt * 0.07;
          if (nearHand && y > handY + 0.52) {
            y = handY - 0.06;
            x = handX + (Math.random() - 0.5) * 0.28;
          } else if (!nearHand && y > 1.25) {
            y = -1.25;
            x = (Math.random() - 0.5) * 1.9;
          }
          spAttr.setXY(i, x, y);
        }
        spAttr.needsUpdate = true;
      }

      // Update 3D falling rain streaks
      const rainInt = ctx.scene.rainIntensity;
      rainMesh.visible = rainInt > 0.02;
      if (rainMesh.visible) {
        rainMat.opacity = rainInt * 0.34 + lightningFlash * 0.18;
        const slant = ctx.weather === 'storm' ? -0.18 : -0.05;
        for (let i = 0; i < rainCount; i += 1) {
          if (!isPaused) {
            rainY[i] -= dt * rainSpd[i] * (0.75 + rainInt * 0.65);
            rainX[i] += dt * slant * 2.2;
            if (rainY[i] < -1.35) {
              rainY[i] = 1.35;
              rainX[i] = (Math.random() - 0.5) * 2.3;
            }
          }
          _dummy.position.set(rainX[i], rainY[i], rainZ[i]);
          _dummy.rotation.set(0, 0, slant);
          _dummy.scale.set(1, 0.8 + rainInt * 0.65, 1);
          _dummy.updateMatrix();
          rainMesh.setMatrixAt(i, _dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSw) {
        const gl = renderer.getContext();
        if (gl instanceof WebGL2RenderingContext) {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) gl.deleteSync(sync);
        }
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
      reliefGeo.dispose();
      reliefMat.dispose();
      portraitTex.dispose();
      frameGeo.dispose();
      frameMat.dispose();
      glowTex.dispose();
      handGlowMat.dispose();
      chestGlowMat.dispose();
      runeRingGeo.dispose();
      runeRingMat.dispose();
      sporeGeo.dispose();
      sporeMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      renderer.dispose();
    };
  }, [imageSrc, isCustom, audioLevelRef]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#050809] ${className}`}
      aria-label="Alder photorealistic 3D spatial stage — drag to shift perspective"
    />
  );
}
