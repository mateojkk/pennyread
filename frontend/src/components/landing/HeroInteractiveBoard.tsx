import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Compass,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Minus,
  Move,
  PenLine,
  Plus,
  Receipt,
  RotateCcw,
  Search,
} from 'lucide-react';

const AVATAR_SHEET =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261202_130651_c9bdb65d-3c1a-46b7-8fca-9306bb4f480f.png&w=600&q=88';

interface NodePos {
  x: number;
  y: number;
}

const INITIAL_POSITIONS: Record<'open' | 'unlock' | 'chat', NodePos> = {
  open: { x: 24, y: 88 },
  unlock: { x: 266, y: 38 },
  chat: { x: 266, y: 176 },
};

function curvePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(46, Math.abs(x2 - x1) * 0.48);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function HeroInteractiveBoard({
  pointerNorm,
  pieceTitle,
  startPrice,
}: {
  pointerNorm: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  pieceTitle: string;
  startPrice: string;
}) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const [positions, setPositions] = useState<Record<'open' | 'unlock' | 'chat', NodePos>>(
    INITIAL_POSITIONS,
  );
  const [draggingId, setDraggingId] = useState<'open' | 'unlock' | 'chat' | null>(null);
  const [hasDragged, setHasDragged] = useState(false);
  const [zoom, setZoom] = useState(80);
  const [published, setPublished] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const saveTimerRef = useRef<number | null>(null);

  // Smooth 3D tilt following cursor
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rx = 0;
    let ry = 0;
    let ty = 0;
    let rafId = 0;

    const tick = () => {
      const targetRy = pointerNorm.current.active ? (pointerNorm.current.x - 0.5) * 8.5 : 0;
      const targetRx = pointerNorm.current.active ? (0.5 - pointerNorm.current.y) * 7.5 : 0;
      const targetTy = pointerNorm.current.active ? (0.5 - pointerNorm.current.y) * 8 : 0;

      ry += (targetRy - ry) * 0.08;
      rx += (targetRx - rx) * 0.08;
      ty += (targetTy - ty) * 0.08;

      el.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, [pointerNorm]);

  function startDrag(id: 'open' | 'unlock' | 'chat', e: React.PointerEvent<HTMLDivElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = zoom / 80;
    const pointerX = (e.clientX - rect.left) / scale;
    const pointerY = (e.clientY - rect.top) / scale;
    dragOffsetRef.current = {
      dx: pointerX - positions[id].x,
      dy: pointerY - positions[id].y,
    };
    setDraggingId(id);
    setHasDragged(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveDrag(id: 'open' | 'unlock' | 'chat', e: React.PointerEvent<HTMLDivElement>) {
    if (draggingId !== id) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = zoom / 80;
    const rawX = (e.clientX - rect.left) / scale - dragOffsetRef.current.dx;
    const rawY = (e.clientY - rect.top) / scale - dragOffsetRef.current.dy;

    const maxW = Math.max(120, rect.width / scale - 196);
    const maxH = Math.max(80, rect.height / scale - 92);
    const clampedX = Math.max(8, Math.min(maxW, rawX));
    const clampedY = Math.max(12, Math.min(maxH, rawY));

    setPositions((prev) => ({ ...prev, [id]: { x: clampedX, y: clampedY } }));
  }

  function endDrag(id: 'open' | 'unlock' | 'chat', e: React.PointerEvent<HTMLDivElement>) {
    if (draggingId !== id) return;
    setDraggingId(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setSaveState('saving');
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      setSaveState('saved');
    }, 600);
  }

  function resetBoard() {
    setPositions(INITIAL_POSITIONS);
    setZoom(80);
    setSaveState('saved');
  }

  const openAnchor = { x: positions.open.x + 186, y: positions.open.y + 40 };
  const unlockAnchor = { x: positions.unlock.x, y: positions.unlock.y + 38 };
  const chatAnchor = { x: positions.chat.x, y: positions.chat.y + 28 };
  const scaleFactor = zoom / 80;

  return (
    <div className="glp-board-perspective">
      <div ref={boardRef} className="glp-board">
        {/* Left Sidebar */}
        <div className="glp-board-side" aria-hidden="true">
          <div className="glp-board-brand">Pennyread</div>
          <div className="glp-board-search">
            <Search size={12} />
            <span>Search...</span>
          </div>
          <div className="glp-board-label">OVERVIEW</div>
          <div className="glp-board-nav">
            <div className="glp-board-nav-item">
              <Compass size={13} />
              <span>Explore</span>
            </div>
            <div className="glp-board-nav-item active">
              <PenLine size={13} />
              <span>Piece flow</span>
            </div>
            <div className="glp-board-nav-item">
              <LayoutDashboard size={13} />
              <span>Dashboard</span>
            </div>
            <div className="glp-board-nav-item">
              <Receipt size={13} />
              <span>Receipts</span>
            </div>
          </div>
        </div>

        {/* Main Panel */}
        <div className="glp-board-main">
          <div className="glp-board-topbar">
            <div className="glp-board-crumbs">
              <span>Pieces</span>
              <span>/</span>
              <span>Academics</span>
              <span>/</span>
              <span className="glp-crumb-active">{pieceTitle}</span>
            </div>
            <div className="glp-board-top-right">
              <span className="glp-board-credit-chip tabular">24 credits</span>
              <span
                className="glp-avatar"
                style={{ backgroundImage: `url(${AVATAR_SHEET})`, backgroundPosition: '0% 0%' }}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="glp-board-workspace">
            {/* Floating Title Bar */}
            <div className="glp-board-toolbar">
              <div className="glp-toolbar-left">
                <span className="glp-toolbar-title">{pieceTitle}</span>
                <span className="glp-save-status">
                  {saveState === 'saving' ? 'Saving...' : 'Saved just now'}
                </span>
              </div>
              <div className="glp-toolbar-right">
                <div className="glp-avatar-stack" aria-hidden="true">
                  <span
                    className="glp-avatar"
                    style={{ backgroundImage: `url(${AVATAR_SHEET})`, backgroundPosition: '50% 0%' }}
                  />
                  <span
                    className="glp-avatar"
                    style={{ backgroundImage: `url(${AVATAR_SHEET})`, backgroundPosition: '100% 0%' }}
                  />
                </div>
                <button
                  type="button"
                  className={`glp-publish-btn${published ? ' is-live' : ''}`}
                  onClick={() => setPublished((p) => !p)}
                >
                  {published ? (
                    <>
                      <Check size={12} aria-hidden="true" />
                      <span>Published</span>
                    </>
                  ) : (
                    <span>Publish</span>
                  )}
                </button>
              </div>
            </div>

            <div className="glp-board-body">
              {/* Interactive Draggable Canvas */}
              <div ref={canvasRef} className="glp-canvas-area">
                <div className="glp-canvas-controls">
                  <button
                    type="button"
                    className="glp-ctrl-pill"
                    onClick={resetBoard}
                    aria-label="Reset layout"
                    title="Reset layout"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                  </button>
                  <div className="glp-zoom-pill">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(60, z - 10))}
                      aria-label="Zoom out"
                    >
                      <Minus size={11} aria-hidden="true" />
                    </button>
                    <span className="tabular">{zoom}%</span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(110, z + 10))}
                      aria-label="Zoom in"
                    >
                      <Plus size={11} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {!hasDragged && (
                  <div className="glp-drag-hint" aria-hidden="true">
                    <Move size={11} />
                    <span>Drag the steps</span>
                  </div>
                )}

                <div
                  className="glp-canvas-stage"
                  style={{ transform: `scale(${scaleFactor})`, transformOrigin: 'top left' }}
                >
                  <svg className="glp-connectors" width="600" height="320" aria-hidden="true">
                    <path
                      d={curvePath(openAnchor.x, openAnchor.y, unlockAnchor.x, unlockAnchor.y)}
                      className="glp-connector-line"
                    />
                    <path
                      d={curvePath(openAnchor.x, openAnchor.y, chatAnchor.x, chatAnchor.y)}
                      className="glp-connector-line"
                    />
                  </svg>

                  {/* Step 1: Free Opening */}
                  <div
                    className={`glp-node-card${draggingId === 'open' ? ' dragging' : ''}`}
                    style={{ left: positions.open.x, top: positions.open.y }}
                    onPointerDown={(e) => startDrag('open', e)}
                    onPointerMove={(e) => moveDrag('open', e)}
                    onPointerUp={(e) => endDrag('open', e)}
                  >
                    <div className="glp-node-head glp-node-head-blue">Section 1 · Free</div>
                    <div className="glp-node-body">Read opening with no login</div>
                  </div>

                  {/* Step 2: One-Tap Unlock */}
                  <div
                    className={`glp-node-card${draggingId === 'unlock' ? ' dragging' : ''}`}
                    style={{ left: positions.unlock.x, top: positions.unlock.y }}
                    onPointerDown={(e) => startDrag('unlock', e)}
                    onPointerMove={(e) => moveDrag('unlock', e)}
                    onPointerUp={(e) => endDrag('unlock', e)}
                  >
                    <div className="glp-node-head glp-node-head-green">
                      <Lock size={10} aria-hidden="true" />
                      <span>Read on · {startPrice}</span>
                    </div>
                    <div className="glp-node-body">One tap unlocks Section 2</div>
                  </div>

                  {/* Step 3: Live Chat */}
                  <div
                    className={`glp-node-pill${draggingId === 'chat' ? ' dragging' : ''}`}
                    style={{ left: positions.chat.x, top: positions.chat.y }}
                    onPointerDown={(e) => startDrag('chat', e)}
                    onPointerMove={(e) => moveDrag('chat', e)}
                    onPointerUp={(e) => endDrag('chat', e)}
                  >
                    <span className="glp-node-dot">
                      <MessageSquare size={11} aria-hidden="true" />
                    </span>
                    <span>Chat live · 2 credits/min</span>
                  </div>
                </div>
              </div>

              {/* Right Inspector */}
              <div className="glp-board-inspector" aria-hidden="true">
                <div className="glp-insp-head">
                  <span className="glp-insp-dot" />
                  <span>Section 2</span>
                </div>
                <div className="glp-insp-field">
                  <span className="glp-insp-label">Price</span>
                  <div className="glp-insp-value tabular">{startPrice}</div>
                </div>
                <div className="glp-insp-field">
                  <span className="glp-insp-label">Reader flow</span>
                  <div className="glp-insp-value">Instant unlock, no popup</div>
                </div>
                <div className="glp-insp-field">
                  <span className="glp-insp-label">Live chat</span>
                  <div className="glp-insp-value">First minute free</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
