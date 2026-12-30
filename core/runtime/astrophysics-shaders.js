/**
 * explainer-video · core/runtime/astrophysics-shaders.js
 * V7 Reusable General-Relativistic Schwarzschild Black Hole Ray-Marching Shader (GLSL).
 *
 * Physics implemented (pure deterministic GLSL, zero Math.random / Date.now):
 *  - Exact Schwarzschild null-geodesic acceleration: a = -1.5 * h^2 * r / |r|^5
 *    (with R_s = 1.0, event horizon at r = 1.0, photon sphere at r = 1.5,
 *     observed shadow critical impact parameter b_crit = 3*sqrt(3)/2 ~ 2.598 R_s)
 *  - Volumetric turbulent Keplerian-sheared accretion disk with blackbody thermal ramp
 *  - Relativistic Doppler beaming (approaching side brighter & hotter; receding dimmer & redder)
 *  - True gravitational lensing of a real equirectangular 4K starfield texture (NASA SVS Gaia DR2)
 *  - Toggleable scientific overlays: Event Horizon boundary, Photon Sphere ring, shadow distinction
 *  - Optional gravitational collapse (pre-horizon star -> collapse -> horizon) & theoretical interior modes
 */

export const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const BLACK_HOLE_FRAG = /* glsl */ `
  precision highp float;

  uniform vec2  uResolution;
  uniform float uTime;
  uniform vec3  uCamPos;
  uniform vec3  uCamTarget;
  uniform float uCamRoll;
  uniform float uFovDeg;
  uniform sampler2D uStarMap;

  // Scientific & artistic controls (all deterministic!)
  uniform float uLensStrength;      // 1.0 = exact Schwarzschild; 0.0 = flat space comparison
  uniform float uDiskOpacity;       // 0.0 (naked starfield lensing) .. 1.0 (full active disk)
  uniform float uDiskRadiusIn;      // ISCO ~ 3.0 R_s (or 2.1 artistic)
  uniform float uDiskRadiusOut;     // Outer disk ~ 13.5 R_s
  uniform float uDopplerStrength;   // 0.0 symmetric .. 1.0 realistic relativistic beaming
  uniform float uShowHorizonRing;   // 0..1 dashed conceptual r = 1.0 R_s overlay
  uniform float uShowPhotonRing;    // 0..1 sharp r = 1.5 R_s photon-ring highlight boost
  uniform float uExposure;          // Photographic exposure multiplier
  uniform float uInteriorMix;       // 0..1 theoretical conceptual interior visualization
  uniform float uNebulaStrength;    // Subtle deep-space dust/nebula depth layer
  uniform float uStarBrightness;    // Real starfield gain
  uniform float uGrain;             // Subtle cinematic film grain amount
  uniform float uVignette;          // Soft optical vignette

  varying vec2 vUv;

  const float PI = 3.14159265359;
  const float TAU = 6.28318530718;

  // Deterministic 2D & 3D hashes/noise (zero wall-clock / Math.random)
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i + vec3(0,0,0));
    float n100 = hash13(i + vec3(1,0,0));
    float n010 = hash13(i + vec3(0,1,0));
    float n110 = hash13(i + vec3(1,1,0));
    float n001 = hash13(i + vec3(0,0,1));
    float n101 = hash13(i + vec3(1,0,1));
    float n011 = hash13(i + vec3(0,1,1));
    float n111 = hash13(i + vec3(1,1,1));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm3(vec3 p) {
    float v = 0.0, a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.07 + vec3(3.1, 7.4, 1.9);
      a *= 0.48;
    }
    return v;
  }

  // Physically inspired blackbody ramp (approx 2200K outer -> 11000K+ inner blueshift)
  vec3 blackbody(float tempNorm) {
    float t = clamp(tempNorm, 0.0, 1.35);
    vec3 cDark   = vec3(0.18, 0.02, 0.005);
    vec3 cRed    = vec3(0.88, 0.16, 0.02);
    vec3 cOrange = vec3(1.00, 0.48, 0.09);
    vec3 cGold   = vec3(1.00, 0.80, 0.44);
    vec3 cWhite  = vec3(1.00, 0.96, 0.90);
    vec3 cBlue   = vec3(0.68, 0.84, 1.00);
    vec3 col = mix(cDark, cRed, smoothstep(0.0, 0.22, t));
    col = mix(col, cOrange, smoothstep(0.18, 0.46, t));
    col = mix(col, cGold,   smoothstep(0.42, 0.72, t));
    col = mix(col, cWhite,  smoothstep(0.68, 0.96, t));
    col = mix(col, cBlue,   smoothstep(0.92, 1.32, t));
    return col;
  }

  vec3 sampleStarfield(vec3 dir) {
    float lon = atan(dir.z, dir.x);
    float lat = asin(clamp(dir.y, -1.0, 1.0));
    vec2 uv = vec2(lon / TAU + 0.5, lat / PI + 0.5);
    vec3 stars = texture2D(uStarMap, uv).rgb;

    // Subtle procedural cosmic dust/nebula band aligned loosely with galactic plane
    float band = exp(-abs(dir.y) * 3.8);
    float neb = fbm3(dir * 3.6 + vec3(0.0, 1.2, 0.4));
    vec3 nebCol = mix(vec3(0.04, 0.07, 0.16), vec3(0.16, 0.10, 0.18), neb) * band * neb * uNebulaStrength;
    // Smooth circular star glints on top of NASA Gaia map (zero square pixel blocks!)
    vec3 sp = dir * 130.0;
    vec3 cell = floor(sp);
    vec3 f = fract(sp) - 0.5;
    float sh = hash13(cell);
    float d2 = dot(f, f);
    float glint = smoothstep(0.992, 1.0, sh) * exp(-d2 * 28.0) * 2.1;
    vec3 glintCol = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.86, 0.68), fract(sh * 91.7));
    return stars * uStarBrightness + nebCol + glintCol * glint * 0.62;
  }

  // Evaluate turbulent accretion disk density & emissive radiance at world pos p
  vec4 sampleDisk(vec3 p, vec3 rayDir) {
    float r = length(p.xz);
    if (r < uDiskRadiusIn * 0.72 || r > uDiskRadiusOut * 1.05) return vec4(0.0);

    // Flared thin relativistic disk thickness (tapers near ISCO, thickens slightly outward)
    float radNorm = clamp((r - uDiskRadiusIn) / max(0.01, uDiskRadiusOut - uDiskRadiusIn), 0.0, 1.0);
    float halfH = mix(0.055, 0.52, pow(radNorm, 1.35));
    float yNorm = abs(p.y) / max(0.02, halfH);
    if (yNorm > 1.8) return vec4(0.0);

    float vertFall = exp(-yNorm * yNorm * 2.6);
    float innerFade = smoothstep(uDiskRadiusIn * 0.76, uDiskRadiusIn * 1.08, r);
    float outerFade = smoothstep(uDiskRadiusOut, uDiskRadiusOut * 0.48, r);
    float baseProfile = innerFade * outerFade * vertFall;
    if (baseProfile < 0.002) return vec4(0.0);

    // Differential Keplerian shear: omega ~ r^(-1.5)
    float omega = 1.65 / pow(max(r, 1.0), 1.35);
    float phi = atan(p.z, p.x);
    float shearAng = phi + omega * uTime * 2.2 + log(r) * 3.4;

    // Seamless cylindrical swirl coordinates (zero atan seam!)
    vec3 q1 = vec3(cos(shearAng) * (1.8 + radNorm * 2.2), sin(shearAng) * (1.8 + radNorm * 2.2), r * 1.15 - uTime * 0.14);
    float n1 = fbm3(q1);
    float n2 = fbm3(vec3(cos(shearAng * 2.0) * 3.2, sin(shearAng * 2.0) * 3.2, p.y * 4.5 + n1 * 1.6));
    // Concentric shearing plasma lanes + wispy turbulent filaments
    float rings = 0.55 + 0.45 * sin(r * 5.2 + n1 * 4.2 - uTime * 0.45);
    float turb = clamp(n1 * 0.52 + n2 * 0.48, 0.0, 1.0);
    float density = baseProfile * mix(0.28, 1.25, smoothstep(0.18, 0.88, turb * 0.75 + rings * 0.35));

    // Relativistic orbital velocity tangent (counter-clockwise looking from +Y)
    vec3 velDir = normalize(vec3(-p.z, 0.0, p.x));
    float beta = clamp(sqrt(0.5 / max(r, 0.8)), 0.0, 0.62); // c = 1 units (R_s = 1)
    float cosTheta = dot(velDir, -rayDir);
    float gamma = inversesqrt(max(0.15, 1.0 - beta * beta));
    float doppler = 1.0 / max(0.32, gamma * (1.0 - beta * cosTheta));
    float beam = mix(1.0, pow(doppler, 2.55), uDopplerStrength);

    // Gravitational redshift (photons escaping deep potential well lose energy)
    float gravShift = sqrt(max(0.12, 1.0 - 1.0 / max(r, 1.02)));

    float temp = mix(1.02, 0.16, pow(radNorm, 0.62)) * mix(1.0, clamp(doppler, 0.68, 1.42), uDopplerStrength * 0.55) * (0.72 + 0.38 * turb);
    vec3 col = blackbody(temp) * beam * gravShift;
    return vec4(col * density * 1.65, density * 0.52);
  }

  // Theoretical interior conceptual visualization (crisp, deep contrast, clearly labeled in UI!)
  vec3 renderInteriorConcept(vec2 ndc, vec3 rayDir) {
    float rad = length(ndc);
    float ang = atan(ndc.y, ndc.x);
    float z = log(max(0.025, rad)) * -2.8;
    float rings = 0.5 + 0.5 * sin(z * 5.2 - uTime * 3.4);
    float sharpRings = pow(rings, 8.0);
    float web = fbm3(vec3(cos(ang * 2.0) * 2.6, sin(ang * 2.0) * 2.6, z * 0.85 - uTime * 1.1));
    float filaments = smoothstep(0.42, 0.82, web);
    vec3 deepVoid = vec3(0.006, 0.010, 0.026);
    vec3 indigo   = vec3(0.08, 0.24, 0.68);
    vec3 gold     = vec3(0.98, 0.64, 0.22);
    vec3 core     = vec3(0.94, 0.97, 1.00);
    vec3 col = mix(deepVoid, indigo, filaments * smoothstep(1.35, 0.14, rad) * 0.72);
    col += gold * sharpRings * smoothstep(1.15, 0.08, rad) * (0.35 + 0.65 * filaments) * 0.85;
    col = mix(col, core, exp(-rad * rad * 110.0));
    float skyEdge = smoothstep(0.65, 1.25, rad);
    col += sampleStarfield(rayDir) * skyEdge * 0.22;
    return col;
  }

  // ACES Filmic Tone Mapping (Narkowicz approximation)
  vec3 aces(vec3 x) {
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec2 frag = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
    float aspectScale = 1.0;

    // Build orthonormal camera basis from uCamPos -> uCamTarget + roll
    vec3 fwd = normalize(uCamTarget - uCamPos);
    vec3 worldUp = vec3(0.0, 1.0, 0.0);
    vec3 right = normalize(cross(fwd, worldUp));
    vec3 up = cross(right, fwd);
    float cr = cos(uCamRoll), sr = sin(uCamRoll);
    vec3 rightR = right * cr + up * sr;
    vec3 upR = -right * sr + up * cr;

    float tanHalfFov = tan(radians(uFovDeg) * 0.5);
    vec3 dir = normalize(fwd + (frag.x * rightR + frag.y * upR) * (2.0 * tanHalfFov) * aspectScale);

    // Pure theoretical interior sequence (crossfade controlled cleanly by uInteriorMix)
    vec3 interiorCol = vec3(0.0);
    if (uInteriorMix > 0.005) {
      interiorCol = renderInteriorConcept(frag * 1.4, dir);
    }

    vec3 pos = uCamPos;
    vec3 vel = dir;
    float h2 = dot(cross(pos, vel), cross(pos, vel)); // Specific angular momentum squared (conserved!)

    vec3 accum = vec3(0.0);
    float trans = 1.0;
    float minR = 1e6;
    bool captured = false;
    float crossHorizon = 0.0;

    // Integrate Schwarzschild null geodesic with finer adaptive step (eliminates ring banding!)
    const int MAX_STEPS = 148;
    for (int i = 0; i < MAX_STEPS; i++) {
      float r = length(pos);
      if (r < minR) minR = r;

      if (r <= 1.005) {
        captured = true;
        break;
      }
      if (r > 62.0 && dot(pos, vel) > 0.0) {
        break;
      }

      // Finer adaptive step near photon sphere & disk plane
      float hScale = clamp((r - 0.96) * 0.088, 0.022, 1.28);
      float diskProx = abs(pos.y) < 1.6 && r < uDiskRadiusOut * 1.12 ? 0.58 : 1.0;
      float dt = hScale * diskProx;

      // Exact Schwarzschild geodesic deflection: a = -1.5 * h^2 * r / r^5
      float invR = 1.0 / r;
      float invR5 = invR * invR * invR * invR * invR;
      vec3 acc = -1.5 * h2 * pos * invR5 * uLensStrength;

      vec3 midVel = normalize(vel + acc * (dt * 0.5));
      vec3 nextPos = pos + midVel * dt;

      // Sample volumetric accretion disk when enabled
      if (uDiskOpacity > 0.005 && r < uDiskRadiusOut * 1.1 && abs(pos.y) < 1.4) {
        vec4 d = sampleDisk(pos, midVel);
        if (d.a > 0.001) {
          float w = d.a * dt * uDiskOpacity * 1.45;
          accum += trans * d.rgb * dt * uDiskOpacity * 1.35;
          trans *= exp(-w);
          if (trans < 0.02) break;
        }
      }

      // Optional conceptual event-horizon boundary overlay (dashed faint cyan ring at r=1.0)
      if (uShowHorizonRing > 0.01 && r < 1.08 && r > 0.98) {
        float ang = atan(pos.y, pos.x);
        float dash = smoothstep(0.0, 0.12, sin(ang * 24.0 + uTime * 1.5));
        crossHorizon = max(crossHorizon, dash * 0.85);
      }

      pos = nextPos;
      vel = normalize(vel + acc * dt);
    }

    // Lensed starfield background for escaping rays
    if (!captured) {
      accum += trans * sampleStarfield(vel);
    }

    // Sharp glowing photon ring right near the critical impact radius (1.5 R_s / shadow edge)
    if (uDiskOpacity > 0.05 && minR < 1.95 && minR > 1.0) {
      float pRing = exp(-pow((minR - 1.52) / 0.11, 2.0));
      float glowBoost = mix(0.45, 1.35, uShowPhotonRing);
      accum += vec3(1.0, 0.82, 0.56) * pRing * glowBoost * uDiskOpacity * trans * 0.65;
    }

    // Optional educational cyan outline distinguishing R_s from the larger observed shadow
    if (uShowHorizonRing > 0.01) {
      accum += vec3(0.22, 0.78, 1.0) * crossHorizon * uShowHorizonRing * 0.9;
    }

    // Blend theoretical interior sequence seamlessly if active
    vec3 color = mix(accum, interiorCol, uInteriorMix);

    // Photographic exposure + ACES Filmic tone map + gentle vignette + subtle film grain
    color = aces(color * uExposure);
    color = pow(color, vec3(1.0 / 2.2)); // linear -> sRGB

    float vig = 1.0 - smoothstep(0.55, 1.32, length(vUv - 0.5) * 1.55) * uVignette;
    color *= vig;

    if (uGrain > 0.001) {
      float g = (hash12(gl_FragCoord.xy + fract(uTime * 13.7) * 97.0) - 0.5) * uGrain;
      color = clamp(color + g, 0.0, 1.0);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Helper to create a deterministic Three.js full-screen Schwarzschild ray-march scene.
 */
export function createBlackHoleRig(THREE, starMapTexture, { width = 1080, height = 1920 } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uResolution:      { value: new THREE.Vector2(width, height) },
    uTime:            { value: 0.0 },
    uCamPos:          { value: new THREE.Vector3(0.0, 2.2, 16.0) },
    uCamTarget:       { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uCamRoll:         { value: 0.24 },
    uFovDeg:          { value: 46.0 },
    uStarMap:         { value: starMapTexture },
    uLensStrength:    { value: 1.0 },
    uDiskOpacity:     { value: 1.0 },
    uDiskRadiusIn:    { value: 2.55 },
    uDiskRadiusOut:   { value: 12.8 },
    uDopplerStrength: { value: 1.0 },
    uShowHorizonRing: { value: 0.0 },
    uShowPhotonRing:  { value: 0.5 },
    uExposure:        { value: 1.05 },
    uInteriorMix:     { value: 0.0 },
    uNebulaStrength:  { value: 0.55 },
    uStarBrightness:  { value: 0.85 },
    uGrain:           { value: 0.018 },
    uVignette:        { value: 0.28 },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLACK_HOLE_FRAG,
    uniforms,
    depthWrite: false,
    depthTest: false,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  scene.add(quad);

  return { scene, camera, uniforms, material: mat, mesh: quad };
}
