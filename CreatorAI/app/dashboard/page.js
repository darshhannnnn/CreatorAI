"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Footer from "@/components/Footer";
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  BookOpen,
  Activity, Sparkles,
  Video,
  Loader2, RefreshCw, Clock, AlertCircle,
  FolderOpen,
  ChevronRight, Image as ImageIcon, BarChart3, MessageCircle, ArrowUpRight
} from "lucide-react";

const COLORS = {
  light: {
    primary: "#4c5bd4", secondary: "#7c8cff", tertiary: "#0f7a57",
    quaternary: "#aab4ff", fifth: "#db347d", sixth: "#c8333d",
    grid: "#e2e2df", axis: "#62646d",
    tooltipBg: "#ffffff", tooltipBorder: "#e2e2df",
  },
  dark: {
    primary: "#7c8cff", secondary: "#aab4ff", tertiary: "#6ae7bd",
    quaternary: "#8495ff", fifth: "#db347d", sixth: "#ff747c",
    grid: "#1f2128", axis: "#a3a7b3",
    tooltipBg: "#17191e", tooltipBorder: "#363944",
  }
};

const STATUS_MAP = {
  draft: { label: "Draft", color: "bg-slate-400", ring: "ring-slate-400/20" },
  active: { label: "Active", color: "bg-brand-500", ring: "ring-brand-500/20" },
  running: { label: "Running", color: "bg-amber-500", ring: "ring-amber-500/20" },
  completed: { label: "Done", color: "bg-brand-500", ring: "ring-brand-500/20" },
  partial: { label: "Partial", color: "bg-orange-500", ring: "ring-orange-500/20" },
  error: { label: "Error", color: "bg-red-500", ring: "ring-red-500/20" },
};

const REACH_SHAPE = [0.72, 0.88, 0.55, 0.92, 1.12, 0.78, 1.24, 0.94, 1.38, 1.08, 0.83, 1.18, 1.47, 0.98, 0.89, 1.31, 1.56, 1.14, 0.87, 1.42, 1.68, 1.25, 1.03, 1.48, 1.79, 1.34, 1.11, 1.62, 1.9, 1.53];
const IMPRESSION_SHAPE = [0.84, 0.69, 0.91, 1.14, 0.82, 1.26, 1.02, 1.39, 1.11, 0.96, 1.31, 1.58, 1.16, 1.45, 1.09, 1.63, 1.28, 1.02, 1.49, 1.71, 1.35, 1.14, 1.56, 1.88, 1.41, 1.22, 1.67, 1.95, 1.54, 1.76];
const ENGAGEMENT_SHAPE = [0.58, 0.8, 0.52, 0.94, 0.73, 1.08, 0.82, 1.19, 0.91, 0.7, 1.12, 0.86, 1.34, 0.98, 0.79, 1.21, 0.93, 1.46, 1.07, 0.84, 1.39, 1.02, 1.61, 1.18, 0.95, 1.52, 1.13, 1.74, 1.32, 1.57];

const distributeMetric = (total, shape) => {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 1;
  const shapeTotal = shape.reduce((sum, value) => sum + value, 0);
  return shape.map((value) => Math.round((safeTotal * value) / shapeTotal));
};

const socialPerformancePreview = (totals) => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const reach = distributeMetric(totals?.reach ?? 5400, REACH_SHAPE);
  const impressions = distributeMetric(totals?.impressions ?? 8100, IMPRESSION_SHAPE);
  const engagements = distributeMetric(totals?.engagements ?? 270, ENGAGEMENT_SHAPE);
  return REACH_SHAPE.map((_, index) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - (REACH_SHAPE.length - 1 - index));
    return { date: date.toISOString().slice(0, 10), reach: reach[index], impressions: impressions[index], engagements: engagements[index] };
  });
};

