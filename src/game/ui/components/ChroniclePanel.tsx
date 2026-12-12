import { useMemo, useState } from "react";
import { ELEMENTS, ELEMENT_LIST, SKILLS, SPECIES } from "../../content";
import { isAdverseStatus, STATUS_NAMES } from "../../systems/status";
import type { StatusId } from "../../types";
import {
  getAdverseStatusDuration,
  getAffinityProgress,
  getAvailableChronicleTitles,
  getChronicleAchievements,
  getLineageCaptureBonus,
  getLineageCompanionBonus,
  getLineageDamageBonus,
  getLineageEscapeBonus,
  getMovementMultiplier,
  getNextLineageDamageThreshold,
  getNextMovementThreshold,
  selectChronicleTitle,
  type ChronicleState,
} from "../../systems/chronicle";
import { ItemPicture } from "./Illustration";
import { ElementCrests } from "./ReliquaryPrimitives";
import { BRAMBLE_MEMORIES } from "../../world/bramble";
import "./chronicle.css";

const count = (value: number) => value.toLocaleString();
const percent = (value: number) => value.toLocaleString(undefined, { style: "percent", maximumFractionDigits: 2 });
const adverseStatuses = (Object.keys(STATUS_NAMES) as StatusId[]).filter(isAdverseStatus);

