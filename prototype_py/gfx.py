"""Low-level drawing helpers for the road Short (original look, reference-grade structure:
smooth-shaded hazy 3D road + flat outlined 2D interior/faces)."""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 608
SS = 2
MARG = 40
IW, IH = (W + 2 * MARG) * SS, (H + 2 * MARG) * SS
INK = (14, 14, 18)
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_B = os.path.join(HERE, "fonts/Poppins-Bold.ttf")
FONT_X = os.path.join(HERE, "fonts/Poppins-ExtraBold.ttf")

def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def lerp(a, b, t): return a + (b - a) * t
def ease(t): t = clamp(t); return t * t * (3 - 2 * t)
def mix(c0, c1, t): return tuple(int(lerp(a, b, t)) for a, b in zip(c0, c1))
def shade(c, k): return tuple(int(clamp(v * k, 0, 255)) for v in c)

def canvas():
    return Image.new("RGB", (IW, IH), (0, 0, 0)), Image.new("RGBA", (IW, IH), (0, 0, 0, 0))

def gpoly(img, pts, c0, c1=None, outline=False, lw=3):
    """Polygon with a vertical gradient c0 (top) -> c1 (bottom)."""
    if c1 is None: c1 = c0
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    x0, y0 = max(int(min(xs)) - 1, 0), max(int(min(ys)) - 1, 0)
    x1, y1 = min(int(max(xs)) + 2, img.size[0]), min(int(max(ys)) + 2, img.size[1])
    if x1 <= x0 or y1 <= y0: return
    w, h = x1 - x0, y1 - y0
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).polygon([(x - x0, y - y0) for x, y in pts], fill=255)
    if c0 == c1:
        layer = Image.new("RGB", (w, h), c0)
    else:
        t = np.linspace(0, 1, h)[:, None, None]
        arr = np.array(c0, float)[None, None, :] * (1 - t) + np.array(c1, float)[None, None, :] * t
        layer = Image.fromarray(np.broadcast_to(arr, (h, w, 3)).astype(np.uint8))
    img.paste(layer, (x0, y0), mask)
    if outline:
        ImageDraw.Draw(img).line(list(pts) + [pts[0]], fill=INK, width=int(lw * SS), joint="curve")

def disc(layer, p, r, c, a):
    ImageDraw.Draw(layer).ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=c + (int(a),))

def glow_dot(g, p, r, c, k=1.0):
    disc(g, p, r * 5.0, c, 22 * k); disc(g, p, r * 2.6, c, 55 * k); disc(g, p, r * 1.4, c, 120 * k)
    disc(g, p, r * 0.7, (255, 255, 255) if sum(c) > 500 else c, 255 * clamp(k))

def bloom(img, glow, r1=10, r2=34, k2=0.8):
    a = glow.filter(ImageFilter.GaussianBlur(r1 * SS))
    b = glow.filter(ImageFilter.GaussianBlur(r2 * SS))
    base = img.convert("RGBA")
    base.alpha_composite(a)
    if k2 > 0:
        b2 = b.copy(); b2.putalpha(b.getchannel("A").point(lambda v: int(v * k2)))
        base.alpha_composite(b2)
    return base.convert("RGB")

_vig = {}
def vignette(img, strength=0.35):
    key = (img.size, strength)
    if key not in _vig:
        w, h = img.size
        y, x = np.mgrid[0:h, 0:w]
        r = np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2)
        _vig[key] = (1 - strength * np.clip(r - 0.45, 0, 1.2) ** 1.4)[:, :, None]
    return Image.fromarray(np.clip(np.asarray(img).astype(np.float32) * _vig[key], 0, 255).astype(np.uint8))

def motion_blur(img, px, n=9):
    a = np.asarray(img).astype(np.float32)
    acc = np.zeros_like(a)
    for i in range(n):
        s = int((i / (n - 1) - 0.5) * px)
        acc += np.roll(a, s, axis=1)
    return Image.fromarray((acc / n).astype(np.uint8))

def text_c(d, cx, cy, s, size, fill=(255, 255, 255), font=FONT_B):
    f = ImageFont.truetype(font, int(size))
    bb = d.textbbox((0, 0), s, font=f)
    d.text((cx - (bb[2] - bb[0]) / 2 - bb[0], cy - (bb[3] - bb[1]) / 2 - bb[1]), s, font=f, fill=fill)

