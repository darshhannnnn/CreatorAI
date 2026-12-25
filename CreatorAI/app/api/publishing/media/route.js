import { v2 as cloudinary } from 'cloudinary';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import { loadOwnedImage } from '@/lib/asset-storage';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const configured = () => Boolean(
  process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
);

const upload = (buffer, folder) => new Promise((resolve, reject) => {
  cloudinary.uploader.upload_stream(
    { folder, resource_type: 'image' },
    (error, result) => (error ? reject(error) : resolve(result))
  ).end(buffer);
});

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  if (!configured()) return NextResponse.json({ error: 'Image publishing is not configured on this server' }, { status: 503 });

  const form = await request.formData();
  const file = form.get('file');
  const assetUrl = form.get('assetUrl');
  const selectedAsset = typeof assetUrl === 'string' ? await loadOwnedImage(assetUrl, session.user.id) : null;
  if (!(file instanceof File) && !selectedAsset) return NextResponse.json({ error: 'Choose an image to upload' }, { status: 400 });
  const image = selectedAsset || { data: Buffer.from(await file.arrayBuffer()), mimeType: file.type };
  if (!ACCEPTED_TYPES.has(image.mimeType)) return NextResponse.json({ error: 'Use a JPG, PNG, or WebP image' }, { status: 400 });
  if (image.data.length > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'Images must be 10 MB or smaller' }, { status: 400 });

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });

  try {
    const result = await upload(image.data, `creatorai/${session.user.id}/publishing`);
    return NextResponse.json({ data: { url: result.secure_url, publicId: result.public_id, type: 'image' } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Image upload failed' }, { status: 502 });
  }
}
