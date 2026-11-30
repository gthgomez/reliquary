#!/usr/bin/env python3
"""Pack the reviewed Bramble raster masters. No character geometry is drawn here."""

from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance


ART = Path(__file__).resolve().parent
ROOT = ART.parents[1]
SOURCE = ART / "source"
SPRITES = ROOT / "public/game/sprites/npc"
PORTRAITS = ROOT / "public/game/portraits"
CELL = (48, 44)
PIVOT = (22, 42)
COLUMNS = 7
PORTRAIT_SIZE = (240, 312)

MODEL_CELLS = {
    "dance": (0, 0, 512, 512),
    "neutral": (512, 0, 1024, 512),
    "front": (1024, 0, 1536, 512),
    "left": (0, 512, 512, 1024),
    "rear": (512, 512, 997, 1024),
    "cheerful": (997, 512, 1536, 1024),
}
GESTURE_CELLS = {
    "step_left": (0, 0, 318, 512),
    "step_right": (318, 0, 617, 512),
    "kick": (617, 0, 923, 512),
    "clap": (923, 0, 1190, 512),
    "tap": (1190, 0, 1536, 512),
    "hop": (0, 512, 312, 1024),
    "laugh": (312, 512, 615, 1024),
    "tip": (615, 512, 919, 1024),
    "rest": (919, 512, 1230, 1024),
    "think": (1230, 512, 1536, 1024),
}
EXPRESSIONS = ("cheerful", "excited", "surprised", "thoughtful", "concerned", "heartfelt")


def keyed(image):
    """Discard the cyan matte and detached guide marks before resampling."""
    source = image.convert("RGB")
    width, height = source.size
    pixels = list(source.getdata())
    unvisited = bytearray(
        not (g >= 80 and b >= 65 and b > 1.18 * r and b > .76 * g)
        for r, g, b in pixels
    )
    largest = []
    for start, covered in enumerate(unvisited):
        if not covered:
            continue
        component = []
        queue = deque([start])
        unvisited[start] = 0
        while queue:
            point = queue.popleft()
            component.append(point)
            x, y = point % width, point // width
            for xx, yy in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                other = yy * width + xx
                if 0 <= xx < width and 0 <= yy < height and unvisited[other]:
                    unvisited[other] = 0
                    queue.append(other)
        if len(component) > len(largest):
            largest = component

    alpha = bytearray(len(pixels))
    for point in largest:
        alpha[point] = 255
    mask = Image.frombytes("L", source.size, bytes(alpha))
    bounds = mask.getbbox()
    if not bounds:
        raise ValueError("Empty Bramble master cell")

    # The approved palette is softer than the generation. Keep the original
    # shading hierarchy and warm the deepest ink across every master together.
    grade = ImageEnhance.Color(source.crop(bounds)).enhance(.87)
    corrected = [(max(25, r), max(16, g), max(11, b)) for r, g, b in grade.getdata()]
    grade.putdata(corrected)
    grade.putalpha(mask.crop(bounds))
    return grade


def plate(filename, cells):
    with Image.open(SOURCE / filename) as image:
        return {name: keyed(image.crop(box)) for name, box in cells.items()}


def crisp(image, size, resample=Image.Resampling.LANCZOS):
    resized = image.resize(size, resample)
    resized.putalpha(resized.getchannel("A").point(lambda value: 255 if value >= 132 else 0))
    return resized


def sprite(image, anchor, height=37, shift=0, lift=0, cell=CELL, pivot=PIVOT, resample=Image.Resampling.LANCZOS):
    center = pivot[0] + shift
    width = min(int((center - 1) / anchor), int((cell[0] - 1 - center) / (1 - anchor)),
                round(image.width * height / image.height * 1.12))
    position = (center - round(anchor * width), pivot[1] - height - lift)
    if not (0 < position[0] and 0 < position[1] and position[0] + width < cell[0]):
        raise ValueError(f"Bramble pose crosses its cell: {position} / {width} x {height}")
    canvas = Image.new("RGBA", cell)
    canvas.alpha_composite(crisp(image, (width, height), resample), position)
    return canvas


