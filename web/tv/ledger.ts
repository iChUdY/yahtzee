/** Right scorecard ledger and top blue-gold header. 1:1 port of TvLedger.kt & TvCopy.kt. */
import { argb, drawText, fillRounded, linearGrad, strokeRounded, vGrad } from './ink';
import type { TvAward, TvSeat, TvState } from './motion';

export const TV_COPY_CS = {
  bonus: 'Bonus',
  upper: 'Horní část',
  extra: 'Bonus za Yahtzee',
  lower: 'Dolní část',
  total: 'Celkem',
  pause: 'Pauza',
  remaining: 'Zbývá hodů',
  shake: 'Zatřes kelímkem a hoď kostkami.',
  roll: 'Hod kostkami',
  ready: 'Vyber kostky, které si necháš, nebo zapiš body.',
  record: 'Vyber políčko pro zápis bodů.',
  keep: 'Odložit kostku',
  back: 'Vrátit kostku',
  categories: [
    'Jedničky', 'Dvojky', 'Trojky', 'Čtyřky', 'Pětky', 'Šestky',
    'Trojice', 'Čtveřice', 'Full house', 'Malá postupka', 'Velká postupka', 'Yahtzee', 'Šance',
  ],
};

export function tvHint(s: TvState): string {
  if (s.note.trim()) return s.note;
  if (s.roll !== null) return TV_COPY_CS.roll;
  if (s.focus >= 6 && s.focus <= 18) {
    const i = s.focus - 6;
    const v = s.eligible[i] ?? -1;
    return TV_COPY_CS.categories[i] + (v >= 0 ? ': ' + v : '');
  }
  if (s.focus >= 1 && s.focus <= 5) {
    return s.held[s.focus - 1] ? TV_COPY_CS.back : TV_COPY_CS.keep;
  }
  if (s.focus === 19) return TV_COPY_CS.pause;
  if (s.rolls === 0) return TV_COPY_CS.shake;
  if (s.rolls >= 3 || s.held.every(Boolean)) return TV_COPY_CS.record;
  return TV_COPY_CS.ready;
}

const PLAYER_COLORS = [0xb92329, 0x217434, 0x193e90, 0x6e2595, 0xb95617, 0x206975];
const PIP_ROWS = [
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];
export const LEDGER_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 11];

export class TvLedger {
  static panelLeft(width: number): number {
    return width - 329 - Math.max(0, Math.min(392, width - 1024)) * 0.085;
  }

  cell(slot: number): number {
    return LEDGER_ORDER[slot] + 6;
  }

  cellX(slot: number): number {
    return slot < 9 ? 72 + 88 * (slot % 3) : 50 + 73 * (slot - 9);
  }

  cellY(slot: number): number {
    if (slot <= 2) return 39;
    if (slot <= 5) return 125;
    if (slot <= 8) return 279;
    return 366;
  }

  private seatColor(seat: TvSeat, index: number): number {
    const supplied = seat.color & 0xffffff;
    return supplied === 0 ? PLAYER_COLORS[index % PLAYER_COLORS.length] : supplied;
  }

  drawLedger(g: CanvasRenderingContext2D, s: TvState, w: number, y: number, slide: number): void {
    const seat = s.seats[s.active];
    if (!seat) return;
    const focus = s.focus >= 6 && s.focus <= 18 ? s.focus : -1;
    const sx = TvLedger.panelLeft(w) + slide * 364;
    g.save();
    g.translate(sx, y);

    const base = this.seatColor(seat, s.active);
    fillRounded(g, 1, 1, 317, 625, 9, argb(0x67271012));
    fillRounded(
      g, 2, 2, 316, 623, 8,
      linearGrad(g, 0, 0, 263, 567, 0xc9140a10, (0xa0000000 | base) >>> 0, (0xbc000000 | base) >>> 0, 0xae130a06)
    );
    strokeRounded(g, 3, 3, 314, 621, 7, 0xffcc9343, 1.6);
    strokeRounded(g, 5, 5, 310, 617, 6, 0xe42d0f0b, 1.5);

    for (let slot = 0; slot < 13; slot++) {
      const category = LEDGER_ORDER[slot];
      const x = this.cellX(slot);
      const cy = this.cellY(slot);
      const written = seat.scores[category] ?? -1;
      const predicted = s.roll === null ? (s.eligible[category] ?? -1) : -1;
      this.badge(g, x, cy, category, written, predicted, category + 6 === focus);
    }

    const upperDone = seat.scores.slice(0, 6).every((v) => v >= 0);
    this.box(g, 14, 184, 113, 52, TV_COPY_CS.bonus, seat.bonus > 0 || upperDone ? String(seat.bonus) : '–');
    this.box(g, 134, 184, 172, 52, TV_COPY_CS.upper, String(seat.upper));
    this.box(g, 58, 421, 204, 55, TV_COPY_CS.extra, `${Math.floor(seat.joker / 100)}   ·   ${seat.joker}`);
    this.box(g, 58, 491, 204, 54, TV_COPY_CS.lower, String(seat.lower));

    fillRounded(g, 13, 563, 294, 45, 5, vGrad(g, 563, 45, 0xff481e12, 0xf0170b0b, 0xf62a1610));
    strokeRounded(g, 13, 563, 294, 45, 5, 0xffbe8945, 1.45);
    drawText(g, TV_COPY_CS.total, 123, 592, 20, 0xfffff3df, 180);
    drawText(g, String(seat.total), 254, 594, 29, 0xffffcc54, 81);
    g.restore();
  }

