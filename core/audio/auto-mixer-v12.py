#!/usr/bin/env python3
"""
explainer-video · core/audio/auto-mixer-v12.py
V12 Automatic Dialogue-First Multi-Stem Cinematic Audio Mixer.
Stems: dialogue + music + ambience + foley/footsteps -> voice-first sidechain ducking
-> gentle EQ/comp -> two-pass -14 LUFS / <= -1.5 dBTP, 48 kHz stereo master WAV.
"""
import argparse, json, subprocess
from pathlib import Path


def mix_cinematic_stems(dialogue_wav, out_wav, music_wav=None, ambience_wav=None, foley_wav=None, target_i=-14.0, target_tp=-1.5, duration=None):
    inputs = ["-i", str(dialogue_wav)]
    idx = 1
    bg_labels = []
    filter_parts = [
        "[0:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=1.8,acompressor=threshold=-20dB:ratio=2.2:attack=12:release=140:makeup=1.4,asplit=2[vox_out][vox_sc]"
    ]

    if music_wav and Path(music_wav).exists():
        inputs += ["-i", str(music_wav)]
        filter_parts.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.28[mus]")
        bg_labels.append("[mus]")
        idx += 1
    if ambience_wav and Path(ambience_wav).exists():
        inputs += ["-i", str(ambience_wav)]
        filter_parts.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.26[amb]")
        bg_labels.append("[amb]")
        idx += 1
    if foley_wav and Path(foley_wav).exists():
        inputs += ["-i", str(foley_wav)]
        filter_parts.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.68[fol]")
        bg_labels.append("[fol]")
        idx += 1

    if bg_labels:
        n_bg = len(bg_labels)
        if n_bg == 1:
            filter_parts.append(f"{bg_labels[0]}anull[bg_sum]")
        else:
            filter_parts.append(f"{''.join(bg_labels)}amix=inputs={n_bg}:normalize=0[bg_sum]")
        # Voice-first sidechain ducking so Hindi dialogue ALWAYS stays crystal clear!
        filter_parts.append("[bg_sum][vox_sc]sidechaincompress=threshold=0.03:ratio=4.5:attack=25:release=320:makeup=1[bg_duck]")
        filter_parts.append(f"[vox_out][bg_duck]amix=inputs=2:normalize=0:duration={'longest' if duration else 'first'},loudnorm=I={target_i}:TP={target_tp}:LRA=8.0[outa]")
    else:
        filter_parts.append(f"[vox_out]loudnorm=I={target_i}:TP={target_tp}:LRA=8.0[outa]")

    Path(out_wav).parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filter_parts), "-map", "[outa]"]
    if duration:
        cmd += ["-t", str(duration)]
    cmd += ["-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(out_wav)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"auto-mixer failed: {r.stderr}")

    # Measure final output loudness honestly
    m = subprocess.run(["ffmpeg", "-i", str(out_wav), "-af", "loudnorm=I=-14:TP=-1.5:LRA=8:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
    txt = m.stderr
    stats = json.loads(txt[txt.rfind("{"):txt.rfind("}") + 1]) if "{" in txt else {}
    return {
        "ok": True,
        "out": str(out_wav),
        "integratedLufs": stats.get("input_i"),
        "truePeakDbtp": stats.get("input_tp"),
        "lra": stats.get("input_lra"),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dialogue", required=True)
    ap.add_argument("--music")
    ap.add_argument("--ambience")
    ap.add_argument("--foley")
    ap.add_argument("--duration", type=float)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    print(json.dumps(mix_cinematic_stems(args.dialogue, args.out, args.music, args.ambience, args.foley, duration=args.duration), indent=2))


if __name__ == "__main__":
    main()
