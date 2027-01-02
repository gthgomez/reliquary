import { walkRoad33 } from "./render/walk33.ts";
import { measureRoad } from "./road-timing.ts";
import { createRoot } from "react-dom/client";
import { GameApp } from "./GameApp.tsx";
import "../styles.css";

declare const __RELIQUARY_BROWSER_TEST__: boolean;

// Load the optional AGES recorder separately. The offline worker verifies
// the original HTML and application modules against the build manifest.
if (__RELIQUARY_BROWSER_TEST__ && ["localhost", "127.0.0.1"].includes(location.hostname)) {
  const query = new URLSearchParams(location.search);
  if (query.get("rowan") === "compare" && query.get("timing") === "1") {
    const recorder = "/study-timing.mjs";
    void import(/* @vite-ignore */ recorder);
  }
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<GameApp />);

// Opt-in only. The field trial never collects data from ordinary players.
function enableTiming() {
  if (
    new URLSearchParams(location.search).get("roadTiming") === "1" ||
    location.hash === "#road-timing"
  ) {
    window.removeEventListener("hashchange", enableTiming);
    measureRoad();
  }
}
window.addEventListener("hashchange", enableTiming);
enableTiming();

if (location.hash === "#briar-walk") void walkRoad33();
document.getElementById("walk-road")?.addEventListener("click", () => {
  void walkRoad33(() => document.getElementById("go")?.click());
});
