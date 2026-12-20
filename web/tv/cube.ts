/** Solid rounded 3D cube body with zero seams between faces. 1:1 port of TvCube.kt (release 1.2.1/1.2.2). */

export interface BasisLike {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
}

export class TvLight {
  constructor(
    readonly x: number,
    readonly y: number,
    readonly z: number,
    private readonly facingArr: number[],
    private readonly toneArr: number[]
  ) {}

  get shade(): number {
    return this.toneArr[0];
  }

  get glint(): number {
    return this.toneArr[this.toneArr.length - 1];
  }

  tone(c: number): number {
    return this.between(this.facingArr, this.toneArr, c);
  }

  facing(t: number): number {
    return this.between(this.toneArr, this.facingArr, t);
  }

  private between(from: number[], to: number[], value: number): number {
    let i = 1;
    while (i < from.length - 1 && value > from[i]) i++;
    const k = Math.max(0, Math.min(1, (value - from[i - 1]) / (from[i] - from[i - 1])));
    return to[i - 1] + (to[i] - to[i - 1]) * k;
  }

  static readonly TABLE = new TvLight(-0.15, 0.262, 0.953, [-0.5, 0, 1], [38, 55, 241]);
  static readonly ROOM = new TvLight(
    -0.221, 0.251, 0.943,
    [-0.5, 0, 0.3, 0.55, 0.8, 0.9, 1],
    [84, 132, 170, 206, 240, 248, 255]
  );
}

const CAMERA = 6.4;
const BEVEL = 0.12;
const N = 48;
const COS = Float32Array.from({ length: N }, (_, i) => Math.cos((i * 2 * Math.PI) / N));
const SIN = Float32Array.from({ length: N }, (_, i) => Math.sin((i * 2 * Math.PI) / N));

export class TvCube {
  private readonly corners = new Float32Array(8 * 7);
  private axes!: BasisLike;
  private side = 0;
  private started = false;
  private nx = 0;
  private ny = 0;
  private nz = 0;
  private curCorner = 0;

  constructor(private readonly light: TvLight) {}

  draw(g: CanvasRenderingContext2D, axes: BasisLike, side: number, fine: boolean): void {
    this.turn(axes);
    this.side = side;
    this.outline(g, 0, 0, 1, 0, true);
    this.fill(g, this.light.shade);
    const steps = fine ? 56 : Math.max(8, Math.min(14, Math.floor(BEVEL * side)));
    const step = (this.light.glint - this.light.shade) / steps;
    for (let k = 1; k <= steps; k++) {
      const tone = this.light.shade + step * k;
      this.outline(g, this.light.x, this.light.y, this.light.z, this.light.facing(tone - step * 0.5), false);
      this.fill(g, tone);
    }
  }

  private fill(g: CanvasRenderingContext2D, tone: number): void {
    const t = Math.floor(tone);
    g.fillStyle = `rgb(${t},${t},${Math.min(255, t + 8)})`;
    g.fill();
  }

