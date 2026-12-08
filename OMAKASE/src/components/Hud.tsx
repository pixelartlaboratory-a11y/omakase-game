import { useEffect, useRef, useState } from "react";
import type { Keys, OrderInfo, Popup } from "../game/engine";
import { LEVEL_COUNT, SAUCES, SAUCE_IDS, type SauceId } from "../game/constants";
import type { Control, Device } from "../types";
import { HeartIcon, KeyPad, Kbd, RiceIcon } from "./ui";
import { cn } from "../utils/cn";

/** bar height and the y (in px) of the delivery line, per device */
export const METRICS = {
  pc: { bar: 56, line: 104 },
  mobile: { bar: 44, line: 64 },
} as const;

/**
 * The on-scene overlay. On a phone this only covers the top 2/3 of the screen (score, level,
 * delivery line, popups): the controls live in the bottom 1/3 and the settings in the side menu.
 */
export function Hud({
  device,
  control,
  score,
  level,
  hidden,
  keys,
  armed,
  playing,
  popups,
}: {
  device: Device;
  control: Control;
  score: number;
  level: number;
  /** the top bar is slid out of sight */
  hidden: boolean;
  keys: Keys;
  armed: boolean;
  playing: boolean;
  popups: Popup[];
}) {
  const [bumpKey, setBumpKey] = useState(0);
  const prev = useRef(score);
  useEffect(() => {
    if (score !== prev.current) {
      if (score > prev.current) setBumpKey((k) => k + 1);
      prev.current = score;
    }
  }, [score]);

  const m = METRICS[device];
  const mobile = device === "mobile";
  const zen = control === "zen" || control === "craftzen"; // the mouse / finger controls have no keypad
  const craft = control === "craft" || control === "craftzen";

  const pips = (
    <div className="flex gap-[3px]">
      {Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1).map((n) => (
        <span
          key={n}
          className={cn(
            "border border-ink",
            mobile ? "h-[8px] w-[12px]" : "h-[10px] w-[18px]",
            n < level ? "bg-ink" : n === level ? "bg-ink/45" : "bg-cream"
          )}
        />
      ))}
    </div>
  );

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* top bar */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 flex items-center border-b border-ink bg-cream transition-transform duration-300 ease-[cubic-bezier(0.66,0.04,0.24,1)]",
          mobile ? "pl-3" : "pl-5"
        )}
        style={{ height: m.bar, transform: hidden ? "translateY(-101%)" : undefined }}
      >
        <div className="flex items-center gap-2.5">
          {craft ? <HeartIcon size={mobile ? 24 : 30} /> : <RiceIcon size={mobile ? 24 : 30} />}
          <span
            key={bumpKey}
            className={cn(
              "min-w-[3ch] font-light leading-none tabular-nums",
              mobile ? "text-[22px]" : "text-[26px]",
              bumpKey > 0 && "bump"
            )}
          >
            {score}
          </span>
        </div>
        <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-3">
          <span className={cn("label", mobile && "text-[9px]")}>
            {mobile ? `L${level}` : `Level ${String(level).padStart(2, "0")} / ${String(LEVEL_COUNT).padStart(2, "0")}`}
          </span>
          {!mobile && pips}
        </div>
      </div>

      {/* the delivery line: a quiet dashed line that breathes, with a short note under it */}
      {!craft && (
        <div className="absolute inset-x-0" style={{ top: m.line }}>
          <div className="line-dash" />
          <div className="line-note">↑ Lift sushi above to eat</div>
        </div>
      )}

      {/* PC (numpad): the pick-up hint and the live numpad */}
      {!mobile && !zen && playing && !armed && (
        <div
          className="absolute left-1/2 -translate-x-1/2 border border-ink bg-cream px-4 py-2"
          style={{ top: m.line + 44 }}
        >
          <span className="blink inline-flex items-center gap-2">
            <Kbd>7</Kbd> + <Kbd>9</Kbd>
          </span>
        </div>
      )}
      {!mobile && (!zen || craft) && (
        <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
          {!zen && <KeyPad keys={keys} />}
          {craft && (
            <div className="text-[9px] uppercase tracking-[0.18em] opacity-60">{zen ? "Right-click" : "Space"} · turn sushi</div>
          )}
        </div>
      )}

      {/* popups */}
      {popups.map((p) => (
        <div
          key={p.id}
          className={cn(
            "popup absolute flex items-center gap-1.5 whitespace-nowrap font-medium leading-none",
            p.text.startsWith("♥")
              ? // hearts (love and joy): just the hearts, big, with no frame and no background
                "text-[30px] tracking-[0.08em] text-[#C0352B] [text-shadow:0_0_8px_rgba(255,252,240,0.95)]"
              : "border bg-cream px-2.5 py-1.5",
            !p.text.startsWith("♥") && p.kind === "pts" && "border-ink text-[15px] text-ink",
            !p.text.startsWith("♥") && p.kind === "bonus" && "border-ink text-[12px] tracking-[0.12em] text-ink",
            !p.text.startsWith("♥") && p.kind === "bad" && "border-flex-red text-[12px] tracking-[0.12em] text-flex-red"
          )}
          style={{ left: p.x, top: p.y }}
        >
          {p.kind === "pts" && p.text.startsWith("+") && <RiceIcon size={14} />}
          <span>{p.text}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ order marker
/**
 * Floats above the sushi the game wants next (pain mode): a small square timer and the sauces
 * the sushi must be dipped in (colour squares).
 * It follows the sushi (also while it is in the chopsticks).
 */
export function OrderMarker({ getOrder, active }: { getOrder: () => OrderInfo | null; active: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const arc = useRef<SVGRectElement>(null);
  const timerBox = useRef<SVGSVGElement>(null);
  const [info, setInfo] = useState<{ sauces: SauceId[]; done: SauceId[]; spoiled: boolean } | null>(null);

  useEffect(() => {
    if (!active) {
      setInfo(null);
      return;
    }
    let raf = 0;
    let lastKey = "";
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const o = getOrder();
      const el = root.current;
      if (!el) return;
      if (!o) {
        el.style.opacity = "0";
        if (lastKey !== "") {
          lastKey = "";
          setInfo(null);
        }
        return;
      }
      el.style.opacity = o.wait ? "0.35" : "1";
      if (timerBox.current) timerBox.current.style.display = o.timer ? "block" : "none";
      el.style.left = `${o.sx}px`;
      el.style.top = `${o.sy}px`;
      if (arc.current) {
        arc.current.style.strokeDashoffset = String(100 * (1 - o.frac));
        arc.current.style.stroke = o.frac < 0.3 ? "#AF3029" : "currentColor";
      }
      const done = SAUCE_IDS.filter((id) => o.done[id]);
      const key = `${o.id}|${o.sauces.join()}|${done.join()}|${o.spoiled}`;
      if (key !== lastKey) {
        lastKey = key;
        setInfo({ sauces: o.sauces, done, spoiled: o.spoiled });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, getOrder]);

  if (!active) return null;
  return (
    <div ref={root} className="pointer-events-none absolute z-20 text-ink" style={{ opacity: 0, left: 0, top: 0 }}>
      <div className="-translate-x-1/2 -translate-y-full">
        <div className="flex items-center gap-1 border border-ink bg-cream p-1 shadow-[2px_3px_0_rgba(60,28,8,0.3)]">
          {/* the timer: a square of the same size as the sauce squares */}
          <svg ref={timerBox} width="20" height="20" viewBox="0 0 20 20" fill="none">
            <rect x="1" y="1" width="18" height="18" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
            <rect
              ref={arc}
              x="1"
              y="1"
              width="18"
              height="18"
              pathLength={100}
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="100"
              strokeDashoffset={0}
            />
          </svg>
          {info &&
            info.sauces.map((id) => (
              <span
                key={id}
                className="flex h-[20px] w-[20px] items-center justify-center border border-ink text-[11px] font-medium leading-none text-ink"
                style={{
                  background: SAUCES[id].color,
                  opacity: info.done.includes(id) ? 0.3 : 1,
                }}
              />
            ))}
          {info?.spoiled && <span className="text-[11px] text-flex-red">✕</span>}
        </div>
        <div className="mx-auto h-[6px] w-[1px] bg-ink" />
      </div>
    </div>
  );
}
