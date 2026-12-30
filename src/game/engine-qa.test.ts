import assert from "node:assert/strict";
import { test } from "node:test";
import { bootWithTestArtwork } from "./test-artwork.ts";
import { isElderhallCandidateBuild } from "./build-flags.ts";
import { ReliquaryGame, ROOT_MENU, TILE } from "./engine.ts";
import { currentStats, ELEMENTS, makeBeast, setLineageStatBonus, SKILLS, SPECIES } from "./content.ts";
import { createChronicleState, reduceChronicle } from "./systems/chronicle.ts";
import { playerActsFirst } from "./systems/combat.ts";
import { typeModRatio } from "./systems/combat-knowledge.ts";
import { SAVE_BACKUP, SAVE_FORWARD_KEY, SAVE_KEY, SAVE_VERSION, WORLD_REVISION, loadSave, parseSave } from "./save.ts";
import { MAPS } from "./maps.ts";
import { makeElderhallCandidate } from "./maps/elderhall-candidate.ts";
import { chooseTileVariant } from "./world/terrain.ts";
import { tileAtlasQuadrant } from "./render/tile-surface.ts";
import { resolveWorldPropLayout } from "./render/world-actors.ts";
import { battleAnimDurationMs } from "./render/battle-creature-anim.ts";
import { isOccupied } from "./world/movement.ts";
import { visibleObjects } from "./world/object-state.ts";
import type { Beast } from "./types.ts";

async function withGame(
  run: (
    game: ReliquaryGame,
    frame: (ts: number) => void,
    events: Map<string, EventListener>,
  ) => void,
  options: { random?: () => number; search?: string } = {},
) {
  const globals = globalThis as Record<string, unknown>;
  const names = [
    "window",
    "document",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "localStorage",
    "HTMLElement",
  ];
  const previous = names.map((name) => [name, globals[name]] as const);
  let callback: (ts: number) => void = () => {};
  const events = new Map<string, EventListener>();
  globals.window = {
    location: { search: options.search ?? (process.env.RELIQUARY_TEST_PROFILE
      ? "?retro=" + process.env.RELIQUARY_TEST_PROFILE
      : process.env.RELIQUARY_TEST_ADAPTIVE === "1" ? "?adaptive=1" : "") },
    addEventListener: (name: string, fn: EventListener) => events.set(name, fn),
    removeEventListener() {},
  };
  globals.document = {
    visibilityState: "visible",
    addEventListener: (name: string, fn: EventListener) => events.set(name, fn),
    removeEventListener() {},
  };
  globals.HTMLElement = class {};
  globals.requestAnimationFrame = (fn: (ts: number) => void) => {
    callback = fn;
    return 1;
  };
  globals.cancelAnimationFrame = () => {};
  globals.localStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error("quota");
    },
  };
  const game = new ReliquaryGame({ random: options.random ?? (() => 0.5) });
  try {
    await bootWithTestArtwork(game, {
      width: 0,
      height: 0,
      getContext: () => null,
    } as unknown as HTMLCanvasElement);
    run(game, (ts) => callback(ts), events);
  } finally {
    game.destroy();
    for (const [name, value] of previous) {
      if (value === undefined) delete globals[name];
      else globals[name] = value;
    }
  }
}

test("toast expiry reaches the subscribed UI without another input", async () => {
  await withGame((game, frame) => {
    game.toastMsg("Temporary");
    for (let ts = 100; ts <= 2600; ts += 100) frame(ts);
    assert.equal(game.toast, null);
    assert.equal(game.getSnapshot().toast, null);
  });
});

test("hiding the title never writes over an existing playthrough", async () => {
  await withGame((game, frame, events) => {
    let writes = 0;
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: () => null,
      setItem: () => {
        writes++;
      },
    };
    Object.assign(document, { visibilityState: "hidden" });
    events.get("visibilitychange")!(new Event("visibilitychange"));
    frame(16);
    frame(32);
    assert.equal(writes, 0);
    assert.equal(game.playTime, 0);
  });
});

test("keyboard repeat cannot toggle the menu repeatedly", async () => {
  await withGame((game, _frame, events) => {
    game.mode = "world";
    const keydown = events.get("keydown")!;
    const event = { code: "KeyM", target: null, repeat: false, preventDefault() {} };
    keydown(event as unknown as Event);
    assert.equal(game.menu, "root");
    keydown({ ...event, repeat: true } as unknown as Event);
    assert.equal(game.menu, "root");
  });
});

test("releasing the last turn key enables a contextual action before the next frame", async () => {
  await withGame((game, frame, events) => {
    game.mode = "world";
    assert.ok(window.__controlsTest?.warp, "the browser-test fixture exposes world travel");
    window.__controlsTest.warp("grove", 4, 7);
    const sendKey = (name: string, code: string) => {
      events.get(name)!({ code, target: null, repeat: false, preventDefault() {} } as unknown as Event);
    };
    sendKey("keydown", "ArrowUp");
    frame(100);
    assert.equal(game.mapId, "grove");
    assert.equal(game.getSnapshot().interaction, null, "arrival gate still owns input while a direction is held");
    sendKey("keyup", "ArrowUp");
    assert.equal(game.getSnapshot().interaction?.label, "Inspect Emberkit");
    sendKey("keydown", "KeyZ");
    assert.equal(game.getSnapshot().dialog?.speciesId, "emberkit");
  });
});

test("companion management opens from Party and Storage returns through Party", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "root";
    assert.deepEqual(ROOT_MENU, ["Party", "Pack", "Reliquary", "Chronicle", "Save", "Settings", "Close"]);
    game.chooseMenu(ROOT_MENU.indexOf("Party"));
    assert.equal(game.menu, "party");
    game.openMenuSection("storage", null);
    assert.equal(game.menu, "storage");
    game.cancel();
    assert.equal(game.menu, "party");
    game.cancel();
    assert.equal(game.menu, "root");
    assert.equal(game.menuIndex, ROOT_MENU.indexOf("Party"));
  });
});

test("practice trains a capable party creature and charges only on success", async () => {
  await withGame((game) => {
    const beast = makeBeast("emberkit", 5);
    game.party = [beast];
    game.mode = "battle";
    game.menu = "party";
    game.gold = 100;
    game.trainCreature(beast.uid);
    assert.equal(game.gold, 100);
    assert.equal(beast.exp, 0);
    game.mode = "world";
    game.trainCreature(beast.uid);
    assert.equal(game.gold, 55);
    assert.ok(beast.exp > 0 || beast.level > 5);
    beast.hp = 0;
    game.trainCreature(beast.uid);
    assert.equal(game.gold, 55);
  });
});

test("independent accepted and applied evolution states survive a reload without duplicate rewards", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    game.mode = "world";
    const beast = makeBeast("emberkit", 40);
    game.party = [beast, makeBeast("gutterrat", 12)];
    game.requestEvolution(beast.uid);
    assert.equal(loadSave()?.party[0]?.speciesId, "emberkit");
    assert.equal(loadSave()?.evolutionPresentation?.phase, "accepted");
    game.mode = "title";
    game.continueGame();
    game.commitEvolution();
    assert.equal(game.party[0]?.speciesId, "pyrefox");
    assert.equal(game.caught.pyrefox, true);
    assert.equal(game.caught.crownwyrm, undefined);
    assert.equal(loadSave()?.evolutionPresentation?.phase, "applied");
    game.mode = "title";
    game.continueGame();
    game.commitEvolution();
    assert.equal(game.records.pyrefox?.boundCount, 1);
    game.dismissEvolutionNotice();
    game.requestEvolution(beast.uid);
    game.commitEvolution();
    game.dismissEvolutionNotice();
    game.requestEvolution(game.party[1]!.uid);
    game.commitEvolution();
    assert.equal(game.caught.crownwyrm, true);
    assert.equal(game.caught.gravegnaw, true);
    assert.equal(game.party[0]?.uid, beast.uid);
    assert.equal(game.party[0]?.level, 40);
  });
});

test("failed persistence never advertises an available save", async () => {
  await withGame((game) => {
    assert.equal(game.hasSave, false);
    game.persist();
    assert.equal(game.hasSave, false);
    assert.equal(game.getSnapshot().saveIssue, "storage");
  });
});

test("a failed save remains actionable after a toast expires and clears only after a successful retry", async () => {
  await withGame((game, frame) => {
    game.mode = "world";
    game.toastMsg("The grass stills.");
    assert.equal(game.persist(), false);
    assert.equal(game.getSnapshot().saveIssue, "storage");
    for (let ts = 100; ts <= 2600; ts += 100) frame(ts);
    assert.equal(game.getSnapshot().toast, null);
    assert.equal(game.getSnapshot().saveIssue, "storage");

    const stored = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
    assert.equal(game.retrySaveWrite(), true);
    assert.equal(game.getSnapshot().saveIssue, null);
    assert.ok(loadSave());
  });
});

test("focused buttons keep native activation but suppress held Enter", async () => {
  await withGame((_game, _frame, events) => {
    const target = Object.assign(new HTMLElement(), {
      closest: (selector: string) => (selector === "button" ? target : null),
    });
    let prevented = 0;
    const event = {
      target,
      code: "Enter",
      repeat: false,
      preventDefault() {
        prevented++;
      },
    };
    events.get("keydown")!(event as unknown as Event);
    assert.equal(prevented, 0);
    events.get("keydown")!({ ...event, repeat: true } as unknown as Event);
    assert.equal(prevented, 1);
  });
});

test("passive restored HUD focus yields Enter to world interact and restores canvas focus on movement", async () => {
  await withGame((game, _frame, events) => {
    game.mode = "world";
    game.mapId = "elderhall";
    const maren = MAPS.elderhall.npcs.find((npc) => npc.id === "maren")!;
    game.tx = maren.x;
    game.ty = maren.y + 1;
    game.dir = 3;
    let canvasFocused = 0;
    (game.canvas as unknown as { focus?: (opts?: { preventScroll?: boolean }) => void }).focus = () => {
      canvasFocused += 1;
    };
    const passiveHud = Object.assign(new HTMLElement(), {
      dataset: { hudFocusMode: "passive" },
      closest: (selector: string) => (selector === "button" ? passiveHud : null),
    });
    let prevented = 0;
    events.get("keydown")!({
      target: passiveHud,
      code: "ArrowLeft",
      repeat: false,
      preventDefault() {
        prevented++;
      },
    } as unknown as Event);
    assert.equal(canvasFocused, 1, "directional movement shifts focus from HUD button to world canvas");
    assert.equal(prevented, 1);
    events.get("keydown")!({
      target: passiveHud,
      code: "Enter",
      repeat: false,
      preventDefault() {
        prevented++;
      },
    } as unknown as Event);
    assert.equal(game.menu, null, "Enter must not open menu when HUD button is passively restored");
    assert.equal(game.getSnapshot().dialog?.speaker, "Elder Maren", "Enter interacts with faced NPC");
  });
});

test("arrow navigation moves focus to the selected menu button", async () => {
  await withGame((game, _frame, events) => {
    game.mode = "world";
    game.menu = "root";
    let focused = 0;
    const buttons = Array.from({ length: ROOT_MENU.length }, (_, index) => ({
      disabled: index === 1,
      focus: () => {
        focused = index;
      },
    }));
    const list = { querySelectorAll: () => buttons };
    const target = Object.assign(new HTMLElement(), {
      closest: (selector: string) => (selector === "ul.cmd, ul.menu-list" ? list : null),
    });
    events.get("keydown")!({
      target,
      code: "ArrowDown",
      repeat: false,
      preventDefault() {},
    } as unknown as Event);
    assert.equal(game.menuIndex, 2);
    assert.equal(focused, 2);
  });
});

test("root menu arrows move focus between the sticky Close and menu rows", async () => {
  await withGame((game, _frame, events) => {
    game.mode = "world";
    game.menu = "root";
    game.menuIndex = ROOT_MENU.length - 1;
    let focused = -1;
    const buttons = Array.from({ length: ROOT_MENU.length }, (_, index) => ({
      disabled: false,
      focus: () => { focused = index; },
    }));
    const panel = { querySelectorAll: () => buttons };
    const target = Object.assign(new HTMLElement(), {
      closest: (selector: string) => selector === ".overlay-panel" ? panel : null,
    });
    events.get("keydown")!({ target, code: "ArrowUp", repeat: false, preventDefault() {} } as unknown as Event);
    assert.equal(game.menuIndex, ROOT_MENU.length - 2);
    assert.equal(focused, ROOT_MENU.length - 2, "focus follows selection out of the footer");
    events.get("keydown")!({ target, code: "ArrowDown", repeat: false, preventDefault() {} } as unknown as Event);
    assert.equal(focused, ROOT_MENU.length - 1, "focus returns to the sticky Close button");
  });
});

test("root menu wraps over its actions and cancel closes it", async () => {
  await withGame((game, _frame, events) => {
    game.mode = "world";
    game.menu = "root";
    game.menuIndex = ROOT_MENU.length - 1;
    game.menuConfirm();
    assert.equal(game.menu, null, "confirming the Close row closes the menu");
    game.menu = "root";
    game.menuIndex = ROOT_MENU.length - 1;
    events.get("keydown")!({ target: null, code: "ArrowDown", repeat: false, preventDefault() {} } as unknown as Event);
    assert.equal(game.menuIndex, 0);
    game.menuIndex = ROOT_MENU.length;
    game.menuConfirm();
    assert.equal(game.menu, "root", "a stale index must not close the menu or invoke an action");
    game.cancel();
    assert.equal(game.menu, null);
  });
});

