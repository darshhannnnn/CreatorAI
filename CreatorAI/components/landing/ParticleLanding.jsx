"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ParticleField from "./ParticleField";

gsap.registerPlugin(ScrollTrigger);

const NAV_ITEMS = [
  { id: "hero", label: "Overview", target: 0.0 },
  { id: "idea", label: "Idea", target: 0.2 },
  { id: "story", label: "Story", target: 0.4 },
  { id: "clips", label: "Clips", target: 0.6 },
  { id: "publish", label: "Publish", target: 0.8 },
];

const PIPELINE_STEPS = [
  {
    key: "story",
    label: "STORY",
    copy: "Raw thoughts become crisp hooks, dialogue beats, and a structured script in your voice.",
  },
  {
    key: "clips",
    label: "CLIPS",
    copy: "Long recordings turn into scroll-stopping moments framed automatically with full control.",
  },
  {
    key: "publish",
    label: "PUBLISH",
    copy: "Every cut adapts cleanly into vertical native formats ready to schedule anywhere.",
  },
];

const STATIC_STAGES = [
  {
    id: "idea",
    kicker: "01 · IDEA",
    title: "Start with a rough idea.",
    body: "Capture a stray thought or voice note before it disappears. One canvas gathers everything into focus.",
  },
  {
    id: "story",
    kicker: "02 · STORY",
    title: "Shape it into a story.",
    body: "Watch scattered notes organize into structured hooks, scenes, and a living script in your voice.",
  },
  {
    id: "clips",
    kicker: "03 · CLIPS",
    title: "Turn footage into clips.",
    body: "Surface the strongest moments in raw recordings and cut them into crisp, shareable sequences.",
  },
  {
    id: "publish",
    kicker: "04 · PUBLISH",
    title: "Publish it everywhere.",
    body: "Adapt one finished cut into vertical formats built natively for every feed.",
  },
];

// Smoothstep helper for buttery, locked DOM-to-WebGL choreography
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Opacity + gentle vertical drift envelope for a single stage's copy
function stageEnvelope(p, fadeInStart, fadeInEnd, fadeOutStart, fadeOutEnd) {
  const enter = fadeInStart < 0 ? 1 : smoothstep(fadeInStart, fadeInEnd, p);
  const exit = fadeOutStart > 5 ? 1 : 1 - smoothstep(fadeOutStart, fadeOutEnd, p);
  const opacity = enter * exit;
  const y = (1 - enter) * 22 - (1 - exit) * 22;
  return { opacity, y };
}

