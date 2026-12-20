// Pack a self-contained, network-independent controller with no external resources:
//   node scripts/tv-app/game-controller.mjs <module dir> <out dir>
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The game SDK's public web part, imported by every controller as `@milionar/game-sdk/…`.
export const SDK_WEB = join(dirname(fileURLToPath(import.meta.url)), '../../tv-app/repos/shared/game-sdk/web');

export async function buildController(module, out) {
  const web = join(module, 'web');
  const html = readFileSync(join(web, 'index.html'), 'utf8');
  if (!html.includes('src="main.js"') || !html.includes('href="main.css"')) throw Error('Missing controller references');
  mkdirSync(out, { recursive: true });
  await build({ entryPoints: [join(web, 'main.ts'), join(web, 'main.css')], bundle: true, minify: true,
    target: ['safari15', 'chrome100'], legalComments: 'none', outdir: out, alias: { '@milionar/game-sdk': SDK_WEB } });
  writeFileSync(join(out, 'index.html'), html);
  // Static files ship as they are: icons, fonts, sounds and the web manifest.
  for (const name of readdirSync(web)) if (name === 'phone-viewport.js' || /\.(png|webp|webmanifest|woff2|ogg|wav)$/.test(name)) copyFileSync(join(web, name), join(out, name));
}

if (import.meta.url === `file://${process.argv[1]}`) await buildController(process.argv[2], process.argv[3]);
