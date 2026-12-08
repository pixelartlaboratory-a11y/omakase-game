import * as THREE from "three";
import {
  type TrayStyle,
  TRAY_CX,
  TRAY_HALF_D,
  STOPWATCH_Z,
  CREAM,
  GRIP_OFF,
  HAND_MAX,
  HAND_MIN,
  INK,
  MIN_GAP,
  OPEN_GAP,
  LEVEL_TOTAL,
  PILLAR_MAX,
  PLAN,
  PLATE_X,
  PTS_ITEM,
  SAUCES,
  SAUCE_EXTRA_SEC,
  SAUCE_IDS,
  SUSHI_H,
  SUSHI_LEN,
  TIP_R,
  TRAY_MAX_X,
  TRAY_MIN_X,
  TRAY_TOP,
  bowlAt,
  configureLayout,
  floorAt,
  isTrayRim,
  itemFloorAt,
  layout,
  nearestBowl,
  surfaceKind,
  levelSeconds,
  configureCraftLayout,
  craftSlots,
  CRAFT_TRAY_Z,
  CRAFT_FIN_SECONDS,
  CRAFT_FINISHES,
  CRAFT_MAX_FINS,
  CRAFT_SECONDS,
  CRAFT_TOPPINGS,
  type FinishId,
  type BowlSpec,
  type Rules,
  type SauceId,
} from "./constants";
import {
  box,
  lambert,
  pickSushiKind,
  type SushiKind,
  buildBowl,
  buildChopstick,
  buildGround,
  buildRipple,
  buildStopwatch,
  buildIngredient,
  buildPlate,
  buildStone,
  buildFinishing,
  buildFinishItem,
  FINISH_INFO,
  RICE_H,
  TOP_H,
  TOP_COLOR,
  WATCH_W,
  type WatchKeyId,
  buildSushi,
  buildTray,
  disposeTree,
} from "./models";
import { Steam, type Emitter } from "./steam";
import { Sfx, type HitSurface } from "./audio";

export interface Keys {
  l: boolean;
  r: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  catch: boolean;
}

export interface ResultLine {
  label: string;
  detail: string;
  pts: number;
}

export interface LevelResult {
  level: number;
  reason: "time" | "toppled" | "clear";
  rules: Rules;
  lines: ResultLine[];
  summary: string;
  points: number;
}

export interface Popup {
  id: number;
  text: string;
  x: number;
  y: number;
  kind: "pts" | "bonus" | "bad";
}

/** what the on-screen order marker needs (pain mode): where, how much time, which sauces */
export interface OrderInfo {
  id: number;
  sx: number;
  sy: number;
  frac: number;
  sauces: SauceId[];
  done: Partial<Record<SauceId, boolean>>;
  spoiled: boolean;
  wait: boolean;
  /** false when no more sushi are coming: the last ones have no time pressure */
  timer: boolean;
}

/** the orders of the craft mode, for the tickets on the screen */
export interface CraftOrderInfo {
  id: number;
  kind: SushiKind;
  fins: FinishId[];
  /** where the card goes: the x of its place on the tray, in pixels */
  sx: number;
  /** 1 = all the time left, 0 = none */
  frac: number;
}
export interface CraftInfo {
  orders: CraftOrderInfo[];
  hearts: number;
  served: number;
  total: number;
  /** false in zen: the orders do not run out of time */
  timed: boolean;
  /** the width of the screen and the y of the back edge of the tray, in pixels (the cards stand above the tray) */
  viewW: number;
  trayTopY: number;
}

export interface EngineCallbacks {
  onKeys(k: Keys): void;
  onArmed(armed: boolean): void;
  onScore(points: number, delivered: number): void;
  /** how many sushi are still to come in this level (not counting the one on the plate) */
  onQueue(left: number, total: number): void;
  onPopup(p: Popup): void;
  onEnd(r: LevelResult): void;
  /** a key of the stopwatch was pressed */
  onWatchKey(k: WatchKeyId): void;
  /** the pointer is over a key of the stopwatch (px position of the key on the screen), or left it */
  onWatchHover(h: { id: WatchKeyId; x: number; y: number } | null): void;
}

type Phase = "menu" | "ready" | "playing" | "ended";
type ItemState = "stack" | "held" | "fall" | "rest" | "gone" | "place";

interface Item {
  id: number;
  group: THREE.Group;
  mainMat: THREE.MeshLambertMaterial;
  topMat: THREE.MeshLambertMaterial;
  riceBase: THREE.Color;
  topBase: THREE.Color;
  wasabiDab: THREE.Mesh;
  umeDab: THREE.Mesh;
  len: number;
  h: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  tilt: number;
  state: ItemState;
  birth: number;
  off: number;
  gripOff: number;
  sauces: SauceId[];
  dipped: Partial<Record<SauceId, boolean>>;
  dipT: Partial<Record<SauceId, number>>;
  inB: Partial<Record<SauceId, boolean>>;
  soy: number;
  spoiled: boolean;
  goneT: number;
  kind: SushiKind;
  /** craft mode: a pad of rice, a slice of fish, or a finished sushi; and the container it came from */
  part: "rice" | "top" | "sushi" | "fin";
  /** a finishing (roe, caviar...) lying on a plate, and the finishings that are on top of a sushi */
  fin: FinishId | null;
  fins: FinishId[];
  home: number;
  /** turned a little (diagonal): where it is now and where it is going; set with the turn key */
  yaw: number;
  yawT: number;
  /** craft: the place on the tray it is going to / lies on */
  slot: number;
  /** craft: where it started to move to its place, and how long it has been lying there */
  from: { x: number; y: number };
  hold: number;
  /** a dipped sushi that still drips: the sauce, time left, the length of the whole drip, the next drop in, x last frame, wipe sound timer */
  drip: { sauce: SauceId; t: number; T: number; acc: number; px: number; snd: number } | null;
}

interface Stick {
  group: THREE.Group;
  bandMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  side: -1 | 1;
  x: number;
  y: number;
  z: number;
  vy: number;
  th: number;
  w: number;
  wasHeld: boolean;
  inW: boolean;
  px: number;
  rip: number;
}

const KEYMAP: Record<string, keyof Keys> = {
  Numpad7: "l",
  Digit7: "l",
  Numpad9: "r",
  Digit9: "r",
  Numpad4: "left",
  Digit4: "left",
  Numpad6: "right",
  Digit6: "right",
  Numpad5: "up",
  Digit5: "up",
  Numpad2: "down",
  Digit2: "down",
  Numpad8: "catch",
  Digit8: "catch",
};

const NO_KEYS: Keys = { l: false, r: false, left: false, right: false, up: false, down: false, catch: false };

const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const damp = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const gripGapOf = (it: Item) => it.len + 2 * TIP_R;

const TH_REST = 0.02;
const CLOSE_SPEED = 4.2;
const OPEN_SPEED = 7;
const REST_Z = 1.25;
const ZEN_TAP_MS = 260;
const CLAP_PERIOD = 0.19; // seconds per snap
const CLAP_SNAPS = 3;
const CLAP_OPEN = 1.0; // how far the tips open between two snaps

const RICE_SOY = new THREE.Color("#B58850");
const TOP_SOY = new THREE.Color("#1C0D06");

