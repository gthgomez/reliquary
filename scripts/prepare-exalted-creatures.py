"""Prepare Cairnmaw and Vesperion from Reliquary's original ImageGen source."""

from argparse import ArgumentParser
from collections import deque
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIGEST = "d86198f4c679703329a0f1491cf9d7692b0e54eb499c6d0ac95bedb2bee4715d"
NATIVE_SIZE = 128
BASELINE = 125
CELL_BOUNDS = {"cairnmaw": (0, 0, 950, 887), "vesperion": (950, 0, 1774, 887)}


def largest_component(mask):
    """Keep the continuous silhouette after removing residual transparent matte."""
    width, height = mask.size
    remaining = {(x, y) for y in range(height) for x in range(width) if mask.getpixel((x, y))}
    largest = []
    while remaining:
        start = remaining.pop()
        queue = deque([start])
        component = [start]
        while queue:
            x, y = queue.popleft()
            for dx, dy in ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)):
                neighbor = (x + dx, y + dy)
                if neighbor in remaining:
                    remaining.remove(neighbor)
                    queue.append(neighbor)
                    component.append(neighbor)
        if len(component) > len(largest):
            largest = component
    silhouette = Image.new("L", mask.size)
    for point in largest:
        silhouette.putpixel(point, 255)
    return silhouette


def render(source, cell):
    sprite = source.crop(cell)
    source_mask = sprite.getchannel("A").point(lambda value: 255 if value >= 160 else 0)
    sprite = sprite.crop(source_mask.getbbox())
    sprite.thumbnail((118, 118), Image.Resampling.LANCZOS)
    mask = largest_component(sprite.getchannel("A").point(lambda value: 255 if value >= 175 else 0))
    colors = sprite.convert("RGB").quantize(colors=56, dither=Image.Dither.NONE).convert("RGBA")
    colors.putalpha(mask)
    colors = colors.crop(mask.getbbox())
    canvas = Image.new("RGBA", (NATIVE_SIZE, NATIVE_SIZE))
    canvas.paste(colors, ((NATIVE_SIZE - colors.width) // 2, BASELINE - colors.height))
    runtime = canvas.resize((256, 256), Image.Resampling.NEAREST)
    out = BytesIO()
    runtime.save(out, format="PNG", optimize=True)
    return out.getvalue()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="original transparent ImageGen source atlas")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--write", action="store_true")
    mode.add_argument("--check", action="store_true")
    args = parser.parse_args()
    source_bytes = args.source.read_bytes()
    if sha256(source_bytes).hexdigest() != SOURCE_DIGEST:
        parser.error("source atlas SHA-256 does not match the retained provenance record")
    source = Image.open(BytesIO(source_bytes)).convert("RGBA")
    if source.size != (1774, 887):
        parser.error("unexpected source atlas dimensions")
    for name, bounds in CELL_BOUNDS.items():
        target = ROOT / "public" / "game" / "sprites" / f"{name}.png"
        rendered = render(source, bounds)
        if args.write:
            target.write_bytes(rendered)
        elif target.read_bytes() != rendered:
            parser.error(f"{name} differs from the pinned deterministic render")
        print(f"{name}: {len(rendered)} bytes, sha256 {sha256(rendered).hexdigest()}")


if __name__ == "__main__":
    main()
