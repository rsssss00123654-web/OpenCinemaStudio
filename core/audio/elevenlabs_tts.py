#!/usr/bin/env python3
"""
explainer-video · core/audio/elevenlabs_tts.py
Reusable ElevenLabs V4 REST API TTS Adapter (zero extra dependencies — stdlib urllib).

Default configuration:
  - model_id:     eleven_v4
  - auth:         ELEVENLABS_API_KEY env var, or ~/.config/explainer-video/elevenlabs.key
                  (never printed, logged, committed, or written to receipts)
  - output:       raw MP3/WAV + lightly mastered 48kHz stereo WAV/MP3
                  + synchronized SRT / captions.json + usage/credit receipt

Reuses Explainer Video's existing `gemini_tts.py` helpers for rate limiting,
two-pass linear dynamics-preserving mastering, caption chunking, and SRT export.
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
import urllib.error
import urllib.parse
import urllib.request
import wave
from dataclasses import asdict, dataclass
from typing import Any, Callable

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gemini_tts as shared  # noqa: E402

API_BASE = "https://api.elevenlabs.io/v1"
DEFAULT_MODEL = "eleven_v4"
DEFAULT_VOICE_NAME = "Alice"
DEFAULT_VOICE_ID = "Xb7hH8MSUJpSbSDYk0k2"
DEFAULT_OUTPUT_FORMAT = "mp3_44100_128"
DEFAULT_LANGUAGE_CODE = "hi"
DEFAULT_STABILITY = 0.45
DEFAULT_SIMILARITY_BOOST = 0.78
DEFAULT_STYLE = 0.0
DEFAULT_USE_SPEAKER_BOOST = True

DEFAULT_MAX_RPM = 6
DEFAULT_MIN_INTERVAL_SEC = 1.5
DEFAULT_MAX_RETRIES = 4
DEFAULT_RETRY_BASE_SEC = 4.0
DEFAULT_RETRY_CAP_SEC = 120.0

DEFAULT_KEY_ENV = "ELEVENLABS_API_KEY"
DEFAULT_KEY_FILE_ENV = "ELEVENLABS_API_KEY_FILE"
DEFAULT_KEY_FILE = os.path.expanduser("~/.config/explainer-video/elevenlabs.key")


class ElevenLabsTTSError(RuntimeError):
    """Raised on configuration, API, rate-limit, or audio export errors."""


@dataclass(frozen=True)
class ElevenLabsConfig:
    model_id: str = DEFAULT_MODEL
    voice_id: str = DEFAULT_VOICE_ID
    language_code: str | None = DEFAULT_LANGUAGE_CODE
    output_format: str = DEFAULT_OUTPUT_FORMAT
    stability: float = DEFAULT_STABILITY
    similarity_boost: float = DEFAULT_SIMILARITY_BOOST
    style: float = DEFAULT_STYLE
    use_speaker_boost: bool = DEFAULT_USE_SPEAKER_BOOST
    use_timestamps: bool = True
    target_lufs: float = shared.DEFAULT_TARGET_LUFS
    true_peak: float = shared.DEFAULT_TRUE_PEAK
    lra: float = shared.DEFAULT_LRA
    highpass_hz: float = shared.DEFAULT_HIGHPASS_HZ
    output_sample_rate: int = shared.DEFAULT_SAMPLE_RATE
    mp3_bitrate: str = shared.DEFAULT_MP3_BITRATE
    max_rpm: int = DEFAULT_MAX_RPM
    min_interval_sec: float = DEFAULT_MIN_INTERVAL_SEC
    max_retries: int = DEFAULT_MAX_RETRIES

    def to_public_dict(self) -> dict[str, Any]:
        return asdict(self)


def resolve_key_file(key_file: str | None = None) -> str:
    if key_file:
        return os.path.expanduser(key_file)
    env_file = os.environ.get(DEFAULT_KEY_FILE_ENV, "").strip()
    return os.path.expanduser(env_file) if env_file else DEFAULT_KEY_FILE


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


def get_api_key(env_var: str = DEFAULT_KEY_ENV, key_file: str | None = None) -> str:
    """Load ElevenLabs API key from env var or ~/.config/explainer-video/elevenlabs.key."""
    env_key = os.environ.get(env_var, "").strip()
    if env_key:
        return env_key
    kf = resolve_key_file(key_file)
    file_key = _read_key_file(kf)
    if file_key:
        return file_key
    raise ElevenLabsTTSError(
        f"Missing ElevenLabs API key. Set {env_var} or save your key to {kf} (chmod 600)."
    )


def redact_secrets(text: str, secret: str | None = None, key_file: str | None = None) -> str:
    out = str(text or "")
    candidates = [secret, os.environ.get(DEFAULT_KEY_ENV, "")]
    if key_file is not None:
        candidates.append(_read_key_file(key_file))
    for cand in candidates:
        if cand and len(cand) >= 6:
            out = out.replace(cand, "[REDACTED]")
    out = re.sub(r"\bsk_[0-9A-Za-z_\-]{16,}", "[REDACTED]", out)
    out = re.sub(
        r"(?i)(xi-api-key|api[_-]?key|authorization)\s*[:=]\s*['\"]?[^\s'\",;&]+",
        r"\1=[REDACTED]",
        out,
    )
    return out


def compute_request_hash(text: str, config: ElevenLabsConfig) -> str:
    payload = {
        "provider": "elevenlabs",
        "model_id": config.model_id,
        "voice_id": config.voice_id,
        "language_code": config.language_code,
        "output_format": config.output_format,
        "stability": float(config.stability),
        "similarity_boost": float(config.similarity_boost),
        "style": float(config.style),
        "use_speaker_boost": bool(config.use_speaker_boost),
        "text": str(text or "").strip(),
    }
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _parse_retry_after(headers: dict[str, str] | None, body_text: str = "") -> float | None:
    if headers:
        for k, v in headers.items():
            if str(k).lower() == "retry-after":
                m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*", str(v))
                if m:
                    return min(max(1.0, float(m.group(1))), DEFAULT_RETRY_CAP_SEC)
    m = re.search(r"retry[-_\s]after['\"]?\s*[:=]\s*['\"]?(\d+(?:\.\d+)?)", body_text, flags=re.IGNORECASE)
    if m:
        return min(max(1.0, float(m.group(1))), DEFAULT_RETRY_CAP_SEC)
    return None


def _http_request(
    method: str,
    url: str,
    *,
    api_key: str,
    body: dict[str, Any] | None = None,
    accept: str = "application/json",
    timeout: float = 90.0,
) -> tuple[int, dict[str, str], bytes]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "xi-api-key": api_key,
        "Accept": accept,
    }
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            hdrs = {k.lower(): v for k, v in resp.headers.items()}
            return resp.status, hdrs, resp.read()
    except urllib.error.HTTPError as exc:
        hdrs = {k.lower(): v for k, v in (exc.headers.items() if exc.headers else [])}
        err_bytes = exc.read() if exc.fp else b""
        return exc.code, hdrs, err_bytes


def get_subscription(
    *,
    api_key: str | None = None,
    key_file: str | None = None,
    http_fn: Callable[..., tuple[int, dict[str, str], bytes]] = _http_request,
) -> dict[str, Any]:
    """Fetch subscription usage & remaining character credits (secret-free)."""
    kf = resolve_key_file(key_file)
    secret = api_key if api_key is not None else get_api_key(key_file=kf)
    status, _hdrs, raw = http_fn("GET", f"{API_BASE}/user/subscription", api_key=secret, accept="application/json")
    text = raw.decode("utf-8", errors="replace")
    if status != 200:
        raise ElevenLabsTTSError(f"Subscription request failed (HTTP {status}): {redact_secrets(text, secret, kf)}")
    data = json.loads(text)
    used = data.get("character_count")
    limit = data.get("character_limit")
    remaining = (int(limit) - int(used)) if (isinstance(used, int) and isinstance(limit, int)) else None
    return {
        "tier": data.get("tier"),
        "status": data.get("status"),
        "character_count": used,
        "character_limit": limit,
        "remaining_credits": remaining,
        "next_character_count_reset_unix": data.get("next_character_count_reset_unix"),
        "voice_limit": data.get("voice_limit"),
        "can_use_instant_voice_cloning": data.get("can_use_instant_voice_cloning"),
    }


def _is_hindi_compatible(voice: dict[str, Any], model_id: str = DEFAULT_MODEL) -> tuple[bool, str]:
    """Determine if a voice is explicitly Hindi-verified or multilingual/v4-capable."""
    labels = voice.get("labels") or {}
    lang_label = str(labels.get("language", "")).lower()
    accent_label = str(labels.get("accent", "")).lower()
    desc = str(voice.get("description") or "").lower()
    verified = voice.get("verified_languages") or []
    for vl in verified:
        l_code = str(vl.get("language", "")).lower()
        if l_code in ("hi", "hin", "hindi") or l_code.startswith("hi-"):
            return True, "verified_hindi"
    if "hindi" in lang_label or "hindi" in accent_label or "indian" in accent_label or "hindi" in desc:
        return True, "hindi_or_indian_label"
    # Eleven V4 supports 90+ languages across premade/accessible voices.
    if model_id.startswith("eleven_v4") and voice.get("category") in ("premade", "professional", "cloned", "generated"):
        return True, "eleven_v4_multilingual"
    return False, "unverified"


def list_voices(
    *,
    hindi_only: bool = False,
    model_id: str = DEFAULT_MODEL,
    api_key: str | None = None,
    key_file: str | None = None,
    http_fn: Callable[..., tuple[int, dict[str, str], bytes]] = _http_request,
) -> list[dict[str, Any]]:
    """List voices accessible under the current API plan, tagging Hindi compatibility."""
    kf = resolve_key_file(key_file)
    secret = api_key if api_key is not None else get_api_key(key_file=kf)
    status, _hdrs, raw = http_fn("GET", f"{API_BASE}/voices", api_key=secret, accept="application/json")
    text = raw.decode("utf-8", errors="replace")
    if status != 200:
        raise ElevenLabsTTSError(f"List voices failed (HTTP {status}): {redact_secrets(text, secret, kf)}")
    data = json.loads(text)
    voices_out: list[dict[str, Any]] = []
    for v in data.get("voices") or []:
        ok_hi, reason = _is_hindi_compatible(v, model_id=model_id)
        if hindi_only and not ok_hi:
            continue
        labels = v.get("labels") or {}
        verified_langs = sorted({
            str(vl.get("language", "")).lower()
            for vl in (v.get("verified_languages") or [])
            if vl.get("language")
        })
        voices_out.append({
            "voice_id": v.get("voice_id"),
            "name": v.get("name"),
            "category": v.get("category"),
            "gender": labels.get("gender"),
            "age": labels.get("age"),
            "accent": labels.get("accent"),
            "use_case": labels.get("use_case"),
            "descriptive": labels.get("descriptive"),
            "hindi_compatible": ok_hi,
            "hindi_match": reason,
            "verified_languages": verified_langs[:12],
        })
    # Rank explicit Hindi/Indian voices first, then narration/premade
    rank = {"verified_hindi": 0, "hindi_or_indian_label": 1, "eleven_v4_multilingual": 2, "unverified": 3}
    voices_out.sort(key=lambda x: (rank.get(x["hindi_match"], 9), x.get("category") != "premade", str(x.get("name") or "")))
    return voices_out


def alignment_to_words(alignment: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Convert ElevenLabs character-level alignment to word timings."""
    if not alignment:
        return []
    chars = alignment.get("characters") or []
    starts = alignment.get("character_start_times_seconds") or []
    ends = alignment.get("character_end_times_seconds") or []
    n = min(len(chars), len(starts), len(ends))
    words: list[dict[str, Any]] = []
    buf: list[str] = []
    w_start: float | None = None
    w_end: float = 0.0
    in_tag = False

    def flush():
        nonlocal buf, w_start, w_end
        if buf and w_start is not None:
            txt = "".join(buf).strip()
            if txt:
                words.append({"text": txt, "start": round(w_start, 3), "end": round(max(w_end, w_start + 0.05), 3)})
        buf = []
        w_start = None

    for i in range(n):
        ch = chars[i]
        # Skip inline Eleven V4 performance tags like [pause] or [whispers]
        if ch == "[":
            flush()
            in_tag = True
            continue
        if in_tag:
            if ch == "]":
                in_tag = False
            continue
        if ch.isspace():
            flush()
        else:
            if w_start is None:
                w_start = float(starts[i])
            w_end = float(ends[i])
            buf.append(ch)
    flush()
    return words


