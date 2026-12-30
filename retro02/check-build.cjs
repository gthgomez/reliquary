(async () => {
const {pathToFileURL}=await import("node:url");
// Exercise the built ES modules against HTTP responses and real Skia pixels.
// Small DOM adapter. Browser layout and device input require separate checks.
const {createCanvas,Image,Path2D,DOMMatrix,ImageData}=(await import('@napi-rs/canvas'));
const assert=(await import('node:assert/strict')).default, fs=(await import('node:fs')),path=(await import('node:path'));
const [dir,origin,profile,out,width,height]=process.argv.slice(2);
const noop=()=>{}, location={search:'?retro='+profile},els={};
let writes=0,indexed=0;
const events={addEventListener:noop,removeEventListener:noop};
const canvas=()=>Object.assign(createCanvas(300,150),events,{style:{},ownerDocument:document,focus:noop});
const rawFetch=fetch;
const document={...events,visibilityState:'visible',createElement:canvas,querySelector:()=>null,querySelectorAll:()=>[],
 getElementById(id){return els[id]??=id==='field'?canvas():{...events,clientWidth:+width,clientHeight:+height,style:{}}}};
const window={...events,location,devicePixelRatio:1,fetch(url,init){
 if(url.startsWith('/indexed/'))indexed++;
 return rawFetch(new URL(url,origin),init);
}};
class Decoder extends Image{
 constructor(){super();this.ownerDocument=document}
 set src(s){this.pending=rawFetch(s).then(r=>r.arrayBuffer()).then(b=>{super.src=Buffer.from(b);return super.decode()})}
 get src(){return super.src}
 decode(){return this.pending}
 removeAttribute(){}
}
Object.assign(globalThis,{Image:Decoder,HTMLImageElement:Image,Path2D,DOMMatrix,ImageData,location,window,document,
 localStorage:{getItem:()=>null,setItem:()=>writes++},ResizeObserver:class{observe(){}},
 requestAnimationFrame:f=>setTimeout(()=>f(performance.now()),16),cancelAnimationFrame:clearTimeout});

 const base=path.resolve(dir,'retro02');
 await import(pathToFileURL(path.join(base,'variants.js')));
 globalThis.fetch=window.fetch;
 await import(pathToFileURL(path.join(base,'main.js')));
 const test=window.retro02;
 const s=await test.ready;
 assert(s.painted&&s.rowan&&s.playable&&!s.canWriteSave);
 assert.equal(s.memory.profile,profile);
 assert.equal(s.x,12);
 assert.equal(s.y,14);
 assert.equal(s.map,'elderhall');
 const moved=await test.step('ArrowLeft');
 assert.equal(moved.x,11);
 fs.writeFileSync(path.join(out,profile+'-'+width+'.png'),els.field.toBuffer('image/png'));
 await test.reset();
 assert.equal(test.state().x,12);
 assert.equal(writes,0);
 assert.equal(indexed>0,['ds','hybrid'].includes(profile));
 console.log(JSON.stringify({profile,width,height,canvas:s.canvas,indexed,writes,painted:s.painted,rowan:s.rowan,x:[s.x,moved.x,test.state().x]}));
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
