"""Bounded offline image handoff utilities. Only exact decoded pixels cross into a study."""

from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re

from PIL import Image

DIGEST = re.compile(r"[a-f0-9]{64}")
NAME = re.compile(r"[a-z][a-z0-9_]{0,63}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return sha256(data).hexdigest()


def read(path: Path, limit=8*1024*1024):
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= limit,
            f"Invalid input file {path.name}")
    with path.open("rb") as stream:
        data = stream.read(limit+1)
    require(len(data) <= limit, "Oversized input")
    return data


def unique(pairs):
    result = {}
    for key, val in pairs:
        require(key not in result, f"Duplicate field {key}")
        result[key] = val
    return result


def decode(data):
    def invalid(token):
        raise ValueError(f"Invalid JSON number {token}")
    return json.loads(data, object_pairs_hook=unique, parse_constant=invalid)


def png(path, info):
    raw = read(path)
    require(info["sha256"] == digest(raw), "Packed image changed")
    with Image.open(BytesIO(raw)) as im:
        require(im.format == "PNG" and list(im.size) == info["dimensions"] and im.n_frames == 1,
                "Invalid scene raster")
        return im.convert("RGBA")


def encode(root, key, image, ledger):
    """Lossless native surface, including RGB under clear pixels."""
    path = root / f"{key}.webp"
    image.save(path, "WEBP", lossless=True, method=4, exact=True)
    with Image.open(path) as result:
        require(result.size == image.size and result.convert("RGBA").tobytes() == image.tobytes(),
                "Changed pixels in runtime encoding")
    ledger[key] = {"sha256": digest(path.read_bytes()), "rgba": digest(image.tobytes()),
                   "size": list(image.size), "bytes": path.stat().st_size}
