import { isElderhallCandidateBuild } from "../build-flags.ts";
import { PaintedPose } from "./components/PaintedPose.tsx";
import { useEffect, useId, useState } from "react";
import type { RoadScene } from "./old-road.ts";
import "./old-road-scene.css";

// Landmarks on title.webp, measured at half the original 1792 × 1008.
// The SVG and photograph share a cover crop, including portrait's 58% focus.
const windows = [[555.5, 125], [574.5, 110.5], [599.5, 102], [647, 117.5], [674.5, 112]];
const motes = [[211, 318], [340, 293], [439, 338], [457, 310], [506, 304], [533, 372], [586, 392], [615, 368], [752, 433]];

export function OldRoadScene({ road }: { road: RoadScene }) {
  const glow = useId();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const sync = () => setPaused(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  const light = `url(#${glow})`;
  return (
    <div className="old-road" aria-hidden="true" data-period={road.period} data-stage={road.stage} data-paused={paused}>
      <div className="old-road-sky" />
      <svg className="old-road-paint" viewBox="0 0 896 504" focusable="false">
        <defs>
          <radialGradient id={glow}>
            <stop stopColor="#fff6c2" />
            <stop offset=".21" stopColor="#ffc66d" stopOpacity=".64" />
            <stop offset="1" stopColor="#ff9c39" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="old-road-mist" fill="#dee4ed">
          <path opacity=".09" d="M200 254Q249 225 345 243T522 227Q462 262 380 256T200 254Z" />
          <path opacity=".07" d="M280 252Q342 244 382 249T480 246Q410 269 280 252Z" />
        </g>
        <g className="old-road-water" fill="#ffddab">
          <ellipse cx="597" cy="302" rx="9" ry=".65" />
          <ellipse cx="609" cy="310" rx="4" ry=".5" />
          <ellipse cx="602" cy="315" rx="7" ry=".5" />
          <ellipse cx="629" cy="327" rx="10" ry=".65" />
          <ellipse cx="664" cy="342" rx="6" ry=".5" />
        </g>
        <circle className="old-road-lantern" cx="144" cy="273" r="44" fill={light} />
        {road.stage !== "arrival" && (
          <g className="old-road-windows">
            {windows.map(([x, y]) => (
              <g key={x}>
                <circle fill={light} cx={x} cy={y} r="7" />
                <rect fill="#ffeba3" x={x - .6} y={y - 1.2} width="1.2" height="2.4" />
              </g>
            ))}
          </g>
        )}
        {road.stage === "restored" && (
          <g className="old-road-beacon" transform="translate(580 84)">
            <circle r="26" fill={light} />
            <path fill="#fff5bf" d="M0-12 1-1 7 0 1 1 0 12 -1 1 -7 0 -1-1Z" />
          </g>
        )}
        {road.period !== "day" && motes.map(([x, y], i) => (
          <g key={x} className="old-road-mote" style={{ animationDelay: `-${i * 2.7}s` }}>
            <circle fill={light} cx={x} cy={y} r="3.6" />
            <circle fill="#ffe594" cx={x} cy={y} r=".7" />
          </g>
        ))}
      </svg>
      {road.partner && isElderhallCandidateBuild() && (
        <div className="road-pair" data-pact={road.partner}>
          <PaintedPose sheet="rowanJ" name="idle_up" className="road-traveler" />
          <PaintedPose sheet="field_dawn" name={road.partner} className="road-friend" />
        </div>
      )}
    </div>
  );
}
