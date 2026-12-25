import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { getGenAIClient, isVertexEnabled } from '@/lib/genai-client';
import { VIDEO_MODELS } from '@/lib/model-config';
import { VIDEO_PERSON_GENERATION, assertVideoResponseAllowed, toSafetyError } from '@/lib/safety';
import { writeFile, mkdir, readFile } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'node:crypto';
import dbConnect from '@/lib/mongodb';
import GeneratedVideo from '@/lib/models/GeneratedVideo';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import Asset from '@/lib/models/Asset';
import { ASSET_ROOT, loadOwnedImage, loadOwnedImageOrVideoFrame } from '@/lib/asset-storage';
import { extractFrameFromVideoFile } from '@/lib/ffmpeg';
import { cleanVideoPrompt, VIDEO_NO_TEXT_NEGATIVE_PROMPT } from '@/lib/video-prompt';

// In-memory store for video operations (use Redis in production)
const videoOperations = new Map();

// Rate limiting: track last video generation per user
const userLastGeneration = new Map();
const MIN_SECONDS_BETWEEN_VIDEOS = 30; // Minimum 30 seconds between video requests

// Memory cleanup constants
const OPERATION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // Run cleanup at most every 5 minutes
let lastCleanupTime = 0;

/**
 * Cleanup expired video operations to prevent memory leaks.
 * Called on-demand at the start of each request (serverless-safe, no setInterval).
 */
function cleanupExpiredOperations() {
  const now = Date.now();

  // Only run cleanup if enough time has passed since last cleanup
  if (now - lastCleanupTime < CLEANUP_INTERVAL_MS) return;
  lastCleanupTime = now;

  let cleanedCount = 0;

  for (const [key, value] of videoOperations.entries()) {
    if (value.timestamp && (now - value.timestamp) > OPERATION_TTL_MS) {
      videoOperations.delete(key);
      cleanedCount++;
    }
  }

  // Also cleanup old rate limit entries (older than 24 hours)
  const dayAgo = now - (24 * 60 * 60 * 1000);
  for (const [key, value] of userLastGeneration.entries()) {
    if (value < dayAgo) {
      userLastGeneration.delete(key);
    }
  }

  if (cleanedCount > 0) {
    console.log(`[VideoOps] Cleaned up ${cleanedCount} expired operations`);
  }
}

/**
 * Generate a clean file name for videos
 * Format: {projectName}_{sceneName}_{timestamp}.mp4
 */
function generateVideoFileName(options = {}) {
  const {
    projectName = 'draft',
    sceneName = 'scene',
    promptIndex = 0,
    timestamp = Date.now()
  } = options;

  // Clean and sanitize names
  const cleanProject = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .substring(0, 30);

  const cleanScene = sceneName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .substring(0, 30);

  return `${cleanProject}_${cleanScene}_${promptIndex}_${timestamp}.mp4`;
}

/**
 * Video Generation API using Google Veo 3.1
 * Based on veo-streamlit/app.py implementation
 *
 * PURPOSE: Visual ideation tool for writers to:
 * - Preview scene atmosphere and mood
 * - Visualize emotional beats
 * - See relationship dynamics and tone
 *
 * Uses: @google/genai with veo-3.1-generate-preview model
 */
