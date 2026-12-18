import { makeBeast, SPECIES } from "../content.ts";
import type { ReliquaryGame } from "../engine.ts";
import type { BattleReward, BattleState, ReliquaryHandle } from "../types.ts";

type BattleUiBrowserHandle = ReliquaryHandle & {
  seedForcedSwitch?: (partySize?: number) => Promise<void>;
  setBattlePhase?: (phase: BattleState["phase"]) => void;
  primeSkillMenu?: (mp?: number) => Promise<void>;
  setBattleRestrictions?: (options: { canBind?: boolean; canFlee?: boolean }) => void;
  startBattleWith?: (playerSpeciesId?: string, foeSpeciesId?: string, levels?: [number, number], experience?: number) => void;
  seedBattleReward?: () => void;
};

/** Browser-regression hooks (stripped from production via __RELIQUARY_BROWSER_TEST__). */
export function attachBattleUiBrowserHooks(
  handle: ReliquaryHandle,
  game: ReliquaryGame,
  enabled: boolean,
): void {
  if (!enabled || typeof window === "undefined") return;
  const battleHandle = handle as BattleUiBrowserHandle;

  battleHandle.seedForcedSwitch = async (partySize = 3) => {
    if (game.mode !== "battle" || !game.battle) {
      await window.__controlsTest?.startWild?.();
    }
    if (!game.battle) return;
    game.skipBattleMotion();
    const size = Math.max(2, Math.min(6, Math.floor(partySize)));
    while (game.party.length < size) {
      game.party.push(makeBeast("mirewhelp", 5));
    }
    game.party[0]!.hp = 0;
    (game as unknown as { playerDown(): void }).playerDown();
    game.emitPublic();
  };

  battleHandle.setBattlePhase = (phase: BattleState["phase"]) => {
    if (!game.battle) return;
    game.skipBattleMotion();
    game.battle.phase = phase;
    game.battle.menuIndex = 0;
    game.emitPublic();
  };

  battleHandle.primeSkillMenu = async (mp = 2) => {
    if (game.mode !== "battle" || !game.battle) {
      await window.__controlsTest?.startWild?.();
    }
    if (!game.battle) return;
    game.skipBattleMotion();
    const lead = game.party[game.battle.playerIndex];
    if (lead) lead.mp = mp;
    game.battle.phase = "skills";
    game.battle.menuIndex = 0;
    game.menuIndex = 0;
    game.emitPublic();
  };

  battleHandle.setBattleRestrictions = ({ canBind, canFlee }) => {
    if (!game.battle) return;
    game.skipBattleMotion();
    if (canBind != null) game.battle.canBind = canBind;
    if (canFlee != null) game.battle.canFlee = canFlee;
    game.battle.phase = "command";
    game.battle.menuIndex = 0;
    game.menuIndex = 0;
    game.emitPublic();
  };

  battleHandle.startBattleWith = (
    playerSpeciesId = "briarling",
    foeSpeciesId = "galeskip",
    levels: [number, number] = [5, 4],
    experience = 0,
  ) => {
    const [playerLevel, foeLevel] = levels;
    const lead = makeBeast(playerSpeciesId, playerLevel, {
      nickname: SPECIES[playerSpeciesId]?.name ?? playerSpeciesId,
    });
    lead.exp = experience;
    game.party = [lead, ...game.party.slice(1)];
    game.mode = "world";
    (game as unknown as { startWildFrom(species: string, level: number): void }).startWildFrom(
      foeSpeciesId,
      foeLevel,
    );
    game.emitPublic();
  };

  battleHandle.seedBattleReward = () => {
    if (!game.battle) return;
    game.skipBattleMotion();
    game.battle.phase = "win";
    game.battle.menuIndex = 0;
    game.battle.reward = {
      outcome: "victory",
      gold: 12,
      items: {},
      experience: [],
      discoveries: [],
    } satisfies BattleReward;
    game.emitPublic();
  };
}