def group_words_to_cues(words: list[dict[str, Any]], max_words: int = 5, max_chars: int = 34) -> list[dict[str, Any]]:
    if not words:
        return []
    cues: list[dict[str, Any]] = []
    buf: list[dict[str, Any]] = []
    cur_len = 0
    for w in words:
        t = w["text"]
        ends_clause = t.endswith(("।", ",", ".", "?", "!", ";", ":"))
        if buf and (len(buf) >= max_words or cur_len + 1 + len(t) > max_chars):
            cues.append({
                "start": buf[0]["start"],
                "end": max(buf[-1]["end"], round(buf[0]["start"] + 0.35, 3)),
                "text": " ".join(x["text"] for x in buf).replace("।", "").strip(),
                "words": buf[:],
            })
            buf = []
            cur_len = 0
        buf.append(w)
        cur_len += len(t) + (1 if len(buf) > 1 else 0)
        if ends_clause and len(buf) >= 2:
            cues.append({
                "start": buf[0]["start"],
                "end": max(buf[-1]["end"], round(buf[0]["start"] + 0.35, 3)),
                "text": " ".join(x["text"] for x in buf).replace("।", "").strip(),
                "words": buf[:],
            })
            buf = []
            cur_len = 0
    if buf:
        cues.append({
            "start": buf[0]["start"],
            "end": max(buf[-1]["end"], round(buf[0]["start"] + 0.35, 3)),
            "text": " ".join(x["text"] for x in buf).replace("।", "").strip(),
            "words": buf[:],
        })
    return cues


