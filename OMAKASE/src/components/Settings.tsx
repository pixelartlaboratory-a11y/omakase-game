import { useRef } from "react";
import type { TrayStyle } from "../game/constants";
import { Btn, DoorSwitch } from "./ui";
import { ShojiPanel } from "./Shoji";
import { cn } from "../utils/cn";

function Switch({ on }: { on: boolean }) {
  return (
    <span className="leaf-switch" data-on={on}>
      <span />
    </span>
  );
}

function Row({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className="pcard flex w-full items-center justify-between gap-3 px-3 py-[clamp(8px,1.8vh,13px)] text-left active:bg-ink/10"
    >
      <span className="label text-[10px]">{label}</span>
      <Switch on={on} />
    </button>
  );
}

const LAMPS = [
  { k: 0, n: "Left" },
  { k: 1, n: "Top" },
  { k: 2, n: "Right" },
];

export interface SettingsProps {
  onClose: () => void;
  dark: boolean;
  onDark: () => void;
  tray: TrayStyle;
  onTray: (t: TrayStyle) => void;
  lamps: boolean[];
  onLamp: (i: number) => void;
  music: boolean;
  onMusic: () => void;
  muted: boolean;
  onMute: () => void;
  inGame: boolean;
  onQuit: () => void;
}

/** every setting lives here, on a wooden-framed paper panel in the middle of the page */
export function SettingsDrawer(p: SettingsProps) {
  // the tap that opened the panel (on the stopwatch key) must not close it again through its "click"
  const born = useRef(performance.now());
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center p-3 pt-12" role="dialog" aria-label="Settings">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-ink/35"
        onClick={() => {
          if (performance.now() - born.current > 450) p.onClose();
        }}
      />
      <ShojiPanel
        tall
        className="relative h-[min(640px,calc(100dvh-96px))] w-[min(300px,100%)]"
        title="Settings"
        right={
          <button type="button" className="text-[11px] tracking-[0.2em]" aria-label="Close" onClick={p.onClose}>
            ✕
          </button>
        }
      >
        {/* the rows share the height of the panel, so there is nothing to scroll */}
        <div className="flex h-full flex-col justify-between gap-[clamp(6px,1.8vh,14px)] px-4 py-[clamp(14px,5vh,40px)]">
          <div className="pcard flex items-center justify-between gap-3 px-3 py-[clamp(6px,1.4vh,10px)]">
            <span className="label text-[10px]">Tray</span>
            <div className="w-[150px]">
              <DoorSwitch<TrayStyle>
                small
                label="Tray"
                value={p.tray}
                onChange={p.onTray}
                options={[
                  { id: "wood", label: "WOOD" },
                  { id: "stone", label: "STONE" },
                ]}
              />
            </div>
          </div>
          <Row label="Dark mode" on={p.dark} onClick={p.onDark} />
          {p.dark && (
            <div className="pcard p-[clamp(6px,1.4vh,12px)]">
              <div className="label mb-[clamp(4px,1.2vh,10px)] text-[10px]">Lamps</div>
              <div className="grid grid-cols-3 gap-2">
                {LAMPS.map((d) => {
                  const on = !!p.lamps[d.k];
                  return (
                    <button
                      key={d.k}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${d.n} lamp`}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        p.onLamp(d.k);
                      }}
                      className="tile flex flex-col items-center gap-[clamp(3px,1vh,8px)] py-[clamp(4px,1.2vh,10px)]"
                    >
                      <span className="label text-[9px]">{d.n}</span>
                      {/* a little light switch: the knob is up when the lamp is on */}
                      <span className={cn("relative block h-[clamp(22px,4vh,34px)] w-[22px] border border-current", on && "bg-cream/90")}>
                        <span
                          className={cn(
                            "absolute left-[2px] block h-[40%] w-[16px] border border-ink bg-ink transition-all duration-100",
                            on ? "top-[2px]" : "bottom-[2px]"
                          )}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <Row label="Music" on={p.music} onClick={p.onMusic} />
          <Row label="Sound" on={!p.muted} onClick={p.onMute} />
          <div className="space-y-[clamp(6px,1.4vh,10px)] pt-[clamp(2px,1vh,10px)]">
            {p.inGame && (
              <Btn className="w-full" onClick={p.onQuit}>
                Quit to menu
              </Btn>
            )}
            <Btn className="w-full" onClick={p.onClose}>
              {p.inGame ? "Resume →" : "Done →"}
            </Btn>
          </div>
        </div>
      </ShojiPanel>
    </div>
  );
}
