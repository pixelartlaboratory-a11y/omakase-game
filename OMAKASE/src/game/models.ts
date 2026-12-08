import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CREAM,
  INK,
  STICK_LEN,
  STOPWATCH_Z,
  SUSHI_H,
  SUSHI_LEN,
  TRAY_HALF_D,
  TRAY_CX,
  TRAY_HW,
  TRAY_RIM,
  TRAY_RIM_T,
  TRAY_TOP,
  WOOD_DARK,
  WOOD_LIGHT,
  SAUCES,
  PLATE_H,
  STONE_H,
  type FinishId,
  innerProfile,
  outerProfile,
  profileRadius,
  type BowlSpec,
  type TrayStyle,
} from "./constants";

export const lambert = (color: string) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true });


export function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0
) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const edgeMat = (opacity: number, color = INK) =>
  new THREE.LineBasicMaterial({ color, transparent: true, opacity });

export function addEdges(mesh: THREE.Mesh, opacity = 0.3, color = INK) {
  const e = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    edgeMat(opacity, color)
  );
  mesh.add(e);
  return mesh;
}

/** free GPU resources of an object tree */
export function disposeTree(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat) mat.dispose();
  });
}

/**
 * Static pieces that share a material are merged into one mesh: the alley and the table have well over a
 * hundred little boxes, and drawing them one by one is slow on phones.
 */
export function mergeStatic(root: THREE.Group) {
  const key = (m: THREE.Mesh) => {
    const a = m.material as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
    return [
      a.type,
      a.color?.getHexString(),
      a.emissive ? a.emissive.getHexString() : "",
      a.emissiveIntensity,
      a.roughness,
      a.metalness,
      a.opacity,
      a.map ? a.map.id : 0,
      m.castShadow,
      m.receiveShadow,
    ].join("|");
  };
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const c of [...root.children]) {
    const m = c as THREE.Mesh;
    if (!m.isMesh || m.children.length) continue;
    const k = key(m);
    const list = buckets.get(k);
    if (list) list.push(m);
    else buckets.set(k, [m]);
  }
  buckets.forEach((list) => {
    if (list.length < 2) return;
    const geos = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrix);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, list[0].material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    root.add(mesh);
    for (const m of list) {
      root.remove(m);
      m.geometry.dispose();
      if (m.material !== list[0].material) (m.material as THREE.Material).dispose();
    }
  });
}


// ---------------------------------------------------------------- ground
export function buildGround() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.ShadowMaterial({ opacity: 0.16 })
  );
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- tray
export function buildTray(style: TrayStyle = "wood") {
  const g = new THREE.Group();
  const stone = style === "stone";
  // wood: the usual tray. stone: a polished slab of black stone, with a faint speckle instead of wood grain
  const dark = lambert(stone ? "#141416" : WOOD_DARK);
  const light = lambert(stone ? "#1E1E22" : WOOD_LIGHT);
  const edgeCol = stone ? "#5A5A63" : INK;
  const W = TRAY_HW * 2;
  const D = TRAY_HALF_D * 2;

  const baseH = TRAY_TOP - 0.04;
  g.add(addEdges(box(W, baseH, D, dark, 0, baseH / 2, 0), 0.35, edgeCol));

  const inner = box(
    W - TRAY_RIM_T * 2,
    0.04,
    D - TRAY_RIM_T * 2,
    light,
    0,
    TRAY_TOP - 0.02,
    0
  );
  inner.castShadow = false;
  g.add(inner);

  const rimH = TRAY_RIM - baseH;
  const ry = baseH + rimH / 2;
  g.add(addEdges(box(W, rimH, TRAY_RIM_T, dark, 0, ry, D / 2 - TRAY_RIM_T / 2), 0.4, edgeCol));
  g.add(addEdges(box(W, rimH, TRAY_RIM_T, dark, 0, ry, -D / 2 + TRAY_RIM_T / 2), 0.4, edgeCol));
  const sideD = D - TRAY_RIM_T * 2;
  g.add(addEdges(box(TRAY_RIM_T, rimH, sideD, dark, W / 2 - TRAY_RIM_T / 2, ry, 0), 0.4, edgeCol));
  g.add(addEdges(box(TRAY_RIM_T, rimH, sideD, dark, -W / 2 + TRAY_RIM_T / 2, ry, 0), 0.4, edgeCol));

  // thin inlay frame on the inner panel
  const lineMat = lambert(stone ? "#33333A" : WOOD_DARK);
  const hx = TRAY_HW - TRAY_RIM_T - 0.35;
  const hz = TRAY_HALF_D - TRAY_RIM_T - 0.35;
  const ly = TRAY_TOP + 0.006;
  const lt = 0.045;
  const mk = (w: number, d: number, x: number, z: number) => {
    const m = box(w, 0.012, d, lineMat, x, ly, z);
    m.castShadow = false;
    return m;
  };
  g.add(mk(hx * 2, lt, 0, hz));
  g.add(mk(hx * 2, lt, 0, -hz));
  g.add(mk(lt, hz * 2, hx, 0));
  g.add(mk(lt, hz * 2, -hx, 0));

  // faint wood grain
  const grain = new THREE.MeshLambertMaterial({
    color: stone ? "#9A9AA6" : WOOD_DARK,
    transparent: true,
    opacity: stone ? 0.2 : 0.22,
  });
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < (stone ? 140 : 20); i++) {
    const len = 1.2 + rnd() * 3.4;
    const x = (rnd() - 0.5) * (hx * 2 - len);
    const z = (rnd() - 0.5) * (hz * 2 - 0.3);
    const m = stone
      ? box(0.03 + rnd() * 0.07, 0.008, 0.03 + rnd() * 0.05, grain, x, TRAY_TOP + 0.004, z)
      : box(len, 0.008, 0.018, grain, x, TRAY_TOP + 0.004, z);
    m.castShadow = false;
    g.add(m);
  }
  g.position.x = TRAY_CX;
  mergeStatic(g);
  return g;
}

