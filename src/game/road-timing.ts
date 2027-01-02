// Optional local measurement for a review build. No network, identifiers or save data.
export function timingSeries() {
  let previous = 0,
    total = 0,
    longest = 0,
    count = 0,
    over33 = 0,
    over50 = 0;
  const bins = new Uint32Array(2001);
  function percentile(p: number) {
    if (!count) return null;
    let n = Math.ceil(count * p);
    for (let j = 0; j < bins.length; j++) if ((n -= bins[j]) <= 0) return j / 2;
    return null;
  }
  return {
    pause() {
      previous = 0;
    },
    sample(now: number) {
      if (previous && now > previous) {
        const gap = now - previous;
        bins[Math.min(2000, Math.round(gap * 2))]++;
        count++;
        total += gap;
        longest = Math.max(longest, gap);
        if (gap > 33.5) over33++;
        if (gap > 50) over50++;
      }
      previous = now;
    },
    report() {
      return {
        intervals: count,
        seconds: +(total / 1000).toFixed(2),
        meanHz: total ? +((1000 * count) / total).toFixed(1) : null,
        p50ms: percentile(0.5),
        p95ms: percentile(0.95),
        p99ms: percentile(0.99),
        worstMs: +longest.toFixed(2),
        over33_5ms: over33,
        over50ms: over50,
      };
    },
  };
}
export function measureRoad() {
  const groups = new Map<string, ReturnType<typeof timingSeries>>();
  const summary = document.createElement("dialog");
  const button = document.createElement("button");
  button.textContent = "Frame report";
  button.style.cssText =
    "position:fixed;top:env(safe-area-inset-top,0);left:50%;transform:translateX(-50%);z-index:10000;color:#f9e8bf;background:#0e241de8;border:1px solid #ac9363;padding:5px;font:12px system-ui";
  summary.style.cssText =
    "border:1px solid #c9af7a;border-radius:14px;background:#13201c;color:ivory;padding:16px;max-width:min(94vw,650px);max-height:86vh;font:15px system-ui";
  document.body.append(button, summary);
  let active: ReturnType<typeof timingSeries> | undefined;
  let phase = "";
  function pause() {
    active?.pause();
    active = undefined;
  }
  document.addEventListener("visibilitychange", pause);
  const frame = (t: number) => {
    if (!document.hidden && !summary.open) {
      const panel = document.querySelector<HTMLElement>(".battle-controls");
      const value = panel?.dataset.battlePhase;
      const key = value
        ? (innerWidth >= innerHeight ? "landscape" : "portrait") + " / " + value
        : "";
      if (key !== phase) {
        pause();
        phase = key;
      }
      if (key) {
        if (!active) {
          active = groups.get(key) ?? timingSeries();
          groups.set(key, active);
        }
        active.sample(t);
      }
    } else pause();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  button.onclick = () => {
    pause();
    const data = JSON.stringify(
      {
        build: "Briar Road 3.5",
        viewport: [innerWidth, innerHeight],
        pixelRatio: devicePixelRatio,
        measurement:
          "Visible browser animation frame intervals by battle phase. Percentiles rounded to 0.5ms, capped at 1000ms.",
        groups: Object.fromEntries(Array.from(groups, ([k, g]) => [k, g.report()])),
      },
      null,
      2,
    );
    const title = document.createElement("h2");
    title.textContent = "Battle frame timing";
    const help = document.createElement("p");
    help.textContent =
      "Local browser intervals. Lower p95 and p99 mean fewer long frames. Hardware, heat and display presentation are unverified. The game keeps running.";
    const area = document.createElement("textarea");
    area.readOnly = true;
    area.value = data;
    area.setAttribute("aria-label", "Local timing data");
    area.style.cssText =
      "width:100%;height:34vh;background:#071513;color:#c9e4c8;font:13px monospace";
    const close = document.createElement("button");
    close.textContent = "Close";
    close.onclick = () => summary.close();
    const save = document.createElement("button");
    save.textContent = "Save JSON";
    save.onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      a.download = "briar-road-timing.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const clear = document.createElement("button");
    clear.textContent = "Reset";
    clear.onclick = () => {
      groups.clear();
      summary.close();
    };
    for (const b of [close, save, clear])
      b.style.cssText =
        "margin:6px 4px 0 0;padding:10px;border:1px solid #a89163;border-radius:6px;color:inherit";
    summary.replaceChildren(title, help, area, close, save, clear);
    summary.showModal();
  };
}
