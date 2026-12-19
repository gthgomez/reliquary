export type AnimationFamily =
  | 'contact'
  | 'charge'
  | 'tether'
  | 'projectile'
  | 'stream'
  | 'ground'
  | 'vertical'
  | 'hex'
  | 'aura';

export type ContextProfileId =
  | 'entry'
  | 'item'
  | 'bind'
  | 'flee'
  | 'switch-out'
  | 'switch-in'
  | 'condition-tick'
  | 'interrupt'
  | 'knockout'
  | 'outcome'
  | 'evolution-handoff'
  | 'idle';

export interface TechniqueAnimationProfile {
  readonly id: string;
  readonly name: string;
  readonly registry: 'SKILLS' | 'generated';
  readonly affinity: string;
  readonly kind: 'strike' | 'spell' | 'ward' | 'hex' | 'heal';
  readonly family: AnimationFamily;
  readonly anchors: {
    readonly origin: string;
    readonly target: string;
    readonly mirrorBySide: boolean;
    readonly clip: string;
    readonly feet: string;
  };
  readonly timing: {
    readonly announceMs: number;
    readonly releaseMs: number;
    readonly impactMs: number;
    readonly recoveryStartMs: number;
    readonly endMs: number;
  };
  readonly visual: {
    readonly primitive: string;
    readonly count: number;
    readonly travel: string;
    readonly ease: string;
    readonly amplitudeCorridor: number;
    readonly miss: string;
    readonly recoilCorridor: number;
    readonly recoilCapCssPx: number;
  };
  readonly sound: {
    readonly cue: string;
    readonly frequencyHz: number;
    readonly durationMs: number;
    readonly gain: number;
    readonly launch: string | null;
    readonly hitPhase: string;
    readonly miss: string;
  };
  readonly reducedMotion: {
    readonly travel: boolean;
    readonly screenShake: boolean;
    readonly primitive: string;
    readonly placement: string;
    readonly visibleMs: number;
    readonly missPrimitive: string;
  };
  readonly speed: {
    readonly fastScale: number;
    readonly instant: string;
  };
}

export interface ContextAnimationProfile {
  readonly id: ContextProfileId;
  readonly family: string;
  readonly identity: string;
  readonly impactMs: number;
  readonly endMs: number;
  readonly pulseTimesMs?: readonly number[];
}

export const DYNAMIC_STRIKE_AFFINITIES = ["arcane", "blood", "celestial", "dragon", "ember", "gale", "ice", "light", "lightning", "neutral", "poison", "spirit", "steel", "stone", "tide", "umbra", "verdant", "void"] as const;

