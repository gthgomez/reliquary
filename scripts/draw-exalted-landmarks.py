"""Draw the original Cairn Vault and Meridian Well landmarks."""

from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
NATIVE_SIZE = 48


def stone_texture(image, accents, region, seed):
    """Scatter small mineral clusters inside the solid stone material."""
    draw = ImageDraw.Draw(image)
    random = Random(seed)
    left, top, right, bottom = region
    for _ in range(65):
        x, y = random.randrange(left, right), random.randrange(top, bottom)
        base = image.getpixel((x, y))
        if base in accents:
            draw.point((x, y), fill=accents[base])
            if image.getpixel((x + 1, y)) == base and random.random() < .35:
                draw.point((x + 1, y), fill=accents[base])


def cairn_hearth():
    image = Image.new("RGBA", (NATIVE_SIZE, NATIVE_SIZE))
    d = ImageDraw.Draw(image)
    d.polygon([(2, 44), (4, 39), (8, 37), (7, 25), (12, 17), (20, 13), (33, 15), (41, 24),
               (42, 37), (45, 41), (45, 44), (37, 47), (7, 47)], fill="#242128")
    d.polygon([(3, 41), (10, 38), (38, 38), (44, 41), (43, 45), (6, 46)], fill="#504244")
    d.line([(5, 42), (14, 43), (36, 43), (43, 41)], fill="#8e6b58")
    d.polygon([(8, 37), (9, 28), (13, 21), (21, 16), (32, 18), (39, 26), (40, 38),
               (33, 41), (12, 40)], fill="#594b4a")
    d.polygon([(12, 38), (13, 29), (18, 24), (25, 23), (32, 25), (35, 31), (36, 38),
               (32, 41), (14, 41)], fill="#34262b")
    d.polygon([(14, 35), (18, 29), (23, 27), (29, 29), (34, 33), (35, 38), (29, 40),
               (18, 40)], fill="#512c2d")
    for points in (
        [(9, 29), (12, 21), (16, 21), (17, 25), (14, 30)],
        [(16, 19), (21, 15), (27, 15), (28, 21), (23, 23), (18, 23)],
        [(29, 16), (35, 18), (39, 24), (35, 27), (30, 23)],
        [(36, 29), (40, 26), (41, 33), (40, 37), (36, 36)],
    ):
        d.polygon(points, fill="#6e5752", outline="#362d34")
    d.line([(10, 26), (13, 21), (15, 21)], fill="#b0906f")
    d.line([(18, 19), (22, 16), (26, 16)], fill="#b59877")
    d.line([(30, 17), (34, 18), (37, 21)], fill="#a5826b")
    d.line([(37, 28), (39, 28), (40, 32)], fill="#9a7771")
    stone_texture(image, {(89, 75, 74, 255): "#735a50", (110, 87, 82, 255): "#8d7261"}, (7, 16, 42, 41), 42)
    # Bone ridges along the lintel suggest an animal once slept under the vault.
    d.polygon([(12, 22), (9, 20), (9, 16), (10, 13), (12, 17), (16, 20)], fill="#c3a688")
    d.polygon([(32, 19), (35, 17), (36, 13), (38, 17), (37, 21)], fill="#b6967c")
    d.line([(10, 15), (10, 18), (14, 20)], fill="#e7d4ac")
    d.line([(35, 18), (36, 15), (37, 17)], fill="#e0c299")
    # Banked embers. Bright points stay inside the hearth opening.
    d.polygon([(15, 37), (18, 34), (22, 33), (25, 35), (28, 33), (33, 36), (34, 38), (28, 39),
               (18, 39)], fill="#8c3d2f")
    d.line([(17, 37), (19, 35), (22, 35), (24, 37), (26, 37), (29, 35), (32, 37)], fill="#db683b")
    d.line([(19, 37), (21, 36), (23, 37)], fill="#f7b96c")
    d.line([(27, 37), (29, 36), (31, 37)], fill="#f6a45d")
    d.point((22, 31), fill="#da7647")
    d.line([(11, 39), (16, 41), (23, 42), (34, 41), (38, 38)], fill="#a16a50")
    return image


def meridian_basin():
    image = Image.new("RGBA", (NATIVE_SIZE, NATIVE_SIZE))
    d = ImageDraw.Draw(image)
    d.polygon([(3, 38), (8, 30), (15, 29), (33, 29), (40, 31), (45, 38), (44, 43), (38, 46), (9, 46),
               (4, 43)], fill="#211e2c")
    d.polygon([(5, 35), (12, 30), (37, 31), (43, 37), (42, 43), (36, 45), (12, 44), (6, 41)], fill="#423b4e")
    d.line([(8, 41), (12, 43), (22, 44), (35, 44), (41, 41)], fill="#676179")
    d.ellipse((2, 17, 45, 40), fill="#393444", outline="#211e2c")
    d.ellipse((3, 15, 44, 38), fill="#6a657b", outline="#282535")
    d.ellipse((6, 17, 41, 34), fill="#281f39", outline="#9e8ca0")
    d.ellipse((8, 18, 39, 32), fill="#2b2c59")
    d.arc((9, 18, 38, 31), 195, 345, fill="#55578d")
    d.arc((11, 19, 36, 31), 4, 112, fill="#6973a9")
    d.polygon([(13, 24), (23, 20), (34, 22), (31, 27), (25, 29), (16, 28)], fill="#35396e")
    d.line([(7, 19), (11, 17), (17, 15), (29, 15), (37, 17), (41, 20)], fill="#c6ad9b")
    d.line([(6, 28), (9, 32), (16, 35), (25, 36), (33, 35), (41, 31)], fill="#92859f")
    for x, y in [(7, 30), (11, 33), (17, 36), (23, 37), (28, 37), (34, 35), (40, 32)]:
        d.line([(x, y), (x - 1, y + 2)], fill="#373241")
    # Small carved high points read as a compass when seen head on.
    for x, y in [(7, 22), (23, 16), (40, 22), (23, 35)]:
        d.polygon([(x, y - 2), (x + 2, y), (x, y + 1), (x - 2, y)], fill="#b69471")
        d.point((x, y - 1), fill="#e4c8a5")
    d.polygon([(23, 18), (25, 22), (31, 23), (25, 25), (23, 30), (21, 25), (15, 23), (21, 22)],
              fill="#d4ae7e", outline="#9988ab")
    d.polygon([(23, 21), (24, 23), (27, 23), (24, 24), (23, 27), (22, 24), (19, 23), (22, 23)],
              fill="#fff0d4")
    for x, y in [(13, 22), (12, 26), (31, 27), (35, 22), (29, 20), (17, 28)]:
        d.point((x, y), fill="#8d9bca")
    stone_texture(image, {(66, 59, 78, 255): "#5c5265", (106, 101, 123, 255): "#837288"}, (4, 18, 44, 45), 72)
    return image


def main():
    output = ROOT / "public/game/props"
    for name, draw in (("cairn-hearth", cairn_hearth), ("meridian-basin", meridian_basin)):
        draw().resize((96, 96), Image.Resampling.NEAREST).save(output / f"{name}.png", optimize=True)


if __name__ == "__main__":
    main()