def strip_inline_v4_tags(text: str) -> str:
    """Remove bracketed Eleven V4 audio direction cues (e.g. [whispers]) for caption text."""
    cleaned = re.sub(r"\[[^\]]+\]", " ", str(text or ""))
    return " ".join(cleaned.split())


def build_tts_payload(text: str, config: ElevenLabsConfig) -> dict[str, Any]:
    transcript = str(text or "").strip()
    if not transcript:
        raise ElevenLabsTTSError("Narration text must be non-empty.")
    if not config.voice_id or not config.voice_id.strip():
        raise ElevenLabsTTSError("Missing --voice-id (run --list-voices to inspect available voices).")
    payload: dict[str, Any] = {
        "text": transcript,
        "model_id": config.model_id,
        "voice_settings": {
            "stability": float(config.stability),
            "similarity_boost": float(config.similarity_boost),
            "style": float(config.style),
            "use_speaker_boost": bool(config.use_speaker_boost),
        },
    }
    if config.language_code:
        payload["language_code"] = config.language_code
    return payload


def decode_audio_to_wav(audio_bytes: bytes, output_format: str, out_wav: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    if shared.is_riff_wav(audio_bytes):
        with open(out_wav, "wb") as f:
            f.write(audio_bytes)
        return
    if output_format.lower().startswith("pcm_"):
        rate = int(output_format.split("_")[1])
        wav_bytes = shared.wrap_pcm_wav(audio_bytes, sample_rate=rate, channels=1, sampwidth=2)
        with open(out_wav, "wb") as f:
            f.write(wav_bytes)
        return
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
        tmp_mp3 = tf.name
    try:
        with open(tmp_mp3, "wb") as f:
            f.write(audio_bytes)
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", tmp_mp3, "-c:a", "pcm_s16le", out_wav],
            check=True,
        )
    finally:
        if os.path.exists(tmp_mp3):
            os.unlink(tmp_mp3)


