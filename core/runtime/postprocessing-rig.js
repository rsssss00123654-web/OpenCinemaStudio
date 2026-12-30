/**
 * explainer-video · core/runtime/postprocessing-rig.js
 * Optional cinematic postprocessing wrapper built on `postprocessing@6.39.6`
 * (peer-compatible with `three@0.170.0`).
 *
 * - Disabled on CPU-safe default profiles.
 * - Always runs strictly on the Three.js WebGL layer BEFORE 2D Canvas subtitles/labels
 *   are composited, keeping Hindi Devanagari text 100% razor-sharp!
 */
import * as THREE from "/node_modules/three/build/three.module.js";

export const COLOR_GRADE_PRESETS = Object.freeze({
  neutral:     { contrast: 0.0,  saturation: 0.0,  vignetteDarkness: 0.0 },
  documentary: { contrast: 0.08, saturation: 0.08, vignetteDarkness: 0.30 },
  industrial:  { contrast: 0.12, saturation: 0.10, vignetteDarkness: 0.34 },
  warmCinema:  { contrast: 0.10, saturation: 0.14, vignetteDarkness: 0.38 },
  cleanTech:    { contrast: 0.06, saturation: 0.04, vignetteDarkness: 0.22 },
  cosmicCinema: { contrast: 0.14, saturation: 0.06, vignetteDarkness: 0.34 },
});

export async function createPostprocessingRig(renderer, scene, camera, opts = {}) {
  const grade = opts.colorGrade ? (COLOR_GRADE_PRESETS[opts.colorGrade] || COLOR_GRADE_PRESETS.documentary) : null;
  const {
    enabled = false,
    bloom = true,
    bloomIntensity = 0.42,
    bloomThreshold = 0.78,
    bloomSmoothing = 0.25,
    vignette = true,
    vignetteDarkness = grade ? grade.vignetteDarkness : 0.34,
    contrast = grade ? grade.contrast : 0.08,
    saturation = grade ? grade.saturation : 0.08,
    filmGrain = false,
    grainOpacity = 0.035,
    smaa = false,
  } = opts;

  if (!enabled) {
    return {
      enabled: false,
      engine: "direct-webgl-fallback",
      render() { renderer.render(scene, camera); },
      dispose() {},
    };
  }

  try {
    const pp = await import("/node_modules/postprocessing/build/index.js");
    const composer = new pp.EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    composer.addPass(new pp.RenderPass(scene, camera));

    const effects = [];
    if (bloom) {
      effects.push(new pp.BloomEffect({
        intensity: bloomIntensity,
        luminanceThreshold: bloomThreshold,
        luminanceSmoothing: bloomSmoothing,
        mipmapBlur: true,
      }));
    }
    if (contrast !== 0) {
      effects.push(new pp.BrightnessContrastEffect({ brightness: 0.0, contrast }));
    }
    if (saturation !== 0) {
      effects.push(new pp.HueSaturationEffect({ hue: 0.0, saturation }));
    }
    if (vignette && vignetteDarkness > 0) {
      effects.push(new pp.VignetteEffect({ eskil: false, offset: 0.32, darkness: vignetteDarkness }));
    }
    if (filmGrain && pp.NoiseEffect) {
      const noise = new pp.NoiseEffect({ premultiply: true });
      if (noise.blendMode?.opacity) noise.blendMode.opacity.value = grainOpacity;
      effects.push(noise);
    }
    effects.push(new pp.ToneMappingEffect({ mode: pp.ToneMappingMode.ACES_FILMIC }));
    if (smaa) {
      effects.push(new pp.SMAAEffect());
    }

    const effectPass = new pp.EffectPass(camera, ...effects);
    composer.addPass(effectPass);

    return {
      enabled: true,
      engine: "postprocessing@6.39.6",
      composer,
      render() { composer.render(); },
      dispose() { composer.dispose(); },
    };
  } catch (err) {
    return {
      enabled: false,
      engine: "direct-webgl-fallback",
      fallbackReason: err.message,
      render() { renderer.render(scene, camera); },
      dispose() {},
    };
  }
}
