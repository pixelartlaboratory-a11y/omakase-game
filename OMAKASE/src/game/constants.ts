// ---------- Palette ----------
export const CREAM = "#FFFCF0";
export const INK = "#100F0F";
export const WOOD_DARK = "#59290D";
export const WOOD_LIGHT = "#9D4310";
export const WOOD_BOWL = "#6A3413";
export const ORANGE = "#BC5215";

export const BAND_COLORS = [
  { name: "Red", hex: "#AF3029" },
  { name: "Orange", hex: "#BC5215" },
  { name: "Yellow", hex: "#AD8301" },
  { name: "Green", hex: "#66800B" },
  { name: "Cyan", hex: "#24837B" },
  { name: "Blue", hex: "#205EA6" },
  { name: "Purple", hex: "#5E409D" },
  { name: "Magenta", hex: "#A02F6F" },
] as const;

// ---------- Rules ----------
/** zen = relaxed (mouse / touch, no clocks, no sauce rules), pain = the timed challenge */
/**
 * consume (pain) = eat what comes, with a clock and orders of sauces; craft = make the sushi the guests order;
 * zen = the relaxed version of either of them (no clocks, no timers)
 */
export type Rules = "zen" | "pain" | "craft" | "craftzen";

export type TrayStyle = "wood" | "stone";

export const LEVEL_COUNT = 5;
/**
 * CRAFT mode: the toppings in the containers of each level (a tub of rice is always there), how many orders can wait
 * at the same time, how many seconds each order waits, and how many orders the level has (the same totals as the
 * other modes, at most 7).
 */
export const CRAFT_TOPPINGS = [
  ["maguro", "sake"],
  ["maguro", "sake", "tamago"],
  ["sake", "tamago", "ebi"],
  ["maguro", "ebi", "unagi"],
  ["tamago", "ebi", "unagi"],
] as const;
export const CRAFT_CONCURRENT = [1, 2, 2, 3, 3] as const;
/** the toppings for the top of a sushi (the finishings), which finishings each level has, and how many a sushi may get */
export type FinishId = "roe" | "caviar" | "gold" | "herb";
export const CRAFT_FINISHES: readonly (readonly FinishId[])[] = [
  [],
  ["roe"],
  ["roe", "herb"],
  ["roe", "caviar", "herb"],
  ["roe", "caviar", "gold"],
];
export const CRAFT_MAX_FINS = [0, 1, 1, 1, 2] as const;
/** how many seconds a guest waits for one sushi (short: it is exciting), plus a bit more for each finishing on top */
export const CRAFT_SECONDS = [30, 27, 25, 23, 21] as const;
export const CRAFT_FIN_SECONDS = 8;

/** the height of a flat plate and of the polished black stone on the counter */
export const PLATE_H = 0.12;
export const STONE_H = 0.16;

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export const PTS_ITEM = 13;
/** the pillar topples (level over) when this many sushi are stacked */
export const PILLAR_MAX = 4;
/** every extra sauce an order asks for adds this many seconds to its timer */
export const SAUCE_EXTRA_SEC = 1.2;

/** how many sushi come in each level, in both modes (at most 7): the level is clear when all of them are eaten */
export const LEVEL_TOTAL = [4, 5, 5, 6, 7] as const;

/** pain mode: seconds per order (shrinks every level) and how many sauces an order can ask for */
export const PLAN = [
  { n: 1, sec: 11, minS: 1, maxS: 1 },
  { n: 2, sec: 9.5, minS: 1, maxS: 2 },
  { n: 3, sec: 8, minS: 1, maxS: 3 },
  { n: 4, sec: 6.8, minS: 2, maxS: 3 },
  { n: 5, sec: 5.8, minS: 2, maxS: 3 },
] as const;

/**
 * The clock of a pain level is set by the game from the difficulty: the number of sushi times the time each order
 * gets (which shrinks every level), with some room to breathe, rounded to 5 seconds.
 */
export const levelSeconds = (level: number) =>
  Math.round((LEVEL_TOTAL[level - 1] * PLAN[level - 1].sec * 1.45) / 5) * 5;