test("Lantern prioritizes gameplay destinations and restores the row after Back", async () => {
  await withGame((game) => {
    assert.deepEqual(ROOT_MENU.slice(0, 4), ["Party", "Pack", "Reliquary", "Chronicle"]);
    game.mode = "world";
    game.menu = "root";
    game.chooseMenu(ROOT_MENU.indexOf("Reliquary"));
    assert.equal(game.getSnapshot().menu, "reliquary");
    game.cancel();
    assert.equal(game.getSnapshot().menu, "root");
    assert.equal(game.getSnapshot().menuIndex, ROOT_MENU.indexOf("Reliquary"));
  });
});

test("successful persistence advertises Continue and returns true", async () => {
  await withGame((game) => {
    const slots = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => slots.get(key) ?? null,
      setItem: (key: string, value: string) => slots.set(key, value),
      removeItem: (key: string) => slots.delete(key),
    };
    assert.equal(game.persist(), true);
    assert.equal(game.hasSave, true);
    assert.ok(slots.has(SAVE_KEY));
  });
});

test("fainted active beast remains selected until the survivor is confirmed", async () => {
  await withGame((game) => {
    game.party = [makeBeast("emberkit", 5), makeBeast("mirewhelp", 5)];
    window.__controlsTest!.startWild!();
    game.party[0]!.hp = 0;
    (game as unknown as { playerDown(): void }).playerDown();
    assert.equal(game.battle!.phase, "party");
    assert.equal(game.battle!.playerIndex, 0);
    assert.equal(game.battle!.menuIndex, 1);
    game.cancel();
    assert.equal(game.battle!.phase, "party");
  });
});

test("foe retaliation targets the incoming beast on a voluntary switch", async () => {
  await withGame((game) => {
    game.party = [makeBeast("emberkit", 5), makeBeast("mirewhelp", 5)];
    window.__controlsTest!.startWild!();
    const outgoingHp = game.party[0]!.hp;
    const incomingHp = game.party[1]!.hp;
    (game as unknown as { playerAction(act: { type: string; index: number }): void }).playerAction({
      type: "switch",
      index: 1,
    });
    assert.equal(game.party[0]!.hp, outgoingHp);
    assert.ok(game.party[1]!.hp < incomingHp);
  });
});

test("a caught beast can take a nickname, and declining leaves the species name", async () => {
  await withGame((game, frame) => {
    const stored = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    };
    game.party = [makeBeast("emberkit", 5)];
    game.flags.starter = true;
    (game as unknown as { random: () => number }).random = () => 0;
    let ts = 100;
    const catchOne = () => {
      const foe = makeBeast("gutterrat", 2);
      foe.hp = 1;
      (game as unknown as { beginWild(foe: Beast): void }).beginWild(foe);
      game.chooseBattleCommand("Bind");
      game.chooseBattle(0);
      const end = ts + 3000;
      for (; ts <= end; ts += 100) frame(ts);
      assert.equal(game.battle?.phase, "win");
      game.confirm();
    };
    catchOne();
    const offer = game.getSnapshot().dialog;
    assert.match(offer?.text ?? "", /accepts the compact/);
    assert.equal(offer?.doneLabel, "Give a name");
    const kept = game.party[1]!.nickname;
    game.cancel();
    assert.equal(game.getSnapshot().namePrompt, null);
    game.mode = "title";    game.continueGame();
    assert.equal(game.namePrompt, null, "declining the capture offer is durable");
    assert.equal(game.party[1]!.nickname, kept);

    catchOne();
    game.confirm();
    assert.equal(game.getSnapshot().namePrompt?.kind, "tame");
    const beforeBlank = game.party[2]!.nickname;
    game.updateCreatureNameDraft("");
    game.namePrompt = null;
    game.mode = "title";    game.continueGame();
    assert.equal(game.getSnapshot().namePrompt?.draft, "", "an empty draft does not restore the default text");
    game.submitCreatureName("   ");
    assert.equal(game.getSnapshot().namePrompt, null);
    assert.equal(game.party[2]!.nickname, beforeBlank);

    catchOne();
    game.confirm();
    game.submitCreatureName("Pebble");
    assert.equal(game.party[3]!.nickname, "Pebble");
    assert.equal(game.getSnapshot().namePrompt, null);

    while (game.party.length < 4) game.party.push(makeBeast("mirewhelp", 5));
    catchOne();
    game.confirm();
    const boxed = game.box.at(-1)!;
    game.updateCreatureNameDraft("Moss".repeat(10));
    game.updateCreatureNameDraft("Moss".repeat(11));
    game.namePrompt = null;
    game.mode = "title";    game.continueGame();
    assert.equal(game.getSnapshot().namePrompt?.uid, boxed.uid);
    assert.equal(game.getSnapshot().namePrompt?.draft, "Moss".repeat(10));
    game.submitCreatureName("Moss".repeat(10));
    assert.equal(game.box.find((beast) => beast.uid === boxed.uid)?.nickname, "Moss".repeat(10));
    game.mode = "title";    game.continueGame();
    assert.equal(game.namePrompt, null, "confirmed captured companion never reopens the offer");
  });
});

test("failed binding remains visible alongside the foe's response", async () => {
  await withGame((game, frame) => {
    game.party = [makeBeast("emberkit", 5)];
    window.__controlsTest!.startWild!();
    (game as unknown as { tryCatch(item: string): void }).tryCatch("common_sigil");
    for (let ts = 100; ts <= 3000; ts += 100) frame(ts);
    assert.match(game.battle!.log.join(" "), /broke the sigil/);
  });
});

test("items with no effect are not consumed and do not spend a battle turn", async () => {
  await withGame((game) => {
    const beast = makeBeast("emberkit", 5);
    game.party = [beast];
    const use = (id: string) =>
      (
        game as unknown as { useItem(item: string, target: typeof beast, inBattle: boolean): void }
      ).useItem(id, beast, false);
    const tonics = game.inventory.tonic!;
    use("tonic");
    assert.equal(game.inventory.tonic, tonics);
    const salves = game.inventory.salve!;
    use("salve");
    assert.equal(game.inventory.salve, salves);
    beast.status = "ward";
    use("salve");
    assert.equal(game.inventory.salve, salves);
    assert.equal(beast.status, "ward");
    beast.status = null;
    game.inventory.phoenix_ash = 1;
    use("phoenix_ash");
    assert.equal(game.inventory.phoenix_ash, 1);
    (game as unknown as { beginWild(foe: Beast): void }).beginWild(makeBeast("gutterrat", 2));
    game.chooseBattleCommand("Item");
    game.chooseBattle(game.usableItems().indexOf("tonic"));
    assert.equal(game.inventory.tonic, tonics);
    assert.equal(beast.hp, currentStats(beast).hp);
    assert.equal(game.battle!.phase, "items");
    beast.hp = 1;
    use("tonic");
    assert.equal(game.inventory.tonic, tonics - 1);
    assert.equal(beast.hp, currentStats(beast).hp);
    beast.hp = 0;
    use("phoenix_ash");
    assert.equal(game.inventory.phoenix_ash, 0);
    assert.ok(beast.hp > 0);
  });
});

test("a queued offer never requests a rename and opens from the storage menu too", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "storage";
    const beast = makeBeast("emberkit", 17);
    beast.pendingSkills = ["flare"];
    game.party = [beast];
    game.selectedUid = null;
    game.menuIndex = 0;
    game.menuConfirm();
    const actions = (game as unknown as { cardActions: () => string[] }).cardActions();
    assert.ok(actions.includes("learn"));
    game.menuIndex = actions.indexOf("learn");
    game.menuConfirm();
    assert.equal(game.menu, "learn");
    assert.deepEqual(game.getSnapshot().learnMenu, { uid: beast.uid, nickname: beast.nickname, skill: "flare" });
    assert.equal(game.selectedUid, null);
    game.cancel();
    assert.equal(game.menu, "storage");
  });
});

test("closing the menu forgets a half-open card action", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "party";
    const beast = makeBeast("emberkit", 5);
    game.party = [beast];
    game.gold = 500;
    game.menuIndex = 0;
    game.menuConfirm();
    assert.deepEqual(game.cardAction, { uid: beast.uid });
    game.toggleMenu();
    assert.equal(game.cardAction, null);
    assert.equal(game.menu, null);
    game.toggleMenu();
    game.menuIndex = 0;
    game.menuConfirm();
    assert.equal(game.menu, "party");
    // The next confirm opens a card sheet instead of running a stale action.
    game.menuConfirm();
    assert.deepEqual(game.cardAction, { uid: beast.uid });
    assert.equal(game.gold, 500);
    assert.equal(beast.exp, 0);
  });
});

test("a field item is used at once rather than asking which companion", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "items";
    const lead = makeBeast("emberkit", 5);
    const second = makeBeast("mothwisp", 5);
    game.party = [lead, second];
    game.inventory = { quiet_bell: 1 };
    game.menuIndex = 0;
    game.menuConfirm();
    assert.equal(game.packTarget, null);
    assert.equal(game.menu, "items");
    assert.equal(game.inventory.quiet_bell, 0);
  });
});

test("exporting hands out the live state as a readable file", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.playerName = "Rowan";
    game.gold = 275;
    game.party = [makeBeast("emberkit", 5)];
    let handed: { name: string; text: string } | null = null;
    game.exportFile = (name, text) => { handed = { name, text }; return true; };
    assert.equal(game.exportGame(), true);
    assert.deepEqual(handed!.name, "reliquary-rowan.json");
    const read = parseSave(handed!.text);
    assert.equal(read?.gold, 275);
    assert.equal(read?.party[0]?.speciesId, "emberkit");
    game.exportFile = null;
    assert.equal(game.exportGame(), false);
    assert.match(game.getSnapshot().toast ?? "", /will not hand out/);
  });
});

test("importing an unreadable file changes nothing", async () => {
  await withGame((game) => {
    const slots = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => slots.get(key) ?? null,
      setItem: (key: string, value: string) => slots.set(key, value),
      removeItem: (key: string) => slots.delete(key),
    };
    game.mode = "world";
    game.playerName = "Rowan";
    game.gold = 200;
    game.party = [makeBeast("emberkit", 5)];
    assert.equal(game.persist(), true);
    const good = slots.get(SAVE_KEY);
    assert.equal(game.importGame("not a save at all"), false);
    assert.match(game.getSnapshot().dialog?.text ?? "", /nothing was changed/i);
    assert.equal(game.gold, 200);
    assert.equal(slots.get(SAVE_KEY), good);
    // Schema-valid JSON that fails semantics (off-map position) is refused too.
    const offMap = JSON.stringify({ ...game.currentSave(), x: 9_999 });
    assert.equal(game.importGame(offMap), false);
    assert.equal(slots.get(SAVE_KEY), good);
  });
});

test("importing a future-world file leaves the current run and stored saves untouched", async () => {
  await withGame((game) => {
    const slots = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => slots.get(key) ?? null,
      setItem: (key: string, value: string) => slots.set(key, value),
      removeItem: (key: string) => slots.delete(key),
    };
    game.mode = "world";
    game.gold = 200;
    assert.equal(game.persist(), true);
    const before = new Map(slots);
    const current = game.currentSave();
    assert.equal(game.importGame(JSON.stringify({ ...current, worldRevision: WORLD_REVISION + 1, gold: 999 })), false);
    assert.deepEqual(game.currentSave(), current);
    assert.deepEqual(slots, before);
    assert.match(game.getSnapshot().dialog?.text ?? "", /nothing was changed/i);
  });
});

for (const slot of [SAVE_KEY, SAVE_BACKUP]) {
  test(`importing a compatible save aborts if the forward record in ${slot} cannot be archived`, async () => {
    await withGame((game) => {
      game.mode = "world";
      game.gold = 200;
      const current = game.currentSave();
      const slots = new Map([
        [SAVE_KEY, JSON.stringify(current)],
        [SAVE_BACKUP, JSON.stringify(current)],
      ]);
      slots.set(slot, JSON.stringify({ ...current, version: SAVE_VERSION + 1 }));
      const before = new Map(slots);
      (globalThis as Record<string, unknown>).localStorage = {
        getItem: (key: string) => slots.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (key === SAVE_FORWARD_KEY) throw new Error("archive quota exceeded");
          slots.set(key, value);
        },
        removeItem: (key: string) => slots.delete(key),
      };
      assert.equal(game.importGame(JSON.stringify({ ...current, gold: 999 })), false);
      assert.deepEqual(game.currentSave(), current);
      assert.deepEqual(slots, before);
      assert.match(game.getSnapshot().dialog?.text ?? "", /could not verify the imported record/i);
    });
  });
}

test("Continue compares against the exact record it opened when a second tab changes the primary", async () => {
  await withGame(game => {
    const loaded = JSON.stringify({ ...game.currentSave(), playerName: "Rowan", gold: 100 });
    const changed = JSON.stringify({ ...game.currentSave(), playerName: "Wren", gold: 300 });
    let first = true;
    let durable = loaded;
    Object.assign(localStorage, {
      getItem(key: string) {
        if (key !== SAVE_KEY) return null;
        if (!first) return durable;
        first = false;
        durable = changed;
        return loaded;
      },
      setItem(key: string, value: string) { if (key === SAVE_KEY) durable = value; },
    });
    game.continueGame();
    assert.equal(game.playerName, "Rowan");
    assert.equal(game.mode, "world");
    assert.equal(game.persist(), false);
    assert.equal(game.getSnapshot().saveIssue, "conflict");
    assert.equal(durable, changed);
  });
});

