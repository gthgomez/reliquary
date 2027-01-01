import { pactEvolutionLine } from "../../world/pact-companion.ts";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ELEMENTS, SKILLS, SPECIES } from "../../content.ts";
import type { EvolutionPresentation } from "../../types.ts";
import { useOverlayFocusTrap } from "../useOverlayFocusTrap";
import { ProgressionSaveStatus, StatGrowth } from "../progression/BattleRewardPanel.tsx";
import { ElementCrests, FiligreeSurface, PortraitCrest } from "./ReliquaryPrimitives";

export function EvolutionModal({ evolution, flags, saved, onCommit, onDismiss, onRetry, imageSource }: {
  evolution: EvolutionPresentation;
  flags: Readonly<Record<string, boolean>>;
  saved: boolean;
  onCommit: () => void;
  onDismiss: () => void;
  onRetry: () => void;
  imageSource: (speciesId: string) => string | undefined;
}) {
  const modalRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const [beat, setBeat] = useState(0);
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; }, [onCommit]);
  useOverlayFocusTrap(modalRef, true);

  useEffect(() => {
    actionRef.current?.focus({ preventScroll: true });
    if (evolution.phase !== "accepted") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = reduced ? [] : [
      window.setTimeout(() => setBeat(1), 1500),
      window.setTimeout(() => setBeat(2), 3700),
    ];
    timers.push(window.setTimeout(() => {
      setBeat(3);
      commit.current();
    }, reduced ? 550 : 5400));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [evolution]);

  const from = SPECIES[evolution.phase === "accepted" ? evolution.creature.speciesId : evolution.notice.fromSpeciesId]!;
  const to = SPECIES[evolution.phase === "accepted" ? evolution.toSpeciesId : evolution.notice.toSpeciesId]!;
  return (
    <div className="rq-evo-backdrop" role="dialog" aria-modal="true" aria-labelledby="rq-evo-title">
      <div className="rq-evo-dialog" ref={modalRef} tabIndex={-1}>
        <FiligreeSurface className="rq-evo-card" highlight>
          {evolution.phase === "accepted" ? (
            <div className="rq-evo-ceremony" style={{ "--rq-evo-color": ELEMENTS[from.elements[0]!]?.color } as CSSProperties}>
              <div className="rq-evo-aura" aria-hidden="true" />
              <h2 id="rq-evo-title">The Pact Deepens</h2>
              <div className="rq-evo-origin"><PortraitCrest speciesId={from.id} imageSource={imageSource(from.id)} alt={from.name} size="lg" /></div>
              {pactEvolutionLine(flags, evolution.creature.uid) && <p>{pactEvolutionLine(flags, evolution.creature.uid)}</p>}
              <p role="status">{[`A new strength stirs in ${evolution.creature.nickname}.`, "The pact gathers power.", "The creature takes a new form.", "Revealing the new form…"][beat]}</p>
              <button ref={actionRef} type="button" className="btn-small" onClick={onCommit}>Skip ceremony</button>
            </div>
          ) : (
            <>
              <p className="rq-evo-kicker">The Pact Deepens · Lv {evolution.notice.level}</p>
              <h2 id="rq-evo-title" className="rq-evo-title">{from.name} evolved into {to.name}!</h2>
              {evolution.notice.nickname !== from.name && <p>{evolution.notice.nickname} took a new form.</p>}
              <div className="rq-evo-stage">
                <div className="rq-evo-form is-from"><PortraitCrest speciesId={from.id} imageSource={imageSource(from.id)} alt="" size="md" /><span>{from.name}</span></div>
                <span className="rq-evo-arrow" aria-hidden="true">→</span>
                <div className="rq-evo-form is-to"><PortraitCrest speciesId={to.id} imageSource={imageSource(to.id)} alt="" size="lg" /><strong>{to.name}</strong><ElementCrests elements={to.elements} /></div>
              </div>
              <StatGrowth before={evolution.notice.beforeStats} after={evolution.notice.afterStats} />
              <p>Size {evolution.notice.beforeSizeCm} → {evolution.notice.afterSizeCm} cm · Weight {evolution.notice.beforeWeightKg} → {evolution.notice.afterWeightKg} kg</p>
              <p>{to.combatRole}</p>
              {evolution.notice.learnedSkills.length > 0 && <p className="rq-progression-highlight">Learned {evolution.notice.learnedSkills.map((id) => SKILLS[id]?.name ?? id).join(", ")}</p>}
              {evolution.notice.unlockedReliquary && <p className="rq-progression-highlight">New Reliquary entry unlocked</p>}
              <button ref={actionRef} type="button" className="btn-primary rq-evo-continue" onClick={onDismiss}>Continue</button>
            </>
          )}
          <ProgressionSaveStatus saved={saved} onRetry={onRetry} />
        </FiligreeSurface>
      </div>
    </div>
  );
}
