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
    def pack(method, effort):
        output = BytesIO()
        image.save(output, "WEBP", lossless=True, exact=True, method=method, quality=effort)
        return output.getvalue()

    data = pack(4, 80)
    # At 1.25 MB/s these transfers take at least 240 ms before decode.
    # Spend the longer offline search on them. The deeper search can
    # yield a larger result, particularly on small indexed illustrations.
    if len(data) >= 300_000:
        data = min(data, pack(6, 100), key=len)
    raw = image.tobytes()
    path = root / f"{key}.webp"
    path.write_bytes(data)
    require(path.read_bytes() == data, "Changed bytes in runtime encoding")
    with Image.open(path, formats=["WEBP"]) as result:
        require(result.size == image.size and result.convert("RGBA").tobytes() == raw,
                "Changed pixels in runtime encoding")
    ledger[key] = {"sha256": digest(data), "rgba": digest(raw),
                   "size": list(image.size), "bytes": len(data)}
