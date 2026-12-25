"use client";

import Link from "next/link";
import AppNav from "@/components/AppNav";

export default function NotFound() {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-night text-[#f7f7f5]">
      <AppNav />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgba(124,140,255,.24),rgba(124,140,255,.06)_55%,transparent_75%)]"
      />
      <section className="relative mx-auto flex min-h-screen w-[min(1180px,calc(100%-48px))] flex-col items-center justify-center py-40 text-center">
        <p className="mb-[18px] text-[11px] font-extrabold uppercase tracking-[.14em] text-[#8a8fa1]">Error 404</p>
        <h1 className="mb-[26px] text-[clamp(3.2rem,6vw,6rem)] leading-[.98] tracking-[-.045em]">
          This page is off the timeline.<br />
          <em className="italic text-[#aab4ff]">Let&apos;s get you back.</em>
        </h1>
        <p className="mb-[38px] max-w-[490px] text-lg text-[#b9bcc5]">
          The page you&apos;re looking for doesn&apos;t exist or has moved. Your workflows and drafts are safe.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[52px] items-center justify-center gap-[9px] rounded-xl bg-white px-[22px] text-[15px] font-bold text-[#14151a] no-underline shadow-[0_10px_30px_-14px_rgba(124,140,255,.7)] transition-transform hover:-translate-y-0.5"
          >
            Go to dashboard <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[52px] items-center justify-center gap-[9px] rounded-xl border border-white/16 bg-white/[.03] px-[22px] text-[15px] font-bold text-[#e3e5ec] no-underline transition-[transform,background-color,border-color] hover:-translate-y-0.5 hover:border-white/32 hover:bg-white/[.07]"
          >
            <span aria-hidden="true">←</span> Back to home
          </Link>
        </div>
      </section>
    </main>
  );
}
