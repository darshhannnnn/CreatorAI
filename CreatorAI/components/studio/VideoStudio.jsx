'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  X, Film, Copy, Play, Pause, Plus, Trash2, ZoomIn, ZoomOut, ChevronLeft, ChevronRight,
  Image as ImageIcon, Video, Captions, Loader2, Download, FileText, Eye, Clapperboard, CopyPlus, Scissors, Upload,
  Link2, Camera, UserCheck, Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { StudioSelect, downloadUrl, uploadStudioImage } from './StudioControls';
import { cleanVideoPrompt } from '@/lib/video-prompt';
import AssetVault from './AssetVault';
import HookGenerator from '@/components/hooks/HookGenerator';
import { exportVideoProject } from '@/lib/browser-video-export';
import { extractVideoFrame } from './video-frame-extractor';

const SCENE_ASPECTS = ['9:16', '16:9', '1:1'];
const MIN_SCENE_SECONDS = 0.2;
const MAX_SCENE_SECONDS = 600;

const clampDuration = (value) => Math.min(MAX_SCENE_SECONDS, Math.max(MIN_SCENE_SECONDS, Math.round((Number(value) || 5) * 10) / 10));

// Clip planners label scenes with the footage range they come from, e.g. "Hook [00:00-00:05]".
const FOOTAGE_RANGE = /\[?(\d{1,2}):(\d{2})(?:\.(\d+))?\s*[-–]\s*(\d{1,2}):(\d{2})(?:\.(\d+))?\]?/;

