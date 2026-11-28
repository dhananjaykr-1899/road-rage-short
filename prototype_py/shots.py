import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from gfx import *

FPS = 24
SPEED = 27.0
OUT_W, OUT_H = 1080, 1920
WIN_Y = (OUT_H - H) // 2
SH = json.load(open(os.path.join(HERE, "shots.json")))
TITLE = ("TAILGATER GETS", "INSTANT KARMA")
CAPTION = "Don't tailgate at night."

def night(cz, dirn=1, camx=0.0, camy=1.25, horizon=0.42, f=0.95):
    img, glow = canvas()
    v = View(camx, camy, cz, dirn, horizon, f)
    sky_hills(img, glow, v)
    road_world(img, glow, v, True)
    return img, glow, v

def blurred_bg(cz, r=7):
    img, glow, v = night(cz, 1, horizon=0.45)
    img = bloom(img, glow, 8, 26)
    return img.filter(ImageFilter.GaussianBlur(r * SS))

def slate_bg(c0=(58, 62, 72), c1=(40, 42, 50)):
    img = Image.new("RGB", (IW, IH))
    gpoly(img, [(0, 0), (IW, 0), (IW, IH), (0, IH)], c0, c1)
    return img

# ---------- mirrors ----------
def interior_mirror(scene, flash=0.0):
    img = Image.new("RGB", (IW, IH))
    gpoly(img, [(0, 0), (IW, 0), (IW, IH), (0, IH)], (26, 28, 38), (14, 16, 22))
    mw, mh = IW * .86, IH * .52
    x0, y0 = (IW - mw) / 2, IH * .24
    d = ImageDraw.Draw(img)
    ink_poly(img, [(IW * .47, 0), (IW * .53, 0), (IW * .515, y0), (IW * .485, y0)], (22, 24, 30), 3)
    d.rounded_rectangle([x0 - 26 * SS, y0 - 26 * SS, x0 + mw + 26 * SS, y0 + mh + 26 * SS], radius=int(IH * .1), fill=(32, 34, 44), outline=INK, width=int(5 * SS))
    crop = scene.crop((0, int(IH * .46 - mh * .62), IW, int(IH * .46 - mh * .62 + IW * mh / mw)))
    sc = crop.resize((int(mw), int(mh)), Image.LANCZOS)
    mask = Image.new("L", (int(mw), int(mh)), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, int(mw) - 1, int(mh) - 1], radius=int(IH * .075), fill=255)
    img.paste(sc, (int(x0), int(y0)), mask)
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).polygon([(x0 + mw * .06, y0), (x0 + mw * .2, y0), (x0 + mw * .08, y0 + mh), (x0 - 8, y0 + mh)], fill=(255, 255, 255, 12))
    o = img.convert("RGBA"); o.alpha_composite(sh)
    return o.convert("RGB")

def side_mirror(scene, glare=0.0):
    img = Image.new("RGB", (IW, IH))
    gpoly(img, [(0, 0), (IW, 0), (IW, IH), (0, IH)], (22, 24, 32), (12, 14, 20))
    cx, cy = IW * .42, IH * .5
    rx, ry = IW * .34, IH * .40
    d = ImageDraw.Draw(img)
    d.ellipse([cx - rx - 30 * SS, cy - ry - 30 * SS, cx + rx + 30 * SS, cy + ry + 30 * SS], fill=(66, 78, 104), outline=INK, width=int(5 * SS))
    crop = scene.crop((int(IW * .12), int(IH * .46 - IH * .45), int(IW * .88), int(IH * .46 + IH * .38)))
    sc = crop.resize((int(2 * rx), int(2 * ry)), Image.LANCZOS)
    mask = Image.new("L", sc.size, 0)
    ImageDraw.Draw(mask).ellipse([0, 0, sc.size[0] - 1, sc.size[1] - 1], fill=255)
    img.paste(sc, (int(cx - rx), int(cy - ry)), mask)
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=INK, width=int(5 * SS))
    # amber safety reflector stick on the door edge
    ink_poly(img, [(IW * .865, IH * .16), (IW * .905, IH * .16), (IW * .905, IH * .86), (IW * .865, IH * .86)], (240, 170, 30), 3)
    return img

