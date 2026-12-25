/**
 * POST /api/creatorai/generate-image
 *
 * Generates or edits images (thumbnails, scene images, stills) with Gemini image models.
 * Body:
 *   prompt: string                     what to create, or the edit instruction when sourceImageUrl is set
 *   aspectRatio?: '16:9' | '9:16' | '1:1' | ...
 *   style?: style id from lib/media-styles.ts; customStyle?: string (for style "custom")
 *   quality?: 'standard' | 'pro'
 *   count?: 1-3                        number of variants
 *   sourceImageUrl?: '/generated-images/<file>'  edit this image instead of generating from scratch
 *   workflowId?: string                used in file names
 * Returns: { images: [{ imageUrl, model, mimeType }] }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { authOptions } from '@/lib/auth-options';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { isVertexEnabled } from '@/lib/genai-client';
import { isSafetyBlockedError } from '@/lib/safety';
import { applyStyle } from '@/lib/media-styles';
import { generateImage, IMAGE_ASPECT_RATIOS, type ImageAspectRatio } from '@/lib/image-generation';
import { loadOwnedImage } from '@/lib/asset-storage';
import { isCloudinaryConfigured, uploadImageToCloudinary } from '@/lib/cloudinary';
import connectDB from '@/lib/mongodb';
import Asset from '@/lib/models/Asset';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';

const IMAGES_DIR = path.join(process.cwd(), 'public', 'generated-images');
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MIME_BY_EXTENSION: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/** Load a previously generated or uploaded image. Only files inside public/generated-images are allowed. */
async function loadSourceImage(imageUrl: string) {
  const match = /^\/generated-images\/([A-Za-z0-9_.-]+\.(png|jpe?g|webp))$/i.exec(imageUrl);
  if (!match) throw new Error('sourceImageUrl must point to an image in /generated-images');
  const data = await readFile(path.join(IMAGES_DIR, match[1]));
  return { data, mimeType: MIME_BY_EXTENSION[match[2].toLowerCase()] };
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const {
      prompt,
      aspectRatio = '16:9',
      style,
      customStyle,
      quality = 'standard',
      count = 1,
      sourceImageUrl,
      workflowId,
    } = await request.json();

    if (typeof prompt !== 'string' || !prompt.trim()) {
      return NextResponse.json({ error: 'prompt is required' }, { status: 400 });
    }
    if (prompt.length > 4000) {
      return NextResponse.json({ error: 'Prompt is too long' }, { status: 400 });
    }
    const userId = (session.user as { id: string }).id;
    if (workflowId) {
      await connectDB();
      if (!(await ScriptWorkflow.exists({ _id: workflowId, userId }))) {
        return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
      }
    }
    if (!IMAGE_ASPECT_RATIOS.includes(aspectRatio)) {
      return NextResponse.json({ error: `aspectRatio must be one of ${IMAGE_ASPECT_RATIOS.join(', ')}` }, { status: 400 });
    }
    const variants = Math.min(3, Math.max(1, Number(count) || 1));
    const sourceImage = sourceImageUrl
      ? (await loadOwnedImage(sourceImageUrl, userId)) || await loadSourceImage(sourceImageUrl)
      : undefined;
    const finalPrompt = sourceImage
      ? `Edit this image: ${prompt.trim().slice(0, 2000)}. Keep everything else unchanged.`
      : applyStyle(prompt.slice(0, 4000), style, customStyle);

    const apiKey = isVertexEnabled() ? null : await getUserGeminiKey(session);
    const results = await Promise.allSettled(
      Array.from({ length: variants }, () => generateImage({
        prompt: finalPrompt,
        aspectRatio: aspectRatio as ImageAspectRatio,
        quality: quality === 'pro' ? 'pro' : 'standard',
        sourceImage,
        apiKey,
      }))
    );

    const blocked = results.find((r) => r.status === 'rejected' && isSafetyBlockedError(r.reason));
    const generated = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    if (!generated.length) {
      if (blocked && blocked.status === 'rejected') {
        return NextResponse.json({ success: false, status: 'blocked_by_safety', error: (blocked.reason as Error).message }, { status: 422 });
      }
      throw (results[0] as PromiseRejectedResult).reason;
    }

    if (!isCloudinaryConfigured()) return NextResponse.json({ success: false, error: 'Cloudinary image storage is not configured' }, { status: 503 });
    await connectDB();
    const images = await Promise.all(generated.map(async (image) => {
      const fileName = `${randomUUID()}.${EXTENSIONS[image.mimeType] || 'png'}`;
      const uploaded = await uploadImageToCloudinary(image.data, `creatorai/${userId}/assets`);
      const asset = await Asset.create({ userId, name: `AI image ${new Date().toLocaleDateString('en-US')}`,
        kind: 'image', mimeType: image.mimeType, fileName, size: image.data.length,
        storage: 'cloudinary', url: uploaded.secure_url, publicId: uploaded.public_id });
      return { imageUrl: asset.url, model: image.model, mimeType: image.mimeType };
    }));

    return NextResponse.json({
      success: true,
      images,
      // Kept for callers that expect a single image
      imageUrl: images[0].imageUrl,
      model: images[0].model,
    });
  } catch (error) {
    if (isSafetyBlockedError(error)) {
      return NextResponse.json({ success: false, status: 'blocked_by_safety', error: error.message }, { status: 422 });
    }
    console.error('Image generation error:', error);
    const message = error instanceof Error ? error.message : 'Image generation failed';
    const status = /quota|RESOURCE_EXHAUSTED|429/i.test(message) ? 429 : 500;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
