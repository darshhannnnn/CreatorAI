'use client';

function waitFor(element, event, timeoutMs = 15000) {
  if ((event === 'loadedmetadata' && element.readyState >= 1)
    || (event === 'load' && element.complete && element.naturalWidth)
    || (event === 'seeked' && !element.seeking)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error(`Media ${event} timed out`)), timeoutMs);
    const finish = (error) => {
      clearTimeout(timeout);
      element.removeEventListener(event, onReady);
      element.removeEventListener('error', onError);
      if (error) reject(error); else resolve();
    };
    const onReady = () => finish();
    const onError = () => finish(new Error('A source file could not be loaded'));
    element.addEventListener(event, onReady, { once: true });
    element.addEventListener('error', onError, { once: true });
  });
}

function drawCover(ctx, media, width, height) {
  const sourceWidth = media.videoWidth || media.naturalWidth;
  const sourceHeight = media.videoHeight || media.naturalHeight;
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.drawImage(media, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

export async function exportVideoProject(project, onProgress = () => {}) {
  if (!project?.scenes?.length) throw new Error('Add at least one scene to export');
  if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot export video');
  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error('This browser does not support WebM recording');

  const vertical = project.scenes[0]?.aspectRatio === '9:16';
  const square = project.scenes[0]?.aspectRatio === '1:1';
  const width = vertical ? 720 : square ? 720 : 1280;
  const height = vertical ? 1280 : square ? 720 : 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  const audioContext = new AudioContext();
  const destination = audioContext.createMediaStreamDestination();
  const stream = canvas.captureStream(30);
  destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  const chunks = [];
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const finished = new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Video export failed'));
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  try {
    await audioContext.resume();
    recorder.start(1000);
    recorder.pause();
    for (let index = 0; index < project.scenes.length; index++) {
      const scene = project.scenes[index];
      onProgress(index, project.scenes.length);
      let image = null;
      let video = null;
      let voiceover = null;
      const sourceStart = scene.sourceStart || 0;
      if (scene.videoUrl) {
        video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.src = scene.videoUrl;
        video.preload = 'auto';
        await waitFor(video, 'loadedmetadata');
        if (sourceStart > 0) {
          video.currentTime = sourceStart;
          await waitFor(video, 'seeked');
        }
      } else if (scene.imageUrl) {
        image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = scene.imageUrl;
        await waitFor(image, 'load');
      }
      if (scene.voiceoverUrl) {
        voiceover = document.createElement('audio');
        voiceover.crossOrigin = 'anonymous';
        voiceover.src = scene.voiceoverUrl;
        await waitFor(voiceover, 'loadedmetadata');
        if (sourceStart > 0) {
          voiceover.currentTime = sourceStart;
          await waitFor(voiceover, 'seeked');
        }
      }
      const audioSource = voiceover || video;
      let audioNode = null;
      if (audioSource) {
        audioNode = audioContext.createMediaElementSource(audioSource);
        audioNode.connect(destination);
      }
      recorder.resume();
      if (video) {
        video.muted = !!voiceover;
        await video.play();
      }
      if (voiceover) await voiceover.play();
      const start = performance.now();
      const durationMs = Math.max(100, Number(scene.durationSec || 0) * 1000);
      while (performance.now() - start < durationMs) {
        const elapsed = (performance.now() - start) / 1000;
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, 0, width, height);
        if (video && video.readyState >= 2) drawCover(ctx, video, width, height);
        else if (image) drawCover(ctx, image, width, height);
        if (project.subtitles?.enabled !== false && scene.caption && elapsed >= (scene.captionStart || 0)
          && elapsed < (scene.captionEnd ?? scene.durationSec)) {
          ctx.font = `bold ${Math.round(width * 0.037)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(0,0,0,.8)';
          ctx.fillStyle = 'white';
          const y = project.subtitles?.position === 'top' ? height * 0.09 : height * 0.89;
          ctx.strokeText(scene.caption, width / 2, y, width * 0.9);
          ctx.fillText(scene.caption, width / 2, y, width * 0.9);
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      video?.pause();
      voiceover?.pause();
      audioNode?.disconnect();
      recorder.pause();
    }
    recorder.stop();
    const blob = await finished;
    onProgress(project.scenes.length, project.scenes.length);
    return blob;
  } catch (error) {
    if (recorder.state !== 'inactive') recorder.stop();
    throw error;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
    await audioContext.close();
  }
}