test("an interrupted Scorch paints the interruption profile at Normal pace", async () => {
  await withGame((game, frame) => {
    game.mode = "world";
    const lead = makeBeast("emberkit", 24);
    lead.skills = ["scorch"];
    lead.status = "freeze";
    lead.statusTurns = 2;
    game.party = [lead];
    game.setBattleSpeed("normal");
    (game as unknown as { beginWild(foe: Beast): void }).beginWild(makeBeast("pebblet", 4));
    frame(1);
    frame(17);
    assert.equal(game.battle?.animCue?.skillId, "entry");
    game.chooseBattleCommand("Skill");
    game.chooseBattle(0);
    const painted = new Set<string>();
    for (let t = 16; t < 6000 && game.battle?.phase === "anim"; t += 16) {
      frame(t);
      if (game.battle.animCue) painted.add(game.battle.animCue.skillId);
    }
    assert.ok(painted.has("interrupt"));
    assert.ok(!painted.has("scorch"));
    assert.equal(game.party[0]!.mp, lead.mp);
  }, { random: () => 0.25 });
});

test("import confirmation protects a journey replaced while the prompt was open", async () => {
  await withGame(game => {
    game.mode = "world";
    game.menu = "settings";
    let durable = JSON.stringify(game.currentSave());
    Object.assign(localStorage, {
      getItem: (key: string) => key === SAVE_KEY ? durable : null,
      setItem: (key: string, value: string) => { if (key === SAVE_KEY) durable = value; },
    });
    assert.ok(game.importGame(JSON.stringify({ ...game.currentSave(), playerName: "Imported" }), { confirm: true }));
    durable = JSON.stringify({ ...game.currentSave(), playerName: "Wren" });
    game.confirm();
    assert.equal(JSON.parse(durable).playerName, "Wren");
    assert.match(game.getSnapshot().dialog?.text ?? "", /slot changed/i);
  });
});

test("importing a valid file replaces the run and keeps the old save as backup", async () => {
  await withGame((game) => {
    const slots = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => slots.get(key) ?? null,
      setItem: (key: string, value: string) => slots.set(key, value),
      removeItem: (key: string) => slots.delete(key),
    };
    game.mode = "world";
    game.playerName = "Rowan";
    game.gold = 200;
    game.party = [makeBeast("emberkit", 5)];
    assert.equal(game.persist(), true);
    const previous = slots.get(SAVE_KEY);
    const incoming = JSON.stringify({
      ...game.currentSave(),
      playerName: "Wren",
      gold: 640,
      party: [makeBeast("mothwisp", 9)],
    });
    assert.equal(game.importGame(incoming), true);
    assert.equal(game.playerName, "Wren");
    assert.equal(game.gold, 640);
    assert.equal(game.party[0]!.speciesId, "mothwisp");
    assert.equal(game.menu, null);
    assert.equal(slots.get(SAVE_BACKUP), previous);
    assert.equal(loadSave({ getItem: (key: string) => slots.get(key) ?? null, setItem() {}, removeItem() {} })?.playerName, "Wren");
  });
});

test("Settings backup validates before replacement and can cancel without applying it", async () => {
  await withGame((game) => {
    const slots = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => slots.get(key) ?? null,
      setItem: (key: string, value: string) => slots.set(key, value),
      removeItem: (key: string) => slots.delete(key),
    };
    game.mode = "world";
    game.party = [makeBeast("emberkit", 5)];
    game.playerName = "Rowan";
    game.gold = 180;
    assert.equal(game.persist(), true);
    const previous = slots.get(SAVE_KEY);
    const incoming = JSON.stringify({ ...game.currentSave(), playerName: "Wren", gold: 640 });
    let handed = 0;
    game.exportFile = () => { handed += 1; return true; };
    game.menu = "root";
    const before = game.getSnapshot().importTicket;
    game.requestImport();
    assert.equal(game.importGame(incoming, { confirm: true }), false, "an out-of-context file read is discarded");
    assert.equal(game.getSnapshot().importTicket, before);
    game.chooseMenu(ROOT_MENU.indexOf("Settings"));
    assert.equal(game.exportGame(), true);
    assert.equal(handed, 1);
    game.requestImport();
    assert.equal(game.getSnapshot().importTicket, before + 1);
    assert.equal(game.importGame("invalid", { confirm: true }), false);
    assert.equal(game.menu, "settings");
    assert.equal(game.getSnapshot().dialog, null);
    assert.equal(game.importGame(incoming, { confirm: true }), true);
    assert.equal(game.getSnapshot().dialog?.primaryLabel, "Replace journey");
    assert.equal(game.gold, 180, "opening the confirmation does not apply the file");
    assert.equal(slots.get(SAVE_KEY), previous);
    game.cancel();
    assert.equal(game.menu, "settings");
    assert.equal(game.gold, 180);
    assert.equal(slots.get(SAVE_KEY), previous);
    assert.equal(game.importGame(incoming, { confirm: true }), true);
    game.confirm();
    assert.equal(game.menu, null);
    assert.equal(game.playerName, "Wren");
    assert.equal(game.gold, 640);
    assert.equal(slots.get(SAVE_BACKUP), previous);
  });
});

test("pending skill offers are taught by replace or decline, never silently", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "party";
    game.gold = 0;
    const beast = makeBeast("emberkit", 5);
    beast.skills = ["nip", "cinder", "scorch", "slash"];
    beast.pendingSkills = ["flare"];
    game.party = [beast];
    game.openLearnMenu(beast.uid);
    assert.equal(game.menu, "learn");
    assert.equal(game.menuIndex, 4);
    game.menuIndex = 1;
    game.menuConfirm();
    assert.deepEqual(beast.skills, ["nip", "flare", "scorch", "slash"]);
    assert.deepEqual(beast.pendingSkills, []);
    assert.equal(game.menu, "party");
    // decline path
    beast.pendingSkills = ["howl"];
    game.openLearnMenu(beast.uid);
    game.menuIndex = 4;
    game.menuConfirm();
    assert.deepEqual(beast.pendingSkills, []);
    assert.deepEqual(beast.skills, ["nip", "flare", "scorch", "slash"]);
  });
});

test("a queued offer survives save and reload", async () => {
  await withGame((game) => {
    const slots = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: (key: string) => slots.get(key) ?? null,
      setItem: (key: string, value: string) => slots.set(key, value),
      removeItem: (key: string) => slots.delete(key),
    };
    const beast = makeBeast("emberkit", 17);
    beast.pendingSkills = ["flare"];
    game.party = [beast];
    game.mapId = "elderhall";
    game.tx = 12; game.ty = 14; game.px = game.tx * TILE; game.py = game.ty * TILE;
    assert.equal(game.persist(), true);
    const load = loadSave({
      getItem: (key: string) => slots.get(key) ?? null,
      setItem() {},
      removeItem() {},
    })!;
    assert.deepEqual(load.party[0]!.pendingSkills, ["flare"]);
  });
});

test("pack items with several eligible targets show a chooser with previews", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "items";
    const lead = makeBeast("emberkit", 5);
    const hurt = makeBeast("mirewhelp", 5);
    lead.hp = Math.max(1, currentStats(lead).hp - 30);
    hurt.hp = Math.max(1, currentStats(hurt).hp - 20);
    game.party = [lead, hurt];
    game.inventory.tonic = 2;
    game.menuIndex = game.usableItems().indexOf("tonic");
    game.menuConfirm();
    assert.equal(game.menu, "itemTarget");
    assert.deepEqual(
      game.getSnapshot().packTarget!.targets.map((t) => t.uid),
      [lead.uid, hurt.uid],
    );
    assert.match(game.getSnapshot().packTarget!.targets[1]!.note, /restores up to 40 HP/);
    game.menuIndex = 1;
    game.menuConfirm();
    assert.equal(game.menu, "items");
    assert.equal(hurt.hp, currentStats(hurt).hp);
    assert.equal(game.inventory.tonic, 1);
  });
});

test("a fainted non-lead beast can be woken from the pack by picking it", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "items";
    const lead = makeBeast("emberkit", 5);
    const downed = makeBeast("mirewhelp", 5);
    const downedToo = makeBeast("briarling", 5);
    downed.hp = 0;
    downedToo.hp = 0;
    game.party = [lead, downed, downedToo];
    game.inventory.phoenix_ash = 1;
    game.menuIndex = game.usableItems().indexOf("phoenix_ash");
    game.menuConfirm();
    assert.equal(game.menu, "itemTarget");
    game.menuIndex = 0;
    game.menuConfirm();
    assert.ok(downed.hp > 0);
    assert.equal(game.inventory.phoenix_ash, 0);
  });
});

test("using the last field supply or a tonic directly keeps the pack selection in range", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "items";
    const hurt = makeBeast("emberkit", 5);
    const hp = hurt.hp;
    hurt.hp -= 5;
    game.party = [hurt];
    game.inventory = { quiet_bell: 1, greater_tonic: 1 };
    game.menuIndex = 1;
    game.menuConfirm();
    assert.equal(hurt.hp, hp);
    assert.equal(game.menu, "items");
    assert.equal(game.usableItems()[game.menuIndex], "quiet_bell");
    assert.equal(game.inventory.quiet_bell, 1);
    game.menuConfirm();
    assert.equal(game.inventory.quiet_bell, 0);
    assert.equal(game.menuIndex, 0);
    assert.deepEqual(game.usableItems(), []);
  });
});

test("canceling a pack choice returns to the same item without spending it", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "items";
    const hurt = makeBeast("emberkit", 5);
    const also = makeBeast("briarling", 5);
    hurt.hp -= 5;
    also.hp -= 5;
    game.party = [hurt, also];
    game.inventory = { tonic: 1, greater_tonic: 1 };
    game.menuIndex = game.usableItems().indexOf("greater_tonic");
    assert.equal(game.menuIndex, 1);
    game.menuConfirm();
    assert.equal(game.menu, "itemTarget");
    game.cancel();
    assert.equal(game.menu, "items");
    assert.equal(game.packTarget, null);
    assert.equal(game.usableItems()[game.menuIndex], "greater_tonic");
    assert.deepEqual(game.inventory, { tonic: 1, greater_tonic: 1 });
    game.menuConfirm();
    assert.equal(game.menu, "itemTarget");
    game.menuConfirm();
    assert.equal(game.menu, "items");
    assert.equal(game.packTarget, null);
    assert.equal(game.usableItems()[game.menuIndex], "tonic");
    assert.equal(game.inventory.greater_tonic, 0);
  });
});

test("a pack item useful to nobody is refused without consumption", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "items";
    const lead = makeBeast("emberkit", 5);
    game.party = [lead];
    game.inventory.tonic = 1;
    game.menuIndex = game.usableItems().indexOf("tonic");
    game.menuConfirm();
    assert.equal(game.menu, "items");
    assert.equal(game.inventory.tonic, 1);
    assert.match(game.getSnapshot().toast ?? "", /nothing/i);
  });
});

test("a dazed grip fumbles one attack in four, deterministically", async () => {
  await withGame((game) => {
    game.party = [makeBeast("emberkit", 5)];
    window.__controlsTest!.startWild!();
    const foe = game.battle!.foes[0]!;
    const raw = game as unknown as { foeTurn: (foe: Beast, me: Beast) => void; random: () => number };
    foe.status = "daze";
    foe.statusTurns = 3;
    let fumbles = 0;
    let total = 0;
    for (const value of [0.1, 0.3, 0.6, 0.9, 0.2, 0.8]) {
      raw.random = () => value;
      total++;
      raw.foeTurn(foe, game.party[0]!);
      if (/fumbles/.test(game.battle!.log[0] ?? "")) fumbles++;
    }
    assert.equal(total, 6);
    assert.equal(fumbles, 2);
  });
});

test("a bound grip acts last and cannot flee", async () => {
  await withGame((game) => {
    game.party = [makeBeast("emberkit", 5)];
    window.__controlsTest!.startWild!();
    const me = game.party[0]!;
    me.status = "bind";
    me.statusTurns = 2;
    // cannot flee
    (game as unknown as { tryFlee(): void }).tryFlee();
    assert.match(game.battle!.log[0] ?? "", /Roots hold fast/);
    assert.ok(game.battle!.escaped !== true);
    // always acts last even against a slow foe
    const foe = game.battle!.foes[0]!;
    let playerFirst = 0;
    for (const value of [0.99]) {
      (game as unknown as { random: () => number }).random = () => value;
      const result = playerActsFirst(me, foe, () => value);
      if (result) playerFirst++;
    }
    assert.equal(playerFirst, 0);
  });
});

test("party cards are reachable and act through directional confirm alone", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "party";
    game.gold = 100;
    const lead = makeBeast("emberkit", 5);
    const second = makeBeast("mirewhelp", 5);
    game.party = [lead, second];
    // open the second card (its 1-based position), see the action list
    game.menuIndex = 1;
    game.menuConfirm();
    assert.equal(game.cardAction!.uid, second.uid);
    const view = game.getSnapshot().cardMenu!;
    assert.equal(view.nickname, second.nickname);
    assert.ok(view.actions.includes("lead"));
    assert.ok(view.actions.includes("practice"));
    assert.ok(view.actions.includes("rename"));
    // make lead
    game.menuIndex = view.actions.indexOf("lead");
    game.menuConfirm();
    assert.equal(game.party[0]!.uid, second.uid);
    assert.equal(game.cardAction, null);
    assert.equal(game.menuIndex, 0);
  });
});

