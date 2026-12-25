'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, ChevronRight, FileImage, Film, Folder, FolderOpen, FolderPlus, HardDrive, Loader2, MoreHorizontal, MoveRight, Pencil, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { useAskDialog } from '@/components/AskDialog';

const FILTERS = [
  { id: 'all', label: 'All files', icon: HardDrive },
  { id: 'image', label: 'Images', icon: FileImage },
  { id: 'video', label: 'Videos', icon: Film },
  { id: 'audio', label: 'Audio', icon: AudioLines },
];
const formatBytes = (bytes = 0) => {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / (1024 ** index)).toFixed(index ? 1 : 0)} ${units[index]}`;
};
const folderQuery = (folderId) => folderId || 'root';

function AssetPreview({ asset }) {
  if (asset.kind === 'image') return <img src={asset.url} alt={asset.name} className="h-full w-full object-cover" />;
  if (asset.kind === 'video') return <video src={asset.url} preload="metadata" className="h-full w-full object-cover" />;
  return <AudioLines className="h-9 w-9 text-brand-500" />;
}

export default function AssetsPage() {
  const [assets, setAssets] = useState([]);
  const [folders, setFolders] = useState([]);
  const [allFolders, setAllFolders] = useState([]);
  const [folderId, setFolderId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [moving, setMoving] = useState(false);
  const [moveTarget, setMoveTarget] = useState('');
  const inputRef = useRef(null);
  const { ask, dialog } = useAskDialog();

  const currentFolder = useMemo(() => allFolders.find((folder) => folder.id === folderId) || null, [allFolders, folderId]);
  const breadcrumbs = useMemo(() => {
    const chain = [];
    let current = currentFolder;
    while (current) {
      chain.unshift(current);
      current = allFolders.find((folder) => folder.id === current.parentId) || null;
    }
    return chain;
  }, [allFolders, currentFolder]);
  const foldersByParent = useMemo(() => allFolders.reduce((result, folder) => {
    const key = folder.parentId || 'root';
    result[key] = [...(result[key] || []), folder];
    return result;
  }, {}), [allFolders]);
  const nestedFolders = useMemo(() => {
    const result = [];
    const walk = (parentId, depth) => (foldersByParent[parentId || 'root'] || []).forEach((folder) => {
      result.push({ ...folder, depth });
      walk(folder.id, depth + 1);
    });
    walk(null, 0);
    return result;
  }, [foldersByParent]);

  const loadDirectory = useCallback(async () => {
    try {
      setLoading(true);
      const parent = folderQuery(folderId);
      const [assetsResponse, foldersResponse, allFoldersResponse] = await Promise.all([
        fetch(`/api/assets?folderId=${parent}`),
        fetch(`/api/assets/folders?parentId=${parent}`),
        fetch('/api/assets/folders?all=1'),
      ]);
      const [assetsData, foldersData, allFoldersData] = await Promise.all([assetsResponse.json(), foldersResponse.json(), allFoldersResponse.json()]);
      if (!assetsResponse.ok) throw new Error(assetsData.error || 'Could not load files');
      if (!foldersResponse.ok) throw new Error(foldersData.error || 'Could not load folders');
      if (!allFoldersResponse.ok) throw new Error(allFoldersData.error || 'Could not load folders');
      setAssets(assetsData.assets || []);
      setFolders(foldersData.folders || []);
      setAllFolders(allFoldersData.folders || []);
      setSelectedIds([]);
      setMoveTarget('');
    } catch (error) { toast.error(error.message); } finally { setLoading(false); }
  }, [folderId]);

  useEffect(() => {
    const timer = window.setTimeout(loadDirectory, 0);
    return () => window.clearTimeout(timer);
  }, [loadDirectory]);

  const uploadFiles = async (files) => {
    if (!files?.length || uploading) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append('file', file);
        form.append('folderId', folderQuery(folderId));
        const response = await fetch('/api/assets', { method: 'POST', body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Could not upload ${file.name}`);
      }
      toast.success(`${files.length} file${files.length === 1 ? '' : 's'} uploaded`);
      loadDirectory();
    } catch (error) { toast.error(error.message); } finally { setUploading(false); }
  };

  const createFolder = async () => {
    const name = await ask({ title: 'New folder', description: `Create a folder in ${currentFolder?.name || 'My Drive'}.`, placeholder: 'Folder name', confirmLabel: 'Create folder' });
    if (!name) return;
    setCreatingFolder(true);
    try {
      const response = await fetch('/api/assets/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parentId: folderQuery(folderId) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create folder');
      toast.success('Folder created');
      loadDirectory();
    } catch (error) { toast.error(error.message); } finally { setCreatingFolder(false); }
  };

  const renameFolder = async (folder) => {
    const name = await ask({ title: 'Rename folder', defaultValue: folder.name, confirmLabel: 'Rename' });
    if (!name || name === folder.name) return;
    try {
      const response = await fetch(`/api/assets/folders/${folder.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not rename folder');
      toast.success('Folder renamed');
      loadDirectory();
    } catch (error) { toast.error(error.message); }
  };

  const deleteFolder = async (folder) => {
    if (!(await ask({ title: 'Delete folder', description: `Delete the empty folder “${folder.name}”?`, input: false, destructive: true, confirmLabel: 'Delete' }))) return;
    try {
      const response = await fetch(`/api/assets/folders/${folder.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete folder');
      toast.success('Folder deleted');
      loadDirectory();
    } catch (error) { toast.error(error.message); }
  };

  const renameAsset = async (asset) => {
    const name = await ask({ title: 'Rename file', defaultValue: asset.name, confirmLabel: 'Rename' });
    if (!name || name === asset.name) return;
    try {
      const response = await fetch(`/api/assets/${asset.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not rename file');
      setAssets((current) => current.map((item) => item.id === asset.id ? data.asset : item));
    } catch (error) { toast.error(error.message); }
  };

  const deleteAsset = async (asset) => {
    if (!(await ask({ title: 'Delete file', description: `Delete “${asset.name}” permanently?`, input: false, destructive: true, confirmLabel: 'Delete file' }))) return;
    try {
      const response = await fetch(`/api/assets/${asset.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not delete file');
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      setSelectedIds((current) => current.filter((id) => id !== asset.id));
      toast.success('File deleted');
    } catch (error) { toast.error(error.message); }
  };

  const moveSelected = async () => {
    if (!selectedIds.length || moving) return;
    setMoving(true);
    try {
      await Promise.all(selectedIds.map(async (id) => {
        const response = await fetch(`/api/assets/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folderId: moveTarget || 'root' }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not move files');
      }));
      toast.success(`${selectedIds.length} file${selectedIds.length === 1 ? '' : 's'} moved`);
      loadDirectory();
    } catch (error) { toast.error(error.message); } finally { setMoving(false); }
  };

  const visibleAssets = filter === 'all' ? assets : assets.filter((asset) => asset.kind === filter);
  const toggleSelected = (id) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-background px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-500">Asset Management</p><h1 className="mt-1 text-3xl">My Drive</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">A central library for every workflow and standalone project. Organize images, videos, audio, and uploads into folders.</p></div>
          <div className="flex gap-2"><Button variant="outline" size="sm" onClick={loadDirectory} disabled={loading}><RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</Button><Button size="sm" onClick={() => inputRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Upload className="mr-1.5 h-4 w-4" />} Upload</Button></div>
        </header>
        <input ref={inputRef} type="file" multiple accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/mpeg,audio/wav" className="hidden" onChange={(event) => { uploadFiles(event.target.files); event.target.value = ''; }} />

        <div className="mt-7 grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-border bg-card p-3">
            <div className="mb-3 flex items-center justify-between px-2"><span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Folders</span><Button variant="ghost" size="icon" className="h-8 w-8" onClick={createFolder} disabled={creatingFolder} title="New folder"><FolderPlus className="h-4 w-4" /></Button></div>
            <button type="button" onClick={() => setFolderId(null)} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${!folderId ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}><HardDrive className="h-4 w-4" /> My Drive</button>
            <div className="mt-1 space-y-0.5">{nestedFolders.map((folder) => <button key={folder.id} type="button" onClick={() => setFolderId(folder.id)} style={{ paddingLeft: `${10 + folder.depth * 14}px` }} className={`flex w-full items-center gap-2 rounded-lg py-2 pr-2 text-left text-sm transition ${folderId === folder.id ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}><Folder className="h-4 w-4 shrink-0 text-brand-500" /><span className="truncate">{folder.name}</span></button>)}</div>
          </aside>

          <section onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); uploadFiles(event.dataTransfer.files); }} className="min-w-0 rounded-2xl border border-dashed border-border bg-card/50 p-4 sm:p-5">
            <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-1 overflow-x-auto text-sm"><button type="button" className="shrink-0 font-medium hover:text-brand-500" onClick={() => setFolderId(null)}>My Drive</button>{breadcrumbs.map((folder) => <span key={folder.id} className="flex shrink-0 items-center gap-1"><ChevronRight className="h-4 w-4 text-muted-foreground" /><button type="button" className="font-medium hover:text-brand-500" onClick={() => setFolderId(folder.id)}>{folder.name}</button></span>)}</div>
              <div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={createFolder} disabled={creatingFolder}><FolderPlus className="mr-1.5 h-4 w-4" /> New folder</Button><span className="hidden text-xs text-muted-foreground sm:inline">Drop files here to upload</span></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">{FILTERS.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setFilter(id)} className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs transition-colors ${filter === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}><Icon className="h-3.5 w-3.5" />{label}</button>)}</div>
            {selectedIds.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 p-2.5"><span className="text-sm font-medium">{selectedIds.length} selected</span><select value={moveTarget} onChange={(event) => setMoveTarget(event.target.value)} className="h-8 max-w-48 rounded-md border border-border bg-background px-2 text-xs"><option value="">My Drive</option>{allFolders.filter((folder) => folder.id !== folderId).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select><Button size="sm" className="h-8" onClick={moveSelected} disabled={moving}>{moving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <MoveRight className="mr-1 h-3.5 w-3.5" />} Move</Button><Button variant="ghost" size="icon" className="ml-auto h-8 w-8" onClick={() => setSelectedIds([])}><X className="h-4 w-4" /></Button></div>}
            {loading ? <div className="flex min-h-72 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div> : <>
              {folders.length > 0 && <div className="mt-5"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Folders</p><div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">{folders.map((folder) => <div key={folder.id} className="group flex items-center gap-2 rounded-xl border border-border bg-background p-3 transition hover:border-brand-500/50"><button type="button" onClick={() => setFolderId(folder.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left"><Folder className="h-5 w-5 shrink-0 text-brand-500" /><span className="truncate text-sm font-medium">{folder.name}</span></button><div className="flex opacity-0 transition group-hover:opacity-100"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => renameFolder(folder)} title="Rename folder"><Pencil className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon" className="h-7 w-7 hover:text-destructive" onClick={() => deleteFolder(folder)} title="Delete empty folder"><Trash2 className="h-3.5 w-3.5" /></Button></div></div>)}</div></div>}
              <div className="mt-5"><p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Files {filter !== 'all' && `· ${filter}`}</p>{visibleAssets.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-border/70 bg-background/50 text-center"><FolderOpen className="h-9 w-9 text-muted-foreground" /><h2 className="mt-2 text-sm">No files here yet</h2><p className="mt-1 text-xs text-muted-foreground">Upload files or drag them into this folder.</p></div> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{visibleAssets.map((asset) => <div key={asset.id} className={`group overflow-hidden rounded-xl border bg-background text-left transition hover:-translate-y-0.5 hover:shadow-lg ${selectedIds.includes(asset.id) ? 'border-brand-500 ring-1 ring-brand-500' : 'border-border hover:border-brand-500/50'}`}><button type="button" className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-muted" onClick={() => toggleSelected(asset.id)}><AssetPreview asset={asset} /><span className="absolute left-2 top-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium capitalize text-white">{asset.kind}</span><span className={`absolute right-2 top-2 h-4 w-4 rounded border ${selectedIds.includes(asset.id) ? 'border-brand-500 bg-brand-500' : 'border-white/80 bg-black/20'}`} /></button><div className="flex items-center gap-1 p-2.5"><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{asset.name}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{formatBytes(asset.size)} · {new Date(asset.createdAt).toLocaleDateString()}</p></div><div className="flex opacity-0 transition group-hover:opacity-100"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => renameAsset(asset)} title="Rename file"><Pencil className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon" className="h-7 w-7 hover:text-destructive" onClick={() => deleteAsset(asset)} title="Delete file"><Trash2 className="h-3.5 w-3.5" /></Button><a href={asset.url} target="_blank" rel="noreferrer" className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-muted" title="Open file"><MoreHorizontal className="h-3.5 w-3.5" /></a></div></div></div>)}</div>}</div>
            </>}
          </section>
        </div>
      </div>
      {dialog}
    </div>
  );
}
