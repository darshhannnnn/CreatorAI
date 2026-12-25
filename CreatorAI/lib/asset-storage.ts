import path from 'node:path';
import { readFile } from 'node:fs/promises';
import connectDB from '@/lib/mongodb';
import Asset from '@/lib/models/Asset';
import { extractFrameFromVideoFile } from '@/lib/ffmpeg';

export const ASSET_ROOT = path.join(process.cwd(), 'data', 'assets');

export async function loadOwnedImage(url: string, userId: string) {
  const match = /^\/api\/assets\/([0-9a-f]{24})$/i.exec(url);
  await connectDB();
  const asset = await Asset.findOne(match
    ? { _id: match[1], userId, kind: 'image' }
    : { userId, kind: 'image', url }
  ).lean();
  if (!asset || !/^[0-9a-f-]+\.(png|jpg|webp)$/i.test(asset.fileName)) return null;
  if (asset.storage === 'cloudinary' && asset.url) {
    const response = await fetch(asset.url);
    if (!response.ok) throw new Error('Could not load the selected Cloudinary image');
    return { data: Buffer.from(await response.arrayBuffer()), mimeType: asset.mimeType };
  }
  const data = await readFile(path.join(ASSET_ROOT, String(userId), asset.fileName));
  return { data, mimeType: asset.mimeType };
}

/**
 * Loads an owned asset as an image. If the asset is a video, extracts
 * a representative frame using ffmpeg for visual/character continuity.
 */
export async function loadOwnedImageOrVideoFrame(url: string, userId: string) {
  const match = /^\/api\/assets\/([0-9a-f]{24})$/i.exec(url);
  if (!match) return null;
  await connectDB();
  const asset = await Asset.findOne({ _id: match[1], userId }).lean();
  if (!asset) return null;

  // 1. Direct image asset
  if (asset.kind === 'image' && /^[0-9a-f-]+\.(png|jpg|webp)$/i.test(asset.fileName)) {
    const data = await readFile(path.join(ASSET_ROOT, String(userId), asset.fileName));
    return { data, mimeType: asset.mimeType || 'image/jpeg' };
  }

  // 2. Video asset: extract representative frame for continuity
  if (asset.kind === 'video' && /^[0-9a-f-]+\.(mp4|webm)$/i.test(asset.fileName)) {
    const videoPath = path.join(ASSET_ROOT, String(userId), asset.fileName);
    const frameBuffer = await extractFrameFromVideoFile(videoPath, { timeSec: 1.5 });
    if (frameBuffer) {
      return { data: frameBuffer, mimeType: 'image/jpeg' };
    }
  }

  return null;
}