# ---------- POV ----------
def pov(t, items=None, gan=None, wash=0.0, wheel=0.0, shake=(0, 0), bobv=0.0):
    cz = SPEED * t
    img, glow, v = night(cz, 1, 0.0, 1.25 + bobv, 0.40)
    if gan:
        gantry(img, glow, v, cz + gan[0], gan[1], gan[2] if len(gan) > 2 else 0)
    for it in sorted(items or [], key=lambda a: -a["dz"]):
        kind = it.get("kind", "suv")
        veh_rear(img, glow, v, it.get("x", 0.0), cz + it["dz"], kind, it.get("lights", .45), it.get("hazard", 0.0), it.get("bar"))
    img = bloom(img, glow, 10, 36)
    dummy = Image.new("RGBA", img.size, (0, 0, 0, 0))
    cockpit_overlay(img, dummy, wheel)
    if wash > 0:
        w = Image.new("RGB", img.size, (255, 255, 255))
        img = Image.blend(img, w, clamp(wash))
    return img

# ---------- faces ----------
def face_shot(t, kind, mood, hs_frac, look=(0, 0), mouth=1.0, bob=0.0, blink=False, wide=False, pop=0.0):
    bg = blurred_bg(SPEED * t)
    img = Image.new("RGB", (IW, IH))
    hs = IH * hs_frac * (1 + pop)
    cx, cy = IW / 2, IH * (0.46 if wide else 0.52)
    seat_bg(img, bg, hs, cx, cy)
    face(img, cx, cy, hs, mood, look, blink, mouth, bob)
    # wheel arc at the bottom
    d = ImageDraw.Draw(img)
    d.arc([IW * .18, IH * (1.02 if wide else 1.12), IW * .82, IH * 1.7], 180, 360, fill=INK, width=int(26 * SS))
    d.arc([IW * .18, IH * (1.02 if wide else 1.12), IW * .82, IH * 1.7], 180, 360, fill=(58, 60, 68), width=int(16 * SS))
    return img

# ---------- inserts ----------
def insert_speedo(st, glowk=0.0):
    img = slate_bg((62, 62, 72), (46, 46, 56))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    cx, cy, R = IW * .02, IH * 1.02, IH * 0.92
    d.arc([cx - R, cy - R, cx + R, cy + R], 262, 352, fill=(244, 244, 248), width=int(14 * SS))
    for i in range(9):
        a = math.radians(262 + i * 11.25)
        r0, r1 = R * (0.90 if i % 2 == 0 else 0.93), R * 0.99
        col = (230, 44, 40) if i >= 5 else (244, 244, 248)
        d.line([(cx + r0 * math.cos(a), cy + r0 * math.sin(a)), (cx + r1 * math.cos(a), cy + r1 * math.sin(a))], fill=col, width=int(10 * SS))
    for n, i in ((5, 1), (6, 3), (7, 5)):
        a = math.radians(262 + i * 11.25); r = R * 0.80
        text_c(d, cx + r * math.cos(a), cy + r * math.sin(a), str(n), IH * .10, (240, 240, 245), FONT_B)
    ang = math.radians(262 + 52 + 1.2 * math.sin(st * 9))
    p1 = (cx + R * .30 * math.cos(ang), cy + R * .30 * math.sin(ang)); p2 = (cx + R * .93 * math.cos(ang), cy + R * .93 * math.sin(ang))
    d.line([p1, p2], fill=INK, width=int(16 * SS)); d.line([p1, p2], fill=(250, 250, 252), width=int(9 * SS))
    glow_dot(glow, p2, 8 * SS, (255, 80, 60), 0.6 + glowk)
    return bloom(img, glow, 8, 24)