# ---------------- perspective view ----------------
class View:
    def __init__(self, camx, camy, camz, dirn=1, horizon=0.42, f=0.95):
        self.cx, self.cy, self.cz, self.dirn = camx, camy, camz, dirn
        self.hy = IH * horizon
        self.f = f * IW
    def dz(self, z): return (z - self.cz) if self.dirn > 0 else (self.cz - z)
    def p(self, x, y, z):
        d = max(self.dz(z), 0.4)
        return (IW / 2 + self.f * (x - self.cx) / d, self.hy + self.f * (self.cy - y) / d)
    def s(self, z): return self.f / max(self.dz(z), 0.4)   # px per metre

# ---------------- night road scene ----------------
def sky_hills(img, glow, v, warm=0.0):
    d = ImageDraw.Draw(img)
    hy = int(v.hy)
    for y in range(0, hy + 6, 4):
        t = y / max(hy, 1)
        c = mix((5, 8, 30), (22, 40, 84), t ** 1.4)
        d.rectangle([0, y, IW, y + 4], fill=c)
    rnd = np.random.default_rng(11)
    for _ in range(70):
        x, y = rnd.random() * IW, rnd.random() * hy * 0.75
        r = (rnd.random() * 1.3 + 0.4) * SS
        d.ellipse([x - r, y - r, x + r, y + r], fill=(190, 205, 240))
    for layer, (amp, c0, c1) in enumerate([(70, (12, 18, 42), (6, 9, 24)), (46, (7, 11, 28), (3, 5, 14))]):
        pts = [(0, v.hy + 40 * SS)]
        for x in range(0, IW + 40, 20):
            yy = v.hy - amp * SS * (0.5 + 0.35 * math.sin(x * 0.0034 * (1 + layer * 0.6) + 2.1 * layer + v.cx * 0.01)
                                    + 0.15 * math.sin(x * 0.011 + layer)) + 6 * SS
            pts.append((x, yy))
        pts.append((IW, v.hy + 40 * SS))
        gpoly(img, pts, c0, c1)
    # horizon haze glow
    disc(glow, (IW / 2, v.hy), IW * 0.55, (50, 80, 150), 26)
    disc(glow, (IW / 2, v.hy), IW * 0.30, (90, 110, 170), 22)