export type SauceId = "ume" | "wasabi" | "soy";
export const SAUCE_IDS: SauceId[] = ["ume", "wasabi", "soy"];
export const SAUCES: Record<SauceId, { label: string; color: string; bonus: number }> = {
  // calm colours, still easy to tell apart: orange, olive green and dark brown
  ume: { label: "Ume paste", color: "#D9873F", bonus: 9 },
  wasabi: { label: "Wasabi", color: "#7C8A33", bonus: 8 },
  soy: { label: "Soy sauce", color: "#4A3226", bonus: 7 },
};

// ---------- World layout (units) ----------
export const TRAY_MIN_X = -9.2;
export const TRAY_MAX_X = 6.4;
export const TRAY_CX = (TRAY_MIN_X + TRAY_MAX_X) / 2;
export const TRAY_HW = (TRAY_MAX_X - TRAY_MIN_X) / 2;
export const TRAY_HALF_D = 2.6;
export const TRAY_TOP = 0.34; // surface where sushi rest
export const TRAY_RIM = 0.58; // top of the tray rim
export const TRAY_RIM_T = 0.35;
export const BOWL_BOTTOM = TRAY_TOP + 0.12;

export const SUSHI_LEN = 1.1;
export const SUSHI_H = 0.54;
/** where the sushi pillar stands */
export const PLATE_X = 2.8;


export const STICK_LEN = 6;
export const TIP_R = 0.06;
export const OPEN_GAP = 1.8;
export const MIN_GAP = 0.12;
export const GRIP_OFF = 0.2; // height of the grip above the item bottom
/** how far the hand can go to the left / right (the left sauce bowl and the plate area) */
export const HAND_MIN = -8.6;
export const HAND_MAX = 5.8;

export const STOPWATCH_Z = 7.0;

export interface BowlSpec {
  id: string;
  label: string;
  x: number;
  outer: number;
  inner: number;
  height: number;
  /** effective floor for chopstick tips / items inside the bowl */
  floor: number;
  /** top of the rim (absolute y) */
  rim: number;
  /** content surface (absolute y) */
  level: number;
  /** extra points for dipping a sushi here */
  bonus: number;
  color: string;
  content: string;
  /** liquid / paste = a sauce; bed = a container of ingredients (craft mode): a flat coloured bed on the floor */
  kind: "liquid" | "paste" | "bed" | "plate" | "stone";
  wood: boolean;
}

export const layout: { bowls: BowlSpec[]; /** craft mode: the work happens on the counter (y = 0), the tray stands further back */ craft: boolean } = {
  bowls: [],
  craft: false,
};

/** craft mode: how far back the serving tray stands (the sticks stay at z = 0, so the tray is reached by lifting) */
export const CRAFT_TRAY_Z = -5.5;

/** the containers of the craft mode: a tub of rice, then one container for each topping of the level */
export function configureCraftLayout(level: number, colors: Record<string, string>) {
  const tops = CRAFT_TOPPINGS[level - 1];
  const fins = CRAFT_FINISHES[level - 1];
  layout.craft = true;
  // small flat square plates in a row on the left of the counter (the chopsticks reach them without touching a
  // rim), and on the right an empty plate of polished black stone to work on
  const ids = ["rice", ...tops, ...fins];
  const base = {
    outer: 0.84,
    inner: 0.8,
    height: PLATE_H,
    floor: PLATE_H,
    rim: PLATE_H,
    level: PLATE_H,
    color: "#44506C",
    wood: false,
    bonus: 0,
    kind: "plate" as const,
  };
  layout.bowls = ids.map((id, i) => ({
    ...base,
    id,
    label: id,
    x: -8.2 + i * 1.62,
    content: colors[id] ?? "#EFE9D6",
  }));
  layout.bowls.push({
    ...base,
    id: "stone",
    label: "Stone",
    x: 4.2,
    outer: 1.7,
    inner: 1.65,
    height: STONE_H,
    floor: STONE_H,
    rim: STONE_H,
    level: STONE_H,
    color: "#0E0E11",
    content: "#0E0E11",
    kind: "stone" as const,
  });
}

/** craft mode: the places on the serving tray where the finished sushi are put (as many as orders can wait) */
export function craftSlots(level: number): number[] {
  const n = CRAFT_CONCURRENT[level - 1];
  const d = n === 1 ? [0] : n === 2 ? [-3.2, 3.2] : [-5, 0, 5];
  return d.map((v) => TRAY_CX + v);
}

