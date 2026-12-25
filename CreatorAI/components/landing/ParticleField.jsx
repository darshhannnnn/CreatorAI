"use client";

import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  DESKTOP_PARTICLE_COUNT,
  MOBILE_PARTICLE_COUNT,
  generateParticleAttributes,
} from "./particleShapes";

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform vec2 uMouse;
  uniform float uIsMobile;

  attribute vec3 aSpark;
  attribute vec3 aScript;
  attribute vec3 aFilm;
  attribute vec3 aPhones;
  attribute vec3 aHorizon;
  attribute vec3 aAccentA;
  attribute vec3 aAccentB;
  attribute vec3 aBrightA;
  attribute vec3 aBrightB;
  attribute vec3 aRandom;
  attribute float aSize;

  varying float vAccent;
  varying float vAlpha;
  varying float vGlow;

  vec3 rotY(vec3 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
  }

  // Crisp staggered transition with generous settled rest plateau on every stage
  float stageMix(float p, float start, float stagger) {
    float s = start + stagger * 0.11;
    return smoothstep(s, s + 0.46, p);
  }

  void main() {
    float stagger = aRandom.x;
    float phase = aRandom.y;
    float swirl = aRandom.z;

    float t1 = stageMix(uProgress, 0.20, stagger); // hero    -> hands + orb
    float t2 = stageMix(uProgress, 1.20, stagger); // hands   -> script
    float t3 = stageMix(uProgress, 2.20, stagger); // script  -> film
    float t4 = stageMix(uProgress, 3.20, stagger); // film    -> phones
    float t5 = stageMix(uProgress, 4.20, stagger); // phones  -> horizon

    float mobile = step(0.5, uIsMobile);
    float sSpark   = mix(1.0, 0.50, mobile);
    float sScript  = mix(0.95, 0.60, mobile);
    float sFilm    = mix(0.84, 0.44, mobile);
    float sPhones  = mix(0.90, 0.50, mobile);
    float sHorizon = mix(1.05, 0.78, mobile);

    vec3 offHero    = vec3(0.0, mix(-0.08, -0.35, mobile), 0.0);
    vec3 offSpark   = vec3(0.0, mix(-0.06, 0.26, mobile), 0.0);
    vec3 offScript  = vec3(mix(1.38, 0.0, mobile), mix(0.04, 0.48, mobile), mix(0.05, -0.25, mobile));
    vec3 offFilm    = vec3(mix(0.62, 0.0, mobile), mix(-0.14, 0.35, mobile), mix(-0.2, -0.45, mobile));
    vec3 offPhones  = vec3(mix(0.75, 0.0, mobile), mix(-0.06, 0.35, mobile), mix(-0.15, -0.35, mobile));
    vec3 offHorizon = vec3(0.0, mix(-0.22, -0.45, mobile), 0.0);

    // Subtle living motion unique to each formation
    vec3 pHero = position + vec3(
      sin(uTime * 0.22 + position.x * 0.55) * 0.07,
      sin(uTime * 0.42 + position.x * 0.8 + position.z * 0.9) * 0.08,
      cos(uTime * 0.20 + phase * 6.28) * 0.04
    ) + offHero;

    // Gentle living breath on the reaching hands + floating orb
    float handSide = sign(aSpark.x);
    float isOrb = step(length(vec2(aSpark.x, aSpark.y + 0.50)), 0.52);
    vec3 handBreath = vec3(
      handSide * sin(uTime * 0.55) * 0.045 * (1.0 - isOrb),
      sin(uTime * 0.48 + handSide * 0.8) * 0.032,
      0.0
    );
    vec3 pSpark = aSpark * sSpark + handBreath + offSpark;

    vec3 pScript = rotY(aScript * sScript, sin(uTime * 0.32) * 0.045) + vec3(
      0.0,
      sin(uTime * 0.52 + aScript.x * 0.5) * 0.025,
      0.0
    ) + offScript;

    vec3 pFilm = rotY(aFilm * sFilm, sin(uTime * 0.30) * 0.04) + vec3(
      0.0,
      sin(uTime * 0.46 + aFilm.x * 0.4) * 0.024,
      0.0
    ) + offFilm;

    vec3 pPhones = rotY(aPhones * sPhones, sin(uTime * 0.28) * 0.032) + vec3(
      0.0,
      cos(uTime * 0.50 + aPhones.x * 0.7) * 0.024,
      0.0
    ) + offPhones;

    vec3 pHorizon = aHorizon * sHorizon + vec3(
      0.0,
      sin(uTime * 0.36 + aHorizon.x * 0.42 + aHorizon.z * 0.35) * 0.05,
      0.0
    ) + offHorizon;

    // Pure reversible morph chain
    vec3 pos = mix(pHero, pSpark, t1);
    float burst = sin(t1 * 3.14159265) * 0.75;

    pos = mix(pos, pScript, t2);
    burst += sin(t2 * 3.14159265) * 1.15;

    pos = mix(pos, pFilm, t3);
    burst += sin(t3 * 3.14159265) * 1.05;

    pos = mix(pos, pPhones, t4);
    burst += sin(t4 * 3.14159265) * 0.95;

    pos = mix(pos, pHorizon, t5);
    burst += sin(t5 * 3.14159265) * 0.85;

    // Silky mid-transition swirl burst
    if (burst > 0.001) {
      pos = rotY(pos, burst * 0.42 * swirl);
      vec3 drift = vec3(
        sin(phase * 12.566 + uProgress * 3.0),
        cos(stagger * 12.566 + uProgress * 2.5),
        sin(swirl * 9.424 + uProgress * 2.8)
      );
      pos += drift * burst * 0.68;
    }

    // Subtle depth-weighted mouse parallax
    float depthW = clamp((pos.z + 4.8) / 7.5, 0.2, 1.25);
    pos.x += uMouse.x * 0.22 * depthW;
    pos.y += uMouse.y * 0.14 * depthW;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Blend per-stage warm accent and sculpted Fresnel brightness
    float acc = mix(aAccentA.x, aAccentA.y, t1);
    acc = mix(acc, aAccentA.z, t2);
    acc = mix(acc, aAccentB.x, t3);
    acc = mix(acc, aAccentB.y, t4);
    acc = mix(acc, aAccentB.z, t5);

    float brt = mix(aBrightA.x, aBrightA.y, t1);
    brt = mix(brt, aBrightA.z, t2);
    brt = mix(brt, aBrightB.x, t3);
    brt = mix(brt, aBrightB.y, t4);
    brt = mix(brt, aBrightB.z, t5);

    vAccent = clamp(acc, 0.0, 1.0);
    vGlow = vAccent;

    float twinkle = 0.82 + 0.18 * sin(uTime * (1.0 + phase * 1.6) + stagger * 22.0);
    float burstDim = 1.0 - clamp(burst * 0.16, 0.0, 0.26);
    vAlpha = clamp(brt * twinkle * burstDim, 0.04, 0.96);

    // Razor-sharp stippled pinpoint sizing matching the reference hand contours
    float rawSize = (0.76 + aSize * 0.44) * mix(1.0, 1.15, vAccent) * uPixelRatio * (11.2 / max(-mvPos.z, 2.2));
    gl_PointSize = clamp(rawSize, 1.15, 5.2);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying float vAccent;
  varying float vAlpha;
  varying float vGlow;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp pinpoint dot with subtle clean anti-aliased edge
    float disc = smoothstep(0.5, 0.16, d);
    float hot  = smoothstep(0.22, 0.0, d);

    // Pure silver-white stipple + single warm amber-to-coral accent on focal core
    vec3 silver  = vec3(0.95, 0.96, 0.98);
    vec3 coral   = vec3(1.00, 0.42, 0.30);
    vec3 amber   = vec3(1.00, 0.74, 0.36);
    vec3 hotCore = vec3(1.00, 0.96, 0.88);

    vec3 warm = mix(coral, amber, smoothstep(0.25, 0.85, vAccent));
    vec3 color = mix(silver, warm, smoothstep(0.18, 0.78, vAccent));
    color = mix(color, hotCore, hot * vGlow * 0.55);

    // IMPORTANT: Three.js AdditiveBlending already uses SRC_ALPHA,
    // so do NOT pre-multiply color by alpha (that dimmed silhouettes by 4x!).
    float alpha = disc * vAlpha;
    gl_FragColor = vec4(color, alpha);
  }
