import test from "node:test";
import assert from "node:assert/strict";
import { compileCinematicMotionPromptV24, buildLtx098I2vSpecV24 } from "../render/generative/motion-adapter-v20.mjs";

test("V24 motion prompt compiler & LTX 0.9.8 spec reject missing image & invalid dimensions/frames", () => {
  const mp = compileCinematicMotionPromptV24({
    identity: "elderly North Indian farmer man",
    clothing: "off-white cotton kurta and cream trousers",
    mainAction: "walks naturally forward at relaxed pace",
    cameraMotion: "gentle slow dolly back",
  });
  assert.match(mp.prompt, /walks naturally/);
  assert.match(mp.negativePrompt, /sliding feet/);

  const ok = buildLtx098I2vSpecV24({
    inputImagePath: "03_male_full_body_walk.png",
    outputPath: "01_natural_walking.mp4",
    motionPrompt: mp.prompt,
    width: 512, height: 768, numFrames: 81, fps: 24, steps: 8,
  });
  assert.equal(ok.allowSilentT2vFallback, false);
  assert.equal(ok.durationSec, 3.38);

  assert.throws(() => buildLtx098I2vSpecV24({ inputImagePath: "", outputPath: "x.mp4", motionPrompt: "walk" }), /no_silent_t2v/);
  assert.throws(() => buildLtx098I2vSpecV24({ inputImagePath: "a.png", outputPath: "x.mp4", motionPrompt: "walk", width: 500 }), /multiples of 32/);
  assert.throws(() => buildLtx098I2vSpecV24({ inputImagePath: "a.png", outputPath: "x.mp4", motionPrompt: "walk", numFrames: 80 }), /8n\+1/);
});