def road_world(img, glow, v, lights_on=True, pulse=0.0):
    d = ImageDraw.Draw(img)
    cz = v.cz
    z0, z1 = (cz + 0.8, cz + 240) if v.dirn > 0 else (cz - 0.8, cz - 240)
    gpoly(img, [(0, v.hy), (IW, v.hy), (IW, IH), (0, IH)], (10, 14, 22), (6, 8, 12))
    L, R = -5.4, 5.4
    road = [v.p(L, 0, z0), v.p(R, 0, z0), v.p(R, 0, z1), v.p(L, 0, z1)]
    gpoly(img, road, (40, 46, 64), (22, 24, 32))
    for x in (L + 0.22, R - 0.22):
        d.polygon([v.p(x - .07, 0, z0), v.p(x + .07, 0, z0), v.p(x + .07, 0, z1), v.p(x - .07, 0, z1)], fill=(150, 156, 176))
    k0 = int(math.floor(min(z0, z1) / 12)) - 1
    for k in range(k0, k0 + 24):
        za, zb = k * 12.0, k * 12.0 + 4.0
        if max(v.dz(za), v.dz(zb)) < 0.9: continue
        for x in (-1.8, 1.8):
            d.polygon([v.p(x - .08, 0, za), v.p(x + .08, 0, za), v.p(x + .08, 0, zb), v.p(x - .08, 0, zb)], fill=(176, 182, 204))
    # guardrail
    for side in (-1, 1):
        x = side * 6.3
        for h0, h1, c in ((0.55, 0.70, (120, 126, 146)), (0.70, 0.88, (172, 178, 198))):
            gpoly(img, [v.p(x, h0, z0), v.p(x, h0, z1), v.p(x, h1, z1), v.p(x, h1, z0)], c, shade(c, .85))
    ks = range(int(math.floor(min(z0, z1) / 4)) - 1, int(math.floor(max(z0, z1) / 4)) + 2)
    for k in sorted(ks, key=lambda k: -abs(v.dz(k * 4.0))):
        z = k * 4.0
        if v.dz(z) < 0.9 or v.dz(z) > 220: continue
        for side in (-1, 1):
            a, b = v.p(side * 6.3, 0, z), v.p(side * 6.3, 0.9, z)
            d.line([a, b], fill=(80, 86, 104), width=max(1, int(v.s(z) * 0.07)))
            if k % 2 == 0:   # reflector catching light
                r = v.p(side * 6.3, 0.78, z)
                dd = max(2, v.s(z) * 0.09)
                d.ellipse([r[0] - dd, r[1] - dd * .6, r[0] + dd, r[1] + dd * .6], fill=(236, 226, 190))
    # lamps
    for k in range(int(math.floor(min(z0, z1) / 40)) - 1, int(math.floor(max(z0, z1) / 40)) + 2):
        z = k * 40.0 + 10
        if v.dz(z) < 1.8 or v.dz(z) > 230: continue
        x = -7.4 if k % 2 == 0 else 7.4
        base, top = v.p(x, 0, z), v.p(x, 9.0, z)
        wd = max(2, int(v.s(z) * 0.22))
        d.line([base, top], fill=(54, 60, 78), width=wd)
        arm = v.p(x * 0.62, 9.0, z)
        d.line([top, arm], fill=(54, 60, 78), width=max(2, int(wd * .7)))
        r = max(3, v.s(z) * 0.32)
        glow_dot(glow, arm, r, (255, 196, 96), 1.0)
        pc = v.p(x * 0.25, 0, z)
        rr = max(10, v.s(z) * 5.5)
        ImageDraw.Draw(glow).ellipse([pc[0] - rr * 1.7, pc[1] - rr * .26, pc[0] + rr * 1.7, pc[1] + rr * .26], fill=(255, 190, 90, 34))
    # our headlight wash on the road (forward view only)
    if lights_on and v.dirn > 0:
        a, b = v.p(-2.2, 0, cz + 2), v.p(2.2, 0, cz + 2)
        c, e = v.p(-4.6, 0, cz + 38), v.p(4.6, 0, cz + 38)
        ImageDraw.Draw(glow).polygon([a, b, e, c], fill=(190, 196, 170, 30))
        c2, e2 = v.p(-2.6, 0, cz + 18), v.p(2.6, 0, cz + 18)
        ImageDraw.Draw(glow).polygon([a, b, e2, c2], fill=(210, 214, 180, 26))

def gantry(img, glow, v, z, pulse=0.0, flash=0.0):
    """Speed-camera gantry: posts, beam, sign boards, camera box with LED."""
    d = ImageDraw.Draw(img)
    for x in (-7.2, 7.2):
        gpoly(img, [v.p(x - .22, 0, z), v.p(x + .22, 0, z), v.p(x + .22, 7.2, z), v.p(x - .22, 7.2, z)], (60, 66, 84), (40, 44, 58))
    gpoly(img, [v.p(-7.4, 7.2, z), v.p(7.4, 7.2, z), v.p(7.4, 6.5, z), v.p(-7.4, 6.5, z)], (74, 80, 100), (46, 50, 66))
    for x0, x1 in ((-5.0, -1.6), (1.6, 5.0)):
        gpoly(img, [v.p(x0, 6.4, z), v.p(x1, 6.4, z), v.p(x1, 4.5, z), v.p(x0, 4.5, z)], (20, 90, 70), (14, 60, 48))
        a, b = v.p((x0 + x1) / 2 - .9, 5.45, z), v.p((x0 + x1) / 2 + .9, 5.45, z)
        d.line([a, b], fill=(224, 236, 230), width=max(1, int(v.s(z) * 0.12)))
        d.polygon([(b[0], b[1]), (b[0] - v.s(z) * .45, b[1] - v.s(z) * .3), (b[0] - v.s(z) * .45, b[1] + v.s(z) * .3)], fill=(224, 236, 230))
    cam = v.p(0, 6.5, z)
    s = v.s(z)
    gpoly(img, [(cam[0] - s * .6, cam[1]), (cam[0] + s * .6, cam[1]), (cam[0] + s * .6, cam[1] + s * .5), (cam[0] - s * .6, cam[1] + s * .5)], (30, 32, 40), (18, 20, 26))
    led = (cam[0], cam[1] + s * .25)
    glow_dot(glow, led, max(2, s * .12), (255, 40, 40), 0.5 + 0.5 * pulse)
    if flash > 0:
        glow_dot(glow, led, max(6, s * .7), (255, 255, 255), flash * 2.0)