test("storage cards are reachable and transfer through the action list", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "storage";
    const second = makeBeast("mirewhelp", 5);
    const stored = makeBeast("briarling", 5);
    game.party = [makeBeast("emberkit", 5), second];
    game.box = [stored];
    // combined list: party card index 0/1, box beast index 2
    game.menuIndex = 2;
    game.menuConfirm();
    assert.equal(game.cardAction!.uid, stored.uid);
    const view = game.getSnapshot().cardMenu!;
    assert.ok(view.actions.includes("in"));
    assert.ok(view.actions.includes("rename"));
    game.menuIndex = view.actions.indexOf("in");
    game.menuConfirm();
    assert.equal(game.party.length, 3);
    assert.deepEqual(game.party.map((beast) => beast.uid).includes(stored.uid), true);
    // open the mirewhelp party card and store it
    game.menuIndex = game.party.findIndex((beast) => beast.uid === second.uid);
    game.menuConfirm();
    game.menuIndex = game.getSnapshot().cardMenu!.actions.indexOf("store");
    game.menuConfirm();
    assert.equal(game.box.some((beast) => beast.uid === second.uid), true);
    assert.equal(game.menuIndex, 2);
  });
});

test("a continue whose save vanished says so before starting anew", async () => {
  await withGame((game) => {
    game.hasSave = true;
    game.mode = "title";    game.continueGame();
    assert.match(game.getSnapshot().dialog!.text, /could not be read/);
    assert.equal(game.hasSave, false);
  });
});

test("terrain is reused between frames and rebuilt when the map changes", async () => {
  await withGame((game, frame) => {
    let terrainDraws = 0;
    let visibleDraws = 0;
    let vergeRotations = 0;
    const ground = {
      drawImage() {
        terrainDraws++;
      },
      fillRect() {}, ellipse() {}, fill() {},
      translate() {}, scale() {}, setLineDash() {}, stroke() {}, rotate() { vergeRotations++; },
      save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, rect() {}, clip() {},
    };
    const canvas = { getContext: () => ground, width: 0, height: 0 };
    Object.assign(document, { createElement: () => canvas });
    const screen = {
      drawImage() {
        visibleDraws++;
      },
      fillRect() {}, save() {}, restore() {},
    };
    game.canvas = { getContext: () => screen } as unknown as HTMLCanvasElement;
    game.mode = "world";
    frame(16);
    const first = terrainDraws;
    assert.ok(first > 100);
    assert.ok(visibleDraws < 30, `${visibleDraws} visible image draws`);
    frame(32);
    assert.equal(terrainDraws, first);
    window.__controlsTest!.warp!("wildwood", 8, 10);
    frame(48);
    assert.ok(terrainDraws > first);
    assert.ok(vergeRotations > 0, "the Wildwood bake draws the rotated path shoulders");
  });
});

test("fractional camera offsets keep terrain, actors and props aligned", async () => {
  await withGame((game, frame) => {
    const ground = { drawImage() {}, fillRect() {}, ellipse() {}, fill() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
      quadraticCurveTo() {}, closePath() {}, rect() {}, clip() {} };
    const terrain = { getContext: () => ground, width: 0, height: 0 };
    Object.assign(document, { createElement: () => terrain });
    const draws: unknown[][] = [];
    const screen = { drawImage(...args: unknown[]) { draws.push(args); }, fillRect() {} };
    game.canvas = { getContext: () => screen } as unknown as HTMLCanvasElement;
    const player = {} as HTMLImageElement;
    const well = {} as HTMLImageElement;
    game.images = { player_down0: player, prop_well: well };
    game.mapId = "elderhall"; game.mode = "world";
    for (const [index, fraction] of [0.05, 0.25, 0.5, 0.9].entries()) {
      game.px = 11 * TILE + fraction;
      game.py = 10 * TILE + fraction;
      draws.length = 0;
      frame(16 * (index + 1));
      const groundDraw = draws.find((args) => args[0] === terrain)!;
      const playerDraw = draws.find((args) => args[0] === player)!;
      const wellDraw = draws.find((args) => args[0] === well)!;
      assert.ok(groundDraw && playerDraw && wellDraw);
      const camX = groundDraw[1] as number;
      const camY = groundDraw[2] as number;
      assert.equal(camX, Math.round(camX), "terrain uses the shared integer camera sample on X");
      assert.equal(camY, Math.round(camY), "terrain uses the shared integer camera sample on Y");
      assert.equal(game.px, 11 * TILE + fraction, "rendering preserves subpixel movement on X");
      assert.equal(game.py, 10 * TILE + fraction, "rendering preserves subpixel movement on Y");
      assert.equal(playerDraw[3], TILE * (5 / 6));
      assert.equal(playerDraw[4], TILE * 1.25);
      const center = (playerDraw[1] as number) + camX + (playerDraw[3] as number) / 2;
      const feet = (playerDraw[2] as number) + camY + (playerDraw[4] as number);
      assert.ok(Math.abs(center - (Math.round(game.px) + TILE / 2)) < 1e-9,
        "the narrower actor stays centered at the camera's world pixel");
      assert.equal(feet, Math.round(game.py) + TILE, "the feet stay on the same world pixel as the shadow");
      assert.ok(Math.abs(center - (game.px + TILE / 2)) <= 0.5);
      assert.ok(Math.abs(feet - (game.py + TILE)) <= 0.5);
      const prop = MAPS.elderhall!.objects.find((object) => object.id === "well")!;
      const visual = resolveWorldPropLayout(prop, TILE);
      assert.ok(Math.abs((wellDraw[1] as number) + camX - visual.x) < 1e-9);
      assert.ok(Math.abs((wellDraw[2] as number) + camY - visual.y) < 1e-9);
    }
  });
});

test("HUD pan preserves the terrain transform and extends only the map edge", async () => {
  const globals = globalThis as Record<string, unknown>;
  const previousStyle = globals.getComputedStyle;
  let inset = 230;
  globals.getComputedStyle = () => ({ getPropertyValue: () => String(inset) });
  try {
    await withGame((game, frame) => {
      const ground = { drawImage() {}, fillRect() {}, ellipse() {}, fill() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
        quadraticCurveTo() {}, closePath() {}, rect() {}, clip() {} };
      const terrain = { getContext: () => ground, width: 0, height: 0 };
      Object.assign(document, { createElement: () => terrain });
      const draws: unknown[][] = [];
      const screen = {
        canvas: { width: game.cw(), height: game.ch() },
        drawImage(...args: unknown[]) { draws.push(args); },
        fillRect() {}, save() {}, restore() {}, translate() {}, scale() {},
      };
      const parent = { getBoundingClientRect: () => ({ top: 0 }) };
      game.canvas = { getContext: () => screen, parentElement: parent, height: game.ch(), width: game.cw(),
        getBoundingClientRect: () => ({ top: 0, height: game.ch() }) } as unknown as HTMLCanvasElement;
      const player = {} as HTMLImageElement;
      game.images = { player_down0: player };
      // The village's wide-screen look-ahead can clear the HUD without
      // panning. Use a centered camera to exercise both residual-pan paths.
      game.mapId = "wildwood"; game.mode = "world"; game.px = 11 * TILE;
      for (const [index, py] of [64, (game.viewH / 2 - 0.5) * TILE + 146].entries()) {
        (game as unknown as { resetWorldCameraRelief(): void }).resetWorldCameraRelief();
        draws.length = 0; game.py = py;
        frame(16 * (index + 1));
        const groundDraws = draws.filter((args) => args[0] === terrain);
        const main = groundDraws.at(-1)!;
        const actor = draws.find((args) => args[0] === player)!;
        const adjustedCamY = py + TILE - TILE * 1.25 - (actor[2] as number);
        const pan = (game as unknown as { worldCamRelief: { contentPanY: number } }).worldCamRelief.contentPanY;
        assert.ok(pan > 0, "the fixture must exercise HUD pan");
        assert.equal(adjustedCamY, Math.round(adjustedCamY), "the shared render camera is pixel aligned");
        assert.equal(main[4], main[8], "visible terrain is not vertically compressed");
        assert.ok(Math.abs((main[2] as number) - (main[6] as number) - adjustedCamY) < 1e-9,
          "terrain and player use the same camera position");
        if (adjustedCamY < 0 && isElderhallCandidateBuild()) {
          // No optional painting is ready yet. The very first frame
          // must also keep the edge at the same density as the road.
          const gap = -adjustedCamY;
          let depth = 0;
          for (const band of groundDraws.slice(0, -1)) {
            const h = Math.min(4, gap - depth);
            assert.deepEqual(band.slice(1), [main[1], depth, game.cw(), h, 0, depth, game.cw(), h]);
            depth += h;
          }
          assert.equal(depth, Math.min(gap, 24));
        } else if (adjustedCamY < 0) {
          assert.equal(groundDraws.length, 2);
          assert.equal(groundDraws[0]![4], 1, "only one map-edge row is extended");
          assert.equal(groundDraws[0]![8], -adjustedCamY);
        } else assert.equal(groundDraws.length, 1, "available terrain above the camera needs no edge fill");
      }
      (game as unknown as { resetWorldCameraRelief(): void }).resetWorldCameraRelief();
      game.py = 64; inset = 80; frame(48);
      draws.length = 0; game.py = 60; inset = 200; frame(64);
      const actorTop = Math.round(draws.find((args) => args[0] === player)![2] as number);
      assert.ok(actorTop >= 204 && actorTop + TILE * 1.25 <= game.ch(),
        "an expanding HUD overrides the motion limiter without clipping the 1.25-tile actor");
    });
  } finally {
    if (previousStyle === undefined) delete globals.getComputedStyle;
    else globals.getComputedStyle = previousStyle;
  }
});

/** Capture the real terrain bake for a dirt tile immediately west of stone. */
async function stoneTransitionDraws(options: { candidate: boolean; atlas: boolean; mapId?: "elderhall" | "grove" }) {
  const mapId = options.mapId ?? "elderhall";
  const originalMap = MAPS[mapId]!;
  const originalFlag = process.env.VITE_ELDERHALL_CANDIDATE;
  const atlas = {} as HTMLImageElement;
  const legacy = {} as HTMLImageElement;
  const dirt = {} as HTMLImageElement;
  const grass = {} as HTMLImageElement;
  const draws: unknown[][] = [];
  process.env.VITE_ELDERHALL_CANDIDATE = options.candidate ? "1" : "0";
  MAPS[mapId] = { ...originalMap, ground: ["....", ".pc.", "...."], objects: [], npcs: [], decorations: [], terrainPathStyle: "soft" };
  try {
    await withGame((game, frame) => {
      const ground = {
        drawImage(...args: unknown[]) { draws.push(args); }, fillRect() {}, ellipse() {}, fill() {}, save() {}, restore() {},
        beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, rect() {}, clip() {},
      };
      Object.assign(document, { createElement: () => ({ getContext: () => ground, width: 0, height: 0 }) });
      game.canvas = { getContext: () => ({ drawImage() {}, fillRect() {} }) } as unknown as HTMLCanvasElement;
      game.images = { tile_cobble: legacy, tile_dirt: dirt, tile_grass: grass,
        ...(options.atlas ? { "tile_elderhall-stone-atlas": atlas } : {}) };
      game.mapId = mapId;
      game.mode = "world";
      frame(16);
    });
  } finally {
    MAPS[mapId] = originalMap;
    if (originalFlag === undefined) delete process.env.VITE_ELDERHALL_CANDIDATE;
    else process.env.VITE_ELDERHALL_CANDIDATE = originalFlag;
  }
  return { draws, atlas, legacy };
}

test("Elderhall candidate dirt-to-stone transition draws a deterministic candidate atlas cell", async () => {
  const { draws, atlas, legacy } = await stoneTransitionDraws({ candidate: true, atlas: true });
  const atPath = draws.filter((args) => args.length === 9 && args[0] === atlas && args[5] === TILE && args[6] === TILE);
  assert.equal(atPath.length, 1, "the candidate stone atlas is drawn into the dirt tile");
  const variant = chooseTileVariant("elderhall", 1, 1, "dirt", 3);
  const quadrant = tileAtlasQuadrant(variant, 1, 1);
  assert.deepEqual(atPath[0]!.slice(1, 5), [(quadrant & 1) * TILE, (quadrant >> 1) * TILE, TILE, TILE]);
  assert.equal(draws.some((args) => args.length === 5 && args[0] === legacy && args[1] === TILE && args[2] === TILE), false,
    "the legacy stone texture is not mixed into the candidate transition");
});

test("candidate Grove transitions use the shared nature stone atlas", async () => {
  const { draws, atlas, legacy } = await stoneTransitionDraws({ candidate: true, atlas: true, mapId: "grove" });
  assert.equal(draws.filter((args) => args.length === 9 && args[0] === atlas && args[5] === TILE && args[6] === TILE).length, 1,
    "the Grove uses the selected candidate stone atlas for its path transition");
  assert.equal(draws.some((args) => args.length === 5 && args[0] === legacy && args[1] === TILE && args[2] === TILE), false,
    "the legacy stone tile is not mixed into candidate Grove terrain");
});

test("stone transitions fall back to the legacy tile in normal, missing-atlas, and noncandidate maps", async () => {
  for (const options of [
    { candidate: false, atlas: true },
    { candidate: true, atlas: false },
    { candidate: false, atlas: true, mapId: "grove" as const },
  ]) {
    const { draws, atlas, legacy } = await stoneTransitionDraws(options);
    assert.ok(draws.some((args) => args.length === 5 && args[0] === legacy && args[1] === TILE && args[2] === TILE),
      `legacy transition is drawn for ${JSON.stringify(options)}`);
    assert.equal(draws.some((args) => args.length === 9 && args[0] === atlas && args[5] === TILE && args[6] === TILE), false,
      `candidate atlas is not drawn for ${JSON.stringify(options)}`);
  }
});

