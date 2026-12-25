'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ExternalLink, Loader2, Pencil, RefreshCw, Save, Send, ShieldCheck, XCircle } from 'lucide-react';
import PublishingNav from '@/components/publishing/PublishingNav';

const initialDateTime = () => {
  const value = new Date(Date.now() + 10 * 60 * 1000);
  value.setSeconds(0, 0);
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
};

const localDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const canManagePost = (status) =>
  ['pending_approval', 'pending_client', 'approved', 'queued', 'failed'].includes(status);

export default function MetaPublishPage() {
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [platform, setPlatform] = useState('facebook');
  const [media, setMedia] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState('CreatorAI Facebook test');
  const [caption, setCaption] = useState('');
  const [scheduledFor, setScheduledFor] = useState(initialDateTime);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [records, setRecords] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [editingId, setEditingId] = useState('');

  const refreshStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/publishing/sayso/drafts', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not refresh publishing status');
      setRecords(data.data || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/publishing/sayso/options', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load publishing accounts');
        return data.data?.clients || [];
      })
      .then((nextClients) => {
        if (cancelled) return;
        setClients(nextClients);
        const first = nextClients.find((client) => client.facebookAccounts?.length);
        setClientId(first?.id || '');
        setAccountId(first?.facebookAccounts?.[0]?.id || '');
      })
      .catch((requestError) => !cancelled && setError(requestError.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshStatus(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshStatus]);

  const selectedClient = useMemo(
    () => clients.find((client) => client.id === clientId),
    [clients, clientId]
  );
  const accounts = selectedClient?.[platform === 'instagram' ? 'instagramAccounts' : 'facebookAccounts'] || [];

  const changeClient = (nextClientId) => {
    setClientId(nextClientId);
    const client = clients.find((item) => item.id === nextClientId);
    setAccountId(client?.[platform === 'instagram' ? 'instagramAccounts' : 'facebookAccounts']?.[0]?.id || '');
    setMedia([]);
  };

  const changePlatform = (nextPlatform) => {
    setPlatform(nextPlatform);
    setAccountId(selectedClient?.[nextPlatform === 'instagram' ? 'instagramAccounts' : 'facebookAccounts']?.[0]?.id || '');
    setMedia([]);
  };

  const uploadImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !clientId) return;
    setUploading(true); setError('');
    try {
      const form = new FormData(); form.append('saySoClientId', clientId); form.append('file', file);
      const response = await fetch('/api/publishing/sayso/media', { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not upload image');
      setMedia([data.data.media]);
    } catch (uploadError) { setError(uploadError.message); } finally { setUploading(false); }
  };

  const submit = async (event) => {
    event.preventDefault();
    const publishAt = new Date(scheduledFor);
    if (Number.isNaN(publishAt.getTime()) || publishAt.getTime() <= Date.now()) {
      setError('Choose a publish time in the future.');
      return;
    }

    setSubmitting(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch('/api/publishing/sayso/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          saySoClientId: clientId,
          socialAccountId: accountId,
          platform,
          media,
          title,
          caption,
          scheduledFor: publishAt.toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create the publishing draft');
      setResult(data.duplicate ? 'This exact draft already exists.' : 'Sent for approval.');
      if (data.record) {
        setRecords((current) => [data.record, ...current.filter((record) => record.publicationId !== data.record.publicationId)]);
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const replaceRecord = (record) => {
    if (!record) return;
    setRecords((current) => current.map((item) =>
      item.publicationId === record.publicationId ? record : item
    ));
  };

  const reschedule = async (event, record) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const scheduledFor = form.get('scheduledFor');
    const publishAt = new Date(scheduledFor);
    if (typeof scheduledFor !== 'string' || Number.isNaN(publishAt.getTime()) || publishAt <= new Date()) {
      setError('Choose a publish time in the future.');
      return;
    }

    const actionId = `${record.publicationId}:schedule`;
    setUpdatingId(actionId);
    setError('');
    setResult(null);
    try {
      const response = await fetch(`/api/publishing/sayso/drafts/${record.publicationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scheduledFor: publishAt.toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not reschedule the post');
      replaceRecord(data.record);
      setResult('Schedule updated.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingId('');
    }
  };

  const cancelPost = async (record) => {
    if (!window.confirm(`Cancel “${record.title}”? It will not be published.`)) return;

    const actionId = `${record.publicationId}:cancel`;
    setUpdatingId(actionId);
    setError('');
    setResult(null);
    try {
      const response = await fetch(`/api/publishing/sayso/drafts/${record.publicationId}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not cancel the post');
      replaceRecord(data.record);
      setResult('Post cancelled.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingId('');
    }
  };

  const saveCaption = async (event, record) => {
    event.preventDefault();
    const caption = new FormData(event.currentTarget).get('caption');
    if (typeof caption !== 'string' || !caption.trim()) {
      setError('Enter a caption before saving.');
      return;
    }

    const actionId = `${record.publicationId}:caption`;
    setUpdatingId(actionId);
    setError('');
    setResult(null);
    try {
      const response = await fetch(`/api/publishing/sayso/drafts/${record.publicationId}/caption`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caption })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update the caption');
      replaceRecord(data.record);
      setEditingId('');
      setResult(data.message || 'Caption updated.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-brand-500">CreatorAI Publishing Center</p>
            <h1 className="text-3xl sm:text-4xl">Posts</h1>
            <p className="mt-3 max-w-xl text-slate-300">Create a Facebook or Instagram post, track it, and send it for approval. Nothing publishes until it is approved.</p>
          </div>
          <PublishingNav active="posts" />
        </div>

        <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-7">
          <div>
            <label htmlFor="post-title" className="mb-2 block text-sm font-medium">Post title</label>
            <input id="post-title" value={title} onChange={(event) => setTitle(event.target.value)} disabled={submitting} className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-slate-100 outline-none focus:border-brand-400" />
          </div>

          <div>
            <label htmlFor="publishing-client" className="mb-2 block text-sm font-medium">Client</label>
            <select id="publishing-client" value={clientId} onChange={(event) => changeClient(event.target.value)} disabled={loading || submitting} className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-slate-100">
              <option value="">Choose a client</option>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="platform" className="mb-2 block text-sm font-medium">Platform</label>
            <select id="platform" value={platform} onChange={(event) => changePlatform(event.target.value)} disabled={loading || submitting} className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-slate-100"><option value="facebook">Facebook</option><option value="instagram">Instagram</option></select>
          </div>

          <div>
            <label htmlFor="publishing-account" className="mb-2 block text-sm font-medium">Connected {platform === 'instagram' ? 'Instagram account' : 'Facebook Page'}</label>
            <select id="publishing-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} disabled={loading || submitting || !clientId} className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-slate-100">
              <option value="">Choose a connected {platform === 'instagram' ? 'Instagram account' : 'Facebook Page'}</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="image" className="mb-2 block text-sm font-medium">Image {platform === 'instagram' ? '(required)' : '(optional)'}</label>
            <input id="image" type="file" accept="image/*" onChange={uploadImage} disabled={!clientId || submitting || uploading} className="block w-full text-sm text-slate-300" />
            {uploading && <p className="mt-2 flex items-center gap-2 text-sm text-slate-300"><Loader2 className="h-4 w-4 animate-spin" /> Uploading image…</p>}
            {media[0] && <img src={media[0].url} alt="Selected post" className="mt-3 max-h-48 rounded-lg border border-slate-700" />}
          </div>

          <div>
            <label htmlFor="caption" className="mb-2 block text-sm font-medium">{platform === 'instagram' ? 'Instagram caption' : 'Facebook caption'}</label>
            <textarea id="caption" value={caption} onChange={(event) => setCaption(event.target.value)} disabled={submitting} rows={6} placeholder="Write the exact text you want approved and published." className="w-full resize-y rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-slate-100 outline-none placeholder:text-slate-500 focus:border-brand-400" />
          </div>

          <div>
            <label htmlFor="publish-at" className="mb-2 block text-sm font-medium">Publish at</label>
            <input id="publish-at" type="datetime-local" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} disabled={submitting} className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-slate-100" />
          </div>

          {loading && <p className="flex items-center gap-2 text-sm text-slate-300"><Loader2 className="h-4 w-4 animate-spin" /> Loading your connected accounts…</p>}
          {error && <p role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          {result && <p role="status" className="rounded-lg border border-brand-500/50 bg-brand-500/10 p-3 text-sm text-brand-200">{result}</p>}

          <button type="submit" disabled={loading || submitting || uploading || !clientId || !accountId || !caption.trim() || !title.trim() || (platform === 'instagram' && !media.length)} className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 font-semibold text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-50">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {submitting ? 'Sending…' : 'Send for approval'}
          </button>
        </form>

        <section className="mt-8 rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-7" aria-labelledby="publishing-status">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="publishing-status" className="text-xl">Your publishing status</h2>
              <p className="mt-1 text-sm text-slate-400">Refresh to see the latest post status. Publishing credentials never appear here.</p>
            </div>
            <button type="button" onClick={refreshStatus} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium hover:border-brand-400 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="mt-5 space-y-3">
            {!records.length && !refreshing && <p className="rounded-lg border border-dashed border-slate-700 p-4 text-sm text-slate-400">No posts have been sent from this page yet.</p>}
            {records.map((record) => (
              <article key={record.publicationId} className="rounded-xl border border-slate-700 bg-slate-950 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-100">{record.title}</h3>
                    <p className="mt-1 text-sm text-slate-400">Scheduled: {new Date(record.scheduledFor).toLocaleString()}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-sm font-medium ${record.status === 'published' ? 'bg-brand-500/15 text-brand-500' : record.status === 'failed' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-200'}`}>{record.status.replaceAll('_', ' ')}</span>
                </div>
                {record.platformUrl && <a href={record.platformUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-500 hover:text-brand-200">Open published {record.platform} post <ExternalLink className="h-3.5 w-3.5" /></a>}
                {canManagePost(record.status) && (
                  <div className="mt-4 flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-end">
                    <form onSubmit={(event) => reschedule(event, record)} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-end">
                      <label className="flex-1 text-sm text-slate-300">Publish time
                        <input name="scheduledFor" type="datetime-local" defaultValue={localDateTime(record.scheduledFor)} disabled={Boolean(updatingId)} className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" />
                      </label>
                      <button type="submit" disabled={Boolean(updatingId)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium hover:border-brand-400 disabled:opacity-50">
                        {updatingId === `${record.publicationId}:schedule` ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />} Save time
                      </button>
                    </form>
                    <button type="button" onClick={() => cancelPost(record)} disabled={Boolean(updatingId)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/50 px-3 py-2 text-sm font-medium text-red-200 hover:border-red-400 disabled:opacity-50">
                      {updatingId === `${record.publicationId}:cancel` ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />} Cancel post
                    </button>
                  </div>
                )}
                {canManagePost(record.status) && (
                  <div className="mt-3">
                    {editingId === record.publicationId ? (
                      <form onSubmit={(event) => saveCaption(event, record)} className="space-y-3 rounded-lg border border-slate-700 bg-slate-900 p-3">
                        <label className="block text-sm text-slate-300">Caption
                          <textarea name="caption" defaultValue={record.caption} rows={4} disabled={Boolean(updatingId)} className="mt-1 block w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100" />
                        </label>
                        <div className="flex gap-2">
                          <button type="submit" disabled={Boolean(updatingId)} className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
                            {updatingId === `${record.publicationId}:caption` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save caption
                          </button>
                          <button type="button" onClick={() => setEditingId('')} disabled={Boolean(updatingId)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:border-slate-400 disabled:opacity-50">Cancel</button>
                        </div>
                      </form>
                    ) : (
                      <button type="button" onClick={() => setEditingId(record.publicationId)} disabled={Boolean(updatingId)} className="inline-flex items-center gap-2 text-sm font-medium text-brand-500 hover:text-brand-200 disabled:opacity-50"><Pencil className="h-4 w-4" /> Edit caption</button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        <p className="mt-5 flex items-start gap-2 text-sm text-slate-400"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> Your connected accounts, approval rules, schedule and publishing credentials stay protected.</p>
      </div>
    </main>
  );
}