# ---------------- vehicles ----------------
KINDS = {
    "suv": dict(w=2.0, hb=0.30, hl=1.08, ht=1.80, gw=0.84, body=(118, 22, 30)),
    "hatch": dict(w=1.72, hb=0.28, hl=0.98, ht=1.50, gw=0.86, body=(222, 168, 26)),
    "patrol": dict(w=1.95, hb=0.30, hl=1.04, ht=1.48, gw=0.82, body=(24, 28, 44)),
    "dark": dict(w=1.9, hb=0.28, hl=0.98, ht=1.40, gw=0.80, body=(16, 18, 26)),
}

def veh_rear(img, glow, v, x, z, kind="suv", lights=0.45, hazard=0.0, bar=None):
    """Vehicle seen from behind (object ahead of the camera). Smooth shaded, no outlines."""
    k = KINDS[kind]; s = v.s(z)
    bx, by = v.p(x, 0, z)
    hw = k["w"] / 2 * s
    d = ImageDraw.Draw(img)
    # ground shadow
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([bx - hw * 1.15, by - s * .10, bx + hw * 1.15, by + s * .16], fill=(0, 0, 0, 120))
    img.paste(sh.convert("RGB"), (0, 0), sh.getchannel("A"))
    body = k["body"]
    yb, yl, yt = by - k["hb"] * s, by - k["hl"] * s, by - k["ht"] * s
    # wheels
    for sd in (-1, 1):
        wx = bx + sd * hw * .72
        d.ellipse([wx - s * .30, by - s * .50, wx + s * .30, by + s * .02], fill=(8, 8, 10))
    # lower body
    gpoly(img, [(bx - hw, yb), (bx + hw, yb), (bx + hw * .98, yl), (bx - hw * .98, yl)], shade(body, 1.18), shade(body, .62))
    # bumper
    gpoly(img, [(bx - hw, yb - s * .14), (bx + hw, yb - s * .14), (bx + hw * .98, yb + s * .02), (bx - hw * .98, yb + s * .02)], shade(body, .5), shade(body, .3))
    # greenhouse
    gw = hw * k["gw"]
    gpoly(img, [(bx - gw, yl), (bx + gw, yl), (bx + gw * .80, yt), (bx - gw * .80, yt)], shade(body, .95), shade(body, .55))
    ins = gw * .12
    gpoly(img, [(bx - gw + ins, yl - s * .06), (bx + gw - ins, yl - s * .06), (bx + gw * .80 - ins, yt + s * .10), (bx - gw * .80 + ins, yt + s * .10)], (18, 24, 44), (6, 8, 18))
    d.line([(bx - gw * .35, yl - s * .1), (bx - gw * .10, yt + s * .14)], fill=(70, 84, 120), width=max(1, int(s * .03)))
    # lamps
    lc = mix((90, 8, 10), (255, 36, 28), lights)
    ly = by - 0.80 * s
    for sd in (-1, 1):
        x0, x1 = bx + sd * hw * .52, bx + sd * hw * .96
        gpoly(img, [(min(x0, x1), ly - s * .09), (max(x0, x1), ly - s * .09), (max(x0, x1), ly + s * .09), (min(x0, x1), ly + s * .09)], lc, shade(lc, .8))
        glow_dot(glow, ((x0 + x1) / 2, ly), max(2, s * .12), (255, 40, 30), 0.35 + 0.85 * lights)
    if lights > 0.7:
        d.rectangle([bx - hw * .52, ly - s * .03, bx + hw * .52, ly + s * .03], fill=mix((120, 10, 10), (255, 60, 40), lights))
    # plate
    d.rectangle([bx - s * .26, by - s * .66, bx + s * .26, by - s * .50], fill=(196, 198, 186))
    if hazard > 0:
        for sd in (-1, 1):
            glow_dot(glow, (bx + sd * hw * .86, by - 0.97 * s), max(2, s * .10), (255, 170, 20), hazard)
    if kind == "patrol" and bar is not None:
        bw = hw * .8
        yy = yt - s * .08
        for sd, c in ((-1, (255, 40, 40)), (1, (50, 90, 255))):
            on = bar if sd < 0 else 1 - bar
            gpoly(img, [(bx + (0 if sd > 0 else -bw), yy - s * .1), (bx + (bw if sd > 0 else 0), yy - s * .1), (bx + (bw if sd > 0 else 0), yy + s * .04), (bx + (0 if sd > 0 else -bw), yy + s * .04)], shade(c, .4 + .6 * on))
            glow_dot(glow, (bx + sd * bw * .5, yy), max(3, s * .3), c, 0.2 + 1.4 * on)
    return (bx, by, s)

