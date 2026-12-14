import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Lock, Sparkles } from 'lucide-react';

const CARD_HILL_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011352_4b303e86-b02b-4b54-b032-b156a30b93df.png&w=1600&q=88';
const CARD_GRASS_CLOSEUP_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011418_dc4d707b-fbde-44d3-8e67-c8d60191cc44.png&w=1800&q=88';
const AVATAR_SHEET =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261202_130651_c9bdb65d-3c1a-46b7-8fca-9306bb4f480f.png&w=600&q=88';

/* ---------- Card 1: Two-Disc Spring & Fixed-Rod Physics Toy ---------- */
function ReaderPhysicsToy() {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const discARef = useRef<HTMLDivElement | null>(null);
  const discBRef = useRef<HTMLDivElement | null>(null);
  const rodRef = useRef<SVGLineElement | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const homeA = { x: 146, y: 102 };
    const homeB = { x: 244, y: 176 };
    const rodLen = Math.hypot(homeB.x - homeA.x, homeB.y - homeA.y);

    const a = { x: homeA.x, y: homeA.y, vx: 0, vy: 0 };
    const b = { x: homeB.x, y: homeB.y, vx: 0, vy: 0 };
    const pointer = { x: 0, y: 0, inside: false, grab: null as 'a' | 'b' | null };

    const updatePointer = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 390;
      pointer.y = ((e.clientY - r.top) / Math.max(1, r.height)) * 260;
      pointer.inside = true;
    };

    const onDown = (e: PointerEvent) => {
      updatePointer(e);
      const dA = Math.hypot(pointer.x - a.x, pointer.y - a.y);
      const dB = Math.hypot(pointer.x - b.x, pointer.y - b.y);
      if (dA < 56) {
        pointer.grab = 'a';
        box.setPointerCapture(e.pointerId);
      } else if (dB < 48) {
        pointer.grab = 'b';
        box.setPointerCapture(e.pointerId);
      }
    };

    const onMove = (e: PointerEvent) => {
      updatePointer(e);
    };

    const onUp = (e: PointerEvent) => {
      pointer.grab = null;
      if (box.hasPointerCapture(e.pointerId)) {
        box.releasePointerCapture(e.pointerId);
      }
    };

    const onLeave = () => {
      pointer.inside = false;
      pointer.grab = null;
    };

    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    box.addEventListener('pointerleave', onLeave);

    let rafId = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const step = () => {
      if (!reducedMotion) {
        // Spring home
        a.vx += (homeA.x - a.x) * 0.045;
        a.vy += (homeA.y - a.y) * 0.045;
        b.vx += (homeB.x - b.x) * 0.045;
        b.vy += (homeB.y - b.y) * 0.045;

        // Cursor attraction or grab
        if (pointer.grab === 'a') {
          a.vx = (pointer.x - a.x) * 0.42;
          a.vy = (pointer.y - a.y) * 0.42;
        } else if (pointer.grab === 'b') {
          b.vx = (pointer.x - b.x) * 0.42;
          b.vy = (pointer.y - b.y) * 0.42;
        } else if (pointer.inside) {
          for (const node of [a, b]) {
            const dx = pointer.x - node.x;
            const dy = pointer.y - node.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 8 && dist < 175) {
              const pull = (1 - dist / 175) * 1.15;
              node.vx += (dx / dist) * pull;
              node.vy += (dy / dist) * pull;
            }
          }
        }

        a.vx *= 0.86;
        a.vy *= 0.86;
        b.vx *= 0.86;
        b.vy *= 0.86;

        a.x += a.vx;
        a.y += a.vy;
        b.x += b.vx;
        b.y += b.vy;

        // Fixed-length rod constraint
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const diff = (dist - rodLen) / dist;
        if (pointer.grab === 'a') {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else if (pointer.grab === 'b') {
          a.x += dx * diff;
          a.y += dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
        }

        // Clamp softly inside bounds
        a.x = Math.max(54, Math.min(336, a.x));
        a.y = Math.max(54, Math.min(206, a.y));
        b.x = Math.max(46, Math.min(344, b.x));
        b.y = Math.max(46, Math.min(214, b.y));
      }

      if (discARef.current) {
        discARef.current.style.transform = `translate3d(${(a.x / 390) * 100}%, 0, 0)`;
        discARef.current.style.left = `${(a.x / 390) * 100}%`;
        discARef.current.style.top = `${(a.y / 260) * 100}%`;
        discARef.current.style.transform = 'translate(-50%, -50%)';
      }
      if (discBRef.current) {
        discBRef.current.style.left = `${(b.x / 390) * 100}%`;
        discBRef.current.style.top = `${(b.y / 260) * 100}%`;
        discBRef.current.style.transform = 'translate(-50%, -50%)';
      }
      if (rodRef.current) {
        rodRef.current.setAttribute('x1', a.x.toFixed(1));
        rodRef.current.setAttribute('y1', a.y.toFixed(1));
        rodRef.current.setAttribute('x2', b.x.toFixed(1));
        rodRef.current.setAttribute('y2', b.y.toFixed(1));
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerup', onUp);
      box.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div ref={boxRef} className="glp-toy-stage" aria-label="Interactive linked reading discs">
      <svg className="glp-toy-svg" viewBox="0 0 390 260" preserveAspectRatio="none" aria-hidden="true">
        <line ref={rodRef} x1="146" y1="102" x2="244" y2="176" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" />
      </svg>
      <div ref={discARef} className="glp-toy-disc glp-toy-disc-lg" title="Grab and drag">
        <BookOpen size={34} strokeWidth={1.9} aria-hidden="true" />
      </div>
      <div ref={discBRef} className="glp-toy-disc glp-toy-disc-sm" title="Grab and drag">
        <Lock size={24} strokeWidth={2} aria-hidden="true" />
      </div>
    </div>
  );
}

