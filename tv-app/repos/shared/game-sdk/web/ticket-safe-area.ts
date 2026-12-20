/** Geometry only. Neither this projection nor its acknowledgement grants input. */
export type TicketSafeArea = { top: number; right: number; bottom: number; left: number }

export function readTicketSafeArea(v: unknown): TicketSafeArea | undefined {
  if (!v || typeof v !== 'object') return
  const p = v as Partial<TicketSafeArea>
  const valid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 96
  if (valid(p.top) && valid(p.right) && valid(p.bottom) && valid(p.left) && Object.keys(p).length === 4) {
    return { top: p.top, right: p.right, bottom: p.bottom, left: p.left }
  }
}

export function paintTicketSafeArea(root: HTMLElement, safe: TicketSafeArea | null) {
  for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
    if (safe) root.style.setProperty('--ticket-safe-' + edge, safe[edge] + 'px')
    else root.style.removeProperty('--ticket-safe-' + edge)
  }
  root.classList.toggle('ticket-physical', !!safe)
}