def portrait(image):
    width = min(PORTRAIT_SIZE[0] - 6, round(image.width * 0.55))
    height = round(image.height * width / image.width)
    canvas = Image.new("RGBA", PORTRAIT_SIZE)
    canvas.alpha_composite(crisp(image, (width, height)), ((PORTRAIT_SIZE[0] - width) // 2, PORTRAIT_SIZE[1] - height))
    return palette_image(canvas, 192)


def palette_image(image, colors):
    alpha = image.getchannel("A")
    clean = Image.new("RGB", image.size)
    clean.paste(image, mask=alpha)
    result = clean.quantize(colors=colors, dither=Image.Dither.NONE).convert("RGBA")
    result.putalpha(alpha)
    return result


def save_indexed(image, path):
    # Index the already quantized colors without changing visible pixels.
    # Separate entries preserve transparent and opaque pixels with matching RGB.
    colors = sorted(color for _, color in image.getcolors(256))
    palette = {color: index for index, color in enumerate(colors)}
    indices = bytes(palette[pixel] for pixel in image.getdata())
    indexed = Image.frombytes("P", image.size, indices)
    indexed.putpalette([channel for color in colors for channel in color[:3]])
    indexed.save(path, transparency=bytes(color[3] for color in colors), optimize=True)


def reference_sheet(master, frames, portraits, atlas):
    # Labels, alignment and palette swatches only. Raster source supplies every pose.
    sheet = Image.new("RGB", (1140, 820), "#17281f")
    draw = ImageDraw.Draw(sheet)
    title = "#f1dfb3"
    muted = "#c5d4a2"
    draw.text((24, 18), "BRAMBLE / CANONICAL CHARACTER MASTER", fill=title)
    draw.text((24, 42), "Reference-conditioned raster artwork  |  48 x 44 native world cells  |  240 x 312 dialogue canvases", fill=muted)
    for n, name in enumerate(("dance", "neutral", "front", "left", "rear")):
        x = 24 + n * 215
        pose = master[name].copy()
        pose.thumbnail((195, 204), Image.Resampling.NEAREST)
        sheet.paste(pose, (x + (195 - pose.width) // 2, 260 - pose.height), pose)
        draw.text((x, 271), {"dance": "Three-quarter dance", "neutral": "Neutral three-quarter", "front": "Front", "left": "Profile", "rear": "Rear"}[name], fill=muted)

    draw.text((24, 306), "RUNTIME KEYFRAMES AT 2×", fill=title)
    for n, (frame, label) in enumerate(zip((0, 15, 16, 17, 18, 19, 20, 23, 36, 42), ("Neutral", "Step", "Counterstep", "Tail tap", "Clap", "Quarter turn", "Rear", "Hop", "Celebrate", "Hat tip"))):
        x = 24 + n * 110
        view = frames[frame].resize((96, 88), Image.Resampling.NEAREST)
        sheet.paste(view, (x, 323), view)
        draw.text((x, 418), label, fill=muted)

    draw.text((24, 459), "DIALOGUE EXPRESSIONS", fill=title)
    for n, name in enumerate(EXPRESSIONS):
        x = 24 + n * 184
        view = portraits[name].resize((160, 208), Image.Resampling.NEAREST)
        sheet.paste(view, (x, 483), view)
        draw.text((x, 703), name.title(), fill=muted)

    silhouette = Image.new("RGBA", CELL, "#b8ca93")
    silhouette.putalpha(frames[24].getchannel("A"))
    sheet.paste(silhouette, (24, 744), silhouette)
    draw.text((85, 759), "Dancing outline", fill=muted)
    swatches = sorted(atlas.getcolors(atlas.width * atlas.height), reverse=True)
    palette = [rgba[:3] for _, rgba in swatches if rgba[3] == 255][:18]
    palette_sheet = Image.new("RGB", (416, 66), "#17281f")
    palette_draw = ImageDraw.Draw(palette_sheet)
    palette_draw.text((12, 7), "Bramble runtime palette", fill=title)
    for n, color in enumerate(palette):
        x = 12 + n * 22
        draw.rectangle((260 + x * 2, 750, 300 + x * 2, 785), fill=color)
        palette_draw.rectangle((x, 27, x + 19, 50), fill=color)
    palette_sheet.save(ART / "palette.png", optimize=True)
    sheet.save(ART / "bramble-reference-sheet.png", optimize=True)


def main():
    master = plate("master.png", MODEL_CELLS)
    gestures = plate("gestures.png", GESTURE_CELLS)
    xs = (0, 443, 887, 1330, 1774)
    ys = (0, 443, 887)
    walks = plate("walk.png", {
        f"{direction}_{leg}": (xs[x], ys[y], xs[x + 1], ys[y + 1])
        for y, directions in enumerate((("front", "rear"), ("left", "right")))
        for x, (direction, leg) in enumerate((direction, leg) for direction in directions for leg in ("a", "b"))
    })
    # The second profile drawing is the contact phase as the far leg passes.
    motion = plate("motion.png", {
        "left_b": (0, 0, 768, 470),
        "right_b": (768, 0, 1536, 470),
        "eyes_open": (0, 470, 768, 1024),
        "speak": (768, 470, 1536, 1024),
    })
    # Each source uses the torso/ground anchor, independent of the trailing tail.
    art = {**master, **gestures, **walks, **motion}
    anchors = {
        "dance": .40, "neutral": .35, "front": .50, "left": .32, "rear": .50,
        "step_left": .45, "step_right": .35, "kick": .48, "clap": .34, "tap": .36,
        "hop": .44, "laugh": .42, "tip": .35, "rest": .38, "think": .32,
        "front_a": .46, "front_b": .46, "rear_a": .50, "rear_b": .50,
        "left_a": .32, "left_b": .35, "right_a": .67, "right_b": .65,
        "eyes_open": .37, "speak": .43,
    }
    # Logical shifts key the stance and hop relative to a fixed collision tile.
    # Order matches the existing clip metadata and retains its event beats.
    sequence = [
        ("neutral", 37, 0, 0),
        ("front_a", 37, 0, 0), ("front_b", 37, 0, 0),
        ("rear_a", 37, 0, 0), ("rear_b", 37, 0, 0),
        ("left_a", 37, 0, 0), ("left_b", 37, 0, 0),
        ("right_a", 37, 0, 0), ("right_b", 37, 0, 0),
        ("dance", 37, 0, 0), ("eyes_open", 36, 0, 0), ("speak", 37, 0, 0), ("laugh", 37, 0, 0),
        ("rest", 34, 0, 0), ("think", 36, 0, 0),
        ("step_left", 37, -1, 0), ("step_right", 37, 1, 0), ("tap", 33, 1, 0), ("clap", 37, 0, 0),
        ("right_a", 37, 1, 0), ("rear", 37, 0, 0), ("left_a", 37, -1, 0), ("clap", 36, -1, 0),
        ("hop", 35, 0, 4), ("dance", 38, 0, 0),
        ("step_right", 37, 2, 0), ("kick", 37, -2, 0), ("tap", 34, 0, 0), ("clap", 37, -1, 0),
        ("left_b", 37, -1, 0), ("rear", 36, 0, 0), ("right_b", 37, 1, 0), ("clap", 36, 1, 0),
        ("laugh", 36, 0, 3), ("neutral", 37, 1, 0),
        ("tap", 32, 0, 0), ("hop", 35, 0, 5), ("laugh", 37, 0, 2), ("right_a", 36, 1, 1),
        ("dance", 37, 1, 1), ("dance", 38, -1, 0),
        ("eyes_open", 37, 0, 0), ("tip", 36, 0, 0), ("laugh", 36, 0, 2), ("rest", 33, 0, 0),
        ("think", 38, -1, 0), ("think", 37, 1, 0), ("eyes_open", 37, 1, 0), ("tip", 37, 0, 0),
    ]
    frames = [sprite(art[name], anchors[name], height, shift, lift) for name, height, shift, lift in sequence]
    atlas = Image.new("RGBA", (COLUMNS * CELL[0], ((len(frames) + COLUMNS - 1) // COLUMNS) * CELL[1]))
    for n, frame in enumerate(frames):
        atlas.alpha_composite(frame, (n % COLUMNS * CELL[0], n // COLUMNS * CELL[1]))
    atlas = palette_image(atlas, 96)
    save_indexed(atlas, SPRITES / "bramble-atlas.png")
    save_indexed(atlas.crop((0, 0, *CELL)), SPRITES / "bramble.png")

    portrait_cells = {
        name: (x0, row * 512, x1, (row + 1) * 512)
        for row in range(2)
        for col, (x0, x1) in enumerate(((0, 545), (545, 1000), (1000, 1536)))
        if (name := EXPRESSIONS[row * 3 + col]) not in ("cheerful", "surprised")
    }
    portrait_sources = plate("portraits.png", portrait_cells)
    portrait_sources["cheerful"] = master["cheerful"]
    with Image.open(SOURCE / "surprised.png") as surprised:
        portrait_sources["surprised"] = keyed(surprised)
    portraits = {name: portrait(pose) for name, pose in portrait_sources.items()}
    for name, pose in portraits.items():
        save_indexed(pose, PORTRAITS / f"bramble-{name}.png")
    reference_sheet(master, frames, portraits, atlas)


if __name__ == "__main__":
    main()
