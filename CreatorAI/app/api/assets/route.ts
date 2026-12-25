import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import Asset from '@/lib/models/Asset';
import AssetFolder from '@/lib/models/AssetFolder';
import { ASSET_ROOT } from '@/lib/asset-storage';
import { isCloudinaryConfigured, uploadImageToCloudinary } from '@/lib/cloudinary';

const TYPES: Record<string, { kind: string; extension: string }> = {
  'image/png': { kind: 'image', extension: 'png' },
  'image/jpeg': { kind: 'image', extension: 'jpg' },
  'image/webp': { kind: 'image', extension: 'webp' },
  'video/mp4': { kind: 'video', extension: 'mp4' },
  'video/webm': { kind: 'video', extension: 'webm' },
  'audio/mpeg': { kind: 'audio', extension: 'mp3' },
  'audio/wav': { kind: 'audio', extension: 'wav' },
};
const MAX_BYTES = 100 * 1024 * 1024;

async function currentUser() {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id;
}

export async function GET(request: NextRequest) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get('kind');
  const folderId = searchParams.get('folderId');
  await connectDB();
  const folderQuery = folderId === 'root'
    ? { folderId: { $in: [null] } }
    : folderId && /^[a-f\d]{24}$/i.test(folderId)
      ? { folderId }
      : {};
  const query = { userId, ...folderQuery, ...(kind && ['image', 'video', 'audio'].includes(kind) ? { kind } : {}) };
  const assets = await Asset.find(query).sort({ createdAt: -1 }).lean();
  return NextResponse.json({ success: true, assets: assets.map((asset) => ({
    id: String(asset._id), name: asset.name, kind: asset.kind,
    mimeType: asset.mimeType, size: asset.size, createdAt: asset.createdAt,
    url: asset.url || `/api/assets/${asset._id}`, folderId: asset.folderId ? String(asset.folderId) : null,
  })) });
}

export async function POST(request: NextRequest) {
  const userId = await currentUser();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const form = await request.formData();
  const file = form.get('file');
  const requestedFolderId = form.get('folderId');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file is required' }, { status: 400 });
  const type = TYPES[file.type];
  if (!type || !file.size || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Use a PNG, JPEG, WebP, MP4, WebM, MP3 or WAV file up to 100 MB' }, { status: 400 });
  }
  await connectDB();
  let folderId: string | null = null;
  if (typeof requestedFolderId === 'string' && requestedFolderId && requestedFolderId !== 'root') {
    if (!/^[a-f\d]{24}$/i.test(requestedFolderId)) return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
    const folder = await AssetFolder.exists({ _id: requestedFolderId, userId });
    if (!folder) return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
    folderId = requestedFolderId;
  }
  const fileName = `${randomUUID()}.${type.extension}`;
  const data = Buffer.from(await file.arrayBuffer());
  const storedImage = type.kind === 'image'
    ? await (async () => {
      if (!isCloudinaryConfigured()) throw new Error('Cloudinary image storage is not configured');
      return uploadImageToCloudinary(data, `creatorai/${userId}/assets`);
    })()
    : null;
  if (!storedImage) {
    await mkdir(path.join(ASSET_ROOT, userId), { recursive: true });
    await writeFile(path.join(ASSET_ROOT, userId, fileName), data);
  }
  const asset = await Asset.create({
    userId, name: file.name.slice(0, 255), kind: type.kind,
    mimeType: file.type, fileName, size: file.size, folderId,
    storage: storedImage ? 'cloudinary' : 'local', url: storedImage?.secure_url || null, publicId: storedImage?.public_id || null,
  });
  return NextResponse.json({ success: true, asset: {
    id: String(asset._id), name: asset.name, kind: asset.kind,
    mimeType: asset.mimeType, size: asset.size, url: asset.url || `/api/assets/${asset._id}`, folderId: asset.folderId ? String(asset.folderId) : null,
  } });
}