def insert_stalk(st, lit=1.0):
    img = slate_bg((66, 60, 90), (48, 42, 70))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    y = IH * .5 + math.sin(st * 3) * 6 * SS
    d.rounded_rectangle([IW * .20, y - IH * .13, IW * 1.05, y + IH * .13], radius=int(IH * .12), fill=(30, 30, 36), outline=INK, width=int(5 * SS))
    d.arc([IW * .56, y - IH * .11, IW * .66, y + IH * .11], 270, 90, fill=(244, 244, 248), width=int(6 * SS))
    text_c(d, IW * .72, y - IH * .035, "AUTO", IH * .075, (120, 255, 170) if lit else (240, 240, 245), FONT_B)
    text_c(d, IW * .72, y + IH * .055, "OFF", IH * .06, (240, 240, 245), FONT_B)
    d.polygon([(IW * .575, y - IH * .01), (IW * .595, y - IH * .035), (IW * .595, y + IH * .015)], fill=(244, 244, 248))
    # headlight icon
    d.ellipse([IW * .68, y - IH * .105, IW * .70, y - IH * .075], outline=(240, 240, 245), width=int(4 * SS))
    glow_dot(glow, (IW * .75, y - IH * .035), 16 * SS, (90, 255, 160), 0.6 * lit)
    # hand holding the stalk end
    ink_ellipse(img, [IW * -.10, y - IH * .30, IW * .42, y + IH * .30], SKIN, 5)
    for i in range(3):
        d.arc([IW * .22, y - IH * .22 + i * IH * .13, IW * .44, y - IH * .04 + i * IH * .13], 270, 90, fill=INK, width=int(4 * SS))
    ink_poly(img, [(0, y + IH * .26), (IW * .25, y + IH * .3), (IW * .2, IH), (0, IH)], HOOD, 4)
    return bloom(img, glow, 8, 24)

def insert_signal(st):
    img = slate_bg((54, 62, 70), (36, 42, 50))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    on = int(st * 3) % 2 == 0
    pts = [(IW * .42, IH * .5), (IW * .55, IH * .22), (IW * .55, IH * .38), (IW * .66, IH * .38), (IW * .66, IH * .62), (IW * .55, IH * .62), (IW * .55, IH * .78)]
    pts = [(IW - x + IW * .0, y) for x, y in pts]   # right arrow
    col = (40, 240, 150) if on else (20, 80, 60)
    d.polygon(pts, fill=col, outline=INK)
    if on:
        for p in pts: pass
        glow_dot(glow, (IW * .5, IH * .5), 90 * SS, (40, 240, 150), 1.0)
    d.arc([IW * -.3, IH * .1, IW * .5, IH * 1.4], 280, 340, fill=(244, 244, 248), width=int(12 * SS))
    return bloom(img, glow, 10, 30)

def insert_pedal(st, u, brake=False):
    img = slate_bg((60, 64, 72), (44, 46, 54))
    d = ImageDraw.Draw(img)
    ink_poly(img, [(0, IH * .55), (IW * .55, IH * .62), (IW * .6, IH), (0, IH)], (52, 54, 60), 3)
    if brake:
        pd = [(IW * .30, IH * .26), (IW * .82, IH * .20), (IW * .90, IH * .80), (IW * .38, IH * .90)]
    else:
        pd = [(IW * .36, IH * .22), (IW * .56, IH * .20), (IW * .74, IH * .88), (IW * .50, IH * .94)]
    ink_poly(img, pd, (140, 146, 158), 4)
    for i in range(1, 7):
        t = i / 7
        a = (lerp(pd[0][0], pd[3][0], t), lerp(pd[0][1], pd[3][1], t)); b = (lerp(pd[1][0], pd[2][0], t), lerp(pd[1][1], pd[2][1], t))
        d.line([a, b], fill=(96, 100, 112), width=int(5 * SS))
    k = ease(u) if not brake else 1 - 0.3 * math.exp(-u * 5)
    ox = IW * (.04 + .06 * k)
    oy = IH * (.02 - .10 * k) + (IH * -.14 * math.sin(clamp(u) * math.pi) if not brake else 0)
    shoe = [(IW * .62 + ox, IH * .30 + oy), (IW * 1.05 + ox, IH * .10 + oy), (IW * 1.05 + ox, IH * .78 + oy), (IW * .70 + ox, IH * .92 + oy), (IW * .55 + ox, IH * .70 + oy)]
    ink_poly(img, shoe, (230, 228, 220), 5)
    ink_poly(img, [(IW * .55 + ox, IH * .70 + oy), (IW * .70 + ox, IH * .92 + oy), (IW * 1.05 + ox, IH * .78 + oy), (IW * 1.05 + ox, IH * .70 + oy), (IW * .70 + ox, IH * .80 + oy)], (224, 110, 30), 4)
    return img

