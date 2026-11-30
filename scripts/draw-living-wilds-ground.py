"""Draw Crownpool and Briar Road at 16 original art pixels per map tile.

Only movement and encounter masks come from the game. All pigments and marks
are defined here. The recipe opens no source images.
"""

from argparse import ArgumentParser
from io import BytesIO
from json import loads
from math import hypot, sin
from pathlib import Path
from random import Random
from subprocess import check_output

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
TILE = 16
MAPS = ("crownpool", "briar_road")


def world_masks():
    return loads(check_output(["node", "--input-type=module", "-e", """
        import { MAPS } from "./src/game/maps/registry.ts";
        import { encounterAt } from "./src/game/world/encounters.ts";
        const maps = [MAPS.crownpool, MAPS.briar_road];
        console.log(JSON.stringify(maps.map(map => ({
            ground: map.ground,
            encounters: map.ground.map((row, y) => Array.from(row, (_, x) => {
                const def = encounterAt(map, x, y);
                return !!def?.rate && def.encounters.length > 0;
            })),
        }))));
    """], cwd=ROOT, text=True))


def pigments(*values):
    return tuple(bytes.fromhex(value) for value in values)


CROWN_GRASS = pigments("3a5040", "435b44", "4d6446", "586e4b", "637950", "72835a")
BRIAR_GRASS = pigments("313f31", "3b4d36", "45563a", "4e603e", "596b45", "69764e")
PEAT = pigments("4b5040", "575343", "665c49", "71634b", "7b6b4f", "877354")
DIRT = pigments("695640", "755d44", "81684c", "907352", "9a7b59", "a78962")
WATER = pigments("254659", "2d5463", "346271", "417784", "568d92", "73a6a1")
SILT = pigments("516c58", "5e765d", "687e61", "728261", "7c8a64", "88956d")


def sample_color(palette, value, grain):
    index = min(len(palette) - 1, max(0, int(value + grain)))
    return tuple(palette[index])


def dapple(x, y):
    return (sin((x + y * .32) * .075) + sin((y - x * .23) * .084)
            + sin((x + y) * .045) * .73 + sin(x * .19 + y * .12) * .32)


def distance_to_segment(x, y, start, end):
    ax, ay = start
    bx, by = end
    dx, dy = bx - ax, by - ay
    progress = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return hypot(x - (ax + progress * dx), y - (ay + progress * dy))


def route_segments(points):
    points = [(x * TILE, y * TILE) for x, y in points]
    return tuple(zip(points, points[1:]))


def route_distance(x, y, sections):
    return min(distance_to_segment(x, y, a, b) for a, b in sections)


BRIAR_TRAIL = route_segments([
    (10.4, -1), (10.45, 1.6), (10.0, 3.2), (10.25, 4.9), (10.95, 6.4),
    (11.15, 8.0), (11.0, 9.4), (10.8, 10.4), (10.55, 11.65), (10.1, 13.1),
    (10.5, 14.6), (11.3, 15.8), (11.42, 17.7), (11.0, 19.1), (10.2, 20.5),
    (10.25, 22.1), (10.85, 23.7), (11.0, 25.1), (10.72, 28.5),
])
CART_TRACK = route_segments([(10.8, 10.3), (13.0, 10.38), (15.45, 10.31), (17.0, 10.66), (18.2, 11.05), (20.5, 10.77)])
CROWN_TRAIL = route_segments([(0, 9.48), (2.2, 9.35), (4.8, 10.0), (7.7, 9.8), (9.65, 9.4), (11.4, 8.1), (13.85, 7.55)])


def shoreline(ground, x, y):
    """Vary the contour by a few pixels while protecting every tile center."""
    tx, ty = x // TILE, y // TILE
    water = ground[ty][tx] == "w"
    distances = [TILE]
    for ny in range(max(0, ty - 1), min(len(ground), ty + 2)):
        for nx in range(max(0, tx - 1), min(len(ground[ny]), tx + 2)):
            if (ground[ny][nx] == "w") == water:
                continue
            left, top = nx * TILE, ny * TILE
            horizontal = max(left - x, 0, x + 1 - (left + TILE))
            vertical = max(top - y, 0, y + 1 - (top + TILE))
            distances.append(hypot(horizontal, vertical))
    signed_distance = min(distances) * (1 if water else -1)
    if abs(signed_distance) >= TILE:
        return signed_distance
    wave = 2.1 * sin(x * .105 + y * .08) + 1.7 * sin(x * .23 - y * .16)
    return signed_distance + wave