// ---------------------------------------------------------------- bowls
export function buildBowl(spec: BowlSpec) {
  const g = new THREE.Group();
  g.position.set(spec.x, TRAY_TOP, 0);
  const R = spec.outer;
  const r = spec.inner;
  const H = spec.height;
  const outerPts = outerProfile(spec);
  const innerPts = innerProfile(spec);
  const seg = 14;

  // wooden bowls have no colour of their own (only the sauce inside has)
  const woodMat = new THREE.MeshLambertMaterial({
    color: spec.color,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const outer = new THREE.Mesh(
    new THREE.LatheGeometry(outerPts.map(([a, b]) => new THREE.Vector2(a, b)), seg),
    woodMat
  );
  const inner = new THREE.Mesh(
    new THREE.LatheGeometry(innerPts.map(([a, b]) => new THREE.Vector2(a, b)), seg),
    woodMat
  );
  outer.castShadow = true;
  outer.receiveShadow = true;
  inner.receiveShadow = true;
  g.add(outer, inner);

  const rim = new THREE.Mesh(new THREE.RingGeometry(r, R, seg), woodMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = H + 0.001;
  rim.receiveShadow = true;
  g.add(rim);

  const levelRel = spec.level - TRAY_TOP;
  const rLevel = profileRadius(innerPts, levelRel);
  if (spec.kind === "liquid") {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(rLevel * 0.98, rLevel * 0.98, 0.02, seg),
      new THREE.MeshStandardMaterial({ color: spec.content, roughness: 0.18, metalness: 0.05, flatShading: true })
    );
    m.position.y = levelRel;
    m.receiveShadow = true;
    g.add(m);
  } else if (spec.kind === "bed") {
    // a container of ingredients: a flat, coloured bed on the floor, the ingredients lie on top of it
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(rLevel * 0.84, rLevel * 0.84, 0.03, seg),
      new THREE.MeshLambertMaterial({ color: spec.content, flatShading: true })
    );
    m.position.y = levelRel - 0.015;
    m.receiveShadow = true;
    g.add(m);
  } else {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(rLevel * 0.92, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: spec.content, roughness: 0.5, flatShading: true })
    );
    m.scale.y = 0.26;
    m.position.y = levelRel - 0.03;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return { group: g };
}

// ---------------------------------------------------------------- stopwatch
const DIGITS: Record<string, string> = {
  "0": "ABCDEF",
  "1": "BC",
  "2": "ABDEG",
  "3": "ABCDG",
  "4": "BCFG",
  "5": "ACDFG",
  "6": "ACDEFG",
  "7": "ABC",
  "8": "ABCDEFG",
  "9": "ABCDFG",
};

/** what the stopwatch shows and how its keys stand */
export interface WatchState {
  seconds: number;
  colonOn: boolean;
  digitsOn: boolean;
  /** false = the clock is off (zen): only the sushi counter stays lit */
  clockOn: boolean;
  eaten: number;
  total: number;
  /** the ZEN key is pushed in (no clocks, no timers) */
  zen: boolean;
  /** the CONSUME key is pushed in (eat the sushi that come) */
  consume: boolean;
  /** the CRAFT key is pushed in (make the sushi the guests order) */
  craft: boolean;
  /** the MUSIC key is pushed in (the music is muted) */
  muted: boolean;
  /** the SETTINGS key is being pressed (it springs back by itself) */
  settings: boolean;
}

export type WatchKeyId = "settings" | "music" | "zen" | "consume" | "craft";

/** the stopwatch is narrower than the tray (it stands in front of it, so it looks about as wide as 95% of it) */
export const WATCH_W = 12.6;

/**
 * A low wooden stopwatch. On the left five squarish keys: SETTINGS (gear) and MUSIC (a note, pushed in = muted), then
 * the modes: ZEN (a circle; it works together with either of the other two), CONSUME (the tips of chopsticks) and CRAFT
 * (a flame). On the sloped face: the clock (MM:SS) and the sushi counter (eaten / in this level).
 */