test("gate reveals stay local while posts and ground contact retain depth", async () => {
  const originalMap = MAPS.elderhall!;
  const originalFlag = process.env.VITE_ELDERHALL_CANDIDATE;
  process.env.VITE_ELDERHALL_CANDIDATE = "1";
  MAPS.elderhall = makeElderhallCandidate(originalMap);
  try {
    await withGame((game, frame) => {
      const gateImage = { naturalWidth: 160, naturalHeight: 112 } as HTMLImageElement;
      const playerImage = {} as HTMLImageElement;
      const draws: unknown[][] = [];
      const masks: { rect: number[]; stops: [number, string][]; images: { image: unknown; mode: string }[]; fills: string[]; fillStyles: string[] }[] = [];
      let currentMask: (typeof masks)[number];
      const mask = {
        globalCompositeOperation: "source-over",
        fillStyle: "",
        drawImage(image: unknown) { currentMask.images.push({ image, mode: this.globalCompositeOperation }); },
        save() {}, restore() { this.globalCompositeOperation = "source-over"; }, beginPath() {}, clip() {}, translate() {}, scale() {},
        fillRect() { currentMask.fills.push(this.globalCompositeOperation); currentMask.fillStyles.push(this.fillStyle); },
        clearRect() { currentMask = { rect: [], stops: [], images: [], fills: [], fillStyles: [] }; masks.push(currentMask); },
        rect(...args: number[]) { currentMask.rect = args; },
        createRadialGradient() { return { addColorStop(offset: number, color: string) { currentMask.stops.push([offset, color]); } }; },
      };
      const buffer = { width: 0, height: 0, getContext: () => mask };
      const reveals: { alpha: number; index: number }[] = [];
      const screen = { canvas: { ownerDocument: { createElement: () => buffer } }, globalAlpha: 1,
        save() {}, restore() { this.globalAlpha = 1; }, beginPath() {}, rect() {}, clip() {},
        drawImage(...args: unknown[]) { draws.push(args); if (args[0] === buffer && this.globalAlpha < 1) reveals.push({ alpha: this.globalAlpha, index: draws.length - 1 }); }, fillRect() {} };
      const ground = { drawImage() {}, fillRect() {}, ellipse() {}, fill() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
        quadraticCurveTo() {}, closePath() {}, rect() {}, clip() {} };
      Object.assign(document, { createElement: () => ({ getContext: () => ground, width: 0, height: 0 }) });
      game.canvas = { getContext: () => screen } as unknown as HTMLCanvasElement;
      game.images = { "prop_elderhall-gate-reference": gateImage, player_down0: playerImage };
      game.mapId = "elderhall"; game.mode = "world";
      game.tx = 11; game.ty = 4; game.px = 11 * TILE; game.py = 4 * TILE;
      frame(16);
      assert.ok(draws.findIndex((args) => args[0] === playerImage) < draws.findIndex((args) => args[0] === buffer),
        "the player is drawn behind the foreground arch");
      assert.equal(draws.filter((args) => args[0] === gateImage).length, 2, "both post slices stay opaque");
      assert.equal(masks.length, 1, "only the overlapping arch slice gets a reveal");
      assert.ok(masks[0]!.rect[3]! < buffer.height, "the reveal does not reach the player's feet");
      assert.deepEqual(masks[0]!.stops.at(-1), [1, "rgba(0,0,0,0)"], "the reveal feathers to no change");

      for (const [index, x] of [9 * TILE, 12 * TILE].entries()) {
        draws.length = 0; masks.length = 0; reveals.length = 0;
        game.px = x; game.py = 5 * TILE;
        frame(32 + index * 16);
        const postMask = masks.find((entry) => entry.images.some((item) => item.image === playerImage));
        assert.ok(postMask, "each post can reveal a player behind it");
        assert.ok(postMask.rect[3]! < buffer.height, "the post base is outside the reveal");
        assert.ok(postMask.images.some((item) => item.image === gateImage && item.mode === "destination-in"),
          "the silhouette is restricted to opaque post artwork");
        assert.ok(postMask.fills.includes("source-atop"), "only the occluded actor pixels are tinted");
        assert.ok(postMask.fillStyles.includes("rgba(255, 244, 198, 0.46)"),
          "the occluded actor pixels receive the selected warm tint");
        assert.ok(reveals.some((reveal) => reveal.alpha === 0.8 &&
          draws.slice(0, reveal.index).some((args) => args[0] === gateImage)), "the opaque post is drawn before the cue");
      }

      draws.length = 0; masks.length = 0; reveals.length = 0;
      game.px = 12 * TILE; game.py = 7 * TILE;
      frame(64);
      assert.equal(masks.length, 0, "a player in front does not fade the gate");
      assert.equal(reveals.length, 0, "a player in front receives no silhouette");
      assert.equal(draws.filter((args) => args[0] === gateImage).length, 3, "all three gate slices draw normally");
    });
  } finally {
    MAPS.elderhall = originalMap;
    if (originalFlag === undefined) delete process.env.VITE_ELDERHALL_CANDIDATE;
    else process.env.VITE_ELDERHALL_CANDIDATE = originalFlag;
  }
});

test("the objective follows the chapter's flags in the snapshot", async () => {
  await withGame((game) => {
    assert.match(game.getSnapshot().objective ?? "", /Binding Grove/);
    game.flags.starter = true;
    game.emitPublic();
    assert.match(game.getSnapshot().objective ?? "", /Wildwood/);
    game.flags.trial = true;
    game.emitPublic();
    assert.match(game.getSnapshot().objective ?? "", /Hollow Crown/);
  });
});

test("the inn labels its offer, charges on confirm, and skips on cancel", async () => {
  await withGame((game) => {
    game.mode = "world";
    const talk = (id: string, name: string) =>
      (game as unknown as { talk(id: string, name: string): void }).talk(id, name);
    game.gold = 100;
    talk("innkeep", "Innmother Cald");
    assert.match(game.getSnapshot().dialog!.text, /Fifteen crowns for a clean bed/);
    assert.equal(game.getSnapshot().dialog!.primaryLabel, "Rest for 15 crowns");
    assert.equal(game.getSnapshot().dialog!.secondaryLabel, "Cancel");
    game.confirm();
    assert.equal(game.gold, 85);
    game.party.forEach((beast) => {
      assert.equal(beast.hp, currentStats(beast).hp);
    });
    game.cancel();
    talk("innkeep", "Innmother Cald");
    game.cancel();
    assert.equal(game.gold, 85);
    assert.equal(game.getSnapshot().dialog, null);
    game.gold = 10;
    talk("innkeep", "Innmother Cald");
    game.confirm();
    assert.match(game.getSnapshot().dialog!.text, /Crowns first/);
    assert.equal(game.gold, 10);
  });
});

test("Cael telegraphs the trial, advises a weak party, and only begins on confirm", async () => {
  await withGame((game) => {
    game.mode = "world";
    const talk = (id: string, name: string) =>
      (game as unknown as { talk(id: string, name: string): void }).talk(id, name);
    game.flags.starter = true;
    game.party = [makeBeast("emberkit", 5)];
    talk("cael", "Warden Cael");
    game.confirm();
    assert.match(game.getSnapshot().dialog!.text, /Below ten, my three ease off/);
    assert.match(game.getSnapshot().dialog!.text, /from ten, full strength/);
    assert.match(game.getSnapshot().dialog!.text, /Iron\. Chapel\. Drake/);
    game.cancel();
    assert.match(game.getSnapshot().dialog!.text, /I keep Thornkeep/);
    game.cancel();
    assert.equal(game.getSnapshot().dialog, null);
    assert.equal(game.battle, null);
    talk("cael", "Warden Cael");
    game.confirm();
    game.confirm();
    game.confirm();
    assert.equal(game.battle!.kind, "trial");
    game.battle = null;
    game.mode = "world";
    game.party = [makeBeast("emberkit", 12)];
    talk("cael", "Warden Cael");
    game.confirm();
    assert.doesNotMatch(game.getSnapshot().dialog!.text, /seasons/);
    assert.match(game.getSnapshot().dialog!.text, /Iron\. Chapel\. Drake/);
  });
});

test("learned skills: replacing, declining, multiple pending offers, and party isolation", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.menu = "party";

    const ember = makeBeast("emberkit", 17);
    ember.skills = ["nip", "cinder", "scorch", "slash"];
    ember.pendingSkills = ["flare", "heatwave"];

    const mire = makeBeast("mirewhelp", 17);
    mire.skills = ["nip", "torrent", "soak", "lickwounds"];
    mire.pendingSkills = ["wardveil"];

    game.party = [ember, mire];

    // 1. Open learn menu for emberkit
    game.openLearnMenu(ember.uid);
    assert.equal(game.menu, "learn");
    assert.equal(game.getSnapshot().menu, "learn");

    // 2. Replace skill at index 1 ("cinder") with "flare"
    game.chooseMenu(1);
    assert.deepEqual(ember.skills, ["nip", "flare", "scorch", "slash"], "cinder replaced with flare");
    assert.deepEqual(ember.pendingSkills, ["heatwave"], "first pending offer cleared, second queued");
    // The second offer immediately becomes active
    assert.equal(game.menu, "learn", "menu remains in learn mode for next offer");
    assert.equal((game as unknown as { learnMenu: { skill: string } | null }).learnMenu?.skill, "heatwave");

    // 3. Decline the second offer (index === skills.length, which is 4)
    game.chooseMenu(4);
    assert.deepEqual(ember.skills, ["nip", "flare", "scorch", "slash"], "skills untouched after decline");
    assert.deepEqual(ember.pendingSkills, [], "all offers for emberkit cleared");
    assert.equal(game.menu, "party", "returns to party menu when offers exhausted");

    // 4. Verify mirewhelp's pending offers were completely untouched
    assert.deepEqual(mire.skills, ["nip", "torrent", "soak", "lickwounds"], "mirewhelp skills untouched");
    assert.deepEqual(mire.pendingSkills, ["wardveil"], "mirewhelp offer preserved");

    // 5. Decline mirewhelp's offer
    game.openLearnMenu(mire.uid);
    assert.equal(game.menu, "learn");
    game.chooseMenu(mire.skills.length);
    assert.deepEqual(mire.pendingSkills, [], "mirewhelp offer cleared after decline");
    assert.equal(game.menu, "party");
  });
});

test("dialogue cancel navigates backwards or dismisses without confirming", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.openDialog("Sign", ["First", "Second", "Third"]);
    assert.equal(game.getSnapshot().dialog?.page, 1);
    assert.equal(game.getSnapshot().dialog?.pageCount, 3);
    game.cancel();
    assert.equal(game.getSnapshot().dialog?.text, "First", "B is inert on the first information page");
    game.confirm();
    assert.equal(game.getSnapshot().dialog?.text, "Second");
    assert.equal(game.getSnapshot().dialog?.page, 2);
    assert.equal(game.getSnapshot().dialog?.pageCount, 3);
    game.cancel();
    assert.equal(game.getSnapshot().dialog?.text, "First", "B navigates ordinary dialogue backwards");
    game.confirm();
    game.confirm();
    game.cancel();
    assert.equal(game.getSnapshot().dialog?.text, "Second", "B goes backwards on final information page");
    game.openDialog("Sign", ["One page"]);
    game.cancel();
    assert.equal(game.getSnapshot().dialog, null, "B closes a one-page sign");

    let commits = 0;
    const offer = () => game.openDialog("Offer", ["Intro", "Details", "Commit?"], () => { commits++; }, null, "Accept");
    offer();
    game.cancel();
    assert.equal(game.getSnapshot().dialog, null, "first offer page cancels");
    offer();
    game.confirm();
    game.cancel();
    assert.equal(game.getSnapshot().dialog?.text, "Intro", "middle offer page goes back");
    game.confirm();
    game.confirm();
    game.cancel();
    assert.equal(game.getSnapshot().dialog, null, "final offer page cancels");
    assert.equal(commits, 0, "B never commits");
    offer();
    game.confirm();
    game.confirm();
    game.confirm();
    assert.equal(commits, 1, "only primary confirm commits");
  });
});

