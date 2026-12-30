#!/usr/bin/env python3
"""
explainer-video · core/audio/gemini_tts.py
Reusable Default Gemini TTS Adapter (google-genai SDK, v1beta).

Default configuration:
  - model:        gemini-3.8-flash-tts
  - voice:        Fola (single-speaker)
  - temperature:  1.0
  - api_version:  v1beta
  - auth:         GEMINI_API_KEY env var, or ~/.config/explainer-video/gemini.key
                  (never printed, logged, committed, or written to receipts)
  - rate limit:   max 3 requests/minute, min 22s between requests,
                  honors server RetryInfo on HTTP 429 with bounded retries

Key design guarantees:
  1. Style instructions are sent strictly via `Part.speech_metadata.style` so
     they control vocal delivery and are never spoken aloud as transcript text.
  2. Single-speaker synthesis using `PrebuiltVoiceConfig(voice_name=voice)`.
  3. Unary WAV responses (`audio/wav` with RIFF header) are written directly
     without double-wrapping; headerless PCM (`audio/L16` / `audio/pcm`) is
     wrapped cleanly using the sample rate from the response mime type.
  4. Caches synthesized clips by request SHA-256 hash so repeated or resumed
     runs reuse cached audio and skip duplicate API spend.
  5. Supports voice-first production: generate natural speech first, measure
     actual durations, emit an animation timeline JSON + synchronized SRT and
     `captions.json` without unnecessary speech acceleration.
  6. Exports raw WAV/MP3 and lightly mastered 48kHz stereo WAV/MP3 using
     gentle subsonic cleanup (60Hz HPF) and two-pass linear EBU R128 loudness
     normalization (`linear=true`) to preserve natural vocal dynamics.
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import wave
from collections import deque
from dataclasses import asdict, dataclass
from typing import Any, Callable

DEFAULT_MODEL = "gemini-3.8-flash-tts"
DEFAULT_VOICE = "Fola"
DEFAULT_TEMPERATURE = 1.0
DEFAULT_API_VERSION = "v1beta"
DEFAULT_SAMPLE_RATE = 48000
DEFAULT_PCM_FALLBACK_RATE = 24000
DEFAULT_TARGET_LUFS = -16.0
DEFAULT_TRUE_PEAK = -1.5
DEFAULT_LRA = 14.0
DEFAULT_HIGHPASS_HZ = 60.0
DEFAULT_MP3_BITRATE = "192k"

# Rate-limit defaults (strictly within low-tier TTS quotas)
DEFAULT_MAX_RPM = 3
DEFAULT_MIN_INTERVAL_SEC = 22.0
DEFAULT_MAX_RETRIES = 4
DEFAULT_RETRY_BASE_SEC = 22.0
DEFAULT_RETRY_CAP_SEC = 180.0

# Voice-first pacing defaults (no speech acceleration)
DEFAULT_LEAD_IN_SEC = 0.15
DEFAULT_GAP_SEC = 0.40
DEFAULT_TAIL_PAD_SEC = 0.50

API_KEY_ENV = "GEMINI_API_KEY"
API_KEY_FILE_ENV = "GEMINI_API_KEY_FILE"
DEFAULT_KEY_FILE = os.path.expanduser("~/.config/explainer-video/gemini.key")


class GeminiTTSError(RuntimeError):
    """Raised on configuration, API, or audio export errors."""


@dataclass(frozen=True)
class GeminiTTSConfig:
    model: str = DEFAULT_MODEL
    voice: str = DEFAULT_VOICE
    temperature: float = DEFAULT_TEMPERATURE
    api_version: str = DEFAULT_API_VERSION
    language_code: str | None = None
    target_lufs: float = DEFAULT_TARGET_LUFS
    true_peak: float = DEFAULT_TRUE_PEAK
    lra: float = DEFAULT_LRA
    highpass_hz: float = DEFAULT_HIGHPASS_HZ
    output_sample_rate: int = DEFAULT_SAMPLE_RATE
    mp3_bitrate: str = DEFAULT_MP3_BITRATE
    max_rpm: int = DEFAULT_MAX_RPM
    min_interval_sec: float = DEFAULT_MIN_INTERVAL_SEC
    max_retries: int = DEFAULT_MAX_RETRIES

    def to_public_dict(self) -> dict[str, Any]:
        return asdict(self)


def _read_key_file(path: str) -> str:
    expanded = os.path.expanduser(path)
    if not expanded or not os.path.isfile(expanded):
        return ""
    try:
        with open(expanded, "r", encoding="utf-8") as f:
            for line in f:
                cleaned = line.strip()
                if cleaned and not cleaned.startswith("#"):
                    return cleaned
    except OSError:
        return ""
    return ""


def resolve_key_file(key_file: str | None = None) -> str:
    if key_file:
        return os.path.expanduser(key_file)
    env_file = os.environ.get(API_KEY_FILE_ENV, "").strip()
    return os.path.expanduser(env_file) if env_file else DEFAULT_KEY_FILE


def get_api_key(env_var: str = API_KEY_ENV, key_file: str | None = None) -> str:
    """Load API key from environment or ~/.config/explainer-video/gemini.key.

    Never prints, logs, or includes the key value in exceptions.
    """
    env_key = os.environ.get(env_var, "").strip()
    if env_key:
        return env_key
    kf = resolve_key_file(key_file)
    file_key = _read_key_file(kf)
    if file_key:
        return file_key
    raise GeminiTTSError(
        f"Missing Gemini API key. Set {env_var} or save your key to {kf} (chmod 600)."
    )


def redact_secrets(text: str, secret: str | None = None, key_file: str | None = None) -> str:
    """Scrub API keys from strings before logging, printing, or saving receipts."""
    out = str(text or "")
    candidates = [secret, os.environ.get(API_KEY_ENV, "")]
    # Only include key_file contents if caller explicitly provided a key_file or default exists.
    if key_file is not None:
        candidates.append(_read_key_file(key_file))
    for cand in candidates:
        if cand and len(cand) >= 6:
            out = out.replace(cand, "[REDACTED]")
    out = re.sub(r"AIza[0-9A-Za-z\-_]{20,}", "[REDACTED]", out)
    out = re.sub(
        r"(?i)(key|api[_-]?key|x-goog-api-key|authorization)\s*[:=]\s*['\"]?[^\s'\",;&]+",
        r"\1=[REDACTED]",
        out,
    )
    return out


class RateLimiter:
    """Enforces sliding-window RPM cap and minimum spacing between API calls."""

    def __init__(
        self,
        max_rpm: int = DEFAULT_MAX_RPM,
        min_interval_sec: float = DEFAULT_MIN_INTERVAL_SEC,
        *,
        window_sec: float = 60.0,
        time_fn: Callable[[], float] = time.monotonic,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if max_rpm < 1:
            raise ValueError("max_rpm must be >= 1")
        if min_interval_sec < 0:
            raise ValueError("min_interval_sec must be >= 0")
        self.max_rpm = int(max_rpm)
        self.min_interval_sec = float(min_interval_sec)
        self.window_sec = float(window_sec)
        self._time = time_fn
        self._sleep = sleep_fn
        self._timestamps: deque[float] = deque()
        self.total_waited_sec: float = 0.0

    def wait_turn(self) -> float:
        """Sleep only as needed to satisfy both min_interval_sec and max_rpm."""
        waited = 0.0
        while True:
            now = self._time()
            while self._timestamps and (now - self._timestamps[0]) >= self.window_sec:
                self._timestamps.popleft()

            wait_interval = 0.0
            if self._timestamps:
                wait_interval = max(0.0, self.min_interval_sec - (now - self._timestamps[-1]))

            wait_rpm = 0.0
            if len(self._timestamps) >= self.max_rpm:
                wait_rpm = max(0.0, self.window_sec - (now - self._timestamps[0]))

            delay = max(wait_interval, wait_rpm)
            if delay <= 0.0:
                self._timestamps.append(now)
                self.total_waited_sec += waited
                return waited
            self._sleep(delay)
            waited += delay


def _parse_duration_str(raw: str | float | int | None) -> float | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        val = float(raw)
        return val if val >= 0 else None
    s = str(raw).strip()
    m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*s?", s, flags=re.IGNORECASE)
    if m:
        return float(m.group(1))
    return None


def parse_retry_after_seconds(
    exc: BaseException,
    *,
    cap_sec: float = DEFAULT_RETRY_CAP_SEC,
) -> float | None:
    """Extract server RetryInfo / retryDelay / Retry-After seconds from an error."""
    # 1. HTTP Retry-After header if attached
    response = getattr(exc, "response", None)
    headers = getattr(response, "headers", None) if response is not None else None
    if headers:
        for hk, hv in headers.items():
            if str(hk).lower() == "retry-after":
                parsed = _parse_duration_str(hv)
                if parsed is not None:
                    return min(max(1.0, parsed), cap_sec)

    # 2. Structured Google RPC RetryInfo in exc.details or JSON body
    details = getattr(exc, "details", None)
    if isinstance(details, dict):
        err_obj = details.get("error") if isinstance(details.get("error"), dict) else details
        for item in err_obj.get("details") or []:
            if isinstance(item, dict) and (
                "retryDelay" in item or "retry_delay" in item or "RetryInfo" in str(item.get("@type", ""))
            ):
                parsed = _parse_duration_str(item.get("retryDelay") or item.get("retry_delay"))
                if parsed is not None:
                    return min(max(1.0, parsed), cap_sec)

    # 3. Fallback regex against error message text (e.g. 'retryDelay': '42s' or 'Please retry in 31.5s')
    msg = str(exc)
    patterns = [
        r"retryDelay['\"]?\s*[:=]\s*['\"]?(\d+(?:\.\d+)?)\s*s?",
        r"retry_delay['\"]?\s*[:=]\s*['\"]?(\d+(?:\.\d+)?)\s*s?",
        r"please retry in\s+(\d+(?:\.\d+)?)\s*s",
        r"retry after\s+(\d+(?:\.\d+)?)\s*s",
    ]
    for pat in patterns:
        m = re.search(pat, msg, flags=re.IGNORECASE)
        if m:
            return min(max(1.0, float(m.group(1))), cap_sec)
    return None


def is_retryable_error(exc: BaseException) -> tuple[bool, bool]:
    """Return (should_retry, is_rate_limit) for an API exception."""
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    status = str(getattr(exc, "status", "") or "").upper()
    msg = str(exc).upper()

    is_429 = (
        code == 429
        or "RESOURCE_EXHAUSTED" in status
        or "RESOURCE_EXHAUSTED" in msg
        or "HTTP 429" in msg
        or " 429 " in msg
        or "429 TOO MANY" in msg
        or "RATE LIMIT" in msg
        or "QUOTA EXCEEDED" in msg
    )
    if is_429:
        return True, True

    # Non-retryable client/auth errors fail fast
    if code in (400, 401, 403, 404) or any(tok in msg for tok in ("INVALID_ARGUMENT", "PERMISSION_DENIED", "UNAUTHENTICATED", "API_KEY_INVALID")):
        return False, False

    is_transient = (
        code in (500, 502, 503, 504)
        or status in ("UNAVAILABLE", "DEADLINE_EXCEEDED", "INTERNAL")
        or isinstance(exc, (ConnectionError, TimeoutError))
    )
    return is_transient, False


def compute_request_hash(text: str, style: str | None, config: GeminiTTSConfig) -> str:
    payload = {
        "model": config.model,
        "voice": config.voice,
        "temperature": float(config.temperature),
        "api_version": config.api_version,
        "language_code": config.language_code,
        "text": str(text or "").strip(),
        "style": str(style).strip() if style else None,
    }
    encoded = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def parse_pcm_rate(mime_type: str | None, default_rate: int = DEFAULT_PCM_FALLBACK_RATE) -> int:
    if not mime_type:
        return default_rate
    m = re.search(r"rate\s*=\s*(\d+)", mime_type, flags=re.IGNORECASE)
    if m:
        rate = int(m.group(1))
        if 8000 <= rate <= 192000:
            return rate
    return default_rate


def is_riff_wav(audio_bytes: bytes) -> bool:
    return len(audio_bytes) >= 12 and audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE"


def ensure_wav_bytes(audio_bytes: bytes, mime_type: str | None = None) -> tuple[bytes, str]:
    """Return valid WAV bytes without double-wrapping Gemini 3.8 unary WAV responses."""
    if not audio_bytes:
        raise GeminiTTSError("Gemini TTS returned empty audio bytes.")
    mime = (mime_type or "").lower()
    if is_riff_wav(audio_bytes):
        return audio_bytes, "wav"
    if "wav" in mime or "l16" in mime or "pcm" in mime or not mime:
        return wrap_pcm_wav(audio_bytes, parse_pcm_rate(mime)), "pcm_wrapped_wav"
    with tempfile.TemporaryDirectory() as tmp:
        ext = ".mp3" if "mpeg" in mime or "mp3" in mime else ".bin"
        src = os.path.join(tmp, f"in{ext}")
        dst = os.path.join(tmp, "out.wav")
        with open(src, "wb") as f:
            f.write(audio_bytes)
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", src, "-c:a", "pcm_s16le", dst],
            check=True,
        )
        with open(dst, "rb") as f:
            return f.read(), "transcoded_wav"


def wrap_pcm_wav(pcm_bytes: bytes, sample_rate: int, channels: int = 1, sampwidth: int = 2) -> bytes:
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_path = tf.name
    try:
        with wave.open(tmp_path, "wb") as wf:
            wf.setnchannels(channels)
            wf.setsampwidth(sampwidth)
            wf.setframerate(sample_rate)
            wf.writeframes(pcm_bytes)
        with open(tmp_path, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def build_tts_request(
    text: str,
    style: str | None = None,
    config: GeminiTTSConfig | None = None,
) -> tuple[Any, Any]:
    """Build google-genai Content and GenerateContentConfig with strict metadata separation.

    Style instructions are attached exclusively to `Part.speech_metadata.style`
    so the model treats `text` as a verbatim spoken transcript.
    """
    from google.genai import types

    cfg = config or GeminiTTSConfig()
    transcript = str(text or "").strip()
    if not transcript:
        raise GeminiTTSError("Narration text must be non-empty.")

    clean_style = str(style).strip() if style else None
    speech_meta = types.SpeechMetadata(style=clean_style) if clean_style else None
    part = types.Part(text=transcript, speech_metadata=speech_meta)
    content = types.Content(role="user", parts=[part])

    speech_cfg_kwargs: dict[str, Any] = {
        "voice_config": types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=cfg.voice)
        )
    }
    if cfg.language_code:
        speech_cfg_kwargs["language_code"] = cfg.language_code

    gen_config = types.GenerateContentConfig(
        temperature=float(cfg.temperature),
        response_modalities=["AUDIO"],
        speech_config=types.SpeechConfig(**speech_cfg_kwargs),
    )
    return content, gen_config


def serialize_request_preview(
    text: str,
    style: str | None = None,
    config: GeminiTTSConfig | None = None,
) -> dict[str, Any]:
    """Return secret-free JSON representation of the request for dry-run inspection."""
    cfg = config or GeminiTTSConfig()
    content, gen_config = build_tts_request(text=text, style=style, config=cfg)
    return {
        "api_version": cfg.api_version,
        "model": cfg.model,
        "contents": content.model_dump(by_alias=True, exclude_none=True),
        "config": gen_config.model_dump(by_alias=True, exclude_none=True),
        "rate_limit": {
            "max_rpm": cfg.max_rpm,
            "min_interval_sec": cfg.min_interval_sec,
            "max_retries": cfg.max_retries,
        },
        "request_hash": compute_request_hash(text, style, cfg),
    }


def create_gemini_client(
    api_version: str = DEFAULT_API_VERSION,
    api_key: str | None = None,
    key_file: str | None = None,
) -> Any:
    """Create a google-genai Client pinned to v1beta using env or gemini.key."""
    from google import genai
    from google.genai import types

    key = api_key if api_key is not None else get_api_key(key_file=key_file)
    if not str(key).strip():
        raise GeminiTTSError(f"Missing {API_KEY_ENV} or key file.")
    return genai.Client(
        api_key=str(key).strip(),
        http_options=types.HttpOptions(api_version=api_version),
    )


def _extract_modality_details(items: Any) -> list[dict[str, Any]] | None:
    if not items:
        return None
    out = []
    for item in items:
        mod = getattr(item, "modality", None)
        cnt = getattr(item, "token_count", None)
        if mod is not None or cnt is not None:
            out.append({
                "modality": str(getattr(mod, "value", mod)) if mod is not None else None,
                "token_count": int(cnt) if cnt is not None else None,
            })
    return out or None


def extract_usage_metadata(response: Any) -> dict[str, Any]:
    usage = getattr(response, "usage_metadata", None)
    if usage is None:
        return {}
    return {
        "prompt_token_count": getattr(usage, "prompt_token_count", None),
        "candidates_token_count": getattr(usage, "candidates_token_count", None),
        "thoughts_token_count": getattr(usage, "thoughts_token_count", None),
        "cached_content_token_count": getattr(usage, "cached_content_token_count", None),
        "tool_use_prompt_token_count": getattr(usage, "tool_use_prompt_token_count", None),
        "total_token_count": getattr(usage, "total_token_count", None),
        "service_tier": str(getattr(getattr(usage, "service_tier", None), "value", getattr(usage, "service_tier", None)))
        if getattr(usage, "service_tier", None) is not None
        else None,
        "traffic_type": str(getattr(getattr(usage, "traffic_type", None), "value", getattr(usage, "traffic_type", None)))
        if getattr(usage, "traffic_type", None) is not None
        else None,
        "prompt_tokens_details": _extract_modality_details(getattr(usage, "prompt_tokens_details", None)),
        "candidates_tokens_details": _extract_modality_details(getattr(usage, "candidates_tokens_details", None)),
    }


def extract_audio_from_response(response: Any) -> tuple[bytes, str | None, str | None]:
    """Extract raw audio bytes, mime_type, and any finish_reason from a response."""
    candidates = getattr(response, "candidates", None) or []
    if not candidates:
        raise GeminiTTSError("Gemini TTS response contained no candidates.")
    cand = candidates[0]
    finish_reason = getattr(cand, "finish_reason", None)
    finish_str = str(getattr(finish_reason, "value", finish_reason)) if finish_reason is not None else None
    content = getattr(cand, "content", None)
    parts = getattr(content, "parts", None) or []
    for part in parts:
        inline = getattr(part, "inline_data", None)
        if inline is None:
            continue
        data = getattr(inline, "data", None)
        if isinstance(data, str):
            data = base64.b64decode(data)
        if data:
            return bytes(data), getattr(inline, "mime_type", None), finish_str
    raise GeminiTTSError(f"Gemini TTS response contained no inline audio data (finish_reason={finish_str}).")


def probe_audio_info(media_path: str) -> dict[str, Any]:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name,sample_rate,channels,bits_per_sample:format=duration,size,bit_rate",
            "-of",
            "json",
            media_path,
        ],
        text=True,
    )
    parsed = json.loads(out)
    stream = (parsed.get("streams") or [{}])[0]
    fmt = parsed.get("format") or {}
    return {
        "duration": round(float(fmt.get("duration", 0.0)), 3),
        "size_bytes": int(fmt.get("size", 0)),
        "bit_rate": int(fmt["bit_rate"]) if fmt.get("bit_rate") else None,
        "codec": stream.get("codec_name"),
        "sample_rate": int(stream["sample_rate"]) if stream.get("sample_rate") else None,
        "channels": int(stream["channels"]) if stream.get("channels") else None,
        "bits_per_sample": int(stream["bits_per_sample"]) if stream.get("bits_per_sample") else None,
    }


def export_mp3(src_wav: str, out_mp3: str, bitrate: str = DEFAULT_MP3_BITRATE) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(out_mp3)), exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            src_wav,
            "-c:a",
            "libmp3lame",
            "-b:a",
            bitrate,
            out_mp3,
        ],
        check=True,
    )


def _measure_loudnorm(input_wav: str, pre_af: str, target_lufs: float, true_peak: float, lra: float) -> dict[str, Any] | None:
    af = f"{pre_af}," if pre_af else ""
    af += f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}:print_format=json"
    res = subprocess.run(
        ["ffmpeg", "-y", "-i", input_wav, "-af", af, "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return None
    matches = re.findall(r"\{[^{}]*\"input_i\"[^{}]*\}", res.stderr, flags=re.DOTALL)
    if not matches:
        return None
    try:
        return json.loads(matches[-1])
    except json.JSONDecodeError:
        return None


def master_voice_audio(
    raw_wav_path: str,
    out_wav_path: str,
    *,
    sample_rate: int = DEFAULT_SAMPLE_RATE,
    highpass_hz: float = DEFAULT_HIGHPASS_HZ,
    target_lufs: float = DEFAULT_TARGET_LUFS,
    true_peak: float = DEFAULT_TRUE_PEAK,
    lra: float = DEFAULT_LRA,
) -> dict[str, Any]:
    """Apply minimal, dynamics-preserving voice mastering to a 48kHz stereo WAV.

    Chain:
      1. Gentle 2-pole subsonic high-pass filter (default 60 Hz).
      2. Two-pass FFmpeg EBU R128 loudnorm with `linear=true` whenever headroom permits.
    No aggressive EQ, de-essing, gating, or compression is applied.
    """
    os.makedirs(os.path.dirname(os.path.abspath(out_wav_path)), exist_ok=True)
    pre_af = f"highpass=f={highpass_hz:g}:poles=2" if highpass_hz and highpass_hz > 0 else ""
    stats = _measure_loudnorm(raw_wav_path, pre_af, target_lufs, true_peak, lra)

    af_parts = [pre_af] if pre_af else []
    mode = "two_pass_linear"
    if stats and stats.get("input_i") not in (None, "-inf", "inf"):
        ln_args = (
            f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}"
            f":measured_I={stats['input_i']}"
            f":measured_TP={stats['input_tp']}"
            f":measured_LRA={stats['input_lra']}"
            f":measured_thresh={stats['input_thresh']}"
            f":offset={stats['target_offset']}"
            ":linear=true:print_format=json"
        )
        af_parts.append(ln_args)
    else:
        mode = "single_pass_fallback"
        af_parts.append(f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}")

    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "info",
            "-i",
            raw_wav_path,
            "-af",
            ",".join(af_parts),
            "-ar",
            str(sample_rate),
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            out_wav_path,
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    after_matches = re.findall(r"\{[^{}]*\"output_i\"[^{}]*\}", proc.stderr, flags=re.DOTALL)
    after = json.loads(after_matches[-1]) if after_matches else {}
    return {
        "mode": mode,
        "normalization_type": after.get("normalization_type"),
        "highpass_hz": highpass_hz,
        "target_lufs": target_lufs,
        "true_peak_db": true_peak,
        "lra_target": lra,
        "input_lufs": stats.get("input_i") if stats else None,
        "input_tp_db": stats.get("input_tp") if stats else None,
        "input_lra": stats.get("input_lra") if stats else None,
        "output_lufs": after.get("output_i"),
        "output_tp_db": after.get("output_tp"),
        "output_lra": after.get("output_lra"),
    }


def format_srt_time(sec: float) -> str:
    ms_total = max(0, int(round(sec * 1000)))
    hrs = ms_total // 3600000
    rem = ms_total % 3600000
    mins = rem // 60000
    rem %= 60000
    secs = rem // 1000
    ms = rem % 1000
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def strip_inline_tts_tags(text: str) -> str:
    """Remove angle-bracket vocal/pause tags (e.g. <short pause>) for display captions."""
    cleaned = re.sub(r"<[^>]+>", " ", str(text or ""))
    return " ".join(cleaned.split())


def build_single_cue(text: str, duration: float) -> list[dict[str, Any]]:
    clean = strip_inline_tts_tags(text)
    if not clean:
        return []
    return [{"start": 0.0, "end": round(max(duration, 0.35), 3), "text": clean, "words": []}]


def chunk_text_to_cues(
    text: str,
    start_s: float,
    end_s: float,
    *,
    max_words: int = 5,
    max_chars: int = 34,
) -> list[dict[str, Any]]:
    """Split a narration segment into balanced readable caption cues spanning [start_s, end_s]."""
    clean = strip_inline_tts_tags(text)
    words = clean.split()
    if not words:
        return []
    groups: list[list[str]] = []
    buf: list[str] = []
    cur_len = 0
    for w in words:
        ends_clause = w.endswith(("।", ",", ".", "?", "!", ";", ":"))
        if buf and (len(buf) >= max_words or cur_len + 1 + len(w) > max_chars):
            groups.append(buf)
            buf = []
            cur_len = 0
        buf.append(w)
        cur_len += len(w) + (1 if len(buf) > 1 else 0)
        if ends_clause and len(buf) >= 2:
            groups.append(buf)
            buf = []
            cur_len = 0
    if buf:
        groups.append(buf)

    total_chars = sum(len(" ".join(g)) for g in groups) or 1
    dur = max(0.35, end_s - start_s)
    cursor = start_s
    cues: list[dict[str, Any]] = []
    for i, g in enumerate(groups):
        raw_chunk = " ".join(g)
        cue_text = raw_chunk.replace("।", "").strip()
        weight = len(raw_chunk) / total_chars
        cue_end = end_s if i == len(groups) - 1 else round(cursor + dur * weight, 3)
        cues.append({
            "start": round(cursor, 3),
            "end": round(max(cue_end, cursor + 0.30), 3),
            "text": cue_text,
            "words": [],
        })
        cursor = cue_end
    return cues


def write_srt(cues: list[dict[str, Any]], srt_path: str, offset: float = 0.0) -> None:
    lines = []
    for idx, c in enumerate(cues, 1):
        lines.append(str(idx))
        lines.append(f"{format_srt_time(c['start'] + offset)} --> {format_srt_time(c['end'] + offset)}")
        lines.append(c["text"])
        lines.append("")
    os.makedirs(os.path.dirname(os.path.abspath(srt_path)), exist_ok=True)
    with open(srt_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))


def synthesize_speech(
    text: str,
    *,
    style: str | None = None,
    config: GeminiTTSConfig | None = None,
    client: Any = None,
    key_file: str | None = None,
    rate_limiter: RateLimiter | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> dict[str, Any]:
    """Call Gemini TTS with rate-limit spacing, RetryInfo honoring, and bounded retries."""
    cfg = config or GeminiTTSConfig()
    secret = None
    kf = resolve_key_file(key_file)
    if client is None:
        secret = get_api_key(key_file=kf)
        client = create_gemini_client(api_version=cfg.api_version, api_key=secret, key_file=kf)

    limiter = rate_limiter or RateLimiter(
        max_rpm=cfg.max_rpm,
        min_interval_sec=cfg.min_interval_sec,
        sleep_fn=sleep_fn,
    )
    content, gen_config = build_tts_request(text=text, style=style, config=cfg)

    max_retries = max(0, int(cfg.max_retries))
    retry_waits: list[float] = []
    last_err: str = ""

    for attempt in range(1, max_retries + 2):
        limiter.wait_turn()
        try:
            response = client.models.generate_content(
                model=cfg.model,
                contents=content,
                config=gen_config,
            )
            raw_bytes, mime_type, finish_reason = extract_audio_from_response(response)
            wav_bytes, container_handling = ensure_wav_bytes(raw_bytes, mime_type)
            usage = extract_usage_metadata(response)
            return {
                "wav_bytes": wav_bytes,
                "source_mime_type": mime_type,
                "container_handling": container_handling,
                "finish_reason": finish_reason,
                "response_id": getattr(response, "response_id", None),
                "model_version": getattr(response, "model_version", None),
                "usage": usage,
                "attempts": attempt,
                "retry_waits_sec": retry_waits,
                "request_hash": compute_request_hash(text, style, cfg),
                "cached": False,
            }
        except Exception as exc:
            last_err = redact_secrets(str(exc), secret=secret, key_file=kf)
            should_retry, is_429 = is_retryable_error(exc)
            if not should_retry or attempt > max_retries:
                raise GeminiTTSError(
                    f"Gemini TTS API call failed after {attempt} attempt(s): {last_err}"
                ) from None

            server_delay = parse_retry_after_seconds(exc)
            backoff = min(DEFAULT_RETRY_BASE_SEC * (2 ** (attempt - 1)), DEFAULT_RETRY_CAP_SEC)
            wait_sec = max(cfg.min_interval_sec, server_delay if server_delay is not None else backoff)
            wait_sec = min(wait_sec, DEFAULT_RETRY_CAP_SEC)
            retry_waits.append(round(wait_sec, 3))
            label = "HTTP 429 rate limit" if is_429 else "transient error"
            print(
                f"[gemini-tts] {label} on attempt {attempt}/{max_retries + 1}; retrying in {wait_sec:.1f}s.",
                file=sys.stderr,
            )
            sleep_fn(wait_sec)

    raise GeminiTTSError(f"Gemini TTS API call failed: {last_err}")


def _load_matching_cached_receipt(raw_wav_path: str, receipt_path: str, req_hash: str) -> dict[str, Any] | None:
    if not (os.path.isfile(raw_wav_path) and os.path.getsize(raw_wav_path) > 44 and os.path.isfile(receipt_path)):
        return None
    try:
        with open(receipt_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError):
        return None
    if data.get("request_hash") == req_hash:
        return data
    return None


def export_audio_bundle(
    text: str,
    *,
    style: str | None = None,
    config: GeminiTTSConfig | None = None,
    out_raw_wav: str,
    out_raw_mp3: str | None = None,
    out_master_wav: str | None = None,
    out_master_mp3: str | None = None,
    out_json: str | None = None,
    out_srt: str | None = None,
    out_receipt: str | None = None,
    srt_offset: float = 0.0,
    overwrite: bool = False,
    resume: bool = True,
    client: Any = None,
    key_file: str | None = None,
    rate_limiter: RateLimiter | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> dict[str, Any]:
    """Synthesize (or reuse matching cache) and export raw + lightly mastered WAV/MP3 + receipt."""
    cfg = config or GeminiTTSConfig()
    req_hash = compute_request_hash(text, style, cfg)
    receipt_path = out_receipt or f"{os.path.abspath(out_raw_wav)}.receipt.json"

    cached_meta = _load_matching_cached_receipt(out_raw_wav, receipt_path, req_hash) if (resume and not overwrite) else None
    if cached_meta is not None:
        result = {
            "source_mime_type": cached_meta.get("source_mime_type"),
            "container_handling": cached_meta.get("container_handling", "wav"),
            "finish_reason": cached_meta.get("finish_reason"),
            "response_id": cached_meta.get("response_id"),
            "model_version": cached_meta.get("model_version"),
            "usage": cached_meta.get("usage", {}),
            "attempts": 0,
            "retry_waits_sec": [],
            "request_hash": req_hash,
            "cached": True,
        }
    else:
        if not overwrite and (os.path.exists(out_raw_wav) or os.path.exists(receipt_path)):
            raise GeminiTTSError(
                f"Output or prior receipt already exists ({out_raw_wav}) for a different request. Use --overwrite to replace."
            )
        result = synthesize_speech(
            text=text,
            style=style,
            config=cfg,
            client=client,
            key_file=key_file,
            rate_limiter=rate_limiter,
            sleep_fn=sleep_fn,
        )
        os.makedirs(os.path.dirname(os.path.abspath(out_raw_wav)), exist_ok=True)
        with open(out_raw_wav, "wb") as f:
            f.write(result["wav_bytes"])

    raw_info = probe_audio_info(out_raw_wav)
    files: dict[str, str] = {"raw_wav": os.path.abspath(out_raw_wav)}

    if out_raw_mp3 and (overwrite or not os.path.exists(out_raw_mp3)):
        export_mp3(out_raw_wav, out_raw_mp3, bitrate=cfg.mp3_bitrate)
    if out_raw_mp3:
        files["raw_mp3"] = os.path.abspath(out_raw_mp3)

    mastering_report: dict[str, Any] | None = cached_meta.get("mastering") if cached_meta else None
    master_info: dict[str, Any] | None = None
    if out_master_wav:
        if overwrite or not os.path.exists(out_master_wav):
            mastering_report = master_voice_audio(
                out_raw_wav,
                out_master_wav,
                sample_rate=cfg.output_sample_rate,
                highpass_hz=cfg.highpass_hz,
                target_lufs=cfg.target_lufs,
                true_peak=cfg.true_peak,
                lra=cfg.lra,
            )
        master_info = probe_audio_info(out_master_wav)
        files["master_wav"] = os.path.abspath(out_master_wav)
        if out_master_mp3 and (overwrite or not os.path.exists(out_master_mp3)):
            export_mp3(out_master_wav, out_master_mp3, bitrate=cfg.mp3_bitrate)
        if out_master_mp3:
            files["master_mp3"] = os.path.abspath(out_master_mp3)
    elif out_master_mp3:
        if overwrite or not os.path.exists(out_master_mp3):
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
                tmp_mwav = tf.name
            try:
                mastering_report = master_voice_audio(
                    out_raw_wav,
                    tmp_mwav,
                    sample_rate=cfg.output_sample_rate,
                    highpass_hz=cfg.highpass_hz,
                    target_lufs=cfg.target_lufs,
                    true_peak=cfg.true_peak,
                    lra=cfg.lra,
                )
                master_info = probe_audio_info(tmp_mwav)
                export_mp3(tmp_mwav, out_master_mp3, bitrate=cfg.mp3_bitrate)
            finally:
                if os.path.exists(tmp_mwav):
                    os.unlink(tmp_mwav)
        files["master_mp3"] = os.path.abspath(out_master_mp3)

    duration = (master_info or raw_info)["duration"]
    cues = build_single_cue(text, duration)

    payload = {
        "engine": "gemini-tts",
        "model": cfg.model,
        "model_version": result.get("model_version"),
        "voice": cfg.voice,
        "temperature": cfg.temperature,
        "api_version": cfg.api_version,
        "style": style,
        "request_hash": req_hash,
        "cached": result["cached"],
        "attempts": result["attempts"],
        "retry_waits_sec": result["retry_waits_sec"],
        "duration": duration,
        "source_mime_type": result["source_mime_type"],
        "container_handling": result["container_handling"],
        "finish_reason": result["finish_reason"],
        "response_id": result.get("response_id"),
        "usage": result["usage"],
        "raw_audio": raw_info,
        "master_audio": master_info,
        "mastering": mastering_report,
        "files": files,
        "cues": cues,
        "words": [],
        "created_at": cached_meta.get("created_at") if cached_meta else dt.datetime.now(dt.timezone.utc).isoformat(),
    }

    if out_json:
        os.makedirs(os.path.dirname(os.path.abspath(out_json)), exist_ok=True)
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
        files["json"] = os.path.abspath(out_json)

    if out_srt and cues:
        write_srt(cues, out_srt, offset=srt_offset)
        files["srt"] = os.path.abspath(out_srt)

    os.makedirs(os.path.dirname(os.path.abspath(receipt_path)), exist_ok=True)
    with open(receipt_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    files["receipt"] = os.path.abspath(receipt_path)

    return payload


def read_lines(path: str, *, require_at: bool = True) -> list[dict[str, Any]]:
    with open(path, "r", encoding="utf-8") as f:
        lines = json.load(f)
    if not isinstance(lines, list) or not lines:
        raise GeminiTTSError("Narration lines must be a non-empty JSON list.")
    for n, line in enumerate(lines, 1):
        if not isinstance(line, dict):
            raise GeminiTTSError(f"Narration line {n} must be an object.")
        text = line.get("text")
        if not isinstance(text, str) or not text.strip():
            raise GeminiTTSError(f'Narration line {n} needs non-empty "text".')
        if require_at:
            at = line.get("at")
            if not isinstance(at, (int, float)) or not 0 <= at < float("inf"):
                raise GeminiTTSError(f'Narration line {n} needs numeric "at" (>= 0).')
    if require_at:
        lines = sorted(lines, key=lambda x: x["at"])
        for a, b in zip(lines, lines[1:]):
            if a["at"] == b["at"]:
                raise GeminiTTSError(f'Two narration lines start at {a["at"]:g} s.')
    return lines


def _fetch_line_with_cache(
    idx: int,
    text: str,
    style: str | None,
    cfg: GeminiTTSConfig,
    *,
    cache_dir: str | None,
    resume: bool,
    overwrite: bool,
    synth_fn: Callable[..., dict[str, Any]],
    rate_limiter: RateLimiter,
    key_file: str | None,
) -> tuple[bytes, dict[str, Any], bool]:
    req_hash = compute_request_hash(text, style, cfg)
    if cache_dir:
        os.makedirs(cache_dir, exist_ok=True)
        c_wav = os.path.join(cache_dir, f"line_{idx:03d}_{req_hash[:12]}.wav")
        c_meta = f"{c_wav}.receipt.json"
        if resume and not overwrite:
            meta = _load_matching_cached_receipt(c_wav, c_meta, req_hash)
            if meta is not None:
                with open(c_wav, "rb") as f:
                    return f.read(), meta, True

    kwargs: dict[str, Any] = {"text": text, "style": style, "config": cfg}
    # Allow lightweight test stubs accepting only (text, style, config)
    if synth_fn is synthesize_speech:
        kwargs["rate_limiter"] = rate_limiter
        kwargs["key_file"] = key_file
    res = synth_fn(**kwargs)
    wav_bytes = res["wav_bytes"]

    meta = {
        "request_hash": req_hash,
        "model": cfg.model,
        "voice": cfg.voice,
        "temperature": cfg.temperature,
        "api_version": cfg.api_version,
        "usage": res.get("usage") or {},
        "attempts": res.get("attempts", 1),
        "retry_waits_sec": res.get("retry_waits_sec", []),
        "response_id": res.get("response_id"),
        "cached": False,
    }
    if cache_dir:
        with open(c_wav, "wb") as f:
            f.write(wav_bytes)
        with open(c_meta, "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2, ensure_ascii=False)
    return wav_bytes, meta, False


def build_voice_first_timeline(
    lines: list[dict[str, Any]],
    *,
    out_wav: str,
    style: str | None = None,
    config: GeminiTTSConfig | None = None,
    lead_in_sec: float = DEFAULT_LEAD_IN_SEC,
    gap_sec: float = DEFAULT_GAP_SEC,
    tail_pad_sec: float = DEFAULT_TAIL_PAD_SEC,
    cache_dir: str | None = None,
    resume: bool = True,
    overwrite: bool = False,
    out_json: str | None = None,
    out_srt: str | None = None,
    out_timeline: str | None = None,
    srt_offset: float = 0.0,
    key_file: str | None = None,
    rate_limiter: RateLimiter | None = None,
    synth_fn: Callable[..., dict[str, Any]] = synthesize_speech,
) -> dict[str, Any]:
    """Voice-first synthesis: natural narration drives exact scene duration & captions.

    Zero speech acceleration (`atempo`) is applied. Each segment is placed
    sequentially at its natural measured duration with breath gaps.
    """
    cfg = config or GeminiTTSConfig()
    limiter = rate_limiter or RateLimiter(max_rpm=cfg.max_rpm, min_interval_sec=cfg.min_interval_sec)
    rate = cfg.output_sample_rate
    frame_bytes = 4  # stereo 16-bit PCM

    usage_totals = {"prompt_token_count": 0, "candidates_token_count": 0, "total_token_count": 0}
    cues: list[dict[str, Any]] = []
    scenes: list[dict[str, Any]] = []
    cache_hits = 0
    api_calls = 0

    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, wave.open(out_wav, "wb") as track:
        track.setparams((2, 2, rate, 0, "NONE", "not compressed"))
        cursor = max(0.0, float(lead_in_sec))
        written_frames = 0

        for idx, line in enumerate(lines, 1):
            line_style = line.get("style", style)
            wav_bytes, meta, cached = _fetch_line_with_cache(
                idx,
                line["text"],
                line_style,
                cfg,
                cache_dir=cache_dir,
                resume=resume,
                overwrite=overwrite,
                synth_fn=synth_fn,
                rate_limiter=limiter,
                key_file=key_file,
            )
            if cached:
                cache_hits += 1
            else:
                api_calls += 1

            raw_p = os.path.join(tmp, f"vf_{idx}_raw.wav")
            mst_p = os.path.join(tmp, f"vf_{idx}_mst.wav")
            with open(raw_p, "wb") as f:
                f.write(wav_bytes)
            master_voice_audio(
                raw_p,
                mst_p,
                sample_rate=rate,
                highpass_hz=cfg.highpass_hz,
                target_lufs=cfg.target_lufs,
                true_peak=cfg.true_peak,
                lra=cfg.lra,
            )
            with wave.open(mst_p, "rb") as clip:
                sound = clip.readframes(clip.getnframes())
            dur = len(sound) / (rate * frame_bytes)

            start_s = cursor
            end_s = start_s + dur
            start_frame = round(start_s * rate)
            if start_frame > written_frames:
                track.writeframes(bytes((start_frame - written_frames) * frame_bytes))
            track.writeframes(sound)
            written_frames = start_frame + len(sound) // frame_bytes

            u = meta.get("usage") or {}
            if not cached:
                for k in usage_totals:
                    if isinstance(u.get(k), int):
                        usage_totals[k] += u[k]

            scene_id = line.get("scene", idx)
            scene_cues = chunk_text_to_cues(line["text"], start_s, end_s)
            for c in scene_cues:
                c["scene"] = scene_id
            cues.extend(scene_cues)

            gap_after = float(line.get("gap_after", gap_sec if idx < len(lines) else tail_pad_sec))
            scenes.append({
                "scene": scene_id,
                "start": round(start_s, 3),
                "end": round(end_s, 3),
                "slot_end": round(end_s + gap_after, 3),
                "duration": round(dur, 3),
                "atempo": 1.0,
                "text": strip_inline_tts_tags(line["text"]),
                "cached": cached,
                "usage": u,
            })
            cursor = end_s + gap_after

        tail_frame = round(cursor * rate)
        if tail_frame > written_frames:
            track.writeframes(bytes((tail_frame - written_frames) * frame_bytes))
            written_frames = tail_frame

    total_duration = round(written_frames / rate, 3)
    payload = {
        "engine": "gemini-tts",
        "mode": "voice-first",
        "model": cfg.model,
        "voice": cfg.voice,
        "temperature": cfg.temperature,
        "api_version": cfg.api_version,
        "duration": total_duration,
        "speech_acceleration": False,
        "lead_in_sec": lead_in_sec,
        "gap_sec": gap_sec,
        "tail_pad_sec": tail_pad_sec,
        "cache_hits": cache_hits,
        "api_calls": api_calls,
        "usage": usage_totals,
        "scenes": scenes,
        "cues": cues,
        "words": [],
    }
    if out_json:
        os.makedirs(os.path.dirname(os.path.abspath(out_json)), exist_ok=True)
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
    if out_timeline:
        os.makedirs(os.path.dirname(os.path.abspath(out_timeline)), exist_ok=True)
        with open(out_timeline, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "duration": total_duration,
                    "voice": cfg.voice,
                    "model": cfg.model,
                    "scenes": scenes,
                    "cues": cues,
                },
                f,
                indent=2,
                ensure_ascii=False,
            )
    if out_srt and cues:
        write_srt(cues, out_srt, offset=srt_offset)
    return payload


def synthesize_lines(
    lines: list[dict[str, Any]],
    *,
    out_wav: str,
    style: str | None = None,
    config: GeminiTTSConfig | None = None,
    film_duration: float | None = None,
    out_json: str | None = None,
    out_srt: str | None = None,
    srt_offset: float = 0.0,
    cache_dir: str | None = None,
    resume: bool = True,
    overwrite: bool = False,
    key_file: str | None = None,
    rate_limiter: RateLimiter | None = None,
    synth_fn: Callable[..., dict[str, Any]] = synthesize_speech,
) -> dict[str, Any]:
    """Synthesize timed `{ at, text, style? }` lines with cache resume & rate limiting."""
    cfg = config or GeminiTTSConfig()
    limiter = rate_limiter or RateLimiter(max_rpm=cfg.max_rpm, min_interval_sec=cfg.min_interval_sec)
    if not overwrite and not cache_dir and os.path.exists(out_wav):
        raise GeminiTTSError(f"Output already exists ({out_wav}). Use --overwrite or --cache-dir to resume.")
    if film_duration is not None and lines[-1]["at"] >= film_duration:
        raise GeminiTTSError(f'Narration line at {lines[-1]["at"]:g} s starts after film ends at {film_duration:g} s.')

    rate = cfg.output_sample_rate
    frame_bytes = 4
    total_usage = {"prompt_token_count": 0, "candidates_token_count": 0, "total_token_count": 0}
    cues: list[dict[str, Any]] = []
    line_reports: list[dict[str, Any]] = []
    cache_hits = 0
    api_calls = 0
    limits = [l["at"] for l in lines[1:]] + [film_duration]

    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, wave.open(out_wav, "wb") as track:
        track.setparams((2, 2, rate, 0, "NONE", "not compressed"))
        written = 0
        for idx, (line, limit) in enumerate(zip(lines, limits), 1):
            line_style = line.get("style", style)
            wav_bytes, meta, cached = _fetch_line_with_cache(
                idx,
                line["text"],
                line_style,
                cfg,
                cache_dir=cache_dir,
                resume=resume,
                overwrite=overwrite,
                synth_fn=synth_fn,
                rate_limiter=limiter,
                key_file=key_file,
            )
            if cached:
                cache_hits += 1
            else:
                api_calls += 1

            raw_p = os.path.join(tmp, f"line_{idx}_raw.wav")
            mst_p = os.path.join(tmp, f"line_{idx}_mst.wav")
            with open(raw_p, "wb") as f:
                f.write(wav_bytes)
            master_voice_audio(
                raw_p,
                mst_p,
                sample_rate=rate,
                highpass_hz=cfg.highpass_hz,
                target_lufs=cfg.target_lufs,
                true_peak=cfg.true_peak,
                lra=cfg.lra,
            )
            with wave.open(mst_p, "rb") as clip:
                sound = clip.readframes(clip.getnframes())
            dur = len(sound) / (rate * frame_bytes)
            room = limit - line["at"] if limit is not None else dur
            if dur > room:
                raise GeminiTTSError(
                    f'Line {idx} at {line["at"]:g} s is {dur - room:.2f}s too long for slot ending at {limit:g} s. '
                    "Expand the scene duration (voice-first mode) instead of accelerating speech."
                )
            start_frame = round(line["at"] * rate)
            if start_frame > written:
                track.writeframes(bytes((start_frame - written) * frame_bytes))
            track.writeframes(sound)
            written = start_frame + len(sound) // frame_bytes

            u = meta.get("usage") or {}
            if not cached:
                for k in total_usage:
                    if isinstance(u.get(k), int):
                        total_usage[k] += u[k]
            cues.extend(chunk_text_to_cues(line["text"], line["at"], line["at"] + dur))
            line_reports.append({
                "index": idx,
                "at": line["at"],
                "duration": round(dur, 3),
                "atempo": 1.0,
                "cached": cached,
                "usage": u,
            })

    payload = {
        "engine": "gemini-tts",
        "model": cfg.model,
        "voice": cfg.voice,
        "temperature": cfg.temperature,
        "api_version": cfg.api_version,
        "duration": round(written / rate, 3),
        "cache_hits": cache_hits,
        "api_calls": api_calls,
        "usage": total_usage,
        "lines": line_reports,
        "cues": cues,
        "words": [],
    }
    if out_json:
        os.makedirs(os.path.dirname(os.path.abspath(out_json)), exist_ok=True)
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
    if out_srt and cues:
        write_srt(cues, out_srt, offset=srt_offset)
    return payload


def _read_text_arg(inline: str | None, file_path: str | None) -> str | None:
    if file_path:
        with open(file_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    if inline is not None:
        return inline.strip()
    return None


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(
        description="Default Gemini TTS adapter (gemini-3.8-flash-tts / Fola / temp 1.0 / v1beta) for Explainer Video"
    )
    p.add_argument("--text", help="Verbatim narration transcript text")
    p.add_argument("--script-file", help="UTF-8 file containing verbatim narration transcript")
    p.add_argument("--lines-file", help="JSON list of { scene?, text, style?, at?, gap_after? }")
    p.add_argument("--voice-first", action="store_true", help="Build timeline from natural narration duration (no speech acceleration)")
    p.add_argument("--lead-in", type=float, default=DEFAULT_LEAD_IN_SEC, help=f"Voice-first lead-in seconds (default: {DEFAULT_LEAD_IN_SEC})")
    p.add_argument("--gap", type=float, default=DEFAULT_GAP_SEC, help=f"Voice-first gap between scenes seconds (default: {DEFAULT_GAP_SEC})")
    p.add_argument("--tail-pad", type=float, default=DEFAULT_TAIL_PAD_SEC, help=f"Voice-first tail pad seconds (default: {DEFAULT_TAIL_PAD_SEC})")
    p.add_argument("--out-timeline", default=None, help="Voice-first animation timeline JSON output path")
    p.add_argument("--film-duration", type=float, default=None, help="Optional film duration limit with fixed-slot --lines-file")
    p.add_argument("--style", default=None, help="Delivery style instruction (sent in speech_metadata.style, never spoken)")
    p.add_argument("--style-file", default=None, help="UTF-8 file containing delivery style instruction")
    p.add_argument("--model", default=DEFAULT_MODEL, help=f"Gemini TTS model (default: {DEFAULT_MODEL})")
    p.add_argument("--voice", default=DEFAULT_VOICE, help=f"Single-speaker prebuilt voice (default: {DEFAULT_VOICE})")
    p.add_argument("--temperature", type=float, default=DEFAULT_TEMPERATURE, help=f"Sampling temperature (default: {DEFAULT_TEMPERATURE})")
    p.add_argument("--api-version", default=DEFAULT_API_VERSION, help=f"Gemini API version (default: {DEFAULT_API_VERSION})")
    p.add_argument("--key-file", default=None, help=f"API key file path (default: {DEFAULT_KEY_FILE})")
    p.add_argument("--max-rpm", type=int, default=DEFAULT_MAX_RPM, help=f"Max requests per minute (default: {DEFAULT_MAX_RPM})")
    p.add_argument("--min-interval", type=float, default=DEFAULT_MIN_INTERVAL_SEC, help=f"Min seconds between requests (default: {DEFAULT_MIN_INTERVAL_SEC})")
    p.add_argument("--max-retries", type=int, default=DEFAULT_MAX_RETRIES, help=f"Max bounded retries on 429/transient errors (default: {DEFAULT_MAX_RETRIES})")
    p.add_argument("--cache-dir", default=None, help="Directory for per-line cached audio (enables resume)")
    p.add_argument("--no-resume", action="store_true", help="Do not reuse cached audio")
    p.add_argument("--language-code", default=None, help="Optional ISO 639-1 language code (e.g. hi)")
    p.add_argument("--target-lufs", type=float, default=DEFAULT_TARGET_LUFS, help=f"Light mastering target LUFS (default: {DEFAULT_TARGET_LUFS})")
    p.add_argument("--true-peak", type=float, default=DEFAULT_TRUE_PEAK, help=f"True peak ceiling dBTP (default: {DEFAULT_TRUE_PEAK})")
    p.add_argument("--lra", type=float, default=DEFAULT_LRA, help=f"Loudness range target (default: {DEFAULT_LRA})")
    p.add_argument("--highpass-hz", type=float, default=DEFAULT_HIGHPASS_HZ, help=f"Subsonic HPF Hz (default: {DEFAULT_HIGHPASS_HZ}, 0 disables)")
    p.add_argument("--mp3-bitrate", default=DEFAULT_MP3_BITRATE, help=f"MP3 export bitrate (default: {DEFAULT_MP3_BITRATE})")
    p.add_argument("--out-wav", default=None, help="Lightly mastered 48kHz stereo WAV path (or combined track path)")
    p.add_argument("--out-mp3", default=None, help="Lightly mastered MP3 path")
    p.add_argument("--out-raw-wav", default=None, help="Raw unmodified Gemini WAV output path")
    p.add_argument("--out-raw-mp3", default=None, help="Raw MP3 output path (no DSP/normalization)")
    p.add_argument("--out-json", default=None, help="Output captions/metadata JSON path")
    p.add_argument("--out-srt", default=None, help="Output SRT subtitle path")
    p.add_argument("--out-receipt", default=None, help="Output secret-free API receipt JSON path")
    p.add_argument("--srt-offset", type=float, default=0.0, help="Seconds offset added to SRT cue times")
    p.add_argument("--overwrite", action="store_true", help="Force regeneration even if cached output exists")
    p.add_argument("--dry-run", action="store_true", help="Validate config and print request JSON without calling the API")
    args = p.parse_args(argv)

    style = _read_text_arg(args.style, args.style_file)
    cfg = GeminiTTSConfig(
        model=args.model,
        voice=args.voice,
        temperature=args.temperature,
        api_version=args.api_version,
        language_code=args.language_code,
        target_lufs=args.target_lufs,
        true_peak=args.true_peak,
        lra=args.lra,
        highpass_hz=args.highpass_hz,
        mp3_bitrate=args.mp3_bitrate,
        max_rpm=args.max_rpm,
        min_interval_sec=args.min_interval,
        max_retries=args.max_retries,
    )
    resume = not args.no_resume

    try:
        if args.dry_run:
            text = _read_text_arg(args.text, args.script_file)
            if not text and args.lines_file:
                lines = read_lines(args.lines_file, require_at=not args.voice_first)
                preview = {
                    "mode": "voice-first" if args.voice_first else "lines",
                    "line_count": len(lines),
                    "first_request": serialize_request_preview(lines[0]["text"], lines[0].get("style", style), cfg),
                }
            else:
                preview = serialize_request_preview(text or "", style, cfg)
            print(json.dumps({"ok": True, "dry_run": True, "request": preview}, indent=2, ensure_ascii=False))
            return 0

        if args.lines_file:
            if not args.out_wav:
                raise GeminiTTSError("--out-wav is required with --lines-file.")
            if args.voice_first:
                res = build_voice_first_timeline(
                    read_lines(args.lines_file, require_at=False),
                    out_wav=args.out_wav,
                    style=style,
                    config=cfg,
                    lead_in_sec=args.lead_in,
                    gap_sec=args.gap,
                    tail_pad_sec=args.tail_pad,
                    cache_dir=args.cache_dir,
                    resume=resume,
                    overwrite=args.overwrite,
                    out_json=args.out_json,
                    out_srt=args.out_srt,
                    out_timeline=args.out_timeline,
                    srt_offset=args.srt_offset,
                    key_file=args.key_file,
                )
            else:
                res = synthesize_lines(
                    read_lines(args.lines_file, require_at=True),
                    out_wav=args.out_wav,
                    style=style,
                    config=cfg,
                    film_duration=args.film_duration,
                    out_json=args.out_json,
                    out_srt=args.out_srt,
                    srt_offset=args.srt_offset,
                    cache_dir=args.cache_dir,
                    resume=resume,
                    overwrite=args.overwrite,
                    key_file=args.key_file,
                )
            print(json.dumps({
                "ok": True,
                "engine": res["engine"],
                "mode": res.get("mode", "timed-lines"),
                "model": res["model"],
                "voice": res["voice"],
                "duration": res["duration"],
                "cues": len(res["cues"]),
                "cache_hits": res.get("cache_hits", 0),
                "api_calls": res.get("api_calls", 0),
                "usage": res["usage"],
            }, ensure_ascii=False))
            return 0

        text = _read_text_arg(args.text, args.script_file)
        if not text:
            raise GeminiTTSError("Provide narration via --text, --script-file, or --lines-file.")
        if not (args.out_raw_wav or args.out_wav):
            raise GeminiTTSError("Provide --out-wav and/or --out-raw-wav.")

        with tempfile.TemporaryDirectory() as tmp:
            raw_wav = args.out_raw_wav or os.path.join(tmp, "raw.wav")
            res = export_audio_bundle(
                text=text,
                style=style,
                config=cfg,
                out_raw_wav=raw_wav,
                out_raw_mp3=args.out_raw_mp3,
                out_master_wav=args.out_wav,
                out_master_mp3=args.out_mp3,
                out_json=args.out_json,
                out_srt=args.out_srt,
                out_receipt=args.out_receipt,
                srt_offset=args.srt_offset,
                overwrite=args.overwrite,
                resume=resume,
                key_file=args.key_file,
            )
        print(json.dumps({
            "ok": True,
            "engine": res["engine"],
            "model": res["model"],
            "voice": res["voice"],
            "temperature": res["temperature"],
            "api_version": res["api_version"],
            "cached": res["cached"],
            "attempts": res["attempts"],
            "duration": res["duration"],
            "cues": len(res["cues"]),
            "usage": res["usage"],
            "files": res["files"],
        }, ensure_ascii=False))
        return 0
    except GeminiTTSError as exc:
        print(f"[gemini-tts] {redact_secrets(str(exc), key_file=args.key_file)}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
