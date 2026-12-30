#!/usr/bin/env python3
"""
explainer-video · core/audio/mix_master.py
Broadcast Audio Mixer & -14 LUFS Loudness Master:
1. Synthesizes frame-accurate Foley SFX from timeline events (`[{t, sfx, gain, pan}]`).
2. Generates procedural ambient BGM underscore.
3. Sidechain-ducks BGM smoothly (-9 dB) whenever narrator voice is active.
4. Normalizes final master to YouTube broadcast standard (-14 LUFS, -1.5 dBTP) via FFmpeg `loudnorm`.
"""

import argparse
import json
import os
import subprocess
import tempfile
import wave
import numpy as np
from scipy import signal
from synth_audio import SR, synth_bgm, synth_sfx, write_wav_stereo


def read_wav_stereo(path: str) -> np.ndarray:
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        norm_wav = tf.name
    try:
        subprocess.run([
            "ffmpeg", "-y", "-i", path, "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", norm_wav
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with wave.open(norm_wav, "rb") as wf:
            raw = wf.readframes(wf.getnframes())
            arr = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
            return arr.reshape(-1, 2)
    finally:
        if os.path.exists(norm_wav):
            os.unlink(norm_wav)


def compute_ducking_envelope(voice: np.ndarray, total_n: int, duck_db: float = -9.0) -> np.ndarray:
    env = np.ones(total_n, dtype=np.float64)
    if voice is None or len(voice) == 0:
        return env
    vlen = min(len(voice), total_n)
    mono_abs = np.max(np.abs(voice[:vlen]), axis=1)
    # Smooth RMS-like detector (120ms window)
    win = max(1, int(0.12 * SR))
    kernel = np.ones(win) / win
    level = np.convolve(mono_abs, kernel, mode="same")
    active = (level > 0.015).astype(np.float64)
    # Smooth attack/release envelope (220ms)
    rel_win = max(1, int(0.22 * SR))
    smooth = np.convolve(active, np.ones(rel_win) / rel_win, mode="same")
    duck_gain = 10.0 ** (duck_db / 20.0)
    env[:vlen] = 1.0 - np.clip(smooth * 1.25, 0.0, 1.0) * (1.0 - duck_gain)
    return env


def measure_loudness(wav_path: str) -> dict:
    """Measures actual integrated LUFS, true peak (dBTP), and LRA via FFmpeg EBU R128."""
    try:
        p = subprocess.run([
            "ffmpeg", "-hide_banner", "-i", wav_path,
            "-af", "loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json",
            "-f", "null", "-",
        ], capture_output=True, text=True, timeout=60)
        txt = p.stderr
        s_idx = txt.rfind("{")
        e_idx = txt.rfind("}")
        if s_idx >= 0 and e_idx > s_idx:
            data = json.loads(txt[s_idx : e_idx + 1])
            return {
                "input_i": float(data.get("input_i", 0.0)),
                "input_tp": float(data.get("input_tp", 0.0)),
                "input_lra": float(data.get("input_lra", 0.0)),
                "target_offset": float(data.get("target_offset", 0.0)),
            }
    except Exception:
        pass
    return {}


def build_master_mix(
    duration: float,
    out_wav: str,
    bgm_style: str = "editorial_pulse",
    bgm_gain: float = 0.28,
    events: list = None,
    voice_path: str = None,
    voice_offset: float = 0.25,
    voice_polish: bool = True,
    ambience_path: str = None,
    ambience_gain: float = 0.14,
    two_pass_loudnorm: bool = True,
    target_lufs: float = -14.0,
    target_tp: float = -1.2,
) -> dict:
    voice_arr = None
    if voice_path and os.path.exists(voice_path):
        voice_arr = read_wav_stereo(voice_path)
        voice_end = voice_offset + (len(voice_arr) / SR) + 0.6
        duration = max(duration, voice_end)

    total_n = max(int(duration * SR), 1)
    master = np.zeros((total_n, 2), dtype=np.float64)

    # 0. Optional environmental ambience bed with gentle fades
    if ambience_path and os.path.exists(ambience_path):
        amb = read_wav_stereo(ambience_path)
        if len(amb) > 0:
            reps = (total_n + len(amb) - 1) // len(amb)
            amb_tiled = np.tile(amb, (reps, 1))[:total_n] * ambience_gain
            fade_n = min(int(0.8 * SR), total_n // 4)
            if fade_n > 0:
                amb_tiled[:fade_n] *= np.linspace(0.0, 1.0, fade_n)[:, None]
                amb_tiled[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)[:, None]
            master += amb_tiled

    # 1. Procedural BGM + sidechain ducking + smooth fades
    if bgm_style and bgm_style != "none":
        bgm = synth_bgm(bgm_style, duration) * bgm_gain
        fade_n = min(int(0.6 * SR), total_n // 4)
        if fade_n > 0:
            bgm[:fade_n] *= np.linspace(0.0, 1.0, fade_n)[:, None]
            bgm[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)[:, None]
        if voice_arr is not None:
            shifted_voice = np.zeros((total_n, 2), dtype=np.float64)
            v_start = int(voice_offset * SR)
            v_copy = min(len(voice_arr), total_n - v_start)
            if v_copy > 0:
                shifted_voice[v_start : v_start + v_copy] = voice_arr[:v_copy]
            duck = compute_ducking_envelope(shifted_voice, total_n, duck_db=-9.0)
            bgm *= duck[:, None]
            master += shifted_voice * 0.96
        master += bgm[:total_n]
    elif voice_arr is not None:
        v_start = int(voice_offset * SR)
        v_copy = min(len(voice_arr), total_n - v_start)
        if v_copy > 0:
            master[v_start : v_start + v_copy] += voice_arr[:v_copy] * 0.96

    # 2. Frame-accurate Foley SFX placement
    placed_sfx = 0
    for idx, ev in enumerate(events or []):
        t = float(ev.get("t", 0.0))
        sfx_name = ev.get("sfx") or ev.get("type")
        if not sfx_name:
            continue
        gain = float(ev.get("gain", 0.72))
        pan = float(ev.get("pan", 0.0))
        clip = synth_sfx(sfx_name, seed=100 + idx * 17, pan=pan) * gain
        st = max(0, int(t * SR))
        copy_n = min(len(clip), total_n - st)
        if copy_n > 0:
            master[st : st + copy_n] += clip[:copy_n]
            placed_sfx += 1

    # Peak safety before FFmpeg EBU R128 mastering
    peak = float(np.max(np.abs(master)))
    if peak > 0.96:
        master *= 0.92 / peak

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        pre_wav = tf.name
    try:
        write_wav_stereo(pre_wav, master)
        os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
        # Subtle broadcast polish chain (gentle 75Hz HPF + slight warmth/presence, zero harsh clipping)
        polish = "highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=1.0," if voice_polish else ""
        def _is_finite_num(val):
            try:
                f = float(val)
                return f == f and f not in (float("inf"), float("-inf"))
            except (TypeError, ValueError):
                return False

        if peak <= 1e-6:
            # Silent track: skip loudnorm (which errors on measured_I=-inf / offset=inf)
            af = "anull"
        elif two_pass_loudnorm:
            m1 = measure_loudness(pre_wav)
            if m1 and all(_is_finite_num(m1.get(k)) for k in ("input_i", "input_tp", "input_lra", "target_offset")):
                af = (
                    f"{polish}loudnorm=I={target_lufs}:TP={target_tp}:LRA=11:"
                    f"measured_I={m1['input_i']}:measured_TP={m1['input_tp']}:"
                    f"measured_LRA={m1['input_lra']}:offset={m1['target_offset']}:linear=true"
                )
            else:
                af = f"{polish}loudnorm=I={target_lufs}:TP={target_tp}:LRA=11"
        else:
            af = f"{polish}loudnorm=I={target_lufs}:TP={target_tp}:LRA=11"
        subprocess.run([
            "ffmpeg", "-y", "-i", pre_wav, "-af", af, "-ar", str(SR), "-ac", "2", out_wav,
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        if os.path.exists(pre_wav):
            os.unlink(pre_wav)

    final_stats = measure_loudness(out_wav)
    return {
        "ok": True,
        "duration": round(duration, 3),
        "bgm": bgm_style,
        "sfxCount": placed_sfx,
        "hasVoice": voice_arr is not None,
        "loudness": final_stats,
        "out": out_wav,
    }


def main():
    p = argparse.ArgumentParser(description="Mix voiceover, procedural BGM, and Foley SFX to -14 LUFS WAV")
    p.add_argument("--duration", type=float, default=12.0, help="Target duration in seconds")
    p.add_argument("--bgm", default="editorial_pulse", help="BGM style or 'none'")
    p.add_argument("--bgm-gain", type=float, default=0.28)
    p.add_argument("--events-json", default=None, help="JSON file or inline JSON array of [{t, sfx, gain, pan}]")
    p.add_argument("--voice", default=None, help="Optional voiceover WAV/MP3 path")
    p.add_argument("--voice-offset", type=float, default=0.25, help="Seconds before the voice starts")
    p.add_argument("--ambience", default=None, help="Optional environmental ambience WAV/MP3 bed")
    p.add_argument("--ambience-gain", type=float, default=0.14)
    p.add_argument("--no-polish", action="store_true", help="Disable subtle 75Hz HPF + presence EQ")
    p.add_argument("--no-two-pass", action="store_true", help="Use single-pass loudnorm")
    p.add_argument("--out", required=True, help="Output -14 LUFS stereo WAV path")
    args = p.parse_args()
    if args.voice_offset < 0:
        p.error("--voice-offset must be 0 or more")

    events = []
    if args.events_json:
        if os.path.exists(args.events_json):
            with open(args.events_json, "r", encoding="utf-8") as f:
                data = json.load(f)
                events = data.get("events", data) if isinstance(data, dict) else data
        else:
            events = json.loads(args.events_json)

    res = build_master_mix(
        duration=args.duration,
        out_wav=args.out,
        bgm_style=args.bgm,
        bgm_gain=args.bgm_gain,
        events=events,
        voice_path=args.voice,
        voice_offset=args.voice_offset,
        voice_polish=not args.no_polish,
        ambience_path=args.ambience,
        ambience_gain=args.ambience_gain,
        two_pass_loudnorm=not args.no_two_pass,
    )
    print(json.dumps(res))


if __name__ == "__main__":
    main()
