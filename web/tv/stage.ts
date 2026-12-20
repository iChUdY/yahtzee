/** Full 1:1 TV Canvas stage with winter scenery, machined tray, fluted cup, 3D dice, scorecard ledger, hit-targets & keyboard nav. */
import type { View } from '../../public/controller-src/model';
import { argb, drawText, fillRounded, strokeRounded, vGrad } from './ink';
import { buildCupSprite, buildTraySprite, wellY } from './craft';
import { TvDice, type TvPose } from './dice';
import { LEDGER_ORDER, TV_COPY_CS, TvLedger, tvHint } from './ledger';
import { TvMotion, type TvAward, type TvState } from './motion';
import { TvSalute } from './salute';

export interface TvBoardCallbacks {
  onRoll: () => void;
  onHold: (index: number) => void;
  onScore: (category: number) => void;
  onPause: () => void;
  onToggleChat: () => void;
  onOpenReactions: () => void;
  onInspectSeat: (seatIndex: number) => void;
  onShake: (x: number, y: number, q: number) => void;
  onFocusSound: () => void;
}

let cachedTray: HTMLCanvasElement | null = null;
let cachedCup: HTMLCanvasElement | null = null;
let cachedWinter: HTMLImageElement | null = null;

function ensureAssets(onLoad: () => void): void {
  if (!cachedTray) cachedTray = buildTraySprite();
  if (!cachedCup) cachedCup = buildCupSprite();
  if (!cachedWinter) {
    const img = new Image();
    img.src = 'assets/art/winter.webp';
    img.onload = onLoad;
    cachedWinter = img;
  }
}

export class TvBoard {
  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly overlay: HTMLElement;
  private readonly ledgerOverlay: HTMLElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly chatBtn: HTMLButtonElement;
  private readonly cupBtn: HTMLButtonElement;
  private readonly dieBtns: HTMLButtonElement[] = [];
  private readonly scoreBtns: HTMLButtonElement[] = [];
  private readonly seatBtns: HTMLButtonElement[] = [];

  private readonly motion = new TvMotion();
  private readonly dice = new TvDice();
  private readonly ledger = new TvLedger();
  private readonly salute = new TvSalute();
  private readonly poses: TvPose[] = Array.from({ length: 5 }, () => ({
    x: 0, y: 0, size: 51, face: 0, pitch: 0, yaw: 0, turn: 0, tilt: 0, lift: 0,
  }));
  private readonly distant = [0, 1, 2, 3, 4];

  private state: TvState | null = null;
  private view: View | null = null;
  private raf = 0;
  private frozenAt = 0;
  private focus = -1;
  private destroyed = false;
  private ro: ResizeObserver;
  private readonly cb: TvBoardCallbacks;

