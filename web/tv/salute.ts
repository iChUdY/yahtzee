/** Fullscreen Yahtzee celebration with 3 tiers, spectral rays, bevelled gold lettering, confetti & +100 bonus. 1:1 port of TvSalute.kt. */
import { argb, drawText } from './ink';

export interface TvSaluteEvent {
  id: number;
  count: number;
  tier: number;
  duration: number;
  began: number;
}

const COLOURS = [0xffffcf38, 0xffff5227, 0xff92ecff, 0xffffffff, 0xffffa52b];

function ramp(ms: number, at: number, length: number): number {
  return Math.max(0, Math.min(1, (ms - at) / length));
}

function ease(x: number): number {
  const u = 1 - x;
  return 1 - u * u * u;
}

let cachedRays: HTMLCanvasElement | null = null;

function ensureRays(): HTMLCanvasElement {
  if (cachedRays) return cachedRays;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d')!;
  g.translate(512, 512);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 512);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.14, argb(0xddfff5fa));
  grad.addColorStop(0.38, argb(0x999cafff));
  grad.addColorStop(0.51, argb(0x8b6dffec));
  grad.addColorStop(0.59, argb(0x9484ff37));
  grad.addColorStop(0.68, argb(0xbfffba12));
  grad.addColorStop(0.78, argb(0xe0ff1700));
  grad.addColorStop(1, argb(0x00ff0000));
  g.fillStyle = grad;
  g.globalAlpha = 104 / 255;
  g.beginPath();
  g.arc(0, 0, 512, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = grad;
  for (let i = 0; i < 360; i++) {
    g.globalAlpha = (i % 15 === 0 ? 255 : 75 + ((i * 79) % 171)) / 255;
    g.lineWidth = i % 15 === 0 ? 9 : 3.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 512);
    g.stroke();
    g.rotate(Math.PI / 180);
  }
  cachedRays = c;
  return c;
}

export class TvSalute {
  private lettering: HTMLCanvasElement | null = null;
  private lastCount = 0;
  private title = '';
  private stretch = 1;

  draw(
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    event: TvSaluteEvent,
    bonus: number,
    age: number,
    light: boolean
  ): void {
    const ms = age;
    const end = 1 - ramp(ms, event.duration - 410, 410);
    const dark = ramp(ms, 0, 270) * end;
    g.fillStyle = `rgba(6,3,23,${((dark * 187) / 255).toFixed(4)})`;
    g.fillRect(0, 0, w, h);
    if (ms < 205) return;

    const impact = ramp(ms, 205, 350);
    const pop = ease(impact);
    const pulse = Math.sin(Math.PI * ramp(ms, 400, 360));
    const unit = Math.min(h / 768, w / 1024);

    g.save();
    g.translate(w * 0.5, h * 0.5);
    g.scale(unit, unit);

    // Spectral rays burst.
    g.save();
    const radius = 90 + pop * 293 + 33 * pulse + ms * 0.012;
    g.rotate((ms * 0.011 * Math.PI) / 180);
    g.scale(radius / 512, radius / 512);
    g.globalAlpha = Math.max(0, Math.min(1, end * pop));
    g.drawImage(ensureRays(), -512, -512);
    g.restore();

    const launch = ramp(ms, 255, 300);
    this.particles(g, event.tier, ms, end, light);

    if (launch > 0) {
      g.save();
      g.translate(0, 220 * (1 - ease(launch)) - (bonus > 0 ? 30 : 0));
      g.rotate(((-10 + 16 * (launch - 1) + 2 * Math.sin(ms * 0.002)) * Math.PI) / 180);
      const size = (0.08 + 0.92 * ease(launch) + 0.145 * pulse + 0.026 * Math.sin(ms * 0.005)) * Math.min(w / unit / 1290, 1.15);
      g.scale(size, size);
      this.word(g, event.count, end * launch);
      const sweep = ramp(ms, 470, 1050);
      if (sweep < 1) {
        this.star(g, -425 + 850 * sweep, 12 - 60 * sweep, 178, end * Math.sin(sweep * Math.PI));
      }
      g.restore();

      const pay = ramp(ms, 770, 250);
      if (bonus > 0 && pay > 0) {
        const y = 197 + 54 * (1 - ease(pay));
        const alpha = Math.floor(end * pay * 255);
        drawText(g, `+${bonus} bonus`, 0, y, 58, ((alpha << 24) | 0xffe154) >>> 0, 570, 5);
      }
    }

    const flash = Math.sin(Math.PI * ramp(ms, 420, 345));
    if (flash > 0) this.star(g, -102, -14, 370 * flash, flash);
    g.restore();
  }