export function buildStopwatch() {
  const group = new THREE.Group();
  group.position.set(TRAY_CX, 0, STOPWATCH_Z);
  const woodL = lambert(WOOD_LIGHT);
  const woodD = lambert(WOOD_DARK);
  const BW = WATCH_W;
  const L = -BW / 2; // the left end of the body

  // the body: a low wedge (front 0.3 high, back 1.5 high)
  const shape = new THREE.Shape();
  shape.moveTo(-1.0, 0);
  shape.lineTo(1.0, 0);
  shape.lineTo(1.0, 1.5);
  shape.lineTo(-1.0, 0.3);
  shape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: BW, bevelEnabled: false });
  bodyGeo.rotateY(Math.PI / 2); // shape x -> -z (the front is +z), extrusion -> x
  bodyGeo.translate(-BW / 2, 0, 0);
  const body = new THREE.Mesh(bodyGeo, woodD);
  body.castShadow = true;
  body.receiveShadow = true;
  addEdges(body, 0.4);
  group.add(body);

  // the sloped face lies on the slope (it rises 1.2 over 2.0), so it leans back from upright
  const tilt = Math.PI / 2 - Math.atan(1.2 / 2.0);
  const panel = new THREE.Group();
  panel.position.set(0, 0.9 + 0.006, 0.003);
  panel.rotation.x = -tilt;
  group.add(panel);

  // ---- the display
  const FW = BW - 6.5; // what is left of the width after the keys
  const DX = L + 6.05 + FW / 2; // centre of the display on the face
  const FH = 1.2;
  const frame = box(FW + 0.4, FH + 0.3, 0.06, woodL, DX, 0, 0.03);
  frame.castShadow = false;
  panel.add(addEdges(frame, 0.35));
  const face = box(FW, FH, 0.05, lambert(INK), DX, 0, 0.045);
  face.castShadow = false;
  panel.add(face);

  const PX = 110; // canvas pixels per unit
  const cw = Math.round(FW * PX);
  const ch = Math.round(FH * PX);
  const cv = document.createElement("canvas");
  cv.width = cw;
  cv.height = ch;
  const g2 = cv.getContext("2d")!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(FW, FH),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  plane.position.set(DX, 0, 0.09);
  panel.add(plane);

  const X = (u: number) => cw / 2 + u * PX;
  const Y = (v: number) => ch / 2 - v * PX;
  const block = (u: number, v: number, w: number, h: number, on: boolean) => {
    g2.fillStyle = on ? "#C0352B" : "#26100E";
    if (on) {
      g2.shadowColor = "#E0453A";
      g2.shadowBlur = 12;
    } else {
      g2.shadowBlur = 0;
    }
    g2.fillRect(X(u) - (w * PX) / 2, Y(v) - (h * PX) / 2, w * PX, h * PX);
  };
  /** one 7-segment digit centred at (cx, 0): w wide, h high, t thick */
  const digit = (ch1: string, cx: number, w: number, h: number, t: number, on: boolean) => {
    const lit = DIGITS[ch1] ?? "";
    const hl = w - t * 1.15;
    const vl = h / 2 - t * 1.15;
    const seg: Record<string, [number, number, boolean]> = {
      A: [0, h / 2, true],
      B: [w / 2, h / 4, false],
      C: [w / 2, -h / 4, false],
      D: [0, -h / 2, true],
      E: [-w / 2, -h / 4, false],
      F: [-w / 2, h / 4, false],
      G: [0, 0, true],
    };
    for (const [name, [sx, sy, horiz]] of Object.entries(seg)) {
      const isOn = on && lit.includes(name);
      if (horiz) block(cx + sx, sy, hl, t, isOn);
      else block(cx + sx, sy, t, vl, isOn);
    }
  };

  const drawFace = (text: string, st: WatchState) => {
    g2.clearRect(0, 0, cw, ch);
    // the clock, MM:SS, on the left half of the display; the counter on the right half
    const k = Math.min(1, FW / 8.4); // the digits get narrower when the display is
    const c1 = -FW * 0.25;
    const xs = [c1 - 1.6 * k, c1 - 0.82 * k, c1 + 0.82 * k, c1 + 1.6 * k];
    const clockLit = st.clockOn && st.digitsOn;
    for (let i = 0; i < 4; i++) digit(text[i], xs[i], 0.46 * k, 0.94, 0.105 * Math.max(k, 0.9), clockLit);
    for (const v of [0.17, -0.17]) block(c1, v, 0.12, 0.12, st.clockOn && st.colonOn);
    g2.shadowBlur = 0;
    g2.fillStyle = "#2E2A28";
    g2.fillRect(X(0.1) - 1, Y(0.46), 2, 0.92 * PX);
    // the sushi counter: eaten / in this level (always lit, in zen too)
    const c2 = FW * 0.27;
    const done = Math.min(9, Math.max(0, st.eaten));
    const tot = Math.min(9, Math.max(0, st.total));
    digit(String(done), c2 - 1.0 * k, 0.42 * k, 0.84, 0.1 * Math.max(k, 0.9), true);
    digit(String(tot), c2 + 1.0 * k, 0.42 * k, 0.84, 0.1 * Math.max(k, 0.9), true);
    g2.save();
    g2.shadowColor = "#E0453A";
    g2.shadowBlur = 12;
    g2.fillStyle = "#C0352B";
    g2.translate(X(c2), Y(0));
    g2.transform(1, 0, -0.38, 1, 0, 0);
    g2.fillRect((-0.055 * PX) / 2, -0.42 * PX, 0.055 * PX, 0.84 * PX);
    g2.restore();
    g2.shadowBlur = 0;
    tex.needsUpdate = true;
  };

  // ---- the keys, on the left of the face
  interface Key {
    id: WatchKeyId;
    cap: THREE.Mesh;
    sym: THREE.Mesh;
    symTex: THREE.CanvasTexture;
    symCtx: CanvasRenderingContext2D;
    press: number;
    lit: boolean;
  }
  const keys: Key[] = [];
  const hits: THREE.Mesh[] = [];
  const KS = 0.74; // key size
  const makeKey = (id: WatchKeyId, x: number): Key => {
    const socket = box(KS + 0.14, KS + 0.14, 0.04, lambert(INK), x, 0, 0.02);
    socket.castShadow = false;
    panel.add(socket);
    const capMat = lambert(id === "settings" || id === "zen" || id === "craft" ? "#EFE6D0" : "#D9D0BA");
    const cap = new THREE.Mesh(new THREE.BoxGeometry(KS, KS, 0.34), capMat);
    cap.position.set(x, 0, 0.2);
    cap.castShadow = true;
    cap.userData.btn = id;
    addEdges(cap, 0.45);
    panel.add(cap);
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const cx = c.getContext("2d")!;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const sym = new THREE.Mesh(
      new THREE.PlaneGeometry(KS * 0.9, KS * 0.9),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })
    );
    sym.position.set(x, 0, 0.2 + 0.171);
    sym.userData.btn = id;
    panel.add(sym);
    // an invisible, slightly larger target so a finger can hit it
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.94, 2.0, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, 0, 0.2);
    hit.userData.btn = id;
    panel.add(hit);
    hits.push(hit);
    return { id, cap, sym, symTex: t, symCtx: cx, press: 0, lit: false };
  };
  keys.push(
    makeKey("settings", L + 0.72),
    makeKey("music", L + 1.7),
    makeKey("zen", L + 3.2),
    makeKey("consume", L + 4.18),
    makeKey("craft", L + 5.16)
  );

  const drawSym = (k: Key, lit: boolean) => {
    const c = k.symCtx;
    c.clearRect(0, 0, 128, 128);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = "#1B1A19";
    c.fillStyle = "#1B1A19";
    c.lineWidth = 9;
    if (k.id === "zen") {
      // a circle
      c.lineWidth = 10;
      c.beginPath();
      c.arc(64, 66, 27, 0, Math.PI * 2);
      c.stroke();
    } else if (k.id === "consume") {
      // the tips of a pair of chopsticks
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(38, 26);
      c.lineTo(59, 100);
      c.moveTo(90, 26);
      c.lineTo(69, 100);
      c.stroke();
    } else if (k.id === "craft") {
      // a flame
      c.beginPath();
      c.moveTo(66, 18);
      c.bezierCurveTo(70, 44, 98, 52, 98, 80);
      c.bezierCurveTo(98, 100, 82, 112, 64, 112);
      c.bezierCurveTo(46, 112, 30, 100, 30, 80);
      c.bezierCurveTo(30, 62, 44, 54, 50, 36);
      c.bezierCurveTo(56, 44, 58, 50, 62, 52);
      c.bezierCurveTo(66, 44, 68, 32, 66, 18);
      c.closePath();
      c.fill();
      c.globalCompositeOperation = "destination-out";
      c.beginPath();
      c.moveTo(64, 70);
      c.bezierCurveTo(68, 80, 78, 84, 78, 94);
      c.bezierCurveTo(78, 102, 72, 106, 64, 106);
      c.bezierCurveTo(56, 106, 50, 102, 50, 94);
      c.bezierCurveTo(50, 84, 60, 80, 64, 70);
      c.closePath();
      c.fill();
      c.globalCompositeOperation = "source-over";
    } else if (k.id === "settings") {
      // a gear: a ring with eight teeth
      c.lineWidth = 8;
      c.beginPath();
      c.arc(64, 66, 17, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 11;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        c.beginPath();
        c.moveTo(64 + Math.cos(a) * 24, 66 + Math.sin(a) * 24);
        c.lineTo(64 + Math.cos(a) * 31, 66 + Math.sin(a) * 31);
        c.stroke();
      }
    } else {
      // a music note
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(54, 86);
      c.lineTo(54, 38);
      c.lineTo(88, 30);
      c.lineTo(88, 78);
      c.stroke();
      c.beginPath();
      c.ellipse(46, 88, 11, 9, -0.3, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(80, 80, 11, 9, -0.3, 0, Math.PI * 2);
      c.fill();
    }
    // a small red lamp in the corner when the key is pushed in
    c.fillStyle = lit ? "#D6382C" : "#8C8576";
    c.beginPath();
    c.arc(106, 22, 7, 0, Math.PI * 2);
    c.fill();
    k.symTex.needsUpdate = true;
  };
  keys.forEach((k) => drawSym(k, false));

  let last = "";
  /** advance the keys' animation and redraw the face when something changed */
  function update(dt: number, st: WatchState) {
    const sec = Math.max(0, Math.ceil(st.seconds));
    const text = `${String(Math.floor(sec / 60)).padStart(2, "0")}${String(sec % 60).padStart(2, "0")}`;
    const key = [text, +st.colonOn, +st.digitsOn, +st.clockOn, st.eaten, st.total].join("|");
    if (key !== last) {
      last = key;
      drawFace(text, st);
    }
    for (const k of keys) {
      const want =
        k.id === "zen" ? st.zen : k.id === "consume" ? st.consume : k.id === "craft" ? st.craft : k.id === "music" ? st.muted : st.settings;
      k.press += ((want ? 1 : 0) - k.press) * Math.min(1, dt * 22);
      const z = 0.065 + 0.17 + 0.17 * (1 - k.press);
      k.cap.position.z = z;
      k.sym.position.z = z + 0.171;
      const lamp = k.id === "settings" ? false : want;
      if (k.lit !== lamp) {
        k.lit = lamp;
        drawSym(k, lamp);
      }
    }
  }
  update(0, {
    seconds: 0,
    colonOn: true,
    digitsOn: true,
    clockOn: true,
    eaten: 0,
    total: 0,
    zen: false,
    consume: true,
    craft: false,
    muted: false,
    settings: false,
  });

  const capOf = (id: WatchKeyId) => keys.find((k) => k.id === id)!.cap;
  return { group, update, buttons: [...keys.flatMap((k) => [k.cap, k.sym]), ...hits], capOf };
}

