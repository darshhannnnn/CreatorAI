'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, Loader2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';

function AssetVault({ kind = 'image', onSelect, compact = false }) {
  const [assets, setAssets] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/assets?kind=${encodeURIComponent(kind)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load assets');
      setAssets(data.assets || []);
    } catch (error) {
      toast.error(error.message);
    }
  }, [kind]);

  useEffect(() => {
    const timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const upload = async (files) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        const response = await fetch('/api/assets', { method: 'POST', body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Upload failed');
        if (data.asset.kind === kind) onSelect?.(data.asset);
      }
      await refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5"><FolderOpen className="w-3.5 h-3.5" /> Asset vault</h3>
        <button type="button" onClick={() => inputRef.current?.click()} className="text-xs text-brand-500 hover:underline">Upload</button>
      </div>
      <input ref={inputRef} type="file" multiple accept={kind === 'image' ? 'image/png,image/jpeg,image/webp' : kind === 'video' ? 'video/mp4,video/webm' : 'audio/mpeg,audio/wav'} className="hidden" onChange={(event) => { upload(event.target.files); event.target.value = ''; }} />
      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); upload(event.dataTransfer.files); }}
        className="rounded-lg border border-dashed border-border p-2 min-h-20 bg-muted/20"
      >
        {busy ? <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</div>
          : assets.length === 0 ? <div className="text-xs text-muted-foreground flex items-center gap-2"><Upload className="w-4 h-4" /> Drop {kind}s here or upload</div>
            : <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
              {assets.map((asset) => (
                <button key={asset.id} type="button" title={`Use ${asset.name}`} onClick={() => onSelect?.(asset)} className="rounded-md overflow-hidden border border-border text-left hover:border-brand-500 min-w-0">
                  {kind === 'image' ? <img src={asset.url} alt="" loading="lazy" className="w-full h-16 object-cover" />
                    : kind === 'video' ? <video src={asset.url} preload="none" className="w-full h-16 object-cover" />
                      : <div className="h-16 flex items-center justify-center text-xs">Audio</div>}
                  <span className="block px-1 py-1 text-[10px] truncate text-foreground/75">{asset.name}</span>
                </button>
              ))}
            </div>}
      </div>
    </section>
  );
}

export default memo(AssetVault);