  private badge(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    index: number,
    stored: number,
    possible: number,
    focus: boolean
  ): void {
    const locked = stored >= 0;
    const good = !locked && possible > 0;
    if (focus) {
      fillRounded(g, x - 34, y - 33, 68, 89, 8, argb(0xff3b2117));
      strokeRounded(g, x - 34, y - 33, 68, 89, 8, 0xffffcf57, 3.8);
    }
    this.plate(g, x, y, index, good);
    if (locked) fillRounded(g, x - 26, y - 26, 52, 52, 8, argb(0xb5120c0d));
    const value = locked ? String(stored) : good || (focus && possible === 0) ? String(possible) : '–';
    drawText(g, value, x, y + (good ? 50 : 48), good ? 22 : 19, locked ? 0xffffc447 : 0xfffff8e8, 65);
  }

  private plate(g: CanvasRenderingContext2D, x: number, y: number, index: number, good: boolean): void {
    fillRounded(g, x - 27, y - 26, 54, 55, 8, argb(0xff3b170b));
    fillRounded(g, x - 26, y - 26, 52, 52, 8, vGrad(g, y - 26, 52, 0xffae4c10, 0xffffcb65, 0xffffeeb5, 0xffde8622));
    fillRounded(g, x - 24, y - 24, 48, 48, 6, vGrad(g, y - 24, 48, 0xffe08020, 0xffffd883, 0xffffecbe, 0xffffbe47));
    if (good) {
      strokeRounded(g, x - 26, y - 26, 52, 52, 8, 0xff422319, 6.6);
      strokeRounded(g, x - 26, y - 26, 52, 52, 8, 0xfffff0d2, 3.8);
    } else {
      strokeRounded(g, x - 26, y - 26, 52, 52, 8, 0xffc38947, 1.2);
    }
    if (index < 6) {
      for (const pip of PIP_ROWS[index]) {
        const a = x + ((pip % 3) - 1) * 15;
        const b = y + (Math.floor(pip / 3) - 1) * 15;
        g.beginPath();
        g.arc(a, b + 1.15, 5.75, 0, Math.PI * 2);
        g.fillStyle = argb(0xaafff6d8);
        g.fill();
        g.beginPath();
        g.arc(a, b, 5.5, 0, Math.PI * 2);
        g.fillStyle = argb(0xff39180b);
        g.fill();
      }
    } else {
      this.symbol(g, x, y, index, 0xff431f0e);
    }
  }

  private symbol(g: CanvasRenderingContext2D, x: number, y: number, i: number, dark: number): void {
    if (i === 8) {
      g.beginPath();
      g.moveTo(x - 20, y + 1);
      g.lineTo(x, y - 18);
      g.lineTo(x + 20, y + 1);
      g.lineTo(x + 15, y + 1);
      g.lineTo(x + 15, y + 17);
      g.lineTo(x + 5, y + 17);
      g.lineTo(x + 5, y + 4);
      g.lineTo(x - 5, y + 4);
      g.lineTo(x - 5, y + 17);
      g.lineTo(x - 15, y + 17);
      g.lineTo(x - 15, y + 1);
      g.closePath();
      g.fillStyle = argb(dark);
      g.fill();
    } else if (i === 9 || i === 10) {
      const r = i === 9 ? 10 : 15;
      g.strokeStyle = argb(dark);
      g.lineWidth = i === 9 ? 6 : 8;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(x - r, y + r);
      g.lineTo(x + r, y - r);
      g.moveTo(x - 0.43 * r, y - r);
      g.lineTo(x + r, y - r);
      g.lineTo(x + r, y + 0.43 * r);
      g.stroke();
    } else {
      const label = i === 6 ? '3×' : i === 7 ? '4×' : i === 11 ? 'Y!' : '?';
      drawText(g, label, x, y + 10, i === 12 ? 36 : 28, dark, 48, 0);
    }
  }