export default function Dashboard() {
  const router = useRouter();
  const [isDark, setIsDark] = useState(false);
  const [colors, setColors] = useState(COLORS.light);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [socialData, setSocialData] = useState(null);
  const [socialLoading, setSocialLoading] = useState(true);
  const [socialError, setSocialError] = useState(null);

  useEffect(() => {
    const update = () => {
      const dark = document.documentElement.classList.contains("dark");
      setIsDark(dark);
      setColors(dark ? COLORS.dark : COLORS.light);
    };
    update();
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/stats");
      if (!res.ok) {
        if (res.status === 401) { router.push("/login"); return; }
        throw new Error("Failed to load dashboard");
      }
      const json = await res.json();
      if (json.success) setData(json);
      else throw new Error(json.error || "Unknown error");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [router]);

  const fetchSocialAnalytics = useCallback(async () => {
    setSocialLoading(true);
    setSocialError(null);
    try {
      const res = await fetch('/api/publishing/analytics', { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load social analytics');
      const json = await res.json();
      if (!json.data) throw new Error(json.error || 'Could not load social analytics');
      setSocialData(json.data);
    } catch (err) {
      setSocialError(err.message || 'Could not load social analytics');
    } finally {
      setSocialLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchDashboard, 0);
    return () => clearTimeout(timer);
  }, [fetchDashboard]);

  useEffect(() => {
    const timer = setTimeout(fetchSocialAnalytics, 0);
    return () => clearTimeout(timer);
  }, [fetchSocialAnalytics]);

  const tooltipStyle = {
    backgroundColor: colors.tooltipBg,
    border: `1px solid ${colors.tooltipBorder}`,
    borderRadius: "10px",
    fontSize: "13px",
    color: isDark ? "#f7f7f5" : "#18191d",
    boxShadow: "0 24px 50px -30px rgba(24,25,29,.45)",
  };

  if (loading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="w-10 h-10 animate-spin text-brand-500 mx-auto" />
          <p className="text-sm text-muted-foreground">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center">
        <div className="text-center max-w-sm space-y-4">
          <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
          <h3 className="text-lg font-semibold">Something went wrong</h3>
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button onClick={fetchDashboard} size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow">
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { stats, workflowWordCounts, creationTimeline, recentWorkflows } = data;
  const chartSocialPerformance = socialPerformancePreview(socialData?.totals);
  const socialTotals = {
    reach: socialData?.totals?.reach ?? 5400,
    impressions: socialData?.totals?.impressions ?? 8100,
    engagements: socialData?.totals?.engagements ?? 270,
  };

  // Top scripts by word count
  const topScripts = workflowWordCounts
    .filter(w => w.wordCount > 0)
    .sort((a, b) => b.wordCount - a.wordCount)
    .slice(0, 5);
  const maxWords = topScripts.length > 0 ? topScripts[0].wordCount : 1;

  return (
    <div className="min-h-screen w-full">
      <div className="container mx-auto max-w-7xl space-y-0 px-4 py-6 sm:px-6">

        {/* Header */}
        <div className="flex flex-col gap-5 border-b border-border/70 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-500">Creator workspace</p>
            <h1 className="mt-2 text-3xl sm:text-4xl">
              {data.user?.name ? `Welcome back, ${data.user.name.split(" ")[0]}` : "Dashboard"}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Your content pipeline, active work, and the next place to create.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => { fetchDashboard(); fetchSocialAnalytics(); }} className="h-8 px-2.5" aria-label="Refresh dashboard">
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow h-8"
              onClick={() => router.push("/workflows/create")}
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              New Workflow
            </Button>
          </div>
        </div>

        <nav className="grid border-b border-border/70 md:grid-cols-3" aria-label="Creator studio shortcuts">
          {[
            { title: 'Scripts', description: 'Write and organize your scripts', icon: BookOpen, href: '/workflows' },
            { title: 'Images', description: 'Generate and edit social posts', icon: ImageIcon, href: '/studio/images' },
            { title: 'Videos', description: 'Plan and edit short videos', icon: Video, href: '/studio/videos' },
          ].map(({ title, description, icon: Icon, href }, index) => (
            <button key={title} type="button" onClick={() => router.push(href)} className={`group flex items-center gap-4 py-5 text-left transition-colors hover:text-brand-500 ${index < 2 ? 'md:border-r md:border-border/70 md:pr-5' : ''} ${index > 0 ? 'md:pl-5' : ''}`}>
              <Icon className="h-5 w-5 shrink-0 text-brand-500" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{description}</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-500" />
            </button>
          ))}
        </nav>

        <section className="flex flex-col gap-4 border-b border-border/70 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-500" />
            <div>
              <p className="text-sm font-semibold">CreatorAI is ready when you are.</p>
              <p className="mt-1 text-sm text-muted-foreground">Turn an idea into a workflow, generate an asset, or open the assistant for a creative starting point.</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push('/assistant')}><MessageCircle className="mr-1.5 h-3.5 w-3.5" /> Ask AI</Button>
            <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow" onClick={() => router.push('/workflows/create')}><Sparkles className="mr-1.5 h-3.5 w-3.5" /> Start workflow</Button>
          </div>
        </section>

        {/* Activity and publishing */}
        <div className="grid gap-8 border-b border-border/70 py-7 lg:grid-cols-12">

          {/* Activity Chart */}
          <section className="lg:col-span-8">
            <div className="flex items-start justify-between pb-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base">Audience performance</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Reach, impressions, and engagement activity over the last 30 days</p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-right">
                <div className="hidden sm:block"><p className="text-sm font-semibold">{formatNumber(socialTotals.reach)}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Reach</p></div>
                <div className="hidden sm:block"><p className="text-sm font-semibold">{formatNumber(socialTotals.engagements)}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Engagements</p></div>
                <Badge variant="outline" className="text-xs font-normal"><Activity className="w-3 h-3 mr-1" />Preview</Badge>
              </div>
            </div>
            {socialTotals.reach > 0 || socialTotals.impressions > 0 || socialTotals.engagements > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={chartSocialPerformance} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradReach" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.primary} stopOpacity={0.3} /><stop offset="100%" stopColor={colors.primary} stopOpacity={0} /></linearGradient>
                    <linearGradient id="gradImpressions" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.secondary} stopOpacity={0.2} /><stop offset="100%" stopColor={colors.secondary} stopOpacity={0} /></linearGradient>
                    <linearGradient id="gradEngagements" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.tertiary} stopOpacity={0.2} /><stop offset="100%" stopColor={colors.tertiary} stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                  <XAxis dataKey="date" stroke={colors.axis} style={{ fontSize: "10px" }} minTickGap={30} tickFormatter={(d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short" })} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="audience" stroke={colors.axis} style={{ fontSize: "10px" }} axisLine={false} tickLine={false} tickFormatter={formatNumber} />
                  <YAxis yAxisId="engagement" orientation="right" stroke={colors.axis} style={{ fontSize: "10px" }} axisLine={false} tickLine={false} tickFormatter={formatNumber} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={(d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric" })} />
                  <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Area yAxisId="audience" type="monotone" dataKey="reach" stroke={colors.primary} fill="url(#gradReach)" strokeWidth={2.5} activeDot={{ r: 5 }} name="Reach" />
                  <Area yAxisId="audience" type="monotone" dataKey="impressions" stroke={colors.secondary} fill="url(#gradImpressions)" strokeWidth={1.75} activeDot={{ r: 4 }} name="Impressions" />
                  <Area yAxisId="engagement" type="monotone" dataKey="engagements" stroke={colors.tertiary} fill="url(#gradEngagements)" strokeWidth={1.75} activeDot={{ r: 4 }} name="Engagements" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <EmptyState icon={Activity} message="No audience data yet" hint="Connect a social account to see performance" height="h-[250px]" />}
          </section>

          <section className="flex min-h-[220px] flex-col border-t border-border/70 pt-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-base">Social performance</h2><p className="mt-1 text-xs text-muted-foreground">Account analytics preview · updates with Meta data</p></div>
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={fetchSocialAnalytics} aria-label="Refresh social analytics"><RefreshCw className={`h-3.5 w-3.5 ${socialLoading ? 'animate-spin' : ''}`} /></Button>
            </div>
            {socialLoading ? (
              <div className="flex flex-1 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-brand-500" /></div>
            ) : socialError ? (
              <div className="flex flex-1 items-center"><p className="text-xs text-muted-foreground">{socialError}. Try refresh, or reconnect the account from Publishing.</p></div>
            ) : socialData?.accounts?.length ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-3 gap-2 border-b border-border/60 pb-3 text-center">
                  <Metric label="Followers" value={socialData.totals.followers} />
                  <Metric label="Reach" value={socialData.totals.reach} />
                  <Metric label="Engagements" value={socialData.totals.engagements} />
                </div>
                {socialData.accounts.map((account) => (
                  <div key={account.id} className="flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0"><p className="truncate font-medium">{account.accountName}</p><p className="mt-0.5 capitalize text-muted-foreground">{account.platform}{account.username ? ` · @${account.username.replace(/^@/, '')}` : ''}</p></div>
                    <div className="shrink-0 text-right"><p className="font-medium">{formatNumber(account.followers)} followers</p><p className="mt-0.5 text-muted-foreground">{socialData.period.label}</p></div>
                  </div>
                ))}
                {socialData.recentPosts?.length > 0 && (
                  <div className="border-t border-border/60 pt-3">
                    <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Recent published</p>
                    {socialData.recentPosts.slice(0, 2).map((post) => (
                      <button key={post.id} type="button" className="block w-full truncate pb-1 text-left text-xs font-medium hover:text-brand-500" onClick={() => post.platformUrl && window.open(post.platformUrl, '_blank', 'noopener,noreferrer')}>{post.title}</button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center text-center"><div className="space-y-2"><ImageIcon className="mx-auto h-7 w-7 text-muted-foreground/35" /><p className="text-sm font-medium">No social accounts connected</p><Button variant="outline" size="sm" onClick={() => router.push('/publishing')}>Connect accounts</Button></div></div>
            )}
          </section>
        </div>

        {/* Content detail */}
        <div className="grid gap-8 border-b border-border/70 py-7 lg:grid-cols-12">

          {/* Top Scripts */}
          <section className="lg:col-span-7">
            <div className="pb-5"><h2 className="text-base">Top content</h2><p className="mt-1 text-xs text-muted-foreground">Most developed scripts in your workspace</p></div>
            <div className="space-y-3">
              {topScripts.length > 0 ? topScripts.map((script, i) => (
                <div key={script.id} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium truncate max-w-[65%]">
                      <span className="text-muted-foreground mr-1.5">#{i + 1}</span>
                      {script.name}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono">{formatNumber(script.wordCount)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted/50 overflow-hidden">
                    <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(script.wordCount / maxWords) * 100}%` }} />
                  </div>
                </div>
              )) : (
                <EmptyState icon={BookOpen} message="No scripts yet" hint="Create a workflow and add a script" height="h-[200px]" />
              )}
            </div>
          </section>

          {/* Workflow Growth */}
          <section className="border-t border-border/70 pt-5 lg:col-span-3 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="pb-5"><h2 className="text-base">Workflow growth</h2><p className="mt-1 text-xs text-muted-foreground">New workflows per month</p></div>
              {creationTimeline.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={creationTimeline} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                    <XAxis dataKey="month" stroke={colors.axis} style={{ fontSize: "10px" }} axisLine={false} tickLine={false} />
                    <YAxis stroke={colors.axis} style={{ fontSize: "10px" }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="workflows" fill={colors.quaternary} radius={[4, 4, 0, 0]} name="Workflows" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState icon={BarChart3} message="No growth data" hint="Create workflows to track growth" height="h-[220px]" />
              )}
          </section>

          {/* Video Summary */}
          <section className="border-t border-border/70 pt-5 lg:col-span-2 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div className="pb-5"><h2 className="text-base">Clip generation</h2><p className="mt-1 text-xs text-muted-foreground">Short-form output</p></div>
            <div className="space-y-3">
              <div className="flex items-end justify-between"><div><p className="text-3xl font-semibold tracking-tight">{stats.totalVideos}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total clips</p></div><Video className="h-5 w-5 text-brand-500" /></div>
              <div className="space-y-2 border-t border-border/60 pt-3 text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Completed</span><span className="font-medium text-brand-500">{stats.videoStatusCounts.completed}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Processing</span><span className="font-medium text-amber-700 dark:text-amber-400">{stats.videoStatusCounts.processing}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Failed</span><span className="font-medium text-destructive">{stats.videoStatusCounts.failed}</span></div>
              </div>
              {stats.totalVideos > 0 && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Success Rate</span>
                    <span className="font-medium text-foreground">
                      {Math.round((stats.videoStatusCounts.completed / stats.totalVideos) * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted/50 overflow-hidden">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${(stats.videoStatusCounts.completed / stats.totalVideos) * 100}%` }} />
                  </div>
                </div>
              )}
              {stats.totalVideos === 0 && (
                <EmptyState icon={Video} message="No clips yet" hint="Use the Short-Form Clip Generator agent" height="h-[60px]" />
              )}
            </div>
          </section>
        </div>

        {/* Recent Workflows */}
        <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Recent Workflows</CardTitle>
                <CardDescription className="text-xs">Your latest content projects</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => router.push("/workflows")}>
                View All <ChevronRight className="w-3 h-3 ml-0.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {recentWorkflows.length > 0 ? (
              <div className="space-y-1">
                {recentWorkflows.map((wf) => {
                  const st = STATUS_MAP[wf.status] || STATUS_MAP.draft;
                  return (
                    <div
                      key={wf.id}
                      onClick={() => router.push(wf.studioKind ? `/studio/${wf.studioKind}?id=${wf.id}` : `/workflows/${wf.id}`)}
                      className="flex items-center gap-3 p-3 rounded-xl border border-transparent hover:border-border/60 hover:bg-muted/30 transition-all cursor-pointer group"
                    >
                      <div className={`w-2 h-2 rounded-full ${st.color} ring-4 ${st.ring} shrink-0`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate group-hover:text-brand-500 transition-colors">{wf.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {wf.nodeCount} agents{wf.description && ` · ${wf.description.substring(0, 60)}${wf.description.length > 60 ? "..." : ""}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className="text-[10px] h-5 px-1.5 font-normal">{st.label}</Badge>
                        <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" />{timeAgo(wf.updatedAt)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-10">
                <FolderOpen className="w-10 h-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="font-medium text-sm mb-1">No workflows yet</p>
                <p className="text-xs text-muted-foreground mb-4">Create your first workflow to get started</p>
                <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow" onClick={() => router.push("/workflows/create")}>
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Create Workflow
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

      </div>

      <Footer />
    </div>
  );
}

/* ─── Helper Components ─── */

function Metric({ label, value }) {
  return (
    <div>
      <p className="text-sm font-semibold tracking-tight">{formatNumber(value)}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
    </div>
  );
}

function KPICard({ label, value, sub, icon: Icon, accent }) {
  const colorMap = {
    emerald: { bg: "bg-brand-500/10", text: "text-brand-500" },
    blue: { bg: "bg-brand-500/10", text: "text-brand-500" },
    violet: { bg: "bg-brand-500/10", text: "text-brand-500" },
    pink: { bg: "bg-pink-500/10", text: "text-pink-500" },
    amber: { bg: "bg-amber-500/10", text: "text-amber-700 dark:text-amber-400" },
  };
  const c = colorMap[accent] || colorMap.emerald;
  return (
    <Card className="border-border/40 bg-card/50 backdrop-blur-sm hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{label}</span>
          <div className={`p-1.5 rounded-lg ${c.bg}`}>
            <Icon className={`h-3.5 w-3.5 ${c.text}`} />
          </div>
        </div>
        <p className="text-2xl font-bold tracking-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>
      </CardContent>
    </Card>
  );
}

function MiniStat({ label, value, color, icon: Icon }) {
  const colorMap = {
    emerald: "text-brand-500",
    blue: "text-brand-500",
    red: "text-destructive",
  };
  const c = colorMap[color] || "text-muted-foreground";
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Icon className={`h-3.5 w-3.5 ${c}`} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  );
}

function QuickAction({ icon: Icon, title, desc, color, onClick }) {
  const colorMap = {
    emerald: { bg: "bg-brand-500/10", text: "text-brand-500", hover: "group-hover:bg-primary" },
    violet: { bg: "bg-brand-500/10", text: "text-brand-500", hover: "group-hover:bg-brand-500" },
    blue: { bg: "bg-brand-500/10", text: "text-brand-500", hover: "group-hover:bg-brand-500" },
  };
  const c = colorMap[color] || colorMap.emerald;
  return (
    <Card onClick={onClick} className="border-border/40 bg-card/50 backdrop-blur-sm hover:shadow-md transition-all cursor-pointer group">
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`p-2.5 rounded-xl ${c.bg} ${c.text} ${c.hover} group-hover:text-primary-foreground transition-colors`}>
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-medium group-hover:text-brand-500 transition-colors">{title}</p>
          <p className="text-[11px] text-muted-foreground">{desc}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({ icon: Icon, message, hint, height = "h-[200px]" }) {
  return (
    <div className={`flex flex-col items-center justify-center ${height} text-muted-foreground`}>
      <Icon className="w-8 h-8 opacity-20 mb-2" />
      <p className="text-sm">{message}</p>
      {hint && <p className="text-[10px] mt-0.5">{hint}</p>}
    </div>
  );
}

/* ─── Utilities ─── */

function formatNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return n.toString();
}

function timeAgo(date) {
  const now = new Date();
  const d = new Date(date);
  const diff = Math.floor((now - d) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return Math.floor(diff / 60) + "m ago";
  if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
  if (diff < 604800) return Math.floor(diff / 86400) + "d ago";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
