import type { LocationDiscoveryKind } from "../types.ts";
import { CAIRN_INSCRIPTION, MERIDIAN_INSCRIPTION } from "./exalted-sanctuaries.ts";
import { REEDCRYPT_INTAKE, REEDCRYPT_SLUICE_OPEN } from "./reedcrypt.ts";

// Only authored milestones use a first-arrival receipt. A legacy story flag
// suppresses a replacement receipt without writing any new historical records.
export const LOCATION_DISCOVERIES: Readonly<Partial<Record<string, { kind: LocationDiscoveryKind; priorEvidenceFlag: string }>>> = {
  elderhall: { kind: "settlement", priorEvidenceFlag: "starter" },
  briar_road: { kind: "route", priorEvidenceFlag: "trial" },
  ashenbarrow: { kind: "region", priorEvidenceFlag: CAIRN_INSCRIPTION },
  cairn_vault: { kind: "hidden", priorEvidenceFlag: CAIRN_INSCRIPTION },
  meridian_well: { kind: "hidden", priorEvidenceFlag: MERIDIAN_INSCRIPTION },
  [REEDCRYPT_INTAKE.id]: { kind: "hidden", priorEvidenceFlag: REEDCRYPT_SLUICE_OPEN },
  westroad: { kind: "route", priorEvidenceFlag: "westroad_discovered" },
  hollowmere_underway: { kind: "hidden", priorEvidenceFlag: "underway_discovered" },
  westroad_heart: { kind: "hidden", priorEvidenceFlag: "westroad_heart_discovered" },
  autumn_sanctuary: { kind: "settlement", priorEvidenceFlag: "sela_pledged" },
  ashvale_manor: { kind: "hidden", priorEvidenceFlag: "manor_truth_revealed" },
};
