"""Draw Reliquary's original pixel crests at their native interface scale."""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TILE = 12

# Each 10 × 10 drawing has a clear pixel on every side of the 12 × 12 tile.
# Dark accents (d), body pigment (m), and highlights (h) define each symbol.
CRESTS = (
    ("#813c33", "#e88055", "#ffda9b", (  # Fire
        ".....h....", ".....hm...", "....hm....", "....mm.m..", "..m.mhmm..",
        "..mmhhmm..", ".mmhhmmmd.", ".mmhhhmmd.", "..mmhmmd..", "...ddd....",
    )),
    ("#39617f", "#68b9da", "#c4ebff", (  # Water
        "....m.....", "....mm....", "...mhm....", "...mhmm...", "..mhhmmd..",
        ".mhhmmmmd.", ".mhhmmmmd.", ".mmmmmmd..", "..mmmdd...", "...ddd....",
    )),
    ("#4a6442", "#8cb55c", "#d8e5a4", (  # Grass
        ".......mmm", ".....mmhmd", "...mmhhmmd", "..mmhmmmmd", "..mhmmmmd.",
        ".mhhmmdd..", ".mhddd....", ".md.......", "mm........", "d.........",
    )),
    ("#63534c", "#ae927b", "#e5cba0", (  # Earth
        "....hh....", "...hmmd...", "...hmmd...", "..hmmmd...", "..hmmmdd..",
        ".hmmdmmdd.", ".hmddmmdd.", "hmmdmmdddd", "mmmmmmdddd", "dddddddddd",
    )),
    ("#4b756e", "#94c4b3", "#deefe1", (  # Wind
        "......mm..", ".....hmm..", "......hmd.", "..hhhhmmd.", ".mdddddd..",
        "........m.", ".mmhhhhhmd", "..dddddmd.", "......md..", ".....md...",
    )),
    ("#9b682d", "#efbd53", "#fff0a8", (  # Lightning
        ".....hhhh.", "....hhmm..", "...hhmm...", "..hhmm....", ".hhhhmmmm.",
        "....hhmm..", "...hhmm...", "...hmm....", "..hmm.....", ".mm.......",
    )),
    ("#548099", "#9ed7ec", "#e3fbff", (  # Ice
        "..m....m..", "...mhhm...", ".m..hh..m.", "..m.hh.m..", "hmmhhhhmmh",
        "hmmhhhhmmh", "..m.hh.m..", ".m..hh..m.", "...mhhm...", "..m....m..",
    )),
    ("#756854", "#bdae91", "#eedec2", (  # Neutral
        "...mh.hd..", ".m.mh.hd.d", ".mh.....md", "..d.....d.", "..........",
        "...mmmm...", "..mhhmmd..", ".mhmmmmd..", ".mmmmmmmd.", "..dddddd..",
    )),
    ("#676b75", "#a2adb2", "#eff1e5", (  # Metal
        ".......hhh", "......hhmd", ".....hhmd.", "....hhmd..", "...hhmd...",
        ".m.hhmd...", "..mmmd....", "..mmmd....", ".md..d....", "md........",
    )),
    ("#664177", "#af77bb", "#f1b8e3", (  # Poison
        "...mmmm...", "..mhmmmd..", "..mhhhmd..", "..mdddmd..", "..mhmmmd..",
        "...mmm....", ".mm...mm..", "....m.....", "...mmm....", "..md.dm...",
    )),
    ("#883653", "#d96f8c", "#ffd0cb", (  # Blood
        "..hh..hh..", ".hmmhhmmd.", "hmmdmmmmmd", "hmmmdmmmmd", ".hmmmdmmd.",
        "..hmmmmdd.", "...hmmd...", "....md....", "....d.....", "..........",
    )),
    ("#ac7046", "#e9c580", "#fff4c4", (  # Light
        "....mm....", "....mm....", ".m......m.", "...hmmh...", "...hmmh...",
        "mm.hmmh.mm", "...hmmh...", ".m......m.", "....mm....", "....mm....",
    )),
    ("#685272", "#b7a0c9", "#f4dffe", (  # Dark
        "....mm....", "...hm.....", "..hm......", "..hm......", ".hmmd.....",
        ".hmmd.....", ".hmmmd...m", "..hhmmmmd.", "...mmmmdd.", "....ddd...",
    )),
    ("#4c7e72", "#8cd2b9", "#d9fff0", (  # Spirit
        "....mm....", "...hhmm...", "..hhhhhmd.", "..hhddhmd.", "..hhhhhmd.",
        "..mmmhmmd.", "..mhmhmmd.", "..mm.md.d.", ".md..d....", "md........",
    )),
    ("#775397", "#bd90d6", "#f5d6ff", (  # Arcane
        "....h.....", "...hhm....", "..hhmdm...", ".hhmdmdm..", "hhmdhdmdm.",
        ".mdmdmdm..", "..mdhdm...", "...mdm....", "....d.....", "....m.....",
    )),
    ("#615294", "#9893d5", "#ddd7ff", (  # Void
        "...hmm....", "..hmddmd..", ".hm...dmd.", ".hm....md.", "hm..m...md",
        "hm...m..md", ".hm....md.", ".hmd...md.", "..hmmmdm..", "...ddd....",
    )),
    ("#8c5438", "#d19569", "#f5d3a3", (  # Dragon
        "......h...", "..hh.hh...", "...hhmm...", "..hmmmdm..", ".hmmhddmd.",
        "hmmmmmmdd.", ".ddmmd....", "...hmmd...", "....hmmd..", ".....ddd..",
    )),
    ("#876794", "#c9ace3", "#fff0d4", (  # Celestial
        "....hm....", "....hm....", "....hm....", "...hmhm...", "hhhmmmhmhd",
        "dmmhdhmmmm", "...hmhm...", "....mh....", "....mh....", "....md....",
    )),
)


def draw_crests():
    sheet = Image.new("RGBA", (TILE * len(CRESTS), TILE))
    for index, (dark, mid, light, rows) in enumerate(CRESTS):
        colors = {"d": dark, "m": mid, "h": light}
        assert len(rows) == 10 and all(len(row) == 10 for row in rows)
        for y, row in enumerate(rows):
            for x, pixel in enumerate(row):
                if pixel != ".":
                    sheet.paste(colors[pixel], (index * TILE + x + 1, y + 1, index * TILE + x + 2, y + 2))
    return sheet


def main():
    output = ROOT / "public/game/ui/affinity-crests.png"
    draw_crests().save(output, optimize=True)


if __name__ == "__main__":
    main()
