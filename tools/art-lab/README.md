# Replay the historical art studies

Run from the Reliquary root with Node 24, the installed project dependencies, Python 3.11+, Pillow and NumPy. The verified environment used Python 3.12.16, Pillow 13.0.0 and NumPy 2.3.5. The script uses only local inputs. No generation service, reference images or AGES checkout is needed.

```sh
python -B tools/art-lab/test_replay.py
python tools/art-lab/replay.py --recipes /path/to/Art-Recipes.zip --exact
python tools/art-lab/replay.py --recipes /path/to/Art-Recipes.zip --group 101 --output ../landmark-study
```

The archived ZIP holds nine original Python files at paths such as `99/scripts/draw-world-interiors.py`. Its SHA-256 is `18dc1226d7991ed40fa029419db3a39989eac98529246ebfc25cc1e8c1ed07ad`. Without the ZIP, omit `--recipes` in a clone containing the historical commits listed in `receipts.json`. A plain main checkout may lack the unmerged objects. To reconstruct the archive from local objects, put each listed script's original Git blob under `<PR>/scripts/<name>` in the ZIP. Preserve LF endings. The script verifies each source digest before running any recipe. Use the launcher because several historical scripts default to writing into a game's public tree.

| Group | Recovered output | Historical revision |
| --- | --- | --- |
| 99 | 71 props, floors, settlements and terrain elements | 19be7d0 |
| 100 | Four matched Grove and Mirefen control images | ae6155a |
| 101 | Eleven scene grounds and six landmarks | 8f1b538 |
| 102 | Fifteen additional scene grounds | 74c97de |

Groups 101 and 102 use the live game's geometry exporter with its default world revision. Groups 99 and 100 read an isolated copy of the current game source. Intentional geometry changes may break comparisons. Reproduce the original result against Reliquary main at `2630991` before changing an expected value.

Output rows in the historical receipt are ordered as width, height, SHA-256 of decoded RGBA, then SHA-256 of original PNG bytes. Group 99 was cross-checked against its original world-art manifest. For the 26 scene grounds, the launcher restores the historical lossless RGBA encoding after the RGB recipe step. The default check accepts encoder-only changes and reports the byte match count. Use `--exact` to reject those differences too.

Temporary files are discarded unless a new destination outside the checkout is supplied. A retained run contains verified PNGs organized by PR and a replay.json report. This tool does not change the game's art, asset registry or release status. Reproduction provides no new distribution permissions.
