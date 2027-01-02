"""The ordered Blender action catalog. Keep synchronized with duel-rig.ts."""
CLIPS = (
    "idle", "cast", "strike", "recoil", "defeat", "victory", "run", "bind",
    "landing", "challenge", "observe", "pant", "summon", "walk", "brake", "turn",
    "heavy", "special", "stagger", "recover", "reject", "accept", "alert", "step",
)

# Derive supporting movements from the same rig and grounded foot solver.
# Durations in the game are independent of the bake's 25 samples.
VARIANTS = {
    "observe": ("idle", .85, 1.2),
    "pant": ("idle", .64, 1.7),
    "summon": ("landing", .82, .76),
    "walk": ("run", .46, .74),
    "brake": ("landing", .58, 1.16),
    "turn": ("observe", .92, 1.1),
    "heavy": ("strike", 1.07, .90),
    "special": ("cast", 1.16, 1.1),
    "stagger": ("recoil", .66, .75),
    "recover": ("recoil", .54, 1.3),
    "alert": ("challenge", .49, 1.27),
    "step": ("walk", .73, 1.19),
}

def variant(name, t):
    strength = 1.0
    while name in VARIANTS:
        name, amplitude, tempo = VARIANTS[name]
        strength *= amplitude
        # Warp the middle while preserving both endpoints and monotonic time.
        t += (tempo - 1) * t * (1 - t)
    return name, t, strength
