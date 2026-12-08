import { useCallback, useEffect, useRef, useState } from "react";
import type { WatchKeyId } from "./game/models";
import { GameEngine, type Keys, type LevelResult, type OrderInfo, type Popup } from "./game/engine";
import { BAND_COLORS, LEVEL_COUNT, type TrayStyle } from "./game/constants";
import type { Control, Device } from "./types";
import { Hud, METRICS, OrderMarker } from "./components/Hud";
import { EndCard, FinalScreen, MenuScreen, PauseScreen, ReadyCard, RotateHint } from "./components/Screens";
import { Tutorial, type Ctl } from "./components/Tutorial";
import { CornerButtons } from "./components/ui";
import { CraftHelp, CraftOrders } from "./components/Craft";
import { EdgeArrows, MobileControls, type MiniData } from "./components/Mobile";
import { SettingsDrawer } from "./components/Settings";
import { DoorOverlay } from "./components/Shoji";

type Screen = "menu" | "ready" | "playing" | "paused" | "ended" | "final";

const NO_KEYS: Keys = { l: false, r: false, left: false, right: false, up: false, down: false, catch: false };
const bestKey = (c: Control) => `chopsticks-best-v6-${c}`;

function loadNum(key: string) {
  try {
    return Number(localStorage.getItem(key) || 0) || 0;
  } catch {
    return 0;
  }
}

function usePersisted<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      /* ignore */
    }
    return initial;
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  }, [key, v]);
  return [v, setV];
}

