// Assertions for observable decisions, independent of the UI's formatting helpers.
export function inspectCommunication(observation) {
  const failures = [];
  const { message = "" } = observation;
  if (typeof message !== "string") throw Error("Invalid message");
  switch (observation.kind) {
    case "combat": {
      const { remaining, faltered } = observation;
      if (!Number.isInteger(remaining) || remaining < 0) throw Error("Invalid Daze counter");
      if (typeof faltered !== "boolean" || typeof observation.message !== "string") throw Error("Invalid combat report");
      if (remaining && /\bdaze (?:ended|expired)\b|\brecovered from daze\b/i.test(message)) failures.push("premature-expiry");
      const durations = [...message.matchAll(/\bdaze\b[^\d.!?\n]{0,26}(\d+)\s*turns?\b/gi)];
      if (durations.some((match) => Number(match[1]) !== remaining)) failures.push("daze-duration");
      const reportsFailure = /\bfalter(?:s|ed)?\b|\b(?:attack|strike) (?:failed|was interrupted)\b/i.test(message);
      if (faltered !== reportsFailure) failures.push(faltered ? "missing-action-result" : "false-action-result");
      break;
    }
    case "navigation":
      if (typeof observation.map !== "string" || !observation.map.trim() || typeof observation.message !== "string") throw Error("Invalid navigation report");
      if (observation.map === "elderhall" && /return east to elderhall/i.test(message)) {
        failures.push("obsolete-destination");
      }
      break;
    case "tutorial": {
      const { clientHeight, scrollHeight } = observation;
      if (![clientHeight, scrollHeight].every((height) => Number.isFinite(height) && height > 0)) throw Error("Missing tutorial layout");
      if (scrollHeight > clientHeight) failures.push("lesson-overflow");
      break;
    }
    case "inspection":
      if (!Array.isArray(observation.buttons) || observation.buttons.some((name) => typeof name !== "string")) throw Error("Invalid buttons");
      for (const label of [/^Back$/i, /^Cancel$/i, /^Bind\s+\S/i]) {
        if (!observation.buttons.some((name) => label.test(name.trim()))) failures.push("inspection-action");
      }
      break;
    default:
      throw Error("Unknown communication observation");
  }
  return [...new Set(failures)];
}

// A broad inconsistency check cannot prove that required information is present.
// These positive contracts apply only to the pinned Emberkit route.
export function inspectEmberkitDecision(event) {
  const failures = inspectCommunication(event);
  const { message = "", remaining } = event;
  if (event.kind === "combat") {
    if (remaining && !message.includes(`Daze · ${remaining} ${remaining === 1 ? "turn" : "turns"} left.`)) {
      failures.push("missing-live-count");
    }
    if (event.faltered && !message.includes("Your Strike faltered.")) failures.push("unattributed-strike");
    if (event.faltered && !remaining && !message.includes("Daze ended.")) failures.push("missing-expiry");
    if (remaining && !event.faltered && !message.includes("Attacks may fail.")) failures.push("missing-risk");
  }
  if (event.kind === "navigation" && event.map === "elderhall" && !/north to Thornkeep/i.test(message)) {
    failures.push("missing-next-direction");
  }
  if (event.kind === "inspection" && !event.buttons.includes("Bind Emberkit")) failures.push("wrong-starter");
  if (event.kind === "tutorial" && !/weaken.+before casting a sigil/i.test(message)) failures.push("missing-lesson");
  return failures;
}
