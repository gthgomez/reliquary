import { useId, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ELEMENTS, ITEMS, SKILLS, currentStats } from "../../content.ts";
import type { BattleCue } from "./battle-tactics.ts";
import type { Beast, BattleState } from "../../types.ts";
import { ItemPicture } from "../components/Illustration.tsx";
import { AffinityIcon } from "../components/ReliquaryPrimitives.tsx";
import { skillMpAffordability, skillMpHint } from "../ui-chrome.ts";

export type BattleSubmenuProps = {
  phase: BattleState["phase"];
  menuIndex: number;
  party: Beast[];
  playerIndex: number;
  skillIds: string[];
  skillCue?: BattleCue;
  usableItemIds: string[];
  bindIds: string[];
  inventory: Record<string, number>;
  itemEligible: (id: string) => boolean;
  onPreview: (index: number) => void;
  onChoose: (index: number) => void;
};

export function BattleSubmenu({
  phase,
  menuIndex,
  party,
  playerIndex,
  skillIds,
  skillCue,
  usableItemIds,
  bindIds,
  inventory,
  itemEligible,
  onPreview,
  onChoose,
}: BattleSubmenuProps) {
  const active = party[playerIndex];
  const affinityDescriptionPrefix = useId();
  const lastPointerType = useRef<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [range, setRange] = useState<{ first: number; last: number } | null>(null);
  const forced = phase === "party" && active?.hp <= 0;

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || (!forced && phase !== "skills")) return;
    const viewport = forced ? list.parentElement! : list;
    const measure = () => {
      if (forced) return;
      if (list.scrollHeight <= list.clientHeight + 1) {
        setRange(null);
        return;
      }
      // Count whole rows, not the sliver of the next move behind the actions.
      const bounds = list.getBoundingClientRect();
      const rows = Array.from(list.children, row => row.getBoundingClientRect());
      let first = rows.findIndex(row => row.top >= bounds.top - 1);
      let last = rows.filter(row => row.bottom <= bounds.bottom + 1).length - 1;
      if (first < 0 || first > last) {
        // A swipe in a one-row viewport can stop between two moves.
        first = last = rows.findIndex(row => row.bottom >= bounds.top + bounds.height / 2);
      }
      setRange(old => old?.first === first && old.last === last ? old : { first, last });
    };
    // Keyboard selection already scrolls in BattleHud. Rotation and font
    // changes can move the same selection outside a newly shorter viewport.
    const reveal = () => {
      list.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      measure();
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(viewport);
    if (forced) observer.observe(list);
    else viewport.addEventListener("scroll", measure);
    reveal();
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", measure);
    };
  }, [forced, phase, skillIds.length]);
  const rowProps = (index: number) => ({
    "data-battle-row": index,
    tabIndex: index === menuIndex ? 0 : -1,
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      lastPointerType.current = event.pointerType;
    },
    onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => {
      // Scrolling a selected row beneath a stationary pointer should not
      // replace the keyboard selection.
      if (event.pointerType === "touch") return;
      lastPointerType.current = event.pointerType;
      if (index !== menuIndex) onPreview(index);
    },
    onFocus: () => {
      if (lastPointerType.current === "touch") return;
      lastPointerType.current = null;
      onPreview(index);
    },
    onKeyDown: () => {
      lastPointerType.current = null;
    },
  });
  const touchPreviewOnly = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const previewOnly = event.detail > 0 && lastPointerType.current === "touch";
    lastPointerType.current = null;
    return previewOnly;
  };

  if (phase === "skills") {
    if (!skillIds.length || !active) {
      return <p className="battle-submenu-empty">No techniques have been learned yet.</p>;
    }
    const next = range && range.last < skillIds.length - 1 ? range.last + 1 : 0;
    const cueIndex = skillCue?.skillId ? skillIds.indexOf(skillCue.skillId) : -1;
    const cueBelow = range && cueIndex > range.last;
    const showMore = () => {
      listRef.current?.children[next]?.scrollIntoView({ block: "start", inline: "nearest" });
      onPreview(next);
    };
    return <>
      <ul ref={listRef} id={affinityDescriptionPrefix} className="cmd cmd-scroll cmd-skills" aria-label="Techniques">
        {skillIds.map((skillId, index) => {
          const skill = SKILLS[skillId];
          const cost = skill?.mp ?? 0;
          const afford = skillMpAffordability(active.mp, cost);
          const unaffordable = afford === "unaffordable";
          const descriptionId = skill ? `${affinityDescriptionPrefix}-${skillId}` : undefined;
          return (
            <li key={skillId}>
              <button
                type="button"
                {...rowProps(index)}
                className={`${index === menuIndex ? "active" : ""} skill-${afford}`}
                data-skill-cue={index === cueIndex ? skillCue?.tag : undefined}
                aria-description={index === cueIndex ? skillCue?.line : undefined}
                aria-disabled={unaffordable}
                aria-describedby={descriptionId}
                onClick={(event) => {
                  if (touchPreviewOnly(event)) {
                    onPreview(index);
                    return;
                  }
                  if (unaffordable) {
                    onPreview(index);
                    return;
                  }
                  onChoose(index);
                }}
              >
                <span className="cmd-skill-main">
                  <span className="cmd-skill-name">{skill ? <AffinityIcon element={skill.element} /> : null}{skill?.name ?? skillId}</span>
                  <em>{skillMpHint(active.mp, cost)}</em>
                  {skill ? <span id={descriptionId} hidden>{ELEMENTS[skill.element].name} affinity</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {range && <button type="button" className="btn-ghost cmd-skill-pages"
        data-skill-cue={cueBelow ? skillCue?.tag : undefined}
        aria-description={cueBelow ? skillCue?.line : undefined}
        aria-controls={affinityDescriptionPrefix}
        aria-label={`${next ? "More skills" : "Top of skills"}. Showing ${range.first + 1} to ${range.last + 1} of ${skillIds.length}`}
        onClick={showMore}
        onKeyDown={event => {
          if (event.key.toLowerCase() !== "z") return;
          event.stopPropagation();
          if (!event.repeat) showMore();
        }}>
        <span>{range.first === range.last ? range.first + 1 : `${range.first + 1}–${range.last + 1}`} of {skillIds.length}</span>
        <strong>{cueBelow ? skillCue?.tag + " ↓" : next ? "More ↓" : "Top ↑"}</strong>
      </button>}
    </>;
  }

  if (phase === "items") {
    if (!usableItemIds.length) {
      return <p className="battle-submenu-empty">The pack holds nothing usable in battle.</p>;
    }
    return (
      <ul className="cmd cmd-scroll" aria-label="Battle items">
        {usableItemIds.map((id, index) => {
          const eligible = itemEligible(id);
          return (
            <li key={id}>
              <button
                type="button"
                {...rowProps(index)}
                className={`${index === menuIndex ? "active" : ""}${eligible ? "" : " is-inert"}`}
                aria-disabled={!eligible}
                onClick={(event) => {
                  if (touchPreviewOnly(event)) {
                    onPreview(index);
                    return;
                  }
                  if (!eligible) {
                    onPreview(index);
                    return;
                  }
                  onChoose(index);
                }}
              >
                <span><ItemPicture id={id} />{ITEMS[id]?.name ?? id}</span>
                <em>×{inventory[id] ?? 0}</em>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  if (phase === "bind") {
    if (!bindIds.length) {
      return <p className="battle-submenu-empty">No binding sigils in the pack.</p>;
    }
    return (
      <ul className="cmd cmd-scroll" aria-label="Binding sigils">
        {bindIds.map((id, index) => (
          <li key={id}>
            <button
              type="button"
              {...rowProps(index)}
              className={index === menuIndex ? "active" : ""}
              onClick={(event) => {
                if (touchPreviewOnly(event)) {
                  onPreview(index);
                  return;
                }
                onChoose(index);
              }}
            >
              <span><ItemPicture id={id} />{ITEMS[id]?.name ?? id}</span>
              <em>×{inventory[id] ?? 0}</em>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  if (phase === "party") {
    if (!party.length) {
      return <p className="battle-submenu-empty">No companions answer the call.</p>;
    }
    return (
      <ul ref={listRef} className="cmd cmd-scroll cmd-party" data-forced={forced || undefined} aria-label="Companions">
        {party.map((beast, index) => {
          const stats = currentStats(beast);
          const fainted = beast.hp <= 0;
          const alreadyActive = index === playerIndex;
          const inert = fainted || alreadyActive;
          const statusLabel = fainted
            ? "Fainted"
            : alreadyActive
              ? "In battle"
              : `HP ${beast.hp}/${stats.hp} · MP ${beast.mp}/${stats.mp}`;
          return (
            <li key={beast.uid}>
              <button
                type="button"
                {...rowProps(index)}
                className={`cmd-party-row${index === menuIndex ? " active" : ""}${inert ? " is-inert" : ""}`}
                aria-disabled={inert}
                aria-label={`${beast.nickname}. ${statusLabel}`}
                onClick={(event) => {
                  if (touchPreviewOnly(event)) {
                    onPreview(index);
                    return;
                  }
                  if (inert) {
                    onPreview(index);
                    return;
                  }
                  onChoose(index);
                }}
              >
                <span className="cmd-party-name">{beast.nickname}</span>
                <span className="cmd-party-meta">
                  <em>{statusLabel}</em>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return null;
}
