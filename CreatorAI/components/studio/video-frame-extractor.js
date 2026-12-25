/**
 * Client-side video frame extractor for Visual & Character Continuity.
 * Renders a specific frame from an HTML5 video onto a canvas and extracts
 * it as a high-quality JPEG Blob and Base64 Data URL.
 */

/**
 * Extracts a frame from a video URL.
 * @param {string} videoUrl - The video URL to extract from (e.g. /api/assets/...)
 * @param {object} options - Configuration options
 * @param {number} [options.timeSec] - Specific second to seek to.
 * @param {number} [options.timeRatio=0.85] - Ratio of video duration (0.0 to 1.0) if timeSec is omitted.
 * @param {number} [options.quality=0.9] - JPEG quality between 0.0 and 1.0.
 * @param {number} [options.timeoutMs=8000] - Timeout in milliseconds.
 * @returns {Promise<{ dataUrl: string, blob: Blob | null, width: number, height: number }>}
 */
export async function extractVideoFrame(videoUrl, options = {}) {
  const {
    timeSec = null,
    timeRatio = 0.85,
    quality = 0.9,
    timeoutMs = 8000
  } = options;

  if (!videoUrl) {
    throw new Error('videoUrl is required for frame extraction');
  }

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      video.src = '';
      reject(new Error('Timed out extracting frame from video'));
    }, timeoutMs);

    const cleanup = () => {
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
    };

    video.onloadedmetadata = () => {
      if (timedOut) return;
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
      let target = 0;
      if (typeof timeSec === 'number' && timeSec >= 0) {
        target = Math.min(timeSec, Math.max(0, duration - 0.1));
      } else {
        target = Math.max(0.1, Math.min(duration - 0.2, duration * timeRatio));
      }
      video.currentTime = target;
    };

    video.onseeked = () => {
      if (timedOut) return;
      try {
        const width = video.videoWidth || 1280;
        const height = video.videoHeight || 720;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Could not get 2d context for canvas');

        ctx.drawImage(video, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);

        canvas.toBlob(
          (blob) => {
            cleanup();
            resolve({ dataUrl, blob, width, height });
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.onerror = () => {
      if (timedOut) return;
      cleanup();
      reject(new Error('Failed to load video element for frame extraction'));
    };

    video.src = videoUrl;
  });
}
