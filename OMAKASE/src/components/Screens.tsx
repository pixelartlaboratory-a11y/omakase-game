import type { ReactNode } from "react";
import { BAND_COLORS } from "../game/constants";
import type { LevelResult } from "../game/engine";
import type { Device } from "../types";
import { Btn, ChopstickPreview, DoorSwitch, HeartIcon, Kbd, RiceIcon } from "./ui";
import { ShojiPanel } from "./Shoji";
import { METRICS } from "./Hud";
import { cn } from "../utils/cn";

/** every menu sits on a dimmed backdrop, above the phone's control zone */
function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-auto bg-[radial-gradient(ellipse_at_center,rgba(16,15,15,0.32),rgba(16,15,15,0.58))]">
      <div className="flex min-h-full items-center justify-center p-3 pt-12 sm:p-4 sm:pt-12">
        <div className="flex w-full justify-center">{children}</div>
      </div>
    </div>
  );
}

const lv = (n: number) => String(n).padStart(2, "0");
const signed = (n: number) => (n < 0 ? `\u2212${Math.abs(n)}` : String(n));

// ------------------------------------------------------------------ menu
export function MenuScreen({
  craft,
  onCraft,
  zen,
  onZen,
  band,
  onBand,
  onStart,
}: {
  mobile: boolean;
  craft: boolean;
  onCraft: (c: boolean) => void;
  zen: boolean;
  onZen: (z: boolean) => void;
  band: string;
  onBand: (hex: string) => void;
  onStart: () => void;
  onHow: () => void;
  firstTime: boolean;
  best: number;
}) {
  return (
    <Backdrop>
      <ShojiPanel
        tall
        className="h-[min(600px,calc(100dvh-96px))] w-[min(276px,100%)]"
        footer={
          <Btn solid className="w-full" onClick={onStart}>
            Start
          </Btn>
        }
      >
        {/* tall and airy: the elements are spread over the height, so nothing ever needs to scroll */}
        <div className="flex h-full flex-col items-stretch justify-evenly gap-3 px-6 py-[clamp(18px,7vh,64px)]">
          <h1
            className="pl-[0.16em] text-center text-[32px] font-normal leading-none tracking-[0.16em]"
            style={{ fontFamily: "'Yuji Syuku', serif" }}
          >
            OMAKASE
          </h1>

          <div className="space-y-2">
            <DoorSwitch<"consume" | "craft">
              label="Mode"
              value={craft ? "craft" : "consume"}
              onChange={(v) => onCraft(v === "craft")}
              options={[
                { id: "consume", label: "CONSUME" },
                { id: "craft", label: "CRAFT" },
              ]}
            />
            {/* zen: a relaxed version of either mode (no clocks, no timers): on or off */}
            <button
              type="button"
              aria-pressed={zen}
              className={cn("btn btn-sm w-full", zen && "btn-go")}
              onClick={(e) => {
                e.currentTarget.blur();
                onZen(!zen);
              }}
            >
              Zen · {zen ? "on" : "off"}
            </button>
          </div>

          <div className="space-y-[clamp(8px,2vh,16px)]">
            <div className="flex justify-between gap-1" role="radiogroup" aria-label="Chopstick band colour">
              {BAND_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  role="radio"
                  aria-checked={band === c.hex}
                  aria-label={c.name}
                  title={c.name}
                  className="swatch !h-[20px] !w-[20px] !p-[2px]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBand(c.hex);
                  }}
                >
                  <span style={{ background: c.hex }} />
                </button>
              ))}
            </div>
            <ChopstickPreview band={band} />
          </div>
        </div>
      </ShojiPanel>
    </Backdrop>
  );
}

