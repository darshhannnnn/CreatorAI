#!/usr/bin/env python3
"""
Stitches segmented demo video clips into a single video file.
Clips are sorted by their leading series numbers (e.g., 01-, 02-, ...).
Uses ffmpeg stream copy (-c copy) for ultrafast, lossless concatenation.
"""

import os
import sys
import re
import shutil
import subprocess

def find_ffmpeg():
    # 1. Check system PATH
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        return ffmpeg

    # 2. Check imageio_ffmpeg if installed in python
    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and os.path.exists(exe):
            return exe
    except ImportError:
        pass

    # 3. Known common Windows paths
    possible_paths = [
        r"C:\Users\MSI\AppData\Local\Python\pythoncore-3.14-64\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v7.1.exe",
        r"C:\ProgramData\chocolatey\bin\ffmpeg.exe",
        r"C:\ffmpeg\bin\ffmpeg.exe",
    ]
    for p in possible_paths:
        if os.path.exists(p):
            return p

    return None

def natural_series_sort_key(filename):
    """Sort filenames based on leading integers (e.g. 01-landing.mp4 -> 1)."""
    match = re.match(r"^(\d+)", filename)
    if match:
        return (0, int(match.group(1)), filename.lower())
    # Fallback to embedded numbers or alphabetical
    parts = re.split(r"(\d+)", filename)
    return (1, [int(p) if p.isdigit() else p.lower() for p in parts])

def stitch_videos(input_dir, output_file=None):
    if not os.path.isdir(input_dir):
        print(f"Error: Directory '{input_dir}' does not exist.")
        sys.exit(1)

    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        print("Error: ffmpeg executable could not be found.")
        print("Please install ffmpeg or run 'pip install imageio-ffmpeg'.")
        sys.exit(1)

    # Valid video extensions
    video_exts = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".ts"}
    files = [
        f for f in os.listdir(input_dir)
        if os.path.splitext(f)[1].lower() in video_exts
    ]

    if not files:
        print(f"No video files found in '{input_dir}'.")
        sys.exit(1)

    files.sort(key=natural_series_sort_key)

    print(f"Found {len(files)} video clips in '{input_dir}':")
    for idx, f in enumerate(files, 1):
        print(f"  {idx:2d}. {f}")

    if not output_file:
        parent_dir = os.path.dirname(os.path.abspath(input_dir.rstrip("/\\")))
        output_file = os.path.join(parent_dir, "CreatorAI-full-demo.mp4")

    os.makedirs(os.path.dirname(os.path.abspath(output_file)), exist_ok=True)

    concat_list_path = os.path.join(input_dir, "_concat_file_list.txt")

    try:
        # Write concat demuxer manifest
        with open(concat_list_path, "w", encoding="utf-8") as f:
            for fname in files:
                abs_path = os.path.abspath(os.path.join(input_dir, fname)).replace("\\", "/")
                # FFmpeg concat format requires single-quote escaping: ' -> '\'
                safe_path = abs_path.replace("'", "'\\''")
                f.write(f"file '{safe_path}'\n")

        print(f"\nConcat list written to: {concat_list_path}")
        print(f"Target output file:     {output_file}")
        print("\nStitching with lossless stream copy (-c copy)...")

        cmd = [
            ffmpeg,
            "-y",
            "-f", "concat",
            "-safe", "0",
            "-i", concat_list_path,
            "-c", "copy",
            "-movflags", "+faststart",
            output_file
        ]

        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

        if result.returncode == 0:
            size_mb = os.path.getsize(output_file) / (1024 * 1024)
            print(f"\n[SUCCESS] Successfully stitched {len(files)} clips into:")
            print(f"  -> {output_file} ({size_mb:.2f} MB)")
        else:
            print("\nStream copy failed or warning encountered. Error output:")
            print(result.stderr[-1200:])
            print("\nAttempting fallback re-encode concat...")
            cmd_reencode = [
                ffmpeg,
                "-y",
                "-f", "concat",
                "-safe", "0",
                "-i", concat_list_path,
                "-c:v", "libx264",
                "-preset", "fast",
                "-crf", "18",
                "-c:a", "aac",
                "-b:a", "192k",
                "-movflags", "+faststart",
                output_file
            ]
            res_fallback = subprocess.run(cmd_reencode, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            if res_fallback.returncode == 0:
                size_mb = os.path.getsize(output_file) / (1024 * 1024)
                print(f"\n[SUCCESS] Successfully re-encoded and stitched {len(files)} clips into:")
                print(f"  -> {output_file} ({size_mb:.2f} MB)")
            else:
                print(f"\n[FAILED] Error details:")
                print(res_fallback.stderr[-1500:])
                sys.exit(1)

    finally:
        # Clean up temporary concat list
        if os.path.exists(concat_list_path):
            try:
                os.remove(concat_list_path)
            except OSError:
                pass

if __name__ == "__main__":
    input_directory = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\MSI\Downloads\CreatorAI-demo\parts"
    output_filepath = sys.argv[2] if len(sys.argv) > 2 else None
    stitch_videos(input_directory, output_filepath)
