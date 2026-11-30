#!/usr/bin/env python3
"""Original hand-authored pixel art for Bramble's runtime sprite and portraits."""
from PIL import Image, ImageDraw
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
ASSET=ROOT/'assets/bramble'; SPRITES=ROOT/'public/game/sprites/npc'; PORTRAITS=ROOT/'public/game/portraits'
INK='#38251d'; FUR='#a95f37'; FUR_LIGHT='#ce8650'; FUR_SHADE='#74422e'
BELLY='#f6e3bd'; BELLY_SHADE='#d5b47c'; MUZZLE='#f3dfb6'; NOSE='#54342a'
GREEN='#668b35'; GREEN_LIGHT='#a3bd4d'; GREEN_DARK='#3a602d'; LEAF='#bedb55'
GOLD='#d9a344'; EYE='#261a18'; WHITE='#fff4d8'; TAIL='#67402d'; TAIL_LIGHT='#996445'


def rounded(d, box, radius, fill, outline=INK, width=1):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

# Every mode is composed at 40x44. Poses share anatomy/pivot, while feet, arms,
# profile, and tail geometry change deliberately from frame to frame.
def draw_character(mode='idle', expression='cheerful'):
    im=Image.new('RGBA',(40,44),(0,0,0,0)); d=ImageDraw.Draw(im)
    is_walk=mode.startswith('walk')
    is_dance=mode.startswith('dance')
    lift=2 if mode in ('danceBounce','danceClapHigh','danceAltClapHigh','celebrateLeap','celebrateSpin','laughBounce') else (-1 if mode=='restBreath' else (0 if mode in ('danceSettle','danceAltSettle') else (1 if is_walk or is_dance or mode.startswith('celebrate') else 0)))
    # Big paddled tail, usually thrown to Bramble's left; crosshatch is deliberate.
    tail_mode='up' if mode in ('danceTailTap','danceKick','danceAltTail','danceAltKick','danceAltBack','celebrateLeap') else 'swing' if mode in ('danceStep','danceStepBack','danceAltStep','walkLeft','walkRight','walkDownB','walkUpB','walkLeftB','walkRightB') else 'low'
    if mode=='danceAltTail': tail=[(31-x,y) for x,y in [(8,29),(4,24),(3,20),(5,18),(10,22),(15,27),(19,30),(17,35),(11,40),(6,41),(2,38),(1,34),(3,31)]]
    elif tail_mode=='up': tail=[(8,29),(4,24),(3,20),(5,18),(10,22),(15,27),(19,30),(17,35),(11,40),(6,41),(2,38),(1,34),(3,31)]
    elif tail_mode=='swing': tail=[(9,29),(5,26),(2,27),(1,31),(3,36),(7,39),(12,38),(18,34),(20,31),(16,29)]
    else: tail=[(8,29),(4,27),(2,29),(1,33),(3,38),(7,41),(13,40),(18,36),(20,33),(16,30)]
    d.polygon(tail,fill=TAIL,outline=INK)
    for a,b in [((3,30),(15,35)),((3,34),(12,39)),((6,28),(5,38)),((10,29),(9,40)),((14,30),(13,38)),((17,31),(16,35))]: d.line([a,b],fill=TAIL_LIGHT,width=1)
    # feet and short legs; stepping, kicking and recoil retain a grounded pivot.
    if mode in ('walkDownB','walkUpB','walkLeftB','walkRightB'): feet=[(14,34,20,40),(25,31,31,34)]
    elif mode in ('danceAltKick',): feet=[(11,33,18,36),(3,32,12,35)]
    elif mode in ('danceAltStep',): feet=[(24,34,32,37),(9,34,16,40)]
    elif mode in ('danceKick','walkRight'): feet=[(21,34,26,40),(28,32,37,35)]
    elif mode in ('danceStep','danceAltStep','walkLeft','walkDownB','walkUpB','walkLeftB','walkRightB'): feet=[(11,34,19,37),(25,35,32,40)]
    elif mode in ('danceRecoil','danceAltRecoil','celebratePrep'): feet=[(10,35,18,39),(27,35,35,39)]
    else: feet=[(14,35-lift,20,41-lift),(25,35-lift,31,41-lift)]
    for box in feet:
        x0,y0,x1,y1=box; rounded(d,box,2,FUR_SHADE); d.line([(x0+2,y1-1),(x1-2,y1-1)],fill=FUR_LIGHT)
    # Body and oversized cream belly; all garments intentionally omitted.
    by=17-lift
    rounded(d,(11,by,32,38-lift),7,FUR)
    d.ellipse((14,20-lift,29,37-lift),fill=BELLY,outline=BELLY_SHADE,width=1)
    if mode in ('walkUp','walkUpB','danceBack','danceAltBack'):
        d.ellipse((14,20-lift,29,37-lift),fill=FUR_SHADE,outline=FUR_SHADE)
        d.line([(18,23-lift),(17,33-lift)],fill=FUR_LIGHT)
        d.line([(25,22-lift),(26,32-lift)],fill=TAIL_LIGHT)
    d.line([(12,23-lift),(12,31-lift)],fill=FUR_LIGHT)
    # Short arms and expressive paws.
    if mode=='greeting':
        d.line([(14,24-lift),(9,16-lift)],fill=FUR,width=4); d.ellipse((7,14-lift,11,18-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24-lift),(33,29-lift)],fill=FUR,width=4); d.ellipse((31,28-lift,35,32-lift),fill=FUR_LIGHT,outline=INK)
    elif mode=='greetingTip':
        d.line([(14,24),(11,28)],fill=FUR,width=4); d.ellipse((9,27,13,31),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24),(27,12)],fill=FUR,width=4); d.ellipse((25,10,29,14),fill=FUR_LIGHT,outline=INK)
    elif mode=='greetingReturn':
        d.line([(14,24),(10,27)],fill=FUR,width=4); d.ellipse((8,26,12,30),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24),(34,26)],fill=FUR,width=4); d.ellipse((32,25,36,29),fill=FUR_LIGHT,outline=INK)
    elif mode=='restBreath':
        d.line([(13,24-lift),(11,30-lift)],fill=FUR,width=4); d.ellipse((9,29-lift,13,33-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24-lift),(27,30-lift)],fill=FUR,width=4); d.ellipse((25,29-lift,29,33-lift),fill=FUR_LIGHT,outline=INK)
    elif mode in ('laugh','laughBounce'):
        d.line([(14,23-lift),(17,20-lift)],fill=FUR,width=4); d.ellipse((15,18-lift,19,22-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(29,23-lift),(26,20-lift)],fill=FUR,width=4); d.ellipse((24,18-lift,28,22-lift),fill=FUR_LIGHT,outline=INK)
    elif mode=='talkListen':
        d.line([(14,24),(10,19)],fill=FUR,width=4); d.ellipse((8,17,12,21),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24),(34,26)],fill=FUR,width=4); d.ellipse((32,25,36,29),fill=FUR_LIGHT,outline=INK)
    elif mode=='danceAltClapHigh':
        d.line([(14,24-lift),(10,16-lift)],fill=FUR,width=4); d.ellipse((8,14-lift,12,18-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(29,24-lift),(33,22-lift)],fill=FUR,width=4); d.ellipse((31,20-lift,35,24-lift),fill=FUR_LIGHT,outline=INK)
    elif mode in ('danceSettle','danceAltSettle'):
        d.line([(13,24),(13,30)],fill=FUR,width=4); d.ellipse((11,29,15,33),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24),(31,29)],fill=FUR,width=4); d.ellipse((29,28,33,32),fill=FUR_LIGHT,outline=INK)
    elif mode=='celebratePrep':
        d.line([(14,25),(16,29)],fill=FUR,width=4); d.ellipse((14,28,18,32),fill=FUR_LIGHT,outline=INK)
        d.line([(29,25),(27,29)],fill=FUR,width=4); d.ellipse((25,28,29,32),fill=FUR_LIGHT,outline=INK)
    elif mode in ('danceClapHigh','danceAltClap','danceAltSpin','danceAltSpinLeft','danceBack','celebrateLeap','celebrateArms','celebrateSpin'):
        d.line([(14,24-lift),(9,17-lift)],fill=FUR,width=4); d.ellipse((7,15-lift,11,19-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(29,24-lift),(34,17-lift)],fill=FUR,width=4); d.ellipse((32,15-lift,36,19-lift),fill=FUR_LIGHT,outline=INK)
    elif mode=='danceClap':
        d.line([(14,24-lift),(17,20-lift)],fill=FUR,width=4); d.ellipse((16,18-lift,20,22-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(29,24-lift),(26,20-lift)],fill=FUR,width=4); d.ellipse((24,18-lift,28,22-lift),fill=FUR_LIGHT,outline=INK)
    elif mode in ('danceRecoil','celebratePrep'):
        d.line([(13,23),(7,25)],fill=FUR,width=4); d.ellipse((5,23,9,27),fill=FUR_LIGHT,outline=INK)
        d.line([(30,23),(36,25)],fill=FUR,width=4); d.ellipse((34,23,38,27),fill=FUR_LIGHT,outline=INK)
    elif is_walk or is_dance or mode in ('talk','laugh'):
        d.line([(13,24-lift),(9,28-lift)],fill=FUR,width=4); d.ellipse((7,27-lift,11,31-lift),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24-lift),(34,27-lift)],fill=FUR,width=4); d.ellipse((32,26-lift,36,30-lift),fill=FUR_LIGHT,outline=INK)
    else:
        d.line([(13,24),(10,29)],fill=FUR,width=4); d.ellipse((8,28,12,32),fill=FUR_LIGHT,outline=INK)
        d.line([(30,24),(33,29)],fill=FUR,width=4); d.ellipse((31,28,35,32),fill=FUR_LIGHT,outline=INK)
    # Head/ears. Walking up uses a genuine back silhouette; sides use profiles.
    rounded(d,(9,7-lift,32,27-lift),7,FUR,INK)
    d.ellipse((8,9-lift,14,15-lift),fill=FUR,outline=INK); d.ellipse((28,9-lift,34,15-lift),fill=FUR,outline=INK)
    d.ellipse((10,11-lift,13,14-lift),fill=FUR_LIGHT); d.ellipse((29,11-lift,32,14-lift),fill=FUR_LIGHT)
    # Face: a clearly split, projecting two-lobed muzzle and separated incisors.
    if mode in ('walkUp','walkUpB','danceBack','danceAltBack'):
        d.ellipse((13,10-lift,29,24-lift),fill=FUR,outline=INK); d.line([(18,13-lift),(24,11-lift)],fill=FUR_LIGHT)
    elif mode in ('walkLeft','walkLeftB','walkRight','walkRightB','danceSpin','danceSpinLeft','danceAltSpin','danceAltSpinLeft','celebrateSpin'):
        face=Image.new('RGBA',im.size,(0,0,0,0)); f=ImageDraw.Draw(face)
        f.ellipse((14,16-lift,31,25-lift),fill=MUZZLE,outline=BELLY_SHADE)
        f.point((24,13-lift),fill=EYE); f.ellipse((27,17-lift,31,20-lift),fill=NOSE,outline=INK)
        f.rectangle((23,22-lift,26,27-lift),fill=WHITE,outline=BELLY_SHADE)
        if mode in ('walkLeft','walkLeftB','danceSpinLeft','danceAltSpinLeft'): face=face.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        im.alpha_composite(face); d=ImageDraw.Draw(im)
    else:
        eye_y=12-lift
        if expression=='thoughtful':
            d.point((15,eye_y+1),fill=EYE); d.point((27,eye_y),fill=EYE); d.line([(14,eye_y-2),(17,eye_y-3)],fill=FUR_SHADE)
        elif expression=='concerned':
            d.point((15,eye_y+1),fill=EYE); d.point((27,eye_y+1),fill=EYE)
            d.line([(14,eye_y-2),(17,eye_y-1)],fill=FUR_SHADE); d.line([(25,eye_y-1),(28,eye_y-2)],fill=FUR_SHADE)
        elif expression=='surprised':
            d.ellipse((14,eye_y-1,18,eye_y+4),fill=EYE); d.ellipse((24,eye_y-1,28,eye_y+4),fill=EYE)
        elif expression=='excited':
            d.ellipse((14,eye_y-1,18,eye_y+4),fill=EYE); d.ellipse((24,eye_y-1,28,eye_y+4),fill=EYE)
            d.point((15,eye_y),fill=WHITE); d.point((25,eye_y),fill=WHITE)
        elif expression=='heartfelt':
            d.arc((14,eye_y,18,eye_y+4),190,350,fill=EYE); d.arc((24,eye_y,28,eye_y+4),190,350,fill=EYE)
            d.point((13,19-lift),fill='#d88970'); d.point((29,19-lift),fill='#d88970')
        else:
            d.point((15,eye_y+1),fill=EYE); d.point((27,eye_y+1),fill=EYE); d.point((15,eye_y),fill=WHITE); d.point((27,eye_y),fill=WHITE)
        d.ellipse((12,16-lift,22,23-lift),fill=MUZZLE,outline=BELLY_SHADE)
        d.ellipse((20,16-lift,30,23-lift),fill=MUZZLE,outline=BELLY_SHADE)
        d.ellipse((18,16-lift,24,20-lift),fill=NOSE,outline=INK)
        if expression in ('surprised','excited') or mode in ('laugh','danceClap','danceClapHigh','celebrateLeap'):
            d.ellipse((18,20-lift,24,26-lift),fill=NOSE,outline=INK)
        else: d.arc((17,20-lift,25,24-lift),0,180,fill=FUR_SHADE)
        # Large pair of separated cream teeth, with a visible dark gap.
        d.rectangle((17,22-lift,19,27-lift),fill=WHITE,outline=BELLY_SHADE)
        d.rectangle((22,22-lift,24,27-lift),fill=WHITE,outline=BELLY_SHADE)
    # Signature woodland cap: high curved crown and long tip, not a flat brim.
    # Crown curves upward toward the right; all pixels remain within the cell.
    d.polygon([(8,11-lift),(8,8-lift),(11,6-lift),(15,5-lift),(18,3-lift),(22,1-lift),(26,0-lift),(30,1-lift),(32,3-lift),(32,6-lift),(29,9-lift),(24,9-lift),(18,8-lift),(13,9-lift)],fill=GREEN,outline=INK)
    d.line([(12,7-lift),(16,6-lift),(20,4-lift),(25,2-lift),(29,2-lift)],fill=GREEN_LIGHT)
    d.polygon([(8,9-lift),(14,8-lift),(20,8-lift),(26,10-lift),(31,11-lift),(30,14-lift),(24,12-lift),(18,11-lift),(12,12-lift),(9,12-lift)],fill=GREEN_DARK,outline=INK)
    # Bright oak leaf, six visible lobes on the cap's upturned tip.
    d.line([(28,4-lift),(34,2-lift)],fill=GOLD,width=1)
    d.polygon([(31,4-lift),(29,2-lift),(31,1-lift),(32,0-lift),(34,2-lift),(36,1-lift),(36,4-lift),(38,5-lift),(35,7-lift),(34,9-lift),(32,7-lift),(30,8-lift),(30,6-lift)],fill=LEAF,outline=GREEN_DARK)
    d.line([(32,6-lift),(35,3-lift)],fill=GOLD)
    # Cap brim is drawn over the crown but the eye pixels sit just beneath it.
    if mode not in ('walkUp','walkUpB','danceBack','danceAltBack'):
        if mode in ('walkLeft','walkLeftB','walkRight','walkRightB','danceSpin','danceSpinLeft','danceAltSpin','danceAltSpinLeft','celebrateSpin'):
            d.point((24,15-lift),fill=EYE)
        else:
            if expression=='heartfelt':
                d.point((16,15-lift),fill=EYE); d.point((26,15-lift),fill=EYE)
            elif expression=='concerned':
                d.point((15,15-lift),fill=EYE); d.point((27,15-lift),fill=EYE)
                d.point((14,14-lift),fill=FUR_SHADE); d.point((28,14-lift),fill=FUR_SHADE)
            else:
                d.point((15,15-lift),fill=EYE); d.point((27,15-lift),fill=EYE)
                if expression in ('excited','surprised'):
                    d.point((15,14-lift),fill=WHITE); d.point((27,14-lift),fill=WHITE)
    if mode=='thoughtfulLook':
        d.point((15,15-lift),fill=FUR); d.point((27,15-lift),fill=FUR)
        d.point((15,14-lift),fill=EYE); d.point((27,13-lift),fill=EYE)
    if mode=='thoughtful': d.line([(29,24),(27,21)],fill=FUR,width=3); d.ellipse((25,19,29,23),fill=FUR_LIGHT,outline=INK)
    if mode=='thoughtfulPaw': d.line([(12,23),(15,19)],fill=FUR,width=3); d.ellipse((13,17,17,21),fill=FUR_LIGHT,outline=INK)
    if mode in ('rest','restBreath'): d.line([(14,13-lift),(18,13-lift)],fill=EYE); d.line([(24,13-lift),(28,13-lift)],fill=EYE)
    if mode in ('danceClap','danceAltClap'): d.line([(18,17),(22,17)],fill=GOLD)
    if mode in ('danceSpin','danceSpinLeft','danceAltSpin','danceAltSpinLeft','celebrateSpin'):
        d.point((37,18),fill=LEAF); d.point((36,21),fill=GOLD)
    return im