def veh_front(img, glow, v, x, z, kind="suv", beam=1.0, truck=False):
    """Vehicle seen from the front (object behind us, seen in a mirror)."""
    s = v.s(z)
    bx, by = v.p(x, 0, z)
    d = ImageDraw.Draw(img)
    if truck:
        hw = 1.3 * s
        top = by - 3.5 * s
        gpoly(img, [(bx - hw, by - .35 * s), (bx + hw, by - .35 * s), (bx + hw, top), (bx - hw, top)], (44, 62, 54), (18, 26, 24))
        gpoly(img, [(bx - hw * .9, by - 1.6 * s), (bx + hw * .9, by - 1.6 * s), (bx + hw * .9, by - 2.7 * s), (bx - hw * .9, by - 2.7 * s)], (14, 20, 34), (6, 8, 16))
        for i in range(5):
            xx = bx - hw * .8 + i * hw * .4
            d.line([(xx, by - .7 * s), (xx, by - 1.4 * s)], fill=(10, 14, 16), width=max(2, int(s * .06)))
        for sd in (-1, 1):
            p = (bx + sd * hw * .72, by - 1.0 * s)
            glow_dot(glow, p, max(3, s * .24), (255, 250, 230), beam)
        for sd in (-1, 1):
            d.ellipse([bx + sd * hw * .8 - s * .35, by - .55 * s, bx + sd * hw * .8 + s * .35, by + .02], fill=(6, 6, 8))
        return
    k = KINDS[kind]
    hw = k["w"] / 2 * s
    body = k["body"]
    yb, yl, yt = by - k["hb"] * s, by - k["hl"] * s, by - k["ht"] * s
    for sd in (-1, 1):
        wx = bx + sd * hw * .72
        d.ellipse([wx - s * .30, by - s * .50, wx + s * .30, by + s * .02], fill=(6, 6, 8))
    gpoly(img, [(bx - hw, yb), (bx + hw, yb), (bx + hw * .98, yl), (bx - hw * .98, yl)], shade(body, 1.0), shade(body, .5))
    gw = hw * k["gw"]
    gpoly(img, [(bx - gw, yl), (bx + gw, yl), (bx + gw * .78, yt), (bx - gw * .78, yt)], shade(body, .8), shade(body, .45))
    gpoly(img, [(bx - gw * .86, yl - s * .05), (bx + gw * .86, yl - s * .05), (bx + gw * .68, yt + s * .1), (bx - gw * .68, yt + s * .1)], (14, 18, 34), (4, 6, 14))
    d.rectangle([bx - hw * .4, by - 0.62 * s, bx + hw * .4, by - 0.44 * s], fill=(8, 8, 10))   # grille
    for sd in (-1, 1):
        p = (bx + sd * hw * .66, by - 0.70 * s)
        glow_dot(glow, p, max(3, s * .17), (235, 245, 255), beam)

# ---------------- 2D flat character & interior (outlined) ----------------
SKIN = (200, 152, 108)
HAIR = (38, 26, 24)
HOOD = (160, 92, 44)
SLATE = (46, 50, 58)
SLATE2 = (34, 36, 42)

def ink_poly(img, pts, fill, lw=3):
    ImageDraw.Draw(img).polygon(pts, fill=fill, outline=INK)
    ImageDraw.Draw(img).line(list(pts) + [pts[0]], fill=INK, width=int(lw * SS), joint="curve")

def ink_ellipse(img, box, fill, lw=3):
    ImageDraw.Draw(img).ellipse(box, fill=fill, outline=INK, width=int(lw * SS))

