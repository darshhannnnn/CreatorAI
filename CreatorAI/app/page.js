"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import "./landing.css";

const FAQ_ITEMS = [
  {
    q: "What can CreatorAI help me create?",
    a: "CreatorAI supports the full workflow: ideas, hooks, scripts, asset organisation, footage understanding, clips, edits, and platform-ready publishing.",
  },
  {
    q: "Does AI edit and publish without my approval?",
    a: "No. AI-generated clips and suggestions remain editable. You always choose the final cut and the final publish decision.",
  },
  {
    q: "Can I reuse one piece of content across platforms?",
    a: "Yes. CreatorAI is designed to help you adapt one source into platform-specific content without starting from zero each time.",
  },
  {
    q: "Can I keep my existing editing workflow?",
    a: "Yes. CreatorAI is designed to work alongside the tools you already use. Bring your footage in, and take your selects and drafts back to the editor you prefer.",
  },
];

const CREATOR_TOOLS = [
  ["Ideas", "Notes app"],
  ["Scripts", "Docs"],
  ["Footage", "Cloud storage"],
  ["Editing", "Video editor"],
  ["Scheduling", "Calendar"],
  ["Publishing", "Every platform"],
];

function SocialPostPreview({ platform, title, copy, index }) {
  const instagram = platform === "instagram";
  return (
    <div className={`workflow-post workflow-post-${platform}`} aria-hidden="true">
      <div className="post-top">
        <span className="post-avatar">C</span>
        <span><b>creatorai</b><small>{instagram ? "Creator tools" : "CreatorAI Studio"}</small></span>
        <span className="post-more">•••</span>
      </div>
      <div className="post-art">
        <span className="post-kicker">{String(index).padStart(2, "0")} · CREATORAI</span>
        <strong>{title}</strong>
        <p>{copy}</p>
        <span className="post-orb post-orb-one"></span><span className="post-orb post-orb-two"></span>
      </div>
      {instagram ? (
        <div className="post-instagram-bottom">
          <div className="post-instagram-actions">
            <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.9-8.6a5.5 5.5 0 0 0-.1-7.8Z"/></svg></span>
            <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 11.5a8.2 8.2 0 0 1-8.5 8.1 9.5 9.5 0 0 1-3.4-.6L4 20.5l1.5-4.2A7.8 7.8 0 0 1 4 11.5a8.2 8.2 0 0 1 8.5-8.1A8.2 8.2 0 0 1 21 11.5Z"/></svg></span>
            <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m21 3-7.4 18-3.4-7.2L3 10.4 21 3Z"/><path d="m10.2 13.8 4.3-4.3"/></svg></span>
            <span className="post-save" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-3.7L6 21V3Z"/></svg></span>
          </div>
          <b>{index === 1 ? "1,284" : "864"} likes</b>
          <p><b>creatorai</b> Build the next step with context.</p>
          <span className="post-comments">View all {index === 1 ? "56" : "34"} comments</span>
          <div className="post-add-comment"><span className="post-comment-avatar">C</span><span>Add a comment…</span><b>Post</b></div>
        </div>
      ) : (
        <div className="post-facebook-bottom">
          <p><span>●</span> {index === 2 ? "42" : "73"} reactions <b>{index === 2 ? "8 comments · 3 shares" : "12 comments · 9 shares"}</b></p>
          <div><span>♡ Like</span><span>◯ Comment</span><span>↗ Share</span></div>
        </div>
      )}
    </div>
  );
}