# 49 complete, individually composed frames in a 7x7 sheet.
frame_modes=[
 ('idle','cheerful'),('walkDown','cheerful'),('walkDownB','cheerful'),('walkUp','cheerful'),('walkUpB','cheerful'),('walkLeft','cheerful'),('walkLeftB','cheerful'),('walkRight','cheerful'),('walkRightB','cheerful'),
 ('greeting','cheerful'),('talk','cheerful'),('talk','heartfelt'),('laugh','excited'),('rest','thoughtful'),('thoughtful','thoughtful'),
 ('danceStep','excited'),('danceKick','excited'),('danceTailTap','cheerful'),('danceClap','excited'),('danceSpin','excited'),('danceBack','thoughtful'),('danceSpinLeft','cheerful'),('danceClapHigh','excited'),('danceRecoil','surprised'),('danceSettle','thoughtful'),
 ('danceAltStep','cheerful'),('danceAltKick','excited'),('danceAltTail','cheerful'),('danceAltClap','excited'),('danceAltSpin','excited'),('danceAltBack','concerned'),('danceAltSpinLeft','heartfelt'),('danceAltClapHigh','excited'),('danceAltRecoil','surprised'),('danceAltSettle','concerned'),
 ('celebratePrep','excited'),('celebrateLeap','excited'),('celebrateArms','excited'),('celebrateSpin','excited'),('celebrateArms','heartfelt'),('celebrateSettle','heartfelt'),('idle','heartfelt'),
 ('greetingTip','cheerful'),('laughBounce','excited'),('restBreath','thoughtful'),('thoughtfulLook','thoughtful'),('thoughtfulPaw','thoughtful'),('talkListen','heartfelt'),('greetingReturn','cheerful')]
