import {build} from 'esbuild';
import {cpSync, mkdirSync, rmSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
rmSync('dist',{recursive:true,force:true});
mkdirSync('dist/site/controller',{recursive:true});
if(!process.env.SKIP_KOTLIN)execFileSync('./gradlew',['jsProductionLibraryCompileSync'],{cwd:'engine',stdio:'inherit'});
// The Kotlin compiler emits a CommonJS entry and companion modules.
const compiled='engine/build/compileSync/js/main/productionLibrary/kotlin/';
cpSync(compiled+'kotlin-kotlin-stdlib.js','dist/kotlin-kotlin-stdlib.cjs');
writeFileSync('dist/engine.cjs',readFileSync(compiled+'yahtzee-engine.js','utf8').replace('./kotlin-kotlin-stdlib.js','./kotlin-kotlin-stdlib.cjs'));
// Re-export for Node's named imports without depending on CommonJS export inference.
writeFileSync('dist/engine.mjs',"import engine from './engine.cjs'; export const Game = engine.Game;");
const alias={'@milionar/game-sdk':resolve('public/sdk')};
await build({entryPoints:['public/controller-src/main.ts','public/controller-src/main.css'],bundle:true,minify:true,target:['safari15','chrome100'],outdir:'dist/site/controller',alias});
await build({entryPoints:['web/app.ts','web/style.css'],bundle:true,minify:true,target:['safari15','chrome100'],outdir:'dist/site',alias,external:['assets/*']});
cpSync('public/controller-src/index.html','dist/site/controller/index.html');
cpSync('web/index.html','dist/site/index.html');
cpSync('public/assets','dist/site/assets',{recursive:true});