def synthesize_speech(
    text: str,
    *,
    config: ElevenLabsConfig,
    api_key: str | None = None,
    key_file: str | None = None,
    rate_limiter: shared.RateLimiter | None = None,
    http_fn: Callable[..., tuple[int, dict[str, str], bytes]] = _http_request,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> dict[str, Any]:
    """Call ElevenLabs V4 REST API with rate-limiting, Retry-After handling, and bounded retries."""
    kf = resolve_key_file(key_file)
    secret = api_key if api_key is not None else get_api_key(key_file=kf)
    payload = build_tts_payload(text, config)
    limiter = rate_limiter or shared.RateLimiter(
        max_rpm=config.max_rpm,
        min_interval_sec=config.min_interval_sec,
        sleep_fn=sleep_fn,
    )

    qs = urllib.parse.urlencode({"output_format": config.output_format})
    voice_enc = urllib.parse.quote(config.voice_id.strip(), safe="")
    use_ts = bool(config.use_timestamps)
    endpoint = (
        f"{API_BASE}/text-to-speech/{voice_enc}/with-timestamps?{qs}"
        if use_ts
        else f"{API_BASE}/text-to-speech/{voice_enc}?{qs}"
    )

    max_retries = max(0, int(config.max_retries))
    retry_waits: list[float] = []
    last_err = ""

    for attempt in range(1, max_retries + 2):
        limiter.wait_turn()
        try:
            status, hdrs, raw = http_fn(
                "POST",
                endpoint,
                api_key=secret,
                body=payload,
                accept="application/json" if use_ts else "audio/mpeg",
            )
            if status == 200:
                char_cost_hdr = hdrs.get("character-cost")
                char_cost = int(char_cost_hdr) if (char_cost_hdr and char_cost_hdr.isdigit()) else len(strip_inline_v4_tags(text))
                words: list[dict[str, Any]] = []
                if use_ts:
                    parsed = json.loads(raw.decode("utf-8"))
                    audio_bytes = base64.b64decode(parsed["audio_base64"])
                    words = alignment_to_words(parsed.get("alignment") or parsed.get("normalized_alignment"))
                else:
                    audio_bytes = raw
                if not audio_bytes:
                    raise ElevenLabsTTSError("ElevenLabs returned empty audio.")
                return {
                    "audio_bytes": audio_bytes,
                    "output_format": config.output_format,
                    "words": words,
                    "character_cost": char_cost,
                    "request_id": hdrs.get("request-id"),
                    "attempts": attempt,
                    "retry_waits_sec": retry_waits,
                    "request_hash": compute_request_hash(text, config),
                    "cached": False,
                    "used_timestamps_endpoint": use_ts,
                }

            body_text = raw.decode("utf-8", errors="replace")
            last_err = f"HTTP {status}: {redact_secrets(body_text, secret, kf)}"

            # Graceful fallback if /with-timestamps isn't available for this model/plan
            if use_ts and status in (400, 404, 422) and "timestamp" in body_text.lower():
                use_ts = False
                endpoint = f"{API_BASE}/text-to-speech/{voice_enc}?{qs}"
                continue

            if status == 429 or status in (500, 502, 503, 504):
                if attempt > max_retries:
                    break
                server_delay = _parse_retry_after(hdrs, body_text)
                backoff = min(DEFAULT_RETRY_BASE_SEC * (2 ** (attempt - 1)), DEFAULT_RETRY_CAP_SEC)
                wait_sec = max(config.min_interval_sec, server_delay if server_delay is not None else backoff)
                wait_sec = min(wait_sec, DEFAULT_RETRY_CAP_SEC)
                retry_waits.append(round(wait_sec, 3))
                label = "HTTP 429 rate limit" if status == 429 else f"HTTP {status} transient error"
                print(
                    f"[elevenlabs-tts] {label} on attempt {attempt}/{max_retries + 1}; retrying in {wait_sec:.1f}s.",
                    file=sys.stderr,
                )
                sleep_fn(wait_sec)
                continue

            # Non-retryable 4xx (auth/quota/invalid voice)
            raise ElevenLabsTTSError(f"ElevenLabs API call failed ({last_err})")
        except ElevenLabsTTSError:
            raise
        except Exception as exc:
            last_err = redact_secrets(str(exc), secret, kf)
            if attempt > max_retries:
                break
            wait_sec = min(DEFAULT_RETRY_BASE_SEC * (2 ** (attempt - 1)), DEFAULT_RETRY_CAP_SEC)
            retry_waits.append(round(wait_sec, 3))
            sleep_fn(wait_sec)

    raise ElevenLabsTTSError(f"ElevenLabs API call failed after {max_retries + 1} attempt(s): {last_err}")


def _load_matching_receipt(media_path: str, receipt_path: str, req_hash: str) -> dict[str, Any] | None:
    if not (os.path.isfile(media_path) and os.path.getsize(media_path) > 128 and os.path.isfile(receipt_path)):
        return None
    try:
        with open(receipt_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError):
        return None
    return data if data.get("request_hash") == req_hash else None


def export_audio_bundle(
    text: str,
    *,
    config: ElevenLabsConfig,
    out_raw_wav: str | None = None,
    out_raw_mp3: str | None = None,
    out_master_wav: str | None = None,
    out_master_mp3: str | None = None,
    out_json: str | None = None,
    out_srt: str | None = None,
    out_receipt: str | None = None,
    srt_offset: float = 0.0,
    overwrite: bool = False,
    resume: bool = True,
    api_key: str | None = None,
    key_file: str | None = None,
    rate_limiter: shared.RateLimiter | None = None,
    http_fn: Callable[..., tuple[int, dict[str, str], bytes]] = _http_request,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> dict[str, Any]:
    """Synthesize once (or reuse matching cache) and export WAV/MP3/captions/usage receipt."""
    req_hash = compute_request_hash(text, config)
    anchor_path = out_raw_mp3 or out_raw_wav or out_master_wav or out_master_mp3
    if not anchor_path:
        raise ElevenLabsTTSError("Provide at least one output path (--out-wav / --out-raw-wav / --out-raw-mp3).")
    receipt_path = out_receipt or f"{os.path.abspath(anchor_path)}.receipt.json"
    cache_media = out_raw_mp3 or out_raw_wav or ""

    cached_meta = _load_matching_receipt(cache_media, receipt_path, req_hash) if (resume and not overwrite and cache_media) else None
    with tempfile.TemporaryDirectory() as tmp:
        if cached_meta is not None:
            result = {
                "words": cached_meta.get("words") or [],
                "character_cost": cached_meta.get("usage", {}).get("character_cost", 0),
                "request_id": cached_meta.get("request_id"),
                "attempts": 0,
                "retry_waits_sec": [],
                "cached": True,
                "used_timestamps_endpoint": cached_meta.get("used_timestamps_endpoint", False),
            }
            tmp_raw_wav = out_raw_wav or os.path.join(tmp, "raw.wav")
            if not (out_raw_wav and os.path.isfile(out_raw_wav)):
                with open(cache_media, "rb") as f:
                    decode_audio_to_wav(f.read(), config.output_format, tmp_raw_wav)
        else:
            if not overwrite and ((out_raw_wav and os.path.exists(out_raw_wav)) or (out_raw_mp3 and os.path.exists(out_raw_mp3)) or os.path.exists(receipt_path)):
                raise ElevenLabsTTSError(
                    f"Output or receipt already exists ({anchor_path}) for a different request. Use --overwrite to replace."
                )
            result = synthesize_speech(
                text,
                config=config,
                api_key=api_key,
                key_file=key_file,
                rate_limiter=rate_limiter,
                http_fn=http_fn,
                sleep_fn=sleep_fn,
            )
            if out_raw_mp3:
                os.makedirs(os.path.dirname(os.path.abspath(out_raw_mp3)), exist_ok=True)
                with open(out_raw_mp3, "wb") as f:
                    f.write(result["audio_bytes"])
            tmp_raw_wav = out_raw_wav or os.path.join(tmp, "raw.wav")
            decode_audio_to_wav(result["audio_bytes"], config.output_format, tmp_raw_wav)

        raw_info = shared.probe_audio_info(tmp_raw_wav)
        files: dict[str, str] = {}
        if out_raw_wav:
            files["raw_wav"] = os.path.abspath(out_raw_wav)
        if out_raw_mp3:
            files["raw_mp3"] = os.path.abspath(out_raw_mp3)

        mastering_report: dict[str, Any] | None = cached_meta.get("mastering") if cached_meta else None
        master_info: dict[str, Any] | None = None
        if out_master_wav:
            if overwrite or not os.path.exists(out_master_wav):
                mastering_report = shared.master_voice_audio(
                    tmp_raw_wav,
                    out_master_wav,
                    sample_rate=config.output_sample_rate,
                    highpass_hz=config.highpass_hz,
                    target_lufs=config.target_lufs,
                    true_peak=config.true_peak,
                    lra=config.lra,
                )
            master_info = shared.probe_audio_info(out_master_wav)
            files["master_wav"] = os.path.abspath(out_master_wav)
            if out_master_mp3 and (overwrite or not os.path.exists(out_master_mp3)):
                shared.export_mp3(out_master_wav, out_master_mp3, bitrate=config.mp3_bitrate)
            if out_master_mp3:
                files["master_mp3"] = os.path.abspath(out_master_mp3)
        elif out_master_mp3:
            if overwrite or not os.path.exists(out_master_mp3):
                tmp_mwav = os.path.join(tmp, "master.wav")
                mastering_report = shared.master_voice_audio(
                    tmp_raw_wav,
                    tmp_mwav,
                    sample_rate=config.output_sample_rate,
                    highpass_hz=config.highpass_hz,
                    target_lufs=config.target_lufs,
                    true_peak=config.true_peak,
                    lra=config.lra,
                )
                master_info = shared.probe_audio_info(tmp_mwav)
                shared.export_mp3(tmp_mwav, out_master_mp3, bitrate=config.mp3_bitrate)
            files["master_mp3"] = os.path.abspath(out_master_mp3)

    duration = (master_info or raw_info)["duration"]
    words = result["words"]
    cues = group_words_to_cues(words) if words else shared.chunk_text_to_cues(strip_inline_v4_tags(text), 0.0, duration)

    # Query remaining credits after uncached API calls
    sub_info: dict[str, Any] | None = cached_meta.get("subscription") if cached_meta else None
    if not result["cached"]:
        try:
            sub_info = get_subscription(api_key=api_key, key_file=key_file, http_fn=http_fn)
        except Exception:
            sub_info = None

    payload = {
        "engine": "elevenlabs-tts",
        "model_id": config.model_id,
        "voice_id": config.voice_id,
        "language_code": config.language_code,
        "output_format": config.output_format,
        "request_hash": req_hash,
        "request_id": result.get("request_id"),
        "cached": result["cached"],
        "attempts": result["attempts"],
        "retry_waits_sec": result["retry_waits_sec"],
        "used_timestamps_endpoint": result.get("used_timestamps_endpoint", False),
        "duration": duration,
        "usage": {
            "characters_input": len(text),
            "character_cost": result["character_cost"],
            "remaining_credits": sub_info.get("remaining_credits") if sub_info else None,
        },
        "subscription": sub_info,
        "raw_audio": raw_info,
        "master_audio": master_info,
        "mastering": mastering_report,
        "files": files,
        "cues": cues,
        "words": words,
        "created_at": cached_meta.get("created_at") if cached_meta else dt.datetime.now(dt.timezone.utc).isoformat(),
    }

    if out_json:
        os.makedirs(os.path.dirname(os.path.abspath(out_json)), exist_ok=True)
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
        files["json"] = os.path.abspath(out_json)
    if out_srt and cues:
        shared.write_srt(cues, out_srt, offset=srt_offset)
        files["srt"] = os.path.abspath(out_srt)

    os.makedirs(os.path.dirname(os.path.abspath(receipt_path)), exist_ok=True)
    with open(receipt_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    files["receipt"] = os.path.abspath(receipt_path)
    return payload


def build_voice_first_timeline(
    lines: list[dict[str, Any]],
    *,
    out_wav: str,
    config: ElevenLabsConfig,
    lead_in_sec: float = shared.DEFAULT_LEAD_IN_SEC,
    gap_sec: float = shared.DEFAULT_GAP_SEC,
    tail_pad_sec: float = shared.DEFAULT_TAIL_PAD_SEC,
    cache_dir: str | None = None,
    resume: bool = True,
    overwrite: bool = False,
    out_json: str | None = None,
    out_srt: str | None = None,
    out_timeline: str | None = None,
    srt_offset: float = 0.0,
    key_file: str | None = None,
    rate_limiter: shared.RateLimiter | None = None,
    synth_fn: Callable[..., dict[str, Any]] = synthesize_speech,
) -> dict[str, Any]:
    """Voice-first ElevenLabs V4 synthesis: natural speech duration drives animation timeline."""
    limiter = rate_limiter or shared.RateLimiter(max_rpm=config.max_rpm, min_interval_sec=config.min_interval_sec)
    rate = config.output_sample_rate
    frame_bytes = 4
    cues: list[dict[str, Any]] = []
    scenes: list[dict[str, Any]] = []
    cache_hits = 0
    api_calls = 0
    total_chars = 0

    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, wave.open(out_wav, "wb") as track:
        track.setparams((2, 2, rate, 0, "NONE", "not compressed"))
        cursor = max(0.0, float(lead_in_sec))
        written_frames = 0

        for idx, line in enumerate(lines, 1):
            req_hash = compute_request_hash(line["text"], config)
            cached_meta = None
            audio_bytes = b""
            words: list[dict[str, Any]] = []
            c_audio = os.path.join(cache_dir, f"line_{idx:03d}_{req_hash[:12]}.bin") if cache_dir else ""
            c_meta = f"{c_audio}.receipt.json" if cache_dir else ""
            if cache_dir:
                os.makedirs(cache_dir, exist_ok=True)
                if resume and not overwrite:
                    cached_meta = _load_matching_receipt(c_audio, c_meta, req_hash)
            if cached_meta is not None:
                with open(c_audio, "rb") as f:
                    audio_bytes = f.read()
                words = cached_meta.get("words") or []
                cache_hits += 1
                cached = True
                char_cost = cached_meta.get("character_cost", 0)
            else:
                kwargs: dict[str, Any] = {"text": line["text"], "config": config}
                if synth_fn is synthesize_speech:
                    kwargs["rate_limiter"] = limiter
                    kwargs["key_file"] = key_file
                res = synth_fn(**kwargs)
                audio_bytes = res["audio_bytes"]
                words = res.get("words") or []
                char_cost = int(res.get("character_cost", len(strip_inline_v4_tags(line["text"]))))
                total_chars += char_cost
                api_calls += 1
                cached = False
                if cache_dir:
                    with open(c_audio, "wb") as f:
                        f.write(audio_bytes)
                    with open(c_meta, "w", encoding="utf-8") as f:
                        json.dump(
                            {
                                "request_hash": req_hash,
                                "model_id": config.model_id,
                                "voice_id": config.voice_id,
                                "character_cost": char_cost,
                                "words": words,
                            },
                            f,
                            indent=2,
                            ensure_ascii=False,
                        )

            raw_p = os.path.join(tmp, f"el_{idx}_raw.wav")
            mst_p = os.path.join(tmp, f"el_{idx}_mst.wav")
            decode_audio_to_wav(audio_bytes, config.output_format, raw_p)
            shared.master_voice_audio(
                raw_p,
                mst_p,
                sample_rate=rate,
                highpass_hz=config.highpass_hz,
                target_lufs=config.target_lufs,
                true_peak=config.true_peak,
                lra=config.lra,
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

            scene_id = line.get("scene", idx)
            if words:
                shifted_words = [
                    {"text": w["text"], "start": round(start_s + w["start"], 3), "end": round(start_s + w["end"], 3)}
                    for w in words
                ]
                scene_cues = group_words_to_cues(shifted_words)
            else:
                scene_cues = shared.chunk_text_to_cues(strip_inline_v4_tags(line["text"]), start_s, end_s)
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
                "text": strip_inline_v4_tags(line["text"]),
                "cached": cached,
                "character_cost": char_cost,
            })
            cursor = end_s + gap_after

        tail_frame = round(cursor * rate)
        if tail_frame > written_frames:
            track.writeframes(bytes((tail_frame - written_frames) * frame_bytes))
            written_frames = tail_frame

    total_duration = round(written_frames / rate, 3)
    payload = {
        "engine": "elevenlabs-tts",
        "mode": "voice-first",
        "model_id": config.model_id,
        "voice_id": config.voice_id,
        "language_code": config.language_code,
        "duration": total_duration,
        "speech_acceleration": False,
        "cache_hits": cache_hits,
        "api_calls": api_calls,
        "usage": {"character_cost": total_chars},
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
            json.dump({"duration": total_duration, "model_id": config.model_id, "voice_id": config.voice_id, "scenes": scenes, "cues": cues}, f, indent=2, ensure_ascii=False)
    if out_srt and cues:
        shared.write_srt(cues, out_srt, offset=srt_offset)
    return payload


def _read_text_arg(inline: str | None, file_path: str | None) -> str | None:
    if file_path:
        with open(file_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    return inline.strip() if inline is not None else None


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Reusable ElevenLabs V4 (eleven_v4) TTS adapter for Explainer Video")
    p.add_argument("--list-voices", action="store_true", help="List accessible voices (with Hindi compatibility info)")
    p.add_argument("--hindi-only", action="store_true", help="With --list-voices, show only Hindi-compatible voices")
    p.add_argument("--subscription", action="store_true", help="Show account tier and remaining character credits")
    p.add_argument("--text", help="Narration text")
    p.add_argument("--script-file", help="UTF-8 file containing narration text")
    p.add_argument("--lines-file", help="JSON list of { scene?, text, gap_after? }")
    p.add_argument("--voice-first", action="store_true", help="Generate voice-first timeline with no speech acceleration")
    p.add_argument("--lead-in", type=float, default=shared.DEFAULT_LEAD_IN_SEC)
    p.add_argument("--gap", type=float, default=shared.DEFAULT_GAP_SEC)
    p.add_argument("--tail-pad", type=float, default=shared.DEFAULT_TAIL_PAD_SEC)
    p.add_argument("--out-timeline", default=None)
    p.add_argument("--voice-id", default=DEFAULT_VOICE_ID, help=f"ElevenLabs voice_id (default: {DEFAULT_VOICE_NAME} / {DEFAULT_VOICE_ID})")
    p.add_argument("--model", default=DEFAULT_MODEL, help=f"Model ID (default: {DEFAULT_MODEL})")
    p.add_argument("--language-code", default=DEFAULT_LANGUAGE_CODE, help="ISO 639-1 language code (e.g. hi; empty to auto)")
    p.add_argument("--output-format", default=DEFAULT_OUTPUT_FORMAT)
    p.add_argument("--stability", type=float, default=DEFAULT_STABILITY)
    p.add_argument("--similarity-boost", type=float, default=DEFAULT_SIMILARITY_BOOST)
    p.add_argument("--style", type=float, default=DEFAULT_STYLE)
    p.add_argument("--no-speaker-boost", action="store_true")
    p.add_argument("--no-timestamps", action="store_true")
    p.add_argument("--key-file", default=None, help=f"API key file (default: {DEFAULT_KEY_FILE})")
    p.add_argument("--max-rpm", type=int, default=DEFAULT_MAX_RPM)
    p.add_argument("--min-interval", type=float, default=DEFAULT_MIN_INTERVAL_SEC)
    p.add_argument("--max-retries", type=int, default=DEFAULT_MAX_RETRIES)
    p.add_argument("--cache-dir", default=None)
    p.add_argument("--no-resume", action="store_true")
    p.add_argument("--overwrite", action="store_true")
    p.add_argument("--out-wav", default=None)
    p.add_argument("--out-mp3", default=None)
    p.add_argument("--out-raw-wav", default=None)
    p.add_argument("--out-raw-mp3", default=None)
    p.add_argument("--out-json", default=None)
    p.add_argument("--out-srt", default=None)
    p.add_argument("--out-receipt", default=None)
    p.add_argument("--srt-offset", type=float, default=0.0)
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args(argv)

    lang = args.language_code.strip() if args.language_code else None
    cfg = ElevenLabsConfig(
        model_id=args.model,
        voice_id=args.voice_id.strip(),
        language_code=lang,
        output_format=args.output_format,
        stability=args.stability,
        similarity_boost=args.similarity_boost,
        style=args.style,
        use_speaker_boost=not args.no_speaker_boost,
        use_timestamps=not args.no_timestamps,
        max_rpm=args.max_rpm,
        min_interval_sec=args.min_interval,
        max_retries=args.max_retries,
    )

    try:
        if args.subscription:
            sub = get_subscription(key_file=args.key_file)
            print(json.dumps({"ok": True, "subscription": sub}, indent=2, ensure_ascii=False))
            return 0
        if args.list_voices:
            voices = list_voices(hindi_only=args.hindi_only, model_id=cfg.model_id, key_file=args.key_file)
            print(json.dumps({"ok": True, "count": len(voices), "voices": voices}, indent=2, ensure_ascii=False))
            return 0

        if args.dry_run:
            text = _read_text_arg(args.text, args.script_file) or ""
            payload = build_tts_payload(text, cfg)
            print(json.dumps({"ok": True, "dry_run": True, "payload": payload, "request_hash": compute_request_hash(text, cfg)}, indent=2, ensure_ascii=False))
            return 0

        if args.lines_file:
            if not args.out_wav:
                raise ElevenLabsTTSError("--out-wav is required with --lines-file.")
            lines = shared.read_lines(args.lines_file, require_at=False)
            res = build_voice_first_timeline(
                lines,
                out_wav=args.out_wav,
                config=cfg,
                lead_in_sec=args.lead_in,
                gap_sec=args.gap,
                tail_pad_sec=args.tail_pad,
                cache_dir=args.cache_dir,
                resume=not args.no_resume,
                overwrite=args.overwrite,
                out_json=args.out_json,
                out_srt=args.out_srt,
                out_timeline=args.out_timeline,
                srt_offset=args.srt_offset,
                key_file=args.key_file,
            )
            print(json.dumps({
                "ok": True,
                "engine": res["engine"],
                "model_id": res["model_id"],
                "voice_id": res["voice_id"],
                "duration": res["duration"],
                "cues": len(res["cues"]),
                "cache_hits": res["cache_hits"],
                "api_calls": res["api_calls"],
                "usage": res["usage"],
            }, ensure_ascii=False))
            return 0

        text = _read_text_arg(args.text, args.script_file)
        if not text:
            raise ElevenLabsTTSError("Provide --text, --script-file, or --lines-file.")
        res = export_audio_bundle(
            text,
            config=cfg,
            out_raw_wav=args.out_raw_wav,
            out_raw_mp3=args.out_raw_mp3,
            out_master_wav=args.out_wav,
            out_master_mp3=args.out_mp3,
            out_json=args.out_json,
            out_srt=args.out_srt,
            out_receipt=args.out_receipt,
            srt_offset=args.srt_offset,
            overwrite=args.overwrite,
            resume=not args.no_resume,
            key_file=args.key_file,
        )
        print(json.dumps({
            "ok": True,
            "engine": res["engine"],
            "model_id": res["model_id"],
            "voice_id": res["voice_id"],
            "cached": res["cached"],
            "duration": res["duration"],
            "cues": len(res["cues"]),
            "usage": res["usage"],
            "files": res["files"],
        }, ensure_ascii=False))
        return 0
    except ElevenLabsTTSError as exc:
        print(f"[elevenlabs-tts] {redact_secrets(str(exc), key_file=args.key_file)}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