test("starter confirmation flow: inspect, cancel, confirm, naming, Rowan follow-up", async () => {
  await withGame((game) => {
    game.mode = "world";
    const chooseStarter = (id: string) =>
      (game as unknown as { chooseStarter(id: string): void }).chooseStarter(id);

    const initialGold = game.gold;
    const initialSigils = game.inventory.common_sigil ?? 0;

    // 1. Inspecting a starter shows description and does not bind
    chooseStarter("emberkit");
    assert.ok(game.getSnapshot().dialog, "dialog open for starter description");
    assert.equal(game.getSnapshot().dialog!.speaker, "Emberkit");
    assert.equal(game.getSnapshot().dialog!.speciesId, "emberkit");
    assert.equal(game.getSnapshot().dialog!.primaryLabel, "Next");
    assert.equal(game.getSnapshot().dialog!.secondaryLabel, "Cancel");
    assert.equal(game.party.length, 0, "inspecting does not add to party");
    assert.equal(game.flags.starter, undefined, "starter flag not set");

    // 2. Cancelling leaves the player with no starter
    game.cancel();
    assert.equal(game.party.length, 0, "cancel leaves party empty");

    for (const [id, signature, cost, name] of [
      ["emberkit", "Cinder", 6, "Fire"],
      ["mirewhelp", "Torrent", 6, "Water"],
      ["briarling", "Rootgrasp", 8, "Grass"],
    ] as const) {
      chooseStarter(id);
      game.confirm();
      const details = game.getSnapshot().dialog!.text;
      assert.match(details, /Nip \(0 MP\)/);
      assert.ok(details.includes(`${signature} (${cost} MP)`));
      const starterAffinities = SPECIES[id]!.elements;
      const strengths = ELEMENTS[starterAffinities[0]!].strong.map((affinity) => ELEMENTS[affinity].name);
      assert.ok(details.includes(`${name} is strong against ${new Intl.ListFormat("en").format(strengths)}.`));
      assert.ok(details.includes(`Basic Strike uses ${name}, your primary affinity.`));
      assert.doesNotMatch(details, /Incoming .*hits? harder/, "species-specific incoming strengths stay hidden");
      game.cancel();
      game.cancel();
      assert.equal(game.party.length, 0, "comparing skills does not make a pact");
    }

    // 3. Inspecting again and confirming advances to pact confirmation
    chooseStarter("emberkit");
    game.confirm();
    assert.match(game.getSnapshot().dialog!.text, /Starting skills/);
    assert.equal(game.getSnapshot().dialog!.speciesId, "emberkit");
    assert.equal(game.getSnapshot().dialog!.secondaryLabel, "Back");
    game.cancel();
    assert.doesNotMatch(game.getSnapshot().dialog!.text, /Starting skills/);
    game.confirm();
    game.confirm();
    assert.equal(game.getSnapshot().dialog!.speciesId, "emberkit");
    assert.equal(game.getSnapshot().dialog!.primaryLabel, "Bind Emberkit");
    assert.equal(game.getSnapshot().dialog!.secondaryLabel, "Cancel");
    game.cancel();
    assert.equal(game.getSnapshot().dialog, null);
    assert.equal(game.gold, initialGold);
    assert.equal(game.inventory.common_sigil, initialSigils);
    assert.equal(game.party.length, 0);
    chooseStarter("emberkit");
    game.confirm();
    game.confirm();

    // 4. Showing the confirmation changes no state; generic advance takes No.
    const inspectionRevision = game.getSnapshot().dialog!.revision;
    game.confirm();
    const firstConfirmation = game.getSnapshot().dialog!;
    assert.equal(firstConfirmation.kind, "first-pact-confirmation");
    assert.equal(firstConfirmation.primaryLabel, "Yes");
    assert.equal(firstConfirmation.secondaryLabel, "No");
    game.activateDialogueAction(inspectionRevision, "confirm");
    assert.equal(game.getSnapshot().dialog?.revision, firstConfirmation.revision, "queued input belongs to the inspection page");
    game.confirm();
    assert.equal(game.getSnapshot().dialog, null);
    assert.equal(game.party.length, 0);
    assert.equal(game.flags.starter, undefined);
    assert.equal(game.gold, initialGold);
    assert.equal(game.inventory.common_sigil, initialSigils);
    assert.equal(game.getSnapshot().namePrompt, null);

    chooseStarter("emberkit");
    for (let i = 0; i < 3; i++) game.confirm();
    const nextConfirmation = game.getSnapshot().dialog!;
    game.activateDialogueAction(firstConfirmation.revision, "acceptFirstPact");
    assert.equal(game.party.length, 0, "a stale Yes cannot accept a later confirmation");
    game.activateDialogueAction(nextConfirmation.revision, "acceptFirstPact");
    game.activateDialogueAction(nextConfirmation.revision, "acceptFirstPact");
    assert.equal(game.party.length, 1, "exactly one starter bound");
    assert.equal(game.flags.starter, true, "starter flag set");
    assert.equal(game.gold, initialGold + 40, "starter crowns granted");
    assert.equal(game.inventory.common_sigil, initialSigils + 3, "starter sigils granted");
    assert.ok(game.namePrompt, "namePrompt active");
    assert.equal(game.namePrompt?.kind, "starter");
    assert.equal(game.namePrompt?.speciesName, "Emberkit");

    // 5. Submit nickname "Ignis"
    game.submitCreatureName("Ignis");
    assert.equal(game.party[0].nickname, "Ignis", "nickname applied");
    assert.equal(game.namePrompt, null, "namePrompt closed");
    assert.equal(game.getSnapshot().dialog?.speaker, "Rowan", "the player speaks from the Grove");
    assert.match(game.getSnapshot().dialog!.text, /Ignis steps down from the stone.*Our first road together\./);

    // 6. Dismiss Rowan's dialogue
    game.confirm();
    game.confirm();
    assert.equal(game.getSnapshot().dialog, null, "dialog closed");

    // 7. Attempting to inspect another starter does not bind or duplicate
    chooseStarter("mirewhelp");
    assert.match(game.getSnapshot().dialog!.text, /Your pact is already spoken\./);
    assert.equal(game.party.length, 1, "party still contains only original starter");
    assert.equal(game.party[0].nickname, "Ignis");
  });
});

test("each Grove pact removes only the chosen beast and pays once across reload", async () => {
  const grove = MAPS.grove!;
  const starters = grove.objects.filter((object) => object.id.startsWith("st_"));
  assert.equal(starters.length, 3);
  assert.equal(visibleObjects(grove.objects, { starter: true }).some((object) => starters.includes(object)), false,
    "legacy saves keep the Grove layout they were written with");
  for (const chosen of starters) {
    await withGame((game) => {
      const stored = new Map<string, string>();
      (globalThis as Record<string, unknown>).localStorage = {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
        removeItem: (key: string) => stored.delete(key),
      };
      const initialGold = game.gold;
      const initialSigils = game.inventory.common_sigil ?? 0;
      game.mode = "world";
      game.mapId = grove.id;
      game.tx = chosen.x;
      game.ty = chosen.y + 1;
      game.dir = 3;
      for (let i = 0; i < 4; i += 1) game.confirm();
      const confirmation = game.getSnapshot().dialog!;
      assert.equal(confirmation.kind, "first-pact-confirmation");
      game.activateDialogueAction(confirmation.revision, "acceptFirstPact");
      assert.equal(game.party[0]?.speciesId, chosen.sprite, "explicit confirmation binds the approached species");
      const uid = game.party[0]!.uid;
      assert.equal(loadSave()?.party[0]?.uid, uid, "commit is durable before naming");
      game.namePrompt = null;
      game.mode = "title";      game.continueGame();
      assert.equal(game.getSnapshot().namePrompt?.uid, uid, "reload before editing resumes the same pact");
      game.updateCreatureNameDraft("Bracken");
      game.namePrompt = null;
      game.mode = "title";      game.continueGame();
      assert.equal(game.getSnapshot().namePrompt?.draft, "Bracken", "reload preserves the unsent name");
      assert.equal(game.party[0]?.nickname, game.getSnapshot().namePrompt?.speciesName, "draft is still optional");
      game.setSaveWriteAllowed(false);
      game.updateCreatureNameDraft("Unsaved tab");
      game.mode = "title";      game.continueGame();
      assert.equal(game.getSnapshot().namePrompt?.draft, "Bracken", "read-only naming cannot write the draft");
      game.setSaveWriteAllowed(true);
      game.confirm();
      assert.equal(game.gold, initialGold + 40);
      assert.equal(game.inventory.common_sigil, initialSigils + 3);
      game.submitCreatureName(null);
      game.confirm();
      game.confirm();
      game.mode = "title";      game.continueGame();
      assert.equal(game.namePrompt, null, "settled naming stays closed after reload");

      const remaining = starters.filter((object) => object !== chosen);
      assert.deepEqual(visibleObjects(grove.objects, game.flags).filter((object) => starters.includes(object)),
        remaining, "only the chosen beast leaves the Grove");
      assert.equal(isOccupied(grove, game.flags, chosen.x, chosen.y), false, "chosen beast does not leave a phantom collider");
      for (const other of remaining) {
        assert.equal(isOccupied(grove, game.flags, other.x, other.y), true, "a visible beast keeps its collision");
        game.tx = other.x;
        game.ty = other.y + 1;
        game.dir = 3;
        game.confirm();
        assert.match(game.getSnapshot().dialog?.text ?? "", /already spoken/i);
        game.confirm();
      }
      assert.deepEqual(game.party.map((beast) => beast.uid), [uid]);
      assert.equal(game.gold, initialGold + 40);
      assert.equal(game.inventory.common_sigil, initialSigils + 3);
    });
  }
});

test("wild capture naming flow: capture offer, nickname submit, and cancel to keep default name", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.flags.starter = true;
    game.party = [makeBeast("emberkit", 5)];

    const wildMoth = makeBeast("mothwisp", 4);
    game.party.push(wildMoth);

    const offerCapturedName = (uid: string) =>
      (game as unknown as { offerCapturedName(uid: string): void }).offerCapturedName(uid);

    // 1. Offer naming for captured creature
    offerCapturedName(wildMoth.uid);
    assert.ok(game.getSnapshot().dialog, "naming offer dialog opened");
    assert.match(game.getSnapshot().dialog!.text, /Mothwisp accepts the compact/);

    // Advance dialogue to namePrompt
    game.confirm();
    assert.ok(game.namePrompt, "namePrompt active");
    assert.equal(game.namePrompt?.kind, "tame");

    // Submit nickname "Glimmer"
    game.submitCreatureName("Glimmer");
    assert.equal(game.namePrompt, null, "namePrompt closed");
    assert.equal(game.party.find((b) => b.uid === wildMoth.uid)?.nickname, "Glimmer", "nickname applied to captured creature");

    // 2. Test cancel/default name on another captured creature
    const wildGale = makeBeast("galeskip", 4);
    game.party.push(wildGale);
    offerCapturedName(wildGale.uid);
    game.confirm();
    assert.ok(game.namePrompt);

    // Submit null (keep default species name)
    game.submitCreatureName(null);
    assert.equal(game.namePrompt, null);
    assert.equal(game.party.find((b) => b.uid === wildGale.uid)?.nickname, "Galeskip", "default name retained when naming declined");
  });
});

test("switching in battle shares participation EXP without reviving fainted members", async () => {
  await withGame((game) => {
    game.mode = "world";
    const rolls = { random: () => 0.5 };
    const lead = makeBeast("emberkit", 12, rolls);
    const reserve = makeBeast("mirewhelp", 12, rolls);
    const fainted = makeBeast("briarling", 12, rolls);
    fainted.hp = 0;
    game.party = [lead, reserve, fainted];

    game.setBattleSpeed("instant");
    (game as unknown as { startWildFrom(id: string, lvl: number): void }).startWildFrom("dewslime", 4);
    assert.deepEqual(game.battle?.participants, [lead.uid]);
    game.chooseBattleCommand("Party");
    game.chooseBattle(1);
    assert.equal(game.battle!.playerIndex, 1);
    assert.ok(game.battle!.participants?.includes(reserve.uid));

    for (let i = 0; i < 8 && !game.battle?.reward; i += 1) {
      const phase = (game.battle as { phase: string } | undefined)?.phase;
      if (phase === "command") game.chooseBattleCommand("Strike");
      else if (phase === "party") game.chooseBattle(0);
    }
    const settledReserve = game.party.find((beast) => beast.uid === reserve.uid)!;
    const settledLead = game.party.find((beast) => beast.uid === lead.uid)!;
    const settledFainted = game.party.find((beast) => beast.uid === fainted.uid)!;
    assert.equal(game.battle?.phase, "win");
    assert.ok(settledReserve.exp > 0, "active finisher earned EXP");
    assert.ok(settledLead.exp > 0 && settledLead.exp < settledReserve.exp, "the surviving co-participant earned a smaller share");
    assert.equal(settledFainted.hp, 0);
    assert.equal(settledFainted.exp, 0);
    assert.ok(game.battle!.recap.some((line) => line.includes("gained") && line.includes("EXP")));

    assert.equal(game.battle!.reward?.experience.length, 2);
  });
});

test("settlement saves EXP and rewards before Continue and retries without duplicating them", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    let fail = false;
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (fail) throw new Error("quota");
        storage.set(key, value);
      },
    });
    game.mode = "world";
    game.party = [makeBeast("gutterrat", 11)];
    game.party[0]!.exp = 390;
    game.setBattleSpeed("instant");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("gutterrat", 1);
    fail = true;
    game.chooseBattleCommand("Strike");
    assert.equal(game.battle?.reward?.outcome, "victory");
    assert.equal(game.getSnapshot().progressionSaved, false);
    assert.equal(loadSave()?.party[0]?.level, 11);
    const settledGold = game.gold;
    const settledExp = game.party[0]!.exp;
    assert.equal(game.party[0]!.level, 12);
    assert.equal(game.party[0]!.speciesId, "gutterrat");
    const history = game.battle!.history!;
    assert.ok(history.some((line) => /^Your Gutterrat used Strike/.test(line)));
    assert.ok(history.some((line) => /^Wild Gutterrat took \d+ damage/.test(line)));
    fail = false;
    game.retryProgressionSave();
    assert.equal(loadSave()?.gold, settledGold);
    assert.equal(loadSave()?.party[0]?.exp, settledExp);
    assert.equal(loadSave()?.progressionReward?.outcome, "victory");
    game.confirm();
    assert.equal(game.gold, settledGold);
    assert.equal(game.party[0]!.exp, settledExp);
    assert.equal(loadSave()?.progressionReward, undefined);
  });
});

