#!/usr/bin/env python3
"""Strict layout, frame-completeness, pose-uniqueness and portrait checks."""
import re
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
SPRITES=ROOT/'public/game/sprites/npc'
PORTRAITS=ROOT/'public/game/portraits'
static=Image.open(SPRITES/'bramble.png').convert('RGBA')
assert static.size==(40,44)
atlas=Image.open(SPRITES/'bramble-atlas.png').convert('RGBA')
assert atlas.size==(280,308),atlas.size
cells=[]
for frame in range(49):
    x=(frame%7)*40; y=(frame//7)*44
    cell=atlas.crop((x,y,x+40,y+44))
    assert cell.getchannel('A').getbbox(),f'empty atlas frame {frame}'
    cells.append(cell)
assert len({cell.tobytes() for cell in cells})==49,'duplicate atlas pose'
assert static.tobytes()==cells[0].tobytes(),'static sprite must match still frame'
for first,second in ((1,2),(3,4),(5,6),(7,8)):
    assert cells[first].tobytes()!=cells[second].tobytes(),f'duplicate gait frames {first},{second}'
meta=(ROOT/'src/game/world/bramble-art.ts').read_text()
assert all(f'{name}:' in meta for name in ('idle','dance','danceAlt','greeting','talk','laugh','celebrate','walkDown','walkUp','walkLeft','walkRight','rest','thoughtful'))
assert 'columns: 7' in meta and 'width: 40' in meta and 'height: 44' in meta
for match in re.finditer(r'frame: (\d+)',meta):
    assert int(match.group(1))<49,f'frame reference outside atlas: {match.group(1)}'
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
    assert im.size==(120,156),(name,im.size)
    alpha=im.getchannel('A')
    assert alpha.getbbox(),f'empty portrait: {name}'
    assert alpha.getextrema()[0]==0,f'portrait needs transparent surrounding canvas: {name}'
    assert len(im.getcolors(120*156) or [])<96,f'portrait palette too large: {name}'
    portrait_bytes.append((PORTRAITS/f'bramble-{name}.png').read_bytes())
assert len(set(portrait_bytes))==6,'portrait expressions must be unique'
assert Image.open(ROOT/'assets/bramble/bramble-reference-sheet.png').size==(900,610)
print('Bramble art verified: 49 unique nonempty poses; static sprite, four distinct gait loops, exact clip timings/events and six transparent unique portraits.')
