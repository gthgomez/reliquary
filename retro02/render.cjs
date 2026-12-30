(async () => {
const {createCanvas, Image, loadImage, Path2D, DOMMatrix, ImageData} = (await import('@napi-rs/canvas'));
const fs = (await import('node:fs')), assert = (await import('node:assert/strict')).default, path = (await import('node:path'));
const [profile, root, out] = process.argv.slice(2);
const wait = ms=> new Promise(r=>setTimeout(r,ms));
process.env.VITE_ELDERHALL_CANDIDATE = process.env.VITE_RELIQUARY_BROWSER_TEST = '1';
const events={addEventListener(){},removeEventListener(){}};
let loop, t=100;
const doc={...events,visibilityState:'visible',createElement(name){
  assert.equal(name,'canvas');return Object.assign(createCanvas(300,150),{ownerDocument:doc,style:{}});
}};
Object.assign(globalThis,{Image,HTMLImageElement:Image,Path2D,DOMMatrix,ImageData,document:doc,
  localStorage:{getItem:()=>null,setItem(){throw Error('write')}} ,
  window:{...events,location:{search:'?retro='+profile},devicePixelRatio:1},
  requestAnimationFrame(fn){loop=fn;return 1},cancelAnimationFrame(){}});

 const {ReliquaryGame}=await import('../src/game/engine.ts');
 const {MAPS}=await import('../src/game/maps.ts');
 const game=new ReliquaryGame({random:()=>.5,readOnlySaveSource:{getItem:()=>null}});
 const canvas=doc.createElement('canvas');
 const failures=[];
 const load=async({url})=>{
  try{
   const alt=path.join(root,'indexed',url);
   const file=['ds','hybrid'].includes(profile)&&fs.existsSync(alt)?alt:path.join(root,url);
   const buf=fs.readFileSync(file),image=await loadImage(buf);
   image.ownerDocument=doc;
   return {image,source:'blob:fixture'+url,encodedBytes:buf.length};
  }catch(e){failures.push([url,e.message]);return {reason:'missing'}}
 };
 await game.boot(canvas,load);
 const qa=window.__controlsTest;
 function frames(n,dt=16){for(let i=0;i<n;i++)loop(t+=dt)}
 async function settle(){
  for(let i=0;i<500;i++){
   await wait(10);
   if(!game.transition && !game.art.running.size && ![...game.art.records.values()].some(r=>!r.result))return;
  }throw Error('unsettled '+JSON.stringify(failures))
 }
 game.startNew(undefined,undefined,7);
 game.dialog=null;
 async function enter(id){
  const {x,y}=MAPS[id].spawn;
  await qa.warp(id,x,y); await settle(); frames(4);
  assert.equal(qa.getPos().map,id);
 }
 await enter('elderhall');
 const start=qa.getPos();
 const snapshot=()=>{const {resources:_resources,...rest}=qa.assetMemory();return rest};
 const first=snapshot();
 const save=name=>fs.writeFileSync(path.join(out,profile+'-'+name+'.png'),canvas.toBuffer('image/png'));
 save('start');
 qa.setKeys(['ArrowLeft']); frames(18); qa.setKeys([]); frames(10);
 const moved=qa.getPos(); assert.notEqual(moved.x,start.x);save('walk');
 frames(60,40); const slow=snapshot();
 frames(275);const recovered=snapshot();
 assert.equal(slow.ambient,!first.adaptive);assert.equal(recovered.ambient,true); assert.equal(first.profile,profile);
 await enter('grove'); await enter('home'); await enter('elderhall');
 const end=snapshot();save('return');
 assert.deepEqual(failures,[]);
 console.log(JSON.stringify({profile,start,moved,first,slow,recovered,end,failures},null,2));
 game.destroy();
})().catch(e=>{console.error(e);process.exit(1)});
