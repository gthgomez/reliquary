// A short optional first-person detour. Only the solved inscription persists.
// The field position remains a legal save, even in older clients.
export const lamps = ["Ember", "River", "Thorn"] as const;
export type HallMove = "left" | "right" | "forward" | "back" | "light";
export type HallState = { lane: number; depth: number; lit: number; missed: boolean };
export function hallOrder(starter?: string) {
  const first = starter === "mirewhelp" ? 1 : starter === "briarling" ? 2 : 0;
  return [first, (first+1)%3, (first+2)%3];
}
export function hallEntry(solved: boolean): HallState {
  return { lane: 1, depth: 2, lit: solved ? 3 : 0, missed: false };
}
export function navigateHall(s: HallState, cmd: HallMove, order: number[]): HallState {
  if (cmd === "light") {
    if (s.depth !== 0 || s.lit === 3 || order.slice(0,s.lit).includes(s.lane)) return s;
    return order[s.lit] === s.lane ? {...s, lit:s.lit+1, missed:false} : {...s, missed:true};
  }
  const lane = s.lane + (cmd === "left" ? -1 : cmd === "right" ? 1 : 0);
  const depth = s.depth + (cmd === "forward" ? -1 : cmd === "back" ? 1 : 0);
  return lane<0 || lane>2 || depth<0 || depth>2 ? s : {lane,depth,lit:s.lit,missed:false};
}
