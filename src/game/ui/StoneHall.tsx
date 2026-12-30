import { useLayoutEffect, useRef, useState } from "react";
import type { ReliquaryGame } from "../engine.ts";
import type { Snapshot } from "../types.ts";
import { chosenStarter } from "../world/object-state.ts";
import { lamps, hallOrder, hallEntry, navigateHall, type HallMove } from "../world/stone-hall.ts";
import { drawHall } from "../render/stone-hall.ts";
import { OverlayPanel } from "./OverlayPanel.tsx";
import { SaveRecoveryStatus } from "./AppStatus.tsx";
import "./stone-hall.css";

const keys: Record<string,HallMove> = {
  ArrowUp:"forward",KeyW:"forward",ArrowDown:"back",KeyS:"back",
  ArrowLeft:"left",KeyA:"left",ArrowRight:"right",KeyD:"right",KeyZ:"light",
};
const directions = [
  ["left","←","Step left"], ["forward","↑","Step forward"],
  ["back","↓","Step back"], ["right","→","Step right"],
] as const;

export function StoneHall({game,snap}:{game:ReliquaryGame;snap:Snapshot}) {
  const order = hallOrder(chosenStarter(snap.flags));
  const [state,setState] = useState(()=>hallEntry(Boolean(snap.flags.hall_lit)));
  const camera = useRef({lane:1,depth:2});
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(state);
  const lit = order.slice(0,state.lit);
  function act(key:HallMove) {
    if (game.menu !== "stoneHall" || game.mapId !== "ashenbarrow") return;
    const next = navigateHall(current.current,key,order);
    if (next === current.current) return;
    current.current=next;
    setState(next);
    if (next.lit === 3 && !game.flags.hall_lit) game.completeStoneHall();
  }
  useLayoutEffect(()=>{
    const ctx=canvas.current?.getContext("2d");
    if (!ctx) return;
    const start=performance.now();
    const from=camera.current;
    const end={lane:state.lane,depth:state.depth};
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame=0;
    function paint(t:number) {
      const k = reduced || (from.depth===end.depth && from.lane===end.lane) ? 1 : Math.min(1,Math.max(0,(t-start)/320));
      const p=k*k*(3-2*k);
      camera.current={lane:from.lane+(end.lane-from.lane)*p,depth:from.depth+(end.depth-from.depth)*p};
      drawHall(ctx!,camera.current.lane,camera.current.depth,lit);
      if (k<1) frame=requestAnimationFrame(paint);
    }
    paint(start);
    return ()=>cancelAnimationFrame(frame);
  },[state.lane,state.depth,state.lit,lit.join()]);
  const status = state.lit===3 ? "Three lights run together. The names beneath them belong to the beasts who led the first wardens home." :
    state.missed ? "The wick stays cold. Try the next name carved on the lintel." :
    lamps[state.lane]+" aisle · "+(state.depth ? state.depth+" step"+(state.depth===1?"":"s")+" from the lamp." : lit.includes(state.lane) ? "The lamp is lit." : "The wick is within reach.");
  return <OverlayPanel title="The Hall of Wicks" className="stone-hall" wide onClose={game.cancel} closeLabel="Return to the mine"
    onKeyDown={e=>{
      if (e.altKey || e.ctrlKey || e.metaKey || e.key==="Tab") return;
      const move=keys[e.code];
      if (move || e.code==="Escape" || e.code==="KeyX") {
        e.preventDefault(); e.stopPropagation();
        if (e.repeat) return;
        if (move) act(move); else game.cancel();
      }
    }}>
    <div className="stone-view">
      <canvas width="720" height="374" ref={canvas} aria-label="Three stone aisles. Ember on the left, River in the middle, Thorn on the right."/>
      <div>
        <p className="stone-order">Light the lamps in the order of your oath</p>
        <ol>{order.map((i,index)=><li key={i} className={index<state.lit?"burning":""}>{index<state.lit?"✓ ":""}{lamps[i]}</li>)}</ol>
        <p role="status" aria-live="polite">{status}</p>
        <div className="stone-controls">
          {directions.map(([cmd,glyph,label])=><button key={cmd} type="button" onClick={()=>act(cmd)} aria-label={label}
            aria-disabled={navigateHall(state,cmd,order)===state}>{glyph}</button>)}
          <button className="btn-primary" type="button" aria-disabled={state.depth>0 || lit.includes(state.lane)} onClick={()=>act("light")}>Light {lamps[state.lane]}</button>
        </div>
        {state.lit===3 && <SaveRecoveryStatus game={game} snap={snap} />}
      </div>
    </div>
  </OverlayPanel>;
}
