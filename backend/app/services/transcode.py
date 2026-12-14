"""Self-hosted video transcoding with ffmpeg.

Each uploaded video becomes:

- H.264 / AAC MP4 renditions at 720p and 360p (never upscaled), with the
  moov atom up front (`+faststart`) so playback starts before the whole
  file arrives. 360p is the one most learners on mobile data will want.
- A JPEG poster frame.

Progressive MP4 rather than HLS on purpose: media is served through
per-viewer signed URLs, and one signed URL per file works with every player.
HLS would need every segment URL in every playlist signed and rewritten per
request.

Everything here is synchronous and CPU-bound; the worker runs it in a
thread so the event loop keeps serving other jobs.
"""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path

from app.core.config import settings

# (height, video bitrate, audio bitrate). Highest first.
LADDER: list[tuple[int, str, str]] = [
    (720, "2500k", "128k"),
    (360, "800k", "96k"),
]


class TranscodeError(RuntimeError):
    pass


@dataclass(frozen=True)
class Probe:
    duration_seconds: int
    width: int
    height: int
    has_audio: bool


@dataclass(frozen=True)
class Rendition:
    height: int
    bitrate: str
    path: Path


def _run(args: list[str], timeout: int | None = None) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(
            args,
            capture_output=True,
            check=True,
            timeout=timeout or settings.transcode_timeout_seconds,
        )
    except FileNotFoundError as exc:
        raise TranscodeError(f"{args[0]} is not installed") from exc
    except subprocess.TimeoutExpired as exc:
        raise TranscodeError(f"{Path(args[0]).name} timed out") from exc
    except subprocess.CalledProcessError as exc:
        tail = exc.stderr.decode(errors="replace").strip().splitlines()[-3:]
        raise TranscodeError(" / ".join(tail) or "ffmpeg failed") from exc


def probe(src: Path) -> Probe:
    out = _run(
        [
            settings.ffprobe_path, "-v", "error", "-print_format", "json",
            "-show_streams", "-show_format", str(src),
        ],
        timeout=120,
    )
    data = json.loads(out.stdout or b"{}")
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    if video is None:
        raise TranscodeError("The file has no video stream")

    width, height = int(video.get("width", 0)), int(video.get("height", 0))
    # Phones record portrait video as landscape plus a rotation flag.
    rotation = _rotation(video)
    if rotation in (90, 270):
        width, height = height, width

    duration = float(data.get("format", {}).get("duration") or video.get("duration") or 0)
    return Probe(
        duration_seconds=round(duration),
        width=width,
        height=height,
        has_audio=any(s.get("codec_type") == "audio" for s in streams),
    )


def _rotation(stream: dict) -> int:
    tags = stream.get("tags", {})
    if "rotate" in tags:
        return abs(int(tags["rotate"])) % 360
    for side in stream.get("side_data_list", []):
        if "rotation" in side:
            return abs(int(side["rotation"])) % 360
    return 0


def plan(p: Probe) -> list[tuple[int, str, str]]:
    """The rungs to encode: every rung at or below the source's short side.

    A source smaller than the lowest rung still gets one rendition, at its
    own size, so every video ends up as a normalised H.264 MP4.
    """
    short = min(p.width, p.height) or p.height
    rungs = [r for r in LADDER if r[0] <= short]
    if not rungs:
        low = LADDER[-1]
        rungs = [(short - short % 2, low[1], low[2])]
    return rungs


def encode(src: Path, dst: Path, *, height: int, vbitrate: str, abitrate: str,
           portrait: bool, has_audio: bool) -> None:
    # Scale the short side to the rung, keep the aspect, force even sizes.
    scale = f"scale={height}:-2" if portrait else f"scale=-2:{height}"
    args = [
        settings.ffmpeg_path, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src),
        "-map", "0:v:0",
        "-vf", scale,
        "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main",
        "-pix_fmt", "yuv420p", "-crf", "23",
        "-maxrate", vbitrate, "-bufsize", _double(vbitrate),
    ]
    if has_audio:
        args += ["-map", "0:a:0", "-c:a", "aac", "-b:a", abitrate, "-ac", "2"]
    args += ["-movflags", "+faststart", str(dst)]
    _run(args)


def poster(src: Path, dst: Path, *, duration_seconds: int) -> None:
    at = "1" if duration_seconds > 2 else "0"
    _run(
        [
            settings.ffmpeg_path, "-y", "-hide_banner", "-loglevel", "error",
            "-ss", at, "-i", str(src), "-frames:v", "1",
            "-vf", "scale=-2:360", "-q:v", "4", str(dst),
        ],
        timeout=120,
    )


def transcode(src: Path, workdir: Path) -> tuple[Probe, list[Rendition], Path]:
    """Probe, encode every rung and grab a poster. Raises TranscodeError."""
    p = probe(src)
    portrait = p.height > p.width
    renditions: list[Rendition] = []
    for height, vbitrate, abitrate in plan(p):
        out = workdir / f"{height}p.mp4"
        encode(src, out, height=height, vbitrate=vbitrate, abitrate=abitrate,
               portrait=portrait, has_audio=p.has_audio)
        renditions.append(Rendition(height=height, bitrate=vbitrate, path=out))
    thumb = workdir / "poster.jpg"
    poster(src, thumb, duration_seconds=p.duration_seconds)
    return p, renditions, thumb


def _double(rate: str) -> str:
    return f"{int(rate.rstrip('k')) * 2}k"
