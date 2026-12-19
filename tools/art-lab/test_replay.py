"""Run with python -B tools/art-lab/test_replay.py."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
import zipfile

from PIL import Image

import replay


class ReplayTests(unittest.TestCase):
    def test_receipt_coverage(self):
        groups = json.loads((replay.HERE / "receipts.json").read_text())
        self.assertEqual({k: len(g["outputs"]) for k, g in groups.items()},
                         {"99": 71, "100": 4, "101": 17, "102": 15})
        paths = [p for g in groups.values() for p in g["outputs"]]
        self.assertEqual(len(paths), len(set(paths)))
        self.assertEqual(sum(p.startswith("scenes/") for p in paths), 26)

    def test_crlf_recipe_is_rejected_before_execution(self):
        with TemporaryDirectory() as tmp:
            archive = Path(tmp) / "source.zip"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr("99/scripts/paint.py", b"pass\r\n")
            with self.assertRaisesRegex(ValueError, "identity"):
                replay.recipe(archive, "99", "unused", "paint.py", replay.digest(b"pass\n"))

    def test_pixel_size_and_encoding_have_separate_checks(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "tiny.png"
            image = Image.new("RGBA", (10, 5), "blue")
            image.save(path, compress_level=0)
            expected = [10, 5, replay.digest(image.tobytes()), replay.digest(path.read_bytes())]
            self.assertTrue(replay.inspect(path, expected, True)["original_bytes"])
            image.save(path, compress_level=9)
            self.assertFalse(replay.inspect(path, expected)["original_bytes"])
            with self.assertRaisesRegex(ValueError, "encoding"):
                replay.inspect(path, expected, True)
            image.resize((5, 10)).save(path)
            with self.assertRaisesRegex(ValueError, "size"):
                replay.inspect(path, expected)
            image.putpixel((0, 0), (255, 0, 0, 0))
            image.save(path)
            with self.assertRaisesRegex(ValueError, "Pixel"):
                replay.inspect(path, expected)

    def test_existing_or_published_destinations_fail_before_rendering(self):
        with TemporaryDirectory() as tmp:
            for out in [tmp, replay.ROOT / "public/game/never-publish"]:
                result = subprocess.run([sys.executable, replay.__file__, "--output", out],
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, 2)
                self.assertIn("new output directory outside", result.stderr)


if __name__ == "__main__":
    unittest.main()