export const TECHNIQUE_ANIMATION_PROFILES: Readonly<Record<string, TechniqueAnimationProfile>> = {
  "restrain": {
    "id": "restrain",
    "name": "Restrain",
    "registry": "SKILLS",
    "affinity": "neutral",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 110,
      "impactMs": 210,
      "recoveryStartMs": 270,
      "endMs": 440
    },
    "visual": {
      "primitive": "brackets",
      "count": 2,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.012,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "soft-wood",
      "frequencyHz": 276,
      "durationMs": 152,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "brackets",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "nip": {
    "id": "nip",
    "name": "Nip",
    "registry": "SKILLS",
    "affinity": "neutral",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 90,
      "impactMs": 165,
      "recoveryStartMs": 225,
      "endMs": 365
    },
    "visual": {
      "primitive": "fangs",
      "count": 2,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.02,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "dry-snap",
      "frequencyHz": 420,
      "durationMs": 132,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "fangs",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "slash": {
    "id": "slash",
    "name": "Slash",
    "registry": "SKILLS",
    "affinity": "neutral",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 100,
      "impactMs": 195,
      "recoveryStartMs": 255,
      "endMs": 445
    },
    "visual": {
      "primitive": "claw-ribbons",
      "count": 3,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.034,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "blade-swish",
      "frequencyHz": 510,
      "durationMs": 165,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "claw-ribbons",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "ram": {
    "id": "ram",
    "name": "Ram",
    "registry": "SKILLS",
    "affinity": "neutral",
    "kind": "strike",
    "family": "charge",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 140,
      "impactMs": 270,
      "recoveryStartMs": 330,
      "endMs": 560
    },
    "visual": {
      "primitive": "ground-grit",
      "count": 8,
      "travel": "contact",
      "ease": "weighted",
      "amplitudeCorridor": 0.28,
      "miss": "stop short",
      "recoilCorridor": 0.054,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "hide-thump",
      "frequencyHz": 108,
      "durationMs": 191,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "ground-grit",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "thornlash": {
    "id": "thornlash",
    "name": "Thornlash",
    "registry": "SKILLS",
    "affinity": "verdant",
    "kind": "strike",
    "family": "tether",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 145,
      "impactMs": 315,
      "recoveryStartMs": 375,
      "endMs": 610
    },
    "visual": {
      "primitive": "vine-barbs",
      "count": 9,
      "travel": "link",
      "ease": "curved",
      "amplitudeCorridor": 0.05,
      "miss": "end to side",
      "recoilCorridor": 0.026,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "vine-crack",
      "frequencyHz": 192,
      "durationMs": 195,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "vine-barbs",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "ironbite": {
    "id": "ironbite",
    "name": "Ironbite",
    "registry": "SKILLS",
    "affinity": "steel",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 175,
      "impactMs": 290,
      "recoveryStartMs": 350,
      "endMs": 620
    },
    "visual": {
      "primitive": "jaw-brackets",
      "count": 5,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.037,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "iron-clack",
      "frequencyHz": 188,
      "durationMs": 218,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "jaw-brackets",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "stonefist": {
    "id": "stonefist",
    "name": "Stonefist",
    "registry": "SKILLS",
    "affinity": "stone",
    "kind": "strike",
    "family": "charge",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 155,
      "impactMs": 275,
      "recoveryStartMs": 335,
      "endMs": 585
    },
    "visual": {
      "primitive": "knuckle-cobbles",
      "count": 6,
      "travel": "contact",
      "ease": "weighted",
      "amplitudeCorridor": 0.28,
      "miss": "stop short",
      "recoilCorridor": 0.039,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "stone-knock",
      "frequencyHz": 120,
      "durationMs": 205,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "knuckle-cobbles",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "galepeck": {
    "id": "galepeck",
    "name": "Galepeck",
    "registry": "SKILLS",
    "affinity": "gale",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 70,
      "impactMs": 175,
      "recoveryStartMs": 235,
      "endMs": 410
    },
    "visual": {
      "primitive": "peck-chevron",
      "count": 3,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.019,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "feather-flick",
      "frequencyHz": 560,
      "durationMs": 155,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "peck-chevron",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "shadowclaw": {
    "id": "shadowclaw",
    "name": "Shadowclaw",
    "registry": "SKILLS",
    "affinity": "umbra",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 125,
      "impactMs": 240,
      "recoveryStartMs": 300,
      "endMs": 525
    },
    "visual": {
      "primitive": "shadow-claws",
      "count": 2,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.031,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "hollow-swish",
      "frequencyHz": 148,
      "durationMs": 188,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "shadow-claws",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "cinder": {
    "id": "cinder",
    "name": "Cinder",
    "registry": "SKILLS",
    "affinity": "ember",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 125,
      "impactMs": 275,
      "recoveryStartMs": 335,
      "endMs": 520
    },
    "visual": {
      "primitive": "coal-tail",
      "count": 6,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.021,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "coal-pop",
      "frequencyHz": 262,
      "durationMs": 162,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "coal-tail",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "flare": {
    "id": "flare",
    "name": "Flare",
    "registry": "SKILLS",
    "affinity": "ember",
    "kind": "spell",
    "family": "vertical",
    "anchors": {
      "origin": "target.top",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 170,
      "impactMs": 320,
      "recoveryStartMs": 380,
      "endMs": 665
    },
    "visual": {
      "primitive": "flame-petals",
      "count": 3,
      "travel": "descent",
      "ease": "ease-in",
      "amplitudeCorridor": 0.05,
      "miss": "land beside",
      "recoilCorridor": 0.039,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "flame-bloom",
      "frequencyHz": 219,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "flame-petals",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "crownfire": {
    "id": "crownfire",
    "name": "Crownfire",
    "registry": "SKILLS",
    "affinity": "ember",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 255,
      "impactMs": 445,
      "recoveryStartMs": 505,
      "endMs": 895
    },
    "visual": {
      "primitive": "fire-crown",
      "count": 11,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.056,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "crown-roar",
      "frequencyHz": 106,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "fire-crown",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "torrent": {
    "id": "torrent",
    "name": "Torrent",
    "registry": "SKILLS",
    "affinity": "tide",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 115,
      "impactMs": 285,
      "recoveryStartMs": 345,
      "endMs": 540
    },
    "visual": {
      "primitive": "water-jet",
      "count": 9,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.025,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "water-jet",
      "frequencyHz": 312,
      "durationMs": 168,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "water-jet",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "tideburst": {
    "id": "tideburst",
    "name": "Tideburst",
    "registry": "SKILLS",
    "affinity": "tide",
    "kind": "spell",
    "family": "ground",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.feet",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 175,
      "impactMs": 340,
      "recoveryStartMs": 400,
      "endMs": 720
    },
    "visual": {
      "primitive": "wave-crest",
      "count": 9,
      "travel": "ground",
      "ease": "staggered",
      "amplitudeCorridor": 0.05,
      "miss": "end short",
      "recoilCorridor": 0.049,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "water-break",
      "frequencyHz": 135,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "wave-crest",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "deepcurrent": {
    "id": "deepcurrent",
    "name": "Deepcurrent",
    "registry": "SKILLS",
    "affinity": "tide",
    "kind": "spell",
    "family": "ground",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.feet",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 225,
      "impactMs": 425,
      "recoveryStartMs": 485,
      "endMs": 805
    },
    "visual": {
      "primitive": "current-braid",
      "count": 7,
      "travel": "ground",
      "ease": "staggered",
      "amplitudeCorridor": 0.05,
      "miss": "end short",
      "recoilCorridor": 0.048,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "deep-surge",
      "frequencyHz": 97,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "current-braid",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "rootgrasp": {
    "id": "rootgrasp",
    "name": "Rootgrasp",
    "registry": "SKILLS",
    "affinity": "verdant",
    "kind": "hex",
    "family": "ground",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.feet",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 150,
      "impactMs": 315,
      "recoveryStartMs": 375,
      "endMs": 620
    },
    "visual": {
      "primitive": "root-loop",
      "count": 4,
      "travel": "ground",
      "ease": "staggered",
      "amplitudeCorridor": 0.05,
      "miss": "end short",
      "recoilCorridor": 0.029,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "root-creak",
      "frequencyHz": 151,
      "durationMs": 201,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "root-loop",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "bloom": {
    "id": "bloom",
    "name": "Bloom",
    "registry": "SKILLS",
    "affinity": "verdant",
    "kind": "spell",
    "family": "vertical",
    "anchors": {
      "origin": "target.top",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 145,
      "impactMs": 300,
      "recoveryStartMs": 360,
      "endMs": 635
    },
    "visual": {
      "primitive": "bloom-spears",
      "count": 4,
      "travel": "descent",
      "ease": "ease-in",
      "amplitudeCorridor": 0.05,
      "miss": "land beside",
      "recoilCorridor": 0.027,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "seed-cluster",
      "frequencyHz": 326,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "bloom-spears",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "elderwrath": {
    "id": "elderwrath",
    "name": "Elderwrath",
    "registry": "SKILLS",
    "affinity": "verdant",
    "kind": "spell",
    "family": "ground",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.feet",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 225,
      "impactMs": 430,
      "recoveryStartMs": 490,
      "endMs": 825
    },
    "visual": {
      "primitive": "briar-serrations",
      "count": 8,
      "travel": "ground",
      "ease": "staggered",
      "amplitudeCorridor": 0.05,
      "miss": "end short",
      "recoilCorridor": 0.048,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "thicket-rise",
      "frequencyHz": 123,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "briar-serrations",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "pebble": {
    "id": "pebble",
    "name": "Pebble",
    "registry": "SKILLS",
    "affinity": "stone",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 100,
      "impactMs": 270,
      "recoveryStartMs": 330,
      "endMs": 485
    },
    "visual": {
      "primitive": "pebble-facets",
      "count": 5,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.031,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "cobble-tick",
      "frequencyHz": 206,
      "durationMs": 142,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "pebble-facets",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "quake": {
    "id": "quake",
    "name": "Quake",
    "registry": "SKILLS",
    "affinity": "stone",
    "kind": "spell",
    "family": "ground",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.feet",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 185,
      "impactMs": 350,
      "recoveryStartMs": 410,
      "endMs": 720
    },
    "visual": {
      "primitive": "quake-fractures",
      "count": 7,
      "travel": "ground",
      "ease": "staggered",
      "amplitudeCorridor": 0.05,
      "miss": "end short",
      "recoilCorridor": 0.042,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "earth-rumble",
      "frequencyHz": 85,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "quake-fractures",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "gust": {
    "id": "gust",
    "name": "Gust",
    "registry": "SKILLS",
    "affinity": "gale",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 95,
      "impactMs": 240,
      "recoveryStartMs": 300,
      "endMs": 465
    },
    "visual": {
      "primitive": "wind-crescents",
      "count": 3,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.017,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "short-wind",
      "frequencyHz": 388,
      "durationMs": 149,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "wind-crescents",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "tempest": {
    "id": "tempest",
    "name": "Tempest",
    "registry": "SKILLS",
    "affinity": "gale",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 175,
      "impactMs": 375,
      "recoveryStartMs": 435,
      "endMs": 755
    },
    "visual": {
      "primitive": "spiral-bands",
      "count": 8,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.039,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "storm-gust",
      "frequencyHz": 126,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "spiral-bands",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "gleam": {
    "id": "gleam",
    "name": "Gleam",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 105,
      "impactMs": 250,
      "recoveryStartMs": 310,
      "endMs": 505
    },
    "visual": {
      "primitive": "light-diamond",
      "count": 4,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.02,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "lamp-bell",
      "frequencyHz": 632,
      "durationMs": 168,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "light-diamond",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "hallow": {
    "id": "hallow",
    "name": "Hallow",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "spell",
    "family": "vertical",
    "anchors": {
      "origin": "target.top",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 165,
      "impactMs": 310,
      "recoveryStartMs": 370,
      "endMs": 670
    },
    "visual": {
      "primitive": "chapel-bars",
      "count": 4,
      "travel": "descent",
      "ease": "ease-in",
      "amplitudeCorridor": 0.05,
      "miss": "land beside",
      "recoilCorridor": 0.031,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "chapel-tone",
      "frequencyHz": 530,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "chapel-bars",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "shade": {
    "id": "shade",
    "name": "Shade",
    "registry": "SKILLS",
    "affinity": "umbra",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 135,
      "impactMs": 305,
      "recoveryStartMs": 365,
      "endMs": 560
    },
    "visual": {
      "primitive": "shade-crescent",
      "count": 5,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.025,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "dark-grain",
      "frequencyHz": 174,
      "durationMs": 168,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "shade-crescent",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "voidhowl": {
    "id": "voidhowl",
    "name": "Voidhowl",
    "registry": "SKILLS",
    "affinity": "spirit",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 180,
      "impactMs": 372,
      "recoveryStartMs": 432,
      "endMs": 710
    },
    "visual": {
      "primitive": "spirit-ripples",
      "count": 4,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.037,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "grave-tone",
      "frequencyHz": 132,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "spirit-ripples",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "sparksteel": {
    "id": "sparksteel",
    "name": "Sparksteel",
    "registry": "SKILLS",
    "affinity": "steel",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 120,
      "impactMs": 278,
      "recoveryStartMs": 338,
      "endMs": 555
    },
    "visual": {
      "primitive": "metal-disc",
      "count": 6,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.027,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "metal-ring",
      "frequencyHz": 498,
      "durationMs": 183,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "metal-disc",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "keepfire": {
    "id": "keepfire",
    "name": "Keepfire",
    "registry": "SKILLS",
    "affinity": "ember",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 195,
      "impactMs": 376,
      "recoveryStartMs": 436,
      "endMs": 730
    },
    "visual": {
      "primitive": "furnace-wedge",
      "count": 8,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.052,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "forge-breath",
      "frequencyHz": 112,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "furnace-wedge",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "mossmend": {
    "id": "mossmend",
    "name": "Mossmend",
    "registry": "SKILLS",
    "affinity": "verdant",
    "kind": "heal",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 115,
      "impactMs": 285,
      "recoveryStartMs": 345,
      "endMs": 580
    },
    "visual": {
      "primitive": "moss-stitches",
      "count": 6,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "leaf-mend",
      "frequencyHz": 356,
      "durationMs": 195,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "moss-stitches",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "lumen": {
    "id": "lumen",
    "name": "Lumen",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "heal",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 130,
      "impactMs": 310,
      "recoveryStartMs": 370,
      "endMs": 615
    },
    "visual": {
      "primitive": "lumen-rings",
      "count": 5,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "soft-chime",
      "frequencyHz": 523,
      "durationMs": 201,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "lumen-rings",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "lickwounds": {
    "id": "lickwounds",
    "name": "Lick Wounds",
    "registry": "SKILLS",
    "affinity": "neutral",
    "kind": "heal",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 80,
      "impactMs": 210,
      "recoveryStartMs": 270,
      "endMs": 460
    },
    "visual": {
      "primitive": "mend-drops",
      "count": 2,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "soft-rustle",
      "frequencyHz": 282,
      "durationMs": 165,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "mend-drops",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "drowse": {
    "id": "drowse",
    "name": "Drowse",
    "registry": "SKILLS",
    "affinity": "umbra",
    "kind": "hex",
    "family": "hex",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 155,
      "impactMs": 305,
      "recoveryStartMs": 365,
      "endMs": 585
    },
    "visual": {
      "primitive": "lids",
      "count": 2,
      "travel": "glyph",
      "ease": "ease-out",
      "amplitudeCorridor": 0.05,
      "miss": "fade early",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "drowse-pulse",
      "frequencyHz": 111,
      "durationMs": 185,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "lids",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "scorch": {
    "id": "scorch",
    "name": "Scorch",
    "registry": "SKILLS",
    "affinity": "ember",
    "kind": "hex",
    "family": "tether",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 120,
      "impactMs": 274,
      "recoveryStartMs": 334,
      "endMs": 565
    },
    "visual": {
      "primitive": "ember-coil",
      "count": 6,
      "travel": "link",
      "ease": "curved",
      "amplitudeCorridor": 0.05,
      "miss": "end to side",
      "recoilCorridor": 0.018,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "smoulder",
      "frequencyHz": 240,
      "durationMs": 192,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "ember-coil",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "soak": {
    "id": "soak",
    "name": "Soak",
    "registry": "SKILLS",
    "affinity": "tide",
    "kind": "hex",
    "family": "hex",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 135,
      "impactMs": 283,
      "recoveryStartMs": 343,
      "endMs": 545
    },
    "visual": {
      "primitive": "soak-puddle",
      "count": 4,
      "travel": "glyph",
      "ease": "ease-out",
      "amplitudeCorridor": 0.05,
      "miss": "fade early",
      "recoilCorridor": 0.016,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "water-drops",
      "frequencyHz": 290,
      "durationMs": 173,
      "gain": 0.09,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "soak-puddle",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "wardveil": {
    "id": "wardveil",
    "name": "Wardveil",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "ward",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 150,
      "impactMs": 330,
      "recoveryStartMs": 390,
      "endMs": 645
    },
    "visual": {
      "primitive": "ward-curtains",
      "count": 4,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "veil-bell",
      "frequencyHz": 478,
      "durationMs": 208,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "ward-curtains",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "shutterglow": {
    "id": "shutterglow",
    "name": "Shutterglow",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "ward",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 130,
      "impactMs": 277,
      "recoveryStartMs": 337,
      "endMs": 566
    },
    "visual": {
      "primitive": "lantern-shutters",
      "count": 3,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "shutter-clasp",
      "frequencyHz": 294,
      "durationMs": 191,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "lantern-shutters",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "lockwake": {
    "id": "lockwake",
    "name": "Lockwake",
    "registry": "SKILLS",
    "affinity": "tide",
    "kind": "spell",
    "family": "ground",
    "anchors": {
      "origin": "actor.feet",
      "target": "target.feet",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 155,
      "impactMs": 337,
      "recoveryStartMs": 397,
      "endMs": 675
    },
    "visual": {
      "primitive": "split-wake",
      "count": 8,
      "travel": "ground",
      "ease": "staggered",
      "amplitudeCorridor": 0.05,
      "miss": "end short",
      "recoilCorridor": 0.033,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "lock-surge",
      "frequencyHz": 158,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "split-wake",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "wake_dust": {
    "id": "wake_dust",
    "name": "Wake Dust",
    "registry": "SKILLS",
    "affinity": "spirit",
    "kind": "hex",
    "family": "hex",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 130,
      "impactMs": 285,
      "recoveryStartMs": 345,
      "endMs": 553
    },
    "visual": {
      "primitive": "wake-motes",
      "count": 8,
      "travel": "glyph",
      "ease": "ease-out",
      "amplitudeCorridor": 0.05,
      "miss": "fade early",
      "recoilCorridor": 0.019,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "moth-dust",
      "frequencyHz": 183,
      "durationMs": 177,
      "gain": 0.09,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "wake-motes",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "bellflight": {
    "id": "bellflight",
    "name": "Bellflight",
    "registry": "SKILLS",
    "affinity": "gale",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 150,
      "impactMs": 320,
      "recoveryStartMs": 380,
      "endMs": 627
    },
    "visual": {
      "primitive": "bell-rings",
      "count": 4,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.025,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "wing-bell",
      "frequencyHz": 417,
      "durationMs": 203,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "bell-rings",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "bless": {
    "id": "bless",
    "name": "Bless",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "ward",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 145,
      "impactMs": 290,
      "recoveryStartMs": 350,
      "endMs": 590
    },
    "visual": {
      "primitive": "road-rune",
      "count": 3,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "bless-tone",
      "frequencyHz": 466,
      "durationMs": 198,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "road-rune",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "howl": {
    "id": "howl",
    "name": "Howl",
    "registry": "SKILLS",
    "affinity": "gale",
    "kind": "hex",
    "family": "hex",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 100,
      "impactMs": 265,
      "recoveryStartMs": 325,
      "endMs": 490
    },
    "visual": {
      "primitive": "howl-arcs",
      "count": 3,
      "travel": "glyph",
      "ease": "ease-out",
      "amplitudeCorridor": 0.05,
      "miss": "fade early",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "animal-howl",
      "frequencyHz": 116,
      "durationMs": 149,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "howl-arcs",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "fenwork": {
    "id": "fenwork",
    "name": "Fenwork",
    "registry": "SKILLS",
    "affinity": "arcane",
    "kind": "spell",
    "family": "tether",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 170,
      "impactMs": 353,
      "recoveryStartMs": 413,
      "endMs": 695
    },
    "visual": {
      "primitive": "fen-chain",
      "count": 7,
      "travel": "link",
      "ease": "curved",
      "amplitudeCorridor": 0.05,
      "miss": "end to side",
      "recoilCorridor": 0.027,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "fen-rattle",
      "frequencyHz": 185,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "fen-chain",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "sunlance": {
    "id": "sunlance",
    "name": "Sunlance",
    "registry": "SKILLS",
    "affinity": "light",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 175,
      "impactMs": 340,
      "recoveryStartMs": 400,
      "endMs": 660
    },
    "visual": {
      "primitive": "antler-lance",
      "count": 4,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.039,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "lance-hiss",
      "frequencyHz": 581,
      "durationMs": 211,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "antler-lance",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "brace": {
    "id": "brace",
    "name": "Brace",
    "registry": "SKILLS",
    "affinity": "neutral",
    "kind": "ward",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 65,
      "impactMs": 142,
      "recoveryStartMs": 202,
      "endMs": 365
    },
    "visual": {
      "primitive": "brace-bar",
      "count": 2,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "guard-tap",
      "frequencyHz": 155,
      "durationMs": 147,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "brace-bar",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "flickerspark": {
    "id": "flickerspark",
    "name": "Flickerspark",
    "registry": "SKILLS",
    "affinity": "lightning",
    "kind": "spell",
    "family": "vertical",
    "anchors": {
      "origin": "target.top",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 145,
      "impactMs": 288,
      "recoveryStartMs": 348,
      "endMs": 600
    },
    "visual": {
      "primitive": "lightning-fork",
      "count": 2,
      "travel": "descent",
      "ease": "ease-in",
      "amplitudeCorridor": 0.05,
      "miss": "land beside",
      "recoilCorridor": 0.035,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "static-crack",
      "frequencyHz": 686,
      "durationMs": 206,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "lightning-fork",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "stormprong": {
    "id": "stormprong",
    "name": "Stormprong",
    "registry": "SKILLS",
    "affinity": "lightning",
    "kind": "spell",
    "family": "vertical",
    "anchors": {
      "origin": "target.top",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 145,
      "impactMs": 288,
      "recoveryStartMs": 348,
      "endMs": 600
    },
    "visual": {
      "primitive": "lightning-fork",
      "count": 5,
      "travel": "descent",
      "ease": "ease-in",
      "amplitudeCorridor": 0.05,
      "miss": "land beside",
      "recoilCorridor": 0.035,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "static-crack",
      "frequencyHz": 572,
      "durationMs": 206,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "lightning-fork",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "rime_needle": {
    "id": "rime_needle",
    "name": "Rime Needle",
    "registry": "SKILLS",
    "affinity": "ice",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 112,
      "impactMs": 260,
      "recoveryStartMs": 320,
      "endMs": 530
    },
    "visual": {
      "primitive": "ice-needle",
      "count": 5,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.025,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "ice-tick",
      "frequencyHz": 679,
      "durationMs": 178,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "ice-needle",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "mire_venom": {
    "id": "mire_venom",
    "name": "Mire Venom",
    "registry": "SKILLS",
    "affinity": "poison",
    "kind": "hex",
    "family": "hex",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 135,
      "impactMs": 300,
      "recoveryStartMs": 360,
      "endMs": 615
    },
    "visual": {
      "primitive": "toxin-globules",
      "count": 6,
      "travel": "glyph",
      "ease": "ease-out",
      "amplitudeCorridor": 0.05,
      "miss": "fade early",
      "recoilCorridor": 0.018,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "toxin-bubble",
      "frequencyHz": 183,
      "durationMs": 208,
      "gain": 0.09,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "toxin-globules",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "marrow_claim": {
    "id": "marrow_claim",
    "name": "Marrow Claim",
    "registry": "SKILLS",
    "affinity": "blood",
    "kind": "strike",
    "family": "tether",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 145,
      "impactMs": 285,
      "recoveryStartMs": 345,
      "endMs": 630
    },
    "visual": {
      "primitive": "marrow-threads",
      "count": 5,
      "travel": "link",
      "ease": "curved",
      "amplitudeCorridor": 0.05,
      "miss": "end to side",
      "recoilCorridor": 0.031,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "pulse-transfer",
      "frequencyHz": 141,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "marrow-threads",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "veilstep": {
    "id": "veilstep",
    "name": "Veilstep",
    "registry": "SKILLS",
    "affinity": "spirit",
    "kind": "ward",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 100,
      "impactMs": 220,
      "recoveryStartMs": 280,
      "endMs": 480
    },
    "visual": {
      "primitive": "spectral-outline",
      "count": 2,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "phase-sigh",
      "frequencyHz": 367,
      "durationMs": 172,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "spectral-outline",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "burial_chant": {
    "id": "burial_chant",
    "name": "Burial Chant",
    "registry": "SKILLS",
    "affinity": "umbra",
    "kind": "hex",
    "family": "hex",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 155,
      "impactMs": 320,
      "recoveryStartMs": 380,
      "endMs": 650
    },
    "visual": {
      "primitive": "burial-band",
      "count": 4,
      "travel": "glyph",
      "ease": "ease-out",
      "amplitudeCorridor": 0.05,
      "miss": "fade early",
      "recoilCorridor": 0.021,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "chant-low",
      "frequencyHz": 95,
      "durationMs": 218,
      "gain": 0.09,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "burial-band",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "rune_siphon": {
    "id": "rune_siphon",
    "name": "Rune Siphon",
    "registry": "SKILLS",
    "affinity": "arcane",
    "kind": "spell",
    "family": "tether",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 130,
      "impactMs": 305,
      "recoveryStartMs": 365,
      "endMs": 612
    },
    "visual": {
      "primitive": "siphon-square",
      "count": 6,
      "travel": "link",
      "ease": "curved",
      "amplitudeCorridor": 0.05,
      "miss": "end to side",
      "recoilCorridor": 0.026,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "folded-rune",
      "frequencyHz": 303,
      "durationMs": 203,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "siphon-square",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "hollow_arc": {
    "id": "hollow_arc",
    "name": "Hollow Arc",
    "registry": "SKILLS",
    "affinity": "void",
    "kind": "spell",
    "family": "projectile",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 160,
      "impactMs": 330,
      "recoveryStartMs": 390,
      "endMs": 675
    },
    "visual": {
      "primitive": "hollow-crescent",
      "count": 5,
      "travel": "flight",
      "ease": "quadratic",
      "amplitudeCorridor": 0.05,
      "miss": "veer outward",
      "recoilCorridor": 0.031,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "void-tear",
      "frequencyHz": 139,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "hollow-crescent",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "cairn-breath": {
    "id": "cairn-breath",
    "name": "Cairn Breath",
    "registry": "SKILLS",
    "affinity": "dragon",
    "kind": "spell",
    "family": "stream",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 238,
      "impactMs": 435,
      "recoveryStartMs": 495,
      "endMs": 865
    },
    "visual": {
      "primitive": "dragon-cone",
      "count": 12,
      "travel": "stream",
      "ease": "progressive",
      "amplitudeCorridor": 0.05,
      "miss": "taper above target",
      "recoilCorridor": 0.056,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "dragon-breath",
      "frequencyHz": 82,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "dragon-cone",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "star-decree": {
    "id": "star-decree",
    "name": "Star Decree",
    "registry": "SKILLS",
    "affinity": "celestial",
    "kind": "spell",
    "family": "vertical",
    "anchors": {
      "origin": "target.top",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 255,
      "impactMs": 435,
      "recoveryStartMs": 495,
      "endMs": 895
    },
    "visual": {
      "primitive": "falling-star",
      "count": 8,
      "travel": "descent",
      "ease": "ease-in",
      "amplitudeCorridor": 0.05,
      "miss": "land beside",
      "recoilCorridor": 0.054,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "astral-impact",
      "frequencyHz": 263,
      "durationMs": 220,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "falling-star",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "star_shelter": {
    "id": "star_shelter",
    "name": "Star Shelter",
    "registry": "SKILLS",
    "affinity": "celestial",
    "kind": "ward",
    "family": "aura",
    "anchors": {
      "origin": "actor.feet",
      "target": "actor.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 175,
      "impactMs": 330,
      "recoveryStartMs": 390,
      "endMs": 680
    },
    "visual": {
      "primitive": "star-canopy",
      "count": 3,
      "travel": "self",
      "ease": "symmetric",
      "amplitudeCorridor": 0,
      "miss": "no impact glyph",
      "recoilCorridor": 0,
      "recoilCapCssPx": 0
    },
    "sound": {
      "cue": "star-harp",
      "frequencyHz": 598,
      "durationMs": 220,
      "gain": 0.055,
      "launch": null,
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "star-canopy",
      "placement": "actor",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  },
  "strike": {
    "id": "strike",
    "name": "Strike",
    "registry": "generated",
    "affinity": "active-primary",
    "kind": "strike",
    "family": "contact",
    "anchors": {
      "origin": "actor.front",
      "target": "target.body",
      "mirrorBySide": true,
      "clip": "corridor",
      "feet": "alpha-registered"
    },
    "timing": {
      "announceMs": 0,
      "releaseMs": 85,
      "impactMs": 175,
      "recoveryStartMs": 235,
      "endMs": 390
    },
    "visual": {
      "primitive": "strike-arc",
      "count": 3,
      "travel": "contact",
      "ease": "snap",
      "amplitudeCorridor": 0.13,
      "miss": "short on miss",
      "recoilCorridor": 0.02,
      "recoilCapCssPx": 10
    },
    "sound": {
      "cue": "basic-strike",
      "frequencyHz": 260,
      "durationMs": 142,
      "gain": 0.09,
      "launch": "fx-windup-low",
      "hitPhase": "impact",
      "miss": "fx-whiff"
    },
    "reducedMotion": {
      "travel": false,
      "screenShake": false,
      "primitive": "strike-arc",
      "placement": "target",
      "visibleMs": 160,
      "missPrimitive": "hollow arc at edge"
    },
    "speed": {
      "fastScale": 0.45,
      "instant": "ordered receipts, no motion or combat sfx"
    }
  }
} as unknown as Readonly<Record<string, TechniqueAnimationProfile>>;

export const CONTEXT_ANIMATION_PROFILES: Readonly<Record<ContextProfileId, ContextAnimationProfile>> = {
  "entry": {
    "id": "entry",
    "family": "aperture",
    "identity": "ground actors; aperture opens",
    "impactMs": 200,
    "endMs": 340
  },
  "item": {
    "id": "item",
    "family": "aura",
    "identity": "active HP/MP/cleanse cue",
    "impactMs": 170,
    "endMs": 365
  },
  "bind": {
    "id": "bind",
    "family": "seal",
    "identity": "throw; one to three quiet rings; join or break",
    "impactMs": 760,
    "endMs": 900,
    "pulseTimesMs": [
      290,
      450,
      610
    ]
  },
  "flee": {
    "id": "flee",
    "family": "exit",
    "identity": "clear path or brush fork",
    "impactMs": 200,
    "endMs": 390
  },
  "switch-out": {
    "id": "switch-out",
    "family": "exit",
    "identity": "old UID fades",
    "impactMs": 90,
    "endMs": 180
  },
  "switch-in": {
    "id": "switch-in",
    "family": "entry",
    "identity": "new UID appears",
    "impactMs": 100,
    "endMs": 220
  },
  "condition-tick": {
    "id": "condition-tick",
    "family": "condition",
    "identity": "actual HP/MP/duration or expiry",
    "impactMs": 90,
    "endMs": 215
  },
  "interrupt": {
    "id": "interrupt",
    "family": "condition",
    "identity": "frost lattice or daze dots",
    "impactMs": 105,
    "endMs": 260
  },
  "knockout": {
    "id": "knockout",
    "family": "faint",
    "identity": "old UID fades out",
    "impactMs": 110,
    "endMs": 405
  },
  "outcome": {
    "id": "outcome",
    "family": "receipt",
    "identity": "terminal headline",
    "impactMs": 100,
    "endMs": 180
  },
  "evolution-handoff": {
    "id": "evolution-handoff",
    "family": "receipt",
    "identity": "separate world evolution dialog",
    "impactMs": 0,
    "endMs": 0
  },
  "idle": {
    "id": "idle",
    "family": "still",
    "identity": "grounded breath or static",
    "impactMs": 0,
    "endMs": 0
  }
} as unknown as Readonly<Record<ContextProfileId, ContextAnimationProfile>>;

export function resolveAnimationProfile(profileId: string):
  | { readonly kind: 'technique'; readonly profile: TechniqueAnimationProfile }
  | { readonly kind: 'context'; readonly profile: ContextAnimationProfile }
  | null {
  if (Object.hasOwn(TECHNIQUE_ANIMATION_PROFILES, profileId)) {
    return { kind: 'technique', profile: TECHNIQUE_ANIMATION_PROFILES[profileId]! };
  }
  if (Object.hasOwn(CONTEXT_ANIMATION_PROFILES, profileId)) {
    return { kind: 'context', profile: CONTEXT_ANIMATION_PROFILES[profileId as ContextProfileId] };
  }
  return null;
}
