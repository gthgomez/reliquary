// Compare retained URL counts without confounding them with network delays or artwork sizes.
import {build} from "esbuild";
import {chromium} from "playwright";
import {resolve} from "node:path";
import assert from "node:assert/strict";

async function stress(ReliquaryGame,MAPS,AssetScheduler,assets) {
 const game=new ReliquaryGame({random:()=>0.5});
 Object.assign(game,{mode:"world",lifecycle:"booted",mapId:"home",party:[],flags:{}});
 const inventory=assets.collectGameAssets();
 const aliases=new Map();
 for(const {key,url} of inventory)aliases.set(url,[...aliases.get(url)??[],key]);
 const canvas=document.createElement("canvas"); canvas.width=canvas.height=8;
 const blob=await new Promise(done=>canvas.toBlob(done));
 let created=0,revoked=0;
 const revoke=URL.revokeObjectURL.bind(URL);
 URL.revokeObjectURL=url=>{revoked++;revoke(url)};
 const art=new AssetScheduler(inventory,({url,phase})=>{
   if(phase==="ready")for(const k of aliases.get(url))game.images[k]=art.image(k);
 },async()=>{
   const source=URL.createObjectURL(blob),image=new Image();
   created++; image.src=source; await image.decode();
   return {source,image};
 });
 game.art=art;
 const pending=new Set(), prepare=art.prepare.bind(art);
 art.prepare=(...args)=>{const task=prepare(...args);pending.add(task);return task};
 const laps=[];
 for(let lap=0;lap<3;lap++){
  const samples=[];
  for(const map of Object.values(MAPS)){
   Object.assign(game,{mapId:map.id,tx:map.spawn.x,ty:map.spawn.y});
   if(!await prepare(assets.sceneAssetKeys(game.map(),game.flags),2))throw Error(map.id);
   game.prepareNearby();
   if(!(await Promise.all(pending)).every(Boolean))throw Error("unready "+map.id);
   pending.clear();
   samples.push({map:map.id,created,revoked,live:created-revoked,keys:Object.keys(game.images).length});
  }
  laps.push(samples);
 }
 art.dispose();
 return {inventory:inventory.length,laps,afterDispose:created-revoked};
}
const contents=`
 import {ReliquaryGame} from './src/game/engine.ts';
 import {MAPS} from './src/game/maps.ts';
 import {AssetScheduler} from './src/game/asset-scheduler.ts';
 import * as assets from './src/game/assets.ts';
 globalThis.audit=()=> (${stress})(ReliquaryGame,MAPS,AssetScheduler,assets);
`;
const bundle=await build({stdin:{contents,resolveDir:resolve(process.argv[2]||'.')},define:{__PUBLIC_ELDERHALL_WORLD_REVISION__:'5'},bundle:true,format:'esm',write:false});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
try {
 const p=await browser.newPage();
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Residency</title>'}));
 await p.goto('http://localhost/');
 await p.addScriptTag({type:'module',content:bundle.outputFiles[0].text});
 await p.waitForFunction(()=>typeof globalThis.audit==='function');
 const result=await p.evaluate(()=>globalThis.audit());
 console.log(JSON.stringify({browser:browser.version(),fixture:'8x8 generated image per URL',...result},null,2));
 assert.equal(result.afterDispose,0);
 assert.ok(result.laps[0].length >= 26);
 assert.deepEqual(result.laps[1].map(x=>x.live),result.laps[2].map(x=>x.live));
} finally { await browser.close(); }
