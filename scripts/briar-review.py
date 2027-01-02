"""Package a trusted candidate build and AGES device test as one offline page."""
import argparse
import base64
import hashlib
import json
import mimetypes
from pathlib import Path
import re


def package(root, ages):
    shell = Path(__file__).with_name("briar-review-shell.html").read_text(encoding="utf-8")
    trial = (ages/"ages_blender/road_trial.mjs").read_text(encoding="utf-8")
    css, = (root/"assets").glob("index-*.css")
    js, = (root/"assets").glob("index-*.js")
    main = js.read_text(encoding="utf-8")
    revision = hashlib.sha256(main.encode()).hexdigest()

    def encode(path):
        mime = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        return [mime, base64.b64encode(path.read_bytes()).decode()]

    files = {"/"+p.relative_to(root).as_posix(): encode(p)
             for p in sorted((root/"game").rglob("*")) if p.is_file()}
    if not {"/game/cinema/briar33.mesh", "/game/cinema/briar-surface.webp"} <= files.keys():
        raise ValueError("Build the Briar Road candidate first")
    style = re.sub(r"url\((/[^)]*)\)", lambda m: "url(data:%s;base64,%s)" %
                   tuple(encode(root/m[1][1:])), css.read_text(encoding="utf-8"))
    shell = shell.replace("__CSS__", style)
    # srcdoc children share bytes, each with its own ephemeral save and app.
    child = '<html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + shell.split("<style>", 1)[1]
    child = (child.replace('<div id="review"', '<div hidden id="review"', 1)
             .replace('z-index:2147483647;display:grid;', 'z-index:2147483647;display:none;', 1)
             .replace("__FILES__", "parent.briarAssets", 1))
    # Reuse the parent module bytes in each fresh child. Avoid embedding
    # another full copy of the entry and the base64 font data.
    child = child.replace(style, "__STYLES__", 1)
    shell = shell.replace('<script type="module">__ENTRY__', '<script id="road-entry" type="module">__ENTRY__')
    shell = shell.replace("__ENTRY__", main.replace("</script>", r"<\/script>"))
    button = '<br><button id="field-test" style="background:none;border:0;color:#dcc397;padding:12px;font:15px system-ui;text-decoration:underline">Run device test</button>'
    shell = shell.replace("</section>", button+"</section>", 1)
    lab = ('<script type="module">window.briarAssets=files;'+trial+
           '\ninstallRoadTrial({markup:'+json.dumps(child).replace("</", r"<\/")+
           '.replace("__STYLES__",()=>document.querySelector("style").textContent)'
           '.replace("__ENTRY__",()=>document.getElementById("road-entry").textContent)'
           ',version:"3.5",revision:"'+revision+'"});</script>')
    return shell.removesuffix("</body></html>").replace("__FILES__", json.dumps(files), 1)+lab+"</body></html>"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assets", type=Path, default=Path(".vercel/output/static"))
    parser.add_argument("--ages", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    with args.out.open("x", encoding="utf-8") as output:
        output.write(package(args.assets, args.ages))