def insert_exhaust(st, pops):
    img = slate_bg((40, 40, 48), (22, 22, 28))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    gpoly(img, [(0, IH * .52), (IW, IH * .5), (IW, IH * .98), (0, IH)], (112, 24, 32), (50, 10, 16))
    gpoly(img, [(0, IH * .88), (IW, IH * .86), (IW, IH), (0, IH)], (20, 20, 24), (10, 10, 12))
    for sd in (-1, 1):
        cx, cy = IW * (.5 + sd * .20), IH * .66
        for k in range(2):
            ex = cx + (k - .5) * IW * .13 * sd
            gpoly(img, [(ex - IW * .06, cy - IH * .09), (ex + IW * .06, cy - IH * .09), (ex + IW * .06, cy + IH * .09), (ex - IW * .06, cy + IH * .09)], (200, 204, 214), (90, 96, 112))
            d.ellipse([ex - IW * .055, cy - IH * .085, ex + IW * .055, cy + IH * .085], fill=(10, 10, 14), outline=(170, 176, 190), width=int(6 * SS))
    for tp in pops:
        a = math.exp(-abs(st - tp) * 14) if st >= tp - 0.02 else 0
        if a > 0.05:
            for sd in (-1, 1):
                for k in range(2):
                    p = (IW * (.5 + sd * .20) + (k - .5) * IW * .13 * sd, IH * .66)
                    disc(glow, p, IH * .25 * a, (255, 150, 30), 140 * a); disc(glow, p, IH * .14 * a, (255, 220, 120), 230 * a)
    return bloom(img, glow, 10, 36)

def rear_close(t, dist, lights, hazard=0.0, flash=0.0, kind="suv", shake=(0, 0)):
    cz = SPEED * t
    img, glow, v = night(cz, 1, 0.0, 0.95, 0.50)
    veh_rear(img, glow, v, 0.0, cz + dist, kind, lights, hazard)
    if flash > 0:
        glow_dot(glow, (IW * .5, IH * .12), IW * .22, (255, 255, 255), flash * 2.4)
    img = bloom(img, glow, 12, 44)
    if flash > 0:
        img = Image.blend(img, Image.new("RGB", img.size, (255, 255, 255)), clamp(flash * .9))
    return img

def road_far(t, gan_dz, pulse):
    cz = SPEED * t
    img, glow, v = night(cz, 1, 0.0, 1.4, 0.46, 0.8)
    gantry(img, glow, v, cz + gan_dz, pulse)
    return bloom(img, glow, 10, 34)

# ---------- side-profile passes ----------
def car_side(img, glow, cx, by, L, kind, facing=1, lights=1.0):
    s = L / 4.5
    body = KINDS[kind]["body"]
    def X(m): return cx + facing * m * s
    def Y(m): return by - m * s
    for wx in (-1.35, 1.4):
        pass
    lower = [(X(-2.25), Y(.35)), (X(2.25), Y(.35)), (X(2.3), Y(.78)), (X(1.8), Y(.98)), (X(-2.25), Y(.98))]
    gpoly(img, lower, shade(body, 1.2), shade(body, .55))
    cab = [(X(-1.6), Y(.98)), (X(-1.15), Y(1.62)), (X(.95), Y(1.62)), (X(1.55), Y(.98))]
    gpoly(img, cab, shade(body, .95), shade(body, .5))
    win = [(X(-1.42), Y(1.02)), (X(-1.05), Y(1.52)), (X(.85), Y(1.52)), (X(1.38), Y(1.02))]
    gpoly(img, win, (24, 32, 58), (8, 10, 22))
    d = ImageDraw.Draw(img)
    for wx in (-1.4, 1.45):
        d.ellipse([X(wx) - .40 * s, Y(.8), X(wx) + .40 * s, Y(0)], fill=(8, 8, 10))
        d.ellipse([X(wx) - .22 * s, Y(.6), X(wx) + .22 * s, Y(.2)], fill=(150, 156, 170))
    glow_dot(glow, (X(2.22), Y(.7)), .12 * s, (240, 248, 255), lights)
    glow_dot(glow, (X(-2.2), Y(.74)), .10 * s, (255, 40, 30), lights)