/* ---------- Card 2: Three-Step Publishing Flow + Lagging Cursor Pill ---------- */
function PublisherStepsScene() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);
  const [idlePulse, setIdlePulse] = useState<number>(0);

  const targetRef = useRef({ x: 56, y: 74, inside: false });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setIdlePulse((p) => (p + 1) % 2);
    }, 1400);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let curX = 56;
    let curY = 74;
    let rafId = 0;

    const tick = () => {
      const tx = targetRef.current.inside ? targetRef.current.x : 54;
      const ty = targetRef.current.inside ? targetRef.current.y : 74;
      curX += (tx - curX) * 0.1;
      curY += (ty - curY) * 0.1;
      if (pillRef.current) {
        pillRef.current.style.left = `${curX.toFixed(2)}%`;
        pillRef.current.style.top = `${curY.toFixed(2)}%`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    targetRef.current = {
      x: Math.max(12, Math.min(86, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.max(18, Math.min(84, ((e.clientY - r.top) / r.height) * 100)),
      inside: true,
    };
  }

  function onPointerLeave() {
    targetRef.current.inside = false;
    setHoveredStep(null);
  }

  const label =
    hoveredStep === 0 ? 'free start' : hoveredStep === 2 ? 'live earnings' : 'one tap';

  return (
    <div
      ref={stageRef}
      className="glp-steps-stage"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className="glp-steps-row">
        <div
          className={`glp-step-box glp-step-crop${hoveredStep === 0 ? ' lit' : ''}`}
          onMouseEnter={() => setHoveredStep(0)}
        >
          <div className="glp-step-kicker">Section 1 · Free</div>
          <div className="glp-step-title">Paste your opening</div>
        </div>

        <div className={`glp-step-wire${hoveredStep === 1 || idlePulse === 0 ? ' pulsing' : ''}`} />

        <div
          className={`glp-step-box${hoveredStep === 1 ? ' lit' : ''}`}
          onMouseEnter={() => setHoveredStep(1)}
        >
          <div className="glp-step-kicker">Section 2 · 1 credit</div>
          <div className="glp-step-title">Split &amp; set prices</div>
        </div>

        <div className={`glp-step-wire${hoveredStep === 2 || idlePulse === 1 ? ' pulsing' : ''}`} />

        <div
          className={`glp-step-box${hoveredStep === 2 ? ' lit' : ''}`}
          onMouseEnter={() => setHoveredStep(2)}
        >
          <div className="glp-step-kicker">Published</div>
          <div className="glp-step-title">Watch readers unlock</div>
          <div className="glp-step-tags">
            <span>title</span>
            <span>price</span>
            <span>order</span>
            <span>live</span>
          </div>
        </div>
      </div>

      <div ref={pillRef} className="glp-cursor-pill" aria-hidden="true">
        <span className="glp-cursor-arrow">▲</span>
        <span
          className="glp-avatar glp-avatar-sm"
          style={{ backgroundImage: `url(${AVATAR_SHEET})`, backgroundPosition: '0% 100%' }}
        />
        <span>{label}</span>
      </div>
    </div>
  );
}

/* ---------- Card 3: Interactive Live Earnings & Chat Curve ---------- */
const CURVE_POINTS = [
  { x: 0, y: 138 },
  { x: 90, y: 126 },
  { x: 180, y: 108 },
  { x: 270, y: 90 },
  { x: 360, y: 64 },
  { x: 450, y: 46 },
  { x: 540, y: 24 },
];

function sampleCurveY(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (CURVE_POINTS.length - 1);
  const idx = Math.floor(scaled);
  const next = Math.min(CURVE_POINTS.length - 1, idx + 1);
  const f = scaled - idx;
  return CURVE_POINTS[idx].y * (1 - f) + CURVE_POINTS[next].y * f;
}

function LiveTrendChart() {
  const [t, setT] = useState(0.56);
  const areaRef = useRef<HTMLDivElement | null>(null);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = areaRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const norm = Math.max(0.04, Math.min(0.96, (e.clientX - r.left) / r.width));
    setT(norm);
  }

  function onLeave() {
    setT(0.56);
  }

  const cx = t * 540;
  const cy = sampleCurveY(t);
  const creditsEarned = Math.round(18 + t * 142);
  const pctRise = Math.round(6 + t * 28);

  const lineD = CURVE_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const fillD = `${lineD} L 540 165 L 0 165 Z`;

  return (
    <div
      ref={areaRef}
      className="glp-chart-box"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div className="glp-chart-head">
        <span className="glp-chart-title">Live Publisher Earnings</span>
        <span className="glp-chart-metric tabular">
          <strong>+{pctRise}%</strong> Reader Continuation
        </span>
      </div>

      <div className="glp-chart-svg-wrap">
        <svg viewBox="0 0 540 165" className="glp-chart-svg" aria-hidden="true">
          <defs>
            <linearGradient id="glpCurveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d={fillD} fill="url(#glpCurveFill)" />
          <path d={lineD} fill="none" stroke="#ffffff" strokeWidth="2.2" />
          <line
            x1={cx}
            y1={cy}
            x2={cx}
            y2={165}
            stroke="rgba(255,255,255,0.45)"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <circle cx={cx} cy={cy} r="10" fill="rgba(255,248,232,0.28)" />
          <circle cx={cx} cy={cy} r="4.8" fill="#fff8e8" />
        </svg>

        <div
          className="glp-chart-pill tabular"
          style={{
            left: `${Math.min(82, Math.max(18, t * 100))}%`,
            top: `${(cy / 165) * 100}%`,
          }}
        >
          {creditsEarned} credits
        </div>
      </div>
    </div>
  );
}

/* ---------- Parallax Card Wrapper ---------- */
function GrassUseCaseCard({
  className,
  grassUrl,
  children,
}: {
  className?: string;
  grassUrl: string;
  children: React.ReactNode;
}) {
  const [shift, setShift] = useState({ x: 0, y: 0 });

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
    const ny = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
    setShift({ x: nx * -16, y: ny * -8 });
  }

  function onPointerLeave() {
    setShift({ x: 0, y: 0 });
  }

  return (
    <article
      className={`glp-uc-card ${className ?? ''}`}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className="glp-uc-dots" aria-hidden="true" />
      <div className="glp-uc-arc" aria-hidden="true" />
      <img
        src={grassUrl}
        alt=""
        aria-hidden="true"
        className="glp-uc-grass"
        style={{ transform: `translate3d(${shift.x.toFixed(1)}px, ${shift.y.toFixed(1)}px, 0) scale(1.06)` }}
      />
      <div className="glp-uc-fade" aria-hidden="true" />
      <div className="glp-uc-content">{children}</div>
    </article>
  );
}

export function UseCaseCards() {
  return (
    <section id="use-cases" className="glp-uc-section">
      <div className="glp-uc-inner">
        <div className="glp-uc-header">
          <h2 className="glp-serif-h2">
            Built for every
            <br />
            reader and writer
          </h2>
          <p className="glp-uc-lead">
            Pennyread brings section-by-section reading, one-tap unlocks, and live author
            conversations together with full clarity and control.
          </p>
        </div>

        <div className="glp-uc-row-top">
          <GrassUseCaseCard className="glp-uc-card-center" grassUrl={CARD_HILL_URL}>
            <ReaderPhysicsToy />
            <div className="glp-uc-copy-center">
              <h3>Readers &amp; Learners</h3>
              <p>
                Open any essay or set of study notes free and unlock only the sections you actually
                want to read.
              </p>
            </div>
          </GrassUseCaseCard>

          <GrassUseCaseCard className="glp-uc-card-center" grassUrl={CARD_HILL_URL}>
            <PublisherStepsScene />
            <div className="glp-uc-copy-center">
              <h3>Writers &amp; Tutors</h3>
              <p>
                Paste your piece, split it into sections, set whole-credit prices, and earn directly
                from every reader unlock.
              </p>
            </div>
          </GrassUseCaseCard>
        </div>

        <GrassUseCaseCard className="glp-uc-card-wide" grassUrl={CARD_GRASS_CLOSEUP_URL}>
          <div className="glp-uc-wide-grid">
            <div className="glp-uc-copy-left">
              <div className="glp-uc-kicker">
                <Sparkles size={13} aria-hidden="true" />
                <span>First minute free</span>
              </div>
              <h3>Live Chat &amp; Real-Time Earnings</h3>
              <p>
                Talk directly with the person behind the work under a spending limit you choose,
                with live earnings and itemised receipts.
              </p>
            </div>
            <LiveTrendChart />
          </div>
        </GrassUseCaseCard>
      </div>
    </section>
  );
}
