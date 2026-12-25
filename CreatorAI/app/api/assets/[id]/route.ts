import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { createReadStream } from 'node:fs';
import { stat, unlink } from 'node:fs/promises';
import { Readable } from 'node:stream';
import path from 'node:path';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import Asset from '@/lib/models/Asset';
import AssetFolder from '@/lib/models/AssetFolder';
import { ASSET_ROOT } from '@/lib/asset-storage';
import { deleteImageFromCloudinary } from '@/lib/cloudinary';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await connectDB();
  const asset = await Asset.findOne({ _id: id, userId }).lean();
  if (!asset || !/^[0-9a-f-]+\.(png|jpg|webp|mp4|webm|mp3|wav)$/i.test(asset.fileName)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (asset.storage === 'cloudinary' && asset.url) return NextResponse.redirect(asset.url);
  const filePath = path.join(ASSET_ROOT, userId, asset.fileName);
  let size: number;
  try { size = (await stat(filePath)).size; } catch { return NextResponse.json({ error: 'Not found' }, { status: 404 }); }
  const range = request.headers.get('range');
  const match = range && /^bytes=(\d+)-(\d*)$/.exec(range);
  let start = 0;
  let end = size - 1;
  if (match) {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const stream = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream;
  return new NextResponse(stream, {
    status: match ? 206 : 200,
    headers: {
      'Content-Type': asset.mimeType,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      ...(match ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
    },
  });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const updates: { name?: string; folderId?: string | null } = {};
  if (Object.prototype.hasOwnProperty.call(body, 'name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 255) return NextResponse.json({ error: 'File names must be between 1 and 255 characters' }, { status: 400 });
    updates.name = name;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'folderId')) {
    const requestedFolderId = typeof body.folderId === 'string' ? body.folderId : null;
    if (requestedFolderId && requestedFolderId !== 'root') {
      if (!/^[0-9a-f]{24}$/i.test(requestedFolderId)) return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
      await connectDB();
      const folder = await AssetFolder.exists({ _id: requestedFolderId, userId });
      if (!folder) return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
      updates.folderId = requestedFolderId;
    } else {
      updates.folderId = null;
    }
  }
  if (!Object.keys(updates).length) return NextResponse.json({ error: 'No changes provided' }, { status: 400 });
  await connectDB();
  const asset = await Asset.findOneAndUpdate({ _id: id, userId }, updates, { new: true }).lean();
  if (!asset) return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  return NextResponse.json({ success: true, asset: {
    id: String(asset._id), name: asset.name, kind: asset.kind, mimeType: asset.mimeType,
    size: asset.size, createdAt: asset.createdAt, url: asset.url || `/api/assets/${asset._id}`,
    folderId: asset.folderId ? String(asset.folderId) : null,
  } });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/i.test(id)) return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  await connectDB();
  const asset = await Asset.findOne({ _id: id, userId }).lean();
  if (!asset) return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  try {
    if (asset.storage === 'cloudinary' && asset.publicId) {
      await deleteImageFromCloudinary(asset.publicId);
    } else {
      await unlink(path.join(ASSET_ROOT, userId, asset.fileName)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    await Asset.deleteOne({ _id: id, userId });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Asset deletion failed:', error);
    return NextResponse.json({ error: 'Could not delete this asset' }, { status: 502 });
  }
}
