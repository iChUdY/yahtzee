/** Deterministic ballistic dice throw, hold-well flight, score flash and cup shake. 1:1 port of TvMotion.kt & TvCupMotion.kt. */
import type { TvPose } from './dice';
import { wellY } from './craft';

export interface TvRoll {
  id: string;
  seed: number;
  held: boolean[];
  to: number[];
  elapsedMs: number;
  durationMs: number;
}

export interface TvAward {
  id: string;
  seat: number;
  category: number;
  points: number;
  bonus: number;
  upper: number;
  elapsedMs: number;
}

export interface TvSeat {
  name: string;
  color: number;
  bot: boolean;
  present: boolean;
  scores: number[];
  upper: number;
  bonus: number;
  lower: number;
  joker: number;
  total: number;
}

export interface TvState {
  active: number;
  rolls: number;
  round: number;
  paused: boolean;
  focus: number;
  note: string;
  dice: number[];
  held: boolean[];
  holdOrder: number[];
  eligible: number[];
  seats: TvSeat[];
  roll: TvRoll | null;
  award: TvAward | null;
  rollBonus: number;
  online?: boolean;
  spectator?: boolean;
  spectators?: number;
  unreadChat?: number;
  salute: { id: number; count: number; tier: number; duration: number; began: number } | null;
}

function push(p: number): number {
  const v = p < 0.105 ? p / 0.105 : p < 0.17 ? 1 : p < 0.43 ? (0.43 - p) / 0.26 : 0;
  return v * v * (3 - 2 * v);
}

export class TvCupMotion {
  private fromX = 0;
  private fromY = 0;
  private toX = 0;
  private toY = 0;
  private since = 0;
  private duration = 0;

  reset(): void {
    this.fromX = 0;
    this.fromY = 0;
    this.toX = 0;
    this.toY = 0;
    this.duration = 0;
  }

  preview(q: number, x: number, y: number, now: number): void {
    const active = q > 0 && Number.isFinite(x) && Number.isFinite(y);
    const nextX = active ? Math.max(-1, Math.min(1, x)) : 0;
    const nextY = active ? Math.max(-1, Math.min(1, y)) : 0;
    if (nextX === this.toX && nextY === this.toY) return;
    this.fromX = this.dx(now);
    this.fromY = this.dy(now);
    this.since = now;
    this.duration = active ? 45 : 86;
    this.toX = nextX;
    this.toY = nextY;
  }

  moving(now: number): boolean {
    return now - this.since < this.duration;
  }

  private fraction(now: number): number {
    if (this.duration === 0) return 1;
    const remaining = 1 - Math.max(0, Math.min(1, (now - this.since) / this.duration));
    return 1 - remaining * remaining;
  }

  private dx(now: number): number {
    return this.fromX + (this.toX - this.fromX) * this.fraction(now);
  }

  private dy(now: number): number {
    return this.fromY + (this.toY - this.fromY) * this.fraction(now);
  }

  x(now: number, progress: number): number {
    return TvCupMotion.rimX(progress) + this.dx(now) * 38;
  }

  y(now: number, progress: number): number {
    return TvCupMotion.rimY(progress) + this.dy(now) * 28;
  }

  angle(now: number, progress: number): number {
    return 30 + this.dx(now) * 13 - push(progress) * 4;
  }

  static rimX(p: number): number {
    return 102 + 62 * push(p);
  }

  static rimY(p: number): number {
    return 326 - 106 * push(p);
  }
}

export const WELL_X = 578;
export const TABLE_TILT = -0.32;
const WELL_TILT = -0.19;
export const AWARD_MS = 1040;
const HOLD_MS = 195;

export class TvMotion {
  private readonly targetX = [148, 268, 399, 198, 362];
  private readonly targetY = [127, 146, 119, 253, 264];
  private readonly seed = [0, 0, 0, 0, 0];
  private readonly launchOrder = [0, 0, 0, 0, 0];
  private readonly rank = [-1, -1, -1, -1, -1];
  private readonly lastRank = [-1, -1, -1, -1, -1];
  private readonly previousRank = [-1, -1, -1, -1, -1];
  private readonly since = [-1000, -1000, -1000, -1000, -1000];
  private start = 0;
  private identity: string | null = null;
  private awardIdentity: string | null = null;
  private awardedAt = 0;
  award: TvAward | null = null;
  transitionAt = -2000;
  readonly cup = new TvCupMotion();

  reset(): void {
    this.identity = null;
    this.award = null;
    this.cup.reset();
    this.transitionAt = -2000;
    this.rank.fill(-1);
    this.lastRank.fill(-1);
    this.since.fill(-1000);
  }

  accept(last: TvState | null, state: TvState, now: number, animate: boolean): void {
    const fresh =
      last === null ||
      last.active !== state.active ||
      (last.rolls > 0 && state.rolls === 0 && state.roll === null);
    if (fresh) {
      this.seed.fill(0);
      this.identity = null;
      this.since.fill(-1000);
      this.transitionAt = last === null || !animate ? -2000 : now;
    }
    if (fresh || state.paused) this.cup.reset();

    for (let i = 0; i < 5; i++) this.previousRank[i] = this.rank[i];
    this.rank.fill(-1);
    let count = 0;
    for (const i of state.holdOrder) {
      if (i >= 0 && i <= 4 && state.held[i] && this.rank[i] < 0) this.rank[i] = count++;
    }
    for (let i = 0; i < 5; i++) {
      if (state.held[i] && this.rank[i] < 0) this.rank[i] = count++;
      if (this.previousRank[i] !== this.rank[i]) {
        this.lastRank[i] = this.previousRank[i];
        this.since[i] = !fresh && animate && state.roll === null && !state.paused ? now : -1000;
      }
    }

    const roll = state.roll;
    if (roll !== null) {
      const clamped = Math.max(0, Math.min(Math.max(1, roll.durationMs), roll.elapsedMs));
      const observedStart = now - clamped;
      if (this.identity !== roll.id) {
        this.identity = roll.id;
        this.start = observedStart;
        let order = 0;
        for (let i = 0; i < 5; i++) {
          if (!roll.held[i]) {
            this.seed[i] = roll.seed | 0;
            this.launchOrder[i] = order++;
          }
          this.since[i] = -1000;
        }
      } else if (state.paused || last?.paused) {
        this.start = observedStart;
      } else {
        this.start = Math.min(this.start, observedStart);
      }
    }

    const event = state.award;
    if (event !== null && event.id !== this.awardIdentity) {
      this.awardIdentity = event.id;
      if (animate && !state.paused && event.elapsedMs >= 0 && event.elapsedMs < AWARD_MS) {
        this.award = event;
        this.awardedAt = now - event.elapsedMs;
      }
    }
    if (!animate || state.paused || state.roll !== null) this.award = null;
  }

