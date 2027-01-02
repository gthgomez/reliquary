"""Paint the local Briar Road UV atlas (Python 3 with NumPy and Pillow).

Run from the game root before exporting road33.py:
    python tools/art-lab/duel/road33_paint.py
"""
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw

OUTPUT = Path("public/game/cinema/briar-surface.webp")
SIZE = 512


class Paint:
    def __init__(self, seed, size=SIZE):
        self.size = size
        self.rng = Random(seed)
        self.noise_rng = np.random.default_rng(seed)
        self.x, self.y = np.meshgrid(np.linspace(0, 1, size), np.linspace(0, 1, size))

    def noise(self, cols, rows):
        points = self.noise_rng.normal(0, .32, (rows, cols)).astype("float32")
        return np.asarray(Image.fromarray(points).resize((self.size, self.size), Image.Resampling.BICUBIC))

    def color(self, base, value, glaze=0):
        layers = (value + glaze, value + .43 * glaze, value - .62 * glaze)
        rgb = np.stack([base[i] + layers[i] for i in range(3)], axis=-1)
        return Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))

    def ground(self, lush):
        # Brush sizes range from broad ochre washes to small silt grains.
        wash = self.noise(5, 7) * 28
        grain = self.noise(86, 92) * 23 + self.noise(215, 248) * 13
        coat = wash + self.noise(13, 19) * 20 + self.noise(31, 57) * 16 + grain
        if lush:
            base = (92, 109, 42)
            coat += self.noise(8, 9) * 63
        else:
            base = (154, 105, 69)
            coat += self.noise(8, 16) * 44 + self.noise(23, 80) * 15
        image = self.color(base, coat, self.noise(12, 11) * (21 if lush else 15))
        layer = Image.new("RGBA", image.size)
        brush = ImageDraw.Draw(layer)
        palette = (
            ((215, 210, 104), (175, 183, 75), (47, 70, 37), (130, 160, 56), (224, 185, 94))
            if lush else
            ((218, 165, 109), (202, 144, 86), (81, 61, 47), (106, 75, 57), (236, 189, 127))
        )
        for i in range(17800 if lush else 17800):
            x, y = self.rng.randrange(self.size), self.rng.randrange(self.size)
            reach = self.rng.choices((1, 2, 3, 5, 7, 11), (32, 31, 22, 11, 4, 1))[0]
            width = self.rng.randint(1, 3)
            dx = reach if not lush else self.rng.uniform(-.7, 1.5) * reach
            dy = self.rng.uniform(-.32, .22) * reach if not lush else -reach
            pigment = (*self.rng.choice(palette), self.rng.randint(38, 154))
            brush.polygon(((x - width, y), (x + dx * .45, y + dy * .23 - width),
                           (x + dx, y + dy), (x + width, y + width)), fill=pigment)
        return Image.alpha_composite(image.convert("RGBA"), layer).convert("RGB")

    def oak(self):
        drift = self.noise(8, 6) * .021 + .012 * np.sin(self.y * 19)
        groove = (self.x + drift + .015 * np.sin(self.x * 29 + self.y * 13))
        grain = np.sin(groove * 230 + .68 * self.noise(22, 10))
        splits = np.maximum(grain, 0) ** 8
        ridges = np.maximum(np.sin(groove * 230 - .77), 0) ** 5
        value = ridges * 41 - splits * 68
        value += self.noise(50, 16) * 36 + self.noise(110, 25) * 29 + self.noise(155, 231) * 25
        value += self.noise(12, 9) * 25 + self.noise(6, 5) * 35
        ox = self.x - .385
        oy = (self.y - .63) * .58
        knot = np.hypot(ox, oy)
        grain = (np.sin(260 * knot + 31 * ox) * 19 - 25) * np.exp(-1300 * knot ** 2)
        moss = np.maximum(0, self.noise(11, 13) + self.noise(23, 29) * .60 + self.y * 1.19 - .80)
        bark = np.asarray(self.color((104, 81, 63), value + grain, self.noise(7, 11) * 19), dtype=float)
        moss_gain = np.clip(moss * 1.38, 0, .89)[..., None]
        moss_grain = value * .42 + self.noise(115, 109) * 32 + self.noise(28, 47) * 26
        green = np.array([119, 128, 55]) + moss_grain[..., None]
        image = Image.fromarray(np.uint8(np.clip(bark * (1 - moss_gain) + green * moss_gain, 0, 255)))
        layer = Image.new("RGBA", image.size)
        brush = ImageDraw.Draw(layer)
        for i in range(5700):
            x = self.rng.randrange(self.size)
            y = self.rng.randrange(self.size)
            length = self.rng.randint(1, 18)
            dye = self.rng.choice(((208, 167, 104), (57, 46, 36), (108, 82, 58)))
            if self.y[y, x] > .72 and moss[y, x] > .16:
                dye = self.rng.choice(((158, 163, 58), (73, 100, 39), (177, 173, 77)))
            brush.line((x, y, x + self.rng.randint(-2, 2), y + length),
                       fill=(*dye, self.rng.randint(28, 109)), width=self.rng.choice((1, 1, 2)))
        for _ in range(3900):
            x, y = self.rng.randrange(self.size), self.rng.randrange(self.size)
            if moss[y, x] > .2:
                pigment = self.rng.choice(((163, 169, 63), (142, 155, 73), (71, 90, 54), (197, 184, 96)))
                brush.line((x, y, x + self.rng.randrange(1, 5), y + self.rng.randrange(1, 4)),
                           fill=(*pigment, self.rng.randint(66, 161)), width=2)
        return Image.alpha_composite(image.convert("RGBA"), layer).convert("RGB")

    def stone(self, base, patina):
        wash = self.noise(5, 6) * 33 + self.noise(14, 11) * 33
        grit = self.noise(32, 45) * 27 + self.noise(78, 93) * 26 + self.noise(180, 176) * 19
        shearing = np.sin(self.y * 51 + self.x * 8 + self.noise(7, 20) * 3)
        moss = np.maximum(0, self.noise(8, 7) + self.noise(24, 22) * .60
                          + self.y * .40 + patina - .52)
        image = self.color(base, wash + grit - 12 * shearing ** 13 - moss * 27,
                           self.noise(8, 13) * 12 - moss * 35)
        layer = Image.new("RGBA", image.size)
        brush = ImageDraw.Draw(layer)
        for i in range(3700):
            x, y = (self.rng.randrange(self.size) for _ in range(2))
            width, height = self.rng.choice((1, 2, 4, 7)), self.rng.choice((1, 2, 2, 4))
            pigment = self.rng.choice(((228, 204, 158), (96, 92, 75), (236, 219, 187)))
            if moss[y, x] > self.rng.uniform(.16, .28):
                pigment = self.rng.choice(((132, 150, 67), (100, 116, 55), (185, 181, 100), (128, 132, 85)))
            brush.polygon(((x - width, y + height * .3), (x - 1, y - height),
                           (x + width, y - height * .38), (x + width * .21, y + height)),
                          fill=(*pigment, self.rng.randint(32, 122)))
        return Image.alpha_composite(image.convert("RGBA"), layer).convert("RGB")

    def canopy(self):
        wash = self.noise(8, 9) * 52 + self.noise(23, 37) * 44 + self.noise(113, 134) * 22
        image = self.color((61, 92, 41), wash, self.noise(15, 16) * 45)
        brush = ImageDraw.Draw(image, "RGBA")
        colors = ((194, 192, 81), (112, 146, 59), (60, 87, 53), (161, 170, 73), (216, 202, 109))
        for i in range(12700):
            x, y = self.rng.randrange(self.size), self.rng.randrange(self.size)
            dx = self.rng.uniform(-8, 9)
            dy = self.rng.uniform(-8, 8)
            brush.polygon(((x, y), (x + dx * .37 - dy * .37, y + dy * .37 + dx * .37),
                           (x + dx, y + dy), (x + dx * .48 + dy * .29, y + dy * .48 - dx * .29)),
                          fill=(*self.rng.choice(colors), self.rng.randint(31, 140)))
        return image

    def organ(self, form):
        # Neutral pigment lets the vertex paints choose species and season.
        x, y = self.x - .5, self.y
        paper = self.noise(27, 34) * 17 + self.noise(87, 132) * 14
        if form == "petal":
            veining = np.sin(x / (.17 + .78 * y) * 88)
            value = paper - 49 * (1 - y) ** 4 - 12 * veining ** 8 + 18 * y
        elif form == "leaf":
            vein = 13 * np.maximum(np.sin((y - abs(x) * .49) * 83), 0) ** 8
            value = paper + vein + 36 * np.exp(-6000 * x ** 2) - 36 * abs(x) - 23 * (1 - y)
        elif form == "lichen":
            value = self.noise(20, 19) * 53 + paper + self.noise(60, 77) * 45
        else:
            value = self.noise(41, 55) * 33 + paper - 26 * (1 - y)
        return self.color((218, 220, 212), value)


