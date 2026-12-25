'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock3, Facebook, Instagram, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const readJson = async (response) => {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Request failed');
  return body;
};

const platformIcon = (platform) => platform === 'instagram' ? <Instagram className="h-4 w-4" /> : <Facebook className="h-4 w-4" />;

export default function PublishingApprovalsPage() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetch('/api/publishing/posts', { cache: 'no-store' }).then(readJson);
      setPosts(result.data.posts || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const approvals = useMemo(() => posts.filter((post) => post.status === 'pending_approval' || post.status === 'pending_client'), [posts]);

  const approve = async (postId) => {
    setApprovingId(postId);
    try {
      await fetch(`/api/publishing/posts/${postId}/approve`, { method: 'POST' }).then(readJson);
      setPosts((current) => current.filter((post) => post.id !== postId));
      toast.success('Post approved and scheduled');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setApprovingId('');
    }
  };

  return (
    <main className="min-h-screen bg-background px-5 pb-14 pt-24 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col gap-5 border-b border-border pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href="/publishing" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to calendar</Link>
            <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-brand-500">CREATORAI PUBLISHING</p>
            <h1 className="mt-2 font-display text-4xl tracking-[-0.045em] text-foreground sm:text-5xl">Ready for your review.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Review every caption, image, account, and scheduled time before CreatorAI queues it for publishing.</p>
          </div>
          <Button variant="outline" onClick={refresh} disabled={loading}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}Refresh</Button>
        </header>

        <section aria-label="Posts waiting for approval" className="space-y-4">
          {!loading && !approvals.length && <Card className="border-dashed"><CardContent className="py-14 text-center"><CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" /><h2 className="mt-4 text-lg font-semibold">You are all caught up.</h2><p className="mt-2 text-sm text-muted-foreground">New posts will appear here after they are sent for approval.</p><Button asChild className="mt-6"><Link href="/publishing">Open calendar</Link></Button></CardContent></Card>}
          {loading && <Card><CardContent className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading approvals…</CardContent></Card>}
          {approvals.map((post) => <Card key={post.id} className="overflow-hidden"><div className="h-1 bg-amber-300" /><CardContent className="p-5 sm:p-6"><div className="flex flex-col gap-5 sm:flex-row sm:justify-between"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-300/10 px-2.5 py-1 text-xs font-medium text-amber-100">{platformIcon(post.platform)} Needs approval</span><span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{new Date(post.scheduledFor).toLocaleString()}</span></div><h2 className="mt-4 text-xl font-semibold">{post.title || 'Untitled post'}</h2><p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">{platformIcon(post.platform)} {post.platform === 'instagram' ? 'Instagram' : 'Facebook'} · {post.accountName || 'Connected account'}</p><p className="mt-5 whitespace-pre-wrap text-sm leading-6 text-foreground/90">{post.caption}</p></div>{post.media?.[0]?.url && <img src={post.media[0].url} alt="Post to approve" className="h-40 w-full rounded-xl border border-border object-cover sm:w-40" />}</div><div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="text-xs text-muted-foreground">Approving schedules this post for the selected account.</p><Button onClick={() => approve(post.id)} disabled={approvingId === post.id}>{approvingId === post.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}Approve & schedule</Button></div></CardContent></Card>)}
        </section>

        <p className="flex gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> Only approval actions are available here. Meta credentials and publishing permissions remain protected on the server.</p>
      </div>
    </main>
  );
}