export class GameEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
  private raf = 0;
  private last = 0;
  private t = 0;
  private ro: ResizeObserver;
  private disposed = false;

  readonly sfx = new Sfx();

  private lineTopPx: number;
  private lineY = 7;

  // camera (phone held upright: the scene fills the top 2/3 of the screen and the camera scrolls with the hand)
  private portrait = false;
  private camX = 0;
  private camDist = 30;
  private camEl = 0.47;
  private camTargetY = 1.5;
  private viewW = 21.5;
  private unitsPerPx = 0.03;

  // lighting / theme
  private dark = false;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private lamps: THREE.SpotLight[] = [];
  private lampOn: boolean[] = [false, true, false];
  private lampBase = [4.0, 4.4, 4.0];
  private trayGroup: THREE.Group;
  private trayStyle: TrayStyle = "wood";
  private ground: THREE.Mesh;
  private groundShadow: THREE.Material;
  private groundLit = new THREE.MeshStandardMaterial({ color: "#2A1D14", roughness: 1 });

  private watch: ReturnType<typeof buildStopwatch>;
  private sticks: Stick[] = [];
  private items: Item[] = [];
  private stack: Item[] = [];
  private carried: Item | null = null;
  private curBlock: Item | null = null;
  private nextId = 1;
  private bowlGroups: THREE.Group[] = [];
  private bowlMap = new Map<string, THREE.Group>();
  private shake: Record<string, number> = {};
  private ripples: { mesh: THREE.Mesh; life: number; max: number }[] = [];
  /** sauce drops: 0 = unused, 1 = a bead swelling on the bottom of a sushi, 2 = falling */
  private drops: {
    mesh: THREE.Mesh;
    mat: THREE.MeshLambertMaterial;
    state: 0 | 1 | 2;
    vx: number;
    vy: number;
    item: Item | null;
    ox: number;
    oz: number;
    t: number;
    hang: number;
    base: number;
    mini: boolean;
    paste: boolean;
    lastX: number;
  }[] = [];
  private stains: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; size: number; age: number }[] = [];
  private steam: Steam;
  private total = 5;
  private spawned = 0;
  private prMax = 2;
  private pr = 2;
  private perf = { acc: 0, n: 0, slow: 0, fast: 0 };
  /** adaptive resolution: lowers the render scale on slow devices (switched off in tests) */
  adaptive = true;
  private lastKind: SushiKind | null = null;
  /** the decorative chopstick clap (zen mode, right click): 3 fast snaps */
  private clap = { t: -1, snaps: 0 };
  private popupId = 0;

  private keys: Keys = { ...NO_KEYS };

  private hand = { x: 0, y: 3.4, vx: 0, vy: 0, tx: 0, ty: 0 };
  private gap = OPEN_GAP;

  phase: Phase = "menu";
  paused = false;
  control: Rules = "pain";
  /** zen = relaxed: no clocks, no sauce rules */
  private relaxed = false;
  /** craft mode: the guests order sushi and the player makes them */
  private craft = false;
  private craftOrders: { id: number; kind: SushiKind; fins: FinishId[]; slot: number; t: number; max: number }[] = [];
  private craftSpawned = 0;
  private craftServed = 0;
  private craftMissed = 0;
  private craftNext = 1;
  private craftId = 1;
  private refillT: number[] = [];
  private get pain(): boolean {
    return !this.relaxed && !this.craft;
  }
  /** the hand follows a mouse / finger instead of the numpad */
  private pointerInput = false;
  private armed = false;
  private level = 1;
  private timeLeft = 0;
  private keyDown = { zen: false, consume: false, craft: false, muted: false };
  private hoverId: WatchKeyId | null = null;
  /** craft mode: the counter, the serving tray's places, and who is on them */
  private craftExtras: THREE.Group | null = null;
  private slotsX: number[] = [];
  private slotBusy: (Item | null)[] = [];
  private musicMuted = false;
  private settingsT = 0;
  private hoverKey = false;
  private ray = new THREE.Raycaster();
  private orderT = 1;
  private orderMax = 1;
  private spawnDelay = 0;
  private delivered = 0;
  private points = 0;
  private finishing = 0;
  private finishReason: LevelResult["reason"] = "time";
  private lastBlockedPopup = 0;
  private tapped = false;
  private stat = { base: 0, saucePts: 0, spoiled: 0, expired: 0 };

  // mouse / touch ("zen") control
  private zen = {
    tx: 0,
    ty: 3.4,
    has: false,
    touch: false,
    down: false,
    held: false,
    latched: false,
    t0: 0,
    suppressUp: false,
    ptr: -1,
  };
  private zenKeys: Keys = { ...NO_KEYS, l: true, r: true };

  constructor(
    container: HTMLElement,
    cb: EngineCallbacks,
    opts: {
      band: string;
      lineTopPx: number;
      dark: boolean;
      lamps: boolean[];
      lowPower: boolean;
    }
  ) {
    this.container = container;
    this.cb = cb;
    this.lineTopPx = opts.lineTopPx;
    this.lampOn = [...opts.lamps];

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.prMax = Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1.5 : 2);
    this.pr = this.prMax;
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setClearColor(CREAM, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const cv = this.renderer.domElement;
    cv.style.display = "block";
    cv.style.width = "100%";
    cv.style.height = "100%";
    container.appendChild(cv);

    this.scene.background = new THREE.Color(CREAM);

    // lights: daylight (sun + hemisphere) or up to three cozy lamps
    this.hemi = new THREE.HemisphereLight("#FFFFFF", "#CDBFA6", 1.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#FFFFFF", 2.3);
    this.sun.position.set(-7, 16, 11);
    this.sun.castShadow = true;
    const smap = opts.lowPower ? 1024 : 2048;
    this.sun.shadow.mapSize.set(smap, smap);
    const sc = this.sun.shadow.camera;
    sc.left = -17;
    sc.right = 17;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 1;
    sc.far = 60;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // three lamps (dark mode), each lighting the table from its own angle: left, top, right
    const lampDefs: { pos: [number, number, number]; tgt: [number, number, number]; color: string }[] = [
      { pos: [-14, 7.5, 7], tgt: [-1, 0.4, 0], color: "#FFC585" },
      { pos: [1.2, 13, 8], tgt: [0, 0, 1.2], color: "#FFB36B" },
      { pos: [14, 7.5, 7], tgt: [1, 0.4, 0], color: "#FF9D66" },
    ];
    const lmap = 1024;
    for (const d of lampDefs) {
      const l = new THREE.SpotLight(d.color, 4.4, 0, 0.78, 0.9, 0);
      l.position.set(d.pos[0], d.pos[1], d.pos[2]);
      l.target.position.set(d.tgt[0], d.tgt[1], d.tgt[2]);
      l.castShadow = true;
      l.shadow.mapSize.set(lmap, lmap);
      l.shadow.camera.near = 4;
      l.shadow.camera.far = 64;
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.03;
      l.visible = false;
      this.scene.add(l);
      this.scene.add(l.target);
      this.lamps.push(l);
    }
    this.layoutLamps();

    // world
    this.ground = buildGround();
    this.groundShadow = this.ground.material as THREE.Material;
    this.scene.add(this.ground);
    this.trayGroup = buildTray();
    this.scene.add(this.trayGroup);
    this.watch = buildStopwatch();
    this.scene.add(this.watch.group);
    this.steam = new Steam(this.scene);

    // chopsticks
    for (const side of [-1, 1] as const) {
      const c = buildChopstick(opts.band);
      this.scene.add(c.group);
      this.sticks.push({
        group: c.group,
        bandMat: c.bandMat,
        bodyMat: c.bodyMat,
        side,
        x: side * OPEN_GAP * 0.5,
        y: this.hand.y,
        z: 0,
        vy: 0,
        th: 0.9,
        w: 0,
        wasHeld: true,
        inW: false,
        px: 0,
        rip: 0,
      });
    }

    // effect pools: drops of sauce falling from a dipped sushi, and the little stains they leave
    const dropGeo = new THREE.SphereGeometry(0.066, 8, 6);
    for (let i = 0; i < 56; i++) {
      const mat = new THREE.MeshLambertMaterial({ color: "#4A3226" });
      const m = new THREE.Mesh(dropGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.drops.push({
        mesh: m,
        mat,
        state: 0,
        vx: 0,
        vy: 0,
        item: null,
        ox: 0,
        oz: 0,
        t: 0,
        hang: 0.3,
        base: 1,
        mini: false,
        paste: false,
        lastX: 0,
      });
    }
    const stainGeo = new THREE.CircleGeometry(0.5, 10);
    stainGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: "#4A3226", transparent: true, opacity: 0, depthWrite: false });
      const m = new THREE.Mesh(stainGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.stains.push({ mesh: m, mat, life: 0, size: 0.2, age: 0 });
    }
    for (let i = 0; i < 9; i++) {
      const m = buildRipple();
      this.scene.add(m);
      this.ripples.push({ mesh: m, life: 0, max: 1 });
    }

    // input
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("contextmenu", this.onContext);

    this.ro = new ResizeObserver(() => this.layoutView());
    this.ro.observe(container);
    this.layoutView();

    this.setDark(opts.dark);
    this.prepareLevel(1);
    this.phase = "menu";
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------ public API
  setBand(color: string) {
    this.sticks.forEach((s) => s.bandMat.color.set(color));
  }

  setLineTop(px: number) {
    this.lineTopPx = px;
    this.layoutView();
  }

  setMuted(m: boolean) {
    this.sfx.setMuted(m);
  }

  /** cozy lamp-lit restaurant look (steam on the food during level 1) */
  setDark(on: boolean) {
    this.dark = on;
    const bg = on ? INK : CREAM;
    this.renderer.setClearColor(bg, 1);
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = on ? new THREE.Fog(bg, 60, 120) : null;
    this.hemi.color.set(on ? "#4A3526" : "#FFFFFF");
    this.hemi.groundColor.set(on ? "#150F0B" : "#CDBFA6");
    this.hemi.intensity = on ? 0.55 : 1.9;
    this.sun.visible = !on;
    this.applyLamps();
    this.ground.material = on ? this.groundLit : this.groundShadow;
    for (const st of this.sticks) st.bodyMat.emissive.set(on ? "#5A4C40" : "#1B1A19");
  }

  /** where the three lamps stand: left / top / right at the table */
  private layoutLamps() {
    const defs = [
      { pos: [-14, 7.5, 7], tgt: [-1, 0.4, 0], color: "#FFC585", base: 4.0, angle: 0.78 },
      { pos: [1.2, 13, 8], tgt: [0, 0, 1.2], color: "#FFB36B", base: 4.4, angle: 0.78 },
      { pos: [14, 7.5, 7], tgt: [1, 0.4, 0], color: "#FF9D66", base: 4.0, angle: 0.78 },
    ];
    defs.forEach((d, i) => {
      const l = this.lamps[i];
      l.position.set(d.pos[0], d.pos[1], d.pos[2]);
      l.target.position.set(d.tgt[0], d.tgt[1], d.tgt[2]);
      l.target.updateMatrixWorld();
      l.color.set(d.color);
      l.angle = d.angle;
      this.lampBase[i] = d.base;
    });
  }

  /** the tray: wooden, or a slab of black stone */
  setTray(style: TrayStyle) {
    if (style === this.trayStyle) return;
    this.trayStyle = style;
    this.scene.remove(this.trayGroup);
    disposeTree(this.trayGroup);
    this.trayGroup = buildTray(style);
    this.scene.add(this.trayGroup);
  }

  /** which of the three lamps (left, top, right) are switched on */
  setLamps(on: boolean[]) {
    this.lampOn = [...on];
    this.applyLamps();
  }

  private applyLamps() {
    const n = this.lampOn.filter(Boolean).length;
    const k = n <= 1 ? 1 : n === 2 ? 0.8 : 0.66;
    this.lamps.forEach((l, i) => {
      l.visible = this.dark && !!this.lampOn[i];
      l.intensity = this.lampBase[i] * k;
    });
  }

  private worldMax() {
    return TRAY_MAX_X + 0.5;
  }

  /** "pain" = the timed challenge, "zen" = relaxed. `touch` = a phone (finger instead of the numpad). */
  setControl(c: Rules, touch: boolean) {
    const wasRelaxed = this.relaxed;
    const wasCraft = this.craft;
    this.control = c;
    this.relaxed = c === "zen" || c === "craftzen";
    this.craft = c === "craft" || c === "craftzen";
    // switching to the clock in the middle of a level: it starts from the full time of this level
    if (wasRelaxed && this.pain && this.phase === "playing") {
      this.timeLeft = levelSeconds(this.level);
      this.resetOrderTimer();
    }
    this.zen.touch = touch;
    this.pointerInput = this.relaxed || touch;
    this.zen.has = false;
    this.zen.ptr = -1;
    this.resetZenButtons();
    this.keys = { ...NO_KEYS };
    this.cb.onKeys({ ...this.keys });
    // in the menu the table shows what the chosen mode plays on
    if (wasCraft !== this.craft && this.phase === "menu") {
      this.prepareLevel(1);
      this.phase = "menu";
    }
  }

  private resetZenButtons() {
    const z = this.zen;
    z.down = z.held = z.latched = z.suppressUp = false;
  }

  zenGrabDown() {
    const z = this.zen;
    z.down = true;
    if (z.latched) {
      z.latched = false;
      z.held = false;
      z.suppressUp = true;
      return;
    }
    z.held = true;
    z.t0 = performance.now();
  }

  zenGrabUp() {
    const z = this.zen;
    if (!z.down) return;
    z.down = false;
    if (z.suppressUp) {
      z.suppressUp = false;
      return;
    }
    z.held = false;
    if (performance.now() - z.t0 < ZEN_TAP_MS) z.latched = true;
  }

  /** phone held upright: the scene lives in the top 2/3 of the screen */
  setPortrait(on: boolean) {
    this.portrait = on;
    this.camX = TRAY_CX;
    this.layoutView();
  }

  /** touch pad (phone): relative movement like a laptop trackpad, with a little acceleration */
  zenPad(dxPx: number, dyPx: number, dtMs: number) {
    if (this.paused || this.phase !== "playing") return;
    const z = this.zen;
    if (!z.has) {
      z.tx = this.hand.x;
      z.ty = this.hand.y;
      z.has = true;
    }
    const speed = (Math.hypot(dxPx, dyPx) / Math.max(8, dtMs)) * 1000; // px / s
    const gain = 1 + Math.min(2.2, speed / 1100);
    const upp = this.unitsPerPx * gain;
    z.tx = clamp(z.tx + dxPx * upp, this.hand.x - 5, this.hand.x + 5);
    z.ty = clamp(z.ty - (dyPx * upp) / Math.cos(this.camEl), this.hand.y - 4, this.hand.y + 4);
    z.tx = clamp(z.tx, HAND_MIN, HAND_MAX);
    z.ty = clamp(z.ty, 0.3, this.lineY + 1.0);
  }

  /** a tiny overview of the table for the phone UI (the camera scrolls, so show where we are) */
  getMiniMap() {
    return {
      camX: this.camX,
      viewW: this.viewW,
      handX: this.hand.x,
      xmin: TRAY_MIN_X - 0.4,
      xmax: this.worldMax(),
      tray: [TRAY_MIN_X, TRAY_MAX_X] as [number, number],
      bowls: layout.bowls.map((b) => ({ x: b.x, r: b.outer })),
      items: this.items.filter((i) => i.state !== "gone").map((i) => ({ x: i.x, len: i.len, held: i.state === "held" })),
    };
  }

  /** the order marker (pain mode): the sushi to pick, its timer and the sauces to dip it in */
  getOrder(): OrderInfo | null {
    if (this.relaxed || this.phase !== "playing") return null;
    const c = this.current();
    if (!c || c.state === "gone" || c.birth < 1) return null;
    const p = this.toScreen(c.x, c.y + c.h + 0.35, c.z);
    return {
      id: c.id,
      sx: p.x,
      sy: p.y,
      frac: clamp(this.orderT / this.orderMax, 0, 1),
      sauces: c.sauces,
      done: c.dipped,
      spoiled: c.spoiled,
      wait: this.spawnDelay > 0,
      timer: this.spawned < this.total,
    };
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.keys = { ...NO_KEYS };
      this.cb.onKeys({ ...this.keys });
      this.resetZenButtons();
    }
  }

  setPhaseMenu() {
    this.phase = "menu";
  }

  /** show the table behind the menu */
  showMenu() {
    this.prepareLevel(1);
    this.phase = "menu";
    (window as unknown as { __omakase?: GameEngine }).__omakase = this;
  }

  prepareLevel(level: number) {
    this.level = level;
    if (this.craft) {
      const colors: Record<string, string> = {};
      for (const t of CRAFT_TOPPINGS[level - 1]) colors[t] = TOP_COLOR[t];
      configureCraftLayout(level, colors);
    } else configureLayout();

    // bowls
    for (const g of this.bowlGroups) {
      this.scene.remove(g);
      disposeTree(g);
    }
    this.bowlGroups = [];
    this.bowlMap.clear();
    this.shake = {};
    for (const b of layout.bowls) {
      // craft: flat plates and the black stone stand on the counter (y = 0)
      const built = b.kind === "plate" ? buildPlate(b) : b.kind === "stone" ? buildStone(b) : buildBowl(b);
      this.scene.add(built.group);
      this.bowlGroups.push(built.group);
      this.bowlMap.set(b.id, built.group);
    }

    // craft: the serving tray stands further back; between it and the stopwatch is the counter with the containers
    if (this.craftExtras) {
      this.scene.remove(this.craftExtras);
      disposeTree(this.craftExtras);
      this.craftExtras = null;
    }
    this.trayGroup.position.z = this.craft ? CRAFT_TRAY_Z : 0;
    this.slotsX = [];
    this.slotBusy = [];
    if (this.craft) this.buildCraftExtras(level);

    // sushi
    for (const it of this.items) {
      this.scene.remove(it.group);
      disposeTree(it.group);
    }
    this.items = [];
    for (const q of this.drops) {
      q.state = 0;
      q.item = null;
      q.mesh.visible = false;
    }
    for (const st of this.stains) {
      st.life = 0;
      st.mesh.visible = false;
    }
    this.stack = [];
    this.carried = null;
    this.curBlock = null;
    this.stat = { base: 0, saucePts: 0, spoiled: 0, expired: 0 };

    this.hand = { x: 0, y: 3.4, vx: 0, vy: 0, tx: 0, ty: 0 };
    this.gap = OPEN_GAP;
    for (const st of this.sticks) {
      st.x = st.side * OPEN_GAP * 0.5;
      st.y = this.hand.y;
      st.z = 0;
      st.vy = 0;
      st.w = 0;
      st.th = this.heldPitch();
      st.wasHeld = true;
    }
    this.armed = false;
    this.timeLeft = levelSeconds(level);
    this.craftOrders = [];
    this.craftSpawned = 0;
    this.craftServed = 0;
    this.craftMissed = 0;
    this.craftNext = 1.2;
    this.refillT = [];
    this.delivered = 0;
    this.points = 0;
    this.finishing = 0;
    this.finishReason = "time";
    this.spawnDelay = 0;
    this.tapped = false;
    this.total = LEVEL_TOTAL[level - 1];
    this.spawned = 0;
    this.resetZenButtons();
    this.clap.t = -1;
    this.zen.has = false;
    if (this.portrait) {
      this.camX = TRAY_CX;
      this.layoutView();
    }

    if (this.craft) this.startCraft();
    else {
      this.spawnSushi(true);
      this.resetOrderTimer();
    }

    this.phase = "ready";
    this.cb.onArmed(false);
    this.cb.onScore(0, 0);
    this.cb.onQueue(this.total - this.spawned, this.total);
    this.updateWatch(0);
  }

  begin() {
    this.resetZenButtons();
    this.phase = "playing";
    // craft: the guests start to order right away (there is no clock waiting for the first move)
    if (this.craft && !this.armed) {
      this.armed = true;
      this.cb.onArmed(true);
    }
    this.sfx.start();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("contextmenu", this.onContext);
    this.ro.disconnect();
    this.steam.dispose();
    this.sfx.stopMusic();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------ orders & the pillar
  /** the sushi the game wants next: the one in the chopsticks, else the top of the pillar */
  private current(): Item | null {
    return this.carried ?? this.stack[this.stack.length - 1] ?? this.items.find((i) => i.state === "rest") ?? null;
  }

  private rollSauces(): SauceId[] {
    if (!this.pain) return [];
    const plan = PLAN[this.level - 1];
    const n = plan.minS + Math.floor(Math.random() * (plan.maxS - plan.minS + 1));
    const ids = [...SAUCE_IDS];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids.slice(0, n);
  }

  private resetOrderTimer() {
    const c = this.current();
    const n = c ? Math.max(1, c.sauces.length) : 1;
    this.orderMax = PLAN[this.level - 1].sec + (n - 1) * SAUCE_EXTRA_SEC;
    this.orderT = this.orderMax;
  }

  private spawnSushi(instant = false) {
    // a sushi that was dropped right where the plate is joins the pillar
    for (const s of this.items) {
      if (s.state === "rest" && Math.abs(s.x - PLATE_X) < s.len && s.y < TRAY_TOP + 0.05) {
        s.state = "stack";
        s.birth = 1;
        this.stack.push(s);
      }
    }
    const kind = pickSushiKind(this.level, this.lastKind, instant);
    this.lastKind = kind;
    const b = buildSushi(kind);
    this.scene.add(b.group);
    const it: Item = {
      id: this.nextId++,
      group: b.group,
      mainMat: b.riceMat,
      topMat: b.topMat,
      riceBase: b.riceBase,
      topBase: b.topBase,
      wasabiDab: b.wasabiDab,
      umeDab: b.umeDab,
      len: SUSHI_LEN,
      h: SUSHI_H,
      x: PLATE_X,
      y: TRAY_TOP + this.stack.length * SUSHI_H,
      z: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      state: "stack",
      birth: instant ? 1 : 0,
      off: GRIP_OFF,
      gripOff: Math.min(GRIP_OFF, SUSHI_H * 0.62),
      sauces: this.rollSauces(),
      dipped: {},
      dipT: {},
      inB: {},
      soy: 0,
      spoiled: false,
      goneT: 0,
      kind,
      part: "sushi",
      fin: null,
      fins: [],
      home: -1,
      yaw: 0,
      yawT: 0,
      slot: -1,
      from: { x: 0, y: 0 },
      hold: 0,
      drip: null,
    };
    this.stack.push(it);
    this.items.push(it);
    this.spawned += 1;
    this.cb.onQueue(Math.max(0, this.total - this.spawned), this.total);
    if (!instant) this.sfx.land("sushi", "tray", 3);
  }

  /** the timer ran out: another sushi lands on top of the pillar */
  private expire() {
    this.stat.expired += 1;
    this.sfx.warn();
    if (this.spawned >= this.total) {
      this.orderT = this.orderMax;
      return;
    }
    this.spawnSushi();
    this.resetOrderTimer();
    if (this.stack.length >= PILLAR_MAX) this.topple();
  }

  private topple() {
    this.finishReason = "toppled";
    this.finishing = 1.7;
    for (const s of this.stack) {
      s.state = "fall";
      s.vx = (Math.random() - 0.35) * 4.5;
      s.vy = 1.5 + Math.random() * 2.5;
    }
    this.stack = [];
    this.sfx.land("sushi", "table", 9);
  }

  private pillarTop() {
    return this.stack.length ? TRAY_TOP + this.stack.length * SUSHI_H : 0;
  }

  private sauceDone(s: Item) {
    return s.sauces.every((id) => s.dipped[id]);
  }

  // ------------------------------------------------------------ craft mode: the counter and the serving tray
  private buildCraftExtras(level: number) {
    const g = new THREE.Group();
    // the counter: a plain board under the plates
    const board = box(18.8, 0.3, 5.4, lambert("#B88A56"), TRAY_CX, -0.15, 0.3);
    board.castShadow = false;
    g.add(board);
    // the places for the finished sushi on the tray: a small white dot each
    this.slotsX = craftSlots(level);
    this.slotBusy = this.slotsX.map(() => null);
    const dotGeo = new THREE.CircleGeometry(0.13, 16);
    dotGeo.rotateX(-Math.PI / 2);
    for (const x of this.slotsX) {
      const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: "#FFFFFF" }));
      dot.position.set(x, TRAY_TOP + 0.014, CRAFT_TRAY_Z);
      g.add(dot);
    }
    this.scene.add(g);
    this.craftExtras = g;
  }

  /** turn the sushi that is held a little (diagonal), or back straight */
  rotateHeld() {
    const s = this.carried;
    if (!this.craft || !s) return;
    s.yawT = s.yawT === 0 ? 0.62 : s.yawT > 0 ? -0.62 : 0;
    this.sfx.grip("sushi");
  }

  /**
   * The height at which the sticks (they always work in front, at z = 0) hold something so that it looks as if it
   * were right above the tray at the back: lifting by this much looks like moving back by the tray's distance.
   */
  private trayBandY() {
    return TRAY_TOP + -CRAFT_TRAY_Z * Math.tan(this.camEl);
  }

  /** a finished sushi let go over one of the places of the tray goes there; returns false if it was not over one */
  private tryPlace(s: Item): boolean {
    const band = this.trayBandY();
    if (s.y < band - 1.2 || s.y > band + 2.0) return false;
    let best = -1;
    let bd = 1.3;
    this.slotsX.forEach((x, i) => {
      const d = Math.abs(s.x - x);
      if (!this.slotBusy[i] && d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) return false;
    s.state = "place";
    s.slot = best;
    this.slotBusy[best] = s;
    s.from = { x: s.x, y: s.y };
    s.goneT = 0;
    s.hold = 0;
    s.birth = 0;
    return true;
  }

  private placeItem(s: Item, dt: number) {
    const k = Math.min(1, (s.goneT += dt) / 0.3);
    const e = 1 - Math.pow(1 - k, 3);
    const tx = this.slotsX[s.slot];
    s.x = s.from.x + (tx - s.from.x) * e;
    s.y = s.from.y + (TRAY_TOP - s.from.y) * e;
    s.z = CRAFT_TRAY_Z * e;
    s.tilt += (0 - s.tilt) * damp(dt, 10);
    if (k >= 1 && s.birth === 0) {
      s.birth = 1;
      this.sfx.land("sushi", "tray", 4);
      this.servePlaced(s);
    }
    if (s.birth === 1) {
      s.hold += dt;
      // after a moment the guest takes it
      if (s.hold > 1.5) {
        this.slotBusy[s.slot] = null;
        s.state = "gone";
        s.goneT = 0;
      }
    }
  }

  // ------------------------------------------------------------ craft mode
  /** the containers get their first ingredients */
  private startCraft() {
    layout.bowls.forEach((_, i) => {
      this.addIngredient(i, true);
      this.refillT[i] = 0;
    });
  }

  /** a new rice pad / slice of fish / finishing lies on plate i */
  private addIngredient(i: number, instant = false) {
    const b = layout.bowls[i];
    if (!b || b.kind === "stone") return;
    const isFin = b.id in FINISH_INFO;
    const part: Item["part"] = b.id === "rice" ? "rice" : isFin ? "fin" : "top";
    let it: Item;
    if (part === "fin") {
      const built = buildFinishItem(b.id as FinishId);
      this.scene.add(built.group);
      // a small piece: a taller grip window than it looks, so it is easy to pick up
      it = this.newItem(built, "maguro", "fin", b.x, b.floor, 0.64, 0.34);
      it.fin = b.id as FinishId;
    } else {
      const kind = (part === "rice" ? "maguro" : b.id) as SushiKind;
      const built = buildIngredient(part, kind);
      this.scene.add(built.group);
      // a slice is thin: its grip window is made taller than it looks
      const h = part === "rice" ? RICE_H : TOP_H + 0.14;
      it = this.newItem(built, kind, part, b.x, b.floor, part === "rice" ? SUSHI_LEN : SUSHI_LEN + 0.1, h);
    }
    it.home = i;
    it.state = "rest";
    it.birth = instant ? 1 : 0;
    this.items.push(it);
    if (!instant) this.sfx.land("sushi", "tray", 2);
  }

  /** a finishing is put on a sushi: it becomes one of its layers */
  private addFinishing(sushi: Item, fin: Item) {
    const f = fin.fin!;
    sushi.fins.push(f);
    // the pieces on top are placed side by side
    const n = sushi.fins.length;
    const deco = buildFinishing(f, 1.35);
    deco.userData.deco = true;
    deco.position.set(n === 1 ? 0 : 0.22, SUSHI_H - 0.01, 0.02);
    sushi.group.add(deco);
    if (n === 2) {
      sushi.group.children.filter((c) => c.userData.deco && c !== deco).forEach((c) => (c.position.x = -0.22));
    }
    if (this.carried === fin) this.carried = null;
    fin.state = "gone";
    fin.goneT = 1;
    fin.group.visible = false;
    this.sfx.land("sushi", "tray", 3);
    this.sfx.bonus("wasabi");
    this.popup("+ " + FINISH_INFO[f].name.toUpperCase(), sushi.x, sushi.y + 1.6, "bonus");
  }

  private newItem(
    b: Pick<ReturnType<typeof buildSushi>, "group" | "riceMat" | "topMat" | "riceBase" | "topBase"> & {
      wasabiDab: THREE.Mesh;
      umeDab: THREE.Mesh;
    },
    kind: SushiKind,
    part: Item["part"],
    x: number,
    y: number,
    len: number,
    h: number
  ): Item {
    return {
      id: this.nextId++,
      group: b.group,
      mainMat: b.riceMat,
      topMat: b.topMat,
      riceBase: b.riceBase,
      topBase: b.topBase,
      wasabiDab: b.wasabiDab,
      umeDab: b.umeDab,
      len,
      h,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      state: "rest",
      birth: 1,
      off: GRIP_OFF,
      gripOff: Math.min(GRIP_OFF, h * 0.62),
      sauces: [],
      dipped: {},
      dipT: {},
      inB: {},
      soy: 0,
      spoiled: false,
      goneT: 0,
      kind,
      part,
      fin: null,
      fins: [],
      home: -1,
      yaw: 0,
      yawT: 0,
      slot: -1,
      from: { x: 0, y: 0 },
      hold: 0,
      drip: null,
    };
  }

  /** a slice of fish was put on a pad of rice: they become one nigiri */
  private fuse(rice: Item, top: Item) {
    const built = buildSushi(top.kind);
    this.scene.add(built.group);
    const it = this.newItem(built, top.kind, "sushi", rice.x, rice.y, SUSHI_LEN, SUSHI_H);
    it.state = "rest";
    it.z = rice.z;
    this.items.push(it);
    for (const p of [rice, top]) {
      if (this.carried === p) this.carried = null;
      p.state = "gone";
      p.goneT = 1;
      p.group.visible = false;
    }
    this.sfx.land("sushi", "tray", 4);
    this.sfx.bonus("soy");
    this.popup("MADE!", it.x, it.y + 1.6, "bonus");
  }

  private updateCraft(dt: number) {
    const c = this.level - 1;
    // the orders wait, and run out of time
    for (const o of [...this.craftOrders]) {
      if (!this.relaxed) o.t -= dt;
      if (o.t <= 0) {
        this.craftOrders.splice(this.craftOrders.indexOf(o), 1);
        this.craftMissed += 1;
        this.sfx.warn();
        this.popup("MISSED", this.hand.x, this.lineY - 1.4, "bad");
        this.cb.onScore(this.points, this.craftServed);
        this.craftNext = Math.min(this.craftNext, 1.6);
      }
    }
    // new orders: each takes a free place of the tray (there are as many places as guests can wait)
    if (this.craftSpawned < this.total) {
      const free = this.slotsX.findIndex((_, i) => !this.craftOrders.some((o) => o.slot === i) && !this.slotBusy[i]);
      if (free >= 0) {
        this.craftNext -= dt;
        if (this.craftNext <= 0) {
          const tops = CRAFT_TOPPINGS[this.level - 1];
          const kind = tops[Math.floor(Math.random() * tops.length)] as SushiKind;
          // a topping on top: more layers at the higher levels
          const avail = [...CRAFT_FINISHES[c]];
          const maxFins = CRAFT_MAX_FINS[c];
          const fins: FinishId[] = [];
          const wants = [0, 0.55, 0.6, 0.7, 0.8][c];
          if (maxFins > 0 && Math.random() < wants) {
            const n = maxFins > 1 && Math.random() < 0.45 ? 2 : 1;
            for (let k = 0; k < n && avail.length; k++) fins.push(avail.splice(Math.floor(Math.random() * avail.length), 1)[0]);
          }
          const max = CRAFT_SECONDS[c] + CRAFT_FIN_SECONDS * fins.length;
          this.craftOrders.push({ id: this.craftId++, kind, fins, slot: free, t: max, max });
          this.craftSpawned += 1;
          this.craftNext = 1.4 + Math.random() * 1.8;
          this.sfx.land("sushi", "tray", 1);
        }
      }
    }
    // the containers never run empty
    layout.bowls.forEach((b, i) => {
      if (b.kind === "stone") return;
      const there = this.items.some(
        (q) =>
          q.state !== "gone" &&
          q.state !== "held" &&
          q.state !== "fall" &&
          q.state !== "place" &&
          Math.abs(q.x - b.x) < b.inner * 0.9 &&
          q.y < b.rim
      );
      const near = this.items.some((q) => q.state === "held" && Math.abs(q.x - b.x) < b.inner);
      if (there || near) this.refillT[i] = 0;
      else {
        this.refillT[i] = (this.refillT[i] ?? 0) + dt;
        if (this.refillT[i] > 0.7) {
          this.refillT[i] = 0;
          this.addIngredient(i);
        }
      }
    });
    // a tidy tray: too many loose pieces and the oldest one goes
    const loose = this.items.filter((q) => q.state === "rest" && q.part !== "sushi" && q.home >= 0);
    const stone = layout.bowls.find((q) => q.kind === "stone");
    const away = loose.filter(
      (q) => Math.abs(q.x - layout.bowls[q.home]?.x) > 1.6 && !(stone && Math.abs(q.x - stone.x) < stone.inner)
    );
    if (away.length > 7) {
      const old = away[0];
      old.state = "gone";
      old.goneT = 0;
    }
    // done when every order was served or missed
    if (this.craftServed + this.craftMissed >= this.total && this.finishing <= 0) {
      this.finishReason = "clear";
      this.finishing = 1.0;
    }
  }

  /** a finished sushi was put on a place of the tray: the guest who waits there gets it */
  private servePlaced(s: Item) {
    const hy = this.trayBandY() + 1.0;
    const o = this.craftOrders.find((q) => q.slot === s.slot);
    if (!o) {
      this.sfx.warn();
      this.popup("NO ORDER", s.x, hy, "bad");
      return;
    }
    const same = o.kind === s.kind && o.fins.length === s.fins.length && o.fins.every((f) => s.fins.includes(f));
    if (!same) {
      // not what the guest wanted: the order stays, and the sushi is taken away
      this.sfx.warn();
      this.popup("NOT THIS ONE", s.x, hy, "bad");
      return;
    }
    this.craftOrders.splice(this.craftOrders.indexOf(o), 1);
    const left = o.t / o.max;
    // love and joy: the faster, the more (in zen there is no clock: always two)
    const hearts = this.relaxed ? 2 : left > 0.66 ? 3 : left > 0.33 ? 2 : 1;
    this.points += hearts;
    this.craftServed += 1;
    this.delivered = this.craftServed;
    this.stat.base += 1;
    this.stat.saucePts += hearts - 1;
    this.sfx.deliver();
    this.popup("♥".repeat(hearts), s.x, hy, "pts");
    this.cb.onScore(this.points, this.craftServed);
    this.craftNext = Math.min(this.craftNext, 1.2);
  }

  /** for tests: what lies on the counter and the tray */
  debugItems() {
    return this.items
      .filter((i) => i.state !== "gone")
      .map((i) => ({ part: i.part, kind: i.kind, state: i.state, x: +i.x.toFixed(2), y: +i.y.toFixed(2), z: +i.z.toFixed(2), yaw: +i.yaw.toFixed(2) }));
  }

  /** the orders and the hearts, for the tickets on the screen */
  getCraft(): CraftInfo | null {
    if (!this.craft) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3();
    const px = (x: number, y: number, z: number) => {
      v.set(x, y, z).project(this.camera);
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    // the back edge of the tray (a little above its rim), where the cards stand
    const back = px(TRAY_CX, TRAY_TOP + 0.6, CRAFT_TRAY_Z - TRAY_HALF_D);
    return {
      orders: this.craftOrders.map((o) => ({
        id: o.id,
        kind: o.kind,
        fins: o.fins,
        sx: px(this.slotsX[o.slot] ?? TRAY_CX, TRAY_TOP, CRAFT_TRAY_Z).x,
        frac: Math.max(0, o.t / o.max),
      })),
      hearts: this.points,
      served: this.craftServed,
      total: this.total,
      timed: !this.relaxed,
      viewW: r.width,
      trayTopY: back.y,
    };
  }

  // ------------------------------------------------------------ input
  private emitKeys() {
    this.cb.onKeys({ ...this.keys });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    // craft: the space bar turns the sushi that is held (in every kind of control)
    if (e.code === "Space" && this.craft) {
      e.preventDefault();
      if (!e.repeat && !this.paused && this.phase === "playing") this.rotateHeld();
      return;
    }
    if (this.pointerInput) return;
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    if (this.paused) return;
    if (!this.keys[k]) {
      this.keys[k] = true;
      this.emitKeys();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (this.pointerInput) return;
    const k = KEYMAP[e.code];
    if (!k) return;
    e.preventDefault();
    if (this.keys[k]) {
      this.keys[k] = false;
      this.emitKeys();
    }
  };

  private onBlur = () => {
    this.keys = { ...NO_KEYS };
    this.emitKeys();
    this.resetZenButtons();
  };

  // ---- mouse ("zen" on a PC); phones use the pad in the control zone
  private uiTarget(e: Event) {
    const t = e.target as HTMLElement | null;
    return (
      !!t &&
      typeof t.closest === "function" &&
      !!t.closest("button, a, input, select, textarea, [role='radio'], [role='dialog'], [data-ui]")
    );
  }

  private pointerToWorld(cx: number, cy: number) {
    const rect = this.container.getBoundingClientRect();
    const nx = ((cx - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -((cy - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera);
    const o = this.camera.position;
    const d = v.sub(o).normalize();
    const t = -o.z / d.z;
    return { x: o.x + d.x * t, y: o.y + d.y * t };
  }

  private setZenTarget(cx: number, cy: number) {
    const p = this.pointerToWorld(cx, cy);
    const z = this.zen;
    z.tx = clamp(p.x, HAND_MIN, HAND_MAX);
    z.ty = clamp(p.y, 0.3, this.lineY + 1.0);
    z.has = true;
  }

  /**
   * The right button (zen): the chopstick clap, or (craft) turning the sushi that is held. A "mousedown" is used
   * because a right press while the left button is held (the grip) sends no pointer event of its own.
   */
  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 2 || this.uiTarget(e) || !this.mouseActive()) return;
    if (this.craft) this.rotateHeld();
    else this.startClap();
  };

  private mouseActive() {
    return this.pointerInput && !this.zen.touch && !this.paused && this.phase === "playing";
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      const id = this.keyAt(e);
      const over = id !== null;
      if (over !== this.hoverKey) {
        this.hoverKey = over;
        this.renderer.domElement.style.cursor = over ? "pointer" : "";
      }
      if (id !== this.hoverId) {
        this.hoverId = id;
        if (!id) this.cb.onWatchHover(null);
        else {
          // where the key is on the screen, for its label
          const p = new THREE.Vector3();
          this.watch.capOf(id).getWorldPosition(p);
          p.project(this.camera);
          const r = this.renderer.domElement.getBoundingClientRect();
          this.cb.onWatchHover({ id, x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height });
        }
      }
    }
    if (!this.mouseActive() || e.pointerType !== "mouse" || this.uiTarget(e)) return;
    this.setZenTarget(e.clientX, e.clientY);
  };

  private onPointerDown = (e: PointerEvent) => {
    // a press on a key of the stopwatch (mouse or finger)
    if (e.button === 0) {
      const key = this.keyAt(e);
      if (key) {
        this.sfx.key(true);
        if (key === "settings") this.settingsT = 0.22;
        this.cb.onWatchKey(key);
        return;
      }
    }
    if (!this.mouseActive() || e.pointerType !== "mouse" || this.uiTarget(e)) return;
    this.setZenTarget(e.clientX, e.clientY);
    if (e.button === 0) this.zenGrabDown();

  };

  /** zen mode, right click: the chopsticks snap together 3 times, quickly (just for fun) */
  private startClap() {
    if (!this.relaxed || this.craft || this.zen.touch || this.paused || this.phase !== "playing") return;
    if (this.clap.t >= 0 || this.carried || this.zen.held || this.zen.latched) return;
    this.clap.t = 0;
    this.clap.snaps = 0;
  }

  private onPointerUp = (e: PointerEvent) => {
    if (this.zen.touch || e.pointerType !== "mouse") return;
    if (e.button === 0) this.zenGrabUp();
  };

  private onContext = (e: Event) => {
    if (this.pointerInput) e.preventDefault();
  };

  // ------------------------------------------------------------ view
  private layoutView() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    const fov = 24;
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    let dist: number;
    let el: number;
    let targetY: number;
    if (this.portrait) {
      // a phone held upright: a window ~10 units wide onto the table
      const wantW = 10.4;
      const wantH = 14.2;
      dist = Math.max(wantW / 2 / aspect / tan, wantH / 2 / tan);
      el = THREE.MathUtils.degToRad(30);
      targetY = 1.6;
    } else {
      const visH = 13.4;
      const visW = 22.4;
      dist = Math.max(visH / 2 / tan, visW / 2 / aspect / tan);
      el = THREE.MathUtils.degToRad(27);
      targetY = 1.5;
      this.camX = TRAY_CX;
    }
    this.camDist = dist;
    this.camEl = el;
    this.camTargetY = targetY;
    this.viewW = 2 * dist * tan * aspect;
    // the stopwatch stands in front of the tray, so it looks bigger: fit it into the view with that in mind
    const nearK = (dist - STOPWATCH_Z * Math.cos(el)) / dist;
    this.watch.group.scale.setScalar(Math.min(1, (this.viewW * 0.97 * nearK) / WATCH_W));
    this.unitsPerPx = this.viewW / w;
    this.camera.fov = fov;
    this.camera.aspect = aspect;
    this.placeCamera();
    this.camera.updateProjectionMatrix();
    this.lineY = this.computeLineY(h);
  }

  private placeCamera() {
    this.camera.position.set(
      this.camX,
      this.camTargetY + this.camDist * Math.sin(this.camEl),
      this.camDist * Math.cos(this.camEl)
    );
    this.camera.lookAt(this.camX, this.camTargetY, 0);
    this.camera.updateMatrixWorld(true);
  }

  /** on a phone the camera only scrolls when the hand gets close to the edge of the screen */
  private updateCamera(dt: number) {
    if (!this.portrait) return;
    const half = this.viewW / 2;
    const wMin = TRAY_MIN_X - 0.4 + half;
    const wMax = this.worldMax() - half;
    let target = TRAY_CX;
    if (this.phase !== "menu") {
      const dz = 0.24 * this.viewW;
      const off = this.hand.x - this.camX;
      target = off > dz ? this.hand.x - dz : off < -dz ? this.hand.x + dz : this.camX;
    }
    target = clamp(target, Math.min(wMin, wMax), Math.max(wMin, wMax));
    const d = target - this.camX;
    if (Math.abs(d) > 1e-4) {
      this.camX += d * damp(dt, 4.5);
      this.placeCamera();
    }
  }

  private computeLineY(h: number) {
    const ndcY = 1 - (2 * this.lineTopPx) / h;
    const v = new THREE.Vector3(0, ndcY, 0.5).unproject(this.camera);
    const o = this.camera.position;
    const d = v.sub(o).normalize();
    const t = -o.z / d.z;
    return o.y + d.y * t;
  }

  private toScreen(x: number, y: number, z = 0) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.container.clientWidth,
      y: (-v.y * 0.5 + 0.5) * this.container.clientHeight,
    };
  }

  private popup(text: string, x: number, y: number, kind: Popup["kind"]) {
    const p = this.toScreen(x, y);
    this.cb.onPopup({ id: ++this.popupId, text, x: p.x, y: p.y, kind });
  }

  // ------------------------------------------------------------ loop
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = (now - this.last) / 1000;
    const dt = Math.min(0.05, Math.max(0.0001, raw));
    this.last = now;
    this.adapt(raw);
    if (!this.paused) {
      this.t += dt;
      const n = Math.max(1, Math.ceil(dt / (1 / 90)));
      for (let i = 0; i < n; i++) this.step(dt / n);
      this.updateEffects(dt);
      this.updateWatch(dt);
      this.updateCamera(dt);
    }
    this.renderer.render(this.scene, this.camera);
  };

  /** if the frames are slow, draw fewer pixels: the game keeps its speed on weak devices */
  private adapt(raw: number) {
    if (!this.adaptive || this.paused || document.hidden || raw > 0.5 || raw <= 0) return;
    const p = this.perf;
    p.acc += raw;
    p.n += 1;
    if (p.n < 70) return;
    const avg = p.acc / p.n;
    p.acc = 0;
    p.n = 0;
    if (avg > 0.027 && this.pr > 0.75) {
      p.fast = 0;
      if (++p.slow >= 2) {
        p.slow = 0;
        this.setScale(Math.max(0.75, this.pr - 0.25));
      }
    } else if (avg < 0.0135 && this.pr < this.prMax) {
      p.slow = 0;
      if (++p.fast >= 6) {
        p.fast = 0;
        this.setScale(Math.min(this.prMax, this.pr + 0.25));
      }
    } else {
      p.slow = 0;
      p.fast = 0;
    }
  }

  private setScale(pr: number) {
    this.pr = pr;
    this.renderer.setPixelRatio(pr);
    this.layoutView();
  }

  private updateWatch(dt: number) {
    const playing = this.phase === "playing";
    const clockOn = this.pain;
    const colon = clockOn && playing ? Math.floor(this.t * 2) % 2 === 0 : true;
    const low = clockOn && playing && this.timeLeft <= 5;
    const digits = !low || Math.floor(this.t * 3) % 2 === 0;
    // the keys that stand pushed in: zen (while it is on), and consume or craft (the kind of the level)
    const zen = this.relaxed;
    const consume = !this.craft;
    const craft = this.craft;
    const muted = this.musicMuted;
    const kd = this.keyDown;
    if (zen !== kd.zen) this.sfx.key(zen);
    if (consume !== kd.consume && consume) this.sfx.key(true);
    if (craft !== kd.craft && craft) this.sfx.key(true);
    this.keyDown = { zen, consume, craft, muted };
    if (this.settingsT > 0) this.settingsT -= dt;
    // on a phone the stopwatch follows the camera, so that it is always fully in view
    this.watch.group.position.x = this.portrait ? this.camX : TRAY_CX;
    this.watch.update(dt, {
      seconds: this.timeLeft,
      colonOn: colon,
      digitsOn: digits,
      clockOn,
      eaten: this.delivered,
      total: this.total,
      zen,
      consume,
      craft,
      muted,
      settings: this.settingsT > 0,
    });
  }

  /** is the pointer on one of the stopwatch keys? */
  private keyAt(e: PointerEvent): WatchKeyId | null {
    if (e.target !== this.renderer.domElement) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.intersectObjects(this.watch.buttons, false)[0];
    const id = (hit?.object.userData.btn as WatchKeyId | undefined) ?? null;
    // the mode keys do not work while the game is paused
    if ((id === "zen" || id === "consume" || id === "craft") && this.paused) return null;
    return id;
  }

  /** the MUSIC key stands pushed in while the music is muted */
  setMusicKey(on: boolean) {
    this.musicMuted = !on;
  }

  // ------------------------------------------------------------ simulation
  private heldPitch() {
    const dx = 0.25 - this.gap / 2;
    return Math.atan2(4.1, Math.hypot(dx, 3.1));
  }

  private hitSurface(f: number): HitSurface {
    return surfaceKind(f) === "table" ? "table" : "tray";
  }

  private step(dt: number) {
    const ptr = this.pointerInput;
    if (ptr) {
      const zk = this.zenKeys;
      const grab = this.zen.held || this.zen.latched;
      if (zk.catch !== grab) {
        zk.catch = grab;
        this.cb.onKeys({ ...zk });
      }
    }
    const k = ptr ? this.zenKeys : this.keys;
    const playing = this.phase === "playing";
    const h = this.hand;

    if (playing && !this.armed && (k.l || k.r)) {
      this.armed = true;
      this.cb.onArmed(true);
    }
    const live = playing && this.armed;
    const heldL = live ? k.l : true;
    const heldR = live ? k.r : true;
    const bothHeld = heldL && heldR;

    // ---- the clock (pain) and the order timer
    if (live && this.finishing <= 0) {
      if (this.craft) this.updateCraft(dt);
      if (this.pain) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.endLevel("time");
        } else if (this.spawnDelay <= 0 && this.spawned < this.total && (this.current()?.birth ?? 0) >= 1) {
          this.orderT -= dt;
          if (this.orderT <= 0) this.expire();
        }
      }
      if (this.spawnDelay > 0) {
        this.spawnDelay -= dt;
        if (this.spawnDelay <= 0 && this.spawned < this.total) {
          this.spawnSushi();
          this.resetOrderTimer();
        }
      }
    }

    // ---- hand movement
    const carried = this.carried;
    // pain: a sushi that still needs a sauce cannot cross the delivery line
    const blocked = !!carried && !this.craft && this.pain && !carried.spoiled && !this.sauceDone(carried);
    if (this.phase === "playing") {
      if (ptr) {
        // the hand glides to the mouse / finger
        const z = this.zen;
        if (z.has) {
          const maxV = z.touch ? 10 : 12;
          const kf = z.touch ? 14 : 11;
          const tvx = clamp((z.tx - h.x) * kf, -maxV, maxV);
          const tvy = clamp((z.ty - h.y) * kf, -maxV, maxV);
          h.vx += (tvx - h.vx) * damp(dt, 20);
          h.vy += (tvy - h.vy) * damp(dt, 20);
        } else {
          h.vx *= Math.exp(-8 * dt);
          h.vy *= Math.exp(-8 * dt);
        }
      } else {
        const ax = (k.right ? 1 : 0) - (k.left ? 1 : 0);
        const ay = (k.up ? 1 : 0) - (k.down ? 1 : 0);
        h.tx = ax !== 0 ? Math.min(1, h.tx + dt / 0.7) : 0;
        h.ty = ay !== 0 ? Math.min(1, h.ty + dt / 0.7) : 0;
        const tvx = ax * (2.0 + 5.4 * h.tx);
        const tvy = ay * (1.9 + 5.0 * h.ty);
        h.vx += (tvx - h.vx) * damp(dt, 15);
        h.vy += (tvy - h.vy) * damp(dt, 15);
      }
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (h.x < HAND_MIN || h.x > HAND_MAX) {
        h.x = clamp(h.x, HAND_MIN, HAND_MAX);
        h.vx = 0;
      }
      const maxY = this.craft ? 9 : blocked ? this.lineY - carried!.h + carried!.gripOff - 0.08 : this.lineY + 1.0;
      if (h.y < 0.3 || h.y > maxY) {
        if (blocked && h.y > maxY && this.t - this.lastBlockedPopup > 1.5) {
          this.lastBlockedPopup = this.t;
          this.popup(this.craft ? "NOT SUSHI YET" : "DIP FIRST", h.x, maxY + 1.1, "bad");
        }
        h.y = clamp(h.y, 0.3, maxY);
        h.vy = 0;
      }
    } else {
      h.vx *= Math.exp(-8 * dt);
      h.vy *= Math.exp(-8 * dt);
    }

    const L = this.sticks[0];
    const R = this.sticks[1];
    const bobY = live ? 0 : Math.sin(this.t * 1.8) * 0.12;
    const bobX = live ? 0 : Math.sin(this.t * 0.9) * 0.1;
    const hx = h.x + bobX;
    const hs = this.carried;
    const clapping = this.clap.t >= 0;
    const closing = live && !clapping && k.catch && (k.l || k.r);

    // ---- stick target heights (surfaces under the tips + the sushi in hand)
    const tL = hx - this.gap / 2;
    const tR = hx + this.gap / 2;
    const fl = floorAt(tL) + TIP_R;
    const fr = floorAt(tR) + TIP_R;
    let needBoth = Math.max(fl, fr);
    if (hs) needBoth = Math.max(needBoth, itemFloorAt(hs.x, hs.len / 2) + hs.gripOff);
    const base = h.y + bobY;
    const yL = Math.max(base, bothHeld ? needBoth : fl);
    const yR = Math.max(base, bothHeld ? needBoth : fr);

    // ---- catching: 8 (with 7 and/or 9 held) closes the tips; the tips must be around a sushi
    const inHand = (st: Stick, tx: number, ty: number) =>
      Math.abs(st.x - tx) < 0.3 && Math.abs(st.y - ty) < 0.4;
    const handOk = bothHeld && inHand(L, tL, yL) && inHand(R, tR, yR);
    const top = this.stack[this.stack.length - 1];
    let block: Item | null = null;
    if (live && !hs && handOk) {
      const tipY = (L.y + R.y) / 2;
      const midX = (L.x + R.x) / 2;
      let best = Infinity;
      for (const s of this.items) {
        const grabbable = s.state === "rest" || (s.state === "stack" && s === top && s.birth >= 1);
        if (!grabbable) continue;
        if (L.x < s.x && R.x > s.x && tipY > s.y + 0.03 && tipY < s.y + s.h - 0.02) {
          const d = Math.abs(s.x - midX);
          if (d < best) {
            best = d;
            block = s;
          }
        }
      }
    }
    this.curBlock = block && closing ? block : null;

    const gapMin = hs ? gripGapOf(hs) : block ? gripGapOf(block) : MIN_GAP;
    if (clapping) {
      // 3 quick snaps: the tips go from half open to touching, three times in about half a second
      const c = this.clap;
      c.t += dt;
      const u = c.t / CLAP_PERIOD;
      if (u >= CLAP_SNAPS) {
        this.clap.t = -1;
        this.gap = Math.min(OPEN_GAP, this.gap + OPEN_SPEED * dt);
      } else {
        const ph = u % 1;
        this.gap = MIN_GAP + (CLAP_OPEN - MIN_GAP) * (0.5 + 0.5 * Math.cos(ph * Math.PI * 2));
        // the tips meet at the middle of each cycle
        if (c.snaps < CLAP_SNAPS && u >= c.snaps + 0.5) {
          this.sfx.clap(c.snaps);
          c.snaps += 1;
        }
      }
    } else if (closing) this.gap = Math.max(gapMin, this.gap - CLOSE_SPEED * dt);
    else this.gap = Math.min(OPEN_GAP, this.gap + OPEN_SPEED * dt);

    // tips touching with nothing between them
    if (closing && !hs && !block) {
      if (!this.tapped && this.gap <= MIN_GAP + 0.03 && bothHeld) {
        this.tapped = true;
        this.sfx.tipsTap();
      }
    } else if (!closing) this.tapped = false;

    if (block && closing) {
      const lo = L.x + TIP_R + block.len / 2;
      const hi = R.x - TIP_R - block.len / 2;
      const mid = (L.x + R.x) / 2;
      const target = lo <= hi ? clamp(block.x, lo, hi) : mid;
      block.x += (target - block.x) * damp(dt, 30);
      if (this.gap <= gripGapOf(block) + 0.03) this.grab(block, (L.y + R.y) / 2);
    }

    // release the sushi when the grip opens or a stick drops
    if (this.carried && (!closing || !bothHeld)) this.releaseItem();

    // ---- sticks
    this.updateStick(L, heldL, tL, yL, 0, dt);
    this.updateStick(R, heldR, tR, yR, 0, dt);
    this.poseStick(L);
    this.poseStick(R);

    // ---- sushi
    this.updateItems(dt);

    if (this.finishing > 0) {
      this.finishing -= dt;
      if (this.finishing <= 0 && this.phase === "playing") this.endLevel(this.finishReason);
    }
  }

  private updateStick(st: Stick, held: boolean, tx: number, ty: number, tz: number, dt: number) {
    const floor = floorAt(st.x) + TIP_R;
    if (held) {
      if (!st.wasHeld && this.armed && this.phase === "playing" && st.y < floor + 0.5) {
        this.sfx.lift();
      }
      st.x += (tx - st.x) * damp(dt, this.clap.t >= 0 ? 75 : 17);
      st.z += (tz - st.z) * damp(dt, 14);
      const dy = ty - st.y;
      if (dy > 0) st.y += Math.min(dy, 24 * dt + dy * damp(dt, 8));
      else st.y += dy * damp(dt, 26);
      st.y = Math.max(st.y, floor);
      st.vy = 0;
      st.w = 0;
      st.th += (this.heldPitch() - st.th) * damp(dt, 11);
    } else {
      st.z += (REST_Z - st.z) * damp(dt, 6);
      st.vy -= 38 * dt;
      st.y += st.vy * dt;
      const airborne = st.y > floor + 0.04;
      if (st.y <= floor) {
        st.y = floor;
        if (st.vy < -1.6) {
          this.sfx.clack(Math.min(1, -st.vy / 16), "tip", this.hitSurface(floorAt(st.x)));
          st.vy = -st.vy * 0.18;
        } else st.vy = 0;
      }
      st.w -= (airborne ? 6 : 16) * dt;
      st.th += st.w * dt;
      const thMin = airborne ? 0.45 : TH_REST;
      if (st.th <= thMin) {
        st.th = thMin;
        if (!airborne && st.w < -1.4) {
          this.sfx.clack(Math.min(1, -st.w / 7), "body", this.hitSurface(floorAt(st.x)));
          st.w = -st.w * 0.2;
        } else st.w = 0;
      }
    }
    st.wasHeld = held;
  }

  private poseStick(st: Stick) {
    if (this.phase === "menu") {
      // start page: the pair lies flat and horizontal
      const bob = Math.sin(this.t * 1.1) * 0.06;
      st.group.position.set(-3, 3.4 + bob, st.side * 0.22);
      st.group.quaternion.setFromUnitVectors(UP, new THREE.Vector3(1, 0, 0));
      return;
    }
    const thHeld = this.heldPitch();
    const f = clamp((st.th - TH_REST) / (thHeld - TH_REST), 0, 1);
    let hx0 = st.side * 1.8;
    let hz0 = 0.4;
    let n = Math.hypot(hx0, hz0);
    hx0 /= n;
    hz0 /= n;
    let hx1 = st.side * (0.25 - this.gap / 2);
    let hz1 = 3.1 - st.z * 1.2;
    n = Math.hypot(hx1, hz1);
    hx1 /= n;
    hz1 /= n;
    let hx = lerp(hx0, hx1, f);
    let hz = lerp(hz0, hz1, f);
    n = Math.hypot(hx, hz) || 1;
    hx /= n;
    hz /= n;
    const c = Math.cos(st.th);
    const d = new THREE.Vector3(hx * c, Math.sin(st.th), hz * c).normalize();
    st.group.position.set(st.x, st.y, st.z);
    st.group.quaternion.setFromUnitVectors(UP, d);
  }

  private grab(s: Item, tipY: number) {
    if (s.state === "stack") {
      const i = this.stack.indexOf(s);
      if (i >= 0) this.stack.splice(i, 1);
    }
    s.state = "held";
    s.off = clamp(tipY - s.y, -0.2, 0.5);
    this.carried = s;
    this.sfx.grip("sushi");
  }

  private releaseItem() {
    const s = this.carried;
    if (!s) return;
    this.carried = null;
    if (this.craft && s.part === "sushi" && this.tryPlace(s)) return;
    s.state = "fall";
    s.vy = clamp(this.hand.vy * 0.25, -2, 2);
    s.vx = this.hand.vx * 0.35;
  }

  // ------------------------------------------------------------ scoring
  private deliver(s: Item) {
    const spoiled = s.spoiled && this.pain;
    let extra = 0;
    if (this.relaxed) {
      for (const id of SAUCE_IDS) if (s.dipped[id]) extra += SAUCES[id].bonus;
    } else if (!spoiled) {
      for (const id of s.sauces) extra += SAUCES[id].bonus;
    }
    const pts = spoiled ? 0 : PTS_ITEM + extra;
    this.points += pts;
    this.delivered += 1;
    if (spoiled) this.stat.spoiled += 1;
    else {
      this.stat.base += 1;
      this.stat.saucePts += extra;
    }
    this.carried = null;
    s.state = "gone";
    s.goneT = 0;
    this.sfx.deliver();
    this.popup(spoiled ? "SPOILED" : `+${pts}`, s.x, this.lineY, spoiled ? "bad" : "pts");
    this.cb.onScore(this.points, this.delivered);

    // the next sushi
    if (this.delivered >= this.total) {
      this.finishReason = "clear";
      this.finishing = 1.4;
    } else if (this.stack.length > 0) {
      if (this.pain) this.resetOrderTimer();
    } else if (this.spawned < this.total) {
      this.spawnDelay = this.relaxed ? 0.9 : 0.6;
    }
  }

  private endLevel(reason: LevelResult["reason"]) {
    if (this.phase !== "playing") return;
    if (this.carried) this.releaseItem();
    this.phase = "ended";
    this.armed = false;
    this.keys = { ...NO_KEYS };
    this.emitKeys();
    this.resetZenButtons();
    this.sfx.finish(this.points > 0);

    const st = this.stat;
    const lines: ResultLine[] = this.craft
      ? [
          { label: "Orders served", detail: `${this.craftServed} / ${this.total}`, pts: st.base },
          { label: "Quick service", detail: "extra hearts", pts: st.saucePts },
          { label: "Missed", detail: `${this.craftMissed}`, pts: 0 },
        ]
      : [
          { label: "Sushi", detail: `${st.base} × ${PTS_ITEM}`, pts: st.base * PTS_ITEM },
          { label: "Sauces", detail: "bonus", pts: st.saucePts },
        ];
    if (this.pain) lines.push({ label: "Spoiled", detail: `${st.spoiled}`, pts: 0 });
    this.cb.onEnd({
      level: this.level,
      reason,
      rules: this.control,
      lines,
      summary: this.craft ? `${this.craftServed} orders` : `${this.delivered} sushi`,
      points: this.points,
    });
  }

  // ------------------------------------------------------------ items
  private updateItems(dt: number) {
    for (const s of this.items) {
      if (s.state === "gone") {
        if (s.group.visible) {
          s.goneT += dt;
          s.y += 7 * dt;
          const sc = Math.max(0, 1 - s.goneT / 0.55);
          s.group.scale.setScalar(sc);
          s.group.rotation.y += dt * 9;
          if (sc <= 0) s.group.visible = false;
        }
      } else if (s.state === "stack") {
        const idx = Math.max(0, this.stack.indexOf(s));
        const ty = TRAY_TOP + idx * SUSHI_H;
        if (s.birth < 1) s.birth = Math.min(1, s.birth + dt / 0.5);
        const e = 1 - Math.pow(1 - s.birth, 3);
        s.y = ty + (1 - e) * 0.9;
        if (s !== this.curBlock) {
          s.x += (PLATE_X + Math.sin(this.t * 0.9 + idx * 2.1) * 0.02 * idx - s.x) * damp(dt, 8);
        }
        s.z += (0 - s.z) * damp(dt, 8);
        s.tilt = Math.sin(this.t * 1.2 + idx * 1.7) * 0.012 * idx;
        s.group.scale.setScalar(0.35 + 0.65 * e);
      } else if (s.state === "held") {
        const L = this.sticks[0];
        const R = this.sticks[1];
        const mx = (L.x + R.x) / 2;
        const my = (L.y + R.y) / 2;
        s.off += (s.gripOff - s.off) * damp(dt, 6);
        s.x = mx;
        s.z += (0 - s.z) * damp(dt, 10);
        s.y = Math.max(my - s.off, itemFloorAt(mx, s.len / 2));
        const tt = -clamp(this.hand.vx * 0.028, -0.22, 0.22);
        s.tilt += (tt - s.tilt) * damp(dt, 10);
        if (!this.craft && s.y + s.h >= this.lineY) {
          if (this.relaxed || s.spoiled || this.sauceDone(s)) {
            this.deliver(s);
            continue;
          }
          s.y = this.lineY - s.h;
        }
      } else if (s.state === "fall") {
        this.fallItem(s, dt);
      } else if (s.state === "place") {
        this.placeItem(s, dt);
      } else {
        s.tilt += (0 - s.tilt) * damp(dt, 8);
      }

      if (!this.craft && s.state !== "gone" && s.state !== "stack") this.updateDips(s, dt);
      if (s.drip) this.updateDrip(s, dt);

      s.group.position.set(s.x, s.y, s.z);
      s.group.rotation.z = s.tilt;
      if (s.state !== "gone") {
        s.yaw += (s.yawT - s.yaw) * damp(dt, 12);
        s.group.rotation.y = s.yaw;
      }
    }
  }

  private fallItem(s: Item, dt: number) {
    s.vy -= 30 * dt;
    s.y += s.vy * dt;
    s.x += s.vx * dt;
    s.vx *= Math.exp(-2.5 * dt);
    s.tilt += (0 - s.tilt) * damp(dt, 8);

    // craft: a finishing that comes down on a sushi becomes the top layer of it
    if (this.craft && s.part === "fin") {
      const maxFins = CRAFT_MAX_FINS[this.level - 1];
      const t = this.items.find(
        (q) =>
          q.part === "sushi" &&
          q.state === "rest" &&
          q.fins.length < maxFins &&
          !q.fins.includes(s.fin!) &&
          Math.abs(q.x - s.x) < 0.85 &&
          Math.abs(q.z - s.z) < 0.7
      );
      if (t && s.y <= t.y + t.h + 0.12 && s.y >= t.y - 0.3) {
        this.addFinishing(t, s);
        return;
      }
    }

    // craft: a slice of fish that comes down on a pad of rice joins it
    if (this.craft && s.part === "top") {
      const r = this.items.find(
        (q) => q.part === "rice" && q.state === "rest" && Math.abs(q.x - s.x) < 0.8 && Math.abs(q.z - s.z) < 0.7
      );
      if (r && s.y <= r.y + r.h + 0.05 && s.y >= r.y - 0.15) {
        this.fuse(r, s);
        return;
      }
    }

    // landing on the pillar
    let f = itemFloorAt(s.x, s.len / 2);
    const pt = this.pillarTop();
    const onPillar = pt > f && Math.abs(s.x - PLATE_X) < s.len * 0.95;
    if (onPillar) f = pt;
    if (s.y > f) return;
    s.y = f;
    if (onPillar) {
      s.vy = 0;
      s.vx = 0;
      s.state = "stack";
      s.birth = 1;
      this.stack.push(s);
      this.sfx.land("sushi", "tray", 4);
      return;
    }

    const kind = surfaceKind(f);
    if (kind === "rim") {
      if (s.vy < -2) this.sfx.clack(Math.min(1, -s.vy / 9), "body", "tray");
      let dir: number;
      if (isTrayRim(f)) dir = Math.sign(s.x - (TRAY_MIN_X + TRAY_MAX_X) / 2) || 1;
      else {
        const nb = nearestBowl(s.x);
        if (nb) {
          const mid = (nb.inner + nb.outer) / 2;
          const rel = s.x - nb.x;
          dir = Math.abs(rel) < mid ? -(Math.sign(rel) || 1) : Math.sign(rel) || 1;
        } else dir = Math.sign(s.x) || 1;
      }
      s.vx = dir * 3.5;
      s.vy = 0;
      return;
    }

    const impact = -s.vy;
    s.vy = 0;
    s.vx = 0;
    s.state = "rest";
    if (kind === "bowlfloor") {
      const b = bowlAt(s.x) ?? nearestBowl(s.x);
      if (b && b.kind !== "liquid") this.sfx.land("sushi", "tray", impact);
      return;
    }
    this.sfx.land("sushi", kind === "table" ? "table" : "tray", impact);
  }

  private updateDips(s: Item, dt: number) {
    for (const b of layout.bowls) {
      const id = b.id as SauceId;
      const inB = Math.abs(s.x - b.x) < b.inner - 0.1 && s.y < b.level - 0.03;
      if (inB && !s.inB[id]) {
        this.sfx.dip(id);
        // the wooden bowl jostles on the tray
        this.shake[id] = 1;
        this.sfx.bowlKnock(0.55 + Math.random() * 0.25);
        if (b.kind === "liquid") this.ripple(s.x, b);
      }
      // lifted out of the sauce: it keeps dripping for a while
      if (!inB && s.inB[id] && s.state === "held" && (s.dipT[id] ?? 0) > 0.2) {
        const T = id === "soy" ? 4.6 : 3.2;
        s.drip = { sauce: id, t: T, T, acc: 0.12, px: s.x, snd: 0 };
      }
      s.inB[id] = inB;
      if (!inB) continue;
      s.dipT[id] = (s.dipT[id] ?? 0) + dt;
      if (id === "soy" && s.soy < 1) {
        s.soy = Math.min(1, s.soy + dt * 1.6);
        s.mainMat.color.copy(s.riceBase).lerp(RICE_SOY, s.soy * 0.75);
        s.topMat.color.copy(s.topBase).lerp(TOP_SOY, s.soy * 0.55);
      }
      if (!s.dipped[id] && (s.dipT[id] ?? 0) > 0.3) {
        s.dipped[id] = true;
        if (id === "wasabi") s.wasabiDab.visible = true;
        if (id === "ume") s.umeDab.visible = true;
        const wrong = this.pain && !s.sauces.includes(id);
        if (wrong) {
          s.spoiled = true;
          this.sfx.dirty();
          this.popup("WRONG SAUCE", s.x, b.level + 1.0, "bad");
        } else {
          this.sfx.bonus(id);
          const name = SAUCES[id].label.toUpperCase();
          this.popup(this.relaxed ? `${name} +${b.bonus}` : name, s.x, b.level + 1.0, "bonus");
        }
      }
    }
  }

  // ------------------------------------------------------------ sauce drips
  /**
   * A sushi lifted out of a bowl drips from its bottom. Sliding it gently along the rim of a bowl wipes the sauce
   * off (the drip stops at once); if nobody wipes it, it stops by itself after a few seconds.
   */
  private updateDrip(s: Item, dt: number) {
    const d = s.drip;
    if (!d) return;
    if (s.state !== "held") {
      s.drip = null;
      return;
    }
    const speed = Math.abs(s.x - d.px) / Math.max(dt, 1e-3);
    d.px = s.x;
    let wiping = false;
    for (const b of layout.bowls) {
      const dist = Math.abs(s.x - b.x);
      const overRim = dist + s.len * 0.35 > b.inner && dist - s.len * 0.35 < b.outer;
      if (overRim && s.y <= b.rim + 0.14 && s.y >= b.rim - 0.06 && speed > 0.6 && speed < 16) {
        wiping = true;
        break;
      }
    }
    d.t -= dt * (wiping ? 6 : 1);
    if (wiping) {
      d.snd -= dt;
      if (d.snd <= 0) {
        this.sfx.wipe();
        d.snd = 0.13;
      }
    }
    if (d.t <= 0) {
      s.drip = null;
      return;
    }
    d.acc -= dt;
    if (d.acc <= 0) {
      // the drops get rarer as the sushi dries
      d.acc = 0.16 + (1 - d.t / d.T) * 0.6 + Math.random() * 0.12;
      const bowl = layout.bowls.find((q) => q.id === d.sauce);
      const slot = this.drops.find((q) => q.state === 0);
      if (slot) {
        const paste = bowl?.kind === "paste";
        slot.state = 1;
        slot.item = s;
        slot.ox = (Math.random() - 0.5) * s.len * 0.75;
        slot.oz = (Math.random() - 0.5) * 0.3;
        slot.t = 0;
        // a thin sauce gathers into a bead quickly; a paste takes its time
        slot.hang = (paste ? 0.4 : 0.18) + Math.random() * (paste ? 0.3 : 0.22);
        slot.base = paste ? 1.25 : 0.95 + Math.random() * 0.25;
        slot.mini = false;
        slot.paste = paste;
        slot.vx = 0;
        slot.vy = 0;
        slot.lastX = s.x;
        slot.mat.color.set(bowl?.content ?? "#4A3226");
        slot.mesh.visible = true;
        slot.mesh.position.set(s.x + slot.ox, s.y, s.z + slot.oz);
        slot.mesh.scale.setScalar(0.01);
      }
    }
  }

  /** small drops that jump up when a drop hits a liquid or a surface */
  private splash(x: number, y: number, z: number, color: THREE.Color, n: number, up: number) {
    for (let i = 0; i < n; i++) {
      const q = this.drops.find((d) => d.state === 0);
      if (!q) return;
      q.state = 2;
      q.item = null;
      q.mini = true;
      q.paste = false;
      q.base = 0.38 + Math.random() * 0.22;
      q.vx = (Math.random() - 0.5) * 2.6;
      q.vy = up * (0.55 + Math.random() * 0.6);
      q.mat.color.copy(color);
      q.mesh.position.set(x + (Math.random() - 0.5) * 0.12, y + 0.03, z + (Math.random() - 0.5) * 0.12);
      q.mesh.scale.setScalar(q.base);
      q.mesh.visible = true;
    }
  }

  private puddle(x: number, y: number, z: number, color: THREE.Color, size: number) {
    const st = this.stains.find((z2) => z2.life <= 0) ?? this.stains[0];
    st.life = 1;
    st.age = 0;
    st.size = size;
    st.mat.color.copy(color);
    st.mesh.position.set(x, y + 0.012, z);
    st.mesh.scale.setScalar(0.01);
    st.mesh.visible = true;
  }

  private updateDrops(dt: number) {
    for (const q of this.drops) {
      if (q.state === 0) continue;
      const p = q.mesh.position;

      // ---- a bead swelling on the bottom of the sushi, getting heavier and longer until it lets go
      if (q.state === 1) {
        const it = q.item;
        q.t += dt;
        if (!it || it.state !== "held") {
          q.state = 2;
          q.vy = 0;
          continue;
        }
        const k = Math.min(1, q.t / q.hang);
        const grow = 0.3 + 0.7 * (1 - (1 - k) * (1 - k));
        const stretch = 1 + 1.1 * k * k * k;
        const vx = (it.x - q.lastX) / Math.max(dt, 1e-3);
        q.lastX = it.x;
        q.vx += (clamp(vx, -5, 5) - q.vx) * Math.min(1, dt * 8);
        const sxz = grow * q.base * (q.paste ? 1 : 1) / Math.sqrt(stretch);
        const sy = grow * q.base * stretch;
        // the bead hangs under the sushi and lags a little behind when the sushi moves
        p.set(it.x + q.ox - q.vx * 0.012, it.y - 0.052 * sy, it.z + q.oz);
        q.mesh.scale.set(sxz, sy, sxz);
        if (k >= 1) {
          q.state = 2;
          q.vy = -0.5;
          q.vx *= 0.55;
        }
        continue;
      }

      // ---- falling: gravity, a little drift, and the drop stretches into a teardrop as it speeds up
      q.vy -= 58 * dt;
      p.y += q.vy * dt;
      p.x += q.vx * dt;
      q.vx *= Math.exp(-1.2 * dt);
      const stretch = 1 + Math.min(1.1, Math.abs(q.vy) * 0.05);
      const sxz = q.base / Math.sqrt(stretch);
      q.mesh.scale.set(sxz, q.base * stretch, sxz);

      const bowl = bowlAt(p.x);
      const liquid = bowl?.kind === "liquid";
      let landed = false;
      if (bowl && p.y <= bowl.level) {
        landed = true;
        if (q.mini) {
          if (liquid) this.ripple(p.x, bowl, 0.1);
        } else {
          if (liquid) {
            this.ripple(p.x, bowl, 0.3);
            this.splash(p.x, bowl.level, p.z, q.mat.color, 2 + Math.floor(Math.random() * 2), 3.6);
          }
          this.sfx.drip(true);
        }
      } else if (!bowl || p.y > bowl.level) {
        const f = floorAt(p.x);
        if (p.y <= f && !(bowl && f === bowl.floor)) {
          landed = true;
          if (q.mini) {
            this.puddle(p.x, f, p.z, q.mat.color, 0.07 + Math.random() * 0.04);
          } else {
            this.puddle(p.x, f, p.z, q.mat.color, (q.paste ? 0.13 : 0.19) + Math.random() * 0.1);
            if (!q.paste) this.splash(p.x, f, p.z, q.mat.color, 2, 2.6);
            this.sfx.drip(false);
          }
        }
      }
      if (landed) {
        q.state = 0;
        q.item = null;
        q.mesh.visible = false;
      }
    }

    // puddles spread out quickly, then slowly dry
    for (const st of this.stains) {
      if (st.life <= 0) continue;
      st.age += dt;
      st.life -= dt / 3.2;
      if (st.life <= 0) {
        st.mesh.visible = false;
        continue;
      }
      const e = Math.min(1, st.age / 0.28);
      st.mesh.scale.setScalar(st.size * (0.15 + 0.85 * (1 - (1 - e) * (1 - e))));
      st.mat.opacity = Math.min(0.55, st.life * 0.9);
    }
  }

  // ------------------------------------------------------------ effects
  private ripple(x: number, bowl: BowlSpec, k = 1) {
    const r = this.ripples.find((q) => q.life <= 0) ?? this.ripples[0];
    r.life = 1;
    r.max = bowl.inner * 0.9 * k;
    r.mesh.position.set(clamp(x, bowl.x - 0.4, bowl.x + 0.4), bowl.level + 0.02, 0);
    r.mesh.visible = true;
  }

  private updateEffects(dt: number) {
    this.updateDrops(dt);
    for (const r of this.ripples) {
      if (r.life <= 0) continue;
      r.life -= dt * 1.2;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const p = 1 - r.life;
      r.mesh.scale.setScalar((0.25 + p * 0.85) * r.max);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = r.life * 0.8;
    }

    // wooden sauce bowls jostle when a sushi is put in
    for (const id of Object.keys(this.shake)) {
      const g = this.bowlMap.get(id);
      const b = layout.bowls.find((q) => q.id === id);
      if (!g || !b) continue;
      const amp = this.shake[id];
      if (amp > 0.01) {
        g.rotation.z = Math.sin(this.t * 38) * 0.06 * amp;
        g.rotation.x = Math.cos(this.t * 31) * 0.04 * amp;
        g.position.x = b.x + Math.sin(this.t * 47) * 0.035 * amp;
        this.shake[id] = amp * Math.exp(-5.5 * dt);
      } else {
        g.rotation.set(0, 0, 0);
        g.position.x = b.x;
        delete this.shake[id];
      }
    }


    // steam on the food (dark mode, level 1 only)
    const steamOn = this.dark && this.level === 1;
    const em: Emitter[] = [];
    if (steamOn) {
      for (const s of this.items) {
        if (s.state === "gone") continue;
        em.push({ x: s.x, y: s.y + s.h + 0.08, z: s.z, rate: 5.5 });
      }
    }
    this.steam.update(dt, this.t, em, steamOn);
  }
}
