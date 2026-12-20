/** 3D projected rounded cube with recessed pips, lighting, drop shadow and focus ring. 1:1 port of TvDice.kt. */
import { argb } from './ink';

export interface TvPose {
  x: number;
  y: number;
  size: number;
  face: number;
  pitch: number;
  yaw: number;
  turn: number;
  lift: number;
}

const CAMERA = 6.4;
const SHADOW = 80;

class TvBasis {
  x = new Float32Array(3);
  y = new Float32Array(3);
  z = new Float32Array(3);

  set(face: number, pitch: number, yaw: number, turn: number): void {
    const a = Math.cos(pitch), b = Math.sin(pitch);
    const c = Math.cos(yaw), d = Math.sin(yaw);
    const e = Math.cos(turn), f = Math.sin(turn);
    const ix = face === 3 ? -3 : face === 4 ? 3 : 1;
    const iy = face === 2 ? -3 : face === 5 ? 3 : face === 6 ? -2 : 2;
    const iz = face === 3 ? 1 : face === 4 ? -1 : face === 2 ? 2 : face === 5 ? -2 : face === 6 ? -3 : 3;
    this.axis(ix, e * c, f * c, -d);
    this.axis(iy, e * d * b - f * a, f * d * b + e * a, c * b);
    this.axis(iz, e * d * a + f * b, f * d * a - e * b, c * a);
  }

  private axis(index: number, dx: number, dy: number, dz: number): void {
    const i = Math.abs(index) - 1;
    const sign = index < 0 ? -1 : 1;
    this.x[i] = dx * sign;
    this.y[i] = dy * sign;
    this.z[i] = dz * sign;
  }

  number(i: number): number {
    const n = i === 0 ? 3 : i === 1 ? 2 : 1;
    return this.z[i] > 0 ? n : 7 - n;
  }
}

export class TvDice {
  private axes = new TvBasis();
  private u = 0;
  private v = 1;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private px = 0;
  private py = 0;
  private side = 0;

  draw(g: CanvasRenderingContext2D, pose: TvPose, focus: boolean): void {
    const h = pose.lift;
    g.save();
    g.translate(pose.x + 5 + h * 0.12, pose.y + 12 + h * 0.08);
    g.scale((pose.size * (0.81 + 0.002 * h)) / SHADOW, (pose.size * (0.76 + 0.002 * h)) / SHADOW);
    g.globalAlpha = Math.max(58, Math.min(240, 240 - h * 2)) / 255;
    const sh = g.createRadialGradient(0, 0, 0, 0, 0, SHADOW);
    sh.addColorStop(0, argb(0xb2080409));
    sh.addColorStop(0.6, argb(0x800b0305));
    sh.addColorStop(1, argb(0x000b0305));
    g.fillStyle = sh;
    g.beginPath();
    g.arc(0, 0, SHADOW, 0, Math.PI * 2);
    g.fill();
    g.restore();

    this.axes.set(pose.face, pose.pitch, pose.yaw, pose.turn);
    g.save();
    g.translate(pose.x, pose.y - h);
    this.side = pose.size * (1 + 0.0027 * h);

    if (focus) {
      g.beginPath();
      g.arc(0, 0, 0.8 * this.side, 0, Math.PI * 2);
      g.strokeStyle = argb(0xff542713);
      g.lineWidth = 0.062 * this.side;
      g.stroke();
      g.strokeStyle = argb(0xffffed87);
      g.lineWidth = 0.043 * this.side;
      g.stroke();
    }

    for (let pass = 0; pass <= 1; pass++) {
      for (let i = 0; i < 3; i++) {
        const sign = this.axes.z[i] >= 0 ? 1 : -1;
        const nz = this.axes.z[i] * sign;
        if (nz * CAMERA <= 0.5) continue;
        this.cx = this.axes.x[i] * sign * 0.5;
        this.cy = this.axes.y[i] * sign * 0.5;
        this.cz = nz * 0.5;
        this.u = (i + 1) % 3;
        this.v = (i + 2) % 3;

        if (pass === 0) {
          const grey = Math.floor(57 + nz * 100);
          g.fillStyle = `rgb(${grey},${grey + 1},${grey + 6})`;
          this.faceShape(g, 0.479, 0.045);
          g.fill();
          continue;
        }

        const k = Math.max(0, Math.min(0.83, 0.76 * nz + 0.42 * this.cy - 0.24 * this.cx));
        const tone = Math.floor(55 + k * 233);
        g.fillStyle = `rgb(${tone},${tone},${Math.min(255, tone + 8)})`;
        this.faceShape(g, 0.5, 0.112);
        g.fill();
        g.strokeStyle = argb(nz > 0.72 ? 0x8bffffff : 0x4ff0f6ff);
        g.lineWidth = 0.016 * this.side;
        g.stroke();

        if (nz < 0.15) continue;
        this.dots(g, this.axes.number(i));
        g.save();
        g.translate(0, 0.018 * this.side);
        g.fillStyle = argb(nz > 0.7 ? 0xa8ffffff : 0x50ece7e2);
        g.fill();
        g.restore();
        g.fillStyle = argb(nz > 0.75 ? 0xff211d24 : 0xff131216);
        g.fill();
      }
    }
    g.restore();
  }

