import * as THREE from "three";

export interface Emitter {
  x: number;
  y: number;
  z: number;
  rate: number;
}

/** a wispy plume: many soft blobs along a curl, faded towards the edges */
function plumeTexture(seed: number) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  let s = seed * 7919 + 13;
  const r = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 30; i++) {
    const k = i / 30;
    const x = 64 + Math.sin(k * 5 + seed) * 16 * (0.3 + k) + (r() - 0.5) * 18;
    const y = 112 - k * 92 + (r() - 0.5) * 10;
    const rad = 13 + k * 12 + r() * 12;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(255,255,255,${0.2 + r() * 0.14})`);
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  g.globalCompositeOperation = "destination-in";
  const m = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  m.addColorStop(0, "rgba(0,0,0,1)");
  m.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = m;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface Part {
  sp: THREE.Sprite;
  life: number;
  max: number;
  x0: number;
  wind: number;
  vy: number;
  ph: number;
  s0: number;
  r0: number;
  peak: number;
}

const smooth = (a: number) => {
  const t = Math.min(1, Math.max(0, a));
  return t * t * (3 - 2 * t);
};

/** rising steam: curling plumes that speed up as they rise, swell, twist a little and fade out */
export class Steam {
  readonly group = new THREE.Group();
  private parts: Part[] = [];
  private acc: number[] = [];
  private tex: THREE.CanvasTexture[];
  private parent: THREE.Object3D;

  constructor(parent: THREE.Object3D, count = 120) {
    this.parent = parent;
    this.tex = [plumeTexture(1), plumeTexture(2), plumeTexture(3)];
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({
        map: this.tex[i % 3],
        transparent: true,
        depthWrite: false,
        opacity: 0,
        color: "#FFF4E6",
        fog: false,
      });
      const sp = new THREE.Sprite(m);
      sp.visible = false;
      this.group.add(sp);
      this.parts.push({ sp, life: 0, max: 1, x0: 0, wind: 0, vy: 0, ph: 0, s0: 1, r0: 0, peak: 0.3 });
    }
    parent.add(this.group);
  }

  dispose() {
    this.parent.remove(this.group);
    for (const p of this.parts) p.sp.material.dispose();
    this.tex.forEach((t) => t.dispose());
  }

  update(dt: number, t: number, emitters: Emitter[], on: boolean) {
    if (on) {
      while (this.acc.length < emitters.length) this.acc.push(0);
      emitters.forEach((e, i) => {
        this.acc[i] += e.rate * dt;
        while (this.acc[i] >= 1) {
          this.acc[i] -= 1;
          const p = this.parts.find((q) => q.life <= 0);
          if (!p) break;
          p.life = p.max = 2.6 + Math.random() * 1.7;
          p.sp.position.set(e.x + (Math.random() - 0.5) * 0.45, e.y, e.z + (Math.random() - 0.5) * 0.3);
          p.x0 = p.sp.position.x;
          p.vy = 0.5 + Math.random() * 0.35;
          p.wind = 0.03 + Math.random() * 0.1;
          p.ph = Math.random() * 6.28;
          p.s0 = 0.5 + Math.random() * 0.35;
          p.r0 = (Math.random() - 0.5) * 0.8;
          p.peak = 0.26 + Math.random() * 0.16;
          p.sp.visible = true;
        }
      });
    }
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sp.visible = false;
        continue;
      }
      const a = 1 - p.life / p.max; // 0 -> 1
      p.x0 += p.wind * dt;
      const curl =
        (Math.sin(t * 1.7 + p.ph + a * 5) + 0.55 * Math.sin(t * 3.1 + p.ph * 2 + a * 9)) * 0.13 * (0.25 + a * 1.3);
      p.sp.position.x = p.x0 + curl;
      p.sp.position.y += p.vy * (0.55 + 0.9 * a) * dt;
      const sc = p.s0 * (0.55 + 2.2 * Math.sqrt(a));
      p.sp.scale.set(sc * 0.8, sc * 1.25, 1);
      const m = p.sp.material as THREE.SpriteMaterial;
      m.rotation = p.r0 + Math.sin(t * 0.6 + p.ph) * 0.25;
      m.opacity = p.peak * smooth(a / 0.14) * Math.pow(1 - a, 1.7);
    }
  }
}