def main():
    atlas = Image.new("RGB", (2048, 1024))
    for i, source in enumerate((Paint(118).ground(False), Paint(819).ground(True),
                                Paint(411).oak(), Paint(628).canopy())):
        atlas.paste(source, (i * SIZE, 0))
    stones = (
        ((173, 162, 137), .11), ((154, 153, 142), .03), ((193, 178, 148), .02), ((160, 149, 125), .22),
        ((171, 170, 152), .21), ((184, 167, 139), .10), ((157, 157, 138), .22), ((174, 155, 133), .02),
    )
    for i, (pigment, patina) in enumerate(stones):
        atlas.paste(Paint(3101 + i * 719, 256).stone(pigment, patina), (i % 4 * 256, 512 + i // 4 * 256))
    for i, organ in enumerate(("leaf", "petal", "lichen", "stem")):
        atlas.paste(Paint(934 + i * 187, 256).organ(organ), (1024 + i % 2 * 256, 512 + i // 2 * 256))
    # Duplicate the plant swatches into the spare column. This gives the
    # final row protective color through coarse hardware mip levels.
    atlas.paste(atlas.crop((1024, 512, 1536, 1024)), (1536, 512))
    atlas.save(OUTPUT, quality=89, method=6)


if __name__ == "__main__":
    main()