// ---------------------------------------------------------------- chopstick
/** The lowest 1/5 of each stick (the tip end) is painted in the band colour. */
export function buildChopstick(bandColor: string) {
  const g = new THREE.Group();
  const L = STICK_LEN;
  const rTop = 0.14;
  const rTip = 0.06;
  const geo = new THREE.CylinderGeometry(rTop, rTip, L, 6, 1);
  geo.translate(0, L / 2, 0);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: INK,
    roughness: 0.42,
    metalness: 0.0,
    flatShading: true,
    emissive: "#1B1A19",
  });
  const body = new THREE.Mesh(geo, bodyMat);
  body.castShadow = true;
  g.add(body);

  const bandMat = new THREE.MeshStandardMaterial({
    color: bandColor,
    roughness: 0.55,
    flatShading: true,
  });
  // the coloured section is the top fifth (the handle end); the tips stay black
  const frac = 0.2;
  const rLo = rTip + (rTop - rTip) * (1 - frac);
  const bandGeo = new THREE.CylinderGeometry(rTop + 0.006, rLo + 0.006, L * frac, 6);
  bandGeo.translate(0, L * (1 - frac / 2), 0);
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.castShadow = true;
  g.add(band);

  return { group: g, bandMat, bodyMat };
}

// ---------------------------------------------------------------- sushi
export type SushiKind =
  | "maguro"
  | "sake"
  | "tamago"
  | "ebi"
  | "unagi"
  | "ika"
  | "kappa"
  | "ikura"
  | "eggcubes"
  | "inari"
  | "uni"
  | "hotate"
  | "caviar"
  | "wagyu";

