import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { buildSushi, disposeTree, type SushiKind } from "./models";

const W = 384;
const H = 256;
const cache = new Map<SushiKind, string>();

/**
 * Line art of each sushi for the menu card, seen from the side: black outlines on white, with the hidden lines
 * removed (every surface is filled with white, the edges are drawn on top as thick lines). Drawn once, then cached.
 */
export function sushiLineArt(kinds: SushiKind[]): Record<string, string> {
  const todo = kinds.filter((k) => !cache.has(k));
  if (todo.length) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      renderer.setClearColor(0xffffff, 1);

      const cam = new THREE.OrthographicCamera(-0.74, 0.74, 0.493, -0.493, 0.1, 30);
      cam.position.set(0.9, 1.55, 5.5);
      cam.lookAt(0, 0.3, 0);
      cam.updateMatrixWorld(true);

      const fill = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const lineMat = new LineMaterial({ color: 0x000000, linewidth: 4.2 });
      lineMat.resolution.set(W, H);

      for (const k of todo) {
        const s = buildSushi(k);
        s.group.rotation.y = -0.12;
        s.group.updateMatrixWorld(true);

        // the edges of every visible surface, in world space
        const pts: number[] = [];
        const v = new THREE.Vector3();
        s.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if ((o as THREE.LineSegments).isLineSegments) {
            o.visible = false; // the thin outlines of the game itself
            return;
          }
          if (!m.isMesh || !o.visible) return;
          const eg = new THREE.EdgesGeometry(m.geometry, 42);
          const pos = eg.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            pts.push(v.x, v.y, v.z);
          }
          eg.dispose();
          m.material = fill;
        });
        // hide what the game keeps invisible (the sauce dabs)
        const geo = new LineSegmentsGeometry();
        geo.setPositions(pts);
        const lines = new LineSegments2(geo, lineMat);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xffffff);
        scene.add(s.group);
        scene.add(lines);
        renderer.render(scene, cam);
        cache.set(k, canvas.toDataURL("image/png"));

        scene.remove(s.group);
        scene.remove(lines);
        geo.dispose();
        // the white fill is shared, so it must survive disposeTree of the group
        s.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.material = new THREE.MeshBasicMaterial();
        });
        disposeTree(s.group);
      }
      fill.dispose();
      lineMat.dispose();
    } catch {
      /* no WebGL: the card shows only the ingredients */
    } finally {
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
  }
  const out: Record<string, string> = {};
  for (const k of kinds) {
    const u = cache.get(k);
    if (u) out[k] = u;
  }
  return out;
}