  private word(g: CanvasRenderingContext2D, count: number, opacity: number): void {
    if (count !== this.lastCount || !this.lettering) {
      this.lastCount = count;
      this.title = count === 1 ? 'Yahtzee!' : `${count}. Yahtzee!`;
      if (!this.lettering) {
        this.lettering = document.createElement('canvas');
        this.lettering.width = 1434;
        this.lettering.height = 426;
      }
      const lg = this.lettering.getContext('2d')!;
      lg.clearRect(0, 0, 1434, 426);
      lg.save();
      lg.scale(1.5, 1.5);
      lg.translate(478, 126);
      lg.font = '900 178px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      lg.textAlign = 'center';
      lg.textBaseline = 'alphabetic';
      lg.lineJoin = 'round';
      this.stretch = Math.min(1.12, 790 / Math.max(1, lg.measureText(this.title).width));
      lg.transform(this.stretch, 0, -0.11 * this.stretch, 1.12, 0, 0);

      lg.lineWidth = 10;
      lg.strokeStyle = argb(0xff410400);
      lg.fillStyle = argb(0xff410400);
      lg.strokeText(this.title, 8, 80);
      lg.fillText(this.title, 8, 80);

      lg.lineWidth = 6;
      for (let i = 8; i >= 0; i--) {
        const col = (0xffab0300 + ((8 - i) * 10 << 16)) >>> 0;
        lg.strokeStyle = argb(col);
        lg.fillStyle = argb(col);
        lg.strokeText(this.title, i, 54 + i * 3);
        lg.fillText(this.title, i, 54 + i * 3);
      }

      lg.strokeStyle = argb(0xff871300);
      lg.fillStyle = argb(0xff871300);
      lg.strokeText(this.title, 0, 54);
      lg.fillText(this.title, 0, 54);

      lg.lineWidth = 3.6;
      lg.strokeStyle = '#ffffff';
      lg.strokeText(this.title, 0, 54);

      const gold = lg.createLinearGradient(0, -84, 0, 58);
      gold.addColorStop(0, '#ffffff');
      gold.addColorStop(0.21, argb(0xffffee4d));
      gold.addColorStop(0.54, argb(0xffffb000));
      gold.addColorStop(0.56, argb(0xffffea16));
      gold.addColorStop(1, argb(0xffffc400));
      lg.fillStyle = gold;
      lg.fillText(this.title, 0, 54);
      lg.restore();
    }
    g.save();
    g.globalAlpha = Math.max(0, Math.min(1, opacity));
    g.drawImage(this.lettering, -478, -126, 956, 284);
    g.restore();
  }

  private star(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
    if (r < 1 || a < 0.01) return;
    g.save();
    g.translate(x, y);
    g.scale(r, r);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.035, '#ffffff');
    glow.addColorStop(0.12, argb(0xaffff5cb));
    glow.addColorStop(0.44, argb(0x43ffaa58));
    glow.addColorStop(1, 'rgba(255,170,88,0)');
    g.globalAlpha = Math.max(0, Math.min(1, a));
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = `rgba(255,249,227,${((220 * a) / 255).toFixed(4)})`;
    g.lineWidth = 0.012;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-0.6, 0);
    g.lineTo(0.6, 0);
    g.moveTo(0, -0.5);
    g.lineTo(0, 0.5);
    g.stroke();
    g.restore();
  }

  private particles(g: CanvasRenderingContext2D, tier: number, ms: number, end: number, light: boolean): void {
    const n = (light ? 12 : 42) * tier;
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const t = ramp(ms, 410 + (i % 3) * 340 + (i % 11) * 19, 1210 + (i % 7) * 152);
      if (t <= 0 || t >= 1) continue;
      const a = i * 2.399963;
      const speed = 260 + ((i * 53) % 545);
      const r = speed * (1 - (1 - t) * (1 - t));
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.73 + 350 * t * t - 80 * t;
      const opacity = end * (1 - t * t);
      if (i % 4 === 0) {
        this.star(g, x, y, 55 + 42 * Math.sin(i + ms * 0.017), opacity);
      } else {
        const streak = (1 - ramp(t, 0.08, 0.24)) * 56;
        const baseCol = COLOURS[i % 5] & 0xffffff;
        const alpha = Math.floor(255 * Math.max(0, Math.min(1, opacity)));
        g.strokeStyle = argb(((alpha << 24) | baseCol) >>> 0);
        g.lineWidth = streak > 0 ? 2.5 : 6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * streak + 10 * Math.cos(i + t * 24), y + Math.sin(a) * streak + 14 * Math.sin(i + t * 17));
        g.stroke();
      }
    }
  }
}