frames=[draw_character(*pair) for pair in frame_modes]
COLS=7; ROWS=7; W,H=40,44
atlas=Image.new('RGBA',(W*COLS,H*ROWS),(0,0,0,0))
for i,im in enumerate(frames): atlas.alpha_composite(im,((i%COLS)*W,(i//COLS)*H))
SPRITES.mkdir(parents=True,exist_ok=True); PORTRAITS.mkdir(parents=True,exist_ok=True)
atlas.save(SPRITES/'bramble-atlas.png',optimize=False)
frames[0].save(SPRITES/'bramble.png')

# Dedicated 60x78 portrait masters, each hand-composed at larger native scale,
# then enlarged 2x with nearest-neighbor sampling for clean 120x156 runtime PNGs.
def draw_portrait(expr):
    im=Image.new('RGBA',(60,78),(0,0,0,0)); d=ImageDraw.Draw(im)
    # Transparent canvas keeps these as character cutouts in the dialogue UI.
    # shoulder and chest silhouette fills the lower half of the close crop
    rounded(d,(8,45,53,76),9,FUR)
    d.ellipse((19,50,43,76),fill=BELLY,outline=BELLY_SHADE)
    # shoulders and raised greeting paw, with fur tufts
    d.line([(13,51),(5,56)],fill=FUR,width=6); d.ellipse((2,53,9,60),fill=FUR_LIGHT,outline=INK)
    d.line([(47,51),(54,57)],fill=FUR,width=6); d.ellipse((51,54,58,61),fill=FUR_LIGHT,outline=INK)
    # broad head and small ears at portrait scale
    rounded(d,(8,15,52,55),12,FUR,INK)
    d.ellipse((5,22,16,34),fill=FUR,outline=INK); d.ellipse((44,22,55,34),fill=FUR,outline=INK)
    d.ellipse((8,25,13,30),fill=FUR_LIGHT); d.ellipse((47,25,52,30),fill=FUR_LIGHT)
    # generous cap with a high curved point and deep folded brim
    d.polygon([(6,23),(7,16),(13,12),(22,10),(30,5),(39,3),(46,6),(49,10),(48,16),(43,20),(35,18),(27,17),(18,18),(12,22)],fill=GREEN,outline=INK)
    d.line([(12,15),(19,13),(27,9),(36,6),(43,7)],fill=GREEN_LIGHT,width=2)
    d.polygon([(6,20),(16,18),(28,18),(39,20),(49,23),(47,29),(38,25),(28,23),(17,23),(9,26)],fill=GREEN_DARK,outline=INK)
    # large lobed oak leaf clearly distinct from cap outline
    d.line([(43,11),(53,7)],fill=GOLD,width=2)
    d.polygon([(48,11),(45,8),(48,5),(49,2),(53,5),(56,3),(56,7),(59,9),(56,12),(55,16),(51,13),(48,15)],fill=LEAF,outline=GREEN_DARK)
    d.line([(50,12),(54,7)],fill=GOLD)
    # expression-specific brows and eyes
    if expr=='thoughtful':
        d.point((20,31),fill=EYE); d.point((39,30),fill=EYE); d.line([(18,27),(22,25)],fill=FUR_SHADE,width=2)
    elif expr=='concerned':
        d.ellipse((18,29,21,34),fill=EYE); d.ellipse((38,29,41,34),fill=EYE)
        d.line([(17,26),(22,28)],fill=FUR_SHADE,width=2); d.line([(37,28),(42,26)],fill=FUR_SHADE,width=2)
    elif expr=='surprised':
        d.ellipse((17,27,22,35),fill=EYE); d.ellipse((37,27,42,35),fill=EYE)
    elif expr=='excited':
        d.ellipse((17,27,22,35),fill=EYE); d.ellipse((37,27,42,35),fill=EYE)
        d.point((18,29),fill=WHITE); d.point((38,29),fill=WHITE)
        d.line([(17,25),(22,23)],fill=FUR_SHADE,width=2); d.line([(37,23),(42,25)],fill=FUR_SHADE,width=2)
    elif expr=='heartfelt':
        d.arc((16,28,23,35),190,350,fill=EYE,width=2); d.arc((36,28,43,35),190,350,fill=EYE,width=2)
        d.line([(13,38),(17,39)],fill='#d88970',width=2); d.line([(43,39),(47,38)],fill='#d88970',width=2)
    else:
        d.ellipse((18,29,21,34),fill=EYE); d.ellipse((38,29,41,34),fill=EYE)
        d.point((18,30),fill=WHITE); d.point((38,30),fill=WHITE)
    # oversized split muzzle and two unmistakable separate teeth
    d.ellipse((14,35,31,48),fill=MUZZLE,outline=BELLY_SHADE); d.ellipse((27,35,45,48),fill=MUZZLE,outline=BELLY_SHADE)
    d.ellipse((25,34,34,40),fill=NOSE,outline=INK)
    if expr in ('surprised','excited'):
        d.ellipse((25,41,34,49),fill=NOSE,outline=INK)
    else: d.arc((24,41,35,46),0,180,fill=FUR_SHADE,width=1)
    d.rectangle((23,44,27,51),fill=WHITE,outline=BELLY_SHADE); d.rectangle((31,44,35,51),fill=WHITE,outline=BELLY_SHADE)
    # Portrait wave gesture: a larger paw and fingers on cheerful/excited/heartfelt.
    if expr in ('cheerful','excited','heartfelt'):
        d.line([(49,49),(53,42)],fill=FUR,width=5); d.ellipse((50,35,57,43),fill=FUR_LIGHT,outline=INK)
        d.line([(52,36),(52,32)],fill=FUR_LIGHT); d.line([(55,37),(57,34)],fill=FUR_LIGHT)
    # calm cheek tufts anchor the jaw in the crop
    d.polygon([(12,42),(7,45),(13,47)],fill=FUR_LIGHT); d.polygon([(48,42),(53,45),(47,47)],fill=FUR_LIGHT)
    return im.resize((120,156),Image.Resampling.NEAREST)

expressions=['cheerful','excited','surprised','thoughtful','concerned','heartfelt']
for expr in expressions: draw_portrait(expr).save(PORTRAITS/f'bramble-{expr}.png',optimize=False)
# Review sheet includes the required silhouette, profile/back/directional reads,
# long dance/celebration flourish, expression close crops, and palette.
sheet=Image.new('RGBA',(900,610),'#17281f'); d=ImageDraw.Draw(sheet)
d.text((20,12),'BRAMBLE  /  ORIGINAL WOODLAND CHARACTER',fill='#f2d99b')
d.text((20,30),'native hand-placed pixels  |  40 x 44 game cell  |  49 authored animation frames',fill='#b8c997')
for i,(label,idx) in enumerate([('silhouette',0),('front',0),('profile',7),('back',3),('dance',19),('celebrate',38)]):
    x=25+i*105; im=frames[idx]
    if label=='silhouette':
        alpha=im.getchannel('A'); im=Image.new('RGBA',im.size,'#526649'); im.putalpha(alpha)
    sheet.alpha_composite(im.resize((80,88),Image.Resampling.NEAREST),(x,52)); d.text((x,143),label,fill='#e4d5aa')
d.text((20,168),'DIRECTIONAL WALK + SIGNATURE SEQUENCE',fill='#f2d99b')
for i,idx in enumerate([1,3,5,7,15,16,17,18,19,20,21,22,23,24,35,36,37,38,39,40]):
    x=15+i*43; sheet.alpha_composite(frames[idx].resize((40,44),Image.Resampling.NEAREST),(x,184))
labels=['down','up','left','right','step','kick','tail tap','clap','spin','back','spin','clap','recoil','settle','prep','leap','arms','spin','flourish','settle']
for i,label in enumerate(labels):
    x=13+i*43; d.text((x,229),label,fill='#d7d0aa')
d.text((20,255),'GREETING / LAUGH / REST / THOUGHTFUL SECOND POSES',fill='#f2d99b')
second=[('wave',9),('hat tip',42),('return',48),('laugh',12),('bounce',43),('rest',13),('breath',44),('think',14),('look',45),('paw',46),('listen',47)]
for i,(label,idx) in enumerate(second):
    x=16+i*79; sheet.alpha_composite(frames[idx].resize((48,53),Image.Resampling.NEAREST),(x,267)); d.text((x,321),label,fill='#d7d0aa')
d.text((20,342),'SIX INDEPENDENT PORTRAITS  /  native 60 x 78 masters at 2x',fill='#f2d99b')
for i,expr in enumerate(expressions):
    im=draw_portrait(expr).resize((72,94),Image.Resampling.NEAREST); x=24+i*105
    sheet.alpha_composite(im,(x,359)); d.text((x,456),expr,fill='#e4d5aa')
d.text((20,484),'PALETTE',fill='#f2d99b')
for i,c in enumerate([INK,FUR,FUR_LIGHT,FUR_SHADE,BELLY,GREEN,GREEN_DARK,LEAF,TAIL,TAIL_LIGHT]):
    d.rectangle((20+i*80,504,89+i*80,528),fill=c,outline='#b8c997')
sheet.convert('RGB').save(ASSET/'bramble-reference-sheet.png')
pal=Image.new('RGB',(360,48),'#17281f'); pd=ImageDraw.Draw(pal)
for i,c in enumerate([INK,FUR,FUR_LIGHT,FUR_SHADE,BELLY,GREEN,GREEN_DARK,LEAF,TAIL,TAIL_LIGHT]):
    pd.rectangle((i*36,0,i*36+35,26),fill=c); pd.text((i*36+1,31),str(i),fill='#fff3d8')
pal.save(ASSET/'palette.png')
