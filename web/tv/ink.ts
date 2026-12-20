/** Cold-enamel and brushed-metal drawing primitives matching Android TvInk.kt (768-unit artboard). */

export function argb(c: number): string {
  const u = c >>> 0;
  const a = ((u >>> 24) & 0xff) / 255;
  const r = (u >>> 16) & 0xff;
  const g = (u >>> 8) & 0xff;
  const b = u & 0xff;
  return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a.toFixed(4)})`;
}

export function linearGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ...colors: number[]
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  const last = Math.max(1, colors.length - 1);
  for (let i = 0; i < colors.length; i++) {
    g.addColorStop(i / last, argb(colors[i]));
  }
  return g;
}

export function vGrad(
  ctx: CanvasRenderingContext2D,
  y: number,
  h: number,
  ...colors: number[]
): CanvasGradient {
  return linearGrad(ctx, 0, y, 0, y + h, ...colors);
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function fillRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  style: string | CanvasGradient
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = style;
  ctx.fill();
}

export function strokeRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: number,
  lineWidth: number
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = argb(color);
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: number,
  maxW: number,
  shadow = 1.5
): void {
  ctx.font = `700 ${size}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let shown = value;
  if (ctx.measureText(shown).width > maxW) {
    const ellW = ctx.measureText('…').width;
    const budget = Math.max(0.1, maxW - ellW);
    let lo = 0;
    let hi = shown.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(shown.slice(0, mid)).width <= budget) lo = mid;
      else hi = mid - 1;
    }
    shown = shown.slice(0, lo) + '…';
  }
  if (shadow > 0) {
    const alpha = Math.floor((0xab * ((color >>> 24) & 0xff)) / 255);
    const shColor = ((alpha << 24) | 0x130b12) >>> 0;
    ctx.fillStyle = argb(shColor);
    ctx.fillText(shown, x + 0.45, y + shadow);
  }
  ctx.fillStyle = argb(color);
  ctx.fillText(shown, x, y);
}
