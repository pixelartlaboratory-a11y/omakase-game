import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Keys } from "../game/engine";
import { SAUCES, SAUCE_IDS, PILLAR_MAX } from "../game/constants";
import { Btn, Kbd, KeyPad, MouseDiagram, TouchDiagram } from "./ui";
import { ShojiPanel } from "./Shoji";
import { cn } from "../utils/cn";

export type Ctl = "pain" | "mouse" | "touch";
type Kind = "lift" | "steer" | "move" | "carry" | "order";
type KeyName = keyof Keys;

interface Seg {
  d: number;
  keys: KeyName[];
  cap: ReactNode;
}
interface SimSpec {
  segs: Seg[];
  lifted: boolean;
  start: { x: number; y: number };
  item: boolean;
  itemX: number;
  cursor: boolean;
}

const NO_KEYS: Keys = { l: false, r: false, left: false, right: false, up: false, down: false, catch: false };
const toKeys = (names: KeyName[]): Keys => {
  const k = { ...NO_KEYS };
  names.forEach((n) => (k[n] = true));
  return k;
};

// mini scene geometry (svg units)
const W = 280;
const H = 170;
const GY = 150;
const LY = 28;
const LEN = 70;
const OPEN = 38;

const K = (n: string) => <Kbd>{n}</Kbd>;
const IW = 26;
const IH = 14;

const TITLES: Record<Kind, string> = {
  lift: "Lift",
  steer: "Steer",
  move: "Move",
  carry: "Catch",
  order: "Orders",
};