export function configureLayout() {
  layout.craft = false;
  // three identical wooden sauce bowls; only the sauce inside has a colour
  const base = {
    outer: 1.2,
    inner: 1.07,
    height: 0.85,
    floor: BOWL_BOTTOM,
    rim: TRAY_TOP + 0.85,
    level: TRAY_TOP + 0.55,
    color: WOOD_BOWL,
    wood: true,
  };
  layout.bowls = [
    { ...base, id: "ume", label: SAUCES.ume.label, x: -7.6, bonus: SAUCES.ume.bonus, content: SAUCES.ume.color, kind: "paste" },
    { ...base, id: "wasabi", label: SAUCES.wasabi.label, x: -4.9, bonus: SAUCES.wasabi.bonus, content: SAUCES.wasabi.color, kind: "paste" },
    { ...base, id: "soy", label: SAUCES.soy.label, x: -2.2, bonus: SAUCES.soy.bonus, content: "#3A271D", kind: "liquid" },
  ];
}
configureLayout();

// ---------- bowl profiles (shared by the model) ----------
export function outerProfile(b: { outer: number; height: number }): [number, number][] {
  const R = b.outer;
  const H = b.height;
  return [
    [0, 0],
    [0.55 * R, 0],
    [0.63 * R, 0.1 * H],
    [0.78 * R, 0.22 * H],
    [0.92 * R, 0.58 * H],
    [R, H],
  ];
}
export function innerProfile(b: { inner: number; height: number }): [number, number][] {
  const r = b.inner;
  const H = b.height;
  const inB = 0.12;
  return [
    [r, H],
    [r * 0.95, 0.72 * H],
    [r * 0.8, 0.32 * H],
    [r * 0.62, inB + 0.04],
    [r * 0.5, inB],
    [0, inB],
  ];
}
export function profileRadius(pts: [number, number][], y: number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [r1, y1] = pts[i];
    const [r2, y2] = pts[i + 1];
    const lo = Math.min(y1, y2);
    const hi = Math.max(y1, y2);
    if (y >= lo && y <= hi && hi > lo) return r1 + (r2 - r1) * ((y - y1) / (y2 - y1));
  }
  return y > pts[0][1] ? pts[0][0] : pts[pts.length - 1][0];
}

// ---------- surfaces ----------
/** Height of the surface under a given x position (chopstick tips). */
export function floorAt(x: number): number {
  for (const b of layout.bowls) {
    const d = Math.abs(x - b.x);
    if (d < b.inner) return b.floor;
    if (d < b.outer) return b.rim;
  }
  if (layout.craft) return 0; // the counter
  if (x > TRAY_MIN_X + TRAY_RIM_T && x < TRAY_MAX_X - TRAY_RIM_T) return TRAY_TOP;
  if (x > TRAY_MIN_X && x < TRAY_MAX_X) return TRAY_RIM;
  return 0;
}

/** Height of the surface under a whole item footprint centred at x. */
export function itemFloorAt(x: number, hl: number): number {
  let m = 0;
  const half = hl - 0.02;
  for (let i = 0; i <= 12; i++) {
    const f = floorAt(x - half + (half * 2 * i) / 12);
    if (f > m) m = f;
  }
  return m;
}

export type SurfaceKind = "tray" | "table" | "rim" | "bowlfloor";
export function surfaceKind(f: number): SurfaceKind {
  const eq = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  if (eq(f, 0)) return "table";
  if (eq(f, TRAY_TOP)) return "tray";
  if (eq(f, TRAY_RIM)) return "rim";
  for (const b of layout.bowls) {
    if (eq(f, b.floor)) return "bowlfloor";
    if (eq(f, b.rim)) return "rim";
  }
  return "tray";
}

export function bowlAt(x: number): BowlSpec | undefined {
  return layout.bowls.find((b) => Math.abs(x - b.x) < b.inner);
}

export function nearestBowl(x: number): BowlSpec | undefined {
  let best: BowlSpec | undefined;
  let bd = Infinity;
  for (const b of layout.bowls) {
    const d = Math.abs(x - b.x);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

export function isTrayRim(f: number) {
  return Math.abs(f - TRAY_RIM) < 1e-6;
}