test("Flee asks for consent, defaults to staying, and only then spends the turn", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.party = [makeBeast("emberkit", 12)];
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("dewslime", 4);
    const turnOf = () => (game as unknown as {
      battleSession: { getDraftSnapshot(): { turn: number } } | null;
    }).battleSession?.getDraftSnapshot().turn ?? 0;
    const turn = turnOf();
    game.chooseBattleCommand("Flee");
    assert.equal(game.getSnapshot().battleFleeConfirm, true);
    assert.equal(turnOf(), turn, "opening the question is not a command");

    // A stray navigation key must not turn the dormant selection into a command.
    game.battle!.menuIndex = 0;
    game.confirm();
    assert.equal(game.getSnapshot().battleFleeConfirm, false);
    assert.equal(turnOf(), turn, "a repeat confirm takes the default Stay");

    game.chooseBattleCommand("Flee");
    game.cancel();
    assert.equal(game.getSnapshot().battleFleeConfirm, false);
    assert.equal(turnOf(), turn, "Stay spends no turn");

    game.chooseBattleCommand("Flee");
    game.confirmBattleFlee();
    assert.equal(game.getSnapshot().battleFleeConfirm, false);
    assert.ok(turnOf() > turn, "the accepted attempt consumes the turn");
  });
});

test("a failed save after Flee is surfaced instead of silently dropped", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: () => { throw new Error("quota"); },
    });
    game.mode = "world";
    game.party = [makeBeast("emberkit", 40, { random: () => 0.5 })];
    game.setBattleSpeed("instant");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("dewslime", 5);
    game.chooseBattleCommand("Flee");
    game.confirmBattleFlee();
    assert.equal(game.battle?.escaped, true);
    assert.equal(game.getSnapshot().progressionSaved, false);
  }, { random: () => 0 });
});

test("battle research publishes at impact, stays pending until settlement, then persists", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    game.mode = "world";
    // Pin the lead's IVs: the unevolved Emberkit must survive the foe's reply
    // for this test to observe a nonlethal resisted strike on every runner.
    game.party = [makeBeast("emberkit", 40, { random: () => 0.5 })];
    game.setBattleSpeed("instant");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("riverguard", 40);

    game.chooseBattleCommand("Strike");
    assert.equal(game.battle?.phase, "command", "the resisted strike is nonlethal");
    const pending = game.battleStrikeMatchup();
    assert.equal(pending.kind, "observed");
    assert.deepEqual(pending.kind === "observed" ? pending.ratio : null, typeModRatio("ember", SPECIES.riverguard!.elements));
    assert.equal(pending.kind === "observed" ? pending.pending : false, true);
    assert.equal(game.battleSkillMatchup("cinder").kind, "unknown", "another technique stays unknown");
    assert.equal(game.getSnapshot().combatResearch?.matchups.length, 0, "pending research is not world state");
  });
});

test("battle research commits exactly once at settlement", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.party = [makeBeast("emberkit", 40)];
    game.setBattleSpeed("instant");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("gutterrat", 1);
    game.chooseBattleCommand("Strike");
    assert.equal(game.battle!.reward?.outcome, "victory");
    const committed = game.getSnapshot().combatResearch?.matchups ?? [];
    assert.equal(committed.length, 1);
    assert.equal(committed[0]!.defender, "gutterrat");
    assert.equal(committed[0]!.technique, "strike");
    assert.equal(game.currentSave().combatResearch?.matchups.length, 1);
  });
});

test("Daze reports remaining turns and each interrupted action without rewriting battle history", async () => {
  await withGame((game) => {
    game.mode = "world";
    // Preserve the starter roll as well as the encounter draws. A different
    // Emberkit can defeat this Gutterrat before Shade is used.
    const emberkit = makeBeast("emberkit", 5, { random: () => 0.42 });
    emberkit.ivs = { hp: 10, mp: 4, atk: 13, def: 2, mag: 5, res: 10, spd: 4, lck: 8 };
    emberkit.hp = currentStats(emberkit).hp;
    emberkit.mp = currentStats(emberkit).mp;
    game.party = [emberkit];
    game.setBattleSpeed("instant");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("gutterrat", 3);
    const battle = game.battle!;
    game.chooseBattleCommand("Strike");
    assert.equal(battle.phase, "command");
    assert.equal(game.party[0]!.statusTurns, 2);
    assert.match(battle.log.at(-1)!, /Daze · 2 turns left. Attacks may fail/);
    assert.ok(battle.history!.some((line) => line.includes("gained Daze for 3 turns.")));
    for (const remaining of [1, 0]) {
      game.chooseBattleCommand("Strike");
      assert.equal(battle.phase, "command");
      assert.equal(game.party[0]!.statusTurns, remaining);
      assert.equal(battle.log.at(-1), remaining ? "Your Strike faltered. Daze · 1 turn left." : "Your Strike faltered. Daze ended.");
      assert.equal(battle.history!.filter((line) => line.includes("Strike falters")).length, 2 - remaining);
      assert.equal(battle.foes[0]!.hp, 2);
    }
    game.chooseBattleCommand("Strike");
    assert.equal(battle.reward?.outcome, "victory");
    assert.doesNotMatch(battle.log.at(-1)!, /faltered/);
  }, { random: () => 0.01 });
});

test("live BattleSession Normal, Fast and Instant produce identical outcomes and RNG", async () => {
  const run = async (speed: "normal" | "fast" | "instant", reducedMotion = false) => {
    let draws = 0;
    let result: unknown;
    await withGame((game, frame) => {
      game.mode = "world";
      game.party = [makeBeast("mothwisp", 20, { random: () => 0.42 })];
      if (reducedMotion) (game as unknown as { onMotionPreference(e: { matches: boolean }): void }).onMotionPreference({ matches: true });
      game.setBattleSpeed(speed);
      (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("pebblet", 20);
      const b = game.battle!;
      const firstDraw = draws;
      game.chooseBattleCommand("Strike");
      let ts = 16;
      for (; ts < 16_000 && !["command", "win", "lose", "party"].includes(b.phase); ts += 16) {
        frame(ts);
      }
      const session = (game as unknown as {
        battleSession: {
          getDraftSnapshot(): { party: { hp: number }[]; foes: { hp: number }[] };
          view(): { history: readonly { kind: string; amount?: number }[] };
        } | null;
      }).battleSession;
      const sessionHp = session?.getDraftSnapshot();
      const history = session?.view().history ?? [];
      result = {
        player: [game.party[0]!.hp, game.party[0]!.mp, game.party[0]!.status, game.party[0]!.statusTurns],
        foe: [b.foes[0]!.hp, b.foes[0]!.mp, b.foes[0]!.status, b.foes[0]!.statusTurns],
        session: sessionHp ? [sessionHp.party[0]!.hp, sessionHp.foes[0]!.hp] : null,
        damage: history.filter((event) => event.kind === "damage").map((event) => event.amount),
        actions: history.filter((event) => event.kind === "action").map((event) => (event as { action?: string }).action),
        phase: b.phase,
        outcome: b.reward?.outcome ?? null,
        draws: draws - firstDraw,
      };
    }, { random: () => { draws += 1; return 0.42; } });
    return result;
  };
  const normal = await run("normal");
  const normalAgain = await run("normal");
  const fast = await run("fast");
  const instant = await run("instant");
  assert.deepEqual(normalAgain, normal);
  assert.deepEqual(fast, normal);
  assert.deepEqual(instant, normal);
  assert.deepEqual(await run("normal", true), normal);
  assert.deepEqual(await run("fast", true), normal);
});

test("the battle HUD reveals only the current impact, between actions and at settlement", async () => {
  await withGame((game, frame) => {
    game.mode = "world";
    const lead = makeBeast("mothwisp", 20, { random: () => 0.42 });
    lead.status = "burn";
    lead.statusTurns = 3;
    game.party = [lead];
    game.setBattleSpeed("normal");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("pebblet", 20);
    const session = (game as unknown as { battleSession: import("./systems/battle-session.ts").BattleSession }).battleSession;
    const states = new Set<string>();
    const sample = () => {
      const { actors } = session.view();
      const b = game.battle!;
      const actual = [game.party[b.playerIndex]!, b.foes[b.foeIndex]!].map(beast =>
        [beast.uid, beast.hp, beast.mp, beast.status, beast.statusTurns]);
      const expected = [actors.player, actors.foe].map(actor =>
        [actor.uid, actor.hp, actor.mp, actor.condition?.id ?? null, actor.condition?.turns ?? 0]);
      assert.deepEqual(actual, expected, "HUD and Canvas must agree with the last presented impact");
      assert.deepEqual(game.inventory, actors.inventory);
      states.add(JSON.stringify(actual));
    };
    sample();
    game.chooseBattleCommand("Strike");
    assert.equal(game.battle!.phase, "anim");
    sample();
    let time = 16;
    for (; time < 16_000 && game.battle!.phase === "anim"; time += 16) { frame(time); sample(); }
    assert.equal(game.battle!.phase, "command");
    assert.ok(states.size >= 4, "initial, both attacks and the burn tick were observed");
    assert.ok(session.view().history.filter(e => e.kind === "action").length >= 2, "both announcements entered History");

    game.chooseBattleCommand("Flee");
    game.confirmBattleFlee();
    for (; time < 22_000 && game.battle!.phase === "anim"; time += 16) { frame(time); sample(); }
    assert.equal(game.battle!.phase, "win");
    assert.equal(game.battle!.escaped, true);
    assert.equal(game.battle!.reward, undefined);
  }, { random: () => 0.1 });
});

test("the live session batch feeds the AGES preview one resolved cue per technique", async () => {
  await withGame((game) => {
    game.mode = "world";
    game.party = [makeBeast("emberkit", 30)];
    game.setBattleSpeed("normal");
    const calls: { type: string; cue?: { side: string; skillId: string; hit: unknown }; side?: string }[] = [];
    game.battlePreview = {
      attack(_battle: unknown, cue: { side: string; skillId: string; hit: boolean }) {
        calls.push({ type: "attack", cue: { side: cue.side, skillId: cue.skillId, hit: cue.hit } });
      },
      faint(side: string) {
        calls.push({ type: "faint", side });
      },
      faintVisible: () => false,
      beginFrame: () => {},
      sprite: () => undefined,
      overlay: () => {},
    } as unknown as NonNullable<typeof game.battlePreview>;
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("galeskip", 30);
    game.chooseBattleCommand("Skill");
    const chosen = game.battleSkillIds()[0]!;
    game.chooseBattle(0);
    const attacks = calls.filter((call) => call.type === "attack");
    assert.ok(attacks.some((call) => call.cue?.side === "player" && call.cue.skillId === chosen),
      "the player's resolved technique reaches the preview");
    assert.ok(attacks.every((call) => typeof call.cue?.hit === "boolean"),
      "the preview receives resolved hit/miss, never an accuracy roll");
    assert.equal(game.battle?.phase, "anim", "the live presentation owns the cue timing");
  });
});

test("Fast battle playback normalizes profile effects to the full duration", async () => {
  await withGame((game, frame) => {
    game.mode = "world";
    game.party = [makeBeast("emberkit", 20, { random: () => 0.5 })];
    game.setBattleSpeed("fast");
    (game as unknown as { startWildFrom(id: string, level: number): void }).startWildFrom("pebblet", 20);
    const b = game.battle!;
    const skillId = game.battleSkillIds().find((id) => (SKILLS[id]?.power ?? 0) > 0)!;
    game.chooseBattleCommand("Skill");
    game.chooseBattle(game.battleSkillIds().indexOf(skillId));
    let maxRatio = 0;
    for (let ts = 16; ts < 16_000 && b.phase === "anim"; ts += 16) {
      frame(ts);
      if (b.animCue) {
        const duration = battleAnimDurationMs(b.animCue, false);
        if (duration > 0) maxRatio = Math.max(maxRatio, b.animElapsedMs / duration);
      }
    }
    assert.ok(maxRatio > 0.9, `fast playback reached only ${maxRatio.toFixed(3)} of the profile`);
  });
});

test("an interrupted multi-opponent battle rolls back earlier knockouts without paying victory EXP", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    game.mode = "world";
    const lead = makeBeast("emberkit", 10);
    game.party = [lead];
    game.setBattleSpeed("instant");
    (game as unknown as { beginWarden(foes: Beast[]): void }).beginWarden([
      makeBeast("gutterrat", 3),
      makeBeast("gravegnaw", 40),
    ]);
    const checkpoint = storage.get(SAVE_KEY);
    assert.ok(checkpoint);
    assert.equal(JSON.parse(checkpoint).seen.gravegnaw, undefined, "a reserve has not entered the field");
    for (let i = 0; i < 8 && game.battle?.foeIndex === 0 && !game.battle?.reward; i += 1) {
      if (game.battle?.phase === "command") game.chooseBattleCommand("Strike");
      else if (game.battle?.phase === "party") game.chooseBattle(0);
    }
    assert.equal(game.battle!.foeIndex, 1);
    assert.equal(game.party[0]!.exp, 0);
    assert.equal(game.battle!.reward, undefined);
    assert.equal(storage.get(SAVE_KEY), checkpoint);
    game.chooseBattleCommand("Strike");
    assert.equal(game.battle!.phase, "lose");
    assert.equal(game.party[0]!.exp, 0);
    assert.equal(game.flags.trial, undefined);
    assert.equal(loadSave()?.progressionReward, undefined);
  });
});