  private turn(axes: BasisLike): void {
    this.axes = axes;
    for (let o = 0; o < 8; o++) {
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < 3; i++) {
        const s = ((o >> i) & 1) === 1 ? 0.5 - BEVEL : BEVEL - 0.5;
        x += axes.x[i] * s;
        y += axes.y[i] * s;
        z += axes.z[i] * s;
      }
      const d = Math.sqrt(x * x + y * y + (CAMERA - z) * (CAMERA - z));
      const idx = o * 7;
      this.corners[idx] = x;
      this.corners[idx + 1] = y;
      this.corners[idx + 2] = z;
      this.corners[idx + 3] = -x / d;
      this.corners[idx + 4] = -y / d;
      this.corners[idx + 5] = (CAMERA - z) / d;
      this.corners[idx + 6] = BEVEL / d;
    }
  }

  private outline(
    g: CanvasRenderingContext2D,
    dx: number, dy: number, dz: number,
    c: number, horizon: boolean
  ): void {
    const flat = Math.hypot(dx, dy);
    const ux = flat > 0.001 ? dy / flat : 1;
    const uy = flat > 0.001 ? -dx / flat : 0;
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    g.beginPath();
    this.started = false;
    this.sample(N - 1, dx, dy, dz, c, s, ux, uy, horizon);
    for (let k = 0; k < N; k++) {
      const ax = this.nx, ay = this.ny, az = this.nz;
      let at = this.curCorner;
      this.sample(k, dx, dy, dz, c, s, ux, uy, horizon);
      while (at !== this.curCorner) {
        let first = 2;
        let axis = 0;
        for (let i = 0; i < 3; i++) {
          if (((at ^ this.curCorner) >> i) & 1) {
            const p = Math.abs(ax * this.axes.x[i] + ay * this.axes.y[i] + az * this.axes.z[i]);
            const q = Math.abs(this.nx * this.axes.x[i] + this.ny * this.axes.y[i] + this.nz * this.axes.z[i]);
            const t = p + q > 0 ? p / (p + q) : 0;
            if (t < first) { first = t; axis = i; }
          }
        }
        const x = ax + (this.nx - ax) * first;
        const y = ay + (this.ny - ay) * first;
        const z = az + (this.nz - az) * first;
        const l = Math.sqrt(x * x + y * y + z * z) || 1;
        this.point(g, x / l, y / l, z / l, at);
        at ^= 1 << axis;
        this.point(g, x / l, y / l, z / l, at);
      }
      this.point(g, this.nx, this.ny, this.nz, this.curCorner);
    }
    g.closePath();
  }

  private sample(
    k: number, dx: number, dy: number, dz: number,
    c: number, s: number, ux: number, uy: number, horizon: boolean
  ): void {
    const a = COS[k] * s, b = SIN[k] * s;
    const x = dx * c + ux * a - dz * uy * b;
    const y = dy * c + uy * a + dz * ux * b;
    const z = dz * c + (dx * uy - dy * ux) * b;
    this.curCorner = this.cornerOf(x, y, z);
    this.slide(x, y, z, horizon);
    const moved = this.cornerOf(this.nx, this.ny, this.nz);
    if (moved !== this.curCorner) {
      this.curCorner = moved;
      this.slide(x, y, z, horizon);
    }
  }

  private cornerOf(x: number, y: number, z: number): number {
    let o = 0;
    for (let i = 0; i < 3; i++) {
      if (x * this.axes.x[i] + y * this.axes.y[i] + z * this.axes.z[i] >= 0) o |= 1 << i;
    }
    return o;
  }

  private slide(x: number, y: number, z: number, horizon: boolean): void {
    const i = this.curCorner * 7;
    const cx = this.corners[i + 3], cy = this.corners[i + 4], cz = this.corners[i + 5], t = this.corners[i + 6];
    const q = x * cx + y * cy + z * cz;
    if (!horizon && q >= t) {
      this.nx = x; this.ny = y; this.nz = z;
      return;
    }
    const mx = x - cx * q, my = y - cy * q, mz = z - cz * q;
    const w = Math.sqrt(1 - t * t) / Math.max(1e-6, Math.sqrt(mx * mx + my * my + mz * mz));
    this.nx = mx * w + cx * t;
    this.ny = my * w + cy * t;
    this.nz = mz * w + cz * t;
  }

  private point(g: CanvasRenderingContext2D, x: number, y: number, z: number, o: number): void {
    const i = o * 7;
    const scale = (this.side * CAMERA) / (CAMERA - this.corners[i + 2] - BEVEL * z);
    const px = (this.corners[i] + BEVEL * x) * scale;
    const py = -(this.corners[i + 1] + BEVEL * y) * scale;
    if (this.started) g.lineTo(px, py);
    else g.moveTo(px, py);
    this.started = true;
  }
}