/** every kind of sushi, the level it first shows up in, and its name (shown on the level card) */
export const SUSHI_INFO: Record<SushiKind, { name: string; jp: string; level: number; ingredients: string[] }> = {
  maguro: { name: "Maguro", jp: "鮪", level: 1, ingredients: ["Bluefin tuna", "Sushi rice", "Wasabi"] },
  sake: { name: "Sake", jp: "鮭", level: 1, ingredients: ["Salmon", "Sushi rice", "Wasabi"] },
  tamago: { name: "Tamago", jp: "玉子", level: 1, ingredients: ["Sweet omelette", "Sushi rice", "Nori"] },
  ebi: { name: "Ebi", jp: "海老", level: 1, ingredients: ["Boiled shrimp", "Sushi rice", "Rice vinegar"] },
  unagi: { name: "Unagi", jp: "鰻", level: 2, ingredients: ["Grilled eel", "Sushi rice", "Sweet soy glaze"] },
  ika: { name: "Ika", jp: "烏賊", level: 2, ingredients: ["Squid", "Sushi rice", "Citrus salt"] },
  kappa: { name: "Kappa maki", jp: "河童巻", level: 2, ingredients: ["Cucumber", "Sushi rice", "Nori"] },
  ikura: { name: "Ikura", jp: "いくら", level: 3, ingredients: ["Salmon roe", "Sushi rice", "Nori"] },
  eggcubes: { name: "Egg cubes", jp: "玉子焼", level: 3, ingredients: ["Rolled omelette", "Dashi", "Sushi rice"] },
  inari: { name: "Inari", jp: "稲荷", level: 3, ingredients: ["Fried tofu", "Sushi rice", "Sesame"] },
  uni: { name: "Uni", jp: "雲丹", level: 4, ingredients: ["Sea urchin", "Sushi rice", "Nori"] },
  hotate: { name: "Hotate", jp: "帆立", level: 4, ingredients: ["Seared scallop", "Sushi rice", "Salmon roe"] },
  caviar: { name: "Caviar", jp: "キャビア", level: 5, ingredients: ["Black caviar", "Sushi rice", "Nori", "Gold leaf"] },
  wagyu: { name: "Wagyu", jp: "和牛", level: 5, ingredients: ["Seared wagyu", "Sushi rice", "Caviar", "Gold leaf"] },
};
export const SUSHI_KINDS = Object.keys(SUSHI_INFO) as SushiKind[];

/** the kinds that appear for the first time in a level (shown on the level card) */
export function newKindsOf(level: number): SushiKind[] {
  return SUSHI_KINDS.filter((k) => SUSHI_INFO[k].level === level);
}

/**
 * Which sushi comes next: only the kinds the level has unlocked, the ones that are new in this level are more
 * likely, and the same kind never comes twice in a row. The first sushi of a level is always one of the new ones.
 */
export function pickSushiKind(level: number, last: SushiKind | null, first = false): SushiKind {
  const fresh = newKindsOf(level);
  if (first && fresh.length) return fresh[Math.floor(Math.random() * fresh.length)];
  const pool = SUSHI_KINDS.filter((k) => SUSHI_INFO[k].level <= level && k !== last);
  const weight = (k: SushiKind) => (SUSHI_INFO[k].level === level && level > 1 ? 3 : 1);
  let total = 0;
  for (const k of pool) total += weight(k);
  let r = Math.random() * total;
  for (const k of pool) {
    r -= weight(k);
    if (r <= 0) return k;
  }
  return pool[0];
}

export const TOP_COLOR: Record<SushiKind, string> = {
  maguro: "#AF3029",
  sake: "#BC5215",
  tamago: "#AD8301",
  ebi: "#F1DFC2",
  unagi: "#4A2410",
  ika: "#EFE8D6",
  kappa: "#1D2A22", // nori
  ikura: "#D4571F",
  eggcubes: "#E6B73C",
  inari: "#B4691F",
  uni: "#E9A83A",
  hotate: "#F2E7D3",
  caviar: "#22222B",
  wagyu: "#C96F5C",
};
const SAUCE_DAB = { wasabi: SAUCES.wasabi.color, ume: SAUCES.ume.color };
/** the rice pad and the slice of a nigiri, as two separate pieces (craft mode) */
export const RICE_H = 0.36;
export const TOP_H = SUSHI_H - RICE_H + 0.02;
const NORI = "#1D2A22";
const GOLD = "#D8B24A";

function chamferTop(geo: THREE.BoxGeometry, sx: number, sz: number) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * sx);
      pos.setZ(i, pos.getZ(i) * sz);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r);
  s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d);
  s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** a standing ring (a band of nori, a gold rim): w x d outside, t thick, h tall, standing on y = 0 */
