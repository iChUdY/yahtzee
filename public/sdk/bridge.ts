import { keepGameSurfaceInteractive } from './surface'
import { readTicketSafeArea, type TicketSafeArea } from './ticket-safe-area'

// Controller side of the GameCenter frame protocol (05). A game's controller runs in a sandboxed frame without
// same-origin rights: it receives only its own view and sends inputs; it never sees credentials or parent storage.
export type Me = { id: string; name: string; color: number; admin?: boolean }
export type Handlers = {
  /** The newest view for this player; older views are never replayed. */
  view(view: Record<string, any>, me: Me | null, lang: string): void
  /** Reset local display after the fresh projection. Input opens after this callback returns. */
  resume?(): void
  /** A short cue from the game (turn, tick, ok, error); the shell owns vibration. */
  cue?(name: string): void
  /** Optional game-specific audio. Older shells and unarmed/hidden frames are silent. */
  soundPreference?(enabled: boolean): void
  ticketViewport?(safe: TicketSafeArea | null): void
  /** The page went to the background or the game closed: stop timers and drop pending gestures. */
  suspend?(): void
}
export const CONTROLLER_LIFECYCLE = 1 as const
export type ControllerView = {
  type: 'view'
  view: Record<string, any>
  me: Me | null
  lang: string
  resumed?: true
  readOnly?: true
  /** Fresh, frame-local input lease from the shell; not a station token or a credential. */
  interaction?: string
}
type ShellMessage =
  | ControllerView
  | { type: 'ack'; cmd: string }
  | { type: 'reject'; cmd: string; code?: string }
  | { type: 'cue'; cue: string }
  | { type: 'soundPreference'; enabled: boolean; interaction: string }
  | { type: 'ticketViewport'; safe: TicketSafeArea | null; rev: number; interaction?: string }
  | { type: 'suspend' | 'dispose' }
type InputKind = 'action' | 'sample' | 'cancel'

export type Rejected = { code: string }

export type Link = {
  /** A final action. Resolves on the game's acceptance, rejects with its stable code (or 'timeout'). */
  action(payload: Record<string, unknown>): Promise<void>
  /** A continuous sample (aim, drag). Coalesced to one per display frame; never acknowledged. */
  sample(payload: Record<string, unknown>): void
  /** An immediate sample (gamepad button press/release). Sent right away without display-frame coalescing. */
  instant(payload: Record<string, unknown>): void
  /** Reports the requested layout and, optionally, that its existing central chrome has no game input underneath. */
  layout(mode: 'normal' | 'immersive' | 'ticket-rail', chromeClear?: boolean): boolean
  /** Cancels the gesture in progress. */
  cancel(payload?: Record<string, unknown>): void
}

