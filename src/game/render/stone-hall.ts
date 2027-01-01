import { hallKit } from "./hall-kit.generated.ts";
import { lamps } from "../world/stone-hall.ts";

const stone = [[72,82,81],[81,92,88],[93,98,87],[99,102,87],[169,132,70]];
const fires = ["#ff9952","#7adce1","#b9de76"];
const sigils = [
  "M0 -26 Q3 -11 13 -4 Q22 12 2 22 Q10 8 0 2 Q-9 8 -4 22 Q-26 12 -12 -6 L-10 2 Z",
  "M0 -26 Q16 -5 16 6 A16 16 0 0 1 -16 6 Q-16 -5 0 -26 M-10 5 Q-8 14 2 15 Q-6 11 -10 5",
  "M-4 22 L-2 5 Q-22 5 -21 -13 Q-4 -13 0 0 Q2 -22 21 -22 Q24 -2 4 5 L3 22 Z",
];

// The viewer moves along three marked aisles. All room-space faces remain
// in front of the nearest camera stop. Render only on steps and wick changes.
export function drawHall(c: CanvasRenderingContext2D, lane:number, depth:number, lit:readonly number[]) {
  const eye = (lane-1)*3, distance = 3.95 + depth*1.84;
  const project = (x:number,y:number,z:number) => {
    const scale = 483 / (distance-z);
    return {x:360+(x-eye)*scale, y:183+(1.57-y)*scale, scale};
  };
  c.save();
  c.fillStyle="#111b21";
  c.fillRect(0,0,720,374);
  const glow=(x:number,y:number,r:number,color:string)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+"00");
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  };
  const poly=(ps:{x:number;y:number}[], color:string, line="#0f1519")=>{
    c.fillStyle=color;c.strokeStyle=line;c.lineWidth=1;
    c.beginPath();
    for (const p of ps) c.lineTo(p.x,p.y);
    c.closePath();c.fill();c.stroke();
  };
  for(let j=0;j<11;j++) for(let i=-7;i<8;i++) {
    const x=i+(j%2)*.5, y=j*.47;
    const l=17+(i*17+j*23+130)%8;
    poly([project(x,y,-1.6),project(x+1,y,-1.6),project(x+1,y+.47,-1.6),project(x,y+.47,-1.6)],"hsl(191 17% "+l+"%)");
  }
  for(let z=-1.5;z<distance-1;z+=.74) for(let i=-6;i<=6;i++) {
    const x=i*.75-.375;
    poly([project(x,0,z),project(x+.75,0,z),project(x+.75,0,z+.74),project(x,0,z+.74)],
      "hsl(182 11% "+(14+Math.abs(i+Math.floor(z*8))%5)+"%)");
  }
  const faces:{points:{x:number;y:number}[];z:number;shade:string}[]=[];
  for(let i=0;i<3;i++) {
    const x=(i-1)*3;
    const center=project(x,1.4,0);
    c.fillStyle="#09141ce8";c.beginPath();
    c.arc(center.x,project(x,1.84,0).y,1.14*center.scale,Math.PI,Math.PI*2);
    c.lineTo(center.x+1.14*center.scale,project(x,0,0).y);
    c.lineTo(center.x-1.14*center.scale,project(x,0,0).y);c.fill();
    const flame=lit.includes(i);
    glow(center.x,center.y,center.scale*1.36,fires[i]+(flame?"ba":"35"));
    for(const [mat,verts,polygons] of hallKit) {
      const screen=verts.map(([a,b,d])=>project(x+a,b,d));
      for(const [index,ids] of polygons.entries()) {
        const points=ids.map(k=>screen[k]);
        const z=ids.reduce((sum,k)=>sum+verts[k][2],0)/ids.length;
        const light=(index===0?1:index===3?1.23:.56)*(flame?1.25:.88);
        const shade="rgb("+stone[mat].map(channel=>Math.round(channel*light)).join(" ")+")";
        faces.push({points,z,shade});
      }
    }
  }
  faces.sort((a,b)=>a.z-b.z);
  for(const face of faces) poly(face.points,face.shade,"#141f22aa");
  for(let i=0;i<3;i++) {
    const flame=lit.includes(i);
    const x=(i-1)*3;
    const p=project(x,1.55,.55);
    const size=p.scale/86;
    c.save(); c.translate(p.x,p.y); c.scale(size,size);
    c.strokeStyle=fires[i];c.fillStyle=flame?"#fff8c9":fires[i];
    c.beginPath(); c.arc(0,0,35,0,Math.PI*2);c.stroke();
    c.fill(new Path2D(sigils[i]),"evenodd");
    if(flame) {
      c.lineWidth=2;
      c.beginPath(); c.arc(0,0,41,0,Math.PI*2);c.stroke();
      for(let j=0;j<12;j++){
        c.rotate(Math.PI/6);c.fillRect(-1,45,2,6);
      }
    }
    c.font="bold 13px Georgia, serif";c.textAlign="center";
    c.fillText(lamps[i].toUpperCase(),0,-64);
    c.restore();
    const base=project(x,.04,1.11);
    glow(base.x,base.y,size*65,fires[i]+(flame?"87":"29"));
    if(flame) glow(p.x,p.y,97*size,fires[i]+"50");
    const rail=project(x,.01,1.22);
    for(const sign of [-1,1]){
      c.strokeStyle=fires[i]+(flame?"cf":"69");c.lineWidth=2;c.beginPath();
      c.moveTo(rail.x+sign*.52*rail.scale,rail.y);
      const bottom=project(x+sign*.52,.01,distance-1);
      c.lineTo(bottom.x,bottom.y);c.stroke();
    }
  }
  const vignette=c.createRadialGradient(360,180,123,360,180,415);
  vignette.addColorStop(0,"#0b101300");vignette.addColorStop(1,"#071211b3");c.fillStyle=vignette;
  c.fillRect(0,0,720,374);
  c.restore();
}
