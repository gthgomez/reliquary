#!/usr/bin/env python3
"""Strict layout, frame-completeness, pose-uniqueness and portrait checks."""
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / 'public/game/sprites/npc'
PORTRAITS = ROOT / 'public/game/portraits'
meta = (ROOT / 'src/game/world/bramble-art.ts').read_text()


def property_value(name):
    match = re.search(rf'^  {name}: (\d+),$', meta, re.M)
    assert match, f'missing atlas metadata: {name}'
    return int(match.group(1))


width, height, columns = map(property_value, ('width', 'height', 'columns'))
pivot_x, pivot_y, still_frame = map(property_value, ('pivotX', 'pivotY', 'stillFrame'))
frame_count = 49
assert 1 <= pivot_x < width and 1 <= pivot_y < height
static = Image.open(SPRITES / 'bramble.png').convert('RGBA')
assert static.size == (width, height)
atlas = Image.open(SPRITES / 'bramble-atlas.png').convert('RGBA')
assert atlas.size == (columns * width, ((frame_count + columns - 1) // columns) * height), atlas.size
assert len(atlas.getcolors(atlas.width * atlas.height) or []) <= 97, 'atlas palette too large'
assert {value for _, value in atlas.getchannel('A').getcolors()} == {0, 255}, 'atlas alpha needs crisp edges'
cells = []
for frame in range(frame_count):
    x = frame % columns * width
    y = frame // columns * height
    cell = atlas.crop((x, y, x + width, y + height))
    bounds = cell.getchannel('A').getbbox()
    assert bounds, f'empty atlas frame {frame}'
    left, top, right, bottom = bounds
    assert 0 < left < right < width and 0 < top < bottom <= pivot_y, (frame, bounds)
    cells.append(cell)
assert len({cell.tobytes() for cell in cells}) == frame_count, 'duplicate atlas pose'
assert static.tobytes() == cells[still_frame].tobytes(), 'static sprite must match still frame'
assert cells[still_frame].getchannel('A').getbbox()[3] == pivot_y, 'still must reach the logical foot'
for first, second in ((1, 2), (3, 4), (5, 6), (7, 8)):
    assert cells[first].tobytes() != cells[second].tobytes(), f'duplicate gait frames {first},{second}'
    for gait_frame in (first, second):
        assert cells[gait_frame].getchannel('A').getbbox()[3] == pivot_y, f'gait has no planted foot: {gait_frame}'
assert all(f'{name}:' in meta for name in ('idle','dance','danceAlt','greeting','talk','laugh','celebrate','walkDown','walkUp','walkLeft','walkRight','rest','thoughtful'))
for match in re.finditer(r'frame: (\d+)',meta):
    assert int(match.group(1))<frame_count,f'frame reference outside atlas: {match.group(1)}'
def clip_frames(name):
    match=re.search(re.escape(name)+r': \{ loop: (?:true|false), frames: \[(.*?)\] \}',meta,re.S)
    assert match,f'missing frame data for {name}'
    return match.group(1)
def duration(name):
    return sum(map(int,re.findall(r'durationMs: (\d+)',clip_frames(name))))
for name in ('dance','danceAlt'):
    assert 2000<=duration(name)<=3000,(name,duration(name))
assert duration('celebrate')>=2000,duration('celebrate')
for name,frames in {'greeting':(42,48),'laugh':(43,),'rest':(44,), 'thoughtful':(45,46),'talk':(47,)}.items():
    declared=set(map(int,re.findall(r'frame: (\d+)',clip_frames(name))))
    assert set(frames)<=declared,f'{name} lacks distinct pose frame'
assert duration('greeting')==1120
assert duration('laugh')==1120
assert duration('rest')==2200
assert duration('thoughtful')==2000
assert re.search(r"frame: 17, durationMs: 260, event: 'tail-tap'",meta)
assert re.search(r"frame: 27, durationMs: 240, event: 'tail-tap'",meta)
assert re.search(r"frame: 18, durationMs: 200, event: 'clap'",meta)
assert re.search(r"frame: 28, durationMs: 210, event: 'clap'",meta)
assert re.search(r"frame: 22, durationMs: 200, event: 'clap'",meta)
assert re.search(r"frame: 32, durationMs: 200, event: 'clap'",meta)
portrait_names=('cheerful','excited','surprised','thoughtful','concerned','heartfelt')
portrait_bytes=[]
for name in portrait_names:
    im=Image.open(PORTRAITS/f'bramble-{name}.png').convert('RGBA')
    assert im.size == (240, 312), (name, im.size)
    alpha=im.getchannel('A')
    assert alpha.getbbox(),f'empty portrait: {name}'
    assert {value for _, value in alpha.getcolors()} == {0, 255}, f'portrait alpha needs crisp edges: {name}'
    left, top, right, bottom = alpha.getbbox()
    assert 0 < left < right < im.width and 0 < top < bottom == im.height, (name, alpha.getbbox())
    assert len(im.getcolors(im.width * im.height) or []) <= 193,f'portrait palette too large: {name}'
    portrait_bytes.append((PORTRAITS/f'bramble-{name}.png').read_bytes())
assert len(set(portrait_bytes))==6,'portrait expressions must be unique'
assert Image.open(ROOT/'assets/bramble/bramble-reference-sheet.png').size== (1140, 820)
print('Bramble art verified: 49 unique nonempty poses; static sprite, four distinct gait loops, exact clip timings/events and six transparent unique portraits.')