`;

function ParticlePoints({ targetProgressRef, onProgressFrame, isMobile }) {
  const materialRef = useRef(null);
  const smoothProgressRef = useRef(0);
  const mouseTarget = useRef(new THREE.Vector2(0, 0));
  const mouseCurrent = useRef(new THREE.Vector2(0, 0));
  const { gl, size } = useThree();

  const count = isMobile ? MOBILE_PARTICLE_COUNT : DESKTOP_PARTICLE_COUNT;

  const geometry = useMemo(() => {
    const attrs = generateParticleAttributes(count);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(attrs.hero, 3));
    geom.setAttribute("aSpark", new THREE.BufferAttribute(attrs.spark, 3));
    geom.setAttribute("aScript", new THREE.BufferAttribute(attrs.script, 3));
    geom.setAttribute("aFilm", new THREE.BufferAttribute(attrs.film, 3));
    geom.setAttribute("aPhones", new THREE.BufferAttribute(attrs.phones, 3));
    geom.setAttribute("aHorizon", new THREE.BufferAttribute(attrs.horizon, 3));
    geom.setAttribute("aAccentA", new THREE.BufferAttribute(attrs.accentA, 3));
    geom.setAttribute("aAccentB", new THREE.BufferAttribute(attrs.accentB, 3));
    geom.setAttribute("aBrightA", new THREE.BufferAttribute(attrs.brightA, 3));
    geom.setAttribute("aBrightB", new THREE.BufferAttribute(attrs.brightB, 3));
    geom.setAttribute("aRandom", new THREE.BufferAttribute(attrs.random, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(attrs.size, 1));
    return geom;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uIsMobile: { value: isMobile ? 1.0 : 0.0 },
    }),
    [isMobile]
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(() => {
    if (!materialRef.current) return;
    materialRef.current.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    materialRef.current.uniforms.uIsMobile.value = isMobile ? 1.0 : 0.0;
  }, [gl, size.width, size.height, isMobile]);

  useEffect(() => {
    const onPointerMove = (e) => {
      mouseTarget.current.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        -((e.clientY / window.innerHeight) * 2 - 1)
      );
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, []);

  useFrame((_, delta) => {
    const mat = materialRef.current;
    if (!mat) return;
    const dt = Math.min(delta, 0.05);

    // Single unified critically-damped inertia curve drives BOTH WebGL particles
    // AND DOM text/glow overlays in lockstep — buttery smooth with zero lag mismatch!
    const progEase = 1 - Math.exp(-5.4 * dt);
    const mouseEase = 1 - Math.exp(-4.0 * dt);

    const nextP =
      smoothProgressRef.current +
      (targetProgressRef.current - smoothProgressRef.current) * progEase;
    smoothProgressRef.current = nextP;

    mat.uniforms.uTime.value += dt;
    mat.uniforms.uProgress.value = nextP;

    mouseCurrent.current.lerp(mouseTarget.current, mouseEase);
    mat.uniforms.uMouse.value.copy(mouseCurrent.current);

    if (onProgressFrame) {
      onProgressFrame(nextP);
    }
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={materialRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const emptySubscribe = () => () => {};
let cachedWebGLSupport = null;

function canUseWebGL() {
  if (typeof window === "undefined") return true;
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  try {
    const canvas = document.createElement("canvas");
    cachedWebGLSupport = Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    cachedWebGLSupport = false;
  }
  return cachedWebGLSupport;
}

function WebGLFallback() {
  return (
    <div className="lp-fallback" aria-hidden="true">
      <div className="lp-fallback-orb" />
      <div className="lp-fallback-ring" />
    </div>
  );
}

export default function ParticleField({
  targetProgressRef,
  onProgressFrame,
  isMobile,
}) {
  const webglSupported = useSyncExternalStore(
    emptySubscribe,
    canUseWebGL,
    () => true
  );
  const [contextFailed, setContextFailed] = useState(false);

  if (!webglSupported || contextFailed) {
    return <WebGLFallback />;
  }

  return (
    <CanvasErrorBoundary
      fallback={<WebGLFallback />}
      onError={() => setContextFailed(true)}
    >
      <div className="lp-canvas-wrap" aria-hidden="true">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0, 6.2], fov: 44, near: 0.1, far: 45 }}
          gl={{
            antialias: false,
            alpha: true,
            powerPreference: "high-performance",
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener(
              "webglcontextlost",
              (e) => {
                e.preventDefault();
                setContextFailed(true);
              },
              false
            );
          }}
        >
          <ParticlePoints
            targetProgressRef={targetProgressRef}
            onProgressFrame={onProgressFrame}
            isMobile={isMobile}
          />
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