export default function LandingPage() {
  const { status } = useSession();
  const startHref = status === "authenticated" ? "/dashboard" : "/login";

  const rootRef = useRef(null);
  const headerRef = useRef(null);
  const stageRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

  // Header: solid background after scrolling.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Mobile menu: close on Escape, outside click, and when widening past the breakpoint.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        headerRef.current?.querySelector(".menu-toggle")?.focus();
      }
    };
    const onClick = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) setMenuOpen(false);
    };
    const mq = window.matchMedia("(min-width: 861px)");
    const onMq = (m) => { if (m.matches) setMenuOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    mq.addEventListener("change", onMq);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
      mq.removeEventListener("change", onMq);
    };
  }, [menuOpen]);

  // Reveal sections on scroll, with a light stagger for side-by-side items.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const revealEls = root.querySelectorAll(".reveal");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("is-in"));
      return undefined;
    }
    const revealer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        revealer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    revealEls.forEach((el) => {
      const siblings = el.parentElement ? el.parentElement.querySelectorAll(":scope > .reveal") : [];
      const index = Array.prototype.indexOf.call(siblings, el);
      if (index > 0) el.style.transitionDelay = Math.min(index, 4) * 70 + "ms";
      revealer.observe(el);
    });
    return () => revealer.disconnect();
  }, []);

  // Pause the hero animation while it is off-screen.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !("IntersectionObserver" in window)) return undefined;
    const moving = stage.querySelectorAll(".platform-logo, .creator-core, .orbit-glow, .gather-ring");
    const observer = new IntersectionObserver((entries) => {
      const state = entries[0].isIntersecting ? "running" : "paused";
      moving.forEach((el) => { el.style.animationPlayState = state; });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const year = new Date().getFullYear();

  return (
    <div className="lp js" ref={rootRef}>
      <a className="skip-link" href="#main">Skip to content</a>

      <header
        ref={headerRef}
        className={`nav${scrolled ? " is-scrolled" : ""}${menuOpen ? " menu-open" : ""}`}
        id="site-header"
      >
        <div className="shell nav-inner">
          <a className="brand" href="#top" aria-label="CreatorAI home"><span className="brand-mark" aria-hidden="true">C</span>CreatorAI</a>
          <nav className={`nav-links${menuOpen ? " is-open" : ""}`} id="nav-links" aria-label="Main navigation" onClick={(e) => { if (e.target.closest("a")) closeMenu(); }}>
            <a href="#workflow">Workflow</a>
            <a href="#intelligence">AI intelligence</a>
            <a href="#platforms">Platforms</a>
            <a href="#faq">FAQ</a>
            <Link className="button button-light nav-cta-mobile" href={startHref}>Start creating <span aria-hidden="true">→</span></Link>
          </nav>
          <Link className="button button-light nav-cta" href={startHref}>Start creating <span aria-hidden="true">→</span></Link>
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="nav-links"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
            <span className="menu-bars" aria-hidden="true"></span>
          </button>
        </div>
      </header>

      <main id="main">
        {/* ================= Hero ================= */}
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero-bg" aria-hidden="true"></div>
          <div className="shell hero-inner">
            <div className="hero-copy">
              <p className="eyebrow"><span aria-hidden="true"></span> AI-powered creator operations</p>
              <h1 id="hero-title">Create once.<br /><em>Publish everywhere.</em></h1>
              <p className="hero-lede">Turn ideas, scripts, and raw footage into platform-ready content—without losing creative control.</p>
              <div className="hero-actions">
                <Link className="button button-light button-lg" href={startHref}>Start creating <span aria-hidden="true">→</span></Link>
                <a className="button button-ghost button-lg" href="#workflow">See how it works <span aria-hidden="true">↓</span></a>
              </div>
              <p className="micro-copy">One workspace for your whole content workflow.</p>
            </div>

            <div className="gather-stage" ref={stageRef} role="img" aria-label="Instagram, YouTube, TikTok, Facebook, LinkedIn and X gather toward the CreatorAI logo">
              <div className="stage-scale" aria-hidden="true">
                <div className="orbit-glow"></div>
                <div className="gather-ring"></div>
                <div className="platform-logo instagram" style={{ "--x": "-160px", "--y": "-140px", "--delay": "0s" }}>◎</div>
                <div className="platform-logo x-logo" style={{ "--x": "40px", "--y": "-200px", "--delay": ".06s" }}>𝕏</div>
                <div className="platform-logo youtube" style={{ "--x": "180px", "--y": "-100px", "--delay": ".12s" }}>▶</div>
                <div className="platform-logo tiktok" style={{ "--x": "190px", "--y": "95px", "--delay": ".18s" }}>♪</div>
                <div className="platform-logo linkedin" style={{ "--x": "-30px", "--y": "200px", "--delay": ".24s" }}>in</div>
                <div className="platform-logo facebook" style={{ "--x": "-185px", "--y": "110px", "--delay": ".3s" }}>f</div>
                <div className="creator-core">
                  <div className="core-mark">C</div>
                  <span>CreatorAI</span>
                </div>
              </div>
              <p className="stage-caption">One creative system.<br />Every platform.</p>
            </div>
          </div>
        </section>

        {/* ================= Creator problem ================= */}
        <section className="statement" aria-labelledby="problem-title">
          <div className="shell">
            <p className="section-label reveal">THE CREATOR PROBLEM</p>
            <h2 id="problem-title" className="reveal">Your workflow should not live in six different tabs.</h2>
            <p className="section-intro reveal">Creating content is already hard. Moving from idea to script to edit to publishing should feel like one connected flow—not a scavenger hunt.</p>
            <div className="tab-marquee reveal" role="region" aria-label="The six tools creators switch between today">
              <div className="tab-marquee-track">
                {[false, true].map((duplicate) => (
                  <ol className="tab-row" aria-hidden={duplicate || undefined} key={String(duplicate)}>
                    {CREATOR_TOOLS.map(([title, description], index) => (
                      <li key={title}><i className={index === 0 ? "active" : ""} aria-hidden="true"></i>{title}<small>{description}</small></li>
                    ))}
                  </ol>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ================= Workflow ================= */}
        <section id="workflow" className="workflow" aria-labelledby="workflow-title">
          <div className="shell">
            <div className="section-heading reveal">
              <p className="section-label">ONE CONNECTED WORKFLOW</p>
              <h2 id="workflow-title">From first thought to final post.</h2>
              <p>CreatorAI keeps the context with the content, so each next step begins exactly where the last one ended.</p>
            </div>
            <ol className="workflow-grid">
              <li className="reveal">
                <div className="workflow-card-copy"><span className="number">01</span>
                  <div className="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2"/><circle cx="12" cy="12" r="2.5"/></svg></div>
                  <h3>Capture the idea</h3><p>Save concepts, references, and brief notes before they disappear.</p>
                </div>
                <SocialPostPreview platform="instagram" index={1} title="Capture the idea" copy="A thought worth saving is a post waiting to happen." />
              </li>
              <li className="reveal">
                <div className="workflow-card-copy"><span className="number">02</span>
                  <div className="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 19l2.5-.6L18 7.9a1.9 1.9 0 0 0-2.7-2.7L4.6 15.8 4 18.3z"/><path d="M13.5 7l3 3"/></svg></div>
                  <h3>Shape the story</h3><p>Generate hooks, outlines, and scripts that match your voice.</p>
                </div>
                <SocialPostPreview platform="facebook" index={2} title="Shape the story" copy="Turn every raw thought into a hook your audience remembers." />
              </li>
              <li className="reveal">
                <div className="workflow-card-copy"><span className="number">03</span>
                  <div className="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4-2.5z"/><path d="M3 9h3M3 15h3M18 9h3M18 15h3"/></svg></div>
                  <h3>Make more from footage</h3><p>Find strong moments and turn long-form recordings into clips.</p>
                </div>
                <SocialPostPreview platform="instagram" index={3} title="Make more from footage" copy="One recording. A week of moments your audience can share." />
              </li>
              <li className="reveal">
                <div className="workflow-card-copy"><span className="number">04</span>
                  <div className="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20L20 4M9 4h11v11"/></svg></div>
                  <h3>Publish with purpose</h3><p>Adapt your finished content for every platform and audience.</p>
                </div>
                <SocialPostPreview platform="facebook" index={4} title="Publish with purpose" copy="The right format, audience and moment — all in one final check." />
              </li>
            </ol>
          </div>
        </section>

        {/* ================= Script-to-video intelligence ================= */}
        <section id="intelligence" className="feature-dark" aria-labelledby="intelligence-title">
          <div className="shell feature-layout">
            <div className="reveal">
              <p className="section-label">SCRIPT-TO-VIDEO INTELLIGENCE</p>
              <h2 id="intelligence-title">Your footage finally understands the brief.</h2>
              <p className="feature-copy">Connect a script to its raw footage. CreatorAI helps surface the moments that support each section, hook, and story beat.</p>
              <ul className="check-list">
                <li><span aria-hidden="true">✓</span> Connect scripts with raw footage</li>
                <li><span aria-hidden="true">✓</span> Surface the moments behind every hook and beat</li>
                <li><span aria-hidden="true">✓</span> Find clip-worthy moments faster</li>
                <li><span aria-hidden="true">✓</span> AI suggestions stay fully editable</li>
              </ul>
            </div>
            <figure className="video-card reveal" aria-label="Example: a script line matched to a moment in the footage">
              <div className="video-top"><span className="red-dot" aria-hidden="true"></span><span>CreatorAI editor</span><span className="time">01:24 / 08:52</span></div>
              <div className="video-preview">
                <div className="play" aria-hidden="true">▶</div>
                <div className="script-chip">Hook found · 00:12</div>
                <div className="beat-chip">Matches script beat 1</div>
              </div>
              <div className="timeline" aria-hidden="true"><i></i><b></b><i></i><i></i><b></b><i></i><span className="playhead"></span></div>
              <figcaption className="video-bottom"><span>“Start with the moment that changes everything…”</span><span className="fake-button" aria-hidden="true">Make clip</span></figcaption>
            </figure>
          </div>
        </section>

        {/* ================= Platforms ================= */}
        <section id="platforms" className="platforms" aria-labelledby="platforms-title">
          <div className="shell">
            <div className="section-heading centered reveal">
              <p className="section-label">MULTI-PLATFORM BY DESIGN</p>
              <h2 id="platforms-title">One source. Many native formats.</h2>
              <p>Build content once, then shape it for where your audience actually watches.</p>
            </div>
            <div className="platform-cards">
              <article className="reveal"><span className="social instagram-bg" aria-hidden="true">◎</span><h3>Instagram</h3><p>Reels, carousels, captions, and visual hooks.</p><span className="format-tag">9:16 · 4:5</span></article>
              <article className="reveal"><span className="social facebook-bg" aria-hidden="true">f</span><h3>Facebook</h3><p>Posts and video formats that keep communities moving.</p><span className="format-tag">4:5 · 1:1</span></article>
            </div>
            <p className="platform-note reveal">LinkedIn and X formats are <span className="planned">Planned</span></p>
          </div>
        </section>

        {/* ================= Creator control ================= */}
        <section className="control" aria-labelledby="control-title">
          <div className="shell">
            <div className="control-card reveal">
              <div>
                <p className="section-label">AI ASSISTS. YOU DECIDE.</p>
                <h2 id="control-title">Creative control stays with the creator.</h2>
              </div>
              <div className="control-side">
                <ul className="decision-list" aria-label="What CreatorAI suggests">
                  <li><span>Clips</span><em>You choose</em></li>
                  <li><span>Scripts &amp; hooks</span><em>You choose</em></li>
                  <li><span>Edits</span><em>You choose</em></li>
                  <li><span>What gets published</span><em>You choose</em></li>
                </ul>
                <p>CreatorAI suggests the next best move. You choose what stays, what changes, and what gets published.</p>
                <Link className="button button-dark" href={startHref}>Explore CreatorAI <span aria-hidden="true">→</span></Link>
              </div>
            </div>
          </div>
        </section>

        {/* ================= FAQ ================= */}
        <section id="faq" className="faq" aria-labelledby="faq-title">
          <div className="shell faq-layout">
            <div className="section-heading reveal"><p className="section-label">FAQ</p><h2 id="faq-title">Built for the way creators actually work.</h2></div>
            <div className="faq-list reveal">
              {FAQ_ITEMS.map((item, index) => (
                <details
                  key={item.q}
                  open={openFaq === index}
                  onToggle={(e) => {
                    // One answer open at a time.
                    if (e.currentTarget.open) setOpenFaq(index);
                    else if (openFaq === index) setOpenFaq(-1);
                  }}
                >
                  <summary>{item.q}<span aria-hidden="true">+</span></summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ================= Final CTA ================= */}
        <section id="get-started" className="final-cta" aria-labelledby="cta-title">
          <div className="cta-glow" aria-hidden="true"></div>
          <div className="shell reveal">
            <p className="section-label">CREATE WITH CONTEXT</p>
            <h2 id="cta-title">Make the content.<br /><em>Keep the momentum.</em></h2>
            <Link className="button button-light button-lg" href={startHref}>Start creating <span aria-hidden="true">→</span></Link>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="shell footer-inner">
          <a className="brand" href="#top" aria-label="CreatorAI home"><span className="brand-mark" aria-hidden="true">C</span>CreatorAI</a>
          <p>© <span suppressHydrationWarning>{year}</span> CreatorAI. Built for creators who make more.</p>
          <a className="back-top" href="#top">Back to top <span aria-hidden="true">↑</span></a>
        </div>
      </footer>
    </div>
  );
}
