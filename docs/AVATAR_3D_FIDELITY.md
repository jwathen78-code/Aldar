# Aldar 3D Avatar — Cinematic Fidelity & Performance Standard

**Status:** Code foundations are implemented on the Phase 2 development branch, but no photorealistic, facially rigged production GLB or physical-device/GPU evaluation has been verified.

## Visual quality requirement

- **Real 3D**, full-body orbitable avatar on Android and Windows, not a flat video or portrait promoted as a 3D model. Keep the portrait depth-relief view as a lightweight visual fallback.
- Physically based materials (PBR): calibrated base color, normal, ambient occlusion, metallic/roughness and optional subsurface/skin cues where renderer support permits. Skin should be matte unless rain or environmental context warrants subtle moisture.
- Detailed, consistent character likeness across platforms. Texture quality should be judged at close-up bust framing, not only from a distant full-body view. Use clean UV mapping and hair geometry/textures appropriate to GPU budgets.
- Facial rig: **jawOpen / mouthOpen or viseme morph targets**, preferably additional phoneme visemes, blinks and expressions. Audio-reactive mouth animation currently handles named jaw/viseme morphs. Richer phoneme alignment, emotion and eye tracking require future rig/voice integration.
- Body rig: idle breathing, listening, thinking, speaking and spellcasting/gesture clips, consistently named for automatic state selection and smooth cross-fading. No unnatural snapping, clipping, or non-looping idle poses.
- Smooth transitions for clothing, lighting, facial expressions and motion. Animated magical accents should complement—not obscure—the character.
- Sensible visual defaults: accurate skin color, antialiased silhouettes where supported, believable shadows and dynamic lighting with sRGB/ACES tone mapping.

## Platform-specific quality controls

The shared renderer exposes **Auto, Battery, Balanced, High, Ultra**:

| Preset | Primary use | Rendering | Shadow map | Texture budget |
|---|---|---|---|---|
| Auto | Recommended | Mobile targets Balanced, desktop targets High | Based on GPU | Based on GPU |
| Battery | Software/low-power | 1× maximum DPR | Disabled | 512 px |
| Balanced | Android sustained use | Up to 1.5× DPR | 512 px | 1024 px |
| High | Desktop/recent devices | Up to 2× DPR | 1024 px | 2048 px |
| Ultra | Strong discrete/modern GPUs | Up to 2.5× DPR | 2048 px | 4096 px |

The renderer has a separate rendered-pixel budget. **Ultra is a quality ceiling, not a promise of 4K/60 FPS on every phone.** Resolution and material details should step down gracefully when GPU load, battery drain or thermal throttling makes the higher setting unsustainable. Dynamic frame-time feedback and runtime thermal policy still require implementation.

## Accepting external models

- Import only self-contained **GLB v2** media files; validate magic bytes, declared length and maximum size. External resource loads, executable scripts and untrusted extensions must not be permitted by default.
- Validate triangle count, mesh count and bones after parsing against preset budgets before displaying. Size alone does **not** guarantee realistic visual quality.
- Prefer realistic, optimized models with baked PBR maps, animations and facial shapes. Target **2K PBR texture sets** on capable Android hardware and **4K texture sets** for Ultra desktop if GPU memory allows.
- Default optimization targets: keep the complete model within 96 MiB and avoid excessively dense hair strands, uncompressed texture atlases or unnecessary skeletal bones. Use separate LOD meshes/texture variants for close-up versus distance in the production asset pipeline.
- Add KTX2/Basis texture transcoding, compressed geometry support, GPU profiling and native asset signatures only with verified, bundled decoder dependencies. None of those features is claimed as implemented yet.
- The existing imported GLB model is *not* verified until a real file is supplied, the facial mesh inspected, and the complete animation/memory performance tested.

## Acceptance and quality gates

- Desktop: visually stable 60 FPS target on a supported Windows machine at the selected appropriate graphics preset, including lip animation and state changes.
- Samsung Galaxy S25 Ultra: sustained, thermally stable mobile rendering with no forced battery-draining Ultra mode and reliable return from background/reboot. Benchmark frame pacing, peak RAM/VRAM, battery use and heat on real hardware.
- Correct full-body anatomy and character resemblance, expressions and lifelike speaking; no lip snapping, distorted skin normals, shader compilation errors or missing textures.
- Check graphics-context loss and recovery, offline loading, portrait landscape rotation, high-DPI and low-memory conditions.
- Cross-device sync must transfer validated assets by encrypted ciphertext + integrity hashes and preserve approved appearance/rig settings without syncing privileged device controls.
- Do not label Aldar's 3D avatar 'photorealistic production-ready' until a **specific rigged production GLB** passes real Android and Windows visual acceptance tests.

## Existing Phase 2 implementation

- PBR Three.js renderer with studio lighting, ACES tonemapping, orbit controls and full-body procedural fallback.
- Adjustable Auto/Battery/Balanced/High/Ultra GPU quality profiles and runtime quality switching.
- Header and size validation for imported GLBs, mesh-budget checks and failures that leave the original avatar visible.
- Audio-reactive jaw/viseme morph animation on imported facially rigged meshes, and semantic selection/crossfade of idle, talk, think, listen and spellcasting animation clips.
- Automated tests for quality profiles, GLB headers, mesh budgets and animation matching. **CI test success is not real-device rendering certification.**

**External dependency left for final acceptance:** an approved production-quality rigged GLB and access to Android/Windows target hardware for render/voice/thermal tests.
