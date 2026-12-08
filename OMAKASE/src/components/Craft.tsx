import { useEffect, useState } from "react";
import type { CraftInfo } from "../game/engine";
import { CRAFT_TOPPINGS } from "../game/constants";
import { FINISH_INFO, SUSHI_INFO, type SushiKind } from "../game/models";
import { sushiLineArt } from "../game/photos";
import type { Device } from "../types";
import { Btn, HeartIcon } from "./ui";
import { ShojiPanel } from "./Shoji";
import { cn } from "../utils/cn";

/**
 * The guests' orders (craft mode): one small ticket for each order, with a drawing of the sushi and a bar that
 * runs down like the timer of the sushi in the other modes.
 */
export function CraftOrders({
  getCraft,
  active,
  device,
}: {
  getCraft: () => CraftInfo | null;
  active: boolean;
  device: Device;
}) {
  const [info, setInfo] = useState<CraftInfo | null>(null);
  const [art, setArt] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!active) {
      setInfo(null);
      return;
    }
    const kinds = Array.from(new Set(CRAFT_TOPPINGS.flat())) as SushiKind[];
    const id0 = window.setTimeout(() => setArt(sushiLineArt(kinds)), 30);
    const id = window.setInterval(() => setInfo(getCraft()), 100);
    return () => {
      window.clearTimeout(id0);
      window.clearInterval(id);
    };
  }, [active, getCraft]);

  if (!active || !info) return null;
  const mobile = device === "mobile";
  const cw = mobile ? 96 : 176;
  return (
    <>
      {info.orders.map((o) => {
        // each card stands right above its place on the tray (kept on the screen on a phone)
        const x = mobile ? Math.min(info.viewW - cw / 2 - 4, Math.max(cw / 2 + 4, o.sx)) : o.sx;
        const red = info.timed && o.frac < 0.35;
        return (
          <div
            key={o.id}
            className="pointer-events-none absolute z-10 flex flex-col items-center"
            style={{ left: x, top: info.trayTopY - 14, transform: "translate(-50%, -100%)", width: cw }}
          >
            <div
              className={cn(
                "part-open w-full border bg-cream/95 shadow-[0_3px_0_rgba(0,0,0,0.12)] transition-colors duration-500",
                red ? "border-[#B3261E] text-[#B3261E]" : "border-ink text-ink",
                mobile ? "px-1.5 pb-1.5 pt-1" : "px-3 pb-2.5 pt-2"
              )}
            >
              <div className="flex items-center gap-2">
                <div className={cn("shrink-0", mobile ? "h-[26px] w-[38px]" : "h-[34px] w-[50px]")}>
                  {art[o.kind] && <img src={art[o.kind]} alt="" className="h-full w-full object-contain" draggable={false} />}
                </div>
                <div className="min-w-0 leading-tight">
                  <div className={cn("uppercase tracking-[0.12em]", mobile ? "text-[8px]" : "text-[10px]")}>
                    {SUSHI_INFO[o.kind].name}
                  </div>
                  {o.fins.length > 0 && (
                    <div className={cn("opacity-70", mobile ? "text-[7px]" : "text-[9px]")}>
                      + {o.fins.map((f) => FINISH_INFO[f].name.toLowerCase()).join(" + ")}
                    </div>
                  )}
                </div>
              </div>
              {/* the time left: the bar runs down and turns red when the order is about to run out */}
              {info.timed && (
                <div className="mt-1.5 h-[4px] w-full bg-ink/15">
                  <div
                    className={cn("h-full transition-colors duration-500", red ? "bg-[#B3261E]" : "bg-ink", o.frac < 0.2 && "blink-soft")}
                    style={{ width: `${Math.round(o.frac * 100)}%` }}
                  />
                </div>
              )}
            </div>
            {/* a short line down to the dot of its place */}
            <div className={cn("h-[10px] w-px", red ? "bg-[#B3261E]" : "bg-ink")} />
          </div>
        );
      })}
    </>
  );
}

/** a short help for the craft mode (there is no animated tutorial for it yet) */
export function CraftHelp({ onDone }: { onDone: () => void }) {
  const steps = [
    "Take a pad of rice from its plate and put it on the black stone.",
    "Take a slice from a plate and drop it on the rice: it becomes a sushi. Later levels: add the finishings (roe, caviar, gold, herb) on top.",
    "Each guest's card stands above a white dot on the tray. Lift the sushi there and let go over the dot of that guest. Turn it first (Space, or right-click in zen) to place it diagonally.",
    "Every order has a timer that turns red when it runs out. Be quick, and collect hearts.",
  ];
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center p-3 pt-12" role="dialog" aria-label="How to craft">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/35" onClick={onDone} />
      <ShojiPanel
        tall
        className="relative h-[min(560px,calc(100dvh-96px))] w-[min(300px,100%)]"
        title="Craft"
        right={<HeartIcon size={14} />}
        footer={
          <Btn solid className="w-full" onClick={onDone}>
            Got it
          </Btn>
        }
      >
        <ol className="flex h-full flex-col justify-evenly gap-3 px-5 py-[clamp(14px,5vh,40px)] text-[12px] leading-relaxed">
          {steps.map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className="w-5 shrink-0 text-[20px] font-light leading-none opacity-50">{i + 1}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </ShojiPanel>
    </div>
  );
}