def ground_color(ground, x, y, crown, grain):
    tone = dapple(x, y)
    if crown:
        water = shoreline(ground, x, y)
        if water > 0:
            reflection = 1.1 + 1.15 * sin(x * .06 + y * .095) + .56 * sin(y * .47)
            shallow = 5.55 - water * .42
            return sample_color(WATER, max(reflection, shallow), grain * .48)
        if water > -5:
            return sample_color(SILT, 4.3 + tone * .65, grain)
        worn = route_distance(x, y, CROWN_TRAIL)
        if worn < 9 + tone * 1.4:
            return sample_color(PEAT, 3.4 + tone * .52 - worn * .10, grain)
        return sample_color(CROWN_GRASS, 3.0 + tone * .71, grain)
    edge = route_distance(x, y, BRIAR_TRAIL) - 16
    branch = route_distance(x, y, CART_TRACK) - 10.3
    trail = min(edge, branch) + 2.3 * tone
    if trail < -1:
        return sample_color(DIRT, 3.2 + tone * .6 - 1.15 * sin(x * .077 + y * .057) - max(0, trail + 7) * .11, grain)
    if trail < 2:
        return sample_color(PEAT, 3.0 + tone * .58, grain)
    return sample_color(BRIAR_GRASS, 2.9 + tone * .77, grain)


def tuft(pen, x, y, size, palette, lean):
    shade, body, tip = palette
    pen.line((x - size, y + 1, x + size, y + 1), fill=shade)
    pen.line((x, y, x - size, y - size), fill=body)
    pen.line((x, y, x + size + lean, y - size - 1), fill=body)
    pen.line((x, y - 1, x + lean, y - size - 2), fill=tip)


def pebble(pen, x, y, width, height, moss=False):
    shadow, base, light = "#344439", "#656b56", "#94927a"
    pen.polygon([(x, y), (x + width - 2, y - 1), (x + width + 1, y + height - 2),
                 (x + width - 1, y + height), (x + 1, y + height), (x - 1, y + height - 2)], fill=shadow)
    pen.polygon([(x, y), (x + width - 2, y - 1), (x + width, y + height - 3),
                 (x + width - 2, y + height - 2), (x, y + height - 1)], fill=base)
    pen.line((x + 1, y, x + width - 3, y - 1), fill=light)
    if moss:
        pen.line((x + 2, y + 1, x + width - 3, y), fill="#7c8d58")


def fern(pen, x, y, lean, size=7):
    pen.line((x - 3, y + 1, x + 3, y + 1), fill="#364738", width=2)
    for stem in (-1, 0, 1):
        ex = x + stem * size + lean
        ey = y - size + abs(stem) * 3
        pen.line((x, y, ex, ey), fill="#829455")
        for step in range(2, size - 1, 2):
            amount = step / size
            fx, fy = round(x + (ex - x) * amount), round(y + (ey - y) * amount)
            pen.line((fx - 1, fy - 2, fx, fy), fill="#698452")
            pen.line((fx, fy, fx + 2, fy + 1), fill="#9aa966")