export async function POST(request) {
  // Run on-demand cleanup (serverless-safe replacement for setInterval)
  cleanupExpiredOperations();

  // Store request data early to avoid "unusable" error in catch block
  let requestData = {};

  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Rate limiting check - prevent hammering the API
    const userId = session.user.id;
    const lastGen = userLastGeneration.get(userId);
    const now = Date.now();

    if (lastGen) {
      const secondsSinceLastGen = (now - lastGen) / 1000;
      if (secondsSinceLastGen < MIN_SECONDS_BETWEEN_VIDEOS) {
        const waitTime = Math.ceil(MIN_SECONDS_BETWEEN_VIDEOS - secondsSinceLastGen);
        return NextResponse.json({
          success: false,
          error: `Please wait ${waitTime} seconds before generating another video. This prevents API quota issues.`,
          status: 'rate_limited',
          retryAfter: waitTime,
          tip: 'Veo has strict rate limits. Space out your video generations.'
        }, { status: 429 });
      }
    }

    // Parse request body ONCE and store it
    requestData = await request.json();

    const {
      prompt,
      aspectRatio = '16:9',
      resolution = '720p',
      duration = 5,
      negativePrompt = '',
      // New fields for proper naming and DB storage
      workflowId,
      agentType = 'cinematic-teaser',
      agentId,
      promptIndex = 0,
      promptKey,
      sceneName,
      sceneDetails,
      projectName,
      draftName,
      imageUrl,
      characterBible,
    } = requestData;

    if (!prompt) {
      return NextResponse.json(
        { error: 'Video prompt is required' },
        { status: 400 }
      );
    }

    // Sanitize prompt to eliminate on-screen text instructions and prevent text hallucination
    const cleanPrompt = cleanVideoPrompt(
      `${prompt}${typeof characterBible === 'string' && characterBible.trim() ? `\nCharacter continuity for every scene: ${characterBible.slice(0, 1500)}` : ''}`
    );

    let startingImage;
    if (imageUrl) {
      if (typeof imageUrl === 'string' && imageUrl.startsWith('data:image/')) {
        const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i.exec(imageUrl);
        if (match) {
          const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
          startingImage = { imageBytes: match[2], mimeType };
        }
      } else {
        let source = await loadOwnedImageOrVideoFrame(imageUrl, session.user.id);
        if (!source) {
          const match = /^\/generated-images\/([A-Za-z0-9_.-]+\.(?:png|jpe?g|webp))$/i.exec(imageUrl);
          if (!match) return NextResponse.json({ error: 'Invalid starting image' }, { status: 400 });
          const ext = path.extname(match[1]).toLowerCase();
          const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
          source = { data: await readFile(path.join(process.cwd(), 'public', 'generated-images', match[1])), mimeType };
        }
        startingImage = { imageBytes: source.data.toString('base64'), mimeType: source.mimeType };
      }
    }

    if (!workflowId || !/^[a-f\d]{24}$/i.test(workflowId)) {
      return NextResponse.json({ error: 'Valid workflowId is required' }, { status: 400 });
    }
    await dbConnect();
    if (!(await ScriptWorkflow.exists({ _id: workflowId, userId }))) {
      return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
    }

    // Image-to-video accepts only 4, 6, or 8 seconds. Do the normalization here
    // so a scene's editable timeline length can remain independent of Veo limits.
    const requestedDuration = Math.min(8, Math.max(4, parseInt(duration) || 5));
    const validDuration = startingImage
      ? [4, 6, 8].reduce((closest, candidate) => (
        Math.abs(candidate - requestedDuration) <= Math.abs(closest - requestedDuration) ? candidate : closest
      ), 4)
      : requestedDuration;

    console.log('🎬 Starting Veo 3.1 video generation...');
    console.log('Prompt (sanitized for no visual text):', cleanPrompt.substring(0, 100) + '...');
    console.log('Config:', { aspectRatio, resolution, duration: validDuration });
    console.log('Project:', { workflowId, projectName, sceneName, promptIndex });

    // Vertex AI uses Application Default Credentials; the Gemini API needs a key
    const apiKey = isVertexEnabled() ? null : await getUserGeminiKey(session);
    if (!isVertexEnabled() && !apiKey) {
      return NextResponse.json(
        { error: 'No Gemini API key available. Please add your API key in Settings.' },
        { status: 400 }
      );
    }

    const client = getGenAIClient({ apiKey, media: true });

    // Gen AI SDK config fields are camelCase
    const configParams = {
      aspectRatio,
      resolution,
      numberOfVideos: 1,
      // Guardrail: adults only, never children
      personGeneration: VIDEO_PERSON_GENERATION,
    };
    // Vertex AI renders Veo 3.x clips silently unless audio is requested.
    if (isVertexEnabled()) configParams.generateAudio = true;

    // Only 720p supports variable duration; 1080p/4k render 8s
    if (resolution === '720p') {
      configParams.durationSeconds = validDuration;
    } else if ((resolution === '1080p' || resolution === '4k') && validDuration === 8) {
      configParams.durationSeconds = 8;
    }

    // Explicitly forbid on-screen text/typography/watermarks to prevent video text hallucinations
    configParams.negativePrompt = negativePrompt
      ? `${negativePrompt}, ${VIDEO_NO_TEXT_NEGATIVE_PROMPT}`
      : VIDEO_NO_TEXT_NEGATIVE_PROMPT;

    console.log('📤 Sending request to Veo API...', { backend: isVertexEnabled() ? 'vertex' : 'gemini-api', config: configParams });

    // Veo models in order of preference (see lib/model-config.ts)
    const veoModels = VIDEO_MODELS;

    let operation = null;
    let lastError = null;
    let usedModel = null;

    for (const model of veoModels) {
      try {
        console.log(`🎬 Trying model: ${model}`);
        operation = await client.models.generateVideos({
          model: model,
          prompt: cleanPrompt,
          ...(startingImage ? { image: startingImage } : {}),
          config: configParams,
        });
        usedModel = model;
        console.log(`✅ Success with model: ${model}`);
        break;
      } catch (modelError) {
        console.log(`❌ Model ${model} failed:`, modelError.message);
        lastError = modelError;
        // A prompt rejected by the safety filters is final; do not try other models
        if (toSafetyError(modelError)) break;
        // If quota exceeded, wait a bit before trying next model
        if (modelError.message?.includes('quota') || modelError.message?.includes('429')) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        continue;
      }
    }

    if (!operation) {
      throw lastError || new Error('All Veo models failed');
    }

    // Store operation for polling
    const operationId = operation.name || `veo_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Debug: log the operation structure to understand the JS SDK response
    console.log('📋 Operation response structure:', JSON.stringify(operation, null, 2));
    console.log('📋 Operation name:', operation.name);
    console.log('📋 Operation keys:', Object.keys(operation || {}));

    // Store operation with all metadata for later use when saving
    videoOperations.set(operationId, {
      operation,
      prompt: cleanPrompt,
      originalPrompt: prompt,
      config: configParams,
      status: 'processing',
      startedAt: new Date().toISOString(),
      timestamp: Date.now(), // For cleanup
      client,
      model: usedModel,
      request: { prompt: cleanPrompt, ...(startingImage ? { image: startingImage } : {}), config: configParams },
      restarts: 0,
      // Metadata for proper naming and DB storage
      userId: session.user.id,
      workflowId,
      agentType,
      agentId,
      promptIndex,
      promptKey: promptKey || `prompt_${promptIndex}`,
      sceneName,
      sceneDetails,
      projectName,
      draftName
    });

    // Update rate limiting timestamp on successful operation start
    userLastGeneration.set(userId, Date.now());

    console.log('✅ Video generation started, operation:', operationId);
    console.log(`🕐 Rate limit: User ${userId} must wait ${MIN_SECONDS_BETWEEN_VIDEOS}s before next video`);

    return NextResponse.json({
      success: true,
      message: 'Video generation started - visual ideation preview',
      operationId: operationId,
      status: 'processing',
      config: {
        prompt: cleanPrompt.substring(0, 100) + '...',
        aspectRatio,
        resolution,
        duration: `${validDuration}s`,
      },
      estimatedTime: '30s - 2min for short clips',
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    console.error('Video Generation Error:', error);

    const safetyError = toSafetyError(error);
    if (safetyError) {
      return NextResponse.json({
        success: false,
        status: 'blocked_by_safety',
        error: safetyError.message,
        shouldPoll: false
      }, { status: 422 });
    }

    // Handle specific error types
    if (error.message?.includes('quota') || error.message?.includes('RESOURCE_EXHAUSTED')) {
      return NextResponse.json({
        success: false,
        error: 'API quota exceeded. Veo video generation has strict daily limits. Try again later or use fewer videos.',
        status: 'quota_exceeded',
        shouldPoll: false,
        fallbackUrl: 'https://aistudio.google.com',
        tip: 'Veo has ~5-10 videos/day limit on free tier. Wait 1 hour or enable paid billing for higher limits.',
        concept: {
          prompt: requestData.prompt || 'Unknown prompt',
          canRetryIn: '1 hour'
        }
      }, { status: 429 });
    }

    if (error.message?.includes('rate') || error.message?.includes('too many')) {
      return NextResponse.json({
        success: false,
        error: 'Rate limit hit. Please wait a moment before generating another video.',
        status: 'rate_limited',
        shouldPoll: false,
        retryAfter: 60,
        tip: 'Wait 60 seconds between video generations',
        concept: {
          prompt: requestData.prompt || 'Unknown prompt'
        }
      }, { status: 429 });
    }

    if (error.message?.includes('permission') || error.message?.includes('403')) {
      return NextResponse.json({
        success: false,
        error: 'Veo API access denied. Ensure the API is enabled in your GCP project.',
        status: 'permission_denied',
        shouldPoll: false,  // Tell frontend not to poll
        fallbackUrl: 'https://aistudio.google.com'
      }, { status: 403 });
    }

    // Return concept mode for any other error (use stored requestData instead of re-reading)
    return NextResponse.json({
      success: false,
      message: 'Video generation unavailable - showing concept mode',
      status: 'concept_only',
      shouldPoll: false,  // Tell frontend not to poll
      error: error.message,
      concept: {
        prompt: requestData.prompt || 'Unknown prompt',
        tip: 'Copy this prompt to Google AI Studio to generate the video manually',
      },
      fallbackUrl: 'https://aistudio.google.com',
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * GET endpoint to check video generation status and retrieve video
 */
function isTransientVeoError(error) {
  if ([8, 13, 14].includes(Number(error?.code))) return true;
  return /high load|try again later|unavailable|resource_exhausted|deadline exceeded/i.test(error?.message || '');
}

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const operationId = searchParams.get('operationId');

    if (!operationId) {
      return NextResponse.json(
        { error: 'Operation ID is required' },
        { status: 400 }
      );
    }

    // Check in-memory store first
    const storedOp = videoOperations.get(operationId);

    if (!storedOp) {
      return NextResponse.json({
        success: false,
        status: 'not_found',
        error: 'Operation not found or expired. Please try generating again.'
      }, { status: 404 });
    }

    if (storedOp.userId !== session.user.id) {
      return NextResponse.json({ error: 'Operation not found' }, { status: 404 });
    }

    // If already completed, return cached result
    if (storedOp.status === 'completed' && storedOp.videoUrl) {
      return NextResponse.json({
        success: true,
        status: 'completed',
        videoUrl: storedOp.videoUrl,
        frameUrl: storedOp.frameUrl || null,
        message: 'Video ready for visual ideation preview'
      });
    }

    const apiKey = isVertexEnabled() ? null : await getUserGeminiKey(session);
    const client = storedOp.client || getGenAIClient({ apiKey, media: true });

    // Poll through the SDK, which works for both Vertex AI and the Gemini API
    let operation;
    try {
      operation = await client.operations.getVideosOperation({ operation: storedOp.operation });
      storedOp.operation = operation;
      // Veo sometimes fails a job with a transient "high load" error. Restart it on the
      // next model in the chain under the same operation id, so the client keeps polling.
      if (operation.done && operation.error && isTransientVeoError(operation.error) && storedOp.request && storedOp.restarts < 3) {
        const index = VIDEO_MODELS.indexOf(storedOp.model);
        const nextModel = VIDEO_MODELS[(index + 1) % VIDEO_MODELS.length] || storedOp.model;
        console.log(`🔁 Veo transient error on ${storedOp.model}; restarting on ${nextModel}`);
        storedOp.operation = await client.models.generateVideos({ model: nextModel, ...storedOp.request });
        storedOp.model = nextModel;
        storedOp.restarts += 1;
        videoOperations.set(operationId, storedOp);
        return NextResponse.json({ success: true, status: 'processing', operationId, message: 'Veo was busy, retrying on another model', shouldPoll: true });
      }
    } catch (pollError) {
      console.error('Poll error:', pollError.message);
      if (pollError.status === 404) {
        videoOperations.delete(operationId);
        return NextResponse.json({
          success: false,
          status: 'expired',
          error: 'Operation expired. Please generate a new video.',
          shouldPoll: false
        }, { status: 404 });
      }
      return NextResponse.json({
        success: false,
        status: 'poll_error',
        error: `Failed to check status: ${pollError.message}`,
        shouldPoll: false
      }, { status: 500 });
    }
    console.log('📋 Poll response:', JSON.stringify(operation, null, 2).substring(0, 500));

    if (operation.done) {
      console.log('✅ Video generation completed!');

      // Get the generated video - handle the actual API response structure:
      // response.generateVideoResponse.generatedSamples[0].video.uri
      const response = operation.response || operation.result || operation;

      // Veo filters unsafe results and reports it instead of failing
      try {
        assertVideoResponseAllowed(response);
      } catch (safetyError) {
        storedOp.status = 'blocked';
        videoOperations.set(operationId, storedOp);
        return NextResponse.json({
          success: false,
          status: 'blocked_by_safety',
          error: safetyError.message,
          shouldPoll: false
        }, { status: 422 });
      }

      // Try multiple possible paths for the video
      let generatedVideo = null;
      let videoUri = null;

      // Path 1: generateVideoResponse.generatedSamples (actual Veo API structure)
      if (response.generateVideoResponse?.generatedSamples?.[0]) {
        generatedVideo = response.generateVideoResponse.generatedSamples[0];
        videoUri = generatedVideo.video?.uri;
        console.log('📍 Found video via generateVideoResponse.generatedSamples');
      }
      // Path 2: generatedVideos (alternative structure)
      else if (response.generatedVideos?.[0]) {
        generatedVideo = response.generatedVideos[0];
        videoUri = generatedVideo.video?.uri;
        console.log('📍 Found video via generatedVideos');
      }
      // Path 3: generated_videos (snake_case)
      else if (response.generated_videos?.[0]) {
        generatedVideo = response.generated_videos[0];
        videoUri = generatedVideo.video?.uri;
        console.log('📍 Found video via generated_videos');
      }

      // Vertex AI returns the video bytes inline when no Cloud Storage output is set
      const videoBytes = generatedVideo?.video?.videoBytes;
      console.log('🎥 Video:', videoBytes ? 'inline bytes' : videoUri);

      if (videoUri || videoBytes) {
        try {
          // Create videos directory
          const videosDir = path.join(ASSET_ROOT, storedOp.userId);
          await mkdir(videosDir, { recursive: true });

          // Generate filename with proper naming convention
          // Format: {projectName}_{sceneName}_{promptIndex}_{timestamp}.mp4
          const timestamp = Date.now();
          const displayName = generateVideoFileName({
            projectName: storedOp.projectName || storedOp.workflowId || 'draft',
            sceneName: storedOp.sceneName || `scene`,
            promptIndex: storedOp.promptIndex || 0,
            timestamp
          });
          const videoFileName = `${randomUUID()}.mp4`;
          const videoPath = path.join(videosDir, videoFileName);

          console.log('💾 Saving as:', videoFileName);

          let videoData;
          if (videoBytes) {
            videoData = Buffer.from(videoBytes, 'base64');
          } else if (videoUri.startsWith('gs://')) {
            throw new Error('Video was written to Cloud Storage; set no output URI so bytes are returned inline');
          } else {
            // Gemini API: files URI that needs the API key
            const downloadUrl = `${videoUri}${videoUri.includes('?') ? '&' : '?'}key=${apiKey}`;
            const videoResponse = await fetch(downloadUrl);
            if (!videoResponse.ok) {
              console.error('❌ Video download failed:', videoResponse.status, await videoResponse.text());
              return NextResponse.json({
                success: false,
                status: 'download_failed',
                error: `Failed to download video: ${videoResponse.status}`,
                shouldPoll: false
              }, { status: 500 });
            }
            videoData = Buffer.from(await videoResponse.arrayBuffer());
          }

          if (videoData.length > 0) {
            await writeFile(videoPath, videoData);
            console.log('💾 Video saved! Size:', (videoData.length / 1024 / 1024).toFixed(2), 'MB');

            await dbConnect();
            const asset = await Asset.create({ userId: storedOp.userId, name: displayName,
              kind: 'video', mimeType: 'video/mp4', fileName: videoFileName, size: videoData.length });
            const videoUrl = `/api/assets/${asset._id}`;

            // Extract reference keyframe for visual & character continuity across scenes
            let frameUrl = null;
            try {
              const frameBuffer = await extractFrameFromVideoFile(videoPath, { timeSec: 1.5 });
              if (frameBuffer && frameBuffer.length > 0) {
                const frameFileName = `${randomUUID()}.jpg`;
                const frameFilePath = path.join(videosDir, frameFileName);
                await writeFile(frameFilePath, frameBuffer);
                const frameAsset = await Asset.create({
                  userId: storedOp.userId,
                  name: `${displayName}_frame.jpg`,
                  kind: 'image',
                  mimeType: 'image/jpeg',
                  fileName: frameFileName,
                  size: frameBuffer.length,
                });
                frameUrl = `/api/assets/${frameAsset._id}`;
                console.log('🖼️ Continuity frame created and saved:', frameUrl);
              }
            } catch (frameError) {
              console.warn('[VideoOps] Frame extraction on save skipped:', frameError?.message);
            }

            // Save to database for persistence across page refreshes
            if (storedOp.workflowId) {
              try {
                await dbConnect();

                // Check if video already exists, update if so
                const existingVideo = await GeneratedVideo.findOne({
                  workflowId: storedOp.workflowId,
                  agentType: storedOp.agentType,
                  promptKey: storedOp.promptKey,
                  userId: storedOp.userId
                });

                if (existingVideo) {
                  existingVideo.localPath = videoUrl;
                  existingVideo.fileName = videoFileName;
                  existingVideo.fileSize = videoData.length;
                  existingVideo.frameUrl = frameUrl;
                  existingVideo.status = 'completed';
                  existingVideo.generatedAt = new Date();
                  await existingVideo.save();
                  console.log('📝 Updated video in database');
                } else {
                  await GeneratedVideo.create({
                    workflowId: storedOp.workflowId,
                    userId: storedOp.userId,
                    agentId: storedOp.agentId || 'unknown',
                    agentType: storedOp.agentType || 'cinematic-teaser',
                    promptIndex: storedOp.promptIndex || 0,
                    promptKey: storedOp.promptKey || `prompt_${storedOp.promptIndex || 0}`,
                    prompt: storedOp.prompt,
                    sceneName: storedOp.sceneName,
                    sceneDetails: storedOp.sceneDetails,
                    localPath: videoUrl,
                    fileName: videoFileName,
                    fileSize: videoData.length,
                    frameUrl,
                    config: storedOp.config,
                    operationId,
                    projectName: storedOp.projectName,
                    draftName: storedOp.draftName,
                    status: 'completed',
                    generatedAt: new Date()
                  });
                  console.log('📝 Saved new video to database');
                }

                // Also update the workflow node's result with the video URL so it persists
                // This ensures the video displays even after page refresh
                if (storedOp.workflowId && storedOp.agentId) {
                  try {
                    const workflow = await ScriptWorkflow.findById(storedOp.workflowId);
                    if (workflow && workflow.nodes) {
                      const nodeIndex = workflow.nodes.findIndex(n =>
                        n.id === storedOp.agentId ||
                        n.data?.agentType === storedOp.agentType
                      );

                      if (nodeIndex !== -1) {
                        // Initialize generatedVideos if it doesn't exist
                        if (!workflow.nodes[nodeIndex].data.generatedVideos) {
                          workflow.nodes[nodeIndex].data.generatedVideos = {};
                        }
                        // Store the video path in the node's data
                        workflow.nodes[nodeIndex].data.generatedVideos[storedOp.promptKey] = videoUrl;
                        await workflow.save();
                        console.log('📝 Updated workflow node with video URL');
                      }
                    }
                  } catch (workflowError) {
                    console.error('⚠️ Failed to update workflow node:', workflowError);
                  }
                }
              } catch (dbError) {
                console.error('⚠️ Failed to save video to database:', dbError);
                // Continue anyway - video is still saved to disk
              }
            }

            // Update stored operation
            storedOp.status = 'completed';
            storedOp.videoUrl = videoUrl;
            storedOp.frameUrl = frameUrl;
            storedOp.completedAt = new Date().toISOString();
            videoOperations.set(operationId, storedOp);

            console.log('🎉 Video saved successfully:', videoUrl);

            return NextResponse.json({
              success: true,
              status: 'completed',
              videoUrl: videoUrl,
              frameUrl: frameUrl || null,
              message: 'Visual ideation preview ready!',
              metadata: {
                prompt: storedOp.prompt?.substring(0, 100),
                config: storedOp.config,
                completedAt: storedOp.completedAt,
                fileSize: `${(videoData.length / 1024 / 1024).toFixed(2)} MB`
              }
            });
          } else {
            return NextResponse.json({
              success: false,
              status: 'empty_video',
              error: 'Downloaded video file is empty',
              shouldPoll: false
            }, { status: 500 });
          }

        } catch (saveError) {
          console.error('Error saving video:', saveError);
          return NextResponse.json({
            success: false,
            status: 'save_error',
            error: 'Video generated but failed to save: ' + saveError.message,
            shouldPoll: false
          }, { status: 500 });
        }
      } else {
        // Generation completed but no video found
        console.log('❌ No video URI in response. Full operation:', JSON.stringify(operation, null, 2));
        storedOp.status = 'failed';
        videoOperations.set(operationId, storedOp);

        // Check for error in operation
        if (operation.error) {
          return NextResponse.json({
            success: false,
            status: 'generation_error',
            error: operation.error.message || 'Video generation failed',
            errorDetails: operation.error,
            shouldPoll: false
          });
        }

        return NextResponse.json({
          success: false,
          status: 'failed',
          error: 'Video generation completed but no video was returned',
          shouldPoll: false
        });
      }
    }

    // Still processing
    const elapsed = Math.round((Date.now() - new Date(storedOp.startedAt).getTime()) / 1000);

    return NextResponse.json({
      success: true,
      status: 'processing',
      operationId,
      message: `Generating visual preview... (${elapsed}s elapsed)`,
      elapsed: elapsed
    });

  } catch (error) {
    console.error('Video Status Check Error:', error);
    console.error('Error details - message:', error.message);
    console.error('Error details - stack:', error.stack?.split('\n').slice(0, 5).join('\n'));

    return NextResponse.json({
      success: false,
      status: 'error',
      error: error.message || 'Failed to check video status',
      shouldPoll: false  // Stop polling on error
    }, { status: 500 });
  }
}
