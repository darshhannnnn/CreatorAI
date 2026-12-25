'use client';

import { useState } from 'react';
import { Check, Copy, Loader2, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const ENERGY = {
  1: { name: 'Helpful', description: 'Clear and trusted' },
  2: { name: 'Bold', description: 'Curious and opinionated' },
  3: { name: 'Viral / Extreme', description: 'Punchy and high-energy' },
};

const PLATFORM_OPTIONS = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['youtube-shorts', 'YouTube Shorts'],
  ['tiktok', 'TikTok'],
];

export default function HookGenerator({ onUseHook, useLabel = 'Use this hook', compact = false }) {
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState('instagram');
  const [energy, setEnergy] = useState(2);
  const [hooks, setHooks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [usedHook, setUsedHook] = useState('');

  const generate = async () => {
    if (!topic.trim()) {
      toast.error('Add a topic first');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/creatorai/generate-hooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topic.trim(), platform, energy }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not generate hooks');
      setHooks(payload.hooks || []);
      setUsedHook('');
    } catch (error) {
      toast.error(error.message || 'Could not generate hooks');
    } finally {
      setBusy(false);
    }
  };

  const applyHook = async (hook) => {
    if (onUseHook) onUseHook(hook);
    else await navigator.clipboard?.writeText(hook);
    setUsedHook(hook);
    toast.success(onUseHook ? 'Hook added' : 'Hook copied');
  };

  return (
    <section className={`rounded-xl border border-brand-500/25 bg-brand-500/[0.055] ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
        <div>
          <h2 className="text-sm font-semibold text-foreground">Hook generator</h2>
          <p className="text-xs text-muted-foreground">Choose a topic and the energy level you want.</p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Input value={topic} maxLength={600} onChange={(event) => setTopic(event.target.value)} placeholder="Topic: How students can save money while studying" aria-label="Hook topic" />
        <select value={platform} onChange={(event) => setPlatform(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground">
          {PLATFORM_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="font-medium text-foreground">Hook energy</span>
          <span className="font-semibold text-brand-500">{ENERGY[energy].name} · {ENERGY[energy].description}</span>
        </div>
        <input className="mt-2 w-full accent-brand-500" type="range" min="1" max="3" step="1" value={energy} onChange={(event) => setEnergy(Number(event.target.value))} aria-label="Hook energy: Helpful, Bold, or Viral / Extreme" />
        <div className="flex justify-between text-[11px] text-muted-foreground"><span>Helpful</span><span>Bold</span><span>Viral / Extreme</span></div>
      </div>

      <Button type="button" size="sm" onClick={generate} disabled={busy || !topic.trim()}>
        {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
        Generate 5 hooks
      </Button>

      {hooks.length > 0 && (
        <div className="space-y-2" aria-live="polite">
          {hooks.map((hook, index) => (
            <div key={`${hook}-${index}`} className="flex items-center gap-2 rounded-lg border border-border bg-background p-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/10 text-[11px] font-semibold text-brand-500">{index + 1}</span>
              <p className="min-w-0 flex-1 text-sm text-foreground">{hook}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => applyHook(hook)} className="shrink-0">
                {usedHook === hook ? <Check className="mr-1 h-3.5 w-3.5" /> : onUseHook ? <Sparkles className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
                {usedHook === hook ? 'Added' : useLabel}
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
