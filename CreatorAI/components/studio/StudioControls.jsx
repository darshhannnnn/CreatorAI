'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Download, Upload, RefreshCw, Loader2, ImageIcon, Check, Wand2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { MEDIA_STYLES, IMAGE_QUALITIES, DEFAULT_STYLE_ID } from '@/lib/media-styles';

export const ASPECT_LABELS = {
  '16:9': '16:9 · YouTube',
  '9:16': '9:16 · Shorts / Reels',
  '1:1': '1:1 · Feed',
  '4:5': '4:5 · Portrait',
};

/** Pill-style select: label on the left, value on the right. */
export function StudioSelect({ label, value, onChange, options, className = '' }) {
  return (
    <label className={`flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 h-9 text-xs hover:bg-muted/70 transition-colors ${className}`}>
      <span className="font-medium text-foreground shrink-0">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 min-w-0 bg-transparent text-muted-foreground text-right outline-none cursor-pointer"
      >
        {options.map((option) => (
          <option key={option.id} value={option.id} className="bg-background text-foreground">
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Slider row with smooth dragging, RAF throttling, and release commit. */
export function StudioSlider({ label, value, min, max, step = 1, unit = '', onChange, onChangeEnd }) {
  const [internalValue, setInternalValue] = useState(value);
  const isDraggingRef = useRef(false);
  const rafRef = useRef(null);

  // Sync external value when not actively dragging
  useEffect(() => {
    if (!isDraggingRef.current) {
      setInternalValue(value);
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleChange = (e) => {
    const nextVal = Number(e.target.value);
    setInternalValue(nextVal);
    isDraggingRef.current = true;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      onChange?.(nextVal);
    });
  };

  const handlePointerUp = () => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      onChange?.(internalValue);
      onChangeEnd?.(internalValue);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-foreground font-medium">{label}</span>
        <span className="text-muted-foreground font-mono">{internalValue}{unit}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={internalValue}
        onChange={handleChange}
        onPointerUp={handlePointerUp}
        onMouseUp={handlePointerUp}
        onTouchEnd={handlePointerUp}
        onKeyUp={handlePointerUp}
        className="w-full accent-brand-500 cursor-pointer"
      />
    </div>
  );
}

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function uploadStudioImage(file) {
  const form = new FormData();
  form.append('file', file);
  const data = await readJson(await fetch('/api/assets', { method: 'POST', body: form }));
  return data.asset.url;
}

export function downloadUrl(url, fileName) {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || url.split('/').pop();
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * "Edit your image" panel: pick a style, size and model, regenerate 3 variants,
 * select one and apply it. Also supports uploading an image and editing the current
 * image with an AI instruction.
 */
export function StudioImagePanel({
  title,
  subtitle,
  imageUrl,
  defaultPrompt = '',
  defaultStyle = DEFAULT_STYLE_ID,
  aspectRatio,
  onAspectRatioChange,
  aspectOptions = ['16:9', '9:16', '1:1'],
  workflowId,
  applyLabel = 'Add selected to video',
  onApply,
}) {
  const fileInputRef = useRef(null);
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [style, setStyle] = useState(defaultStyle);
  const [customStyle, setCustomStyle] = useState('');
  const [quality, setQuality] = useState('standard');
  const [editInstruction, setEditInstruction] = useState('');
  const [variants, setVariants] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(null); // 'generate' | 'edit' | 'upload'

  const requestImages = async (body, mode) => {
    setLoading(mode);
    setVariants([]);
    setSelected(null);
    try {
      const data = await readJson(await fetch('/api/creatorai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aspectRatio, workflowId, quality, ...body }),
      }));
      setVariants(data.images || []);
      if (!data.images?.length) toast.error('No image was returned. Try another prompt.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(null);
    }
  };

  const regenerate = () => {
    if (!prompt.trim()) {
      toast.error('Describe the image first');
      return;
    }
    requestImages({ prompt, style, customStyle, count: 3 }, 'generate');
  };

  const editWithAI = () => {
    if (!imageUrl || !editInstruction.trim()) return;
    requestImages({ prompt: editInstruction, sourceImageUrl: imageUrl, count: 2 }, 'edit');
  };

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLoading('upload');
    try {
      const url = await uploadStudioImage(file);
      onApply(url);
      toast.success('Image uploaded');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(null);
    }
  };

  const busy = loading !== null;
  const skeletonCount = loading === 'edit' ? 2 : 3;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Download" disabled={!imageUrl} onClick={() => downloadUrl(imageUrl)}>
            <Download className="w-4 h-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Upload" disabled={busy} onClick={() => fileInputRef.current?.click()}>
            {loading === 'upload' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Regenerate" disabled={busy} onClick={regenerate}>
            <RefreshCw className={`w-4 h-4 ${loading === 'generate' ? 'animate-spin' : ''}`} />
          </Button>
          <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUpload} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <StudioSelect label="Style" value={style} onChange={setStyle} options={MEDIA_STYLES} />
        {onAspectRatioChange ? (
          <StudioSelect
            label="Size"
            value={aspectRatio}
            onChange={onAspectRatioChange}
            options={aspectOptions.map((id) => ({ id, label: id }))}
          />
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 h-9 text-xs">
            <span className="font-medium text-foreground">Size</span>
            <span className="text-muted-foreground">{aspectRatio}</span>
          </div>
        )}
        <StudioSelect label="Model" value={quality} onChange={setQuality} options={IMAGE_QUALITIES} />
      </div>

      {style === 'custom' && (
        <Input
          value={customStyle}
          onChange={(e) => setCustomStyle(e.target.value)}
          placeholder="Describe your style, e.g. pastel claymation"
          className="h-9 text-xs"
        />
      )}

      <Textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Describe the image you want..."
        className="text-xs min-h-[80px] bg-background/60"
      />

      <Button
        onClick={regenerate}
        disabled={busy}
        className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow w-full h-9 text-xs font-semibold"
      >
        {loading === 'generate' ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
        Generate 3 variants
      </Button>

      {(busy && loading !== 'upload') || variants.length > 0 ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {busy && loading !== 'upload'
              ? Array.from({ length: skeletonCount }, (_, i) => (
                  <div key={i} className="aspect-video rounded-lg bg-muted animate-pulse" />
                ))
              : variants.map((variant) => (
                  <button
                    key={variant.imageUrl}
                    type="button"
                    onClick={() => setSelected(variant.imageUrl)}
                    className={`relative rounded-lg overflow-hidden border-2 transition-all ${selected === variant.imageUrl ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-transparent hover:border-border'}`}
                  >
                    <img src={variant.imageUrl} alt="Generated variant" className="w-full aspect-video object-cover" />
                    {selected === variant.imageUrl && (
                      <span className="absolute top-1 right-1 rounded-full bg-brand-500 p-0.5">
                        <Check className="w-3 h-3 text-white" />
                      </span>
                    )}
                  </button>
                ))}
          </div>
          <Button
            variant="outline"
            disabled={!selected}
            onClick={() => {
              onApply(selected);
              setVariants([]);
              setSelected(null);
            }}
            className={`w-full h-9 text-xs font-semibold transition-colors ${selected ? 'bg-primary text-primary-foreground hover:bg-primary/90 btn-glow' : 'border-brand-500/40 text-brand-600 dark:text-brand-400'}`}
          >
            {applyLabel}
          </Button>
        </div>
      ) : null}

      <div className="rounded-lg border border-border overflow-hidden bg-muted/30">
        {imageUrl ? (
          <img src={imageUrl} alt="Current" className="w-full object-cover max-h-56" />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted-foreground">
            <ImageIcon className="w-6 h-6" />
            <span className="text-xs">No image yet</span>
          </div>
        )}
      </div>

      {imageUrl && (
        <div className="space-y-2">
          <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-brand-500" /> Edit with AI
          </label>
          <div className="flex gap-2">
            <Input
              value={editInstruction}
              onChange={(e) => setEditInstruction(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') editWithAI(); }}
              placeholder="e.g. make the background brighter"
              className="h-9 text-xs"
            />
            <Button size="sm" variant="outline" className="h-9 text-xs" disabled={busy || !editInstruction.trim()} onClick={editWithAI}>
              {loading === 'edit' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Apply'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
