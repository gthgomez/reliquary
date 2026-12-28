// Resolve once per game instance. Never put experimental choices in save data.
export const retroProfiles = ["baseline", "ds", "psp", "mobile", "hybrid"] as const;
export type RetroProfile = typeof retroProfiles[number];

export function retroSettings(search: string = "") {
  const query = new URLSearchParams(search);
  const name = query.get("retro") ?? (query.get("adaptive") === "1" ? "mobile" : "baseline");
  const profile = retroProfiles.find(id => id === name) ?? "baseline";
  return {
    profile,
    boundedCrops: profile === "ds" || profile === "hybrid",
    sceneEviction: profile === "psp" || profile === "hybrid",
    adaptive: profile === "mobile" || profile === "hybrid",
  } as const;
}
