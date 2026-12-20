#!/usr/bin/env node
// Title emblems for the end of match, from the Lucide icon family the app already uses (ISC).
// Every shape becomes absolute M/L/C/Z commands on Lucide's 24-unit grid, drawn as 2-unit round strokes,
// so the TV (assets/art/emblems.json) and the phone (web/emblems.ts) draw the same lines.
//   node tv-app/repos/games/yahtzee/art/emblems.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const module = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(module, '../../../../package.json'));
const lucide = dirname(require.resolve('lucide-react/package.json'));
const version = JSON.parse(readFileSync(join(lucide, 'package.json'), 'utf8')).version;

/** Title id → Lucide icon. */
const EMBLEMS = {
  luck: 'clover', unlucky: 'cloud-rain', yahtzee: 'target', upper: 'medal',
  straights: 'chart-no-axes-column-increasing', frugal: 'piggy-bank', persistent: 'hourglass', bigturn: 'zap',
};

const round = n => Number(n.toFixed(3));
const fmt = n => String(round(n) === 0 ? 0 : round(n));

/** Endpoint arc to cubic Béziers (SVG 1.1 F.6.5), at most 90° per segment. */
function arc(x1, y1, rx, ry, phi, large, sweep, x2, y2) {
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [[x1, y1, x2, y2, x2, y2]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const r = phi * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = k * rx * yp / ry, cyp = -k * ry * xp / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let delta = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const parts = Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9);
  const step = delta / parts, t = 4 / 3 * Math.tan(step / 4);
  const point = a => [cx + rx * Math.cos(a) * cos - ry * Math.sin(a) * sin, cy + rx * Math.cos(a) * sin + ry * Math.sin(a) * cos];
  const tangent = a => [-rx * Math.sin(a) * cos - ry * Math.cos(a) * sin, -rx * Math.sin(a) * sin + ry * Math.cos(a) * cos];
  const out = [];
  for (let i = 0; i < parts; i++) {
    const a = start + i * step, b = a + step;
    const [ax, ay] = point(a), [bx, by] = point(b), [tax, tay] = tangent(a), [tbx, tby] = tangent(b);
    out.push([ax + t * tax, ay + t * tay, bx - t * tbx, by - t * tby, i === parts - 1 ? x2 : bx, i === parts - 1 ? y2 : by]);
  }
  return out;
}

/** Any SVG path to absolute M/L/C/Z. */
function normalize(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  const out = [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, qx = null, qy = null, cx2 = null, cy2 = null;
  const num = () => Number(tokens[i++]);
  const flag = () => {
    // Arc flags may be packed without separators ("00", "1 0").
    const t = tokens[i];
    if (t.length > 1 && /^[01]/.test(t)) { tokens[i] = t.slice(1); return Number(t[0]); }
    i++; return Number(t);
  };
  const cubic = (a, b, c, e, f, g) => { out.push(`C${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(e)} ${fmt(f)} ${fmt(g)}`); cx2 = c; cy2 = e; x = f; y = g; };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    if (C !== 'C' && C !== 'S') { cx2 = null; cy2 = null; }
    if (C !== 'Q' && C !== 'T') { qx = null; qy = null; }
    switch (C) {
      case 'M': x = ox + num(); y = oy + num(); sx = x; sy = y; out.push(`M${fmt(x)} ${fmt(y)}`); cmd = rel ? 'l' : 'L'; break;
      case 'L': x = ox + num(); y = oy + num(); out.push(`L${fmt(x)} ${fmt(y)}`); break;
      case 'H': x = ox + num(); out.push(`L${fmt(x)} ${fmt(y)}`); break;
      case 'V': y = oy + num(); out.push(`L${fmt(x)} ${fmt(y)}`); break;
      case 'C': { const a = ox + num(), b = oy + num(), c = ox + num(), e = oy + num(), f = ox + num(), g = oy + num(); cubic(a, b, c, e, f, g); break; }
      case 'S': { const a = cx2 === null ? x : 2 * x - cx2, b = cy2 === null ? y : 2 * y - cy2; const c = ox + num(), e = oy + num(), f = ox + num(), g = oy + num(); cubic(a, b, c, e, f, g); break; }
      case 'Q': case 'T': {
        const px = C === 'Q' ? ox + num() : (qx === null ? x : 2 * x - qx), py = C === 'Q' ? oy + num() : (qy === null ? y : 2 * y - qy);
        const f = ox + num(), g = oy + num();
        const x0 = x, y0 = y;
        cubic(x0 + 2 / 3 * (px - x0), y0 + 2 / 3 * (py - y0), f + 2 / 3 * (px - f), g + 2 / 3 * (py - g), f, g);
        qx = px; qy = py; break;
      }
      case 'A': {
        const rx = num(), ry = num(), phi = num(), large = flag(), sweep = flag(), f = ox + num(), g = oy + num();
        for (const seg of arc(x, y, rx, ry, phi, large, sweep, f, g)) cubic(...seg);
        cx2 = null; cy2 = null; break;
      }
      case 'Z': out.push('Z'); x = sx; y = sy; break;
      default: throw Error(`unsupported path command ${cmd}`);
    }
  }
  return out.join('');
}

const shape = ([tag, a]) => {
  const n = k => Number(a[k] ?? 0);
  switch (tag) {
    case 'path': return normalize(a.d);
    case 'line': return normalize(`M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`);
    case 'polyline': case 'polygon': {
      const p = a.points.trim().split(/[\s,]+/).map(Number);
      return normalize(`M${p[0]} ${p[1]}` + p.slice(2).map((v, i) => (i % 2 ? ` ${v}` : `L${v}`)).join('') + (tag === 'polygon' ? 'Z' : ''));
    }
    case 'circle': { const cx = n('cx'), cy = n('cy'), r = n('r'); return normalize(`M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`); }
    case 'rect': {
      const x = n('x'), y = n('y'), w = n('width'), h = n('height'), r = Math.min(n('rx') || n('ry'), w / 2, h / 2);
      return normalize(r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
        : `M${x} ${y}H${x + w}V${y + h}H${x}Z`);
    }
    default: throw Error(`unsupported element ${tag}`);
  }
};

const emblems = {};
for (const [title, icon] of Object.entries(EMBLEMS)) {
  const data = (await import(pathToFileURL(join(lucide, 'dist/esm/icons', `${icon}.mjs`)).href)).__iconData;
  emblems[title] = data.node.map(shape);
}
const source = `Lucide ${version} (ISC): ${Object.entries(EMBLEMS).map(([t, i]) => `${t}=${i}`).join(', ')}`;
const json = JSON.stringify({ source, size: 24, stroke: 2, emblems }, null, 1) + '\n';
const ts = `// Generated by art/emblems.mjs from ${source}. Do not edit.\n` +
  `export const EMBLEM_SIZE = 24\nexport const EMBLEM_STROKE = 2\n` +
  `export const EMBLEMS: Record<string, string[]> = ${JSON.stringify(emblems, null, 1)}\n`;
const targets = [[join(module, 'src/main/assets/art/emblems.json'), json], [join(module, 'web/emblems.ts'), ts]];
if (process.argv.includes('--check')) {
  const stale = targets.filter(([f, text]) => { try { return readFileSync(f, 'utf8') !== text; } catch { return true; } });
  if (stale.length) { console.error(`stale: ${stale.map(([f]) => f).join(', ')}`); process.exit(1); }
  console.log('emblems up to date');
} else for (const [f, text] of targets) writeFileSync(f, text);