function specFor(kind: Kind, ctl: Ctl): SimSpec {
  const c = (pain: ReactNode, mouse: ReactNode, touch: ReactNode) =>
    ctl === "pain" ? pain : ctl === "mouse" ? mouse : touch;
  const base = { item: false, itemX: 0, cursor: ctl !== "pain" };
  const LR: KeyName[] = ["l", "r"];

  if (kind === "lift") {
    return {
      ...base,
      lifted: false,
      start: { x: 140, y: 70 },
      segs: [
        { d: 1.0, keys: [], cap: "Both chopsticks lie on the table." },
        { d: 1.4, keys: ["l"], cap: <>Hold {K("7")}: the left chopstick lifts.</> },
        { d: 1.4, keys: ["l", "r"], cap: <>Hold {K("9")} too: the right one lifts.</> },
        { d: 1.2, keys: ["l"], cap: <>Let go of {K("9")}: the right one drops. Clack!</> },
        { d: 1.3, keys: [], cap: "Let go of everything: both drop." },
      ],
    };
  }
  if (kind === "steer") {
    return {
      ...base,
      lifted: true,
      start: { x: 140, y: 90 },
      segs: [
        { d: 0.8, keys: LR, cap: <>Keep {K("7")} + {K("9")} held while you steer.</> },
        { d: 1.0, keys: [...LR, "right"], cap: <>{K("6")} right</> },
        { d: 0.7, keys: [...LR, "up"], cap: <>{K("5")} up</> },
        { d: 1.5, keys: [...LR, "left"], cap: <>{K("4")} left</> },
        { d: 0.9, keys: [...LR, "down"], cap: <>{K("2")} down</> },
      ],
    };
  }
  if (kind === "move") {
    return {
      ...base,
      lifted: true,
      start: { x: 140, y: 90 },
      segs: [
        {
          d: 1.0,
          keys: LR,
          cap: c("", "Move the mouse: both chopsticks follow.", "Slide your thumb in the empty area: both chopsticks follow."),
        },
        { d: 1.0, keys: [...LR, "right"], cap: "Right..." },
        { d: 0.7, keys: [...LR, "up"], cap: "Up..." },
        { d: 1.5, keys: [...LR, "left"], cap: "Left..." },
        { d: 0.9, keys: [...LR, "down"], cap: "Down." },
      ],
    };
  }
  // carry
  return {
    ...base,
    lifted: true,
    start: { x: 80, y: 70 },
    item: true,
    itemX: 160,
    segs: [
      { d: 1.2, keys: [...LR, "right"], cap: "Steer above the sushi." },
      { d: 1.0, keys: [...LR, "down"], cap: "Lower the open tips around it." },
      {
        d: 0.8,
        keys: [...LR, "catch"],
        cap: c(<>Hold {K("8")}: the tips close.</>, "Click: the tips close.", "Press GRAB: the tips close."),
      },
      { d: 1.6, keys: [...LR, "catch", "up"], cap: "Carry it up." },
      { d: 1.2, keys: LR, cap: "Above the line: +13." },
    ],
  };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A tiny front-view simulation of the real game rules, driven by a looping key script. */
function MiniSim({ spec, band, onSeg }: { spec: SimSpec; band: string; onSeg: (i: number) => void }) {
  const lineL = useRef<SVGLineElement>(null);
  const lineR = useRef<SVGLineElement>(null);
  const bandL = useRef<SVGLineElement>(null);
  const bandR = useRef<SVGLineElement>(null);
  const itemG = useRef<SVGGElement>(null);
  const popT = useRef<SVGTextElement>(null);
  const curG = useRef<SVGGElement>(null);

  useEffect(() => {
    const iw = IW;
    const ih = IH;
    type Stick = { x: number; y: number; vy: number; held: boolean };
    const init = () => {
      const mk = (side: number): Stick => ({
        x: spec.lifted ? spec.start.x + side * (OPEN / 2) : spec.start.x + side * 32,
        y: spec.lifted ? spec.start.y : GY,
        vy: 0,
        held: spec.lifted,
      });
      return {
        seg: 0,
        segT: 0,
        hx: spec.start.x,
        hy: spec.start.y,
        gap: OPEN,
        L: mk(-1),
        R: mk(1),
        item: { x: spec.itemX, y: GY - ih / 2, vy: 0, state: "rest" as "rest" | "held" | "fall" | "gone" },
        pop: 0,
        popX: 0,
        popY: 0,
      };
    };
    let S = init();
    onSeg(0);
    let raf = 0;
    let last = performance.now();
    const has = (k: KeyName) => spec.segs[S.seg].keys.includes(k);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      S.segT += dt;
      if (S.segT >= spec.segs[S.seg].d) {
        S.segT = 0;
        S.seg += 1;
        if (S.seg >= spec.segs.length) {
          S = init();
          onSeg(0);
        } else onSeg(S.seg);
      }

      const ax = (has("right") ? 1 : 0) - (has("left") ? 1 : 0);
      const ay = (has("down") ? 1 : 0) - (has("up") ? 1 : 0);
      S.hx = clamp(S.hx + ax * 70 * dt, 30, 250);
      S.hy = clamp(S.hy + ay * 95 * dt, 34, GY - 3);

      const closing = has("catch") && (has("l") || has("r"));
      const { L, R, item } = S;
      L.held = has("l");
      R.held = has("r");

      let block = false;
      if (spec.item && item.state === "rest" && L.held && R.held) {
        const ty = (L.y + R.y) / 2;
        const settled = Math.abs(L.y - S.hy) < 8 && Math.abs(R.y - S.hy) < 8;
        if (settled && L.x < item.x && R.x > item.x && ty > item.y - ih / 2 - 4 && ty < item.y + ih / 2 + 6) block = true;
      }
      const gapMin = spec.item && item.state === "held" ? iw + 4 : block ? iw + 4 : 5;
      S.gap = closing ? Math.max(gapMin, S.gap - 100 * dt) : Math.min(OPEN, S.gap + 150 * dt);
      if (block && closing && S.gap <= iw + 5) item.state = "held";

      for (const [s, side] of [[L, -1], [R, 1]] as [Stick, number][]) {
        if (s.held) {
          s.x += (S.hx + side * (S.gap / 2) - s.x) * Math.min(1, 16 * dt);
          s.y += (S.hy - s.y) * Math.min(1, 12 * dt);
          s.vy = 0;
        } else {
          s.vy += 900 * dt;
          s.y = Math.min(GY, s.y + s.vy * dt);
          if (s.y >= GY) s.vy = 0;
        }
      }

      if (spec.item) {
        if (item.state === "held" && (!closing || !L.held || !R.held)) {
          item.state = "fall";
          item.vy = 0;
        }
        if (item.state === "held") {
          item.x = (L.x + R.x) / 2;
          item.y = Math.min((L.y + R.y) / 2, GY - ih / 2);
          if (item.y - ih / 2 < LY) {
            item.state = "gone";
            S.pop = 1.1;
            S.popX = item.x;
            S.popY = LY + 14;
          }
        } else if (item.state === "fall") {
          item.vy += 900 * dt;
          item.y += item.vy * dt;
          if (item.y + ih / 2 >= GY) {
            item.y = GY - ih / 2;
            item.vy = 0;
            item.state = "rest";
          }
        }
      }

      const geom = (s: Stick, side: number) => {
        const f = clamp((GY - s.y) / 30, 0, 1);
        const topHeld = { x: S.hx + side * 4, y: s.y - LEN * 0.95 };
        const topLying = { x: s.x + side * LEN, y: Math.min(GY, s.y) - 1 };
        return { tx: s.x, ty: s.y, ux: lerp(topLying.x, topHeld.x, f), uy: lerp(topLying.y, topHeld.y, f) };
      };
      const draw = (g: ReturnType<typeof geom>, a: SVGLineElement | null, b: SVGLineElement | null) => {
        if (!a || !b) return;
        a.setAttribute("x1", String(g.tx));
        a.setAttribute("y1", String(g.ty));
        a.setAttribute("x2", String(g.ux));
        a.setAttribute("y2", String(g.uy));
        b.setAttribute("x1", String(g.tx + (g.ux - g.tx) * 0.8));
        b.setAttribute("y1", String(g.ty + (g.uy - g.ty) * 0.8));
        b.setAttribute("x2", String(g.ux));
        b.setAttribute("y2", String(g.uy));
      };
      draw(geom(L, -1), lineL.current, bandL.current);
      draw(geom(R, 1), lineR.current, bandR.current);

      if (curG.current) {
        curG.current.setAttribute("transform", `translate(${S.hx} ${S.hy})`);
        curG.current.style.opacity = closing ? "1" : "0.55";
      }
      if (itemG.current) {
        itemG.current.setAttribute("transform", `translate(${item.x} ${item.y})`);
        itemG.current.style.display = spec.item && item.state !== "gone" ? "block" : "none";
      }
      if (popT.current) {
        S.pop = Math.max(0, S.pop - dt);
        popT.current.setAttribute("x", String(S.popX));
        popT.current.setAttribute("y", String(S.popY - (1.1 - S.pop) * 14));
        popT.current.style.opacity = String(Math.min(1, S.pop * 2.5));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full border border-ink bg-cream text-ink" fill="none">
      <line x1="0" y1={GY} x2={W} y2={GY} stroke="currentColor" strokeWidth="1" />
      <rect x="0" y={GY} width={W} height={H - GY} fill="currentColor" opacity="0.1" />
      {spec.item && (
        <g>
          <line x1="0" y1={LY} x2={W} y2={LY} stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      )}
      {spec.item && (
        <g ref={itemG} stroke="currentColor" strokeWidth="1">
          <rect x={-IW / 2} y={-IH / 2 + 4} width={IW} height={IH - 4} className="svg-fill-cream" />
          <rect x={-IW / 2 - 1} y={-IH / 2} width={IW + 2} height="6" fill="currentColor" fillOpacity="0.85" />
        </g>
      )}
      <g strokeLinecap="round">
        <line ref={lineL} stroke="currentColor" strokeWidth="4" />
        <line ref={lineR} stroke="currentColor" strokeWidth="4" />
        <line ref={bandL} stroke={band} strokeWidth="4.4" />
        <line ref={bandR} stroke={band} strokeWidth="4.4" />
      </g>
      {spec.cursor && (
        <g ref={curG} stroke="currentColor" strokeWidth="1.2" fill="none">
          <circle r="7" />
          <circle r="1.6" fill="currentColor" />
        </g>
      )}
      <text ref={popT} fontSize="13" fontWeight="500" fill="currentColor" textAnchor="middle" style={{ opacity: 0 }}>
        +13
      </text>
    </svg>
  );
}

/** the order marker and the pillar, drawn once */
function OrderPage() {
  return (
    <div className="grid gap-4 px-4 pt-5 sm:px-6 sm:pt-6 md:grid-cols-[1fr_auto]">
      <svg viewBox="0 0 280 170" className="block w-full border border-ink bg-cream text-ink" fill="none">
        <line x1="0" y1="150" x2="280" y2="150" stroke="currentColor" />
        <rect x="0" y="150" width="280" height="20" fill="currentColor" opacity="0.1" />
        {[0, 1, 2].map((i) => (
          <g key={i} stroke="currentColor" strokeWidth="1">
            <rect x="114" y={134 - i * 16} width="52" height="12" className="svg-fill-cream" />
            <rect x="112" y={124 - i * 16} width="56" height="10" fill="currentColor" fillOpacity={[0.85, 0.6, 0.35][i]} />
          </g>
        ))}
        <g transform="translate(140 60)">
          <rect x="-44" y="-17" width="88" height="34" className="svg-fill-cream" stroke="currentColor" />
          <rect x="-39" y="-9" width="18" height="18" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M-39 -9 H-21 V9 H-33" stroke="currentColor" strokeWidth="2" />
          {SAUCE_IDS.map((id, i) => (
            <rect key={id} x={-14 + i * 22} y="-9" width="18" height="18" fill={SAUCES[id].color} stroke="currentColor" />
          ))}
          <path d="M0 17 V28" stroke="currentColor" />
        </g>
      </svg>
      <ul className="space-y-2 text-[12px] leading-relaxed md:w-[220px]">
        <li className="flex gap-3">
          <span className="opacity-40">—</span>
          <span>The square timer is the time left for the top sushi.</span>
        </li>
        <li className="flex gap-3">
          <span className="opacity-40">—</span>
          <span>Dip it only in the sauces shown.</span>
        </li>
        <li className="flex gap-3">
          <span className="opacity-40">—</span>
          <span>Too slow and another sushi lands on top. {PILLAR_MAX} in a pillar and it topples.</span>
        </li>
      </ul>
    </div>
  );
}

function bulletsFor(kind: Kind, ctl: Ctl): ReactNode[] {
  switch (kind) {
    case "lift":
      return [
        <>{K("7")} lifts the left chopstick, {K("9")} the right one.</>,
        <>Let go and that stick drops.</>,
      ];
    case "steer":
      return [<>{K("4")} {K("6")} {K("5")} {K("2")}: left, right, up, down.</>];
    case "move":
      return ctl === "touch" ? [<>The pad is invisible: it is the empty area left of GRAB.</>, <>Swipe fast to go far.</>] : [];
    default:
      return [
        ctl === "pain" ? (
          <>Hold {K("8")} while carrying. Let go and the sushi drops.</>
        ) : ctl === "mouse" ? (
          <>Hold the button while carrying, or click once and click again to let go.</>
        ) : (
          <>Hold GRAB while carrying, or tap once and tap again to let go.</>
        ),
        ...(ctl === "mouse" ? [<>Right-click: clap your chopsticks 3 times, just for fun.</>] : []),
      ];
  }
}

/** How to play: opened from the always-visible "?" button */
export function Tutorial({
  band,
  ctl,
  timed,
  onDone,
}: {
  band: string;
  ctl: Ctl;
  /** the timed challenge (pain) also has the orders page */
  timed: boolean;
  onDone: () => void;
}) {
  const kinds: Kind[] = useMemo(() => {
    const k: Kind[] = ctl === "pain" ? ["lift", "steer", "carry"] : ["move", "carry"];
    if (timed) k.push("order");
    return k;
  }, [ctl, timed]);
  const total = kinds.length;
  const [page, setPageRaw] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const setPage = (f: number | ((p: number) => number)) => {
    setPageRaw((p) => {
      const n = typeof f === "function" ? f(p) : f;
      if (n !== p) setDir(n > p ? 1 : -1);
      return n;
    });
  };
  const [segIdx, setSegIdx] = useState(0);
  const kind = kinds[Math.min(page, total - 1)];
  const spec = useMemo(() => (kind !== "order" ? specFor(kind, ctl) : null), [kind, ctl]);
  const pageRef = useRef(page);
  pageRef.current = page;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        if (pageRef.current >= total - 1) onDone();
        else setPage((p) => p + 1);
      } else if (e.code === "ArrowLeft") {
        setPage((p) => Math.max(0, p - 1));
      } else if (e.code === "Escape") {
        e.stopPropagation();
        onDone();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onDone, total]);

  const seg = spec ? spec.segs[Math.min(segIdx, spec.segs.length - 1)] : null;
  const curKeys = seg ? toKeys(seg.keys) : NO_KEYS;

  return (
    <div className="absolute inset-0 z-[65] overflow-auto bg-[rgba(16,15,15,0.5)]">
      <div className="flex min-h-full items-center justify-center p-3 pt-14 sm:p-4 sm:pt-16">
        <ShojiPanel
          className="w-full max-w-[820px]"
          title={`How to play · ${page + 1} / ${total}`}
          right={TITLES[kind]}
          footer={
            <>
              <span className="flex items-center gap-3">
                <Btn small onClick={onDone}>
                  ✕
                </Btn>
                <span className="flex gap-[3px]">
                  {Array.from({ length: total }).map((_, i) => (
                    <span
                      key={i}
                      className={cn("h-[8px] w-[16px] border border-current", i === page ? "bg-current" : "bg-transparent")}
                    />
                  ))}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {page > 0 && (
                  <Btn small onClick={() => setPage((p) => p - 1)}>
                    ←
                  </Btn>
                )}
                <Btn
                  solid
                  onClick={() => {
                    if (page >= total - 1) onDone();
                    else setPage((p) => p + 1);
                  }}
                >
                  {page >= total - 1 ? "Done" : "Next →"}
                </Btn>
              </span>
            </>
          }
        >
          <div key={page} className={dir === 1 ? "page-in-r" : "page-in-l"}>
          {spec ? (
            <div className="space-y-3 p-3 sm:p-4">
              <div className="grid gap-4 md:grid-cols-[1fr_auto]">
                <div>
                  <MiniSim key={`${kind}-${ctl}`} spec={spec} band={band} onSeg={setSegIdx} />
                  <div className="pcard mt-3 flex min-h-[40px] items-center px-3 py-2 text-[12px] leading-snug">
                    <span className="mr-3 inline-block h-2 w-2 shrink-0 bg-ink" />
                    <span className="flex flex-wrap items-center gap-1">{seg?.cap}</span>
                  </div>
                </div>
                <div className="pcard flex flex-col items-center justify-center p-3">
                  {ctl === "pain" && <KeyPad big keys={curKeys} />}
                  {ctl === "mouse" && <MouseDiagram keys={curKeys} />}
                  {ctl === "touch" && <TouchDiagram keys={curKeys} />}
                </div>
              </div>
              {bulletsFor(kind, ctl).length > 0 && (
                <ul className="pcard space-y-2 px-4 py-3 text-[12px] leading-relaxed">
                  {bulletsFor(kind, ctl).map((b, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-1.5">
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="p-3 sm:p-4">
              <div className="pcard">
                <OrderPage />
                <div className="h-4" />
              </div>
            </div>
          )}
          </div>
        </ShojiPanel>
      </div>
    </div>
  );
}