export default function ParticleLanding({ fontClassName }) {
  const { status } = useSession();
  const isAuthed = status === "authenticated";
  const authHref = isAuthed ? "/dashboard" : "/login";
  const authLabel = isAuthed ? "Dashboard" : "Login";

  const scrollTrackRef = useRef(null);
  const targetProgressRef = useRef(0);
  const activeStageRef = useRef(0);

  // Refs mutated directly from the single unified RAF loop (zero React re-renders!)
  const coreGlowRef = useRef(null);
  const scrollCueRef = useRef(null);
  const heroCopyRef = useRef(null);
  const s1CopyRef = useRef(null);
  const s2CopyRef = useRef(null);
  const s3CopyRef = useRef(null);
  const s4CopyRef = useRef(null);
  const s5CopyRef = useRef(null);
  const railRef = useRef(null);
  const railLineRef = useRef(null);
  const railDescRef = useRef(null);
  const railTabRefs = useRef([]);
  const navBtnRefs = useRef([]);

  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mobileMq = window.matchMedia("(max-width: 767px)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setIsMobile(mobileMq.matches);
      setReducedMotion(motionMq.matches);
    };
    sync();
    mobileMq.addEventListener("change", sync);
    motionMq.addEventListener("change", sync);
    return () => {
      mobileMq.removeEventListener("change", sync);
      motionMq.removeEventListener("change", sync);
    };
  }, []);

  // GSAP ScrollTrigger feeds pure raw target progress (no double damping!)
  useEffect(() => {
    if (reducedMotion) return undefined;
    const track = scrollTrackRef.current;
    if (!track) return undefined;

    const trigger = ScrollTrigger.create({
      trigger: track,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        targetProgressRef.current = self.progress * 5.0;
      },
    });

    return () => trigger.kill();
  }, [reducedMotion]);

  // Single unified frame callback driven by ParticleField's damped smoothProgress
  // Keeps particles, glowing core, headlines, and pipeline rail 100% locked at 60fps!
  const applyProgressToDOM = useCallback((p) => {
    const apply = (el, env, interactive = false) => {
      if (!el) return;
      el.style.opacity = env.opacity.toFixed(4);
      el.style.transform = `translate3d(0, ${env.y.toFixed(2)}px, 0)`;
      if (interactive) {
        el.style.pointerEvents = env.opacity > 0.35 ? "auto" : "none";
      }
    };

    // Hero (0.0 -> 0.55)
    apply(heroCopyRef.current, stageEnvelope(p, -1, 0, 0.22, 0.62), true);
    // Stage 1: Reaching hands + glowing orb (peaks cleanly at p = 1.0, sky above hands!)
    apply(s1CopyRef.current, stageEnvelope(p, 0.68, 0.96, 1.24, 1.54));
    // Stage 2: Script page (peaks at p = 2.0)
    apply(s2CopyRef.current, stageEnvelope(p, 1.68, 1.96, 2.24, 2.54));
    // Stage 3: Film strip + play symbol (peaks at p = 3.0)
    apply(s3CopyRef.current, stageEnvelope(p, 2.68, 2.96, 3.24, 3.54));
    // Stage 4: Three vertical phones (peaks at p = 4.0)
    apply(s4CopyRef.current, stageEnvelope(p, 3.68, 3.96, 4.24, 4.52));
    // Stage 5: Calm horizon + "Start creating" CTA (peaks at p = 5.0)
    apply(s5CopyRef.current, stageEnvelope(p, 4.56, 4.86, 6, 7), true);

    // Bottom-right stepped rail visible throughout Stages 2, 3, 4
    apply(railRef.current, stageEnvelope(p, 1.68, 1.94, 4.24, 4.52));

    // Scroll cue fades gently right as user starts scrolling
    if (scrollCueRef.current) {
      const cueOpacity = 1 - smoothstep(0.02, 0.28, p);
      scrollCueRef.current.style.opacity = cueOpacity.toFixed(3);
    }

    // Discrete active pill / pipeline step updates only on stage cross
    const idx = Math.round(p);
    if (idx !== activeStageRef.current) {
      activeStageRef.current = idx;
      navBtnRefs.current.forEach((btn, i) => {
        if (btn) btn.classList.toggle("is-active", i === Math.min(idx, 4));
      });
      const pipeIdx = idx - 2;
      if (pipeIdx >= 0 && pipeIdx <= 2) {
        railTabRefs.current.forEach((tab, i) => {
          if (tab) tab.classList.toggle("is-active", i === pipeIdx);
        });
        if (railDescRef.current) {
          railDescRef.current.textContent = PIPELINE_STEPS[pipeIdx].copy;
        }
        if (railLineRef.current) {
          railLineRef.current.style.transform = `scaleX(${(pipeIdx + 1) / 3})`;
        }
      }
    }

    // Smooth atmospheric glowing core synchronized exactly behind each focal shape
    if (coreGlowRef.current) {
      const narrow = window.innerWidth < 768;
      let gx = 0;
      let gy = 30;
      let gs = 0.65;
      let go = 0.24;

      if (p < 1.0) {
        const t = smoothstep(0, 1, p);
        gy = narrow ? 28 - t * 30 : 30 - t * 18.5; // lands dead-center on exact orb between hands
        gs = 0.65 + t * 0.40;
        go = 0.22 + t * 0.62;
      } else if (p < 2.0) {
        const t = smoothstep(1, 2, p);
        gx = narrow ? 0 : t * 22;
        gy = narrow ? -2 - t * 14 : 11.5 - t * 12.5;
        gs = 1.05 - t * 0.15;
        go = 0.84 - t * 0.34;
      } else if (p < 3.0) {
        const t = smoothstep(2, 3, p);
        gx = narrow ? 0 : 22 - t * 12;
        gy = narrow ? -16 + t * 2 : -1 + t * 4;
        gs = 0.9 + t * 0.2;
        go = 0.5 + t * 0.32;
      } else if (p < 4.0) {
        const t = smoothstep(3, 4, p);
        gx = narrow ? 0 : 10 + t * 2;
        gy = narrow ? -14 : 3;
        gs = 1.1 - t * 0.08;
        go = 0.82 - t * 0.16;
      } else {
        const t = smoothstep(4, 5, p);
        gx = narrow ? 0 : 12 - t * 12;
        gy = narrow ? -14 + t * 38 : 3 + t * 22;
        gs = 1.02 + t * 0.82;
        go = 0.66 - t * 0.12;
      }
      coreGlowRef.current.style.transform = `translate3d(${gx}vw, ${gy}vh, 0) scale(${gs})`;
      coreGlowRef.current.style.opacity = go.toFixed(3);
    }
  }, []);

  const jumpTo = (fraction) => {
    if (reducedMotion) return;
    const track = scrollTrackRef.current;
    if (!track) return;
    const scrollable = track.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: track.offsetTop + scrollable * fraction,
      behavior: "smooth",
    });
  };

  return (
    <div className={`lp ${fontClassName || ""}`}>
      <a className="lp-skip" href="#main">
        Skip to content
      </a>

      {/* Minimal top bar */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <button
            type="button"
            className="lp-brand"
            aria-label="CreatorAI home"
            onClick={() => jumpTo(0)}
          >
            <img
              src="/creatorai-mark.svg"
              alt=""
              width={28}
              height={28}
              aria-hidden="true"
              className="lp-brand-mark"
            />
            <span>CreatorAI</span>
          </button>

          {!reducedMotion && (
            <nav className="lp-nav-pill" aria-label="Primary">
              {NAV_ITEMS.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  ref={(el) => {
                    navBtnRefs.current[i] = el;
                  }}
                  className={i === 0 ? "is-active" : undefined}
                  onClick={() => jumpTo(item.target)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          <Link className="lp-login-pill" href={authHref}>
            {authLabel}
          </Link>
        </div>
      </header>

      <main id="main">
        {reducedMotion ? (
          <div className="lp-static">
            <section className="lp-static-hero">
              <p className="lp-kicker">AI FOR CREATORS</p>
              <h1 className="lp-h1">
                Create Once.
                <br />
                Publish Everywhere.
              </h1>
              <p className="lp-sub">
                Turn raw ideas, scripts, and footage into platform-ready content — without losing creative control.
              </p>
              <div className="lp-cta-row">
                <a className="lp-btn-ghost" href="#idea">
                  See the flow
                </a>
                <Link className="lp-btn-solid" href="/login">
                  <span>Start creating</span>
                  <span className="lp-btn-arrow" aria-hidden="true">→</span>
                </Link>
              </div>
            </section>

            {STATIC_STAGES.map((st) => (
              <section key={st.id} id={st.id} className="lp-static-block">
                <p className="lp-kicker">{st.kicker}</p>
                <h2 className="lp-h2">{st.title}</h2>
                <p className="lp-sub">{st.body}</p>
              </section>
            ))}

            <section className="lp-static-block lp-static-final">
              <h2 className="lp-h2">Ready to shape your next idea?</h2>
              <div className="lp-cta-row">
                <Link className="lp-btn-solid" href="/login">
                  <span>Start creating</span>
                  <span className="lp-btn-arrow" aria-hidden="true">→</span>
                </Link>
              </div>
            </section>
          </div>
        ) : (
          <section
            ref={scrollTrackRef}
            className="lp-scroll-track"
            aria-label="CreatorAI interactive story"
          >
            <div className="lp-stage">
              <div ref={coreGlowRef} className="lp-core-glow" aria-hidden="true" />

              <ParticleField
                targetProgressRef={targetProgressRef}
                onProgressFrame={applyProgressToDOM}
                isMobile={isMobile}
              />

              <div className="lp-vignette" aria-hidden="true" />

              {/* Beat 0 — Hero */}
              <div ref={heroCopyRef} className="lp-copy lp-copy-hero">
                <p className="lp-kicker">AI FOR CREATORS</p>
                <h1 className="lp-h1">
                  Create Once.
                  <br />
                  Publish Everywhere.
                </h1>
                <p className="lp-sub">
                  One workspace that turns rough ideas, scripts, and raw footage into platform-ready content — in your voice.
                </p>
                <div className="lp-cta-row">
                  <button
                    type="button"
                    className="lp-btn-ghost"
                    onClick={() => jumpTo(0.2)}
                  >
                    See the flow
                  </button>
                  <Link className="lp-btn-solid" href="/login">
                    <span>Start creating</span>
                    <span className="lp-btn-arrow" aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>

              {/* Beat 1 — Stage 1: Sky headline cleanly ABOVE the reaching hands & orb */}
              <div ref={s1CopyRef} className="lp-copy lp-copy-sky" style={{ opacity: 0 }}>
                <p className="lp-kicker">01 · IDEA</p>
                <h2 className="lp-h2">Start with a rough idea.</h2>
                <p className="lp-sub">
                  One drifting field captures every spark before it slips away.
                </p>
              </div>

              {/* Beat 2 — Stage 2: Script page */}
              <div ref={s2CopyRef} className="lp-copy lp-copy-topleft" style={{ opacity: 0 }}>
                <p className="lp-kicker">02 · STORY</p>
                <h2 className="lp-h2">
                  Shape it into
                  <br />
                  a story.
                </h2>
              </div>

              {/* Beat 3 — Stage 3: Film strip + play symbol */}
              <div ref={s3CopyRef} className="lp-copy lp-copy-topleft" style={{ opacity: 0 }}>
                <p className="lp-kicker">03 · CLIPS</p>
                <h2 className="lp-h2">
                  Turn footage
                  <br />
                  into clips.
                </h2>
              </div>

              {/* Beat 4 — Stage 4: Three vertical phones */}
              <div ref={s4CopyRef} className="lp-copy lp-copy-topleft" style={{ opacity: 0 }}>
                <p className="lp-kicker">04 · PUBLISH</p>
                <h2 className="lp-h2">
                  Publish it
                  <br />
                  everywhere.
                </h2>
              </div>

              {/* Beat 5 — Calm Horizon + CTA */}
              <div
                ref={s5CopyRef}
                className="lp-copy lp-copy-final"
                style={{ opacity: 0, pointerEvents: "none" }}
              >
                <p className="lp-kicker">05 · LAUNCH</p>
                <h2 className="lp-h2">
                  Your next idea,
                  <br />
                  ready for the world.
                </h2>
                <div className="lp-cta-row">
                  <Link className="lp-btn-solid" href="/login">
                    <span>Start creating</span>
                    <span className="lp-btn-arrow" aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>

              {/* Bottom-right stepped pipeline strip */}
              <aside ref={railRef} className="lp-rail" aria-label="Workflow steps" style={{ opacity: 0 }}>
                <div className="lp-rail-tabs">
                  {PIPELINE_STEPS.map((step, i) => (
                    <button
                      key={step.key}
                      type="button"
                      ref={(el) => {
                        railTabRefs.current[i] = el;
                      }}
                      className={i === 0 ? "is-active" : undefined}
                      onClick={() => jumpTo(0.4 + i * 0.2)}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>
                <div className="lp-rail-track" aria-hidden="true">
                  <span ref={railLineRef} className="lp-rail-fill" />
                </div>
                <p ref={railDescRef} className="lp-rail-desc">
                  {PIPELINE_STEPS[0].copy}
                </p>
              </aside>

              <div ref={scrollCueRef} className="lp-scroll-cue" aria-hidden="true">
                <span>Scroll down</span>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
