/**
 * explainer-video · core/render/generative/generative-shot-runner.mjs
 * Dry-run-first runner for optional generative B-roll shots.
 * Refuses to execute without reachable ComfyUI endpoint AND explicit approval flag.
 */
import { detectLocalComfyUI, pingComfyUIEndpoint } from "./comfyui-client.mjs";
import { validateGenerativeShot } from "./workflow-validator.mjs";

export async function planGenerativeShot(shot, { hardware = { vramGb: 0, ramGb: 15 }, endpoint = "http://127.0.0.1:8188", approved = false } = {}) {
  const val = validateGenerativeShot(shot, hardware);
  const local = detectLocalComfyUI();
  const net = await pingComfyUIEndpoint(endpoint, 800);
  const canExecute = val.ok && net.reachable && approved === true;
  return {
    ok: canExecute,
    mode: canExecute ? "ready" : "dry_run_blocked",
    validation: val,
    localComfyUI: local,
    endpoint: net,
    note: canExecute
      ? "Ready for authorized short test shot"
      : "Generative AI backend is optional & not active; keeping deterministic 3D engine as primary.",
  };
}