// ------------------------------------------------------------------ level intro
export function ReadyCard({ device, level, onBegin }: { device: Device; level: number; onBegin: () => void }) {
  const mobile = device === "mobile";
  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-20 flex justify-center"
      style={{ top: METRICS[device].line + (mobile ? 40 : 52) }}
    >
      <div className="pointer-events-auto part-open flex flex-col items-center gap-4 border border-ink bg-cream px-9 py-5 shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
        <div className="text-[11px] uppercase tracking-[0.36em]">Level {lv(level)}</div>
        <div className="flex items-center gap-3">
          <Btn solid onClick={onBegin}>
            Begin
          </Btn>
          {!mobile && <Kbd>Enter</Kbd>}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ level result
export function EndCard({
  result,
  total,
  last,
  onNext,
}: {
  result: LevelResult;
  total: number;
  last: boolean;
  onNext: () => void;
}) {
  const title = result.reason === "time" ? "TIME" : result.reason === "toppled" ? "TOPPLED" : "CLEAR";
  return (
    <Backdrop>
      <ShojiPanel
        className="w-full max-w-[460px]"
        title={`Level ${lv(result.level)}`}
        right={result.rules}
        footer={
          <>
            <span className="text-[10px] opacity-70">{!lastIsTouch() && <Kbd>Enter</Kbd>}</span>
            <Btn solid onClick={onNext}>
              {last ? "Final →" : "Next →"}
            </Btn>
          </>
        }
      >
        <div className="space-y-3 p-3 sm:p-4">
          <div className="pcard px-4 py-4">
            <h2 className="text-[30px] font-normal leading-none tracking-[0.18em]">{title}</h2>
          </div>
          <div className="pcard">
            {result.lines.map((l, i) => (
              <div
                key={l.label}
                className={cn(
                  "grid grid-cols-[1fr_auto_56px] items-center gap-3 px-4 py-2.5 text-[12px]",
                  i > 0 && "border-t border-ink/30"
                )}
              >
                <span className="uppercase tracking-[0.14em]">{l.label}</span>
                <span className="opacity-55">{l.detail}</span>
                <span className="text-right tabular-nums">{signed(l.pts)}</span>
              </div>
            ))}
            <div className="grid grid-cols-[1fr_auto] items-center border-t border-ink bg-ink px-4 py-3 text-cream">
              <span className="text-[11px] uppercase tracking-[0.16em]">Total</span>
              <span className="flex items-center gap-2 text-[22px] font-light tabular-nums">
                <span className="bg-cream p-0.5">
                  {result.rules === "craft" ? <HeartIcon size={18} /> : <RiceIcon size={18} />}
                </span>
                {total}
              </span>
            </div>
          </div>
        </div>
      </ShojiPanel>
    </Backdrop>
  );
}

/** the Enter hint only makes sense with a keyboard */
function lastIsTouch() {
  return typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;
}

// ------------------------------------------------------------------ final
export function FinalScreen({
  results,
  total,
  best,
  isBest,
  onAgain,
}: {
  results: LevelResult[];
  total: number;
  best: number;
  isBest: boolean;
  onAgain: () => void;
}) {
  return (
    <Backdrop>
      <ShojiPanel
        className="w-full max-w-[460px]"
        title="Final"
        right={isBest ? "new best" : `best ${best}`}
        footer={
          <>
            <span className="text-[10px] opacity-70">{!lastIsTouch() && <Kbd>Enter</Kbd>}</span>
            <Btn solid onClick={onAgain}>
              Menu →
            </Btn>
          </>
        }
      >
        <div className="space-y-3 p-3 sm:p-4">
          <div className="pcard flex items-center justify-center gap-4 px-4 py-6">
            {results[0]?.rules === "craft" ? <HeartIcon size={44} /> : <RiceIcon size={44} />}
            <span className="text-[64px] font-normal leading-none tabular-nums">{total}</span>
          </div>
          <div className="pcard">
            {results.map((r, i) => (
              <div
                key={r.level}
                className={cn(
                  "grid grid-cols-[40px_1fr_auto] items-center gap-3 px-4 py-2 text-[12px]",
                  i > 0 && "border-t border-ink/30"
                )}
              >
                <span className="opacity-50">L{r.level}</span>
                <span className="opacity-70">{r.summary}</span>
                <span className="tabular-nums">{r.points}</span>
              </div>
            ))}
          </div>
        </div>
      </ShojiPanel>
    </Backdrop>
  );
}

// ------------------------------------------------------------------ pause
export function PauseScreen({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <Backdrop>
      <ShojiPanel
        className="w-full max-w-[340px]"
        footer={
          <>
            <Btn small onClick={onQuit}>
              Menu
            </Btn>
            <Btn solid onClick={onResume}>
              Resume →
            </Btn>
          </>
        }
      >
        <div className="p-3 sm:p-4">
          <div className="pcard px-4 py-5">
            <h2 className="text-[30px] font-normal leading-none tracking-[0.18em]">PAUSE</h2>
          </div>
        </div>
      </ShojiPanel>
    </Backdrop>
  );
}

// ------------------------------------------------------------------ phones are played upright
export function RotateHint() {
  return (
    <div className="absolute inset-0 z-[70] flex items-center justify-center bg-cream p-6 text-center">
      <div className="pcard px-8 py-7">
        <div className="mx-auto flex h-[56px] w-[34px] items-center justify-center border border-ink text-[18px]">↻</div>
        <div className="mt-4 text-[20px] font-normal tracking-[0.3em]">UPRIGHT</div>
      </div>
    </div>
  );
}
