import { useMemo, useState } from "react";
import { SPECIES } from "../../content";
import { analyzeEvolutionGraph } from "../../systems/species-progression";
import { getAvailableChronicleTitles, getChronicleAchievements, getChronicleAnalytics, getLineageCaptureBonus, getLineageDamageBonus, getLineageEscapeBonus, getMerchantLoyaltyBonus, getMovementMultiplier, getNextLineageDamageThreshold, getNextMovementThreshold, getRootLineageId, selectChronicleTitle, type ChronicleState } from "../../systems/chronicle";
import "./chronicle.css";

const LINEAGES = analyzeEvolutionGraph(SPECIES).entries;

/** Standalone record panel; parent owns persistence and supplies the current earned state. */
export function ChroniclePanel({ state, onStateChange }: { state: ChronicleState; onStateChange?: (state: ChronicleState) => void }) {
  const [filter, setFilter] = useState("");
  const titleOptions = getAvailableChronicleTitles(state);
  const rows = useMemo(() => Object.entries(state.lineages)
    .map(([id, record]) => ({ id, record, species: SPECIES[id], bonus: getLineageDamageBonus(state, id) }))
    .filter((row) => !filter || (row.species?.name ?? row.id).toLocaleLowerCase().includes(filter.toLocaleLowerCase()))
    .sort((a, b) => (b.record.defeats - a.record.defeats) || a.id.localeCompare(b.id)), [state, filter]);
  const analytics = getChronicleAnalytics(state);
  const achievements = getChronicleAchievements(state);
  return <section className="rq-chronicle" aria-labelledby="rq-chronicle-title">
    <header className="rq-chronicle-head"><p className="rq-chronicle-kicker">Field record · living history</p><h2 id="rq-chronicle-title">The Chronicle</h2><p>Every encounter leaves a mark. Your record grows as you explore, bind, learn, and return.</p></header>
    <div className="rq-chronicle-summary" aria-label="Chronicle totals">
      <div><strong>{analytics.defeats.toLocaleString()}</strong><span>Defeats</span></div><div><strong>{analytics.captures.toLocaleString()}</strong><span>Bindings</span></div><div><strong>{analytics.escapes.toLocaleString()}</strong><span>Escapes</span></div><div><strong>{analytics.sightings.toLocaleString()}</strong><span>Sightings</span></div><div><strong>{analytics.knowledge.toLocaleString()}</strong><span>Discoveries</span></div>
    </div>
    <label className="rq-chronicle-title-select">Displayed title <select aria-label="Displayed Chronicle title" value={state.displayTitle} onChange={(e) => onStateChange?.(selectChronicleTitle(state, e.target.value))}>{titleOptions.map((title) => <option key={title}>{title}</option>)}</select></label>
    <div className="rq-chronicle-divider" aria-hidden="true" />
    <section className="rq-chronicle-activity" aria-labelledby="rq-chronicle-activity-title"><div><h3 id="rq-chronicle-activity-title">On the road</h3><p>{(analytics.activities.movement ?? 0).toLocaleString()} committed steps · next pace milestone at {getNextMovementThreshold(state).toLocaleString()} steps · movement ×{getMovementMultiplier(state).toFixed(2)}</p><p>Merchant loyalty improves buy and sell offers by {Math.round(getMerchantLoyaltyBonus(state) * 100)}%.</p></div><dl>{Object.entries(analytics.activities).filter(([, count]) => count > 0).map(([key, count]) => <div key={key}><dt>{key.replace(/([A-Z])/g, " $1")}</dt><dd>{count.toLocaleString()}</dd></div>)}</dl></section>
    {achievements.length > 0 && <section className="rq-chronicle-achievements" aria-labelledby="rq-chronicle-achievements-title"><h3 id="rq-chronicle-achievements-title">Marks in the margin</h3><ul>{achievements.map((achievement) => <li key={achievement.id}><strong>{achievement.title}{achievement.secret ? " · secret" : ""}</strong><span>{achievement.description}</span></li>)}</ul></section>}
    <div className="rq-chronicle-divider" aria-hidden="true" />
    <div className="rq-chronicle-list-head"><div><h3>Lineage records</h3><p>Permanent earned effects are recorded independently of this display title.</p></div><label>Find a lineage <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search known lineages" /></label></div>
    {rows.length ? <ul className="rq-chronicle-list">{rows.map(({ id, record, species, bonus }) => {
      const root = getRootLineageId(id);
      const effects = [bonus ? `+${Number((bonus * 100).toFixed(2))}% damage` : `${Math.max(0, getNextLineageDamageThreshold(state, root) - record.defeats)} defeats to next effect`, getLineageCaptureBonus(state, root) ? `+${(getLineageCaptureBonus(state, root) * 100).toFixed(1)}% capture chance` : "", getLineageEscapeBonus(state, root) ? `+${(getLineageEscapeBonus(state, root) * 100).toFixed(1)}% escape chance` : ""].filter(Boolean).join(" · ");
      return <li key={root}><div><strong>{species?.name ?? id}</strong><small>{LINEAGES[root]?.familyIds.map((stage) => SPECIES[stage]?.name ?? stage).join(" → ")}</small></div><div className="rq-chronicle-counts"><span>{record.defeats.toLocaleString()} defeats</span><span>{record.captures.toLocaleString()} bindings</span></div><div className="rq-chronicle-effect">{effects}</div></li>;
    })}</ul> : <p className="rq-chronicle-empty">No lineage entries yet. The world has plenty of stories waiting.</p>}
  </section>;
}
