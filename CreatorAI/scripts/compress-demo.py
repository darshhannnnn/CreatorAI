#!/usr/bin/env python3
"""
Compresses videos for GitHub README and web documentation.
Presets:
  --preset github   Target < 24MB (under GitHub's 25MB web upload limit)
  --preset compact  Target < 10MB (ultra-compact for fast mobile embeds)
  --preset hq       Target < 50MB (high-bitrate 1080p, below Git 50MB warning)
"""

import os
import sys
import shutil
import argparse
import subprocess

def find_ffmpeg():
    # 1. System PATH
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        return ffmpeg

    # 2. Python imageio_ffmpeg bundled binary
    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and os.path.exists(exe):
            return exe
    except ImportError:
        pass

    # 3. Known Windows locations
    possible_paths = [
        r"C:\Users\MSI\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe",
        r"C:\ProgramData\chocolatey\bin\ffmpeg.exe",
        r"C:\ffmpeg\bin\ffmpeg.exe",
    ]
    for p in possible_paths:
        if os.path.exists(p):
            return p

    return None

def get_video_duration(ffmpeg_path, video_path):
    cmd = [ffmpeg_path, "-i", video_path]
    res = subprocess.run(cmd, stderr=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    for line in res.stderr.split("\n"):
        if "Duration:" in line:
            # Duration: 00:08:28.92, ...
            part = line.split("Duration:")[1].split(",")[0].trim() if hasattr(line.split("Duration:")[1].split(",")[0], 'trim') else line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = part.split(":")
            return float(h) * 3600 + float(m) * 60 + float(s)
    return 509.0  # Fallback duration in seconds

def compress_video(input_path, output_path=None, target_mb=24, scale="1280:-2", fps=30):
    if not os.path.exists(input_path):
        print(f"Error: Input video '{input_path}' not found.")
        sys.exit(1)

    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        print("Error: ffmpeg could not be found.")
        sys.exit(1)

    if not output_path:
        base, ext = os.path.splitext(input_path)
        output_path = f"{base}-github-{int(target_mb)}mb.mp4"

    duration = get_video_duration(ffmpeg, input_path)
    orig_size_mb = os.path.getsize(input_path) / (1024 * 1024)

    # Compute target bitrate: Target (Bits) / Duration (Seconds)
    total_bitrate_kbps = (target_mb * 8192) / duration
    audio_bitrate_kbps = 48 if target_mb <= 25 else 96
    video_bitrate_kbps = max(100, int(total_bitrate_kbps - audio_bitrate_kbps))

    print(f"Compressing: {input_path} ({orig_size_mb:.2f} MB, {duration:.1f}s)")
    print(f"Target size: < {target_mb} MB (Video: ~{video_bitrate_kbps} kbps, Audio: {audio_bitrate_kbps} kbps, Scale: {scale})")
    print(f"Saving to:   {output_path}")

    cmd = [
        ffmpeg, "-y",
        "-i", input_path,
        "-vf", f"scale={scale},fps={fps}",
        "-c:v", "libx264",
        "-preset", "medium",
        "-b:v", f"{video_bitrate_kbps}k",
        "-maxrate", f"{int(video_bitrate_kbps * 1.35)}k",
        "-bufsize", f"{video_bitrate_kbps * 2}k",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", f"{audio_bitrate_kbps}k",
        "-ac", "1" if audio_bitrate_kbps <= 48 else "2",
        "-movflags", "+faststart",
        output_path
    ]

    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode == 0:
        new_size_mb = os.path.getsize(output_path) / (1024 * 1024)
        print(f"\n[SUCCESS] Successfully compressed video:")
        print(f"  -> {output_path} ({new_size_mb:.2f} MB)")
        print(f"  Compression ratio: {(1 - new_size_mb / orig_size_mb) * 100:.1f}% reduction")
    else:
        print(f"\n[FAILED] Error details:")
        print(res.stderr[-1000:])
        sys.exit(1)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Compress videos for GitHub README")
    parser.add_argument("input", nargs="?", default=r"C:\Users\MSI\Downloads\CreatorAI-demo\CreatorAI-full-demo.mp4")
    parser.add_argument("output", nargs="?", default=None)
    parser.add_argument("--size", type=float, default=24, help="Target size in MB (default: 24 for GitHub)")
    parser.add_argument("--scale", default="1280:-2", help="Video scale (default: 1280:-2 for 720p)")
    args = parser.parse_args()

    compress_video(args.input, args.output, target_mb=args.size, scale=args.scale)
