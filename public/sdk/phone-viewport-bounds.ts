/** Physical background and usable controls need not share a height. The embedded
 * document must not inherit the standalone shell's larger paint viewport. */
export function phoneViewport(layoutHeight: number, visualTop: number, visualHeight: number) {
  const clean = (n: number) => Number.isFinite(n) ? Math.max(0, n) : 0
  const layout = clean(layoutHeight)
  const top = Math.min(layout, Math.ceil(clean(visualTop)))
  const height = Math.floor(Math.min(layout - top, clean(visualHeight)))
  return { top, height }
}

export function observePhoneViewport(apply: (box: { top: number; height: number }) => void) {
  const viewport = window.visualViewport
  let raf = 0
  let last: { top: number; height: number } | undefined
  function measure() {
    raf = 0
    const layout = Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight)
    const box = phoneViewport(layout, viewport ? viewport.pageTop - scrollY : 0, viewport?.height ?? layout)
    if (!box.height || last?.top === box.top && last.height === box.height) return
    last = box
    apply(box)
  }
  function queue() { raf ||= requestAnimationFrame(measure) }
  window.addEventListener('resize', queue)
  window.addEventListener('pageshow', queue)
  viewport?.addEventListener('resize', queue)
  viewport?.addEventListener('scroll', queue)
  measure()
  return () => {
    if (raf) cancelAnimationFrame(raf)
    window.removeEventListener('resize', queue)
    window.removeEventListener('pageshow', queue)
    viewport?.removeEventListener('resize', queue)
    viewport?.removeEventListener('scroll', queue)
  }
}
