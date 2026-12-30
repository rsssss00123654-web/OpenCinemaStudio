/**
 * explainer-video · core/runtime/character-rig.js
 * V8 Reusable Stylized 3D Character Animation, Expression & Rhubarb Lip-Sync Rig.
 *
 * Features (100% deterministic functions of `t`, zero Math.random / Date.now):
 *  - Multi-part rounded stylized anatomy (NOT stick figures or plain boxes!)
 *  - Glossy cornea eyes with iris, pupil, specular catchlight & animated eyelids
 *    (automatic blinking, sleepy droop, laughing squint, wide shock)
 *  - Articulated expressive eyebrows (exhausted, sarcastic, excited, innocent, smug, sleepy, laughing, shocked)
 *  - Articulated inner mouth cavity + teeth + tongue driven directly by Rhubarb Preston Blair
 *    viseme cues (A, B, C, D, E, F, G, H, X)
 *  - Sculpted torso/jacket/hoodie, hair/hats/badges, articulated arms/forearms/hands/legs/shoes
 *  - Squash & stretch root pivot + walk/run/slump/cheer/shrug/flex/sleep/laugh pose helpers
 */

// Preston Blair viseme shapes mapped to { openY, widthX, round, smile }
export const VISEME_SHAPES = Object.freeze({
  X: { openY: 0.06, widthX: 0.85, round: 0.0, showTeeth: 0.0 }, // rest closed
  A: { openY: 0.04, widthX: 0.90, round: 0.0, showTeeth: 0.0 }, // M, B, P pressed
  B: { openY: 0.26, widthX: 1.05, round: 0.0, showTeeth: 0.7 }, // consonants / K, S, T
  C: { openY: 0.56, widthX: 1.02, round: 0.1, showTeeth: 0.6 }, // EH, AE
  D: { openY: 0.92, widthX: 0.94, round: 0.2, showTeeth: 0.8 }, // AA wide open
  E: { openY: 0.62, widthX: 0.76, round: 0.55, showTeeth: 0.3 }, // AO, ER
  F: { openY: 0.36, widthX: 0.54, round: 0.90, showTeeth: 0.0 }, // UW, OW, W rounded
  G: { openY: 0.24, widthX: 0.98, round: 0.0, showTeeth: 0.9 }, // F, V
  H: { openY: 0.68, widthX: 0.95, round: 0.15, showTeeth: 0.5 }, // L tongue up
});

export function sampleVisemeAt(cues, t) {
  if (!cues || !cues.length) return "X";
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (t >= c.start && t < c.end) return c.value || "X";
  }
  return "X";
}

function makeBadgeTexture(text, bg, fg, border) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 192;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(12, 12, 488, 168, 34); ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 10; ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = "900 112px 'Inter', sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 102);
  return c;
}

/**
 * Builds a charming stylized Pixar/Toy-Story-proportioned 3D character rig.
 */
