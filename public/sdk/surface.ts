// Runs inside the game's sandboxed document, where shell styles cannot reach.
let installed = false
export function keepGameSurfaceInteractive() {
  if (installed) return
  installed = true
  const prevent = (event: Event) => { if (event.cancelable) event.preventDefault() }
  // Safari's multi-touch gestures are separate from the game's pointer events.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, prevent, { passive: false })
  }
  document.addEventListener('contextmenu', event => {
    if (!matchMedia('(any-pointer: coarse)').matches || event.pointerType === 'mouse') return
    const node = event.target
    if (!(node instanceof Element) || node.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return
    const selection = getComputedStyle(node).userSelect
    if (selection !== 'text' && selection !== 'all') prevent(event)
  })
}
