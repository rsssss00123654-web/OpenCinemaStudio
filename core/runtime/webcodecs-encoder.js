/**
 * explainer-video · core/runtime/webcodecs-encoder.js
 * Deterministic browser-side WebCodecs VideoEncoder module (Annex-B H.264 elementary stream).
 *
 * - Zero intermediate JPEG files.
 * - Strictly preserves ExplainerStage's unified canvas (WebGL + 2D Hindi subtitles + callouts + VFX + PP).
 * - Refuses to encode if external DOM text overlays sit outside <canvas>.
 * - Emits exact BT.709 colorSpace hints & deterministic frame timestamps for 30 / 60 FPS segments.
 * - Each segment starts on an IDR keyframe so FFmpeg can concat segments losslessly (`-c:v copy`).
 */

export const CODEC_CANDIDATES = Object.freeze([
  "avc1.64002a", // H.264 High L4.2 (1080p60)
  "avc1.4d002a", // H.264 Main L4.2 (1080p60)
  "avc1.420028", // H.264 Baseline L4.0 (widest compatibility)
]);

export const BT709_COLOR_SPACE = Object.freeze({
  primaries: "bt709",
  transfer: "bt709",
  matrix: "bt709",
  fullRange: false,
});

export function checkExternalDomOverlays() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const external = [];
  let n;
  while ((n = walker.nextNode())) {
    const t = (n.nodeValue || "").trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style") continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
    external.push(t.slice(0, 40));
  }
  return { safe: external.length === 0, externalCount: external.length, sample: external.slice(0, 5) };
}

export async function selectSupportedH264Config({
  width = 1080,
  height = 1920,
  fps = 30,
  bitrate = null,
  candidates = CODEC_CANDIDATES,
  hardwareAcceleration = "prefer-hardware",
} = {}) {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return { supported: false, reason: "WebCodecs VideoEncoder/VideoFrame unavailable." };
  }
  const targetBitrate = bitrate ?? (fps >= 60 ? 16_000_000 : 10_000_000);
  for (const codec of candidates) {
    const cfg = {
      codec,
      width,
      height,
      bitrate: targetBitrate,
      framerate: fps,
      bitrateMode: "variable",
      latencyMode: "quality",
      hardwareAcceleration,
      avc: { format: "annexb" },
    };
    try {
      const res = await VideoEncoder.isConfigSupported(cfg);
      if (res.supported) return { supported: true, config: res.config || cfg, codec };
    } catch {
      // try next candidate
    }
  }
  // Retry once without hardware preference (useful on CPU headless Chromium QA!)
  if (hardwareAcceleration !== "no-preference") {
    return selectSupportedH264Config({
      width, height, fps, bitrate: targetBitrate, candidates, hardwareAcceleration: "no-preference",
    });
  }
  return { supported: false, reason: "No supported H.264 Annex-B VideoEncoder config found." };
}

function uint8ToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/**
 * Encodes `[startFrame, endFrame)` from the page's unified canvas directly into Annex-B H.264 bytes.
 * Caller supplies deterministic `seekFn(timeSec)`.
 */
export async function encodeCanvasSegment({
  canvas = null,
  startFrame = 0,
  endFrame = 30,
  fps = 30,
  bitrate = null,
  keyFrameEvery = null,
  seekFn = null,
  allowExternalDom = false,
  returnBase64 = true,
  onProgress = null,
} = {}) {
  const dom = checkExternalDomOverlays();
  if (!dom.safe && !allowExternalDom) {
    throw new Error(`Unsafe for WebCodecs canvas capture: ${dom.externalCount} external DOM text node(s) found (${dom.sample.join(", ")}). Use CDP/Playwright fallback.`);
  }
  const canvases = Array.from(document.querySelectorAll("canvas"));
  const targetCanvas = canvas || canvases[canvases.length - 1];
  if (!targetCanvas) throw new Error("No <canvas> element found for WebCodecs encoding.");

  const width = targetCanvas.width;
  const height = targetCanvas.height;
  const sel = await selectSupportedH264Config({ width, height, fps, bitrate });
  if (!sel.supported) throw new Error(sel.reason);

  const gop = Math.max(1, keyFrameEvery ?? fps);
  const parts = [];
  let totalBytes = 0;
  let keyFrameCount = 0;
  let encodeError = null;

  const encoder = new VideoEncoder({
    output: (chunk) => {
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      parts.push(buf);
      totalBytes += buf.byteLength;
      if (chunk.type === "key") keyFrameCount++;
    },
    error: (err) => { encodeError = String(err); },
  });
  encoder.configure(sel.config);

  const frameDurUs = Math.round(1_000_000 / fps);
  const t0 = performance.now();
  const count = Math.max(0, endFrame - startFrame);

  for (let i = 0; i < count; i++) {
    const globalFrame = startFrame + i;
    const tSec = globalFrame / fps;
    if (typeof seekFn === "function") {
      await Promise.resolve(seekFn(tSec));
      await new Promise((r) => requestAnimationFrame(() => r(true)));
    }
    const vf = new VideoFrame(targetCanvas, {
      timestamp: Math.round((i * 1_000_000) / fps),
      duration: frameDurUs,
    });
    encoder.encode(vf, { keyFrame: i % gop === 0 });
    vf.close();
    // Backpressure guard so large segments stay bounded in RAM
    if (encoder.encodeQueueSize > 8) {
      await new Promise((r) => {
        const handler = () => { encoder.removeEventListener("dequeue", handler); r(); };
        encoder.addEventListener("dequeue", handler);
      });
    }
    if (onProgress && (i + 1) % Math.max(1, Math.floor(count / 5)) === 0) {
      onProgress({ done: i + 1, total: count, globalFrame });
    }
    if (encodeError) break;
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) throw new Error(`WebCodecs encode error: ${encodeError}`);

  const merged = new Uint8Array(totalBytes);
  let off = 0;
  for (const p of parts) {
    merged.set(p, off);
    off += p.byteLength;
  }
  const elapsedMs = performance.now() - t0;
  return {
    ok: count === 0 ? true : totalBytes > 0,
    codec: sel.codec,
    width,
    height,
    fps,
    startFrame,
    endFrame,
    frameCount: count,
    keyFrameCount,
    totalBytes,
    bitrateActualBps: count > 0 ? Math.round((totalBytes * 8 * fps) / count) : 0,
    elapsedMs: +elapsedMs.toFixed(1),
    encodeFps: +(count * 1000 / Math.max(1, elapsedMs)).toFixed(2),
    colorSpace: BT709_COLOR_SPACE,
    domOverlayCheck: dom,
    data: returnBase64 ? uint8ToBase64(merged) : merged,
  };
}
