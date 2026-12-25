/**
 * POST /api/creatorai/upload-image
 *
 * Uploads a creator's own image (PNG, JPEG or WebP, max 10 MB) for use in the Photo and Video Studios.
 * Body: multipart form with a `file` field. Returns: { imageUrl }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { authOptions } from '@/lib/auth-options';

const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 });
    }
    const extension = EXTENSIONS[file.type];
    if (!extension) {
      return NextResponse.json({ error: 'Only PNG, JPEG and WebP images are supported' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Images must be 10 MB or smaller' }, { status: 400 });
    }

    const imagesDir = path.join(process.cwd(), 'public', 'generated-images');
    await mkdir(imagesDir, { recursive: true });
    const fileName = `upload_${Date.now()}_${randomUUID().slice(0, 8)}.${extension}`;
    await writeFile(path.join(imagesDir, fileName), Buffer.from(await file.arrayBuffer()));

    return NextResponse.json({ success: true, imageUrl: `/generated-images/${fileName}` });
  } catch (error) {
    console.error('Image upload error:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}
