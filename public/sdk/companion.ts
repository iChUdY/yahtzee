// Phone shell ↔ GameCenter host. Never put a Remote bearer, GameCenter session grant,
// private profile state, controller input, or account secret on this port.
export const COMPANION = 'milionar.companion.v1';
export type StationView = { online: boolean; match: string | null; ownsSeat: boolean; immersive: boolean; ticketLandscape?: boolean;
  /** A game opening, independent of rounds or phone seat. Omitted by legacy GameCenter. */
  gameSession?: string | null };
export type CompanionStatus = StationView & { kind: 'state'; seq: number };
export type CompanionAck = { kind: 'modeAck'; epoch: number; enabled: boolean; released: boolean };
export type CompanionMode = { kind: 'mode'; epoch: number; enabled: boolean };

const token = (x: unknown, length = 192): x is string =>
  typeof x === 'string' && x.length > 0 && x.length <= length && /^[a-zA-Z0-9._:-]+$/.test(x);
export const counter = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;

export function readMode(value: unknown): CompanionMode | undefined {
  if (typeof value !== 'object' || value === null) return;
  const v = value as Partial<CompanionMode>;
  if (v.kind !== 'mode' || !counter(v.epoch) || typeof v.enabled !== 'boolean') return;
  return { kind: 'mode', epoch: v.epoch, enabled: v.enabled };
}

export function readStation(value: unknown): CompanionStatus | undefined {
  if (typeof value !== 'object' || value === null) return;
  const v = value as Partial<CompanionStatus>;
  if (v.kind !== 'state' || !counter(v.seq) || typeof v.online !== 'boolean' || !('match' in v) ||
      (v.match !== null && !token(v.match)) || typeof v.ownsSeat !== 'boolean' || typeof v.immersive !== 'boolean') return;
  if ('gameSession' in v && v.gameSession !== null && !token(v.gameSession)) return;
  return { kind: 'state', seq: v.seq, online: v.online, match: v.match ?? null, ownsSeat: v.ownsSeat, immersive: v.immersive,
    ...('gameSession' in v && { gameSession: v.gameSession }), ...(v.ticketLandscape === true && { ticketLandscape: true }) };
}

export function readAck(value: unknown): CompanionAck | undefined {
  if (typeof value !== 'object' || value === null) return;
  const v = value as Partial<CompanionAck>;
  if (v.kind !== 'modeAck' || !counter(v.epoch) || typeof v.enabled !== 'boolean' || typeof v.released !== 'boolean') return;
  return { kind: 'modeAck', epoch: v.epoch, enabled: v.enabled, released: v.released };
}

/** A local sibling on the same host. Both callers still check the exact advertised origin and source Window. */
export function siblingOrigin(value: unknown, here: Location): URL | undefined {
  if (typeof value !== 'string' || value.length > 400) return;
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.protocol !== here.protocol || url.hostname !== here.hostname ||
        url.username || url.password || url.search || url.hash || url.origin === here.origin) return;
    return url;
  } catch { return; }
}