def side_bg(st, speed_px, flashers=0.0, still_suv=False):
    img, glow = canvas()
    v = View(0, 1.5, 0, 1, 0.52, 0.9)
    sky_hills(img, glow, v)
    gpoly(img, [(0, IH * .52), (IW, IH * .52), (IW, IH), (0, IH)], (10, 14, 20), (6, 8, 12))
    gpoly(img, [(0, IH * .78), (IW, IH * .78), (IW, IH), (0, IH)], (36, 40, 52), (22, 24, 32))
    gpoly(img, [(0, IH * .70), (IW, IH * .70), (IW, IH * .74), (0, IH * .74)], (150, 156, 176), (110, 116, 136))
    d = ImageDraw.Draw(img)
    for k in range(-2, 6):
        x = (k * IW * .55 - st * speed_px) % (IW * 3.3) - IW * .6
        d.line([(x, IH * .72), (x, IH * .18)], fill=(54, 60, 78), width=int(10 * SS))
        d.line([(x, IH * .18), (x + IW * .06, IH * .18)], fill=(54, 60, 78), width=int(8 * SS))
        glow_dot(glow, (x + IW * .06, IH * .185), 18 * SS, (255, 196, 96), 1.0)
    return img, glow

def pass_ext(t, st, dur, kind, left=True, still=False):
    u = clamp(st / dur)
    img, glow = side_bg(st, IW * 6.0)
    L = IW * .64
    cx = lerp(IW * 1.35, -IW * .35, ease(u)) if left else lerp(-IW * .35, IW * 1.35, ease(u))
    if still:
        ImageDraw.Draw(img)
        pb = (IW * .80, IH * .80)
        car_side(img, glow, pb[0], pb[1], IW * .30, "suv", 1, 0.3)
        on = int(st * 6) % 2
        for sd, c in ((0, (255, 40, 40)), (1, (50, 90, 255))):
            glow_dot(glow, (pb[0] + (sd - .5) * IW * .08, pb[1] - IH * .12), 16 * SS, c, 1.4 if on == sd else .3)
    bg = bloom(img, glow, 8, 24)
    bg = motion_blur(bg, int(IW * .16))
    img2, glow2 = bg.copy(), Image.new("RGBA", bg.size, (0, 0, 0, 0))
    car = Image.new("RGB", bg.size, (0, 0, 0)); cg = Image.new("RGBA", bg.size, (0, 0, 0, 0))
    car_side(img2, cg, cx, IH * .84, L, kind, -1 if left else 1, 1.0)
    fin = bloom(img2, cg, 10, 30)
    fin = motion_blur(fin, int(IW * .05), 7) if 0.15 < u < 0.85 else fin
    return fin

# ---------- mirror shots ----------
def rear_scene(t, items, truck=None):
    cz = SPEED * t
    img, glow, v = night(cz, -1, 0.0, 1.25, 0.46, 1.15)
    for it in sorted(items, key=lambda a: -a["dz"]):
        veh_front(img, glow, v, it.get("x", 0.0), cz - it["dz"], it.get("kind", "suv"), it.get("beam", 1.0), it.get("truck", False))
    return bloom(img, glow, 14, 46, 1.0)