  progress(roll: TvRoll | null, now: number): number {
    if (roll === null) return 1;
    return Math.max(0, Math.min(1, (now - this.start) / Math.max(1, roll.durationMs)));
  }

  awardTime(now: number): number {
    if (this.award === null) return 1;
    return Math.max(0, Math.min(1, (now - this.awardedAt) / AWARD_MS));
  }

  shouldRedraw(now: number, progress: number): boolean {
    return (
      progress < 1 ||
      now - this.transitionAt < 370 ||
      this.cup.moving(now) ||
      this.awardTime(now) < 1 ||
      this.since.some((t) => now - t < HOLD_MS)
    );
  }

  sample(i: number, state: TvState, now: number, progress: number, out: TvPose): void {
    const roll = state.roll;
    out.face = roll?.to[i] ?? state.dice[i] ?? 0;
    if (out.face < 1 || out.face > 6) return;
    const s = (this.seed[i] ^ Math.imul(i, 13131)) | 0;
    const tx = this.targetX[i] + this.noise(s, 21) * 17;
    const ty = this.targetY[i] + this.noise(s, 22) * 17;
    const twist = this.noise(s, 23) * 0.54;
    out.lift = 0;
    out.x = tx;
    out.y = ty;
    out.size = 51;
    out.turn = twist;
    out.pitch = 0;
    out.yaw = 0;
    out.tilt = TABLE_TILT;
    if (roll !== null && progress < 1 && !roll.held[i]) {
      this.fly(i, s, progress, out);
      return;
    }
    const h = Math.max(0, Math.min(1, (now - this.since[i]) / HOLD_MS));
    if (this.rank[i] >= 0 || (this.lastRank[i] >= 0 && h < 1)) {
      const sx = h >= 1 || this.lastRank[i] < 0 ? tx : WELL_X;
      const sy = h >= 1 || this.lastRank[i] < 0 ? ty : wellY(this.lastRank[i]);
      const ex = this.rank[i] >= 0 ? WELL_X : tx;
      const ey = this.rank[i] >= 0 ? wellY(this.rank[i]) : ty;
      const sm = h * h * (3 - 2 * h);
      out.x = sx + (ex - sx) * sm;
      out.y = sy + (ey - sy) * sm;
      const free = this.rank[i] < 0 ? h : this.lastRank[i] < 0 ? 1 - h : 0;
      out.lift = 55 * h * (1 - h);
      out.size = 48 + free * 3;
      out.turn = twist * free;
      out.tilt = WELL_TILT + (TABLE_TILT - WELL_TILT) * free;
    }
  }

  private fly(i: number, seed: number, progress: number, pose: TvPose): void {
    const delay = 0.095 + 0.024 * this.launchOrder[i];
    const t = Math.max(0, Math.min(1, (progress - delay) / (0.94 - delay)));
    if (t <= 0) {
      pose.face = 0;
      return;
    }
    const a = 0.235 + this.noise(seed, 6) * 0.035;
    const b = 0.53 + this.noise(seed, 7) * 0.035;
    const tx = pose.x, ty = pose.y;
    const backX = Math.min(438, tx + 42 + this.noise(seed, 1) * 16);
    const backY = (i < 3 ? 93 : 191) + this.noise(seed, 2) * 10;
    if (t < a) {
      const k = t / a;
      const originX = TvCupMotion.rimX(delay) + this.noise(seed, 11) * 18;
      const originY = TvCupMotion.rimY(delay);
      pose.x = originX + (backX - originX) * k;
      pose.y = originY + (backY - originY) * k;
      pose.lift = k * (1 - k) * (223 + this.noise(seed, 3) * 32);
      pose.size *= 0.64 + k * 0.36;
    } else {
      const k = (t - a) / (1 - a);
      const decay = (1 - k) * (1 - k);
      pose.x = tx + (backX - tx) * decay + Math.sin(k * 6.283185) * decay * this.noise(seed, 4) * 38;
      pose.y = ty + (backY - ty) * decay;
      const q = t < b ? (t - a) / (b - a) : (t - b) / (1 - b);
      pose.lift = q * (1 - q) * (t < b ? 91 : 25);
    }
    const rot = (1 - t) * (1 - t);
    pose.pitch += rot * (9 + this.noise(seed, 8) * 3);
    pose.yaw += rot * (5 + this.noise(seed, 9) * 6);
    pose.turn += rot * (this.noise(seed, 10) * 8);
  }

  private noise(seed: number, salt: number): number {
    let n = (seed + Math.imul(salt, 0x3779b9)) | 0;
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d) | 0;
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b | 0) | 0;
    return ((n ^ (n >>> 16)) >>> 8) * (1 / 8388608) - 1;
  }
}