def face(img, cx, cy, hs, mood, look=(0.0, 0.0), blink=False, mouth_open=1.0, bob=0.0):
    """Original character: round head, side-parted dark hair, round glasses, orange hoodie.
    hs = head half-height in px. mood: calm | worried | angry | smug | shock."""
    d = ImageDraw.Draw(img)
    cy = cy + bob
    hw = hs * 0.93
    # hoodie / shoulders
    ink_poly(img, [(cx - hs * 2.1, cy + hs * 2.4), (cx - hs * 1.45, cy + hs * 1.0), (cx - hs * .5, cy + hs * .86),
                   (cx + hs * .5, cy + hs * .86), (cx + hs * 1.45, cy + hs * 1.0), (cx + hs * 2.1, cy + hs * 2.4)], HOOD, 3)
    d.line([(cx - hs * .22, cy + hs * .95), (cx - hs * .22, cy + hs * 1.7)], fill=INK, width=int(3 * SS))
    d.line([(cx + hs * .22, cy + hs * .95), (cx + hs * .22, cy + hs * 1.7)], fill=INK, width=int(3 * SS))
    # ears
    for sd in (-1, 1):
        ink_ellipse(img, [cx + sd * hw - hs * .16, cy - hs * .12, cx + sd * hw + hs * .16, cy + hs * .30], SKIN, 3)
    # head
    ink_ellipse(img, [cx - hw, cy - hs, cx + hw, cy + hs * 1.02], SKIN, 5)
    # hair: cap with side part
    hair = [(cx - hw * .98, cy - hs * .18), (cx - hw * 1.0, cy - hs * .58), (cx - hw * .7, cy - hs * .93), (cx - hw * .1, cy - hs * 1.04),
            (cx + hw * .6, cy - hs * .94), (cx + hw * .99, cy - hs * .55), (cx + hw * .96, cy - hs * .16),
            (cx + hw * .72, cy - hs * .52), (cx + hw * .2, cy - hs * .68), (cx - hw * .25, cy - hs * .55), (cx - hw * .62, cy - hs * .38)]
    ink_poly(img, hair, HAIR, 4)
    # glasses + eyes
    ey = cy + hs * .06
    gr = hs * .27
    d.line([(cx - hs * .42 + gr, ey), (cx + hs * .42 - gr, ey)], fill=INK, width=int(4 * SS))
    for sd in (-1, 1):
        ex = cx + sd * hs * .45
        d.ellipse([ex - gr, ey - gr, ex + gr, ey + gr], fill=(240, 244, 248) if mood != "calm" else (236, 238, 238), outline=INK, width=int(5 * SS))
        lx, ly = look[0] * gr * .35, look[1] * gr * .35
        if blink or mood == "calm":
            d.line([ex - gr * .62, ey + gr * .05 + ly * 0.2, ex + gr * .62, ey + gr * .05 + ly * 0.2], fill=INK, width=int(5 * SS))
            d.ellipse([ex + lx - gr * .16, ey + gr * .26 + ly - gr * .16, ex + lx + gr * .16, ey + gr * .26 + ly + gr * .16], fill=INK)
        elif mood == "shock":
            r2 = gr * .17
            d.ellipse([ex + lx - r2, ey + ly - r2, ex + lx + r2, ey + ly + r2], fill=INK)
        elif mood == "smug":
            d.line([ex - gr * .62, ey - gr * .12, ex + gr * .62, ey - gr * .12], fill=INK, width=int(5 * SS))
            d.ellipse([ex + lx - gr * .16, ey + gr * .14 + ly - gr * .16, ex + lx + gr * .16, ey + gr * .14 + ly + gr * .16], fill=INK)
        else:
            r2 = gr * .22
            d.ellipse([ex + lx - r2, ey + ly - r2, ex + lx + r2, ey + ly + r2], fill=INK)
    # brows
    by = ey - gr * 1.45
    for sd in (-1, 1):
        ex = cx + sd * hs * .45
        if mood == "calm": a, b = (ex - gr * .8, by + gr * .1), (ex + gr * .8, by + gr * .1)
        elif mood == "smug": a, b = (ex - gr * .8, by + gr * .12), (ex + gr * .8, by - gr * .08)
        elif mood == "worried": a, b = (ex - sd * gr * .8, by - gr * .35), (ex + sd * gr * .8, by + gr * .25)
        elif mood == "angry": a, b = (ex - sd * gr * .8, by + gr * .35), (ex + sd * gr * .8, by - gr * .2)
        else: a, b = (ex - gr * .8, by - gr * .5), (ex + gr * .8, by - gr * .6)
        d.line([a, b], fill=INK, width=int(7 * SS))
    # nose
    d.arc([cx - hs * .11, ey + hs * .26, cx + hs * .11, ey + hs * .52], 15, 165, fill=INK, width=int(4 * SS))
    # mouth
    my = cy + hs * .66
    if mood == "shock":
        mo = hs * (.10 + .27 * mouth_open)
        d.ellipse([cx - hs * .2, my - hs * .10, cx + hs * .2, my - hs * .10 + mo * 2], fill=(110, 26, 34), outline=INK, width=int(4 * SS))
    elif mood == "worried":
        d.ellipse([cx - hs * .1, my - hs * .04, cx + hs * .1, my + hs * .13 * mouth_open + hs * .06], fill=(110, 26, 34), outline=INK, width=int(4 * SS))
    elif mood == "angry":
        d.arc([cx - hs * .3, my - hs * .02, cx + hs * .3, my + hs * .30], 195, 345, fill=INK, width=int(5 * SS))
    elif mood == "smug":
        d.arc([cx - hs * .34, my - hs * .24, cx + hs * .34, my + hs * .12], 20, 160, fill=INK, width=int(5 * SS))
        d.line([(cx + hs * .30, my - hs * .06), (cx + hs * .38, my - hs * .12)], fill=INK, width=int(4 * SS))
    else:
        d.arc([cx - hs * .26, my - hs * .14, cx + hs * .26, my + hs * .06], 15, 165, fill=INK, width=int(4 * SS))