export function controller(on: Handlers): Link {
  keepGameSurfaceInteractive()
  let port: MessagePort | undefined
  let lifecycle = false
  let ticketRail = false
  let interaction: string | undefined
  let retiredInteraction: string | undefined
  let active = false
  let suspended = false
  let legacyCleanup = false
  let disposed = false
  const nonce = location.hash.slice(1)
  const waiting = new Map<string, { ok(): void; fail(e: Rejected): void; timer: number }>()
  const id = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')
  const settle = (cmd: string, code: string | null) => {
    const w = waiting.get(cmd)
    if (!w) return
    waiting.delete(cmd); clearTimeout(w.timer)
    code ? w.fail({ code }) : w.ok()
  }
  const available = () => active && !disposed && !document.hidden && (!lifecycle || interaction !== undefined)
  const suspend = (releaseLegacy = false) => {
    const released = active
    active = false
    if (interaction !== undefined) retiredInteraction = interaction
    interaction = undefined
    for (const cmd of [...waiting.keys()]) settle(cmd, 'suspended')
    if (released) on.soundPreference?.(false)
    if (suspended) return
    suspended = true
    // Older standalone shells rely on their child's cancel on document park. Never allow actions or samples here.
    legacyCleanup = released && releaseLegacy && !lifecycle
    try { on.suspend?.() } finally { legacyCleanup = false }
  }

  window.addEventListener('message', e => {
    if (port || disposed || e.source !== parent || !nonce || e.data?.attach !== nonce || e.ports.length !== 1) return
    lifecycle = e.data.lifecycle === CONTROLLER_LIFECYCLE
    ticketRail = lifecycle && e.data.ticketRail === 1
    port = e.ports[0]
    port.onmessage = ({ data: m }: MessageEvent<ShellMessage>) => {
      if (!m || typeof m !== 'object' || disposed) return
      if (m.type === 'view') {
        if (document.hidden) { suspend(); return }
        const readOnly = lifecycle && m.readOnly === true
        if (readOnly) suspend()
        const typedResume = !readOnly && lifecycle && m.resumed === true
        if (typedResume && !(typeof m.interaction === 'string' && /^[a-f0-9]{24}$/.test(m.interaction) && m.interaction !== retiredInteraction)) return
        if (!readOnly && lifecycle && !active && !typedResume) return
        if (typedResume && active && interaction !== m.interaction) suspend()
        const resumed = !active
        on.view(m.view ?? {}, m.me ?? null, m.lang ?? 'en')
        if (readOnly) return
        if (resumed && m.resumed === true) on.resume?.()
        if (typedResume) interaction = m.interaction
        active = true
        suspended = false
      } else if (m.type === 'ack') settle(m.cmd, null)
      else if (m.type === 'reject') settle(m.cmd, m.code ?? 'rejected')
      else if (m.type === 'cue' && available()) on.cue?.(m.cue)
      else if (m.type === 'soundPreference' && lifecycle && available() && m.interaction === interaction && typeof m.enabled === 'boolean') on.soundPreference?.(m.enabled)
      else if (m.type === 'ticketViewport' && lifecycle && ticketRail && on.ticketViewport) {
        if (m.safe === null) on.ticketViewport(null)
        else if (available() && m.interaction === interaction && Number.isSafeInteger(m.rev) && m.rev >= 0) {
          const safe = readTicketSafeArea(m.safe)
          if (safe) {
            on.ticketViewport(safe)
            port?.postMessage({ type: 'ticketViewportReady', rev: m.rev, interaction })
          }
        }
      }
      else if (m.type === 'suspend') suspend()
      else if (m.type === 'dispose') { suspend(); disposed = true; port?.close() }
    }
    port.postMessage(lifecycle ? { type: 'ready', lifecycle: CONTROLLER_LIFECYCLE, ...(on.soundPreference && { gameSound: 1 }) } : { type: 'ready' })
  })
  const wake = () => {
    if (lifecycle && suspended && !document.hidden && !disposed) port?.postMessage({ type: 'refresh' })
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(true); else wake() })
  window.addEventListener('pagehide', () => suspend(true))
  window.addEventListener('pageshow', wake)
  parent.postMessage({ ready: nonce }, '*')

  const send = (kind: InputKind, payload: Record<string, unknown>, cmd = id()) => {
    port?.postMessage({ type: 'input', kind, cmd, payload, ...(lifecycle && { interaction }) })
  }
  return {
    action(payload) {
      const cmd = id()
      return new Promise<void>((ok, fail) => {
        if (!port || disposed) return fail({ code: 'offline' })
        if (!available()) return fail({ code: 'suspended' })
        waiting.set(cmd, { ok, fail, timer: window.setTimeout(() => settle(cmd, 'timeout'), 5000) })
        send('action', payload, cmd)
      })
    },
    sample(payload) { if (available()) send('sample', payload, 'sample') },
    instant(payload) { if (available()) send('sample', { ...payload, urgent: true }, 'instant') },
    layout(mode, chromeClear) {
      if (!port || disposed || (mode === 'ticket-rail' && (!ticketRail || !available()))) return false
      port.postMessage({ type: 'layout', mode, ...(typeof chromeClear === 'boolean' ? { chromeClear } : {}),
        ...(mode === 'ticket-rail' && { interaction }) })
      return true
    },
    cancel(payload = {}) { if (available() || legacyCleanup) send('cancel', payload) },
  }
}