def build_shot(i, t, st, dur):
    """i: 1-based shot id. Returns (image, shake(x,y)px, zoom)."""
    u = clamp(st / dur)
    shake = (0.0, 0.0); zoom = 1.0 + 0.03 * st
    if i == 1:
        beam = 1.0 if (st * 5) % 1 < .58 else 0.2
        img = interior_mirror(rear_scene(t, [dict(dz=lerp(7.5, 6.2, u), beam=beam)]))
        zoom = 1.0 + 0.05 * st
    elif i == 2:
        g = ease((st - .8) / .2) if st > .8 else 0
        img = face_shot(t, "cu", "calm", .46, look=(.9 * g, -.7 * g), blink=(st % 1.1) < .07)
    elif i == 3:
        w = 0.06 * (1 if (t * 6) % 1 < .5 else 0)
        img = pov(t, [], wash=w, wheel=.1 * math.sin(st * 2))
    elif i == 4:
        img = insert_stalk(st, 1.0)
    elif i == 5:
        img = side_mirror(rear_scene(t, [dict(x=lerp(.4, 2.6, ease(u)), dz=lerp(6.0, 3.4, u), beam=1.0)]))
        zoom = 1.0 + 0.06 * st
    elif i == 6:
        img = face_shot(t, "wide", "worried", .30, look=(.8, -.4), mouth=ease(u), bob=math.sin(st * 6) * 3 * SS, wide=True)
        if st < .5:
            pass
    elif i == 7:
        img = pass_ext(t, st, dur, "suv", left=True)
        zoom = 1.0
    elif i == 8:
        x = lerp(3.6, 0.0, ease(u)); dz = lerp(5.5, 10.5, ease(u))
        img = pov(t, [dict(dz=dz, x=x, lights=.45 + .2 * u)], wheel=.08)
        shake = (math.sin(t * 80) * 4 * SS * (1 - u), 0)
    elif i == 9:
        img = insert_pedal(st, u)
    elif i == 10:
        k = ease(clamp((st - .15) / .12))
        img = rear_close(t, 3.4, .35 + .65 * k)
        shake = (math.sin(t * 90) * 6 * SS * math.exp(-st * 6) * k, math.cos(t * 70) * 8 * SS * math.exp(-st * 6) * k)
        zoom = 1.0 + 0.04 * st
    elif i == 11:
        img = insert_pedal(st, u, brake=True)
        shake = (0, math.sin(st * 60) * 6 * SS * math.exp(-st * 5))
    elif i == 12:
        img = face_shot(t, "cu", "shock", .46, look=(0, 0), mouth=.55 + .45 * math.sin(clamp(st * 4)), pop=.03 * math.exp(-st * 6))
        shake = (math.sin(t * 100) * 10 * SS * math.exp(-st * 7), math.cos(t * 83) * 10 * SS * math.exp(-st * 7))
    elif i == 13:
        img = pov(t, [dict(dz=lerp(8.0, 30.0, ease(u)), lights=lerp(1.0, .45, u))], wheel=.05)
    elif i == 14:
        img = face_shot(t, "cu", "angry", .46, look=(.3, 0), bob=math.sin(st * 4) * 2 * SS)
    elif i == 15:
        img = insert_signal(st)
    elif i == 16:
        img = road_far(t, lerp(150, 105, u), .5 + .5 * math.sin(st * 8))
    elif i == 17:
        img = pov(t, [dict(dz=lerp(36, 72, ease(u)), lights=.5)], gan=(lerp(120, 90, u), .5 + .5 * math.sin(st * 8)), wheel=0)
    elif i == 18:
        img = insert_exhaust(st, [.45, .85])
    elif i == 19:
        img = insert_speedo(st)
    elif i == 20:
        img = face_shot(t, "cu", "smug", .46, look=(.2, 0), bob=math.sin(st * 3) * 2 * SS)
    elif i == 21:
        img = insert_exhaust(st, [.25, .6])
        shake = (math.sin(t * 90) * 5 * SS, math.cos(t * 70) * 5 * SS)
    elif i == 22:
        img = road_far(t, lerp(70, 46, u), .5 + .5 * math.sin(st * 14))
    elif i == 23:
        dz = lerp(58, 44, ease(u))
        gz = 46
        img = pov(t, [dict(dz=dz, lights=.7)], gan=(gz, 1.0 if u > .8 else .5))
    elif i == 24:
        fl = math.exp(-st * 5) * 1.0
        img = rear_close(t, 8.0, .5, flash=fl)
        zoom = 1.0 + .04 * st
    elif i == 25:
        fl = math.exp(-st * 5) * .85
        img = rear_close(t, 7.0, .8, flash=fl)
    elif i == 26:
        mood = "smug" if u < .35 else "shock"
        img = face_shot(t, "cu", mood, .46, look=(.2, 0), mouth=ease((u - .35) / .15) if u >= .35 else 0, pop=.04 * math.exp(-(st - .6) * 8) if st > .6 else 0)
        shake = (math.sin(t * 100) * 8 * SS * math.exp(-max(st - .63, 0) * 8) * (1 if st > .63 else 0), 0)
    elif i == 27:
        hz = 1.0 if int(st * 3) % 2 == 0 else .1
        img = pov(t, [dict(dz=lerp(45, 30, ease(u)), lights=1.0, hazard=hz)], wheel=0)
    elif i == 28:
        img = insert_speedo(st, glowk=.4 * (1 if int(st * 3) % 2 == 0 else 0))
    elif i == 29:
        img = insert_signal(st)
    elif i == 30:
        bar = 1.0 if int(st * 5) % 2 == 0 else 0.0
        img = pov(t, [dict(dz=lerp(64, 38, ease(u)), kind="patrol", lights=.4, bar=bar, x=3.2),
                      dict(dz=lerp(48, 24, ease(u)), x=5.2, lights=.3, hazard=1.0 if int(st * 3) % 2 == 0 else .1)], wheel=0)
    elif i == 31:
        img = pass_ext(t, st, dur, "hatch", left=False, still=True)
    elif i == 32:
        img = insert_stalk(st, 1.0)
    elif i == 33:
        img = face_shot(t, "wide", "smug", .30, look=(.1, 0), bob=math.sin(st * 2) * 3 * SS, wide=True)
    elif i == 34:
        beam = 1.0 if (st * 6) % 1 < .6 else .3
        img = interior_mirror(rear_scene(t, [dict(dz=lerp(14, 8.5, u), truck=True, beam=beam)]))
        zoom = 1.0 + .08 * st
        shake = (math.sin(t * 60) * 3 * SS, 0)
    elif i == 35:
        img = side_mirror(rear_scene(t, [dict(dz=lerp(10, 6, u), truck=True, beam=1.0, x=0.6)]))
        zoom = 1.0 + .06 * st
        shake = (math.sin(t * 70) * 5 * SS, math.cos(t * 60) * 5 * SS)
    elif i == 36:
        img = pov(t, [], wash=ease(u) * .85, wheel=0)
        shake = (math.sin(t * 90) * 5 * SS * u, math.cos(t * 70) * 5 * SS * u)
    else:  # 37
        img = face_shot(t, "cu", "shock", .46, look=(0, 0), mouth=1.0, pop=.04 * math.exp(-st * 5), bob=0)
        shake = (math.sin(t * 100) * 10 * SS * math.exp(-st * 6), math.cos(t * 83) * 10 * SS * math.exp(-st * 6))
        zoom = 1.0 + .012 * st
    return img, shake, zoom

