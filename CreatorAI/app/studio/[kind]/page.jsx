'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, Heart, Image as ImageIcon, Loader2, MessageCircle, MoreHorizontal, Pencil, Plus, Send, Share2, Sparkles, ThumbsUp, Video } from 'lucide-react';
import toast from 'react-hot-toast';
import AppNav from '@/components/AppNav';
import VideoStudio from '@/components/studio/VideoStudio';
import PhotoStudio from '@/components/studio/PhotoStudio';
import AssetVault from '@/components/studio/AssetVault';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import HookGenerator from '@/components/hooks/HookGenerator';

const IMAGE_SIZES = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1280, 720] };

function PostMedia({ imageUrl, onEdit }) {
  return (
    <button type="button" className="group relative block aspect-square w-full overflow-hidden bg-[#eef0f4] text-[#8b93a5]" onClick={onEdit} title="Open manual image editor">
      {imageUrl ? <img src={imageUrl} alt="Generated post preview. Click to edit manually." className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" /> : <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs font-medium"><ImageIcon className="h-9 w-9" /><span>Your generated image will appear here</span></span>}
    </button>
  );
}

const PREVIEW_PLATFORMS = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'story', label: 'Story' },
  { id: 'facebook', label: 'Facebook' },
];

function StoryPreview({ imageUrl, onEdit }) {
  return (
    <article className="relative mx-auto aspect-[9/16] w-full max-w-[320px] overflow-hidden rounded-[22px] bg-black text-white shadow-[0_24px_50px_-24px_rgba(0,0,0,.7)]">
      <button type="button" className="group absolute inset-0 block" onClick={onEdit} title="Open manual image editor">
        {imageUrl ? <img src={imageUrl} alt="Story preview. Click to edit manually." className="h-full w-full object-cover" /> : <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs font-medium text-white/60"><ImageIcon className="h-9 w-9" /><span>Your story image will appear here</span></span>}
      </button>
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-3 pb-8 pt-2.5">
        <div className="flex gap-1"><span className="h-0.5 flex-1 rounded-full bg-white" /><span className="h-0.5 flex-1 rounded-full bg-white/40" /><span className="h-0.5 flex-1 rounded-full bg-white/40" /></div>
        <div className="mt-2.5 flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#f4b04f] via-[#e84778] to-[#6847d8] text-[10px] font-bold ring-2 ring-white/80">C</div>
          <p className="text-xs font-semibold">creatorai</p><p className="text-[11px] text-white/70">2h</p>
          <MoreHorizontal className="ml-auto h-4 w-4" />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/55 to-transparent px-3 pb-3 pt-8">
        <div className="flex-1 rounded-full border border-white/70 px-3 py-1.5 text-[11px] text-white/85">Send message</div>
        <Heart className="h-5 w-5" /><Send className="h-5 w-5 -rotate-12" />
      </div>
    </article>
  );
}

function SocialPostPreview({ platform, imageUrl, onEdit }) {
  const isInstagram = platform === 'instagram';

  if (platform === 'story') return <StoryPreview imageUrl={imageUrl} onEdit={onEdit} />;

  if (isInstagram) {
    return (
      <article className="w-full overflow-hidden rounded-xl border border-[#dbdfe7] bg-white text-[#15171b] shadow-sm">
        <header className="flex items-center justify-between px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f4b04f] via-[#e84778] to-[#6847d8] text-xs font-bold text-white ring-2 ring-white">C</div>
            <div className="min-w-0"><p className="truncate text-xs font-bold">creatorai</p><p className="truncate text-[10px] text-[#737780]">CreatorAI Studio</p></div>
          </div>
          <MoreHorizontal className="h-5 w-5 text-[#4a4d55]" />
        </header>
        <PostMedia imageUrl={imageUrl} onEdit={onEdit} />
        <div className="px-3 pb-3 pt-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3.5"><Heart className="h-[22px] w-[22px] stroke-[1.8]" /><MessageCircle className="h-[22px] w-[22px] stroke-[1.8]" /><Send className="h-[21px] w-[21px] -rotate-12 stroke-[1.8]" /></div>
            <Bookmark className="h-[21px] w-[21px] stroke-[1.8]" />
          </div>
          <p className="mt-2.5 text-[11px] font-bold">1,284 likes</p>
          <p className="mt-1 text-[11px] leading-4"><span className="font-bold">creatorai</span> Your next idea, brought to life with AI.</p>
          <p className="mt-1.5 text-[10px] text-[#8b8e96]">View all 56 comments</p>
          <div className="mt-2.5 border-t border-[#eceef2] pt-2.5 text-[11px] text-[#8b8e96]">Add a comment...</div>
        </div>
      </article>
    );
  }

  return (
    <article className="w-full overflow-hidden rounded-xl border border-[#d6dce6] bg-[#f0f2f5] text-[#1c1e21] shadow-sm">
      <header className="flex items-center justify-between bg-white px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1877f2] text-sm font-bold text-white">C</div>
          <div className="min-w-0"><p className="truncate text-xs font-bold">CreatorAI</p><p className="text-[10px] text-[#65676b]">Just now · 🌐</p></div>
        </div>
        <MoreHorizontal className="h-5 w-5 text-[#65676b]" />
      </header>
      <div className="bg-white px-3 pb-2.5 text-[11px] leading-4">Your next idea, brought to life with AI.</div>
      <PostMedia imageUrl={imageUrl} onEdit={onEdit} />
      <div className="bg-white px-3 pb-3 pt-2.5">
        <div className="flex items-center justify-between border-b border-[#e4e6eb] pb-2 text-[10px] text-[#65676b]"><span className="inline-flex items-center gap-1"><span className="grid h-4 w-4 place-items-center rounded-full bg-[#1877f2]"><ThumbsUp className="h-2.5 w-2.5 fill-white text-white" /></span> 73</span><span>12 comments · 9 shares</span></div>
        <div className="grid grid-cols-3 pt-1.5 text-[11px] font-semibold text-[#65676b]"><span className="flex items-center justify-center gap-1.5 py-1"><ThumbsUp className="h-3.5 w-3.5" /> Like</span><span className="flex items-center justify-center gap-1.5 py-1"><MessageCircle className="h-3.5 w-3.5" /> Comment</span><span className="flex items-center justify-center gap-1.5 py-1"><Share2 className="h-3.5 w-3.5" /> Share</span></div>
      </div>
    </article>
  );
}

function StudioDrafts({ kind, drafts, activeId, onOpen, className = '', variant = 'strip' }) {
  const isImageStudio = kind === 'images';
  const Icon = isImageStudio ? ImageIcon : Video;
  const title = isImageStudio ? 'Image drafts' : 'Video drafts';
  const projectLabel = isImageStudio ? 'Image project' : 'Video project';

  return (
    <section className={`rounded-xl border border-border bg-card/70 p-2.5 ${className}`} aria-label={title}>
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{title}</h2>
        <span className="text-[10px] tabular-nums text-muted-foreground">{drafts.length}</span>
      </div>
      <div className={variant === 'sidebar' ? 'flex max-h-[calc(100vh-10rem)] flex-col gap-2 overflow-y-auto pb-0.5' : 'flex max-h-32 gap-2 overflow-x-auto overflow-y-auto pb-0.5'}>
        {drafts.length === 0 ? <p className="px-1 py-2 text-xs text-muted-foreground">No drafts yet.</p> : drafts.map((draft) => {
          const updated = draft.updatedAt ? new Date(draft.updatedAt) : null;
          const updatedLabel = updated && !Number.isNaN(updated.getTime()) ? updated.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Draft';
          return (
            <button key={draft._id} type="button" onClick={() => onOpen(draft)} className={`${variant === 'sidebar' ? 'w-full shrink-0' : 'min-w-0 flex-1'} rounded-lg border px-2.5 py-2 text-left transition-colors ${draft._id === activeId ? 'border-brand-500/55 bg-brand-500/10' : 'border-border bg-background/60 hover:border-brand-500/40 hover:bg-muted/50'}`}>
              <span className="mb-1.5 flex items-center gap-1.5 text-brand-500"><Icon className="h-3.5 w-3.5" /><span className="text-[10px] font-medium">Draft</span></span>
              <span className="block truncate text-xs font-semibold text-foreground">{draft.name || projectLabel}</span>
              <span className="mt-0.5 block text-[10px] text-muted-foreground">Updated {updatedLabel}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function StandaloneStudio() {
  const { kind } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [workflow, setWorkflow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([]);
  const [currentImage, setCurrentImage] = useState(null);
  const [platform, setPlatform] = useState('instagram');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [drafts, setDrafts] = useState([]);

  const load = useCallback(async () => {
    if (!['images', 'videos'].includes(kind)) return;
    try {
      const id = searchParams.get('id');
      const response = await fetch(`/api/studio/workspace?kind=${kind}${id ? `&id=${encodeURIComponent(id)}` : ''}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open studio');
      setDrafts(data.drafts || []);
      if (data.workflow) {
        setWorkflow(data.workflow);
        if (kind === 'videos' && id) setEditorOpen(true);
        if (kind === 'images') setCurrentImage(data.workflow.nodes?.[0]?.data?.studio?.background?.imageUrl || null);
      } else {
        const created = await fetch('/api/studio/workspace', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }),
        });
        const body = await created.json();
        if (!created.ok) throw new Error(body.error || 'Could not create studio project');
        setWorkflow(body.workflow);
        setDrafts((items) => [body.workflow, ...items]);
        if (kind === 'videos') setEditorOpen(true);
        router.replace(`/studio/${kind}?id=${body.workflow._id}`);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [kind, router, searchParams]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const newProject = async () => {
    const response = await fetch('/api/studio/workspace', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }),
    });
    const data = await response.json();
    if (!response.ok) { toast.error(data.error || 'Could not create project'); return; }
    setWorkflow(data.workflow);
    setDrafts((items) => [data.workflow, ...items]);
    setCurrentImage(null);
    setMessages([]);
    setEditorOpen(kind === 'videos');
    router.replace(`/studio/${kind}?id=${data.workflow._id}`);
  };

  const openDraft = (draft) => {
    setWorkflow(draft);
    setCurrentImage(draft.nodes?.[0]?.data?.studio?.background?.imageUrl || null);
    setEditorOpen(kind === 'videos');
    router.replace(`/studio/${kind}?id=${draft._id}`);
  };

  const updateNode = (nodeId, data) => setWorkflow((current) => ({
    ...current,
    nodes: current.nodes.map((node) => node.id === nodeId ? { ...node, data: { ...node.data, ...data } } : node),
  }));

  const handleImageStudioChange = (nodeId, data) => {
    updateNode(nodeId, data);
    if (data?.studio?.background?.imageUrl) setCurrentImage(data.studio.background.imageUrl);
  };

  const generatePlan = async (brief) => {
    if (!brief?.trim() || !workflow) throw new Error('Describe the video first');
    const saved = await fetch('/api/creatorai/workflows/save', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workflowId: workflow._id, updates: { brief: brief.slice(0, 4000) } }),
    });
    const savedData = await saved.json();
    if (!saved.ok) throw new Error(savedData.error || 'Could not save brief');
    const result = await fetch('/api/creatorai/workflows/execute', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workflowId: workflow._id, singleAgentId: workflow.nodes[0].id }),
    });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || 'Could not plan scenes');
    setWorkflow((current) => ({ ...current, brief, nodes: current.nodes.map((node) =>
      node.id === current.nodes[0].id ? { ...node, data: data.nodeData } : node) }));
  };

  const openManualEditor = async (imageUrl) => {
    if (!workflow) return;
    const [width, height] = IMAGE_SIZES[aspectRatio];
    const current = workflow.nodes[0].data.studio;
    const studio = current?.version === 2 ? {
      ...current, aspectRatio, width, height,
      background: { ...current.background, imageUrl },
    } : {
      version: 2, aspectRatio, width, height, elements: [], conceptIndex: null,
      background: { color: '#111827', imageUrl, zoom: 1, offsetX: 0, offsetY: 0,
        rotation: 0, flipX: false, flipY: false,
        adjustments: { brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: false, sepia: false } },
    };
    const response = await fetch('/api/creatorai/workflows/studio', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workflowId: workflow._id, nodeId: workflow.nodes[0].id, studio }),
    });
    const data = await response.json();
    if (!response.ok) { toast.error(data.error || 'Could not open image editor'); return; }
    updateNode(workflow.nodes[0].id, { studio: data.studio });
    setEditorOpen(true);
  };

  const sendPrompt = async () => {
    const instruction = prompt.trim();
    if (!instruction || busy || !workflow) return;
    setBusy(true);
    setMessages((items) => [...items, { role: 'user', text: instruction }]);
    setPrompt('');
    try {
      const response = await fetch('/api/creatorai/generate-image', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: instruction.slice(0, 2000), aspectRatio, count: 1,
          sourceImageUrl: currentImage || undefined, workflowId: workflow._id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Image generation failed');
      const imageUrl = data.imageUrl;
      setCurrentImage(imageUrl);
      setMessages((items) => [...items, { role: 'assistant', text: 'Image ready. Click the preview to edit it manually.', imageUrl }]);
    } catch (error) {
      setMessages((items) => [...items, { role: 'assistant', text: error.message }]);
    } finally {
      setBusy(false);
    }
  };

  const startPublishing = () => {
    if (!currentImage) return;
    const params = new URLSearchParams({ asset: currentImage, platform: platform === 'facebook' ? 'facebook' : 'instagram' });
    router.push(`/publishing?${params.toString()}`);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Opening studio...</div>;
  if (!workflow) return <div className="min-h-screen flex items-center justify-center"><Button onClick={load}>Retry opening studio</Button></div>;
  const node = workflow.nodes[0];

  if (kind === 'videos') return (
    <div className="min-h-screen bg-background px-3 pb-3 pt-[88px]">
      <AppNav />
      <main className="mx-auto grid w-full max-w-6xl gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <StudioDrafts kind={kind} drafts={drafts} activeId={workflow._id} onOpen={openDraft} variant="sidebar" className="min-h-[280px]" />
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-4"><div><h1 className="text-xl">Video Studio</h1><p className="mt-1 text-sm text-muted-foreground">Open a draft to continue editing scenes, captions, and clips.</p></div><Button onClick={newProject} className="shrink-0"><Plus className="mr-2 h-4 w-4" /> New video</Button></div>
          <div className="mt-7 rounded-xl border border-border bg-muted/[0.16] p-5"><p className="text-sm font-medium text-foreground">{workflow.name || 'Current video project'}</p><p className="mt-1 text-xs text-muted-foreground">Open this draft to continue editing scenes, captions, and clips.</p><Button className="mt-4" onClick={() => setEditorOpen(true)}><Video className="mr-2 h-4 w-4" /> Open Video Studio</Button></div>
        </section>
      </main>
      <VideoStudio isOpen={editorOpen} onClose={() => { setEditorOpen(false); router.replace('/studio/videos'); }}
        workflow={workflow} node={node} onNodeDataChange={updateNode} onGeneratePlan={generatePlan} />
    </div>
  );

  return (
    <div className="h-screen bg-background flex flex-col gap-3 overflow-hidden px-3 pb-3 pt-[88px]">
      <AppNav />
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(180px,240px)_minmax(280px,1fr)_minmax(280px,400px)] gap-3">
        <div className="flex min-h-0 flex-col gap-2">
          <Button size="sm" variant="outline" onClick={newProject} className="h-9 w-fit rounded-xl px-3.5 text-sm text-brand-500 hover:border-brand-500/40 hover:bg-brand-500/10 hover:text-brand-500"><Plus className="h-4 w-4" /> New</Button>
          <StudioDrafts kind={kind} drafts={drafts} activeId={workflow._id} onOpen={openDraft} />
          <aside className="min-h-0 flex-1 rounded-xl border border-border bg-card p-3 overflow-y-auto">
            <AssetVault kind="image" onSelect={(asset) => setCurrentImage(asset.url)} />
          </aside>
        </div>
        <main className="rounded-xl border border-border bg-card flex flex-col min-h-0">
          <div className="p-4 border-b border-border"><h1 className="text-lg flex items-center gap-2"><Sparkles className="w-5 h-5 text-brand-500" /> AI image assistant</h1><p className="text-xs text-muted-foreground">Describe a new image, or select one to edit. Safety filters are applied to each request.</p></div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && <div className="text-sm text-muted-foreground">Tell me what you want to create, or choose an image from the asset vault.</div>}
            {messages.map((message, index) => <div key={index} className={`rounded-lg p-3 text-sm max-w-xl ${message.role === 'user' ? 'ml-auto bg-brand-500/10' : 'bg-muted/50'}`}>{message.text}{message.imageUrl && <button type="button" onClick={() => openManualEditor(message.imageUrl)} className="block mt-2"><img src={message.imageUrl} alt="Generated image" className="max-h-44 rounded-md" /></button>}</div>)}
          </div>
          <div className="border-t border-border/80 bg-muted/[0.16] p-3">
            <div className="mb-3">
              <HookGenerator compact useLabel="Use in image prompt" onUseHook={(hook) => {
                setPrompt((current) => current.trim() ? `${hook}\n\n${current}` : hook);
              }} />
            </div>
            <div className="mb-2 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="image-aspect" className="font-medium text-foreground">Canvas</label>
                <select id="image-aspect" value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)} className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground shadow-sm outline-none transition-colors hover:border-brand-500/50 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15">{Object.keys(IMAGE_SIZES).map((size) => <option key={size}>{size}</option>)}</select>
                {currentImage && <button type="button" onClick={() => setCurrentImage(null)} className="font-medium text-brand-500 transition-colors hover:text-brand-500">Start new image</button>}
              </div>
              <span className="tabular-nums text-muted-foreground">{prompt.length.toLocaleString()} / 2,000</span>
            </div>
            <div className="group flex items-end gap-2 rounded-2xl border border-border bg-background p-2 shadow-sm transition-[border-color,box-shadow] focus-within:border-brand-500/65 focus-within:shadow-[0_0_0_3px_rgba(99,102,241,0.12)]">
              <Textarea value={prompt} maxLength={2000} onChange={(event) => setPrompt(event.target.value)} placeholder={currentImage ? 'Describe the changes you want to make…' : 'Describe the image you want to create…'} className="min-h-12 max-h-32 resize-none border-0 bg-transparent px-2 py-2 text-sm shadow-none placeholder:text-muted-foreground/80 focus-visible:ring-0" />
              <Button onClick={sendPrompt} disabled={busy || !prompt.trim()} size="icon" className="mb-0.5 size-10 shrink-0 rounded-xl bg-brand-500 text-white shadow-[0_8px_20px_-8px_rgba(99,102,241,.8)] hover:bg-brand-600 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none" aria-label="Generate image">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </main>
        <aside className="rounded-xl border border-border bg-card flex flex-col min-h-0 p-3">
          <div className="flex gap-2 mb-3">{PREVIEW_PLATFORMS.map(({ id, label }) => <Button key={id} size="sm" variant={platform === id ? 'default' : 'outline'} onClick={() => { setPlatform(id); if (id === 'story') setAspectRatio('9:16'); }}>{label}</Button>)}</div>
          <div className="preview-scroll flex flex-1 items-start justify-center overflow-y-auto">
            <SocialPostPreview platform={platform} imageUrl={currentImage} onEdit={() => openManualEditor(currentImage)} />
            {false && <div className="w-full max-w-sm rounded-lg border border-border overflow-hidden bg-background shadow-sm">
              <div className="p-3 text-xs font-semibold">{platform === 'instagram' ? 'Instagram' : 'Facebook'} post preview</div>
              <button type="button" className="block w-full aspect-square bg-muted/40" onClick={() => openManualEditor(currentImage)} title="Open manual image editor">
                {currentImage ? <img src={currentImage} alt="Post preview. Click to edit manually." className="w-full h-full object-cover" /> : <span className="w-full h-full flex items-center justify-center text-muted-foreground"><ImageIcon className="w-9 h-9" /></span>}
              </button>
              <div className="p-3 text-xs text-muted-foreground">Preview only · click the image for manual editing</div>
            </div>}
          </div>
          <div className="pt-3 flex gap-2"><Button variant="outline" onClick={() => openManualEditor(currentImage)}><Pencil className="w-4 h-4 mr-1" /> Manual edit</Button><Button className="ml-auto" onClick={startPublishing} disabled={!currentImage}>{platform === 'story' ? 'Share as story' : `Post to ${platform === 'instagram' ? 'Instagram' : 'Facebook'}`}</Button></div>
        </aside>
      </div>
      <PhotoStudio isOpen={editorOpen} onClose={() => setEditorOpen(false)} workflow={workflow} node={node} onNodeDataChange={handleImageStudioChange} />
    </div>
  );
}
