import type { ReactNode } from "react";
import { cn } from "../utils/cn";
import type { Keys } from "../game/engine";

export function RiceIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-label="rice">
      <g transform="rotate(-38 14 14)">
        <ellipse cx="14" cy="14" rx="5.2" ry="10.5" className="svg-fill-cream svg-ink" strokeWidth="1.2" />
        <path d="M14 7.5 V20.5" className="svg-ink" strokeWidth="0.8" opacity="0.45" />
      </g>
    </svg>
  );
}

/** a heart: the currency of the craft mode (love and joy) */
export function HeartIcon({ size = 28, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-label="heart">
      <path
        d="M14 24.2 C5 17.6 3 13.6 3 10.4 C3 7 5.6 4.8 8.6 4.8 C10.8 4.8 12.9 6 14 8 C15.1 6 17.2 4.8 19.4 4.8 C22.4 4.8 25 7 25 10.4 C25 13.6 23 17.6 14 24.2 Z"
        className={filled ? "svg-fill-ink svg-ink" : "svg-fill-cream svg-ink"}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Btn({
  children,
  onClick,
  solid,
  small,
  className,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  solid?: boolean;
  small?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      className={cn("btn", solid && "btn-go", small && "btn-sm", className)}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center border border-current px-1 text-[10px] leading-none">
      {children}
    </span>
  );
}

/** Numpad diagram; highlights live key presses when `keys` is provided. */
const PAD: { n: string; field?: keyof Keys; glyph: string; legend: string }[] = [
  { n: "7", field: "l", glyph: "L", legend: "LIFT L" },
  { n: "8", field: "catch", glyph: "■", legend: "CATCH" },
  { n: "9", field: "r", glyph: "R", legend: "LIFT R" },
  { n: "4", field: "left", glyph: "←", legend: "LEFT" },
  { n: "5", field: "up", glyph: "↑", legend: "UP" },
  { n: "6", field: "right", glyph: "→", legend: "RIGHT" },
  { n: "1", glyph: "", legend: "" },
  { n: "2", field: "down", glyph: "↓", legend: "DOWN" },
  { n: "3", glyph: "", legend: "" },
];

export function KeyPad({ keys, big }: { keys?: Keys; big?: boolean }) {
  return (
    <div className={cn("grid grid-cols-3 gap-[3px]", big ? "w-[216px]" : "w-[132px]")}>
      {PAD.map((k) => {
        const on = k.field && keys ? keys[k.field] : false;
        const dim = !k.field;
        return (
          <div
            key={k.n}
            className={cn(
              "flex flex-col items-center justify-center border border-ink transition-colors duration-75",
              big ? "h-[58px]" : "h-[38px]",
              on ? "bg-ink text-cream" : "bg-cream text-ink",
              dim && "opacity-30"
            )}
          >
            <span className={cn("leading-none", big ? "text-[15px]" : "text-[12px]")}>{k.n}</span>
            {big ? (
              <span className="mt-1.5 text-[8px] leading-none tracking-[0.14em]">{k.legend}</span>
            ) : (
              <span className="mt-1 text-[9px] leading-none opacity-70">{k.glyph}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** a mouse that lights up as the tutorial "presses" it */
export function MouseDiagram({ keys }: { keys: Keys }) {
  const moving = keys.left || keys.right || keys.up || keys.down;
  return (
    <div className="flex w-[216px] flex-col items-center gap-3 border border-ink px-3 py-4">
      <div className="grid h-[108px] w-[72px] grid-rows-[44px_1fr] border border-ink">
        <div className="grid grid-cols-2 border-b border-ink">
          <div className={cn("border-r border-ink transition-colors duration-75", keys.catch && "bg-ink")} />
          <div />
        </div>
        <div
          className={cn(
            "flex items-center justify-center text-[18px] transition-colors duration-75",
            moving && "bg-ink text-cream"
          )}
        >
          ✥
        </div>
      </div>
      <div className="flex w-full justify-between text-[9px] tracking-[0.14em]">
        <span className={cn(!moving && "opacity-50")}>MOVE</span>
        <span className={cn(!keys.catch && "opacity-50")}>CLICK</span>
      </div>
    </div>
  );
}

/** the touch controls, lit up as the tutorial "presses" them (the pad itself is invisible in the game: dashed here) */
export function TouchDiagram({ keys }: { keys: Keys }) {
  const moving = keys.left || keys.right || keys.up || keys.down;
  return (
    <div className="w-[216px] border border-ink p-3">
      <div className="grid h-[104px] grid-cols-[1fr_78px] gap-2">
        <div
          className={cn(
            "flex items-center justify-center border border-dashed border-ink text-[10px] tracking-[0.14em] transition-colors duration-75",
            moving && "bg-ink text-cream"
          )}
        >
          SLIDE
        </div>
        <div
          className={cn(
            "flex items-center justify-center border border-ink text-[10px] font-bold tracking-[0.16em] transition-colors duration-75",
            keys.catch && "bg-ink text-cream"
          )}
        >
          GRAB
        </div>
      </div>
    </div>
  );
}

/** a switch with two or three choices: one door leaf slides over the choice that is selected */
export function DoorSwitch<T extends string>({
  options,
  value,
  onChange,
  label,
  small,
}: {
  small?: boolean;
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  const style = { "--n": options.length, "--i": i } as React.CSSProperties;
  return (
    <div className={cn("dswitch", small && "dswitch-sm", options.length > 2 && "dswitch-3")} style={style} role="radiogroup" aria-label={label}>
      {/* the choices, in ink */}
      <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }} aria-hidden>
        {options.map((o) => (
          <span key={o.id} className="dswitch-lbl">
            {o.label}
          </span>
        ))}
      </div>
      {/* the door leaf (black) slides over the selected choice and shows it in cream */}
      <div className="dswitch-leaf" aria-hidden>
        <div className="dswitch-strip">
          {options.map((o) => (
            <span key={o.id} className="dswitch-lbl">
              {o.label}
            </span>
          ))}
        </div>
      </div>
      {/* the click targets */}
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          aria-label={o.label}
          onClick={(e) => {
            e.currentTarget.blur();
            onChange(o.id);
          }}
        />
      ))}
    </div>
  );
}

/** the lowest 1/5 of each stick (tip end, left) carries the band colour; the pair lies flat */
export function ChopstickPreview({ band }: { band: string }) {
  return (
    <svg viewBox="0 0 240 40" className="h-[30px] w-full" fill="none">
      {[10, 25].map((y) => (
        <g key={y}>
          <rect x="6" y={y} width="228" height="5" className="svg-fill-ink" />
          <rect x="188.4" y={y - 0.5} width="45.6" height="6" fill={band} />
        </g>
      ))}
    </svg>
  );
}

/** the always-visible buttons in the top-right corner: pause, how to play, settings */
/** a music note; crossed out when the music is off */
export function MusicIcon({ on, size = 16 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <path d="M6 12.2V3l7-1.4v8.6" />
      <ellipse cx="4.5" cy="12.4" rx="2" ry="1.6" fill="currentColor" />
      <ellipse cx="11.5" cy="10.4" rx="2" ry="1.6" fill="currentColor" />
      {!on && <path d="M1.5 14.5L14.5 1.5" strokeWidth="1.6" />}
    </svg>
  );
}

/** a chevron: up = hide the top bar, down = show it again */
function Chevron({ up }: { up: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d={up ? "M2.5 9L7 4.5L11.5 9" : "M2.5 5L7 9.5L11.5 5"} />
    </svg>
  );
}

/**
 * The buttons of the top right corner: pause, how to play and the hide / show button, one right next to the other
 * (the borders overlap, no gaps). Settings and music are keys of the stopwatch now.
 */
export function CornerButtons({
  mobile,
  canPause,
  onPause,
  onHow,
  hint,
  inGame,
  hidden,
  onHidden,
}: {
  /** a level is on: the top bar can be hidden */
  inGame: boolean;
  hidden: boolean;
  onHidden: () => void;
  hint?: boolean;
  mobile: boolean;
  canPause: boolean;
  onPause: () => void;
  onHow: () => void;
}) {
  const away = inGame && hidden; // only the show button stays while the bar is hidden
  const click = (f: () => void) => (e: { currentTarget: HTMLButtonElement }) => {
    e.currentTarget.blur();
    f();
  };
  const slide = "transition-all duration-300 ease-[cubic-bezier(0.66,0.04,0.24,1)]";
  const gone = "pointer-events-none -translate-y-[160%] opacity-0";
  const cell = mobile
    ? "flex h-[32px] min-w-[34px] items-center justify-center border border-ink bg-cream px-2 text-[14px] leading-none active:bg-ink/10 -ml-px first:ml-0"
    : "btn btn-sm -ml-px first:ml-0";
  return (
    <div className={cn("absolute z-50 flex items-center", mobile ? "right-2 top-[6px]" : "right-4 top-[12px]")}>
      {canPause && !mobile && (
        <button type="button" className={cn(cell, slide, away && gone)} onClick={click(onPause)}>
          Pause
        </button>
      )}
      <button
        type="button"
        aria-label="How to play"
        className={cn(cell, slide, hint && "blink-soft !bg-ink !text-cream", away && gone)}
        onClick={click(onHow)}
      >
        {mobile ? "?" : "How to play"}
      </button>
      {inGame && (
        <button
          type="button"
          aria-label={hidden ? "Show the top bar" : "Hide the top bar"}
          title={hidden ? "Show the top bar" : "Hide the top bar"}
          className={cell}
          onClick={click(onHidden)}
        >
          <Chevron up={!hidden} />
        </button>
      )}
    </div>
  );
}