def crop_window(img, shake, zoom):
    bw, bh = W * SS / zoom, H * SS / zoom
    cx, cy = IW / 2 + shake[0], IH / 2 + shake[1]
    return img.resize((W, H), Image.LANCZOS, box=(cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2))

def frame(n):
    t = n / FPS
    idx = 0
    for k, s in enumerate(SH):
        if s["start"] <= t + 1e-9: idx = k
    s = SH[idx]
    img, shake, zoom = build_shot(s["id"], t, t - s["start"], s["dur"])
    win = crop_window(vignette(img, .35), shake, zoom)
    out = Image.new("RGB", (OUT_W, OUT_H), (0, 0, 0))
    out.paste(win, (0, WIN_Y))
    d = ImageDraw.Draw(out)
    text_c(d, OUT_W / 2, WIN_Y - 150, TITLE[0], 74, (255, 255, 255), FONT_X)
    text_c(d, OUT_W / 2, WIN_Y - 66, TITLE[1], 74, (255, 255, 255), FONT_X)
    text_c(d, OUT_W / 2, WIN_Y + H + 80, CAPTION, 56, (255, 255, 255), FONT_B)
    return out

if __name__ == "__main__":
    od = sys.argv[1]; os.makedirs(od, exist_ok=True)
    a, b = int(sys.argv[2]), int(sys.argv[3])
    for n in range(a, b):
        frame(n).save(os.path.join(od, f"f{n:04d}.png"))