  constructor(cb: TvBoardCallbacks) {
    this.cb = cb;
    this.root = document.createElement('section');
    this.root.className = 'tv-stage worktop';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'tv-canvas';
    this.ctx = this.canvas.getContext('2d')!;

    this.overlay = document.createElement('div');
    this.overlay.className = 'tv-overlay';

    this.pauseBtn = this.makeHit('Pauza', () => this.cb.onPause(), 19);
    let chatHold = 0, chatHeld = false;
    this.chatBtn = this.makeHit('Chat u stolu', () => {
      if (chatHeld) { chatHeld = false; return; }
      this.cb.onToggleChat();
    }, 20);
    this.chatBtn.onpointerdown = () => {
      chatHeld = false;
      clearTimeout(chatHold);
      chatHold = window.setTimeout(() => { chatHeld = true; this.cb.onOpenReactions(); }, 360);
    };
    this.chatBtn.onpointerup = this.chatBtn.onpointercancel = () => clearTimeout(chatHold);
    this.chatBtn.oncontextmenu = (e) => {
      e.preventDefault();
      chatHeld = true;
      clearTimeout(chatHold);
      this.cb.onOpenReactions();
    };
    this.chatBtn.hidden = true;
    this.cupBtn = this.makeHit('Hodit kostky', () => this.cb.onRoll(), 0);
    this.cupBtn.className = 'tv-hit tv-hit-cup';

    let drag: { x: number; y: number; id: number; last: number; moved: boolean } | null = null;
    this.cupBtn.onpointerdown = (e) => {
      if (this.cupBtn.disabled) return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, last: 0, moved: false };
      this.cupBtn.setPointerCapture(e.pointerId);
    };
    this.cupBtn.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 8) drag.moved = true;
      if (performance.now() - drag.last < 40) return;
      drag.last = performance.now();
      const nx = Math.max(-1, Math.min(1, dx / 48));
      const ny = Math.max(-1, Math.min(1, dy / 48));
      const q = Math.min(1, Math.hypot(nx, ny));
      this.preview(q, nx, ny);
      this.cb.onShake(nx, ny, q);
    };
    const endDrag = () => {
      if (!drag) return;
      const wasMoved = drag.moved;
      drag = null;
      this.preview(0, 0, 0);
      if (wasMoved) this.cb.onRoll();
    };
    this.cupBtn.onpointerup = endDrag;
    this.cupBtn.onpointercancel = () => {
      drag = null;
      this.preview(0, 0, 0);
    };

    for (let i = 0; i < 5; i++) {
      const b = this.makeHit(`Kostka ${i + 1}`, () => this.cb.onHold(i), i + 1);
      this.dieBtns.push(b);
    }

    this.ledgerOverlay = document.createElement('div');
    this.ledgerOverlay.className = 'ledger tv-ledger-overlay';
    this.ledgerOverlay.setAttribute('aria-label', 'Bodovací tabulka');
    for (let slot = 0; slot < 13; slot++) {
      const cat = LEDGER_ORDER[slot];
      const b = this.makeHit(TV_COPY_CS.categories[cat], () => this.cb.onScore(cat), cat + 6);
      this.scoreBtns.push(b);
      this.ledgerOverlay.append(b);
    }

    for (let i = 0; i < 4; i++) {
      const b = this.makeHit(`Tabulka hráče ${i + 1}`, () => this.cb.onInspectSeat(i), -1);
      b.hidden = true;
      this.seatBtns.push(b);
    }

    this.overlay.append(this.pauseBtn, this.chatBtn, ...this.seatBtns, this.cupBtn, ...this.dieBtns, this.ledgerOverlay);
    this.root.append(this.canvas, this.overlay);

    this.ro = new ResizeObserver(() => this.schedule());
    this.ro.observe(this.root);

    ensureAssets(() => this.schedule());
  }

  private makeHit(label: string, onClick: () => void, focusId: number): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tv-hit';
    b.setAttribute('aria-label', label);
    b.onclick = () => {
      if (!b.disabled) {
        if (focusId >= 6 && focusId <= 18) {
          this.focus = -1;
          b.blur();
        }
        onClick();
      }
    };
    b.onpointerenter = () => {
      if (!b.disabled && this.focus !== focusId) {
        this.focus = focusId;
        if (this.state) this.state.focus = focusId;
        this.schedule();
      }
    };
    b.onpointerleave = () => {
      if (this.focus === focusId) {
        this.focus = -1;
        if (this.state) this.state.focus = -1;
        this.schedule();
      }
    };
    b.onfocus = () => {
      if (this.focus !== focusId) {
        this.focus = focusId;
        if (this.state) this.state.focus = focusId;
        this.cb.onFocusSound();
        this.schedule();
      }
    };
    return b;
  }

  update(v: View, paused: boolean, meta?: { online?: boolean; spectator?: boolean; spectators?: number; unreadChat?: number }): void {
    const turnChanged = this.view?.a !== v.a || (this.view && this.view.rolls > 0 && v.rolls === 0);
    if (turnChanged || !v.me.active || v.roll) this.focus = -1;
    this.view = v;
    const now = performance.now();
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next: TvState = {
      active: v.a,
      rolls: v.rolls,
      round: v.round,
      paused,
      focus: this.focus,
      note: paused ? 'Partie je pozastavená' : '',
      dice: v.dice,
      held: v.held,
      holdOrder: v.holdOrder ?? [],
      eligible: v.me.eligible.map((x) => (x == null ? -1 : x)),
      seats: v.seats.map((s) => ({
        name: s.n,
        color: s.c,
        bot: !!s.bot,
        present: s.online !== false,
        scores: s.scores.map((x) => (x == null ? -1 : x)),
        upper: s.upper,
        bonus: s.bonus,
        lower: s.lower,
        joker: s.joker,
        total: s.total,
      })),
      roll: v.roll
        ? {
            id: String(v.roll.id),
            seed: v.roll.seed,
            held: v.roll.held,
            to: v.roll.to,
            elapsedMs: v.roll.age,
            durationMs: v.roll.ms,
          }
        : null,
      award: v.award
        ? {
            id: String(v.award.id),
            seat: v.award.seat,
            category: v.award.row,
            points: v.award.pts,
            bonus: v.award.bonus ?? 0,
            upper: v.award.upper ?? 0,
            elapsedMs: v.award.age ?? 0,
          }
        : null,
      rollBonus: (v as any).rollBonus ?? v.me.bonus ?? 0,
      online: !!meta?.online,
      spectator: !!meta?.spectator,
      spectators: meta?.spectators ?? 0,
      unreadChat: meta?.unreadChat ?? 0,
      salute: v.salute
        ? {
            id: v.salute.id,
            count: v.salute.count,
            tier: Math.min(3, v.salute.count),
            duration: v.salute.ms,
            began: now - v.salute.age,
          }
        : null,
    };

    if (paused && !this.state?.paused) this.frozenAt = now;
    this.motion.accept(this.state, next, paused ? this.frozenAt : now, animate);
    this.state = next;
    this.chatBtn.hidden = !next.online;
    this.chatBtn.disabled = false;
    this.syncControls(v, paused);
    this.schedule();
  }

  preview(q: number, x: number, y: number): void {
    if (!this.state || this.state.paused || this.state.roll !== null) return;
    this.motion.cup.preview(q, x, y, performance.now());
    this.schedule();
  }

  private syncControls(v: View, paused: boolean): void {
    this.pauseBtn.disabled = this.state?.spectator ? false : !v.admin || !!v.roll;
    for (let i = 0; i < 4; i++) {
      const b = this.seatBtns[i];
      const seat = v.seats[i];
      if (seat) {
        b.hidden = false;
        b.disabled = false;
        b.setAttribute('aria-label', `Tabulka hráče ${seat.n}: ${seat.total} bodů`);
      } else {
        b.hidden = true;
      }
    }
    this.pauseBtn.setAttribute('aria-label', paused ? 'Pokračovat' : 'Pauza');
    this.cupBtn.disabled = paused || !v.me.canRoll;

    for (let i = 0; i < 5; i++) {
      const b = this.dieBtns[i];
      b.disabled = paused || !v.me.canHold;
      b.setAttribute('aria-pressed', String(!!v.held[i]));
      const face = v.dice[i];
      b.setAttribute('aria-label', face ? `Kostka ${i + 1}: ${face}` : `Kostka ${i + 1}`);
    }

    const activeSeat = v.seats[v.a] ?? v.seats[0];
    for (let slot = 0; slot < 13; slot++) {
      const cat = LEDGER_ORDER[slot];
      const b = this.scoreBtns[slot];
      const pts = v.me.eligible[cat];
      const scored = activeSeat?.scores[cat];
      const legal = !paused && pts != null;
      b.disabled = !legal;
      b.dataset.legal = String(legal);
      b.dataset.recorded = String(scored != null);
      const val = scored ?? v.scorePreview?.[cat];
      b.setAttribute('aria-label', TV_COPY_CS.categories[cat] + (val != null ? `: ${val} bodů` : ''));
    }
  }

  private schedule(): void {
    if (this.destroyed || this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private draw(): void {
    if (this.destroyed || !this.state) return;
    const rect = this.root.getBoundingClientRect();
    const cssW = rect.width;
    const cssH = rect.height;
    if (cssW <= 0 || cssH <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }

    const g = this.ctx;
    g.save();
    g.scale(dpr, dpr);

    const s = this.state;
    const now = s.paused ? this.frozenAt : performance.now();
    const progress = this.motion.progress(s.roll, now);

    // 1. Winter scenery background covering whole viewport.
    this.drawScene(g, cssW, cssH);

    // 2. Logical 768-unit artboard transform (1:1 TvStage.paint).
    const logical = Math.max(1024, Math.min(1490, (cssW * 768) / cssH));
    const factor = Math.min(cssW / logical, cssH / 768);
    const ox = (cssW - logical * factor) * 0.5;
    const oy = (cssH - 768 * factor) * 0.5;

    g.save();
    g.translate(ox, oy);
    g.scale(factor, factor);

    const left = TvLedger.panelLeft(logical);
    const scale = Math.min(1.113, (left - 53) / 635);
    const tx = (left - 629 * scale) * 0.5;
    const ty = 402 - 248 * scale;
    const transit = Math.max(0, Math.min(1, (now - this.motion.transitionAt) / 360));
    const award = this.motion.award;
    const f = this.motion.awardTime(now);
    const flashing = f < 1 && award !== null && award.category >= 0 && award.category <= 12;

    // 3. Tray, wells, cup & 3D dice.
    g.save();
    g.translate(tx, ty);
    g.scale(scale, scale);

    if (cachedTray) {
      g.drawImage(cachedTray, -26, -17, 712, 570.67);
    } else {
      fillRounded(g, 0, 0, 530, 470, 81, argb(0xff9b9b93));
      fillRounded(g, 42, 50, 447, 377, 37, argb(0xff941a14));
    }

    if (s.rolls >= 1 && s.rolls <= 2 && s.roll === null) {
      for (let i = 0; i < 5; i++) {
        strokeRounded(g, 548, wellY(i) - 29, 60, 59, 6, 0xffd49d73, 2);
      }
    }

    const showCup = (s.rolls < 3 && !s.held.every(Boolean)) || progress < 0.73;
    if (showCup) this.drawTumbler(g, s, now, progress, false);

    if (s.rolls > 0 || s.roll !== null) {
      for (let i = 0; i < 5; i++) {
        const p = this.poses[i];
        this.motion.sample(i, s, now, progress, p);
        let j = i;
        while (j > 0 && this.depth(this.poses[this.distant[j - 1]]) > this.depth(p)) {
          this.distant[j] = this.distant[j - 1];
          j--;
        }
        this.distant[j] = i;
      }
      for (const i of this.distant) {
        const p = this.poses[i];
        if (p.face >= 1 && p.face <= 6) {
          this.dice.draw(g, p, s.focus === i + 1 && s.roll === null);
        }
      }
    }

    if (showCup && progress >= 0.09 && progress <= 0.33) {
      this.drawTumbler(g, s, now, progress, true);
    }
    g.restore();

    // 4. Ledger & header.
    const order = flashing ? Math.sin(f * Math.PI) : 0;
    const slide = (1 - transit) * (1 - transit);
    this.ledger.drawLedger(g, s, logical, 103, slide);
    this.ledger.drawHeader(g, s, logical, order, award);

    // 5. Footer bar with exact score increment (1.2.0+).
    const inc = award
      ? `+${award.points}${award.bonus > 0 ? ` + ${award.bonus}` : ''}${award.upper > 0 ? ` + ${award.upper}` : ''}`
      : '';
    const footer = flashing ? `${TV_COPY_CS.categories[award!.category]}: ${inc}` : tvHint(s);
    g.fillStyle = argb(0xea101b35);
    g.fillRect(0, 737, logical, 31);
    g.fillStyle = argb(0xffe2b457);
    g.fillRect(0, 737, logical, 2);
    drawText(g, footer, logical * 0.5, 760, 18, 0xfff9f5ed, logical - (s.online ? 360 : 60));
    if (s.online) {
      // Bottom-right Chat button + spectator counter.
      const cx = logical - 168;
      const chatFocus = s.focus === 20;
      fillRounded(g, cx, 741, 96, 24, 6, argb(chatFocus ? 0xff3b2316 : 0xff1c2d4c));
      strokeRounded(g, cx, 741, 96, 24, 6, chatFocus ? 0xffffdf98 : 0xffd5ab64, chatFocus ? 2 : 1.2);
      // Mini speech bubble icon.
      fillRounded(g, cx + 10, 747, 15, 11, 3, argb(0xfffff3df));
      g.beginPath();
      g.moveTo(cx + 14, 758);
      g.lineTo(cx + 12, 762);
      g.lineTo(cx + 18, 758);
      g.closePath();
      g.fillStyle = argb(0xfffff3df);
      g.fill();
      const label = (s.unreadChat ?? 0) > 0 ? `Chat (${Math.min(99, s.unreadChat!)})` : 'Chat';
      drawText(g, label, cx + 58, 758, 15, (s.unreadChat ?? 0) > 0 ? 0xffffd86b : 0xfffff3df, 66, 0);

      const ex = logical - 52;
      g.strokeStyle = argb(0xffffdf98);
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(ex, 753, 9, 5.2, 0, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = argb(0xffffdf98);
      g.beginPath();
      g.arc(ex, 753, 2.4, 0, Math.PI * 2);
      g.fill();
      drawText(g, String(s.spectators ?? 0), logical - 24, 759, 17, 0xfffff3df, 36, 0);
    }

    g.restore();

    // 6. Fullscreen Yahtzee salute celebration (1:1 TvSalute.kt).
    const saluteAge = s.salute ? now - s.salute.began : Infinity;
    const saluteActive = !s.paused && s.salute !== null && saluteAge >= 0 && saluteAge < s.salute.duration;
    if (saluteActive) {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.salute.draw(g, cssW, cssH, s.salute!, s.rollBonus, saluteAge, reduced);
    }

    g.restore();

    // 7. Position invisible hit-target buttons to exact rendered coordinates.
    this.layoutHits(ox, oy, factor, logical, left, tx, ty, scale, s, now, progress);

    if (!s.paused && (saluteActive || this.motion.shouldRedraw(now, progress))) {
      this.schedule();
    }
  }

  private drawScene(g: CanvasRenderingContext2D, w: number, h: number): void {
    if (cachedWinter && cachedWinter.complete && cachedWinter.naturalWidth > 0) {
      const zoom = Math.max(w / cachedWinter.naturalWidth, h / cachedWinter.naturalHeight);
      const iw = zoom * cachedWinter.naturalWidth;
      const ih = zoom * cachedWinter.naturalHeight;
      g.drawImage(cachedWinter, (w - iw) * 0.5, (h - ih) * 0.5, iw, ih);
    } else {
      g.fillStyle = vGrad(g, 0, h, 0xff3179bb, 0xffc9dfeb, 0xff6283a8);
      g.fillRect(0, 0, w, h);
    }
  }

  private depth(p: TvPose): number {
    return p.y + 4 * p.lift;
  }

  private drawTumbler(g: CanvasRenderingContext2D, s: TvState, now: number, p: number, frontOnly: boolean): void {
    const hand = this.motion.cup;
    const vanish = s.rolls >= 3 ? Math.max(0, Math.min(1, (0.73 - p) / 0.27)) : 1;
    const focused = s.focus === 0 && s.roll === null;

    g.save();
    g.translate(hand.x(now, p), hand.y(now, p) + 295 * (1 - vanish));
    g.rotate((hand.angle(now, p) * Math.PI) / 180);

    if (frontOnly) {
      g.beginPath();
      g.rect(-70, 22, 140, 200);
      g.clip();
    }
    if (cachedCup) {
      g.drawImage(cachedCup, -92, -52, 183, 299);
    } else {
      fillRounded(g, -65, 0, 130, 192, 14, argb(0xff348bda));
    }
    if (focused) {
      g.beginPath();
      g.ellipse(0, 0.5, 77, 44.5, 0, (37 * Math.PI) / 180, ((37 + 105) * Math.PI) / 180);
      g.strokeStyle = argb(0xfff2d695);
      g.lineWidth = 2.3;
      g.stroke();
    }
    g.restore();

    if (frontOnly) return;
    fillRounded(g, 116, 494, 166, 38, 5, argb(0xf3112138));
    strokeRounded(g, 116, 494, 166, 38, 5, focused ? 0xfff6cc67 : 0xff967646, 1.6);
    drawText(g, TV_COPY_CS.remaining + ':', 183, 519, 17, 0xffffffff, 122);
    drawText(g, String(Math.max(0, Math.min(3, 3 - s.rolls))), 263, 521, 23, 0xffffbc44, 32);
  }

  private drawScoreFlash(g: CanvasRenderingContext2D, a: TvAward, t: number, tx: number, ty: number, sx: number): void {
    const k = Math.max(0, Math.min(1, t / 0.43));
    const w = 1 - (1 - k) * (1 - k);
    const delta = a.points >= 0 ? '+' + a.points : String(a.points);
    const fx = sx + (tx - sx) * w;
    const fy = ty - 43 * Math.sin(k * Math.PI) - 24 * t;
    const size = 35 + 57 * w;
    const alpha = Math.max(0, Math.min(1, (1 - t) / 0.17));

    g.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.lineWidth = 8;
    g.lineJoin = 'round';
    g.strokeStyle = `rgba(52,21,6,${(alpha * 240) / 255})`;
    g.strokeText(delta, fx, fy);
    g.fillStyle = `rgba(255,219,78,${alpha})`;
    g.fillText(delta, fx, fy);
  }

  private place(el: HTMLElement, x: number, y: number, w: number, h: number): void {
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
  }

  private layoutHits(
    ox: number, oy: number, factor: number, logical: number,
    left: number, tx: number, ty: number, scale: number,
    s: TvState, now: number, progress: number
  ): void {
    this.place(this.pauseBtn, ox + 12 * factor, oy + 7 * factor, 87 * factor, 76 * factor);
    if (s.online) {
      this.chatBtn.hidden = false;
      this.place(this.chatBtn, ox + (logical - 170) * factor, oy + 738 * factor, 100 * factor, 30 * factor);
    } else {
      this.chatBtn.hidden = true;
    }

    const n = Math.max(1, s.seats.length);
    const step = Math.min(235, (logical - 128) / n);
    const slotW = step - 6;
    for (let i = 0; i < 4; i++) {
      const b = this.seatBtns[i];
      if (i < s.seats.length) {
        const sx = logical - 12 - (n - i) * step;
        b.hidden = false;
        this.place(b, ox + sx * factor, oy + 6 * factor, slotW * factor, 78 * factor);
      } else {
        b.hidden = true;
      }
    }

    const cx = ox + (tx + this.motion.cup.x(now, progress) * scale) * factor;
    const cy = oy + (ty + (this.motion.cup.y(now, progress) + 85) * scale) * factor;
    const cw = 155 * scale * factor;
    const ch = 225 * scale * factor;
    this.place(this.cupBtn, cx - cw * 0.5, cy - ch * 0.5, cw, ch);

    for (let i = 0; i < 5; i++) {
      const p = this.poses[i];
      const b = this.dieBtns[i];
      if (s.rolls > 0 && p.face >= 1 && p.face <= 6) {
        const dx = ox + (tx + p.x * scale) * factor;
        const dy = oy + (ty + (p.y - p.lift) * scale) * factor;
        const sz = 68 * scale * factor;
        b.hidden = false;
        this.place(b, dx - sz * 0.5, dy - sz * 0.5, sz, sz);
      } else {
        b.hidden = true;
      }
    }

    for (let slot = 0; slot < 13; slot++) {
      const b = this.scoreBtns[slot];
      const sx = ox + (left + this.ledger.cellX(slot)) * factor;
      const sy = oy + (103 + this.ledger.cellY(slot)) * factor;
      const sw = 68 * factor;
      const sh = 82 * factor;
      this.place(b, sx - sw * 0.5, sy - sh * 0.42, sw, sh);
    }
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }
}