def seat_bg(img, scene, hs, cx, cy):
    """Blurred 3D night scene behind, with window pillars and headrests (flat, outlined)."""
    img.paste(scene, (0, 0))
    ink_poly(img, [(0, 0), (IW * .13, 0), (IW * .05, IH), (0, IH)], SLATE2, 3)
    ink_poly(img, [(IW, 0), (IW * .87, 0), (IW * .95, IH), (IW, IH)], SLATE2, 3)
    for sd in (-1, 1):
        ink_ellipse(img, [cx + sd * hs * 1.55 - hs * .55, cy - hs * .1, cx + sd * hs * 1.55 + hs * .55, cy + hs * 1.5], (52, 54, 60), 3)

def cockpit_overlay(img, glow, wheel=0.0, hands=True, hl=None):
    w, h = IW, IH
    ink_poly(img, [(0, 0), (w, 0), (w, h * .05), (0, h * .05)], SLATE2, 3)
    ink_poly(img, [(0, 0), (w * .085, 0), (w * .03, h * .76), (0, h * .76)], SLATE2, 3)
    ink_poly(img, [(w, 0), (w * .915, 0), (w * .97, h * .76), (w, h * .76)], SLATE2, 3)
    ink_poly(img, [(0, h * .77), (w, h * .77), (w, h), (0, h)], (44, 44, 48), 3)
    # left mirror (blue disc as in a dark cabin) -- own colours
    ink_ellipse(img, [w * .008, h * .66, w * .095, h * .80], (18, 36, 110), 3)
    # wheel
    cx, cy = w * .5 + math.sin(wheel) * 12 * SS, h * .95
    d = ImageDraw.Draw(img)
    d.ellipse([cx - w * .20, cy - h * .20, cx + w * .20, cy + h * .26], outline=INK, width=int(22 * SS))
    d.ellipse([cx - w * .20, cy - h * .20, cx + w * .20, cy + h * .26], outline=(58, 60, 68), width=int(14 * SS))
    if hands:
        for sd in (-1, 1):
            hx, hy = cx + sd * w * .155, cy - h * .13
            ink_ellipse(img, [hx - 20 * SS, hy - 14 * SS, hx + 20 * SS, hy + 14 * SS], SKIN, 3)
    # cluster glow
    ImageDraw.Draw(glow).rectangle([w * .44, h * .80, w * .56, h * .86], fill=(60, 140, 255, 70))
    d.rectangle([w * .45, h * .81, w * .55, h * .855], fill=(18, 40, 80))
