// Private static QA package. Uses the real registered assets and the PR 60 trial report.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { createHash } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';

const [output, trial] = process.argv.slice(2);
assert(output && trial, 'node retro02/build.mjs NEW_OUTPUT AGES_REVIEW_DIR');
const dest = resolve(output);
mkdirSync(dest);
const emit = (name, bytes) => {
  const path = resolve(dest, name);
  assert(!relative(dest,path).startsWith('..'));
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,bytes,{flag:'wx'});
};
const hash = data => createHash('sha256').update(data).digest('hex');
process.env.VITE_ELDERHALL_CANDIDATE = '1';
const {collectGameAssets} = await import('../src/game/assets.ts');
// CI exercises game profiles on repository art without publishing review derivatives.
const originalsOnly = trial === '--originals-only';
const report = originalsOnly ? {review_only:true,files:{}} : JSON.parse(readFileSync(join(trial,'profiles.json'),'utf8'));
assert(report.review_only === true);
const manifest = {};
for (const {url} of collectGameAssets({elderhallCandidate:true})) {
  if (manifest[url]) continue;
  assert(url.startsWith('/game/') && !url.includes('..'));
  const key = url.slice(1);
  const from = key.replace(/^game\/elderhall\/assets\//,'assets/elderhall-candidate/assets/')
    .replace(/^game\/elderhall\/portraits\//,'assets/elderhall-portraits/');
  const bytes=readFileSync(from===key?'public/'+key:from);
  manifest[url]=hash(bytes);
  emit(key,bytes);
}
const indexed=[];
for(const [name,info] of Object.entries(report.files)){
  assert.equal(manifest['/'+name],info.source_sha256,'Review input drift: '+name);
  if(info.status!=='candidate')continue;
  assert(/^game\/(?!elderhall\/)[\w/-]+\.png$/.test(name));
  const bytes=readFileSync(join(trial,'overlay',name));
  assert.equal(hash(bytes),info.candidate_sha256);
  assert(bytes.length<info.encoded);
  emit('indexed/'+name,bytes);
  indexed.push('/'+name);
  manifest['/indexed/'+name]=hash(bytes);
}
if (!originalsOnly) assert(indexed.length);
emit('images.json',JSON.stringify(manifest,null,2));
const seen=new Set();
function compile(file){
  file=resolve(file);
  if(seen.has(file))return;
  seen.add(file);
  const rel=relative(process.cwd(),file).replaceAll('\\','/');
  assert(/^(src\/game|retro02|node_modules\/zod)\//.test(rel),rel);
  let js=readFileSync(file,'utf8');
  if(file.endsWith('.ts'))js=stripTypeScriptTypes(js,{mode:'transform'});
  js=js.replace(/import\.meta\.env\.(VITE_RELIQUARY_BROWSER_TEST|VITE_ELDERHALL_CANDIDATE)\b/g,'"1"')
       .replaceAll('import.meta.env.DEV','false')
       .replace(/(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"'\n]+)\2/g,(all,prefix,q,spec)=>{
         if(spec==='zod'){compile('node_modules/zod/index.js');return prefix+q+relative(dirname(file),resolve('vendor/zod/index.js')).replaceAll('\\','/')+q}
         if(!spec.startsWith('.')||!spec.match(/\.(js|ts)$/))return all;
         compile(resolve(dirname(file),spec));
         return prefix+q+spec.replace(/\.ts$/,'.js')+q;
       });
  emit(rel.replace(/^node_modules\//,'vendor/').replace(/\.ts$/,'.js'),js);
}
compile('retro02/main.ts');
copyFileSync('node_modules/zod/LICENSE',join(dest,'vendor/zod/LICENSE'));
emit('retro02/field.css',readFileSync('retro02/field.css'));
const page=readFileSync('retro02/index.html','utf8').replace('./main.ts','./main.js')
  .replace('<head>','<head>\n  <script type="module" src="./variants.js"></script>');
emit('retro02/index.html',page);
emit('retro02/variants.js',`import {retroSettings} from "../src/game/retro-profile.js";
const profile = retroSettings(location.search);
if(profile.boundedCrops){
  const paths = new Set(${JSON.stringify(indexed)});
  const original = window.fetch.bind(window);
  window.fetch = (url, init) => original(typeof url === 'string' && paths.has(url.split('?')[0]) ? '/indexed'+url : url,init);
}`);
for(const p of ['baseline','ds','psp','mobile','hybrid']){
  emit(p+'.html','<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/retro02/?retro='+p+'"><a href="/retro02/?retro='+p+'">Play '+p+'</a>');
}
emit('index.html',readFileSync(join(dest,'baseline.html')));
console.log({modules:seen.size,images:Object.keys(manifest).length,indexed:indexed.length});
