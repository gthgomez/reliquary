// Browser preferences are independent of the journey and its backup file.
export type FieldControls = Readonly<{
  rightHand: boolean;
  singleStep: boolean;
  restFrames: boolean;
  closeCamera: boolean;
}>;
export const FIELD_KEY = "reliquary.field-controls.v1";
export const FIELD_DEFAULT: FieldControls = Object.freeze({rightHand:false, singleStep:false, restFrames:false, closeCamera:false});

export function readControls(storage?: Pick<Storage, "getItem">): FieldControls {
  try {
    const raw = (storage ?? window.localStorage).getItem(FIELD_KEY);
    if (!raw) return FIELD_DEFAULT;
    const value = JSON.parse(raw);
    return { rightHand:value?.rightHand === true, singleStep:value?.singleStep === true, restFrames:value?.restFrames === true,
      closeCamera:value?.closeCamera === true };
  } catch { return FIELD_DEFAULT; }
}
let current: FieldControls | undefined;
const subscribers = new Set<() => void>();
export function fieldControls() { return current ??= readControls(); }
export function subscribeControls(fn: () => void) {
  subscribers.add(fn);
  return () => { subscribers.delete(fn); };
}
export function changeControl(key: keyof FieldControls, enabled: boolean) {
  current = { ...fieldControls(), [key]:enabled };
  try { window.localStorage.setItem(FIELD_KEY, JSON.stringify(current)); }
  catch { /* Session-only controls remain usable if storage is unavailable. */ }
  for (const fn of subscribers) fn();
}

// Skip redundant still backgrounds. Shared clocks, commands and encounters
// continue on their regular tick. A new scene or input repaints immediately.
export function canSkipFieldPaint(now:number, last:number, resting:boolean, active:boolean) {
  return resting && !active && last >= 0 && now >= last && now - last < 1000 / 15 - .3;
}
