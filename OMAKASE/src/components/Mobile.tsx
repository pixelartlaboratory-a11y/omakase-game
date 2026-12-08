import { useEffect, useRef, type PointerEvent as RPointerEvent } from "react";
import type { GameEngine } from "../game/engine";
import { cn } from "../utils/cn";

export type MiniData = ReturnType<GameEngine["getMiniMap"]>;

// ------------------------------------------------------------------ the control zone (bottom third)
/**
 * The pad is invisible: it is the empty area at the left of the control zone (it never reaches the tray, which is
 * in the scene above). Only a faint ring under the finger shows while it is touched.
 */
function TouchPad({
  enabled,
  onMove,
  onTouch,
  hint,
}: {
  enabled: boolean;
  onMove: (dx: number, dy: number, dtMs: number) => void;
  onTouch: () => void;
  /** the first-time hint: the area is outlined and a finger slides across it */
  hint: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const st = useRef<{ id: number; x: number; y: number; t: number } | null>(null);

  const place = (e: RPointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    const el = ring.current;
    if (!r || !el) return;
    el.style.transform = `translate(${e.clientX - r.left - 26}px, ${e.clientY - r.top - 26}px)`;
  };
  const end = (e: RPointerEvent) => {
    if (st.current && st.current.id === e.pointerId) {
      st.current = null;
      if (ring.current) ring.current.style.opacity = "0";
    }
  };

  return (
    <div
      ref={box}
      data-ui
      className={cn("relative min-w-0 flex-1 touch-none select-none overflow-hidden", !enabled && "opacity-50")}
      onPointerDown={(e) => {
        if (!enabled) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        st.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
        place(e);
        if (ring.current) ring.current.style.opacity = "1";
        onTouch();
      }}
      onPointerMove={(e) => {
        const s = st.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        const dt = e.timeStamp - s.t;
        s.x = e.clientX;
        s.y = e.clientY;
        s.t = e.timeStamp;
        if (dx || dy) onMove(dx, dy, dt);
        place(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {hint && (
        <div className="pad-hint part-open pointer-events-none absolute inset-0 text-ink">
          <svg className="absolute inset-0 h-full w-full" fill="none" preserveAspectRatio="none">
            <rect
              x="1%"
              y="2%"
              width="98%"
              height="96%"
              rx="2"
              stroke="currentColor"
              strokeOpacity="0.55"
              strokeWidth="1.2"
              strokeDasharray="6 6"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <span className="finger block h-[34px] w-[34px] rounded-full border border-ink bg-ink/10" />
            <span className="text-[10px] uppercase tracking-[0.24em] opacity-70">Slide here to move</span>
          </div>
        </div>
      )}
      <div
        ref={ring}
        className="pointer-events-none absolute left-0 top-0 h-[52px] w-[52px] rounded-full border border-ink/50"
        style={{ opacity: 0 }}
      />
    </div>
  );
}

function GrabButton({
  active,
  enabled,
  onDown,
  onUp,
}: {
  active: boolean;
  enabled: boolean;
  onDown: () => void;
  onUp: () => void;
}) {
  return (
    <button
      type="button"
      data-ui
      className={cn(
        "flex min-h-0 w-full flex-1 touch-none select-none items-center justify-center border border-ink text-[16px] font-bold tracking-[0.22em] transition-colors duration-75",
        active ? "bg-ink text-cream" : "bg-cream text-ink",
        !enabled && "opacity-50"
      )}
      onPointerDown={(e) => {
        if (!enabled) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        onDown();
      }}
      onPointerUp={() => onUp()}
      onPointerCancel={() => onUp()}
      onContextMenu={(e) => e.preventDefault()}
    >
      GRAB
    </button>
  );
}

/** a thin overview of the tray: where the camera is looking (the view scrolls with the hand) */
function Minimap({ getMini }: { getMini: () => MiniData | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    let raf = 0;
    let n = 0;
    let color = "#100F0F";
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (w < 4 || h < 4) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      if (n++ % 20 === 0) color = getComputedStyle(cv).color;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const d = getMini();
      if (!d) return;
      const pad = 2;
      const span = w - pad * 2;
      const X = (x: number) => pad + ((x - d.xmin) / (d.xmax - d.xmin)) * span;
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = 1;
      // tray
      g.globalAlpha = 0.4;
      g.strokeRect(X(d.tray[0]), h * 0.3, X(d.tray[1]) - X(d.tray[0]), h * 0.5);
      // bowls
      for (const b of d.bowls) {
        const x0 = X(b.x - b.r);
        const x1 = X(b.x + b.r);
        g.strokeRect(x0, h * 0.36, x1 - x0, h * 0.38);
      }
      // sushi
      g.globalAlpha = 1;
      for (const it of d.items) {
        const wpx = Math.max(3, (it.len / (d.xmax - d.xmin)) * span);
        if (it.held) g.strokeRect(X(it.x) - wpx / 2, h * 0.4, wpx, h * 0.3);
        else g.fillRect(X(it.x) - wpx / 2, h * 0.4, wpx, h * 0.3);
      }
      // what the camera shows right now
      g.lineWidth = 1.5;
      const v0 = X(d.camX - d.viewW / 2);
      const v1 = X(d.camX + d.viewW / 2);
      g.strokeRect(v0, 1.5, v1 - v0, h - 3);
      // the hand
      const hx = X(d.handX);
      g.beginPath();
      g.moveTo(hx - 3.5, h * 0.02);
      g.lineTo(hx + 3.5, h * 0.02);
      g.lineTo(hx, h * 0.3);
      g.closePath();
      g.fill();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [getMini]);
  return <canvas ref={ref} className="block h-full w-full text-ink" />;
}

/**
 * The bottom third of a phone held upright: an invisible pad on the left to move the chopsticks and a
 * visible GRAB button on the right. It only exists while a level is being played.
 */
export function MobileControls({
  active,
  grabbing,
  getMini,
  padHint,
  onPadTouch,
  craft,
  onRotate,
  onPad,
  onGrabDown,
  onGrabUp,
}: {
  active: boolean;
  grabbing: boolean;
  getMini: () => MiniData | null;
  /** show the first-time hint for the invisible pad */
  padHint: boolean;
  onPadTouch: () => void;
  /** craft mode: a button to turn the sushi that is held */
  craft: boolean;
  onRotate: () => void;
  onPad: (dx: number, dy: number, dtMs: number) => void;
  onGrabDown: () => void;
  onGrabUp: () => void;
}) {
  return (
    <div
      data-nosound
      className="absolute inset-x-0 bottom-0 z-10 flex touch-none select-none flex-col border-t border-ink bg-cream"
      style={{ height: "33.333%", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="h-[24px] shrink-0 border-b border-ink/40 px-2 py-[3px]">
        <Minimap getMini={getMini} />
      </div>
      <div className="flex min-h-0 flex-1 gap-2 p-2">
        <TouchPad enabled={active} onMove={onPad} onTouch={onPadTouch} hint={padHint} />
        <div className="flex w-[34%] shrink-0 flex-col gap-2">
          {craft && (
            <button
              type="button"
              data-ui
              aria-label="Turn the sushi"
              className="flex h-[22%] shrink-0 touch-none select-none items-center justify-center border border-ink bg-cream text-[18px] leading-none text-ink active:bg-ink active:text-cream"
              onPointerDown={(e) => {
                e.preventDefault();
                onRotate();
              }}
            >
              ↻
            </button>
          )}
          <GrabButton active={grabbing} enabled={active} onDown={onGrabDown} onUp={onGrabUp} />
        </div>
      </div>
    </div>
  );
}

/**
 * Two tiny triangles at the sides of the scene, blinking quietly: there is more table beyond that edge.
 */
export function EdgeArrows({ getMini, active }: { getMini: () => MiniData | null; active: boolean }) {
  const l = useRef<HTMLDivElement>(null);
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const d = getMini();
      if (!d || !l.current || !r.current) return;
      l.current.style.display = d.camX - d.viewW / 2 > d.xmin + 0.6 ? "block" : "none";
      r.current.style.display = d.camX + d.viewW / 2 < d.xmax - 0.6 ? "block" : "none";
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, getMini]);
  if (!active) return null;
  const tri = "pointer-events-none absolute z-20 h-0 w-0 edge-blink";
  return (
    <>
      <div
        ref={l}
        className={tri}
        style={{
          left: 4,
          top: "48%",
          borderTop: "7px solid transparent",
          borderBottom: "7px solid transparent",
          borderRight: "10px solid var(--color-ink)",
        }}
      />
      <div
        ref={r}
        className={tri}
        style={{
          right: 4,
          top: "48%",
          borderTop: "7px solid transparent",
          borderBottom: "7px solid transparent",
          borderLeft: "10px solid var(--color-ink)",
        }}
      />
    </>
  );
}