/** guess where the game was opened: a phone / tablet (touch only) or a computer */
function detectDevice(): Device {
  try {
    const q = new URLSearchParams(window.location.search).get("device");
    if (q === "mobile" || q === "pc") return q;
  } catch {
    /* ignore */
  }
  const ua = navigator.userAgent || "";
  const uaMobile =
    /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua) ||
    (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  const touchOnly =
    window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(hover: hover)").matches;
  return uaMobile || touchOnly ? "mobile" : "pc";
}

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [device] = useState<Device>(detectDevice);
  const mobile = device === "mobile";

  const [screen, setScreen] = useState<Screen>("menu");
  // the mode: consume (eat what comes) or craft (make what the guests order), and zen (relaxed) on top of either
  const [craftOn, setCraftOn] = usePersisted<boolean>("omakase-craft", false);
  const [zenOn, setZenOn] = usePersisted<boolean>("omakase-zen", mobile);
  const control: Control = craftOn ? (zenOn ? "craftzen" : "craft") : zenOn ? "zen" : "pain";
  const [hoverKey, setHoverKey] = useState<{ id: string; x: number; y: number } | null>(null);
  const restartRef = useRef(false);
  const [level, setLevel] = useState(1);
  const [band, setBand] = usePersisted<string>("chopsticks-v6-band", BAND_COLORS[0].hex);
  const [dark, setDark] = usePersisted<boolean>("chopsticks-v6-dark", false);
  const [lamps, setLamps] = usePersisted<boolean[]>("chopsticks-v6-lamps", [false, true, false]);
  const [tray, setTray] = usePersisted<TrayStyle>("omakase-tray", "wood");
  const [music, setMusic] = usePersisted<boolean>("chopsticks-v6-music", true);
  const [muted, setMuted] = usePersisted<boolean>("chopsticks-v6-muted", false);
  const [seenPad, setSeenPad] = usePersisted<boolean>("omakase-seen-pad", false);
  const [seenHow, setSeenHow] = usePersisted<boolean>("chopsticks-v7-seen-how", false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [doors, setDoors] = useState(true);
  const [audioReady, setAudioReady] = useState(false);

  const [keys, setKeys] = useState<Keys>(NO_KEYS);
  const [armed, setArmed] = useState(false);
  const [levelPts, setLevelPts] = useState(0);
  const [barHidden, setBarHidden] = useState(false);
  const [banked, setBanked] = useState(0);
  const [results, setResults] = useState<LevelResult[]>([]);
  const [lastResult, setLastResult] = useState<LevelResult | null>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [best, setBest] = useState<Record<string, number>>({});
  const [isBest, setIsBest] = useState(false);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);

  const screenRef = useRef(screen);
  screenRef.current = screen;
  const controlRef = useRef(control);
  controlRef.current = control;
  const craftRef = useRef(craftOn);
  craftRef.current = craftOn;
  const levelRef = useRef(1);
  levelRef.current = level;
  const watchKeyRef = useRef<(k: WatchKeyId) => void>(() => {});
  const bandRef = useRef(band);
  bandRef.current = band;
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const lampsRef = useRef(lamps);
  lampsRef.current = lamps;
  const overlayRef = useRef(false);
  const pausedByOverlay = useRef(false);
  const busy = useRef(false);

  const bestId = bestKey(control);
  const bestNow = best[bestId] ?? loadNum(bestId);
  const overlayOpen = menuOpen || howOpen;
  overlayRef.current = overlayOpen;

  // ---- engine lifecycle
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const eng = new GameEngine(
      host,
      {
        onKeys: setKeys,
        onArmed: setArmed,
        onScore: (points) => setLevelPts(points),
        onQueue: () => {},
        onWatchKey: (k) => watchKeyRef.current(k),
        onWatchHover: (h) => setHoverKey(h),
        onPopup: (p) => {
          setPopups((a) => [...a.slice(-6), p]);
          window.setTimeout(() => setPopups((a) => a.filter((x) => x.id !== p.id)), 1300);
        },
        onEnd: (r) => {
          setLastResult(r);
          setResults((prev) => [...prev, r]);
          setBanked((b) => b + r.points);
          setLevelPts(0);
          setScreen("ended");
        },
      },
      {
        band: bandRef.current,
        lineTopPx: METRICS.pc.line,
        dark: darkRef.current,
        lamps: lampsRef.current,
        lowPower: window.matchMedia("(pointer: coarse)").matches,
      }
    );
    engineRef.current = eng;
    return () => {
      eng.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setBand(band);
  }, [band]);

  useEffect(() => {
    engineRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    engineRef.current?.setDark(dark);
  }, [dark]);

  useEffect(() => {
    engineRef.current?.setTray(tray);
  }, [tray]);

  useEffect(() => {
    engineRef.current?.setLamps(lamps);
  }, [lamps]);

  // the screens, the delivery line, the camera and the controls adapt to the device
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.setLineTop(METRICS[device].line);
    e.setPortrait(mobile);
    e.setControl(control, mobile);
    // the player switched between consume and craft in the middle of a level: it starts again in the new mode
    if (restartRef.current) {
      restartRef.current = false;
      e.setPaused(false);
      e.prepareLevel(levelRef.current);
      setLevelPts(0);
      setScreen("ready");
    }
    if (screenRef.current === "menu") e.showMenu();
  }, [device, mobile, control]);

  useEffect(() => {
    const f = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener("resize", f);
    window.addEventListener("orientationchange", f);
    return () => {
      window.removeEventListener("resize", f);
      window.removeEventListener("orientationchange", f);
    };
  }, []);

  // sound is unlocked by the first touch / key; music follows the chosen mode
  useEffect(() => {
    const unlock = () => {
      engineRef.current?.sfx.unlock();
      setAudioReady(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.sfx.setMusicOn(music);
    engineRef.current?.setMusicKey(music);
  }, [music, audioReady]);

  useEffect(() => {
    if (!audioReady) return;
    engineRef.current?.sfx.playMusic(control === "pain" || control === "craft" ? "tempo" : "zen");
  }, [control, audioReady]);

  // the doors open once at the start
  useEffect(() => {
    const t = window.setTimeout(() => setDoors(false), 500);
    return () => window.clearTimeout(t);
  }, []);

  // opening settings / how to play pauses the game; closing carries on
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    if (overlayOpen) {
      if (screenRef.current === "playing") {
        e.setPaused(true);
        pausedByOverlay.current = true;
      }
    } else if (pausedByOverlay.current) {
      pausedByOverlay.current = false;
      if (screenRef.current === "playing") e.setPaused(false);
    }
  }, [overlayOpen]);

  const getMini = useCallback((): MiniData | null => engineRef.current?.getMiniMap() ?? null, []);
  const getCraft = useCallback(() => engineRef.current?.getCraft() ?? null, []);
  const getOrder = useCallback((): OrderInfo | null => engineRef.current?.getOrder() ?? null, []);
  const openHow = useCallback(() => {
    setHowOpen(true);
    setSeenHow(true);
  }, [setSeenHow]);

  // ---- actions
  /** the wooden doors slide shut, the screen changes behind them, then they slide open again */
  const slide = useCallback((fn: () => void) => {
    if (busy.current) return;
    busy.current = true;
    engineRef.current?.sfx.door();
    setDoors(true);
    window.setTimeout(() => {
      setMenuOpen(false);
      setHowOpen(false);
      fn();
      window.setTimeout(() => {
        setDoors(false);
        engineRef.current?.sfx.door();
        window.setTimeout(() => {
          busy.current = false;
        }, 500);
      }, 220);
    }, 760);
  }, []);

  const start = useCallback(() => {
    slide(() => {
      const e = engineRef.current;
      if (!e) return;
      setBanked(0);
      setResults([]);
      setLastResult(null);
      setLevelPts(0);
      setLevel(1);
      setIsBest(false);
      e.prepareLevel(1);
      setScreen("ready");
    });
  }, [slide]);

  const begin = useCallback(() => {
    engineRef.current?.begin();
    setScreen("playing");
  }, []);

  // the keys of the stopwatch: settings, music, and the modes. Zen is a switch that works with either of the other two.
  watchKeyRef.current = (k) => {
    if (k === "settings") {
      if (!overlayRef.current) setMenuOpen(true);
    } else if (k === "music") {
      setMusic((m) => !m);
    } else if (k === "zen") {
      setZenOn((z) => !z);
    } else {
      const wantCraft = k === "craft";
      if (wantCraft !== craftRef.current) {
        // a level of the other kind: the level starts again, in the new mode
        if (screenRef.current !== "menu") restartRef.current = true;
        setCraftOn(wantCraft);
      }
    }
  };

  // the menu buttons tick softly (the touch controls and the on-screen keypad do not)
  useEffect(() => {
    const tick = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || typeof t.closest !== "function") return;
      if (t.closest("[data-nosound]")) return;
      if (t.closest("button, [role='radio']")) engineRef.current?.sfx.ui();
    };
    window.addEventListener("pointerdown", tick, true);
    return () => window.removeEventListener("pointerdown", tick, true);
  }, []);

  const toMenu = useCallback(() => {
    slide(() => {
      const e = engineRef.current;
      if (!e) return;
      e.setPaused(false);
      e.showMenu();
      setLevel(1);
      setBanked(0);
      setLevelPts(0);
      setScreen("menu");
    });
  }, [slide]);

  const next = useCallback(() => {
    slide(() => {
      const e = engineRef.current;
      if (!e) return;
      if (level < LEVEL_COUNT) {
        const nl = level + 1;
        setLevel(nl);
        e.prepareLevel(nl);
        setScreen("ready");
      } else {
        const prevBest = loadNum(bestId);
        if (banked > prevBest) {
          try {
            localStorage.setItem(bestId, String(banked));
          } catch {
            /* ignore */
          }
          setBest((b) => ({ ...b, [bestId]: banked }));
          setIsBest(true);
        } else {
          setBest((b) => ({ ...b, [bestId]: prevBest }));
          setIsBest(false);
        }
        setScreen("final");
      }
    });
  }, [slide, level, banked, bestId]);

  const pause = useCallback(() => {
    if (screenRef.current !== "playing") return;
    engineRef.current?.setPaused(true);
    setScreen("paused");
  }, []);

  const resume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setScreen("playing");
  }, []);

  // ---- keyboard shortcuts (Enter / Esc / P / D)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const s = screenRef.current;
      if (ev.code === "Escape" && overlayRef.current) {
        setMenuOpen(false);
        setHowOpen(false);
        return;
      }
      if (overlayRef.current) return;
      if (ev.code === "Enter" || ev.code === "NumpadEnter") {
        if (ev.repeat) return;
        if (s === "menu") start();
        else if (s === "ready") begin();
        else if (s === "ended") next();
        else if (s === "final") toMenu();
        else if (s === "paused") resume();
        else return;
        ev.preventDefault();
      } else if (ev.code === "KeyD") {
        if (ev.repeat) return;
        setDark((d) => !d);
      } else if (ev.code === "Escape" || ev.code === "KeyP") {
        if (ev.repeat) return;
        if (s === "playing") pause();
        else if (s === "paused") resume();
      }
    };
    const onBlur = () => {
      if (screenRef.current === "playing") pause();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [start, begin, next, toMenu, resume, pause, setDark]);

  useEffect(() => {
    if (screen === "menu") setBarHidden(false);
  }, [screen]);

  const inGame = screen === "ready" || screen === "playing" || screen === "paused" || screen === "ended";
  // phones are played upright: 2/3 scene on top, 1/3 controls below
  const needUpright = mobile && !portrait;
  useEffect(() => {
    if (needUpright && screenRef.current === "playing") pause();
  }, [needUpright, pause]);

  const ctl: Ctl = mobile ? "touch" : control === "pain" ? "pain" : "mouse";
  const hudScore = banked + levelPts;
  // the control zone only exists while a level is on: it vanishes when the level ends so menus are never covered
  const showControls = mobile && (screen === "playing" || screen === "ready");

  return (
    <div className="fixed inset-0 bg-cream text-ink">
      <div className="stage absolute inset-0 overflow-hidden bg-cream">
        {/* the 3D scene: the whole screen on a PC, the top 2/3 on a phone */}
        <div className="absolute inset-x-0 top-0" style={{ height: mobile ? "66.667%" : "100%" }}>
          <div ref={hostRef} className="absolute inset-0 touch-none" />
          <OrderMarker getOrder={getOrder} active={screen === "playing" && control === "pain"} />
          <CraftOrders getCraft={getCraft} active={screen === "playing" && craftOn} device={device} />
          {mobile && <EdgeArrows getMini={getMini} active={inGame} />}
        </div>
        {dark && <div className="lamp-glow" style={mobile ? { bottom: "33.333%" } : undefined} />}

        {inGame && (
          <Hud
            device={device}
            control={control}
            score={hudScore}
            level={level}
            hidden={barHidden}
            keys={keys}
            armed={armed}
            playing={screen === "playing"}
            popups={popups}
          />
        )}

        {showControls && (
          <MobileControls
            active={screen === "playing" && !overlayOpen}
            craft={craftOn}
            onRotate={() => engineRef.current?.rotateHeld()}
            grabbing={keys.catch}
            getMini={getMini}
            padHint={!seenPad}
            onPadTouch={() => setSeenPad(true)}
            onPad={(dx, dy, dt) => engineRef.current?.zenPad(dx, dy, dt)}
            onGrabDown={() => engineRef.current?.zenGrabDown()}
            onGrabUp={() => engineRef.current?.zenGrabUp()}
          />
        )}

        {screen === "menu" && (
          <MenuScreen
            mobile={mobile}
            craft={craftOn}
            onCraft={setCraftOn}
            zen={zenOn}
            onZen={setZenOn}
            band={band}
            onBand={setBand}
            onStart={start}
            onHow={openHow}
            firstTime={!seenHow}
            best={bestNow}
          />
        )}
        {screen === "ready" && <ReadyCard device={device} level={level} onBegin={begin} />}
        {screen === "ended" && lastResult && (
          <EndCard result={lastResult} total={banked} last={level >= LEVEL_COUNT} onNext={next} />
        )}
        {screen === "final" && (
          <FinalScreen results={results} total={banked} best={bestNow} isBest={isBest} onAgain={toMenu} />
        )}
        {screen === "paused" && <PauseScreen onResume={resume} onQuit={toMenu} />}

        {/* always there: pause (PC), how to play and settings */}
        <CornerButtons
          mobile={mobile}
          canPause={screen === "playing"}
          onPause={pause}
          onHow={openHow}
          hint={!seenHow}
          inGame={inGame}
          hidden={barHidden}
          onHidden={() => setBarHidden((h) => !h)}
        />

        {menuOpen && (
          <SettingsDrawer
            onClose={() => setMenuOpen(false)}
            dark={dark}
            onDark={() => setDark((d) => !d)}
            lamps={lamps}
            tray={tray}
            onTray={setTray}
            onLamp={(i) => setLamps((l) => l.map((v, k) => (k === i ? !v : v)))}
            music={music}
            onMusic={() => setMusic((m) => !m)}
            muted={muted}
            onMute={() => setMuted((m) => !m)}
            inGame={inGame}
            onQuit={() => {
              setMenuOpen(false);
              toMenu();
            }}
          />
        )}
        {howOpen && craftOn && <CraftHelp onDone={() => setHowOpen(false)} />}
        {howOpen && !craftOn && <Tutorial band={band} ctl={ctl} timed={control === "pain"} onDone={() => setHowOpen(false)} />}

        {/* the name of a key of the stopwatch, in a low-opacity text above it, while the cursor is on it */}
        {hoverKey && !mobile && (
          <div
            className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-full whitespace-nowrap text-[10px] uppercase tracking-[0.22em] opacity-55"
            style={{ left: hoverKey.x, top: hoverKey.y - 26 }}
          >
            {hoverKey.id === "settings" ? "settings" : hoverKey.id === "music" ? (music ? "music: on" : "music: off") : `${hoverKey.id} mode`}
          </div>
        )}

        {needUpright && <RotateHint />}
        <DoorOverlay closed={doors} />
      </div>
    </div>
  );
}