  private box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, title: string, value: string): void {
    fillRounded(g, x, y, w, h, 4, vGrad(g, y, h, 0xe50d080c, 0xc1281418, 0xc83c1d1a));
    strokeRounded(g, x, y, w, h, 4, 0xe4cda266, 1.2);
    drawText(g, title, x + w / 2, y + 19, 16, 0xfffff7e5, w - 7);
    drawText(g, value, x + w / 2, y + h - 7, 21, 0xffffca54, w - 8);
  }

  drawHeader(g: CanvasRenderingContext2D, s: TvState, w: number, flash: number, delta: TvAward | null): void {
    const pause = s.focus === 19;
    g.fillStyle = vGrad(g, 0, 91, 0xf10b284e, 0xeb254470, 0xfc131f3d);
    g.fillRect(0, 0, w, 91);
    g.fillStyle = argb(0xffdbac52);
    g.fillRect(0, 90, w, 3);

    fillRounded(g, 12, 7, 87, 76, 6, vGrad(g, 7, 76, 0xff62686e, 0xff171819, 0xff080b0d));
    strokeRounded(g, 12, 7, 87, 76, 6, pause ? 0xffffd061 : 0xff969c9b, pause ? 4 : 1.4);
    if (s.spectator) {
      // Back/Leave arrow for spectator.
      g.strokeStyle = argb(0xfff9f7ef);
      g.lineWidth = 4.5;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(68, 33);
      g.lineTo(42, 33);
      g.moveTo(52, 22);
      g.lineTo(41, 33);
      g.lineTo(52, 44);
      g.stroke();
      drawText(g, 'Odejít', 55, 73, 17, 0xffebecea, 80);
    } else {
      for (let i = 0; i < 2; i++) {
        fillRounded(g, 38 + i * 22, 16, 13, 34, 2, vGrad(g, 16, 34, 0xfff9f7ef, 0xffa6a19b));
      }
      drawText(g, TV_COPY_CS.pause, 55, 73, 17, 0xffebecea, 80);
    }

    const n = Math.max(1, s.seats.length);
    const step = Math.min(235, (w - 128) / n);
    const slot = step - 6;
    const avatarSize = Math.min(66, step * 0.29);

    for (let i = 0; i < s.seats.length; i++) {
      const seat = s.seats[i];
      const active = s.active === i;
      const x = w - 12 - (n - i) * step;
      const ch = this.seatColor(seat, i);
      if (active) fillRounded(g, x - 5, 2, slot + 10, 86, 11, argb(0xccf8bc42));
      const fullCh = (0xff000000 | ch) >>> 0;
      fillRounded(g, x, 6, slot, 78, 7, vGrad(g, 6, 78, fullCh, fullCh, 0xff09090a));
      strokeRounded(g, x, 6, slot, 78, 7, active ? 0xffffedaa : 0xff928472, active ? 3 : 1.5);
      fillRounded(g, x + 3, 9, slot - 6, 29, 5, argb(0x24ffffff));

      const ay = 45 - avatarSize / 2;
      fillRounded(g, x + 7, ay, avatarSize, avatarSize, 4, argb(0x8fc8d6e4));
      const ax = x + 7 + avatarSize / 2;
      if (seat.bot) {
        fillRounded(g, ax - avatarSize * 0.36, ay + avatarSize * 0.27, avatarSize * 0.72, avatarSize * 0.52, 6, argb(0xfff3efdf));
        g.strokeStyle = argb(0xfff9edba);
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(ax, ay + avatarSize * 0.16);
        g.lineTo(ax, ay + avatarSize * 0.35);
        g.stroke();
        g.fillStyle = argb(0xff384a60);
        for (const j of [-1, 1]) {
          g.beginPath();
          g.arc(ax + j * avatarSize * 0.15, 45, avatarSize * 0.067, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        g.fillStyle = argb(0xffe9eff2);
        g.beginPath();
        g.arc(ax, ay + avatarSize * 0.34, 0.204 * avatarSize, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(ax, ay + avatarSize * 0.74, avatarSize * 0.37, avatarSize * 0.18, 0, 0, Math.PI * 2);
        g.fill();
      }

      const mx = x + 7 + avatarSize + (slot - avatarSize - 7) / 2;
      const maxW = slot - avatarSize - 16;
      drawText(g, seat.name, mx, 37, step < 180 ? 18 : 22, seat.present ? 0xffffffff : 0xffccd1d9, maxW);
      const bump = delta?.seat === i ? flash : 0;
      drawText(g, String(seat.total), mx, 69, 28 + bump * 5, 0xffffcc5d, maxW);
    }
  }
}