function ringGeo(w: number, d: number, r: number, t: number, h: number) {
  const outer = roundedRect(w, d, r);
  outer.holes.push(roundedRect(w - 2 * t, d - 2 * t, Math.max(0.02, r - t)));
  const geo = new THREE.ExtrudeGeometry(outer, { depth: h, bevelEnabled: false, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** a heap of small balls (roe, caviar), merged into one mesh */
function heap(points: [number, number, number][], r: number, mat: THREE.Material) {
  const geos = points.map(([x, y, z]) => {
    const s = new THREE.SphereGeometry(r, 6, 4);
    s.translate(x, y, z);
    return s;
  });
  const merged = mergeGeometries(geos, false)!;
  geos.forEach((q) => q.dispose());
  const m = new THREE.Mesh(merged, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** balls on an ellipse + a few in the middle, layer by layer: a little mound */
function mound(layers: { y: number; n: number; rx: number; rz: number; mid?: number[] }[]) {
  const pts: [number, number, number][] = [];
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++) {
      const a = (i / L.n) * Math.PI * 2 + li * 0.5;
      pts.push([Math.cos(a) * L.rx, L.y, Math.sin(a) * L.rz]);
    }
    (L.mid ?? []).forEach((x) => pts.push([x, L.y, 0]));
  });
  return pts;
}

const lam = (color: string, extra: Partial<THREE.MeshLambertMaterialParameters> = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

export function buildSushi(kind: SushiKind) {
  const g = new THREE.Group();
  const riceBase = new THREE.Color("#FFFCF0");
  const topBase = new THREE.Color(TOP_COLOR[kind]);
  const riceMat = new THREE.MeshLambertMaterial({ color: riceBase.clone(), flatShading: true });
  const topMat = new THREE.MeshLambertMaterial({ color: topBase.clone(), flatShading: true });
  const noriMat = lam(NORI);
  const goldMat = lam(GOLD, { emissive: new THREE.Color("#6A4F10") });

  const solid = <T extends THREE.Mesh>(m: T, edges = 0): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    if (edges) addEdges(m, edges);
    return m;
  };
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, edges = 0) => {
    const m = solid(new THREE.Mesh(geo, mat), edges);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  /** a thin flat mark on top of the fish */
  const surfaceY = SUSHI_H + 0.004;
  const stripe = (w: number, d: number, x: number, rotY: number, color: string, op = 1, z = 0) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.012, d),
      new THREE.MeshBasicMaterial({ color, transparent: op < 1, opacity: op })
    );
    m.position.set(x, surfaceY, z);
    m.rotation.y = rotY;
    g.add(m);
  };

  // ---------------------------------------------------------------- the classic nigiri: rice + a slice
  const nigiri = () => {
    const riceH = RICE_H;
    put(chamferTop(new THREE.BoxGeometry(SUSHI_LEN, riceH, 0.6), 0.94, 0.9), riceMat, 0, riceH / 2, 0, 0.28).userData.part = "rice";
    const topH = SUSHI_H - riceH + 0.02;
    put(
      chamferTop(new THREE.BoxGeometry(SUSHI_LEN + 0.12, topH, 0.7), 0.88, 0.84),
      topMat,
      0,
      riceH - 0.02 + topH / 2,
      0,
      0.35
    );
  };

  // ---------------------------------------------------------------- the gunkan: a wall of nori around rice
  const gunkan = (wallH: number, riceTop: number) => {
    put(chamferTop(new THREE.BoxGeometry(0.9, riceTop, 0.44), 0.96, 0.94), riceMat, 0, riceTop / 2, 0);
    put(ringGeo(1.06, 0.62, 0.25, 0.045, wallH), noriMat, 0, 0, 0);
  };

  switch (kind) {
    case "maguro":
    case "sake":
    case "tamago":
    case "ebi":
    case "unagi":
    case "ika":
    case "wagyu":
      nigiri();
      break;

    case "kappa": {
      // two little nori rolls lying side by side, the cut faces look at the player
      const r = 0.265;
      const len = 0.6;
      for (const x of [-0.275, 0.275]) {
        const body = put(new THREE.CylinderGeometry(r, r, len, 10, 1, true), topMat, x, r, 0);
        body.rotation.x = Math.PI / 2;
        for (const s of [-1, 1]) {
          const face = new THREE.Mesh(new THREE.CircleGeometry(r - 0.03, 10), riceMat);
          face.position.set(x, r, s * (len / 2 + 0.002));
          face.rotation.y = s > 0 ? 0 : Math.PI;
          g.add(face);
          const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r, 10), noriMat);
          ring.position.set(x, r, s * (len / 2 + 0.003));
          ring.rotation.y = s > 0 ? 0 : Math.PI;
          g.add(ring);
          const cuke = new THREE.Mesh(new THREE.CircleGeometry(0.105, 8), lam("#7FA650"));
          cuke.position.set(x, r, s * (len / 2 + 0.004));
          cuke.rotation.y = s > 0 ? 0 : Math.PI;
          g.add(cuke);
        }
      }
      break;
    }

    case "ikura": {
      // gunkan with a heap of salmon roe
      gunkan(0.34, 0.2);
      const roe = heap(
        mound([
          { y: 0.27, n: 9, rx: 0.32, rz: 0.14, mid: [-0.12, 0.12] },
          { y: 0.355, n: 6, rx: 0.2, rz: 0.075, mid: [0] },
          { y: 0.435, n: 2, rx: 0.08, rz: 0.0 },
        ]),
        0.07,
        topMat
      );
      g.add(roe);
      break;
    }

    case "uni": {
      // gunkan with soft golden tongues of sea urchin
      gunkan(0.34, 0.2);
      const tongue = (x: number, y: number, z: number, sx: number, rot: number) => {
        const m = put(new THREE.SphereGeometry(0.16, 7, 5), topMat, x, y, z);
        m.scale.set(sx, 0.62, 0.8);
        m.rotation.y = rot;
      };
      tongue(-0.27, 0.3, 0.02, 1.1, 0.3);
      tongue(0, 0.31, -0.03, 1.25, -0.2);
      tongue(0.27, 0.3, 0.03, 1.1, 0.4);
      tongue(-0.1, 0.4, 0.0, 0.95, -0.4);
      tongue(0.14, 0.42, 0.02, 0.9, 0.5);
      break;
    }

    case "eggcubes": {
      // two cubes of rolled omelette on a pad of rice
      put(chamferTop(new THREE.BoxGeometry(1.0, 0.2, 0.58), 0.94, 0.9), riceMat, 0, 0.1, 0, 0.28);
      [-1, 1].forEach((s) => {
        const cube = new THREE.Group();
        cube.position.set(s * 0.265, 0.2 + 0.17 - 0.005, 0);
        cube.rotation.y = s * 0.07;
        const body = solid(new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.34, 0.5), topMat), 0.35);
        cube.add(body);
        const crust = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.012, 0.46), lam("#C07A1C"));
        crust.position.y = 0.176;
        cube.add(crust);
        for (const y of [-0.07, 0.05]) {
          const line = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.014, 0.006), lam("#C9962D"));
          line.position.set(0, y, 0.251);
          cube.add(line);
        }
        g.add(cube);
      });
      break;
    }

    case "inari": {
      // a golden tofu pouch with rice and sesame showing at the top
      put(chamferTop(new THREE.BoxGeometry(1.04, 0.44, 0.6), 0.86, 0.8), topMat, 0, 0.22, 0, 0.35);
      for (const x of [-0.33, -0.11, 0.11, 0.33]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.34, 0.01), lam("#8F4F14"));
        rib.position.set(x, 0.21, 0.302);
        g.add(rib);
      }
      put(chamferTop(new THREE.BoxGeometry(0.78, 0.12, 0.42), 0.9, 0.86), riceMat, 0, 0.48, 0);
      const seeds: [number, number][] = [[-0.25, 0.05], [-0.1, -0.1], [0.04, 0.08], [0.17, -0.05], [0.28, 0.07], [0.0, -0.02]];
      seeds.forEach(([x, z]) => {
        const sd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.018, 0.03), lam("#241709"));
        sd.position.set(x, 0.545, z);
        sd.rotation.y = x * 7;
        g.add(sd);
      });
      break;
    }

    case "hotate": {
      // a thick round scallop, lightly seared on top, with three dots of roe
      put(chamferTop(new THREE.BoxGeometry(SUSHI_LEN, 0.36, 0.6), 0.94, 0.9), riceMat, 0, 0.18, 0, 0.28);
      put(new THREE.CylinderGeometry(0.37, 0.4, 0.2, 10), topMat, 0, 0.44, 0, 0.3);
      put(new THREE.CylinderGeometry(0.27, 0.3, 0.02, 10), lam("#D9A25E"), 0, 0.545, 0);
      for (const [x, z] of [[-0.12, 0.02], [0.05, -0.08], [0.13, 0.08]] as [number, number][]) {
        put(new THREE.SphereGeometry(0.05, 6, 4), lam("#D4571F"), x, 0.575, z);
      }
      break;
    }

    case "caviar": {
      // the showpiece: a gunkan with a gold rim, a heap of black caviar, a flake of gold leaf and a little herb
      gunkan(0.36, 0.2);
      put(ringGeo(1.06, 0.62, 0.25, 0.045, 0.03), goldMat, 0, 0.36, 0);
      g.add(
        heap(
          mound([
            { y: 0.255, n: 10, rx: 0.36, rz: 0.15, mid: [-0.15, 0.0, 0.15] },
            { y: 0.335, n: 7, rx: 0.23, rz: 0.09, mid: [0] },
            { y: 0.41, n: 3, rx: 0.1, rz: 0.03 },
          ]),
          0.052,
          topMat
        )
      );
      const leaf = put(new THREE.BoxGeometry(0.24, 0.012, 0.17), goldMat, 0.06, 0.47, 0.02);
      leaf.rotation.y = 0.55;
      const leaf2 = put(new THREE.BoxGeometry(0.12, 0.012, 0.09), goldMat, -0.22, 0.43, -0.06);
      leaf2.rotation.y = -0.4;
      const herb = lam("#5E9A4F");
      const h1 = put(new THREE.BoxGeometry(0.07, 0.01, 0.17), herb, 0.3, 0.43, 0.07);
      h1.rotation.set(0.0, 0.8, 0.5);
      const h2 = put(new THREE.BoxGeometry(0.07, 0.01, 0.15), herb, 0.34, 0.435, 0.0);
      h2.rotation.set(0.0, -0.5, -0.45);
      break;
    }
  }

  // ---------------------------------------------------------------- the marks of the nigiri kinds
  if (kind === "sake") {
    stripe(0.045, 0.46, -0.26, 0.5, CREAM, 0.85);
    stripe(0.045, 0.46, 0.0, 0.5, CREAM, 0.85);
    stripe(0.045, 0.46, 0.26, 0.5, CREAM, 0.85);
  } else if (kind === "ebi") {
    stripe(0.07, 0.5, -0.32, 0, "#AF3029");
    stripe(0.07, 0.5, 0, 0, "#AF3029");
    stripe(0.07, 0.5, 0.32, 0, "#AF3029");
  } else if (kind === "unagi") {
    stripe(0.04, 0.44, -0.3, -0.6, "#9D4310", 0.9);
    stripe(0.04, 0.44, -0.05, -0.6, "#9D4310", 0.9);
    stripe(0.04, 0.44, 0.2, -0.6, "#9D4310", 0.9);
  } else if (kind === "maguro") {
    stripe(0.03, 0.4, 0.12, 0.35, "#FFFCF0", 0.35);
  } else if (kind === "tamago") {
    const nori = box(0.2, SUSHI_H + 0.008, 0.74, lambert(INK), 0, (SUSHI_H + 0.008) / 2, 0);
    addEdges(nori, 0.2, CREAM);
    g.add(nori);
  } else if (kind === "ika") {
    // the criss-cross cuts of the squid
    for (const x of [-0.36, -0.12, 0.12, 0.36]) stripe(0.02, 0.5, x, 0.85, "#B9B19A", 0.8);
    for (const x of [-0.36, -0.12, 0.12, 0.36]) stripe(0.02, 0.5, x, -0.85, "#B9B19A", 0.8);
  } else if (kind === "wagyu") {
    // marbling, seared marks, a dollop of caviar, gold leaf and a chive
    stripe(0.025, 0.4, -0.38, 0.6, "#F3D9CF", 0.8);
    stripe(0.025, 0.36, -0.12, -0.5, "#F3D9CF", 0.8);
    stripe(0.025, 0.4, 0.3, 0.7, "#F3D9CF", 0.7);
    stripe(0.04, 0.46, -0.28, 0.5, "#3E2118", 0.8);
    stripe(0.04, 0.46, -0.02, 0.5, "#3E2118", 0.8);
    g.add(
      heap(
        mound([
          { y: SUSHI_H + 0.035, n: 5, rx: 0.09, rz: 0.07 },
          { y: SUSHI_H + 0.085, n: 1, rx: 0, rz: 0 },
        ]),
        0.042,
        lam("#22222B")
      ).translateX(0.2)
    );
    const leaf = put(new THREE.BoxGeometry(0.16, 0.012, 0.12), goldMat, -0.02, SUSHI_H + 0.012, 0.06);
    leaf.rotation.y = 0.4;
    const chive = put(new THREE.BoxGeometry(0.04, 0.012, 0.26), lam("#4E8A3F"), 0.38, SUSHI_H + 0.014, -0.02);
    chive.rotation.y = -0.7;
  }

  // dabs that appear when the sushi is dipped in wasabi / ume paste
  const dab = (color: string, x: number) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, 0.08, 6),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5, flatShading: true })
    );
    m.position.set(x, SUSHI_H + 0.04, 0.05);
    m.castShadow = true;
    m.visible = false;
    g.add(m);
    return m;
  };
  const wasabiDab = dab(SAUCE_DAB.wasabi, -0.3);
  const umeDab = dab(SAUCE_DAB.ume, 0.32);

  return { group: g, riceMat, topMat, riceBase, topBase, wasabiDab, umeDab };
}