test("extreme earned travel resolves one tile and one blockage through the normal movement loop", async () => {
  await withGame((game, frame) => {
    const map = MAPS.home!;
    const passage = map.ground.flatMap((row, y) => [...row].flatMap((_, x) => {
      if (x + 2 >= row.length || isOccupied(map, {}, x, y) || isOccupied(map, {}, x + 1, y) ||
        !isOccupied(map, {}, x + 2, y) || map.objects.some((object) => object.autoEnter) ||
        map.warps.some((warp) => warp.y === y && warp.x >= x && warp.x <= x + 2)) return [];
      return [{ x, y }];
    }))[0];
    assert.ok(passage);
    game.mode = "world";
    game.mapId = "home";
    game.tx = 8;
    game.ty = 2;
    game.tx = passage.x; game.ty = passage.y;
    game.px = game.tx * TILE; game.py = game.ty * TILE;
    game.flags.traversal_haste = true;
    game.chronicle = reduceChronicle(createChronicleState(), { type: "movement", committed: true, amount: 3_000_000 });
    game.setKeys(["KeyD"]);
    for (let ts = 16; ts <= 320; ts += 16) frame(ts);
    assert.equal(game.tx, passage.x + 1);
    assert.equal(game.ty, passage.y);
    assert.equal(game.chronicle.counters.movement, 3_000_001);
    assert.equal(game.chronicle.counters.blockedStep, 1);
  });
});

test("Elderhall's dusk transition keeps committed player coordinates safe to save", async () => {
  await withGame((game, frame) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    game.mode = "world";
    game.mapId = "elderhall";
    game.tx = 17; game.ty = 12;
    game.px = game.tx * TILE; game.py = game.ty * TILE;
    game.worldMinutes = 17 * 60 + 59;
    assert.equal(game.persist(), true);

    game.setKeys(["KeyD"]);
    frame(16);
    game.setKeys([]);
    for (let ts = 32; ts <= 320; ts += 16) frame(ts);
    assert.deepEqual([game.tx, game.ty, game.worldMinutes], [17, 12, 1079]);
    assert.equal(game.persist(), true);

    game.setKeys(["KeyW"]);
    frame(336);
    game.setKeys([]);
    for (let ts = 352; ts <= 640; ts += 16) frame(ts);
    assert.deepEqual([game.tx, game.ty, game.worldMinutes], [17, 11, 1080]);
    assert.equal(game.persist(), true);
    const saved = loadSave();
    assert.ok(saved);
    assert.deepEqual([saved.x, saved.y, saved.worldMinutes], [17, 11, 1080]);
  });
});


test("a Panacea restores the full HP of a highly mastered companion", async () => {
  await withGame((game) => {
    const beast = makeBeast("emberkit", 40);
    setLineageStatBonus(beast, 100);
    const maximum = currentStats(beast).hp;
    assert.ok(maximum > 999);
    beast.hp = 1;
    game.mode = "world";
    game.party = [beast];
    game.inventory = { panacea: 1 };
    game.menu = "items";
    game.menuIndex = 0;
    game.menuConfirm();
    assert.equal(beast.hp, maximum);
    assert.equal(game.inventory.panacea, 0);
  });
});

test("attribute training and deliberate Ascension commit through an owned companion card and survive reload", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    game.mode = "world";
    game.flags.trial = true;
    game.flags.ending_seen = true;
    const starter = makeBeast("pyrefox", 40, { nickname: "Hearthkin" });
    starter.bond = 60;
    starter.deeds = 13;
    starter.evolutionHistory = ["emberkit"];
    game.party = [starter];
    game.gold = 90;
    const before = currentStats(starter);
    game.trainCompanionAttribute(starter.uid, "def");
    assert.equal(game.gold, 90);
    game.openMenuSection("party");
    game.openCardMenu(starter.uid);
    game.trainCompanionAttribute(starter.uid, "def");
    assert.equal(game.gold, 45);
    assert.equal(currentStats(starter).def, before.def + 1);
    assert.equal(loadSave()?.party[0]?.training?.def, 4);
    game.ascendOwnedCompanion(starter.uid, "bulwark");
    game.ascendOwnedCompanion(starter.uid, "vanguard");
    assert.equal(currentStats(starter).def, before.def + 13);
    const resumed = loadSave();
    assert.ok(resumed);
    assert.equal(resumed.chronicle?.counters.ascension, 1);
    const { knownSkills: resumedLibrary, ...resumedIdentity } = resumed.party[0]!;
    const { knownSkills: sourceLibrary, ...sourceIdentity } = starter;
    assert.deepEqual(resumedIdentity, { ...sourceIdentity, pendingSkills: undefined });
    assert.deepEqual(new Set(resumedLibrary), new Set(sourceLibrary));
  });
});

test("Lodge lessons require home, a live party UID, and crowns; committed points persist individually", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    Object.assign(game, { slotStorage: localStorage });
    game.mode = "world";
    game.mapId = "home";
    game.menu = "lodge";
    game.setSaveWriteAllowed(true);
    Object.assign(game, { tx: 8, ty: 2, readOnlySaveSource: false, saveWriteAllowed: true, slotStorage: localStorage });
    const companion = makeBeast("emberkit", 5);
    game.party = [companion];
    game.gold = 90;

    game.trainLodgeCompanionAttribute("unknown-uid", "atk");
    game.trainLodgeCompanionAttribute(companion.uid, "atk");
    assert.equal(game.gold, 45);
    assert.equal(companion.training?.atk, 4);
    game.trainLodgeCompanionAttribute(companion.uid, "mag");
    assert.equal(game.gold, 0);
    assert.equal(companion.training?.mag, 4);
    assert.equal(game.chronicle.counters.lodgeLesson, 2);
    game.trainLodgeCompanionAttribute(companion.uid, "def");
    assert.equal(companion.training?.def, undefined);

    game.menu = "party";
    game.gold = 45;
    game.trainLodgeCompanionAttribute(companion.uid, "def");
    assert.equal(companion.training?.def, undefined);
    assert.equal(game.gold, 45);
    game.menu = "lodge";
    game.setSaveWriteAllowed(false);
    game.trainLodgeCompanionAttribute(companion.uid, "def");
    assert.equal(companion.training?.def, undefined);
    assert.equal(game.gold, 45);
  });
});

test("a Lodge lesson batch charges only for committed points and leaves no partial purchase on storage failure", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    let interrupt: "before" | "after" | null = null;
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (interrupt === "before" && key === SAVE_KEY) throw new Error("Storage unavailable");
        storage.set(key, value);
        if (interrupt === "after" && key === SAVE_KEY) throw new Error("Interrupted after write");
      },
      removeItem: (key: string) => storage.delete(key),
    });
    Object.assign(game, { mode: "world", mapId: "home", tx: 8, ty: 2, menu: "lodge", slotStorage: localStorage,
      readOnlySaveSource: false, saveWriteAllowed: true });
    const companion = makeBeast("emberkit", 5);
    game.party = [companion];
    game.gold = 225;
    const original = currentStats(companion).hp;
    assert.equal(game.persist(), true);

    game.trainLodgeCompanionAttribute(companion.uid, "hp", 6);
    game.trainLodgeCompanionAttribute(companion.uid, "hp", 0.5);
    assert.equal(game.gold, 225);
    assert.equal(companion.training, undefined);
    interrupt = "before";
    game.trainLodgeCompanionAttribute(companion.uid, "hp", 5);
    assert.equal(game.gold, 225);
    assert.equal(companion.hp, original);
    assert.equal(game.chronicle.counters.lodgeLesson, undefined);
    assert.equal(loadSave()?.gold, 225);

    interrupt = "after";
    game.trainLodgeCompanionAttribute(companion.uid, "hp", 5);
    assert.equal(game.gold, 0);
    assert.equal(companion.hp, original + 5);
    const saved = loadSave();
    assert.equal(game.getSnapshot().saveIssue, null);
    assert.equal(saved?.gold, game.gold);
    assert.equal(saved?.party[0]?.training?.hp, 20);
    assert.equal(saved?.party[0]?.uid, companion.uid);
    assert.equal(saved?.chronicle?.counters.lodgeLesson, 5);
  });
});

test("binding a fixed Legendary opponent settles once and leaves a non-bindable repeatable rematch", async () => {
  await withGame((game) => {
    const storage = new Map<string, string>();
    Object.assign(localStorage, {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    game.mode = "world";
    game.setSaveWriteAllowed(true);
    game.mapId = "cairn_vault";
    game.tx = 7;
    game.ty = 9;
    const binder = makeBeast("cairnmaw", 40);
    binder.skills = ["drowse"];
    game.party = [binder];
    game.setBattleSpeed("normal");
    assert.equal(game.startEncounter("cairnmaw_trial"), false);
    game.flags.trial = true;
    game.flags.ending_seen = true;
    game.flags.hollowmereLanternFound = true;
    game.flags.cairn_inscription_read = true;
    game.inventory.relic_sigil = 2;
    assert.equal(game.startEncounter("cairnmaw_trial"), true);
    assert.equal(game.battle?.phase, "command", "opening commands can be activated during arrival");
    assert.equal(game.battleFoeIntent()?.id, "cairn-breath", "the first decision already displays the foe's locked intent");
    game.setBattleSpeed("instant");
    assert.equal(game.battleFoeIntent()?.id, "cairn-breath");
    assert.ok(game.battleSkillIds().includes("restrain"));
    for (let i = 0; i < 24 && game.battle?.foes[0] && game.battle.foes[0].hp > 1; i += 1) {
      if (game.battle?.phase !== "command") break;
      game.chooseBattleCommand("Skill");
      game.chooseBattle(game.battleSkillIds().indexOf("restrain"));
    }
    assert.equal(game.battle!.phase, "command");
    assert.equal(game.battle!.foes[0]!.hp, 1, "Restrain leaves the target at 1 HP");
    game.chooseBattleCommand("Skill");
    game.chooseBattle(game.battleSkillIds().indexOf("drowse"));
    assert.equal(game.battle!.foes[0]!.status, "daze", "Drowse applies a visible adverse condition");
    const foeUid = game.battle!.foes[0]!.uid;
    const bindChance = game.battleBindChance("relic_sigil") ?? 0;
    assert.ok(bindChance > .5, `bind chance ${bindChance} status ${game.battle!.foes[0]!.status}`);
    game.chooseBattleCommand("Bind");
    assert.equal(game.battle!.phase, "bind");
    const sigils = ["common_sigil", "thorn_sigil", "relic_sigil"].filter((id) => (game.inventory[id] ?? 0) > 0);
    game.chooseBattle(sigils.indexOf("relic_sigil"));
    assert.equal(game.getSnapshot().progressionSaved, true,
      `save failed: issue=${game.getSnapshot().saveIssue} reward=${game.getSnapshot().progressionReward?.outcome}`);
    const recorded = loadSave();
    assert.equal(recorded?.progressionReward?.outcome, "bound");
    assert.equal(recorded.flags.cairnmaw_trial_complete, true);
    assert.equal(recorded.chronicle?.counters["specimenBound:rarity:legendary"], 1);
    assert.equal(recorded.chronicle?.counters["affinityResearch:dragon"], 1);
    assert.equal(recorded.chronicle?.counters.questComplete, 1);
    assert.equal(recorded.inventory.relic_sigil, 1);
    assert.ok(recorded.party.some((beast) => beast.uid === foeUid) || recorded.box?.some((beast) => beast.uid === foeUid));
    game.retryProgressionSave();
    assert.equal(loadSave()?.chronicle?.counters.questComplete, 1);
    game.confirm();
    game.cancel();
    assert.equal(game.startEncounter("cairnmaw_trial"), true);
    assert.equal(game.battle!.canBind, false);
    assert.equal(game.battleBindChance("relic_sigil"), null);
  });
});

test("five Elderhall profiles preserve movement under sustained pressure and recover full ambient detail", async () => {
  let original: unknown;
  for (const name of ["baseline", "ds", "psp", "mobile", "hybrid"]) {
    await withGame((game, frame) => {
      const qa = window.__controlsTest!;
      game.mode = "world";
      qa.warp!("elderhall", 12, 14);
      const memory = qa.assetMemory!()!;
      assert.equal(memory.profile, name);
      assert.equal(memory.ambient, true);
      assert.equal(memory.boundedCrops, ["ds", "hybrid"].includes(name));
      assert.equal(memory.sceneEviction, ["psp", "hybrid"].includes(name));
      assert.equal(memory.adaptive, ["mobile", "hybrid"].includes(name));
      let ts = 0;
      for (let i = 0; i < 32; ++i) frame(ts += 40);
      assert.equal(qa.assetMemory!()!.ambient, !memory.adaptive);
      qa.setKeys!(["ArrowUp"]);
      const path = [];
      for (let i = 0; i < 12; ++i) {
        frame(ts += 40);
        path.push(qa.getPos!());
      }
      qa.setKeys!([]);
      assert.ok(path.some(pos => pos.map === "elderhall" && pos.y !== 14));
      if (name === "baseline") original = path;
      else assert.deepEqual(path, original);
      for (let i = 0; i < 275; ++i) frame(ts += 16);
      assert.equal(qa.assetMemory!()!.ambient, true);
    }, { search: "?retro=" + name });
  }
});

test("the public game ignores resource overrides even when a comparison URL is shared", () => {
  const flag = process.env.VITE_RELIQUARY_BROWSER_TEST;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  try {
    delete process.env.VITE_RELIQUARY_BROWSER_TEST;
    for (const search of ["?retro=hybrid", "?adaptive=1", "?retro=ds&rowan=compare"]) {
      Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { search } } });
      const game = new ReliquaryGame();
      assert.equal(game["retro"].profile, "baseline");
    }
  } finally {
    if (flag === undefined) delete process.env.VITE_RELIQUARY_BROWSER_TEST;
    else process.env.VITE_RELIQUARY_BROWSER_TEST = flag;
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