export function buildStylizedCharacter(THREE, opts = {}) {
  const {
    name = "char",
    skinColor = "#D99C76",
    outfitColor = "#2E4057",
    outfitAccent = "#F59E0B",
    pantsColor = "#1E293B",
    hairColor = "#1C1917",
    shoeColor = "#1F2937",
    badgeText = null,
    badgeBg = "#0F172A",
    badgeFg = "#FBBF24",
    tieColor = null,
    hasGlasses = false,
    hasPartyHat = false,
    hasUnderEyeBags = false,
    hasMoustache = false,
    muscleScale = 1.0,
    heightScale = 1.0,
  } = opts;

  const skinMat   = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.56, metalness: 0.04 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.68, metalness: 0.05 });
  const accentMat = new THREE.MeshStandardMaterial({ color: outfitAccent, roughness: 0.45, metalness: 0.15 });
  const pantsMat  = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.78, metalness: 0.04 });
  const hairMat   = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.62, metalness: 0.06 });
  const shoeMat   = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.50, metalness: 0.10 });
  const blushMat  = new THREE.MeshStandardMaterial({ color: "#E07A7A", roughness: 0.85, transparent: true, opacity: 0.36 });

  const root = new THREE.Group();
  root.name = name;
  root.scale.setScalar(heightScale);

  // Squash & stretch inner pivot anchored at ground (y = 0)
  const squash = new THREE.Group();
  root.add(squash);

  // Hip pivot (center of body sway & bounce)
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  squash.add(hips);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.10, 8, 16), pantsMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.y = -0.02;
  hips.add(pelvis);

  // Legs (articulated hip -> thigh -> knee -> shin -> shoe!)
  const makeLeg = (side) => {
    const hipJ = new THREE.Group();
    hipJ.position.set(side * 0.15, -0.06, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.30, 8, 14), pantsMat);
    thigh.position.y = -0.20;
    hipJ.add(thigh);
    const kneeJ = new THREE.Group();
    kneeJ.position.y = -0.40;
    hipJ.add(kneeJ);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.28, 8, 14), pantsMat);
    shin.position.y = -0.18;
    kneeJ.add(shin);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), shoeMat);
    shoe.scale.set(0.95, 0.58, 1.55);
    shoe.position.set(0, -0.37, 0.08);
    kneeJ.add(shoe);
    const sole = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 10), new THREE.MeshStandardMaterial({ color: "#E2E8F0", roughness: 0.7 }));
    sole.scale.set(0.95, 0.22, 1.50);
    sole.position.set(0, -0.425, 0.08);
    kneeJ.add(sole);
    hips.add(hipJ);
    return { hipJ, kneeJ };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Spine / Torso (rounded stylized chest!)
  const spine = new THREE.Group();
  spine.position.y = 0.06;
  hips.add(spine);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28 * Math.sqrt(muscleScale), 0.38, 10, 20), outfitMat);
  torso.scale.set(1.06 * muscleScale, 1.0, 0.80);
  torso.position.y = 0.32;
  spine.add(torso);

  // Collar / trim ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 10, 24), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.62;
  spine.add(collar);

  // Optional crooked tie (for exhausted 2026!)
  let tie = null;
  if (tieColor) {
    tie = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.36, 4),
      new THREE.MeshStandardMaterial({ color: tieColor, roughness: 0.55 })
    );
    tie.rotation.z = Math.PI + 0.14; // slightly crooked exhausted look!
    tie.scale.set(1.0, 0.72, 0.35);
    tie.position.set(0.02, 0.21, 0.245);
    spine.add(tie);
  }

  // Optional crisp printed year/character badge on chest
  if (badgeText) {
    const tex = new THREE.CanvasTexture(makeBadgeTexture(badgeText, badgeBg, badgeFg, outfitAccent));
    tex.colorSpace = THREE.SRGBColorSpace;
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.16),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true })
    );
    badge.position.set(0, 0.46, 0.25 * 0.85 + 0.042);
    spine.add(badge);
  }

  // Articulated Arms (shoulder -> upper arm -> elbow -> forearm -> hand with thumb!)
  const makeArm = (side) => {
    const shJ = new THREE.Group();
    shJ.position.set(side * 0.34 * muscleScale, 0.54, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.088 * muscleScale, 0.25, 8, 14), outfitMat);
    upper.position.y = -0.17;
    shJ.add(upper);
    const elJ = new THREE.Group();
    elJ.position.y = -0.34;
    shJ.add(elJ);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.075 * Math.sqrt(muscleScale), 0.22, 8, 14), skinMat);
    fore.position.y = -0.14;
    elJ.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), skinMat);
    hand.position.y = -0.31;
    elJ.add(hand);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.04, 6, 8), skinMat);
    thumb.position.set(-side * 0.07, -0.29, 0.05);
    thumb.rotation.z = side * 0.6;
    elJ.add(thumb);
    spine.add(shJ);
    return { shJ, elJ, hand };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Neck + Expressive Stylized Head (slightly larger cartoon appeal!)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.18, 16), skinMat);
  neck.position.y = 0.66;
  spine.add(neck);

  const head = new THREE.Group();
  head.position.y = 1.00;
  spine.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.35, 32, 24), skinMat);
  skull.scale.set(0.96, 1.04, 0.94);
  head.add(skull);

  // Rounded cheeks + ears + sculpted nose
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), skinMat);
    ear.scale.set(0.55, 0.95, 0.72);
    ear.position.set(s * 0.34, -0.02, -0.02);
    head.add(ear);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), blushMat);
    cheek.scale.set(1.15, 0.65, 0.42);
    cheek.position.set(s * 0.19, -0.07, 0.27);
    head.add(cheek);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), skinMat);
  nose.scale.set(0.85, 0.85, 1.12);
  nose.position.set(0, -0.01, 0.35);
  head.add(nose);

  // Sculpted stylized hair tufts (clean hairline strictly above thick eyebrows!)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.360, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.44), hairMat);
  hairCap.position.set(0, 0.075, -0.025);
  hairCap.rotation.x = -0.22;
  head.add(hairCap);
  for (let i = -2; i <= 2; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.20, 10), hairMat);
    tuft.position.set(i * 0.09, 0.355, 0.09 - Math.abs(i) * 0.04);
    tuft.rotation.set(0.28, 0, -i * 0.22);
    head.add(tuft);
  }

  // Glossy Cornea Eyes + Iris + Pupil + Specular Catchlight + Eyelids!
  const scleraMat = new THREE.MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.12, metalness: 0.02 });
  const irisMat = new THREE.MeshStandardMaterial({ color: "#1E293B", roughness: 0.10 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: "#05070B" });
  const glintMat = new THREE.MeshBasicMaterial({ color: "#FFFFFF" });
  const bagMat = new THREE.MeshStandardMaterial({ color: "#6E4B5A", roughness: 0.85, transparent: true, opacity: 0.65 });

  const makeEye = (side) => {
    const eyeG = new THREE.Group();
    eyeG.position.set(side * 0.135, 0.065, 0.285);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 16), scleraMat);
    sclera.scale.set(0.95, 1.08, 0.55);
    eyeG.add(sclera);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.050, 16, 12), irisMat);
    iris.scale.set(1, 1, 0.45);
    iris.position.set(0, 0, 0.038);
    eyeG.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), pupilMat);
    pupil.position.set(0, 0, 0.052);
    eyeG.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), glintMat);
    glint.position.set(0.018, 0.022, 0.060);
    eyeG.add(glint);

    // Upper & lower eyelids cleanly positioned outside sclera (zero z-fighting!)
    const upperLid = new THREE.Mesh(new THREE.SphereGeometry(0.104, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), skinMat);
    upperLid.scale.set(1.00, 1.08, 0.64);
    upperLid.rotation.x = -1.05; // wide open
    eyeG.add(upperLid);
    const lowerLid = new THREE.Mesh(new THREE.SphereGeometry(0.104, 16, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), skinMat);
    lowerLid.scale.set(1.00, 1.08, 0.64);
    lowerLid.rotation.x = 1.05; // wide open
    eyeG.add(lowerLid);

    if (hasUnderEyeBags) {
      const bag = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.016, 8, 16, Math.PI), bagMat);
      bag.position.set(0, -0.055, 0.038);
      bag.rotation.z = Math.PI;
      eyeG.add(bag);
    }
    head.add(eyeG);
    return { eyeG, iris, upperLid, lowerLid };
  };
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);

  // Expressive thick eyebrows
  const browMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72 });
  const makeBrow = (side) => {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.11, 6, 10), browMat);
    b.rotation.z = Math.PI / 2;
    b.position.set(side * 0.135, 0.195, 0.30);
    head.add(b);
    return b;
  };
  const browL = makeBrow(-1);
  const browR = makeBrow(1);

  // Articulated Rhubarb Lip-Sync Mouth (dark cavity + lips + teeth + tongue!)
  const mouthG = new THREE.Group();
  mouthG.position.set(0, -0.145, 0.305);
  head.add(mouthG);
  const mouthCavity = new THREE.Mesh(
    new THREE.SphereGeometry(0.078, 18, 14),
    new THREE.MeshBasicMaterial({ color: "#3A0D18" })
  );
  mouthCavity.scale.set(1.15, 0.35, 0.42);
  mouthG.add(mouthCavity);
  const teeth = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.028, 0.03),
    new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.25 })
  );
  teeth.position.set(0, 0.026, 0.022);
  mouthG.add(teeth);
  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 10),
    new THREE.MeshStandardMaterial({ color: "#F472B6", roughness: 0.6 })
  );
  tongue.scale.set(1.1, 0.48, 0.65);
  tongue.position.set(0, -0.024, 0.018);
  mouthG.add(tongue);

  // Optional moustache (for Indian young man / tired 2026 personality)
  if (hasMoustache) {
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.085, 6, 8), hairMat);
      m.position.set(s * 0.055, -0.075, 0.33);
      m.rotation.z = Math.PI / 2 - s * 0.22;
      head.add(m);
    }
  }

  // Optional golden party glasses (2027!)
  if (hasGlasses) {
    const glMat = new THREE.MeshStandardMaterial({ color: "#FBBF24", metalness: 0.85, roughness: 0.22 });
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 10, 24), glMat);
      rim.position.set(s * 0.135, 0.065, 0.34);
      head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 0.02), glMat);
    bridge.position.set(0, 0.072, 0.34);
    head.add(bridge);
  }

  // Optional festive tilted cone party hat (2027!)
  if (hasPartyHat) {
    const hatG = new THREE.Group();
    hatG.position.set(0.11, 0.36, -0.02);
    hatG.rotation.z = -0.26;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 24), accentMat);
    cone.position.y = 0.21;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), new THREE.MeshStandardMaterial({ color: "#38BDF8", roughness: 0.4 }));
    pom.position.y = 0.44;
    hatG.add(cone, pom);
    head.add(hatG);
  }

  // Deterministic expression + blink + Rhubarb lip-sync updater
  function setExpression({ emotion = "neutral", viseme = "X", t = 0, blinkSeed = 0, lookX = 0, lookY = 0 } = {}) {
    // Natural deterministic blink every ~3.2s
    const cycle = (t + blinkSeed * 1.37) % 3.2;
    const blink = cycle > 3.04 ? Math.sin(((cycle - 3.04) / 0.16) * Math.PI) : 0.0;

    let upperBase = -0.95, lowerBase = 0.95, browY = 0.195, browRot = 0.0;
    let smileLift = 0.0;
    if (emotion === "exhausted")  { upperBase = -0.45; lowerBase = 0.72; browY = 0.175; browRot = -0.28; }
    else if (emotion === "sarcastic") { upperBase = -0.58; lowerBase = 0.78; browY = 0.185; browRot = -0.18; }
    else if (emotion === "excited")   { upperBase = -1.12; lowerBase = 1.05; browY = 0.228; browRot = 0.12; smileLift = 0.02; }
    else if (emotion === "innocent")  { upperBase = -1.05; lowerBase = 0.98; browY = 0.220; browRot = 0.20; }
    else if (emotion === "smug")      { upperBase = -0.70; lowerBase = 0.80; browY = 0.195; browRot = -0.12; smileLift = 0.015; }
    else if (emotion === "sleepy")    { upperBase = -0.18; lowerBase = 0.65; browY = 0.172; browRot = 0.18; }
    else if (emotion === "laughing")  { upperBase = -0.12; lowerBase = 0.35; browY = 0.220; browRot = 0.15; smileLift = 0.025; }
    else if (emotion === "shocked")   { upperBase = -1.18; lowerBase = 1.08; browY = 0.250; browRot = 0.18; }

    eyeL.upperLid.rotation.x = upperBase + blink * (0.0 - upperBase);
    eyeR.upperLid.rotation.x = upperBase + blink * (0.0 - upperBase);
    eyeL.lowerLid.rotation.x = lowerBase - blink * (lowerBase - 0.15);
    eyeR.lowerLid.rotation.x = lowerBase - blink * (lowerBase - 0.15);

    eyeL.iris.position.x = lookX * 0.026; eyeL.iris.position.y = lookY * 0.022;
    eyeR.iris.position.x = lookX * 0.026; eyeR.iris.position.y = lookY * 0.022;

    browL.position.y = browY + (emotion === "sarcastic" ? 0.032 : 0);
    browR.position.y = browY;
    browL.rotation.z = Math.PI / 2 + browRot;
    browR.rotation.z = Math.PI / 2 - browRot;

    // Apply Rhubarb Preston Blair mouth viseme!
    const v = VISEME_SHAPES[viseme] || VISEME_SHAPES.X;
    const laughOpen = emotion === "laughing" ? 0.68 + 0.25 * Math.abs(Math.sin(t * 14.0)) : 0.0;
    const openY = Math.max(v.openY, laughOpen);
    const widthX = Math.max(0.50, v.widthX + smileLift * 4.0);

    mouthCavity.scale.set(1.18 * widthX, Math.max(0.12, 0.92 * openY), 0.44);
    teeth.visible = openY > 0.20 || v.showTeeth > 0.25;
    teeth.position.y = 0.025 + openY * 0.015;
    tongue.visible = openY > 0.30;
    mouthG.position.y = -0.145 + smileLift * 0.35;
  }

  // Deterministic full-body pose presets
  function setPose({ pose = "idle", t = 0, squashAmt = 0.0 } = {}) {
    // Squash & stretch volume-preserving scale
    const sy = 1.0 + squashAmt;
    const sxz = 1.0 / Math.sqrt(Math.max(0.4, sy));
    squash.scale.set(sxz, sy, sxz);

    // Reset neutral base
    spine.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    hips.position.y = 0.92;
    legL.hipJ.rotation.set(0, 0, 0); legL.kneeJ.rotation.set(0, 0, 0);
    legR.hipJ.rotation.set(0, 0, 0); legR.kneeJ.rotation.set(0, 0, 0);
    armL.shJ.rotation.set(0, 0, 0.14); armL.elJ.rotation.set(-0.2, 0, 0);
    armR.shJ.rotation.set(0, 0, -0.14); armR.elJ.rotation.set(-0.2, 0, 0);

    if (pose === "walk_tired") {
      const w = Math.sin(t * 5.2);
      hips.position.y = 0.88 + Math.abs(w) * 0.04;
      spine.rotation.x = 0.24; // slumped tired posture!
      head.rotation.x = -0.06 + Math.sin(t * 2.6) * 0.05;
      legL.hipJ.rotation.x = w * 0.42; legL.kneeJ.rotation.x = Math.max(0, -w) * 0.45;
      legR.hipJ.rotation.x = -w * 0.42; legR.kneeJ.rotation.x = Math.max(0, w) * 0.45;
      armL.shJ.rotation.set(-w * 0.25, 0, 0.16); armL.elJ.rotation.x = -0.4;
      armR.shJ.rotation.set(0.18, 0, -0.16); armR.elJ.rotation.x = -0.15; // holding suitcase
    } else if (pose === "excited_bounce") {
      const b = Math.abs(Math.sin(t * 8.0));
      hips.position.y = 0.92 + b * 0.14;
      squash.scale.set(1.0 + (0.5 - b) * 0.08, 1.0 + (b - 0.5) * 0.08, 1.0 + (0.5 - b) * 0.08);
      armL.shJ.rotation.set(-0.2, 0, -2.15 + Math.sin(t * 9.0) * 0.2);
      armR.shJ.rotation.set(-0.2, 0,  2.15 - Math.sin(t * 9.0) * 0.2);
      armL.elJ.rotation.set(-0.35, 0, 0); armR.elJ.rotation.set(-0.35, 0, 0);
      head.rotation.z = Math.sin(t * 4.5) * 0.08;
    } else if (pose === "sarcastic_point") {
      spine.rotation.set(0.10, -0.14, 0.03);
      head.rotation.set(-0.04, 0.12, -0.05);
      armL.shJ.rotation.set(-0.25, 0, -0.58); armL.elJ.rotation.set(-0.7, 0, 0.75); // hand out on hip
      armR.shJ.rotation.set(-0.95, -0.25, 0.42); armR.elJ.rotation.set(-0.25 + Math.sin(t * 4) * 0.08, 0, 0);
    } else if (pose === "hero_flex") {
      hips.position.y = 0.94 + Math.sin(t * 4.0) * 0.03;
      spine.rotation.x = -0.06;
      // Classic outward double-bicep flex clear of torso!
      armL.shJ.rotation.set(-0.15, 0, -1.52); armL.elJ.rotation.set(-0.2, 0, -1.55);
      armR.shJ.rotation.set(-0.15, 0,  1.52); armR.elJ.rotation.set(-0.2, 0,  1.55);
      head.rotation.x = -0.06;
    } else if (pose === "shrug_confused") {
      spine.rotation.x = 0.04;
      head.rotation.z = 0.16 + Math.sin(t * 3.0) * 0.04;
      armL.shJ.rotation.set(-0.25, 0, -0.95); armL.elJ.rotation.set(-0.85, 0, -0.35);
      armR.shJ.rotation.set(-0.25, 0,  0.95); armR.elJ.rotation.set(-0.85, 0,  0.35);
    } else if (pose === "laugh_hard") {
      const l = Math.sin(t * 14.0);
      hips.position.y = 0.88 + Math.abs(l) * 0.05;
      spine.rotation.x = -0.14 + l * 0.07;
      head.rotation.x = -0.20 + l * 0.10;
      armL.shJ.rotation.set(-0.35, 0, -0.62); armL.elJ.rotation.set(-0.95, 0, 0.55);
      armR.shJ.rotation.set(-0.35, 0,  0.62); armR.elJ.rotation.set(-0.95, 0, -0.55);
    } else if (pose === "idle") {
      hips.position.y = 0.92 + Math.sin(t * 2.2) * 0.02;
      head.rotation.y = Math.sin(t * 1.1) * 0.08;
    }
  }

  return { root, hips, spine, head, armL, armR, legL, legR, setExpression, setPose };
}