  private project(a: number, b: number): void {
    const scale = (this.side * CAMERA) / (CAMERA - this.cz - this.axes.z[this.u] * a - this.axes.z[this.v] * b);
    this.px = (this.cx + this.axes.x[this.u] * a + this.axes.x[this.v] * b) * scale;
    this.py = -(this.cy + this.axes.y[this.u] * a + this.axes.y[this.v] * b) * scale;
  }

  private move(g: CanvasRenderingContext2D, a: number, b: number): void {
    this.project(a, b);
    g.moveTo(this.px, this.py);
  }

  private line(g: CanvasRenderingContext2D, a: number, b: number): void {
    this.project(a, b);
    g.lineTo(this.px, this.py);
  }

  private corner(g: CanvasRenderingContext2D, a: number, b: number, c: number, d: number): void {
    this.project(a, b);
    const p = this.px, q = this.py;
    this.project(c, d);
    g.quadraticCurveTo(p, q, this.px, this.py);
  }

  private faceShape(g: CanvasRenderingContext2D, s: number, radius: number): void {
    const t = s - radius;
    g.beginPath();
    this.move(g, -t, -s);
    this.line(g, t, -s);
    this.corner(g, s, -s, s, -t);
    this.line(g, s, t);
    this.corner(g, s, s, t, s);
    this.line(g, -t, s);
    this.corner(g, -s, s, -s, t);
    this.line(g, -s, -t);
    this.corner(g, -s, -s, -t, -s);
    g.closePath();
  }

  private dots(g: CanvasRenderingContext2D, n: number): void {
    const a = 0.276;
    g.beginPath();
    if (n % 2 === 1) this.pip(g, 0, 0);
    if (n >= 2) { this.pip(g, -a, -a); this.pip(g, a, a); }
    if (n >= 4) { this.pip(g, -a, a); this.pip(g, a, -a); }
    if (n === 6) { this.pip(g, -a, 0); this.pip(g, a, 0); }
  }

  private pip(g: CanvasRenderingContext2D, cx: number, cy: number): void {
    const r = 0.098;
    const d = r * 0.707107;
    const a = r * 0.414214;
    this.move(g, cx + r, cy);
    this.corner(g, cx + r, cy + a, cx + d, cy + d);
    this.corner(g, cx + a, cy + r, cx, cy + r);
    this.corner(g, cx - a, cy + r, cx - d, cy + d);
    this.corner(g, cx - r, cy + a, cx - r, cy);
    this.corner(g, cx - r, cy - a, cx - d, cy - d);
    this.corner(g, cx - a, cy - r, cx, cy - r);
    this.corner(g, cx + a, cy - r, cx + d, cy - d);
    this.corner(g, cx + r, cy - a, cx + r, cy);
    g.closePath();
  }
}