def texture(img, ground, encounters, rng, crown):
    pen = ImageDraw.Draw(img)
    grass_palette = ("#3d573c", "#677c48", "#82945a") if crown else ("#344937", "#66814c", "#839758")
    for y, row in enumerate(ground):
        for x, surface in enumerate(row):
            tx, ty = x * TILE, y * TILE
            if surface == "w":
                for _ in range(rng.randrange(1, 4)):
                    px, py = tx + rng.randrange(1, 13), ty + rng.randrange(1, 15)
                    edge = shoreline(ground, px, py)
                    if edge > 3:
                        length = rng.randrange(2, 6)
                        pen.line((px, py, px + length, py), fill="#52838a" if edge < 7 else "#3c6b7d")
                continue
            # Local encounter cues are irregular tufts rather than tile stamps.
            if encounters[y][x]:
                for _ in range(1 + rng.randrange(3)):
                    px, py = tx + rng.randrange(4, 12), ty + rng.randrange(5, 14)
                    if not crown or shoreline(ground, px, py) < -2:
                        tuft(pen, px, py, rng.randrange(2, 5), grass_palette, rng.choice((-1, 1)))
            flecks = 2 + int(max(0, dapple(tx, ty)) * 3)
            for _ in range(flecks):
                px, py = tx + rng.randrange(TILE), ty + rng.randrange(TILE)
                if crown and shoreline(ground, px, py) > 0:
                    continue
                shade = img.getpixel((px, py))
                lifted = tuple(min(255, value + rng.choice((-8, -4, 5, 9))) for value in shade)
                pen.line((px, py, min(img.width - 1, px + rng.randrange(1, 3)), py), fill=lifted)


def crown_landmarks(img):
    pen = ImageDraw.Draw(img)
    # Weathered votive slabs in front of the existing shrine and basin. The
    # slabs, bank stones and reeds all stay on the ground layer.
    for x, y, w, h in [(211, 108, 9, 5), (227, 113, 12, 6), (213, 121, 11, 5),
                        (225, 129, 10, 5), (224, 142, 15, 6), (235, 149, 11, 5),
                        (246, 154, 12, 6), (241, 180, 13, 6), (254, 177, 9, 4),
                        (117, 119, 13, 6), (104, 119, 7, 4), (151, 107, 8, 5),
                        (37, 66, 11, 5), (60, 74, 10, 5), (239, 66, 8, 4)]:
        pebble(pen, x, y, w, h, moss=True)
    # Sedge grows beside the last slab on the encounter tile returned to
    # by the Meridian stairs.
    tuft(pen, 249, 189, 4, ("#3d573c", "#677c48", "#82945a"), 1)
    palette = ("#435a41", "#718454", "#a1ab6d")
    for x, y, size in [(48, 64, 5), (41, 70, 6), (109, 114, 6), (136, 119, 6), (146, 113, 5),
                       (160, 106, 4), (236, 67, 5), (257, 64, 5), (265, 68, 4), (174, 33, 5),
                       (183, 39, 4), (191, 35, 5), (61, 42, 6), (67, 47, 4)]:
        tuft(pen, x, y, size, palette, 1)
        pen.line((x + 1, y - 4, x + 2, y - 8), fill="#8b9467")
        pen.line((x + 2, y - 9, x + 2, y - 7), fill="#b29869")
    for x, y in [(52, 43), (54, 51), (137, 100), (143, 94), (238, 53), (246, 59)]:
        pen.polygon([(x - 4, y), (x - 2, y - 2), (x + 1, y - 2), (x, y),
                     (x + 3, y + 1), (x + 1, y + 2), (x - 3, y + 2)], fill="#547b5c")
        pen.line((x - 2, y - 2, x + 1, y - 2), fill="#81a473")
    for x, y in [(143, 93), (245, 58)]:
        pen.point((x, y), fill="#d0ac86")
        pen.point((x + 1, y - 1), fill="#e7c2a5")
    # The southwest bank rises into dry exposed shelf stone. Smaller ferns
    # leave its tile centers uncluttered for the existing safe route.
    pen.polygon([(43, 247), (50, 240), (61, 239), (72, 234), (85, 240),
                 (88, 248), (80, 255), (65, 258), (52, 255)], fill="#596144")
    for x, y, w, h in [(48, 247, 8, 4), (58, 243, 9, 5), (63, 254, 10, 4),
                        (75, 241, 11, 5), (82, 249, 7, 4)]:
        pebble(pen, x, y, w, h, moss=True)
    for x, y, lean, size in [(34, 237, -1, 8), (40, 252, 1, 6),
                             (86, 257, 1, 7), (102, 264, 0, 9),
                             (269, 222, 1, 10), (278, 234, -1, 8),
                             (296, 244, 2, 10), (286, 254, -1, 8)]:
        fern(pen, x, y, lean, size)


