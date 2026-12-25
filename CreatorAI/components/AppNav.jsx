"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import ThemeToggle from "@/components/ThemeToggle";

const LINKS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Workflows", href: "/workflows" },
  { label: "Images", href: "/studio/images" },
  { label: "Videos", href: "/studio/videos" },
  { label: "Publishing", href: "/publishing" },
  { label: "Approvals", href: "/publishing/approvals" },
  { label: "Assets", href: "/assets" },
];

/** Brand lockup: gradient "C" mark + wordmark, as on the landing page. */
export function BrandMark({ href = "/", className = "" }) {
  return (
    <Link
      href={href}
      aria-label="CreatorAI home"
      className={`flex items-center gap-[9px] text-[20px] font-[720] tracking-[-0.05em] text-[#f7f7f5] no-underline ${className}`}
    >
      <span
        aria-hidden="true"
        className="grid h-7 w-7 place-items-center rounded-[9px] bg-[linear-gradient(135deg,#fff,#a7b2ff)] font-display text-[17px] font-bold leading-none tracking-normal text-[#101114]"
      >
        C
      </span>
      CreatorAI
    </Link>
  );
}

/**
 * App header in the landing page's style: dark bar, muted links that lighten on
 * hover, a light pill CTA and a slide-down panel on mobile.
 */
export default function AppNav({ links = LINKS }) {
  const pathname = usePathname();
  const { status } = useSession();
  const headerRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  // Close the mobile panel after navigating.
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    const onClick = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [menuOpen]);

  const isActive = (href) => pathname === href || (href !== "/" && pathname?.startsWith(href + "/"));
  const authed = status === "authenticated";

  const linkClass = (href) =>
    `inline-flex min-h-10 items-center rounded-[10px] px-[13px] text-sm no-underline transition-colors max-[860px]:min-h-12 max-[860px]:text-base ${
      isActive(href) ? "bg-white/[.07] text-white" : "text-[#b8bbc4] hover:bg-white/[.06] hover:text-white"
    }`;

  const ctaClass =
    "inline-flex min-h-[46px] items-center justify-center gap-[9px] rounded-full bg-white px-[22px] text-sm font-bold text-[#14151a] no-underline shadow-[0_10px_30px_-14px_rgba(124,140,255,.7)] transition-transform hover:-translate-y-0.5";

  return (
    <header
      ref={headerRef}
      className="fixed inset-x-0 top-0 z-50 pt-3 text-[#f7f7f5]"
    >
      <div className="mx-auto flex h-16 w-[min(1180px,calc(100%-48px))] items-center justify-between gap-6 rounded-full border border-white/[.14] bg-[#17191e]/75 px-3 pl-[18px] shadow-[0_18px_45px_-24px_rgba(0,0,0,.9),inset_0_1px_0_rgba(255,255,255,.09)] backdrop-blur-[20px] backdrop-saturate-[1.35] max-[860px]:h-[58px] max-[860px]:w-[min(100%-32px,1180px)] max-[860px]:pl-[14px]">
        <BrandMark />

        <nav
          aria-label="Main navigation"
          className={`flex items-center gap-1 max-[860px]:absolute max-[860px]:inset-x-4 max-[860px]:top-[76px] max-[860px]:flex-col max-[860px]:items-stretch max-[860px]:gap-0.5 max-[860px]:rounded-[18px] max-[860px]:border max-[860px]:border-white/[.12] max-[860px]:bg-[#17191e]/[.92] max-[860px]:p-2.5 max-[860px]:shadow-[0_30px_60px_-20px_rgba(0,0,0,.6)] max-[860px]:backdrop-blur-[20px] max-[860px]:transition-[opacity,transform,visibility] max-[860px]:duration-200 ${
            menuOpen ? "max-[860px]:visible max-[860px]:opacity-100" : "max-[860px]:invisible max-[860px]:-translate-y-2 max-[860px]:opacity-0"
          }`}
        >
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={linkClass(link.href)} aria-current={isActive(link.href) ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
          <Link
            href={authed ? "/profile" : "/login"}
            className={`${ctaClass} mt-2 min-[861px]:hidden`}
          >
            {authed ? "Profile" : "Sign in"} <span aria-hidden="true">→</span>
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href={authed ? "/profile" : "/login"} className={`${ctaClass} max-[860px]:hidden`}>
            {authed ? "Profile" : "Sign in"} <span aria-hidden="true">→</span>
          </Link>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="hidden h-11 w-11 cursor-pointer place-items-center rounded-xl border border-white/[.09] bg-white/5 text-white max-[860px]:grid"
          >
            <span aria-hidden="true" className="relative block h-[1.8px] w-[18px]">
              <span className={`absolute left-0 top-0 block h-[1.8px] w-[18px] rounded-sm bg-current transition-transform duration-200 ${menuOpen ? "rotate-45" : "-translate-y-[6px]"}`} />
              <span className={`absolute left-0 top-0 block h-[1.8px] w-[18px] rounded-sm bg-current transition-opacity ${menuOpen ? "opacity-0" : ""}`} />
              <span className={`absolute left-0 top-0 block h-[1.8px] w-[18px] rounded-sm bg-current transition-transform duration-200 ${menuOpen ? "-rotate-45" : "translate-y-[6px]"}`} />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
