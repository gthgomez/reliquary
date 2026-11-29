import { useLayoutEffect, useRef, useState } from "react";
import { currentStats } from "../../content.ts";
import type { Snapshot } from "../../types.ts";

type CompanionHealthCondition = "fainted" | "critical";

export function companionHealthCondition(health: number, maxHealth: number): CompanionHealthCondition | null {
  if (health <= 0) return "fainted";
  if (health <= maxHealth / 4) return "critical";
  return null;
}

/** A new critical episode survives modal ownership until its first playable moment. */
export function useCompanionHealthNotice(snap: Snapshot, eligible: boolean): string | null {
  const lead = snap.party[0];
  const health = lead && companionHealthCondition(lead.hp, currentStats(lead).hp);
  const episode = health ? `${lead.uid}:${health}` : null;
  const message = health === "fainted"
    ? `${lead.nickname} has fainted.`
    : health === "critical" ? `${lead.nickname} is low on HP.` : null;
  const acknowledged = useRef<string | null>(null);
  const [notice, setNotice] = useState<{ episode: string; message: string } | null>(null);

  useLayoutEffect(() => {
    if (!episode) acknowledged.current = null;
    if (!episode || !message || !eligible) {
      setNotice(null);
      return;
    }
    if (acknowledged.current === episode) return;
    let timer = 0;
    // Give the higher-priority arrival lane its same-commit layout pass
    // before counting this notice as presented.
    const start = window.setTimeout(() => {
      acknowledged.current = episode;
      setNotice({ episode, message });
      timer = window.setTimeout(() => setNotice(null), 4_000);
    }, 0);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timer);
    };
  }, [episode, message, eligible]);

  return eligible && notice?.episode === episode ? notice.message : null;
}
