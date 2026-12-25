"use client";

import Link from "next/link";
import { BrandMark } from "@/components/AppNav";

/** Site footer in the landing page's style: night bar, brand, copyright, back to top. */
export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative z-10 border-t border-white/[.09] bg-night text-[13px] text-[#9ea1ad]">
      <div className="mx-auto flex min-h-[106px] w-[min(1180px,calc(100%-48px))] flex-wrap items-center justify-between gap-[18px] py-[30px] md:flex-nowrap md:py-0">
        <BrandMark href="/" />
        <p className="m-0" suppressHydrationWarning>© {year} CreatorAI. Built for creators who make more.</p>
        <div className="flex items-center gap-5">
          <Link href="/workflows" className="no-underline transition-colors hover:text-white">Workflows</Link>
          <Link href="/dashboard" className="no-underline transition-colors hover:text-white">Dashboard</Link>
          <a href="#" className="no-underline transition-colors hover:text-white" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            Back to top <span aria-hidden="true">↑</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