def briar_landmarks(img):
    pen = ImageDraw.Draw(img)
    # Burnished wheel marks point to the wreck around the Mirefen turn.
    for offset in (0, 8):
        for start, end in [((191, 164), (216, 165)), ((220, 165), (244, 164)),
                           ((249, 164), (270, 168)), ((273, 169), (286, 173)), ((291, 173), (305, 172))]:
            pen.line((start[0], start[1] + offset, end[0], end[1] + offset), fill="#79644a", width=2)
            pen.line((start[0], start[1] + offset + 2, end[0], end[1] + offset + 2), fill="#a68057")
    for x, y, width, height in [(77, 147, 9, 5), (88, 145, 11, 6), (98, 135, 8, 5),
                                (81, 132, 7, 4), (136, 320, 8, 4), (129, 316, 6, 4),
                                (118, 324, 9, 5), (113, 219, 7, 4), (125, 216, 7, 4)]:
        pebble(pen, x, y, width, height, moss=True)
    # A rain seep and exposed cedar roots follow existing walkable shoulders.
    for x, y in [(118, 305), (124, 310), (132, 308), (137, 316), (145, 310)]:
        pen.polygon([(x - 5, y + 1), (x - 2, y - 2), (x + 4, y - 2), (x + 7, y),
                     (x + 4, y + 3), (x - 3, y + 2)], fill="#40594b")
        pen.line((x - 1, y, x + 4, y), fill="#6d8780")
    for points in [
        [(250, 327), (241, 329), (235, 333), (219, 340), (213, 347)],
        [(242, 330), (242, 335), (232, 344), (230, 349)],
        [(234, 334), (229, 333), (220, 336), (209, 337)],
        [(247, 332), (249, 338), (240, 345), (236, 353)],
    ]:
        pen.line([(x + 1, y + 1) for x, y in points], fill="#384234", width=4)
        pen.line(points, fill="#786348", width=2)
        pen.line([(x, y - 1) for x, y in points], fill="#8f7653")
    for x, y in [(231, 337), (229, 342), (222, 344)]:
        pen.line((x, y, x + 2, y - 1), fill="#a39985")
    for x, y, lean, size in [(142, 76, -1, 8), (147, 85, 2, 7), (205, 90, 1, 8), (213, 101, -2, 9),
                             (129, 134, -1, 9), (119, 142, 1, 7), (206, 146, 1, 7),
                             (135, 200, -1, 10), (125, 205, -2, 8), (205, 227, 1, 7),
                             (208, 239, 0, 9), (198, 267, 1, 8), (207, 279, -2, 7),
                             (134, 296, -2, 8), (126, 302, 1, 7), (217, 327, -1, 7),
                             (250, 346, 1, 10), (216, 353, 1, 8), (145, 388, -1, 7), (133, 399, -2, 10)]:
        fern(pen, x, y, lean, size)


def paint(record, crown):
    ground = record["ground"]
    width, height = TILE * len(ground[0]), TILE * len(ground)
    rng = Random(10841 if crown else 77131)
    img = Image.new("RGB", (width, height))
    img.putdata([ground_color(ground, x, y, crown, rng.uniform(-0.20, 0.20))
                 for y in range(height) for x in range(width)])
    texture(img, ground, record["encounters"], rng, crown)
    (crown_landmarks if crown else briar_landmarks)(img)
    encoded = BytesIO()
    img.quantize(colors=192, dither=Image.Dither.NONE).save(encoded, "PNG", optimize=True)
    return encoded.getvalue()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare the committed PNGs against a fresh draw.")
    args = parser.parse_args()
    for name, record in zip(MAPS, world_masks()):
        file = ROOT / "public" / "game" / "props" / f"living-wilds-{name.replace('_', '-')}.png"
        data = paint(record, name == "crownpool")
        if args.check:
            if file.read_bytes() != data:
                raise SystemExit(f"{file.name} differs from a fresh draw")
        else:
            file.write_bytes(data)
        print(f"{file.name} {len(data):,} bytes")


if __name__ == "__main__":
    main()
