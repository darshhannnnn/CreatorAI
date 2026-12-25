'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CalendarClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Facebook, ImagePlus, Instagram, Link2, Loader2, Plus, RefreshCw, Send, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import HookGenerator from '@/components/hooks/HookGenerator';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const toLocalValue = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

const platformIcon = (platform, className = 'w-4 h-4') =>
  platform === 'instagram' ? <Instagram className={className} /> : <Facebook className={className} />;

const readJson = async (response) => {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Request failed');
  return body;
};

const statusStyle = (status) => {
  if (status === 'published') return 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200';
  if (status === 'failed' || status === 'cancelled') return 'border-rose-400/35 bg-rose-400/10 text-rose-200';
  if (status === 'pending_approval' || status === 'pending_client') return 'border-amber-300/35 bg-amber-300/10 text-amber-100';
  return 'border-sky-300/35 bg-sky-300/10 text-sky-100';
};

const monthLabel = (date) => date.toLocaleString(undefined, { month: 'long', year: 'numeric' });
const dateKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const calendarCells = (month) => {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
};

function PublishingContent() {
  const searchParams = useSearchParams();
  const [connections, setConnections] = useState([]);
  const [posts, setPosts] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [selectedCandidates, setSelectedCandidates] = useState(new Set());
  const [connecting, setConnecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [media, setMedia] = useState([]);
  const [importedAssetUrl, setImportedAssetUrl] = useState(null);
  const [month, setMonth] = useState(() => {
    const value = new Date();
    value.setDate(1);
    value.setHours(0, 0, 0, 0);
    return value;
  });
  const [platformFilter, setPlatformFilter] = useState('all');
  const [selectedPostId, setSelectedPostId] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    connectionId: '', title: '', caption: '', scheduledFor: toLocalValue(new Date(Date.now() + 10 * 60_000)),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  }));

  const load = useCallback(async () => {
    try {
      const [connectionsResult, postsResult] = await Promise.all([
        fetch('/api/publishing/connections').then(readJson),
        fetch('/api/publishing/posts').then(readJson)
      ]);
      const nextConnections = connectionsResult.data.connections;
      const requestedPlatform = searchParams.get('platform');
      setConnections(nextConnections);
      setPosts(postsResult.data.posts);
      setForm((current) => {
        const requestedConnection = requestedPlatform ? nextConnections.find((item) => item.platform === requestedPlatform) : null;
        if (requestedConnection) return { ...current, connectionId: requestedConnection.id };
        return current.connectionId || !nextConnections.length ? current : { ...current, connectionId: nextConnections[0].id };
      });
    } catch (error) {
      toast.error(error.message);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const meta = searchParams.get('meta');
    if (!meta?.startsWith('select:')) return;
    const sessionId = meta.slice('select:'.length);
    fetch(`/api/publishing/meta/sessions/${encodeURIComponent(sessionId)}`)
      .then(readJson)
      .then((result) => setCandidates(result.data.candidates || []))
      .catch((error) => toast.error(error.message));
  }, [searchParams]);

  useEffect(() => {
    const assetUrl = searchParams.get('asset');
    if (!assetUrl || media.length || importedAssetUrl === assetUrl) return;
    const importAsset = async () => {
      setUploading(true);
      try {
        const payload = new FormData();
        payload.append('assetUrl', assetUrl);
        const result = await fetch('/api/publishing/media', { method: 'POST', body: payload }).then(readJson);
        setMedia([result.data]);
        setImportedAssetUrl(assetUrl);
        toast.success('CreatorAI image ready for publishing');
      } catch (error) {
        toast.error(error.message);
      } finally {
        setUploading(false);
      }
    };
    void importAsset();
  }, [importedAssetUrl, media.length, searchParams]);

  const activeConnection = useMemo(() => connections.find((connection) => connection.id === form.connectionId) || null, [connections, form.connectionId]);
  const filteredPosts = useMemo(
    () => posts.filter((post) => platformFilter === 'all' || post.platform === platformFilter),
    [platformFilter, posts]
  );
  const postsByDay = useMemo(() => {
    const grouped = new Map();
    for (const post of filteredPosts) {
      const date = new Date(post.scheduledFor);
      if (Number.isNaN(date.getTime())) continue;
      const key = dateKey(date);
      grouped.set(key, [...(grouped.get(key) || []), post]);
    }
    return grouped;
  }, [filteredPosts]);

  const startConnection = async () => {
    setConnecting(true);
    try {
      const result = await fetch('/api/publishing/meta/connect', { method: 'POST' }).then(readJson);
      window.location.assign(result.data.url);
    } catch (error) {
      toast.error(error.message);
      setConnecting(false);
    }
  };

  const toggleCandidate = (candidate) => {
    const key = `${candidate.platform}:${candidate.id}`;
    setSelectedCandidates((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const saveConnections = async () => {
    const meta = searchParams.get('meta');
    const sessionId = meta?.startsWith('select:') ? meta.slice('select:'.length) : null;
    if (!sessionId || selectedCandidates.size === 0) return;
    setSaving(true);
    try {
      const accounts = candidates.filter((candidate) => selectedCandidates.has(`${candidate.platform}:${candidate.id}`)).map(({ platform, id }) => ({ platform, id }));
      await fetch(`/api/publishing/meta/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accounts })
      }).then(readJson);
      setCandidates([]);
      window.history.replaceState({}, '', '/publishing');
      await load();
      toast.success('Publishing accounts connected');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const uploadImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const payload = new FormData();
      payload.append('file', file);
      const result = await fetch('/api/publishing/media', { method: 'POST', body: payload }).then(readJson);
      setMedia([result.data]);
      toast.success('Image ready for publishing');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const createPost = async (event) => {
    event.preventDefault();
    if (!activeConnection) return toast.error('Connect and choose an account first');
    if (activeConnection.platform === 'instagram' && media.length !== 1) return toast.error('Instagram needs one image');
    setSaving(true);
    try {
      await fetch('/api/publishing/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, media, scheduledFor: new Date(form.scheduledFor).toISOString() })
      }).then(readJson);
      setForm((current) => ({ ...current, title: '', caption: '', scheduledFor: toLocalValue(new Date(Date.now() + 10 * 60_000)) }));
      setMedia([]);
      await load();
      setComposerOpen(false);
      toast.success('Post sent for approval');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const approvePost = async (postId) => {
    try {
      await fetch(`/api/publishing/posts/${postId}/approve`, { method: 'POST' }).then(readJson);
      await load();
      toast.success('Post approved and scheduled');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const cancelPost = async (postId) => {
    setCancellingId(postId);
    try {
      await fetch(`/api/publishing/posts/${postId}`, { method: 'DELETE' }).then(readJson);
      await load();
      toast.success('Scheduled post cancelled');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCancellingId(null);
    }
  };

  const openComposer = () => {
    setComposerOpen(true);
  };

  const startPostForDate = (date) => {
    const suggested = new Date(date);
    suggested.setHours(10, 0, 0, 0);
    setForm((current) => ({ ...current, scheduledFor: toLocalValue(suggested) }));
    setComposerOpen(true);
  };

  const today = dateKey(new Date());

  return (
    <main className="min-h-screen bg-background px-5 pb-14 pt-24 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 border-b border-border pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-brand-500">CREATORAI PUBLISHING</p>
            <h1 className="mt-2 font-display text-4xl tracking-[-0.045em] text-foreground sm:text-5xl">Your content calendar.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Schedule real Facebook and Instagram posts, keep approvals visible, and see your publishing week at a glance.</p>
          </div>
          <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/publishing/approvals"><CheckCircle2 className="mr-2 h-4 w-4" /> Approvals</Link></Button><Button variant="outline" onClick={openComposer}><Plus className="mr-2 h-4 w-4" /> New post</Button><Button onClick={startConnection} disabled={connecting}><Link2 className="mr-2 w-4 h-4" />{connecting ? 'Opening Meta…' : 'Connect Facebook & Instagram'}</Button></div>
        </header>

        <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create a post</DialogTitle>
              <DialogDescription>Choose where it goes, add the image and caption, then choose its publishing time. Every post is sent to CreatorAI approval before it can publish.</DialogDescription>
            </DialogHeader>
            <form className="space-y-5" onSubmit={createPost}>
              <label className="block text-sm font-medium">Publishing account
                <select className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5" value={form.connectionId} onChange={(event) => setForm((current) => ({ ...current, connectionId: event.target.value }))}>
                  <option value="">Choose an account</option>
                  {connections.map((connection) => <option key={connection.id} value={connection.id}>{connection.platform === 'instagram' ? 'Instagram' : 'Facebook'} · {connection.accountName}</option>)}
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
                <label className="block text-sm font-medium">Internal title<Input autoFocus className="mt-1.5" value={form.title} maxLength={200} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="October launch post" /></label>
                <label className="block text-sm font-medium">Publish time<Input className="mt-1.5" type="datetime-local" value={form.scheduledFor} onChange={(event) => setForm((current) => ({ ...current, scheduledFor: event.target.value }))} required /></label>
              </div>
              <HookGenerator compact useLabel="Use in caption" onUseHook={(hook) => setForm((current) => ({ ...current, caption: current.caption.trim() ? `${hook}\n\n${current.caption}` : hook }))} />
              <label className="block text-sm font-medium">Caption<Textarea className="mt-1.5 min-h-36" value={form.caption} maxLength={5000} onChange={(event) => setForm((current) => ({ ...current, caption: event.target.value }))} placeholder="Write the post caption…" required /></label>
              <div className="rounded-xl border border-dashed border-border bg-muted/30 p-4">
                <p className="text-sm font-medium">Post image</p>
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ImagePlus className="h-4 w-4" />{uploading ? 'Uploading image…' : media.length ? 'Replace image' : 'Upload image'}<input className="hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} /></label>
                {media[0] && <img className="mt-4 h-40 w-40 rounded-lg border border-border object-cover" src={media[0].url} alt="Selected publishing asset" />}
                {activeConnection?.platform === 'instagram' && <p className="mt-3 text-xs text-muted-foreground">Instagram requires exactly one image.</p>}
              </div>
              <DialogFooter className="gap-2 sm:gap-0"><Button type="button" variant="outline" onClick={() => setComposerOpen(false)}>Cancel</Button><Button type="submit" disabled={saving || !form.connectionId || !form.caption.trim()}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Send for approval</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {candidates.length > 0 && (
          <Card className="border-brand-300">
            <CardHeader><CardTitle>Choose the accounts to connect</CardTitle><CardDescription>Only accounts Meta granted to you are shown. Tokens stay protected on the server.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {candidates.map((candidate) => {
                const key = `${candidate.platform}:${candidate.id}`;
                return <label key={key} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3">
                  <input type="checkbox" checked={selectedCandidates.has(key)} disabled={!candidate.canPost} onChange={() => toggleCandidate(candidate)} />
                  {platformIcon(candidate.platform)}
                  <span className="font-medium">{candidate.name}</span>
                  <span className="text-sm text-muted-foreground">{candidate.platform === 'instagram' ? `@${candidate.username || 'instagram'}` : 'Facebook Page'}</span>
                  {!candidate.canPost && <span className="ml-auto text-sm text-destructive">No publishing permission</span>}
                </label>;
              })}
              <Button onClick={saveConnections} disabled={saving || selectedCandidates.size === 0}>{saving ? <Loader2 className="mr-2 w-4 h-4 animate-spin" /> : <CheckCircle2 className="mr-2 w-4 h-4" />}Save connected accounts</Button>
            </CardContent>
          </Card>
        )}

        <section className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[0_24px_70px_-44px_rgba(0,0,0,.8)]" aria-labelledby="calendar-heading">
          <div className="flex flex-col gap-4 border-b border-border px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/10 text-brand-500"><CalendarDays className="h-5 w-5" /></span><div><p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Schedule</p><h2 id="calendar-heading" className="mt-0.5 text-xl font-semibold">{monthLabel(month)}</h2></div></div>
            <div className="flex flex-wrap items-center gap-2"><div className="inline-flex rounded-full border border-border bg-muted/40 p-1">{[['all', 'All'], ['instagram', 'Instagram'], ['facebook', 'Facebook']].map(([value, label]) => <button key={value} type="button" onClick={() => setPlatformFilter(value)} className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${platformFilter === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>)}</div><Button size="icon" variant="outline" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button><Button size="icon" variant="outline" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button><Button size="sm" variant="outline" onClick={load}><RefreshCw className="mr-2 h-3.5 w-3.5" /> Refresh</Button></div>
          </div>
          <div className="overflow-x-auto"><div className="min-w-[760px] p-3 sm:p-5"><div className="grid grid-cols-7 border-b border-border text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="pb-3">{day}</div>)}</div><div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-border">{calendarCells(month).map((date) => { const key = dateKey(date); const scheduled = postsByDay.get(key) || []; const outside = date.getMonth() !== month.getMonth(); return <button key={date.toISOString()} type="button" onClick={() => startPostForDate(date)} className={`min-h-32 border-b border-r border-border p-2.5 text-left transition hover:bg-muted/50 ${outside ? 'bg-muted/25 text-muted-foreground' : 'bg-card'}`}><span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${key === today ? 'bg-brand-500 text-white' : ''}`}>{date.getDate()}</span><div className="mt-2 space-y-1">{scheduled.slice(0, 3).map((post) => <span key={post.id} onClick={(event) => { event.stopPropagation(); setSelectedPostId(post.id); }} className={`flex w-full items-center gap-1.5 truncate rounded-md border px-1.5 py-1 text-[10px] font-medium ${statusStyle(post.status)} ${selectedPostId === post.id ? 'ring-1 ring-foreground/60' : ''}`}>{platformIcon(post.platform, 'h-3 w-3 shrink-0')}<span className="truncate">{post.title || 'Untitled post'}</span></span>)}{scheduled.length > 3 && <span className="block px-1 text-[10px] text-muted-foreground">+{scheduled.length - 3} more</span>}</div></button>; })}</div></div></div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-5 py-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-300" /> Needs approval</span><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-sky-300" /> Scheduled</span><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-300" /> Published</span><span className="ml-auto">Click a day to schedule a post.</span></div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card>
            <CardHeader><CardTitle>Ready to schedule?</CardTitle><CardDescription>Use New post above, or click any calendar day to prefill its date.</CardDescription></CardHeader>
            <CardContent><Button onClick={openComposer}><Plus className="mr-2 h-4 w-4" /> Create a post</Button><p className="mt-4 text-xs leading-5 text-muted-foreground">You choose the Facebook or Instagram account, caption, image, and time in one place. Posts are sent for approval before publishing.</p></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Connected accounts</CardTitle><CardDescription>Publishing credentials are never shown here.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {!connections.length && <p className="text-sm text-muted-foreground">No account connected yet.</p>}
              {connections.map((connection) => <div key={connection.id} className="flex items-center gap-3 rounded-lg border border-border p-3">{platformIcon(connection.platform)}<div className="min-w-0"><p className="truncate font-medium">{connection.accountName}</p><p className="text-xs text-muted-foreground">{connection.platform === 'instagram' ? `@${connection.username || 'instagram'}` : 'Facebook Page'} · {connection.status}</p></div></div>)}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>Publishing queue</CardTitle><CardDescription>Manage scheduled and published posts. Posts waiting for approval are reviewed on the approvals page.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {!posts.length && <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center"><Sparkles className="mx-auto h-5 w-5 text-brand-500" /><p className="mt-3 text-sm font-medium">Nothing scheduled yet</p><p className="mt-1 text-xs text-muted-foreground">Choose a day in the calendar to begin.</p></div>}
            {posts.map((post) => <div key={post.id} onClick={() => setSelectedPostId(post.id)} className={`flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition sm:flex-row sm:items-center sm:justify-between ${selectedPostId === post.id ? 'border-brand-500/60 bg-brand-500/5' : 'border-border hover:border-brand-500/30'}`}><div className="min-w-0"><div className="flex items-center gap-2">{platformIcon(post.platform)}<p className="font-medium">{post.title || 'Untitled post'}</p><span className={`rounded-full border px-2 py-0.5 text-xs ${statusStyle(post.status)}`}>{post.status.replace('_', ' ')}</span></div><p className="mt-1 truncate text-sm text-muted-foreground">{post.caption}</p><p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="w-3 h-3" />{new Date(post.scheduledFor).toLocaleString()}</p></div><div className="flex flex-wrap gap-2">{['pending_approval', 'approved', 'queued'].includes(post.status) && <Button size="sm" variant="outline" disabled={cancellingId === post.id} onClick={(event) => { event.stopPropagation(); cancelPost(post.id); }}>{cancellingId === post.id ? 'Cancelling…' : 'Cancel'}</Button>}{post.platformUrl && <Button asChild size="sm" variant="outline"><a href={post.platformUrl} target="_blank" rel="noreferrer">Open post</a></Button>}</div></div>)}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

export default function PublishingPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background p-8 text-muted-foreground">Loading publishing…</main>}>
      <PublishingContent />
    </Suspense>
  );
}