// ---------------------------------------------------------------- misc
export function buildRipple() {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.0, 20),
    new THREE.MeshBasicMaterial({
      color: CREAM,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  return m;
}

/**
 * One piece of a nigiri for the craft mode: "rice" = just the pad of rice, "top" = just the slice (with its marks).
 * Both stand on y = 0, and they fit together exactly: rice + top = the finished nigiri.
 */
export function buildIngredient(part: "rice" | "top", kind: SushiKind) {
  const b = buildSushi(kind);
  const g = b.group;
  const rice: THREE.Object3D[] = [];
  g.traverse((o) => {
    if (o.userData.part === "rice") rice.push(o);
  });
  if (part === "top") {
    for (const r of rice) r.parent?.remove(r);
    for (const c of g.children) c.position.y -= RICE_H - 0.02 + 0.0;
  } else {
    const keep = new Set(rice);
    for (const c of [...g.children]) if (!keep.has(c)) g.remove(c);
  }
  b.wasabiDab.visible = false;
  b.umeDab.visible = false;
  return b;
}

// ---------------------------------------------------------------- craft mode: plates, stone and finishings
/** a small flat square plate for ingredients (craft mode) */
export function buildPlate(spec: BowlSpec) {
  const g = new THREE.Group();
  g.position.set(spec.x, 0, 0);
  const w = Math.min(1.5, spec.inner * 1.6);
  const body = box(w, PLATE_H, w, lambert(spec.color), 0, PLATE_H / 2, 0);
  g.add(addEdges(body, 0.45, "#1E2538"));
  // a thin lighter inset, like the glaze of a ceramic plate
  const inset = box(w * 0.82, 0.008, w * 0.82, lambert("#5A6788"), 0, PLATE_H + 0.004, 0);
  inset.castShadow = false;
  g.add(inset);
  return { group: g };
}

/** the empty plate of polished black stone to work on (craft mode) */
export function buildStone(spec: BowlSpec) {
  const g = new THREE.Group();
  g.position.set(spec.x, 0, 0);
  const w = spec.inner * 2;
  const d = 2.6;
  const mat = new THREE.MeshStandardMaterial({ color: "#0D0D10", roughness: 0.2, metalness: 0.2 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, STONE_H, d), mat);
  slab.position.y = STONE_H / 2;
  slab.castShadow = true;
  slab.receiveShadow = true;
  g.add(addEdges(slab, 0.5, "#6B6B76"));
  // a faint speckle in the stone
  const fleck = new THREE.MeshLambertMaterial({ color: "#B4B4C0", transparent: true, opacity: 0.22 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const m = box(0.025 + rnd() * 0.05, 0.004, 0.025 + rnd() * 0.04, fleck, (rnd() - 0.5) * (w - 0.3), STONE_H + 0.003, (rnd() - 0.5) * (d - 0.3));
    m.castShadow = false;
    g.add(m);
  }
  return { group: g };
}

export const FINISH_INFO: Record<FinishId, { name: string; color: string }> = {
  roe: { name: "Roe", color: "#D4571F" },
  caviar: { name: "Caviar", color: "#22222B" },
  gold: { name: "Gold leaf", color: "#D8B24A" },
  herb: { name: "Herb", color: "#5E9A4F" },
};

/** the finishing for the top of a sushi, standing on y = 0 and centred (a heap of roe, a flake of gold, a sprig...) */
export function buildFinishing(f: FinishId, scale = 1) {
  const g = new THREE.Group();
  const col = FINISH_INFO[f].color;
  const one = (m: THREE.Mesh) => {
    m.castShadow = true;
    g.add(m);
    return m;
  };
  if (f === "roe" || f === "caviar") {
    const r = f === "roe" ? 0.062 : 0.05;
    const mat = new THREE.MeshLambertMaterial({ color: col, flatShading: true });
    const pts: [number, number, number][] = [];
    const ring = (n: number, rad: number, y: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push([Math.cos(a) * rad, y, Math.sin(a) * rad * 0.8]);
      }
    };
    ring(6, 0.14, r);
    ring(3, 0.07, r * 2.15);
    pts.push([0, r * 3.1, 0]);
    pts.push([0, r, 0]);
    const geos = pts.map(([x, y, z]) => {
      const sp = new THREE.SphereGeometry(r, 6, 4);
      sp.translate(x, y, z);
      return sp;
    });
    const merged = mergeGeometries(geos, false)!;
    geos.forEach((q) => q.dispose());
    one(new THREE.Mesh(merged, mat));
  } else if (f === "gold") {
    const mat = new THREE.MeshLambertMaterial({ color: col, emissive: new THREE.Color("#6A4F10"), flatShading: true });
    const a = one(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.014, 0.2), mat));
    a.position.y = 0.007;
    a.rotation.y = 0.5;
    const b = one(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.11), mat));
    b.position.set(0.18, 0.02, 0.06);
    b.rotation.y = -0.4;
  } else {
    const mat = new THREE.MeshLambertMaterial({ color: col, flatShading: true });
    for (const [x, z, ry, rz] of [
      [-0.07, 0, 0.5, 0.5],
      [0.07, 0.02, -0.6, -0.5],
      [0, -0.06, 0.1, 0.1],
    ] as [number, number, number, number][]) {
      const l = one(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.26), mat));
      l.position.set(x, 0.06, z);
      l.rotation.set(0, ry, rz);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

/** a finishing as a loose piece for the craft mode (it lies on its plate until it is put on a sushi) */
export function buildFinishItem(f: FinishId) {
  const group = buildFinishing(f, 1.5);
  return {
    group,
    riceMat: new THREE.MeshLambertMaterial(),
    topMat: new THREE.MeshLambertMaterial(),
    riceBase: new THREE.Color("#FFFFFF"),
    topBase: new THREE.Color(FINISH_INFO[f].color),
    wasabiDab: new THREE.Mesh(),
    umeDab: new THREE.Mesh(),
  };
}
