'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import PublishingNav from '@/components/publishing/PublishingNav';

const initialMonth = () => {
  const value = new Date();
  value.setDate(1);
  value.setHours(0, 0, 0, 0);
  return value;
};

const monthTitle = (date) => date.toLocaleString(undefined, { month: 'long', year: 'numeric' });
const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const statusClass = (status) => {
  if (status === 'published') return 'bg-brand-500/20 text-brand-200';
  if (status === 'failed' || status === 'cancelled') return 'bg-red-500/15 text-red-200';
  return 'bg-amber-500/15 text-amber-100';
};

export default function PublishingCalendarPage() {
  const [records, setRecords] = useState([]);
  const [month, setMonth] = useState(initialMonth);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/publishing/sayso/drafts', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load the publishing calendar');
      setRecords(data.data || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const postsByDay = useMemo(() => {
    const grouped = new Map();
    for (const record of records) {
      const date = new Date(record.scheduledFor);
      if (Number.isNaN(date.getTime())) continue;
      const key = dayKey(date);
      grouped.set(key, [...(grouped.get(key) || []), record]);
    }
    return grouped;
  }, [records]);

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [month]);

  const moveMonth = (amount) => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-brand-500">CreatorAI Publishing Center</p>
            <h1 className="text-3xl sm:text-4xl">Calendar</h1>
            <p className="mt-3 max-w-2xl text-slate-300">See when the posts sent from CreatorAI are scheduled, awaiting approval, published, or cancelled.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PublishingNav active="calendar" />
            <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium hover:border-brand-400 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
          </div>
        </div>

        <section className="mt-8 rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl sm:p-6" aria-labelledby="calendar-heading">
          <div className="mb-5 flex items-center justify-between gap-3">
            <button type="button" onClick={() => moveMonth(-1)} className="rounded-lg border border-slate-600 p-2 hover:border-brand-400" aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
            <h2 id="calendar-heading" className="text-xl sm:text-2xl">{monthTitle(month)}</h2>
            <button type="button" onClick={() => moveMonth(1)} className="rounded-lg border border-slate-600 p-2 hover:border-brand-400" aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
          </div>

          {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          {loading ? <p className="flex items-center justify-center gap-2 py-16 text-slate-300"><Loader2 className="h-5 w-5 animate-spin" /> Loading calendar…</p> : (
            <div className="overflow-x-auto">
              <div className="min-w-[720px]">
                <div className="grid grid-cols-7 border-b border-slate-700 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => <div key={label} className="p-3">{label}</div>)}
                </div>
                <div className="grid grid-cols-7 border-l border-t border-slate-700">
                  {calendarDays.map((date) => {
                    const posts = postsByDay.get(dayKey(date)) || [];
                    const outsideMonth = date.getMonth() !== month.getMonth();
                    return (
                      <div key={date.toISOString()} className={`min-h-32 border-b border-r border-slate-700 p-2 ${outsideMonth ? 'bg-slate-950/50 text-slate-600' : 'bg-slate-900'}`}>
                        <p className="mb-2 text-sm font-semibold">{date.getDate()}</p>
                        <div className="space-y-1">
                          {posts.slice(0, 3).map((post) => <div key={post.publicationId} title={`${post.title} · ${post.status}`} className={`truncate rounded px-2 py-1 text-xs font-medium ${statusClass(post.status)}`}>{post.platform === 'instagram' ? 'Instagram' : 'Facebook'} · {post.title}</div>)}
                          {posts.length > 3 && <p className="px-1 text-xs text-slate-400">+{posts.length - 3} more</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        <p className="mt-5 flex items-start gap-2 text-sm text-slate-400"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> The calendar shows your recent CreatorAI publishing history. Connected-account credentials remain protected.</p>
      </div>
    </main>
  );
}