function footageRange(scene) {
  const match = FOOTAGE_RANGE.exec(`${scene?.title || ''} ${scene?.timestamp || ''}`);
  if (!match) return null;
  const start = Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] || 0}`);
  const end = Number(match[4]) * 60 + Number(match[5]) + Number(`0.${match[6] || 0}`);
  return end > start ? { start, end } : null;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

/** Build the initial project from the Clip Generator output when no studio project is saved yet. */
function buildProject(node, videosByKey) {
  const saved = node?.data?.studio;
  if (saved?.scenes?.length) return saved;

  const result = node?.data?.result || {};
  const clipEdits = node?.data?.clipEdits || {};
  const narration = result.teaserScript?.narration || [];
  const hooks = result.hooks || [];
  const prompts = Array.isArray(result.visualPrompts) ? result.visualPrompts : [];

  const scenes = prompts.map((prompt, index) => {
    const promptKey = `prompt_${index}`;
    const isObject = typeof prompt === 'object' && prompt !== null;
    return {
      id: `scene-${index}-${Date.now().toString(36)}`,
      promptKey,
      title: (isObject && prompt.scene) || `Clip ${index + 1}`,
      prompt: clipEdits[promptKey]?.prompt || (isObject ? prompt.prompt || prompt.description : String(prompt)) || '',
      caption: narration[index] || hooks[index] || '',
      durationSec: clampDuration(isObject ? prompt.duration : 5),
      sourceStart: 0,
      aspectRatio: clipEdits[promptKey]?.aspectRatio || '9:16',
      imageUrl: null,
      videoUrl: videosByKey[promptKey] || node?.data?.generatedVideos?.[promptKey] || null,
      referenceFrameUrl: null,
    };
  });

  return {
    version: 1,
    title: result.tagline || result.essence?.hook || 'Untitled video',
    scenes,
    cover: { imageUrl: null },
    subtitles: { enabled: true, position: 'bottom' },
    characterBible: '',
    characterReferenceUrl: null,
  };
}

export default function VideoStudio({ isOpen, onClose, workflow, node, onNodeDataChange, onOpenDetails, onGeneratePlan }) {
  const workflowId = workflow?._id;
  const [project, setProject] = useState(null);
  const [selection, setSelection] = useState({ type: 'scene', id: null }); // { type: 'scene' | 'cover', id }
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pxPerSecond, setPxPerSecond] = useState(40);
  const [saveState, setSaveState] = useState('saved');
  const [videoJobs, setVideoJobs] = useState({}); // sceneId -> { status, message }
  const [dragSceneId, setDragSceneId] = useState(null);
  const [assetKind, setAssetKind] = useState('image');
  const [planBrief, setPlanBrief] = useState(workflow?.brief || '');
  const [planBusy, setPlanBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState(null);
  const saveTimer = useRef(null);
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const imageInputRef = useRef(null);
  const loadedNodeId = useRef(null);
  const nodeRef = useRef(node);
  useEffect(() => {
    nodeRef.current = node;
  }, [node]);

  const playheadRef = useRef(null);
  const timeDisplayRef = useRef(null);
  const currentTimeRef = useRef(0);

  // Open the editor from the workflow data immediately. Existing Veo clips are optional,
  // so loading them must never leave the whole studio behind a perpetual spinner.
  useEffect(() => {
    if (!isOpen || !node || loadedNodeId.current === node.id) return;
    loadedNodeId.current = node.id;
    const initial = buildProject(node, {});
    setProject(initial);
    setSelection({ type: 'scene', id: initial.scenes[0]?.id || null });
    currentTimeRef.current = 0;
    setCurrentTime(0);

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    (async () => {
      try {
        const res = await fetch(
          `/api/creatorai/generated-videos?workflowId=${encodeURIComponent(workflowId)}&agentType=cinematic-teaser`,
          { signal: controller.signal },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Could not load existing videos');
        const videosByKey = data?.videos?.['cinematic-teaser']?.videos || {};
        if (cancelled) return;

        // Preserve any edits made while the optional request was in flight.
        setProject((current) => current && ({
          ...current,
          scenes: current.scenes.map((scene) => ({
            ...scene,
            videoUrl: scene.videoUrl || videosByKey[scene.promptKey] || null,
          })),
        }));
      } catch {
        // Videos are optional; the studio still works without them
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [isOpen, node, workflowId]);

  useEffect(() => {
    if (!isOpen) {
      loadedNodeId.current = null;
      setPlaying(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !node?.data?.result) return;
    setProject((current) => current?.scenes?.length ? current : buildProject(node, {}));
  }, [isOpen, node?.data?.result, node]);

  const createScenePlan = async () => {
    if (!onGeneratePlan) return;
    setPlanBusy(true);
    try {
      await onGeneratePlan(planBrief);
      toast.success('Scene plan ready');
    } catch (error) {
      toast.error(error.message || 'Could not plan scenes');
    } finally {
      setPlanBusy(false);
    }
  };

  const persist = useCallback((nextProject) => {
    const currentNode = nodeRef.current;
    if (!workflowId || !currentNode) return;
    setSaveState('saving');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const res = await fetch('/api/creatorai/workflows/studio', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workflowId, nodeId: currentNode.id, studio: nextProject }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        onNodeDataChange?.(currentNode.id, { studio: data.studio });
        setSaveState('saved');
      } catch (error) {
        setSaveState('error');
        toast.error(`Could not save the studio project: ${error.message}`);
      }
    }, 900);
  }, [workflowId, onNodeDataChange]);

  const updateProject = useCallback((updater) => {
    setProject((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      persist(next);
      return next;
    });
  }, [persist]);

  const updateScene = useCallback((sceneId, patch) => {
    updateProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) => (scene.id === sceneId ? { ...scene, ...patch } : scene)),
    }));
  }, [updateProject]);

  const selectSceneImage = useCallback((asset) => {
    if (selection.id) updateScene(selection.id, { imageUrl: asset.url });
  }, [selection.id, updateScene]);
  const selectVoiceover = useCallback((asset) => {
    if (selection.id) updateScene(selection.id, { voiceoverUrl: asset.url });
  }, [selection.id, updateScene]);
  const selectSceneVideo = useCallback((asset) => {
    if (!selection.id) return;
    const sceneId = selection.id;
    const media = document.createElement('video');
    media.preload = 'metadata';
    media.onloadedmetadata = () => {
      const sourceDuration = Number.isFinite(media.duration) ? media.duration : 5;
      // Raw footage: play only the section the clip planner matched to this scene.
      const range = footageRange(project?.scenes.find((scene) => scene.id === sceneId));
      if (range && range.start < sourceDuration) {
        updateScene(sceneId, { videoUrl: asset.url, sourceStart: range.start, durationSec: clampDuration(Math.min(range.end, sourceDuration) - range.start) });
      } else {
        updateScene(sceneId, { videoUrl: asset.url, sourceStart: 0, durationSec: clampDuration(sourceDuration) });
      }
      media.removeAttribute('src');
      media.load();
    };
    media.onerror = () => toast.error('Could not read the imported video');
    media.src = asset.url;
  }, [project?.scenes, selection.id, updateScene]);

  // Cut every timestamped scene from the footage chosen for the selected scene.
  const cutScenesFromFootage = useCallback((videoUrl) => {
    const count = (project?.scenes || []).filter((scene) => footageRange(scene)).length;
    updateProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) => {
        const range = footageRange(scene);
        return range ? { ...scene, videoUrl, sourceStart: range.start, durationSec: clampDuration(range.end - range.start) } : scene;
      }),
    }));
    toast.success(count ? `Cut ${count} scenes from the raw footage` : 'No scene has a footage time range');
  }, [project?.scenes, updateProject]);
  const selectCharacterReference = useCallback((asset) => {
    updateProject((prev) => ({ ...prev, characterReferenceUrl: asset.url }));
  }, [updateProject]);

  // Timeline layout: start time of every scene
  const timeline = useMemo(() => {
    let start = 0;
    const items = (project?.scenes || []).map((scene) => {
      const item = { scene, start, end: start + scene.durationSec };
      start = item.end;
      return item;
    });
    return { items, total: start };
  }, [project]);

  const activeItem = timeline.items.find((item) => currentTime >= item.start && currentTime < item.end)
    || timeline.items[timeline.items.length - 1];
  const selectedScene = project?.scenes.find((scene) => scene.id === selection.id) || null;
  const previewScene = activeItem?.scene;
  const captionTime = activeItem ? currentTime - activeItem.start : 0;
  const showCaption = !!previewScene?.caption && captionTime >= (previewScene.captionStart || 0)
    && captionTime < (previewScene.captionEnd ?? previewScene.durationSec);

  // Sync DOM playhead and time display when currentTime or zoom changes externally
  useEffect(() => {
    if (!playing) {
      currentTimeRef.current = currentTime;
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translateX(${currentTime * pxPerSecond}px)`;
      }
      if (timeDisplayRef.current) {
        timeDisplayRef.current.textContent = `${formatTime(currentTime)} / ${formatTime(timeline.total)}`;
      }
    }
  }, [currentTime, pxPerSecond, timeline.total, playing]);

  // High-performance playback clock: moves playhead via GPU transform, updates time text directly,
  // and only triggers React re-renders when crossing scene boundaries or ending
  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    let lastUiUpdate = 0;
    let frame;
    let lastActiveSceneId = activeItem?.scene?.id;

    const tick = (now) => {
      const delta = (now - last) / 1000;
      last = now;
      const next = currentTimeRef.current + delta;
      currentTimeRef.current = next;

      if (next >= timeline.total) {
        currentTimeRef.current = timeline.total;
        if (playheadRef.current) {
          playheadRef.current.style.transform = `translateX(${timeline.total * pxPerSecond}px)`;
        }
        if (timeDisplayRef.current) {
          timeDisplayRef.current.textContent = `${formatTime(timeline.total)} / ${formatTime(timeline.total)}`;
        }
        setPlaying(false);
        setCurrentTime(timeline.total);
        return;
      }

      if (playheadRef.current) {
        playheadRef.current.style.transform = `translateX(${next * pxPerSecond}px)`;
      }
      if (timeDisplayRef.current) {
        timeDisplayRef.current.textContent = `${formatTime(next)} / ${formatTime(timeline.total)}`;
      }
      if (now - lastUiUpdate > 200) {
        lastUiUpdate = now;
        setCurrentTime(next);
      }

      // Check if scene crossed boundary
      const currentActive = timeline.items.find((item) => next >= item.start && next < item.end)
        || timeline.items[timeline.items.length - 1];

      if (currentActive && currentActive.scene.id !== lastActiveSceneId) {
        lastActiveSceneId = currentActive.scene.id;
        setCurrentTime(next);
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, timeline, pxPerSecond, activeItem?.scene?.id]);

  // Keep the scene video in step with the playhead only when scene changes or play/pause toggles
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeItem || !playing) return;
    const offset = (activeItem.scene.sourceStart || 0) + currentTimeRef.current - activeItem.start;
    if (Math.abs(video.currentTime - offset) > 0.5) {
      video.currentTime = Math.max(0, offset);
    }
    if (video.paused) {
      video.play().catch(() => {});
    }
  }, [activeItem, playing]);

  // Seeking and scene selection must move the media element as well as the playhead.
  useEffect(() => {
    if (playing || !videoRef.current || !activeItem) return;
    const offset = (activeItem.scene.sourceStart || 0) + Math.max(0, currentTime - activeItem.start);
    if (Math.abs(videoRef.current.currentTime - offset) > 0.08) videoRef.current.currentTime = offset;
  }, [activeItem, currentTime, playing]);

  useEffect(() => {
    if (!playing) videoRef.current?.pause();
  }, [playing]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeItem) return;
    const offset = (activeItem.scene.sourceStart || 0) + Math.max(0, currentTime - activeItem.start);
    if (Math.abs(audio.currentTime - offset) > 0.25) audio.currentTime = offset;
    if (playing && audio.paused) audio.play().catch(() => {});
    if (!playing && !audio.paused) audio.pause();
  }, [activeItem, currentTime, playing]);

  const togglePlay = () => {
    if (!timeline.total) return;
    if (currentTimeRef.current >= timeline.total) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }
    if (!playing) videoRef.current?.play().catch(() => {});
    setPlaying((value) => !value);
  };

  const selectScene = (scene) => {
    setSelection({ type: 'scene', id: scene.id });
    const item = timeline.items.find((i) => i.scene.id === scene.id);
    if (item && !playing) {
      currentTimeRef.current = item.start;
      setCurrentTime(item.start);
    }
  };

  const addScene = () => {
    const scene = {
      id: `scene-new-${Date.now().toString(36)}`,
      promptKey: null,
      title: `New scene ${project.scenes.length + 1}`,
      prompt: '',
      caption: '',
      durationSec: 5,
      aspectRatio: project.scenes[0]?.aspectRatio || '9:16',
      imageUrl: null,
      videoUrl: null,
    };
    updateProject((prev) => ({ ...prev, scenes: [...prev.scenes, scene] }));
    setSelection({ type: 'scene', id: scene.id });
  };

  const duplicateScene = () => {
    if (!selectedScene) return;
    const copy = { ...selectedScene, id: `scene-copy-${Date.now().toString(36)}`, title: `${selectedScene.title} (copy)`, promptKey: null };
    updateProject((prev) => {
      const index = prev.scenes.findIndex((s) => s.id === selectedScene.id);
      const scenes = [...prev.scenes];
      scenes.splice(index + 1, 0, copy);
      return { ...prev, scenes };
    });
    setSelection({ type: 'scene', id: copy.id });
  };

  const deleteScene = () => {
    if (!selectedScene) return;
    const index = project.scenes.findIndex((s) => s.id === selectedScene.id);
    const remaining = project.scenes.filter((s) => s.id !== selectedScene.id);
    updateProject((prev) => ({ ...prev, scenes: prev.scenes.filter((s) => s.id !== selectedScene.id) }));
    setSelection({ type: 'scene', id: remaining[Math.min(index, remaining.length - 1)]?.id || null });
  };

  const splitAtPlayhead = () => {
    const item = timeline.items.find(({ start, end }) => currentTimeRef.current > start + 0.1 && currentTimeRef.current < end - 0.1);
    if (!item) {
      toast.error('Move the playhead inside a scene to split it');
      return;
    }
    const firstLength = Number((currentTimeRef.current - item.start).toFixed(2));
    const secondLength = Number((item.end - currentTimeRef.current).toFixed(2));
    const right = {
      ...item.scene,
      id: `scene-split-${Date.now().toString(36)}`,
      title: `${item.scene.title} (part 2)`,
      promptKey: null,
      sourceStart: (item.scene.sourceStart || 0) + firstLength,
      durationSec: secondLength,
      caption: '',
    };
    updateProject((prev) => {
      const index = prev.scenes.findIndex((scene) => scene.id === item.scene.id);
      const scenes = [...prev.scenes];
      scenes.splice(index, 1, { ...item.scene, durationSec: firstLength }, right);
      return { ...prev, scenes };
    });
    setSelection({ type: 'scene', id: right.id });
    setPlaying(false);
  };

  const importSceneImage = async (file) => {
    if (!file || !selectedScene) return;
    try {
      const imageUrl = await uploadStudioImage(file);
      updateScene(selectedScene.id, { imageUrl });
      toast.success('Image added as this scene’s starting frame');
    } catch (error) {
      toast.error(error.message || 'Could not import image');
    }
  };

  const moveScene = (sceneId, toIndex) => {
    updateProject((prev) => {
      const scenes = [...prev.scenes];
      const from = scenes.findIndex((s) => s.id === sceneId);
      if (from === -1 || toIndex < 0 || toIndex >= scenes.length || from === toIndex) return prev;
      const [moved] = scenes.splice(from, 1);
      scenes.splice(toIndex, 0, moved);
      return { ...prev, scenes };
    });
  };

  /**
   * Resolves the visual continuity frame for a scene.
   * Priority:
   * 1. Scene's explicit starting image (scene.imageUrl)
   * 2. Nearest preceding scene that has an extracted reference frame or image
   * 3. Nearest preceding scene with a generated video (extracting its frame on the fly if needed)
   * 4. Project-wide character reference (project.characterReferenceUrl)
   * 5. Any other generated scene in the project
   */
  const resolveContinuityReference = async (targetScene) => {
    if (targetScene.imageUrl) {
      return { url: targetScene.imageUrl, source: 'scene_custom', label: 'Scene custom image' };
    }

    const scenes = project?.scenes || [];
    const currentIndex = scenes.findIndex((s) => s.id === targetScene.id);

    // Check preceding scenes in reverse (closest predecessor first)
    const predecessors = currentIndex > 0 ? scenes.slice(0, currentIndex).reverse() : [];
    for (const prev of predecessors) {
      if (prev.referenceFrameUrl) {
        return { url: prev.referenceFrameUrl, source: 'prev_frame', sourceScene: prev, label: `Frame from ${prev.title}` };
      }
      if (prev.imageUrl) {
        return { url: prev.imageUrl, source: 'prev_image', sourceScene: prev, label: `Image from ${prev.title}` };
      }
      if (prev.videoUrl) {
        try {
          const { blob, dataUrl } = await extractVideoFrame(prev.videoUrl);
          let frameUrl = dataUrl;
          if (blob) {
            try {
              frameUrl = await uploadStudioImage(new File([blob], `${prev.title || 'prev'}_frame.jpg`, { type: 'image/jpeg' }));
            } catch {
              frameUrl = dataUrl;
            }
          }
          updateScene(prev.id, { referenceFrameUrl: frameUrl });
          return { url: frameUrl, source: 'prev_video', sourceScene: prev, label: `Frame from ${prev.title}` };
        } catch (err) {
          console.warn('Could not extract frame from predecessor video:', err);
        }
      }
    }

    // Shared character reference
    if (project?.characterReferenceUrl) {
      return { url: project.characterReferenceUrl, source: 'project_character', label: 'Project character reference' };
    }

    // Any other scene in the project that has a video or frame
    const anyGenerated = scenes.find((s) => s.id !== targetScene.id && (s.referenceFrameUrl || s.videoUrl || s.imageUrl));
    if (anyGenerated) {
      if (anyGenerated.referenceFrameUrl || anyGenerated.imageUrl) {
        const url = anyGenerated.referenceFrameUrl || anyGenerated.imageUrl;
        return { url, source: 'other_scene', sourceScene: anyGenerated, label: `Frame from ${anyGenerated.title}` };
      }
      if (anyGenerated.videoUrl) {
        try {
          const { blob, dataUrl } = await extractVideoFrame(anyGenerated.videoUrl);
          let frameUrl = dataUrl;
          if (blob) {
            try {
              frameUrl = await uploadStudioImage(new File([blob], `${anyGenerated.title || 'clip'}_frame.jpg`, { type: 'image/jpeg' }));
            } catch {
              frameUrl = dataUrl;
            }
          }
          updateScene(anyGenerated.id, { referenceFrameUrl: frameUrl });
          return { url: frameUrl, source: 'other_scene', sourceScene: anyGenerated, label: `Frame from ${anyGenerated.title}` };
        } catch (err) {
          console.warn('Could not extract frame from other scene:', err);
        }
      }
    }

    return null;
  };

  const captureCurrentFrameAsReference = async () => {
    if (!selectedScene?.videoUrl) {
      toast.error('Selected scene has no video yet');
      return;
    }
    try {
      toast('Capturing frame...', { icon: '📸' });
      const currentVideo = videoRef.current;
      const targetSec = currentVideo && Number.isFinite(currentVideo.currentTime) ? currentVideo.currentTime : null;
      const { blob, dataUrl } = await extractVideoFrame(selectedScene.videoUrl, { timeSec: targetSec });
      let uploadedUrl = dataUrl;
      if (blob) {
        try {
          uploadedUrl = await uploadStudioImage(new File([blob], `${selectedScene.title}_frame.jpg`, { type: 'image/jpeg' }));
        } catch {
          uploadedUrl = dataUrl;
        }
      }
      updateScene(selectedScene.id, { referenceFrameUrl: uploadedUrl });
      toast.success('Keyframe captured! Future clips will use this for character and style consistency.');
    } catch (err) {
      toast.error(err.message || 'Could not capture frame');
    }
  };

  // Generate a Veo clip for one scene, passing older frames to maintain character and visual style continuity
  const generateSceneVideo = async (scene) => {
    if (!scene.prompt.trim()) {
      toast.error('Add a prompt for this scene first');
      return;
    }
    setVideoJobs((jobs) => ({ ...jobs, [scene.id]: { status: 'starting', message: 'Checking continuity reference...' } }));
    try {
      const continuity = await resolveContinuityReference(scene);
      const referenceImageUrl = continuity?.url || undefined;

      if (continuity) {
        toast(`Anchoring clip to: ${continuity.label}`, { icon: '🔗' });
      }

      setVideoJobs((jobs) => ({ ...jobs, [scene.id]: { status: 'starting', message: 'Starting Veo generation...' } }));

      // Append visual continuity guidance to prompt if reference frame is present
      let finalPrompt = scene.prompt;
      if (referenceImageUrl) {
        finalPrompt = `${finalPrompt}\n\nVisual continuity: Maintain exact consistency with the characters, people, appearance, clothing, lighting, palette, and cinematography established in the reference frame.`;
      }

      const start = await fetch('/api/creatorai/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanVideoPrompt(finalPrompt),
          aspectRatio: scene.aspectRatio === '1:1' ? '16:9' : scene.aspectRatio,
          duration: Math.min(8, Math.max(4, scene.durationSec)),
          workflowId,
          agentType: 'cinematic-teaser',
          agentId: node.id,
          promptKey: scene.promptKey || scene.id,
          sceneName: scene.title,
          imageUrl: referenceImageUrl,
          characterBible: project.characterBible || (referenceImageUrl ? 'Maintain recurring character appearance and style from reference frames.' : undefined),
        }),
      });
      const started = await start.json();
      if (!start.ok || !started.operationId) throw new Error(started.error || 'Video generation failed to start');
      const renderedDuration = Number.parseInt(started.config?.duration, 10) || Math.min(8, Math.max(4, scene.durationSec));

      for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 8000));
        setVideoJobs((jobs) => ({ ...jobs, [scene.id]: { status: 'processing', message: `Rendering... ${(attempt + 1) * 8}s` } }));
        const poll = await fetch(`/api/creatorai/generate-video?operationId=${encodeURIComponent(started.operationId)}`);
        const status = await poll.json();
        if (status.status === 'completed' && status.videoUrl) {
          // Extract/capture reference frame for this new clip so future clips can use it
          let frameUrl = status.frameUrl || null;
          if (!frameUrl) {
            try {
              const { blob, dataUrl } = await extractVideoFrame(status.videoUrl);
              frameUrl = dataUrl;
              if (blob) {
                try {
                  frameUrl = await uploadStudioImage(new File([blob], `${scene.title || 'clip'}_frame.jpg`, { type: 'image/jpeg' }));
                } catch {
                  frameUrl = dataUrl;
                }
              }
            } catch (err) {
              console.warn('Could not extract frame on completion:', err);
            }
          }

          updateScene(scene.id, {
            videoUrl: status.videoUrl,
            referenceFrameUrl: frameUrl || scene.referenceFrameUrl || null,
            sourceStart: 0,
            durationSec: renderedDuration,
          });

          // Automatically set as project character reference if none exists yet!
          if (frameUrl && !project.characterReferenceUrl) {
            updateProject((prev) => ({
              ...prev,
              characterReferenceUrl: prev.characterReferenceUrl || frameUrl,
            }));
          }

          setVideoJobs((jobs) => ({ ...jobs, [scene.id]: { status: 'done', message: 'Video ready' } }));
          toast.success(`Video ready: ${scene.title}`);
          return;
        }
        if (status.status !== 'processing') throw new Error(status.error || 'Video generation failed');
      }
      throw new Error('Video generation timed out');
    } catch (error) {
      setVideoJobs((jobs) => ({ ...jobs, [scene.id]: { status: 'error', message: error.message } }));
      toast.error(error.message);
    }
  };

  const exportCaptions = () => {
    const srt = timeline.items
      .filter((item) => item.scene.caption?.trim())
      .map((item, index) => `${index + 1}\n${srtTime(item.start + (item.scene.captionStart || 0))} --> ${srtTime(item.start + Math.min(item.scene.durationSec, item.scene.captionEnd ?? item.scene.durationSec))}\n${item.scene.caption.trim()}\n`)
      .join('\n');
    const blob = new Blob([srt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    downloadUrl(url, `${(project.title || 'captions').replace(/[^a-z0-9]+/gi, '_')}.srt`);
    URL.revokeObjectURL(url);
  };

  const exportEdit = async () => {
    setPlaying(false);
    setExportProgress('Preparing export...');
    try {
      const blob = await exportVideoProject(project, (done, total) => setExportProgress(`Rendering ${done}/${total} scenes...`));
      const url = URL.createObjectURL(blob);
      downloadUrl(url, `${(project.title || 'video').replace(/[^a-z0-9]+/gi, '_')}.webm`);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success('Edited video exported');
    } catch (error) {
      toast.error(error.message || 'Could not export video');
    } finally {
      setExportProgress(null);
    }
  };

  const downloadClips = () => {
    const clips = project.scenes.filter((scene) => scene.videoUrl);
    if (!clips.length) {
      toast.error('No scene videos yet. Generate a scene video first.');
      return;
    }
    clips.forEach((scene, index) => setTimeout(() => downloadUrl(scene.videoUrl), index * 400));
  };

  const rulerStep = pxPerSecond >= 60 ? 1 : pxPerSecond >= 30 ? 2 : 5;

  const rulerTicks = useMemo(() => {
    const count = Math.floor(Math.max(timeline.total, 15) / rulerStep) + 1;
    return Array.from({ length: count }, (_, i) => i * rulerStep);
  }, [timeline.total, rulerStep]);

  const handleRulerPointerDown = useCallback((e) => {
    const rulerEl = e.currentTarget;
    const updateFromPointer = (clientX) => {
      const rect = rulerEl.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const newTime = Math.min(timeline.total, Math.max(0, x / pxPerSecond));
      currentTimeRef.current = newTime;
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translateX(${newTime * pxPerSecond}px)`;
      }
      if (timeDisplayRef.current) {
        timeDisplayRef.current.textContent = `${formatTime(newTime)} / ${formatTime(timeline.total)}`;
      }
      setCurrentTime(newTime);
    };

    updateFromPointer(e.clientX);

    const onPointerMove = (event) => updateFromPointer(event.clientX);
    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }, [timeline.total, pxPerSecond]);

  if (!isOpen) return null;

  const job = selectedScene ? videoJobs[selectedScene.id] : null;
  const jobRunning = job && (job.status === 'starting' || job.status === 'processing');
  const previewAspect = previewScene?.aspectRatio || '16:9';
  const aspectClass = previewAspect === '9:16' ? 'aspect-[9/16] max-h-[52vh]' : previewAspect === '1:1' ? 'aspect-square max-h-[52vh]' : 'aspect-video w-full';
  const captionPosition = project?.subtitles?.position === 'top' ? 'top-4' : 'bottom-6';
  const trackWidth = Math.max(timeline.total * pxPerSecond, 600);

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Header */}
      <div className="h-14 shrink-0 border-b border-border bg-card/80 backdrop-blur-xl flex items-center gap-3 px-4">
        <Button variant="ghost" size="sm" onClick={onClose} className="h-8 px-2">
          <X className="w-4 h-4 mr-1" /> Close
        </Button>
        <div className="h-6 w-px bg-border" />
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-brand-500/10"><Film className="w-4 h-4 text-brand-500" /></div>
          <span className="text-sm font-semibold text-foreground">Video Studio</span>
          <Badge variant="outline" className="text-[10px] border-brand-500/40 text-brand-600 dark:text-brand-400">
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Not saved' : 'Saved'}
          </Badge>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => node && onOpenDetails?.(node.id)} disabled={!node}>
            <Eye className="w-3.5 h-3.5 mr-1.5" /> Agent output
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={exportCaptions} disabled={!project}>
            <FileText className="w-3.5 h-3.5 mr-1.5" /> Captions (.srt)
          </Button>
          <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow h-8 text-xs" onClick={exportEdit} disabled={!project || !!exportProgress}>
            {exportProgress ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Download className="w-3.5 h-3.5 mr-1.5" />} {exportProgress || 'Export edit'}
          </Button>
        </div>
      </div>

      {!node ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-6">
          <Clapperboard className="w-10 h-10 text-muted-foreground" />
          <p className="text-sm text-foreground font-medium">The Clip Generator is unavailable</p>
          <p className="text-xs text-muted-foreground max-w-sm">Close the studio and reopen it after the workflow finishes loading.</p>
          <Button size="sm" variant="outline" onClick={onClose}>Close studio</Button>
        </div>
      ) : !project ? (
        <div className="flex-1 flex items-center justify-center text-muted-foreground gap-2">
          <Loader2 className="w-5 h-5 animate-spin" /> Loading studio...
        </div>
      ) : project.scenes.length === 0 && !node?.data?.result ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-6">
          <Clapperboard className="w-10 h-10 text-muted-foreground" />
          <p className="text-sm text-foreground font-medium">Run the Short-Form Clip Generator first</p>
          <p className="text-xs text-muted-foreground max-w-sm">The studio builds your scenes, captions and prompts from its output. You can also add scenes by hand.</p>
          {onGeneratePlan && <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-3 text-left shadow-sm">
            <HookGenerator compact useLabel="Use in video brief" onUseHook={(hook) => { setPlanBrief((current) => current.includes(hook) ? current : `Opening hook: ${hook}\n\n${current}`); }} />
            <div className="mb-2 flex items-center justify-between gap-3 text-xs"><label htmlFor="video-plan-brief" className="font-medium text-foreground">Video brief</label><span className="tabular-nums text-muted-foreground">{planBrief.length.toLocaleString()} / 4,000</span></div>
            <div className="group rounded-xl border border-border bg-background p-2 transition-[border-color,box-shadow] focus-within:border-brand-500/65 focus-within:shadow-[0_0_0_3px_rgba(99,102,241,0.12)]">
              <Textarea id="video-plan-brief" value={planBrief} onChange={(event) => setPlanBrief(event.target.value)} maxLength={4000} aria-describedby="video-plan-brief-help" placeholder="Describe the video: topic, hook, audience, tone, and key moments…" className="min-h-24 resize-none border-0 bg-transparent px-2 py-2 text-sm shadow-none placeholder:text-muted-foreground/80 focus-visible:ring-0" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3"><p id="video-plan-brief-help" className="text-[11px] text-muted-foreground">AI will turn this into scenes, captions, and visual prompts.</p><Button size="sm" onClick={createScenePlan} disabled={planBusy || !planBrief.trim()} className="shrink-0">{planBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Clapperboard className="mr-1.5 h-3.5 w-3.5" />} Plan scenes</Button></div>
          </div>}
          <Button size="sm" variant="outline" onClick={addScene}><Plus className="w-3.5 h-3.5 mr-1.5" /> Add a scene</Button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {/* Left: clips */}
            <aside className="w-60 shrink-0 min-h-0 border-r border-border bg-card/40 flex flex-col overflow-hidden">
              <div className="px-4 pt-4 pb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Scenes</div>
              <div className="flex-1 min-h-0 overflow-y-auto px-2 space-y-1">
                {project.scenes.map((scene, index) => (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => selectScene(scene)}
                    className={`w-full flex items-center gap-2 rounded-lg p-2 text-left transition-colors ${selection.id === scene.id ? 'bg-brand-500/10 ring-1 ring-brand-500/40' : 'hover:bg-muted/60'}`}
                  >
                    <div className="w-10 h-10 rounded-md bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                      {(scene.imageUrl || scene.referenceFrameUrl)
                        ? <img src={scene.imageUrl || scene.referenceFrameUrl} alt="" className="w-full h-full object-cover" />
                        : scene.videoUrl ? <Video className="w-4 h-4 text-brand-500" /> : <ImageIcon className="w-4 h-4 text-muted-foreground" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-foreground truncate">{index + 1}. {scene.title}</div>
                      <div className="text-[10px] text-muted-foreground">{scene.durationSec}s · {scene.aspectRatio}{scene.videoUrl ? ' · video' : ''}</div>
                    </div>
                  </button>
                ))}
              </div>
              <div className="max-h-[44%] shrink-0 overflow-y-auto p-3 border-t border-border space-y-2">
                <div className="grid grid-cols-2 rounded-md border border-border p-0.5 text-[11px]">
                  {['image', 'video'].map((kind) => <button key={kind} type="button" onClick={() => setAssetKind(kind)} className={`rounded px-2 py-1 capitalize ${assetKind === kind ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>{kind}s</button>)}
                </div>
                {assetKind === 'image'
                  ? <AssetVault kind="image" compact onSelect={selectSceneImage} />
                  : <AssetVault kind="video" compact onSelect={selectSceneVideo} />}
              </div>
            </aside>

            {/* Center: player and scene details */}
            <main className="flex-1 min-w-0 min-h-0 overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl border border-border bg-black flex items-center justify-center p-3">
                <div className={`relative ${aspectClass} bg-neutral-900 rounded-lg overflow-hidden flex items-center justify-center`}>
                  {previewScene?.videoUrl ? (
                    <video
                      key={previewScene.videoUrl}
                      ref={videoRef}
                      src={previewScene.videoUrl}
                      className="w-full h-full object-cover"
                      playsInline
                      preload="metadata"
                      muted={!!previewScene.voiceoverUrl}
                    />
                  ) : previewScene?.imageUrl ? (
                    <img src={previewScene.imageUrl} alt={previewScene.title} className={`w-full h-full object-cover ${playing ? 'animate-[pulse_6s_ease-in-out_infinite]' : ''}`} />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[#a3a7b3] px-6 text-center">
                      <ImageIcon className="w-8 h-8" />
                      <span className="text-xs">Import a starting image or generate a Veo clip below.</span>
                    </div>
                  )}
                  {previewScene?.voiceoverUrl && <audio key={previewScene.voiceoverUrl} ref={audioRef} src={previewScene.voiceoverUrl} preload="metadata" />}
                  {project.subtitles?.enabled !== false && showCaption && (
                    <div className={`absolute left-4 right-4 ${captionPosition} text-center pointer-events-none`}>
                      <span className="inline-block rounded-md bg-black/60 px-2 py-1 text-sm font-semibold text-white leading-snug">
                        {previewScene.caption}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-border bg-card/60 px-4 py-2.5">
                <Input
                  value={project.title}
                  onChange={(e) => updateProject((prev) => ({ ...prev, title: e.target.value }))}
                  className="h-8 text-sm border-0 bg-transparent px-0 focus-visible:ring-0"
                  aria-label="Video title"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  title="Copy title"
                  onClick={() => { navigator.clipboard.writeText(project.title); toast.success('Title copied'); }}
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>

              {selectedScene && (
                <div className="rounded-xl border border-border bg-card/60 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Input
                      value={selectedScene.title}
                      onChange={(e) => updateScene(selectedScene.id, { title: e.target.value })}
                      className="h-8 text-sm font-semibold"
                      aria-label="Scene title"
                    />
                    <StudioSelect
                      label="Aspect"
                      value={selectedScene.aspectRatio}
                      onChange={(aspectRatio) => updateScene(selectedScene.id, { aspectRatio })}
                      options={SCENE_ASPECTS.map((id) => ({ id, label: id }))}
                      className="w-36 shrink-0"
                    />
                    <label className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 h-9 text-xs shrink-0">
                      <span className="font-medium text-foreground">Length</span>
                      <input
                        type="number"
                        min={MIN_SCENE_SECONDS}
                        max={MAX_SCENE_SECONDS}
                        step="0.1"
                        value={selectedScene.durationSec}
                        onChange={(e) => updateScene(selectedScene.id, { durationSec: clampDuration(e.target.value) })}
                        className="w-10 bg-transparent text-right text-muted-foreground outline-none"
                      />
                      <span className="text-muted-foreground">s</span>
                    </label>
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Subtitle for this scene</label>
                      <Textarea
                        value={selectedScene.caption}
                        onChange={(e) => updateScene(selectedScene.id, { caption: e.target.value })}
                        className="text-xs min-h-[90px]"
                        placeholder="The words spoken in this scene; subtitles follow the scene timeline"
                      />
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>Show from</span><input type="number" min="0" max={selectedScene.durationSec} step="0.1" value={selectedScene.captionStart || 0} onChange={(event) => updateScene(selectedScene.id, { captionStart: Math.max(0, Number(event.target.value)) })} className="w-14 rounded border border-border bg-background px-1 py-0.5" />
                        <span>to</span><input type="number" min="0" max={selectedScene.durationSec} step="0.1" value={selectedScene.captionEnd ?? selectedScene.durationSec} onChange={(event) => updateScene(selectedScene.id, { captionEnd: Math.max(0, Number(event.target.value)) })} className="w-14 rounded border border-border bg-background px-1 py-0.5" /><span>s</span>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Visual prompt (video generation)</label>
                      <Textarea
                        value={selectedScene.prompt}
                        onChange={(e) => updateScene(selectedScene.id, { prompt: e.target.value })}
                        className="text-xs min-h-[90px]"
                        placeholder="Framing, subject, action, lighting (strictly visual footage, no on-screen text)..."
                      />
                    </div>
                  </div>

                  {/* Visual & Character Continuity status banner */}
                  {(() => {
                    const scenes = project?.scenes || [];
                    const idx = scenes.findIndex((s) => s.id === selectedScene.id);
                    let preview = null;
                    if (selectedScene.imageUrl) {
                      preview = { url: selectedScene.imageUrl, label: 'Custom scene starting image' };
                    } else if (idx > 0) {
                      for (let i = idx - 1; i >= 0; i--) {
                        if (scenes[i]?.referenceFrameUrl || scenes[i]?.imageUrl) {
                          preview = { url: scenes[i].referenceFrameUrl || scenes[i].imageUrl, label: `Preceding clip (${scenes[i].title})` };
                          break;
                        } else if (scenes[i]?.videoUrl) {
                          preview = { url: null, label: `Preceding clip (${scenes[i].title})` };
                          break;
                        }
                      }
                    }
                    if (!preview && project?.characterReferenceUrl) {
                      preview = { url: project.characterReferenceUrl, label: 'Project character reference' };
                    }
                    if (!preview) {
                      const other = scenes.find((s) => s.id !== selectedScene.id && (s.referenceFrameUrl || s.imageUrl || s.videoUrl));
                      if (other) {
                        preview = { url: other.referenceFrameUrl || other.imageUrl || null, label: `Established clip (${other.title})` };
                      }
                    }

                    return (
                      <div className="rounded-lg border border-brand-500/30 bg-brand-500/5 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-400">
                            <Link2 className="w-3.5 h-3.5" /> Visual & Character Continuity
                          </div>
                          {selectedScene.referenceFrameUrl && (
                            <Badge variant="outline" className="text-[10px] border-brand-500/40 text-brand-400">
                              Frame Linked
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-16 h-10 rounded-md bg-muted/60 overflow-hidden shrink-0 border border-border flex items-center justify-center">
                            {preview?.url ? (
                              <img src={preview.url} alt="Reference" className="w-full h-full object-cover" />
                            ) : preview ? (
                              <Video className="w-4 h-4 text-brand-400" />
                            ) : (
                              <Sparkles className="w-4 h-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium text-foreground truncate">
                              {preview ? `Anchored to: ${preview.label}` : 'Series Anchor Clip (Clip 1)'}
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                              {preview
                                ? 'Passing this frame to Veo so people, faces, wardrobe, lighting, and cinematic style remain consistent.'
                                : 'When this clip generates, its frame will automatically anchor all following clips for visual consistency.'}
                            </p>
                          </div>
                        </div>

                        {selectedScene.videoUrl && (
                          <div className="flex items-center gap-2 pt-1 border-t border-brand-500/20">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px] px-2 text-brand-400 hover:text-brand-300 hover:bg-brand-500/10"
                              onClick={captureCurrentFrameAsReference}
                            >
                              <Camera className="w-3 h-3 mr-1" /> Re-capture current frame
                            </Button>
                            {selectedScene.referenceFrameUrl && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-[11px] px-2 text-brand-400 hover:text-brand-300 hover:bg-brand-500/10"
                                onClick={() => {
                                  updateProject((prev) => ({ ...prev, characterReferenceUrl: selectedScene.referenceFrameUrl }));
                                  toast.success('Set as project character reference');
                                }}
                              >
                                <UserCheck className="w-3 h-3 mr-1" /> Use as project reference
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      size="sm"
                      onClick={() => generateSceneVideo(selectedScene)}
                      disabled={jobRunning}
                      className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow h-8 text-xs"
                    >
                      {jobRunning ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Video className="w-3.5 h-3.5 mr-1.5" />}
                      {selectedScene.videoUrl ? 'Regenerate scene video' : 'Generate scene video (Veo)'}
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => imageInputRef.current?.click()}>
                      <Upload className="w-3.5 h-3.5 mr-1.5" /> Import starting image
                    </Button>
                    <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { importSceneImage(event.target.files?.[0]); event.target.value = ''; }} />
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={downloadClips}><Download className="w-3.5 h-3.5 mr-1.5" /> Original clips</Button>
                    {selectedScene.videoUrl && footageRange(selectedScene) && (
                      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => cutScenesFromFootage(selectedScene.videoUrl)}>
                        <Scissors className="w-3.5 h-3.5 mr-1.5" /> Cut all scenes from this footage
                      </Button>
                    )}
                    {selectedScene.videoUrl && (
                      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => updateScene(selectedScene.id, { videoUrl: null })}>
                        Use image instead
                      </Button>
                    )}
                    {job && <span className={`text-xs ${job.status === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{job.message}</span>}
                  </div>
                  <AssetVault kind="audio" compact onSelect={selectVoiceover} />
                </div>
              )}
              <div className="rounded-xl border border-border bg-card/60 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold">Character continuity</h3>
                  <p className="text-xs text-muted-foreground">Describe recurring characters precisely and reuse one visual reference across scenes.</p>
                </div>
                <Textarea value={project.characterBible || ''} onChange={(event) => updateProject((prev) => ({ ...prev, characterBible: event.target.value }))} maxLength={1500} className="text-xs min-h-20" placeholder="Name, age range, ethnicity, hair, clothing, distinctive features..." />
                <AssetVault kind="image" onSelect={selectCharacterReference} />
                {project.characterReferenceUrl && <p className="text-xs text-brand-500">Shared reference selected for scenes without their own starting image.</p>}
              </div>
            </main>

          </div>

          {/* Timeline */}
          <div className="h-[190px] shrink-0 overflow-hidden border-t border-border bg-card/60">
            <div className="flex items-center gap-1 px-4 h-11 border-b border-border">
              <Button size="icon" variant="ghost" className="h-8 w-8" title={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Add scene" onClick={addScene}><Plus className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Duplicate scene" disabled={!selectedScene} onClick={duplicateScene}><CopyPlus className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Split at playhead" onClick={splitAtPlayhead}><Scissors className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Move left" disabled={!selectedScene} onClick={() => moveScene(selectedScene.id, project.scenes.findIndex((s) => s.id === selectedScene.id) - 1)}><ChevronLeft className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Move right" disabled={!selectedScene} onClick={() => moveScene(selectedScene.id, project.scenes.findIndex((s) => s.id === selectedScene.id) + 1)}><ChevronRight className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-red-600" title="Delete scene" disabled={!selectedScene} onClick={deleteScene}><Trash2 className="w-4 h-4" /></Button>
              <input type="range" min="0" max={Math.max(timeline.total, 0.1)} step="0.05" value={Math.min(currentTime, timeline.total)} aria-label="Seek video" onChange={(event) => { const next = Number(event.target.value); currentTimeRef.current = next; setCurrentTime(next); }} className="min-w-20 flex-1 accent-brand-500" />
              <span ref={timeDisplayRef} className="mx-auto text-xs font-mono text-muted-foreground">{formatTime(currentTime)} / {formatTime(timeline.total)}</span>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Zoom out" onClick={() => setPxPerSecond((v) => Math.max(15, v - 10))}><ZoomOut className="w-4 h-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Zoom in" onClick={() => setPxPerSecond((v) => Math.min(120, v + 10))}><ZoomIn className="w-4 h-4" /></Button>
            </div>

            <div className="flex h-[calc(100%-2.75rem)]">
              <div className="w-12 shrink-0 flex flex-col items-center pt-7 gap-0 text-muted-foreground">
                <div className="h-14 flex items-center" title="Scenes"><Video className="w-4 h-4" /></div>
                <div className="h-10 flex items-center" title="Captions"><Captions className="w-4 h-4" /></div>
              </div>
              <div className="flex-1 overflow-x-auto overflow-y-hidden pb-3">
                <div className="relative" style={{ width: trackWidth + 24 }}>
                  {/* Ruler */}
                  <div
                    className="h-7 relative border-b border-border cursor-pointer select-none"
                    onPointerDown={handleRulerPointerDown}
                  >
                    {rulerTicks.map((t) => (
                      <div key={t} className="absolute top-0 h-full border-l border-border/70 text-[10px] text-muted-foreground pl-1 pt-1" style={{ left: t * pxPerSecond }}>
                        {formatTime(t)}
                      </div>
                    ))}
                  </div>

                  {/* Scene track */}
                  <div className="h-14 flex items-center">
                    {timeline.items.map(({ scene }, index) => (
                      <div
                        key={scene.id}
                        draggable
                        onDragStart={() => setDragSceneId(scene.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => { if (dragSceneId) moveScene(dragSceneId, index); setDragSceneId(null); }}
                        onClick={() => selectScene(scene)}
                        title={`${scene.title} (${scene.durationSec}s) - drag to reorder`}
                        className={`relative h-12 shrink-0 rounded-md border-2 overflow-hidden cursor-pointer mr-0.5 transition-all bg-[#1f2128] ${selection.type === 'scene' && selection.id === scene.id ? 'border-brand-400 ring-2 ring-brand-500/30' : 'border-brand-500/30 hover:border-brand-400/60'} ${dragSceneId === scene.id ? 'opacity-50' : ''}`}
                        style={{ width: scene.durationSec * pxPerSecond - 2 }}
                      >
                        {scene.imageUrl && <img src={scene.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" />}
                        {!scene.imageUrl && <div className="absolute inset-0 bg-[#7c8cff]/20" />}
                        <span className="relative z-10 block px-1.5 pt-1 text-[10px] font-medium text-white drop-shadow truncate">
                          {index + 1}. {scene.title}
                        </span>
                        {scene.videoUrl && <Video className="absolute bottom-1 right-1 w-3 h-3 text-brand-500" />}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={addScene}
                      className="h-12 w-10 shrink-0 rounded-md border border-dashed border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 ml-1"
                      title="Add scene"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Caption track */}
                  <div className="h-10 flex items-center">
                    {timeline.items.map(({ scene }) => (
                      <div
                        key={scene.id}
                        onClick={() => selectScene(scene)}
                        className="h-8 shrink-0 mr-0.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-1.5 flex items-center text-[10px] text-muted-foreground truncate cursor-pointer hover:bg-amber-500/10"
                        style={{ width: scene.durationSec * pxPerSecond - 2 }}
                        title={scene.caption}
                      >
                        {scene.caption || '—'}
                      </div>
                    ))}
                  </div>

                  {/* Playhead */}
                  <div
                    ref={playheadRef}
                    className="absolute top-0 bottom-0 w-px bg-red-500 pointer-events-none will-change-transform z-20"
                    style={{ transform: `translateX(${currentTime * pxPerSecond}px)` }}
                  >
                    <div className="w-2.5 h-2.5 -ml-[5px] rounded-full bg-red-500" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
