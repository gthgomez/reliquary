// The second pose is an authored blink/idle. Later frames are battle actions
// or another species. Never animate by stepping across the whole sprite sheet.
import { studies } from "../../render/pose-art.generated.ts";

export function PaintedPose({ sheet, name, className, onError }: {
  sheet: string; name: string; className: string; onError?: () => void;
}) {
  const data = studies[sheet];
  const clip = data?.clips[name];
  if (!data || !clip?.[0]) return null;
  const [w, h] = data.cell;
  return (
    <span className={className} aria-hidden="true">
      {clip.slice(0, 2).map(([x, y], index) => (
        <svg key={index} viewBox={[x, y, w, h].join(" ")} focusable="false" overflow="hidden">
          <image href={"/game/poses/" + sheet + ".webp"} width={data.size[0]} height={data.size[1]} onError={onError} />
        </svg>
      ))}
    </span>
  );
}
