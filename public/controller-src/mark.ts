/** The TV's timeline of the end of match in ms (Finale.kt); tests/finale-parity.test.mjs keeps both equal. */
export const MARK={
  LENGTH:9500, PAD_IN:200, UPPER:900, ROW:150, UPPER_SUM:1800, BONUS:2200, LOWER:2500, EXTRA:3650, TOTAL:3950, TOTAL_MS:900,
  REORDER:5000, REORDER_MS:600, PAD_OUT:5700, HEADLINE:6050, WIN:6700, DROP_SPAN:300, FALL:380,
  CARDS:7200, CARD_STEP:150, TITLES:7600, TITLE_STEP:200, RECORD:8600,
} as const

export const clamp=(f:number)=>Math.max(0,Math.min(1,f))
export const ease=(f:number)=>1-(1-clamp(f))**3

/** Starts an element's CSS animations at these marks; --age is the TV's clock when the page opened. */
export function mark<T extends HTMLElement>(node:T, ...at:number[]) {
  node.style.animationDelay=at.map(ms=>`calc(${ms}ms - var(--age))`).join()
  return node
}
