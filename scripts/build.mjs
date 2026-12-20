import {shareMetadata} from '../lib/share-metadata.mjs';
import {build} from 'esbuild';
import {cpSync, mkdirSync, rmSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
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
const alias={'@yahtzee/controller':resolve('public/sdk'),'@yahtzee/engine':resolve('dist/engine.cjs')};
await build({entryPoints:['public/controller-src/main.ts','public/controller-src/main.css'],bundle:true,minify:true,target:['safari15','chrome100'],outdir:'dist/site/controller',alias});
await build({entryPoints:['web/app.ts','web/style.css'],bundle:true,minify:true,target:['safari15','chrome100'],outdir:'dist/site',alias,external:['assets/*']});
cpSync('public/controller-src/index.html','dist/site/controller/index.html');
writeFileSync('dist/site/index.html',shareMetadata(readFileSync('web/index.html','utf8'),process.env.YAHTZEE_SHARE_URL||process.env.YAHTZEE_PUBLIC_URL));
cpSync('web/manifest.webmanifest','dist/site/manifest.webmanifest');
cpSync('public/assets','dist/site/assets',{recursive:true});

const base='dist/site';
function list(dir){return readdirSync(join(base,dir),{withFileTypes:true}).flatMap(x=>x.isDirectory()?list(dir+x.name+'/'):[dir+x.name]);}
const precache=list('').sort();
const hash=createHash('sha256');for(const file of precache)hash.update(file).update(readFileSync(join(base,file)));
const fingerprint=hash.digest('hex').slice(0,20);
const worker=readFileSync('web/service-worker.js','utf8').replace('/* __CACHE_CONFIG__ */',
  'const CACHE_PREFIX="yahtzee-offline:"+self.registration.scope+":";const CACHE=CACHE_PREFIX+'+JSON.stringify(fingerprint)+';const PRECACHE='+JSON.stringify(precache)+';');
writeFileSync(join(base,'worker.js'),worker);
