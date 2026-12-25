import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

let cachedFfmpegPath: string | null | undefined = undefined;

/**
 * Discovers the ffmpeg executable on the system across environments:
 * 1. FFMPEG_PATH environment variable
 * 2. System PATH (via where.exe or which)
 * 3. Python imageio_ffmpeg installed binary
 * 4. Standard platform directories
 */
export function getFfmpegPath(): string | null {
  if (cachedFfmpegPath !== undefined) {
    return cachedFfmpegPath;
  }

  // 1. Explicit environment variable
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    cachedFfmpegPath = process.env.FFMPEG_PATH;
    return cachedFfmpegPath;
  }

  // 2. System PATH
  try {
    const whichCmd = process.platform === 'win32' ? 'where.exe ffmpeg' : 'which ffmpeg';
    const out = execSync(whichCmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const firstLine = out.split(/\r?\n/)[0]?.trim();
    if (firstLine && fs.existsSync(firstLine)) {
      cachedFfmpegPath = firstLine;
      return cachedFfmpegPath;
    }
  } catch {
    // Not found in PATH
  }

  // 3. Platform specific locations
  if (process.platform === 'win32') {
    const appData = process.env.LOCALAPPDATA || '';
    const userProfile = process.env.USERPROFILE || '';
    const candidates: string[] = [
      // Python imageio_ffmpeg binary locations
      path.join(appData, 'Python', 'pythoncore-3.14-64', 'Lib', 'site-packages', 'imageio_ffmpeg', 'binaries', 'ffmpeg-win-x86_64-v7.1.exe'),
      path.join(userProfile, 'AppData', 'Local', 'Python', 'pythoncore-3.14-64', 'Lib', 'site-packages', 'imageio_ffmpeg', 'binaries', 'ffmpeg-win-x86_64-v7.1.exe'),
      'C:\\ffmpeg\\bin\\ffmpeg.exe',
      'C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe',
    ];

    // Also search for any ffmpeg-win-*.exe in Python directory if exact version differs
    try {
      const pythonBase = path.join(appData, 'Python');
      if (fs.existsSync(pythonBase)) {
        const pyDirs = fs.readdirSync(pythonBase);
        for (const pyDir of pyDirs) {
          const binDir = path.join(pythonBase, pyDir, 'Lib', 'site-packages', 'imageio_ffmpeg', 'binaries');
          if (fs.existsSync(binDir)) {
            const bins = fs.readdirSync(binDir);
            for (const b of bins) {
              if (b.startsWith('ffmpeg') && b.endsWith('.exe')) {
                candidates.unshift(path.join(binDir, b));
              }
            }
          }
        }
      }
    } catch {
      // Ignore scan errors
    }

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        cachedFfmpegPath = c;
        return cachedFfmpegPath;
      }
    }
  } else {
    // Linux / macOS standard paths
    const unixCandidates = [
      '/usr/bin/ffmpeg',
      '/usr/local/bin/ffmpeg',
      '/opt/homebrew/bin/ffmpeg',
    ];
    for (const c of unixCandidates) {
      if (fs.existsSync(c)) {
        cachedFfmpegPath = c;
        return cachedFfmpegPath;
      }
    }
  }

  cachedFfmpegPath = null;
  return null;
}

/**
 * Extracts a representative JPEG frame buffer from a video file using ffmpeg.
 * Returns null if ffmpeg is unavailable or extraction fails.
 */
export async function extractFrameFromVideoFile(
  videoPath: string,
  options: { timeSec?: number } = {}
): Promise<Buffer | null> {
  const ffmpeg = getFfmpegPath();
  if (!ffmpeg || !fs.existsSync(videoPath)) {
    return null;
  }

  const timeSec = options.timeSec ?? 1.5;
  const seekStr = typeof timeSec === 'number' && timeSec >= 0 ? timeSec.toFixed(2) : '1.0';

  try {
    // Run ffmpeg with pipe:1 to get the image buffer directly in memory
    const stdout = execSync(
      `"${ffmpeg}" -y -ss ${seekStr} -i "${videoPath}" -vframes 1 -q:v 2 -f image2 pipe:1`,
      {
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 15 * 1024 * 1024, // 15MB buffer limit
      }
    );

    if (stdout && stdout.length > 0) {
      return Buffer.from(stdout);
    }
  } catch (error) {
    console.warn(`[ffmpeg] Frame extraction failed:`, (error as Error)?.message?.slice(0, 150));
  }

  return null;
}