export function ChroniclePanel({ state, onStateChange }: {
  state: ChronicleState;
  onStateChange: (state: ChronicleState) => void;
}) {
  const [filter, setFilter] = useState("");
  const query = filter.trim().toLocaleLowerCase();
  const rows = useMemo(() => Object.entries(state.lineages)
    .filter(([id]) => (SPECIES[id]?.name ?? id).toLocaleLowerCase().includes(query))
    .sort(([a, first], [b, second]) => second.defeats - first.defeats || a.localeCompare(b)), [state, query]);
  const achievements = getChronicleAchievements(state);
  const steps = state.counters.movement ?? 0;
  const trades = Object.values(state.merchants).reduce((sum, value) => Math.min(Number.MAX_SAFE_INTEGER, sum + value), 0);
  const discovered = Object.keys(state.counters).filter((key) => key.startsWith("discovery:")).length;
  const memories = BRAMBLE_MEMORIES.filter(({ mapId, id }) => state.counters[`discovery:${mapId}:${id}`]);
  const affinityRows = ELEMENT_LIST.map((id) => ({ id, ...getAffinityProgress(state, id) }))
    .filter(({ uses, victories, research }) => uses || victories || research);
  const recordedRarities = Object.keys(state.counters)
    .filter((key) => /^specimen(?:Sighted|Defeated|Bound):rarity:[^:]+$/.test(key))
    .map((key) => key.slice(key.lastIndexOf(":") + 1));
  const recordedClasses = Object.keys(state.counters)
    .filter((key) => /^specimen(?:Sighted|Defeated|Bound):class:[^:]+$/.test(key))
    .map((key) => key.slice(key.lastIndexOf(":") + 1));
  return (
    <div className="rq-chronicle">
      <label className="rq-chronicle-title-select">
        <span><ItemPicture id={state.displayTitle === "Wanderer" ? "compass" : "crown"} />Displayed title</span>
        <select value={state.displayTitle} onChange={(event) => onStateChange(selectChronicleTitle(state, event.target.value))}>
          {getAvailableChronicleTitles(state).map((title) => <option key={title}>{title}</option>)}
        </select>
      </label>
      <p className="rq-chronicle-note">You keep every earned effect when you change your displayed title.</p>

      <dl className="rq-chronicle-summary">
        {([["Sightings", state.totals.sightings], ["Defeats", state.totals.defeats], ["Bindings", state.totals.captures],
          ["Escapes", state.totals.escapes], ["Discoveries", discovered], ["Trades", trades]] as const).map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{count(value)}</dd></div>
        ))}
      </dl>

      <section className="rq-chronicle-activity">
        <h3>Road and field</h3>
        <p>{count(steps)} steps · ×{getMovementMultiplier(state).toFixed(2)} earned travel pace</p>
        <p>{count(getNextMovementThreshold(state) - steps)} steps to the next pace increase</p>
        <dl>
          {adverseStatuses.filter((status) => state.counters[`statusTaken:${status}`]).map((status) => {
            return <div key={status}><dt>{STATUS_NAMES[status]} exposures</dt><dd>{count(state.counters[`statusTaken:${status}`])}</dd></div>;
          })}
          {Object.entries(state.counters).filter(([key]) => key.startsWith("skillUse:"))
            .sort((first, second) => second[1] - first[1]).slice(0, 3).map(([key, value]) => {
              const id = key.slice("skillUse:".length);
              return <div key={key}><dt>{SKILLS[id]?.name ?? (id === "strike" ? "Strike" : id)}</dt><dd>{count(value)} uses</dd></div>;
            })}
        </dl>
      </section>

      <section className="rq-chronicle-activity">
        <h3>Lodge practice</h3>
        <p>{count(state.counters.lodgeLesson ?? 0)} focused {state.counters.lodgeLesson === 1 ? "lesson" : "lessons"} recorded · each lesson permanently trains one chosen attribute on one companion.</p>
      </section>

      {memories.length > 0 ? <section className="rq-chronicle-activity">
        <h3>Shared memories</h3>
        <ul className="rq-chronicle-list">
          {memories.map(({ id, title, text }) => <li key={id}><strong>{title}</strong><small>{text}</small></li>)}
        </ul>
      </section> : null}

      <details className="rq-chronicle-activity">
        <summary>Affinity mastery</summary>
        {affinityRows.length ? <>
          <p>Earn 1% technique power per 25 uses, 10 victories, or 4 research records in an affinity. Victories count affinities that contributed an effective action.</p>
          <ul className="rq-chronicle-list">
            {affinityRows.map(({ id, uses, victories, research, bonus }) => (
              <li key={id}>
                <div><ElementCrests elements={[id]} /><small>{count(uses)} uses · {count(victories)} victories · {count(research)} research</small></div>
                <div className="rq-chronicle-counts">
                  <span>+{percent(bonus)} {ELEMENTS[id].name} damage and technique healing</span>
                  <span>{25 - uses % 25} uses to the next use reward</span>
                </div>
              </li>
            ))}
          </ul>
        </> : <p>Use a technique or record a discovery to begin affinity research.</p>}
      </details>

      <details className="rq-chronicle-activity">
        <summary>Specimens and special feats</summary>
        <p>{count(state.counters.reaction ?? 0)} reactions · {count(state.counters.ascension ?? 0)} Ascensions · {count(state.counters.firstPactVictory ?? 0)} first-pact victories</p>
        {(["rarity", "class"] as const).map((category) => {
          const records = [...new Set(category === "rarity" ? recordedRarities : recordedClasses)];
          return records.length ? (
            <div key={category}>
              <h3>{category === "rarity" ? "Natural rarity" : "Classification"}</h3>
              <ul className="rq-chronicle-list">
                {records.map((id) => <li key={id}>
                  <strong>{id[0]?.toUpperCase()}{id.slice(1)}</strong>
                  <small>{count(state.counters[`specimenSighted:${category}:${id}`] ?? 0)} seen · {count(state.counters[`specimenDefeated:${category}:${id}`] ?? 0)} defeated · {count(state.counters[`specimenBound:${category}:${id}`] ?? 0)} bound</small>
                </li>)}
              </ul>
            </div>
          ) : null;
        })}
      </details>

      {achievements.length ? <section className="rq-chronicle-achievements">
        <h3>Achievements</h3>
        <ul>{achievements.map((achievement) => <li key={achievement.id}>
          <strong>{achievement.title}</strong><span>{achievement.description}</span>
        </li>)}</ul>
      </section> : null}

      <section>
        <div className="rq-chronicle-list-head">
          <h3>Lineage records</h3>
          <label>Find a lineage <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
        </div>
        {rows.length ? (
          <ul className="rq-chronicle-list">
            {rows.map(([id, record]) => {
              const next = getNextLineageDamageThreshold(state, id);
              const damage = getLineageDamageBonus(state, id);
              const companion = getLineageCompanionBonus(state, id);
              const binding = getLineageCaptureBonus(state, id);
              const escape = getLineageEscapeBonus(state, id);
              return (
                <li key={id}>
                  <div>
                    <strong>{SPECIES[id]?.name ?? id}</strong>
                    <small>{count(record.sightings)} seen · {count(record.defeats)} defeated · {count(record.captures)} bound</small>
                  </div>
                  <div className="rq-chronicle-counts">
                    {damage ? <span>+{percent(damage)} damage against this lineage</span> : null}
                    {companion ? <span>+{percent(companion)} attributes for your companions of this lineage</span> : null}
                    {binding ? <span>Up to +{percent(Math.min(1, binding))} binding chance</span> : null}
                    {escape ? <span>Up to +{percent(Math.min(1, escape))} escape chance</span> : null}
                    {adverseStatuses.filter((status) => state.counters[`statusTaken:${id}:${status}`]).map((status) => {
                      const duration = getAdverseStatusDuration(state, status, id);
                      return duration === 3 ? null : <span key={status}>{STATUS_NAMES[status]} from this lineage: {duration ? `−${3 - duration} turns` : "Immune"}</span>;
                    })}
                    <span>{count(next - record.defeats)} defeats to the next damage bonus</span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="rq-chronicle-note">{query ? "No known lineage matches." : "Encounter creatures to start your record."}</p>}
      </section>
    </div>
  );
}
