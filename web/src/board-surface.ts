// The room's own board in 3D (Q164): the meeting room's whiteboard, the office whiteboard and the tavern's table map show the
// board live as their texture. No new mesh: the surface's material swaps its idle picture for the board while it has shapes.
import * as THREE from 'three';
import type { Item } from '../../src/board';
import { drawBoard, type BoardEnv } from './board-draw';
import type { Display, Surface } from './rooms';

/** The board for the scene: its shapes, the drawing that left it so (`n`), who drew it, and whether it is newer than the last file. */
export type Drawing = { n: number; items: Item[]; by: string; newest: boolean; env: BoardEnv };

/** Texture pixels on the long side: the CRT shows 240 rows, so more would only spend video memory. */
const LONG = 256;

export class BoardSurface {
  private canvas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private idle: THREE.Texture | null;
  private mat: THREE.MeshLambertMaterial;
  private key = '';
  /** For the camera operator's shot of the board (the same framing as the room's display). */
  readonly display: Display;

  constructor(readonly surface: Surface) {
    const a = surface.w / surface.h, long = surface.px ?? LONG;
    this.canvas.width = Math.round(a >= 1 ? long : long * a);
    this.canvas.height = Math.round(a >= 1 ? long / a : long);
    const t = this.tex = new THREE.CanvasTexture(this.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    this.mat = surface.mesh.material as THREE.MeshLambertMaterial;
    this.idle = this.mat.map;
    this.display = { plane: surface.mesh, w: surface.w, h: surface.h, glow: false, bg: '', ink: '' };
  }

  /** Shows the board (or the idle picture when it is empty). True when it changed. */
  show(d: Drawing | null) {
    const key = d?.items.length ? String(d.n) : '';
    if (key === this.key) return false;
    this.key = key;
    // A map lying under the candles takes more light than a wall: a little darker, so its lines do not wash out.
    this.mat.color.setScalar(key && this.surface.flat ? 0.75 : 1);
    if (!key) {
      this.mat.map = this.idle;
      this.mat.needsUpdate = true;
      return true;
    }
    const { width: w, height: h } = this.canvas, g = this.canvas.getContext('2d')!;
    const paint = () => {
      if (this.key !== key) return;
      drawBoard(g, { x: 0, y: 0, w, h }, d!.items, d!.env, { paper: this.surface.paper, bold: true, then: paint });
      this.tex.needsUpdate = true;
    };
    paint();
    if (this.mat.map !== this.tex) { this.mat.map = this.tex; this.mat.needsUpdate = true; }
    return true;
  }
}
