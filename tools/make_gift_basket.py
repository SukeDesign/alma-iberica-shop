#!/usr/bin/env python3
"""Erzeugt assets/img/geschenkkorb-gross.webp: Weidenkorb, gefüllt mit echten Produktbildern.

Aufruf (aus dem Projektordner):  python tools/make_gift_basket.py
Braucht: pip install pillow numpy scipy rembg onnxruntime
Die Produkte werden aus assets/img/<name>.webp freigestellt (rembg) und in einen
prozedural gezeichneten Korb gesetzt. Freisteller werden in tools/_cutouts/ zwischengespeichert.
"""
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..")) if os.path.basename(HERE) == "tools" else HERE
IMG = os.path.join(ROOT, "assets", "img")
CUT = os.path.join(HERE, "_cutouts")
OUT = os.path.join(IMG, "geschenkkorb-gross.webp")
if len(sys.argv) > 1:
    IMG = sys.argv[1]
if len(sys.argv) > 2:
    CUT = sys.argv[2]
if len(sys.argv) > 3:
    OUT = sys.argv[3]
os.makedirs(CUT, exist_ok=True)

W, H = 1800, 1200
CX = 1060            # Korbmitte (rechts von der Textspalte, siehe .gift-parallax in alma.css)
RIM_Y = 735          # Höhe des Korbrandes
RX_T, RY_T = 390, 62  # Rand-Ellipse oben
RX_B, RY_B = 290, 48  # Boden-Ellipse
BOT_Y = 1000
random.seed(7)
np.random.seed(7)


# ---------- Freisteller ----------
def cutout(name):
    path = os.path.join(CUT, name + ".png")
    if os.path.exists(path):
        return Image.open(path).convert("RGBA")
    from rembg import new_session, remove
    sess = getattr(cutout, "sess", None) or new_session("u2netp")
    cutout.sess = sess
    im = Image.open(os.path.join(IMG, name + ".webp")).convert("RGB")
    out = remove(im, session=sess)
    out.save(path)
    return out.convert("RGBA")


def main_object(im, keep="tallest"):
    """Nur das größte/höchste zusammenhängende Objekt behalten (schneidet Gläser, Schälchen ab)."""
    from scipy import ndimage
    a = np.array(im)[:, :, 3]
    a = np.where(a < 70, 0, a)
    lab, n = ndimage.label(a > 0)
    if n == 0:
        return im
    if keep == "tallest":
        sl = ndimage.find_objects(lab)
        best = max(range(n), key=lambda i: (sl[i][0].stop - sl[i][0].start))
    else:
        sizes = ndimage.sum(a > 0, lab, range(1, n + 1))
        best = int(np.argmax(sizes))
    mask = (lab == best + 1)
    mask = ndimage.binary_dilation(mask, iterations=3)
    arr = np.array(im)
    arr[:, :, 3] = np.where(mask, np.where(arr[:, :, 3] < 70, 0, arr[:, :, 3]), 0)
    out = Image.fromarray(arr)
    return out.crop(out.getbbox())


def fit(im, height=None, width=None):
    w, h = im.size
    s = (height / h) if height else (width / w)
    return im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)


# ---------- Hintergrund: warmer Holztisch, weiches Bokeh ----------
def background():
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(0, 1, W)[None, :]
    base = np.zeros((H, W, 3), dtype=np.float32)
    top = np.array([46, 30, 24], np.float32)
    mid = np.array([86, 55, 38], np.float32)
    base[:] = top + (mid - top) * np.clip(1 - y, 0, 1)[:, :, None] ** 1.5
    # Lichtfleck hinter dem Korb
    gx = ((x * W - CX) / 700.0) ** 2 + ((y * H - 520) / 520.0) ** 2
    base += (np.exp(-gx)[:, :, None] * np.array([120, 80, 40], np.float32))
    bg = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    # Bokeh
    bok = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(bok)
    for _ in range(46):
        r = random.randint(14, 46)
        px, py = random.randint(0, W), random.randint(0, 760)
        c = random.choice([(255, 205, 120), (255, 170, 80), (255, 225, 160)])
        d.ellipse([px - r, py - r, px + r, py + r], fill=c + (random.randint(28, 70),))
    bok = bok.filter(ImageFilter.GaussianBlur(7))
    bg = Image.alpha_composite(bg.convert("RGBA"), bok)
    # Tischplatte (Holzplanken)
    table_y = 905
    arr = np.array(bg.convert("RGB")).astype(np.float32)
    ys = np.arange(table_y, H)
    for i, yy in enumerate(ys):
        t = i / (H - table_y)
        col = np.array([112, 70, 40], np.float32) * (1 - 0.35 * t) + np.array([40, 24, 16], np.float32) * 0.35 * t
        arr[yy, :, :] = col
    noise = np.random.normal(0, 1, (H - table_y, W)).astype(np.float32)
    noise = np.array(Image.fromarray(noise).resize((W, H - table_y)).filter(ImageFilter.GaussianBlur(0)))
    streak = np.random.normal(0, 1, (H - table_y, 1)).astype(np.float32)
    streak = np.repeat(streak, W, axis=1)
    arr[table_y:, :, :] += (noise * 3 + streak * 5)[:, :, None]
    # weicher Übergang Wand/Tisch
    for k in range(40):
        a = (1 - k / 40) * 0.5
        arr[table_y - k, :, :] = arr[table_y - k, :, :] * (1 - a) + np.array([150, 100, 60], np.float32) * a
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
    return img


def vignette(img):
    y = np.linspace(-1, 1, H)[:, None]
    x = np.linspace(-1, 1, W)[None, :]
    v = 1 - 0.38 * np.clip((x ** 2 * 0.6 + y ** 2) - 0.3, 0, 1)
    arr = np.array(img.convert("RGB")).astype(np.float32) * v[:, :, None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")


# ---------- Korb ----------
def lerp(a, b, t):
    return a + (b - a) * t


def rim_pt(theta, y_off=0, grow=0):
    return (CX + (RX_T + grow) * math.cos(theta), RIM_Y + y_off + (RY_T + grow * 0.16) * math.sin(theta))


def rope(draw, pts, width, c1, c2, step=1):
    """Gedrehtes Seil: kurze, schräge Segmente in zwei Farben."""
    for i in range(0, len(pts) - 1, step):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        c = c1 if (i // 3) % 2 == 0 else c2
        draw.line([(x0, y0), (x1, y1)], fill=c, width=width)
    # Glanzlicht
    for i in range(0, len(pts) - 1, 2):
        x0, y0 = pts[i]
        draw.line([(x0 - width * 0.18, y0 - width * 0.22), (x0 + 3, y0 - width * 0.22 + 1)], fill=(244, 214, 150), width=max(2, width // 8))


def twisted(draw, pts, width):
    """Seil mit Drehung: Schrägstriche über dem Pfad."""
    base = (188, 132, 70)
    dark = (134, 88, 44)
    light = (222, 170, 100)
    for i in range(len(pts) - 1):
        draw.line([pts[i], pts[i + 1]], fill=base, width=width)
    for i in range(0, len(pts) - 4, 5):
        x, y = pts[i]
        x2, y2 = pts[i + 1]
        dx, dy = x2 - x, y2 - y
        n = math.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n
        w2 = width * 0.5
        draw.line([(x - nx * w2 + dx * 2, y - ny * w2 + dy * 2), (x + nx * w2 - dx * 2, y + ny * w2 - dy * 2)], fill=dark, width=3)
        draw.line([(x - nx * w2 + 4 * dx, y - ny * w2 + 4 * dy), (x + nx * w2, y + ny * w2)], fill=light, width=2)


def handle_layer():
    S = 2
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    pts = []
    rx, ry = 330, 560
    for k in range(0, 181):
        th = math.radians(180 + k)  # von links über oben nach rechts
        pts.append(((CX + rx * math.cos(th)) * S, (RIM_Y - 10 + ry * math.sin(th) * -1 * -1) * S))
    # sin(180..360) ist negativ -> Bogen nach oben
    # Schatten
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).line([(x + 10, y + 14) for x, y in pts], fill=(0, 0, 0, 90), width=46 * S, joint="curve")
    sh = sh.filter(ImageFilter.GaussianBlur(10 * S))
    lay = Image.alpha_composite(sh, lay)
    d = ImageDraw.Draw(lay)
    twisted(d, pts, 40 * S)
    return lay.resize((W, H), Image.LANCZOS)


def back_rim_layer():
    S = 2
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # Innenraum (dunkel)
    d.ellipse([(CX - RX_T) * S, (RIM_Y - RY_T) * S, (CX + RX_T) * S, (RIM_Y + RY_T) * S], fill=(52, 30, 16, 255))
    pts = [tuple(c * S for c in rim_pt(math.radians(180 + k))) for k in range(0, 181)]
    twisted(d, pts, 30 * S)
    return lay.resize((W, H), Image.LANCZOS)


def body_layer():
    S = 2
    # Maske der Vorderwand
    mask = Image.new("L", (W * S, H * S), 0)
    md = ImageDraw.Draw(mask)
    poly = []
    for k in range(0, 181):  # obere Vorderkante (links -> rechts, unterer Halbkreis)
        th = math.radians(180 - k)
        poly.append(((CX + RX_T * math.cos(th)) * S, (RIM_Y + RY_T * math.sin(-th) * -1) * S))
    # sin(th) für th 180->0 ist >=0 -> y nach unten (Vorderseite)
    poly = []
    for k in range(0, 181):
        th = math.radians(180 - k)
        poly.append(((CX + RX_T * math.cos(th)) * S, (RIM_Y + RY_T * math.sin(th)) * S))
    for k in range(0, 181):  # untere Vorderkante rechts -> links
        th = math.radians(k)
        poly.append(((CX + RX_B * math.cos(th)) * S, (BOT_Y + RY_B * math.sin(th)) * S))
    md.polygon(poly, fill=255)
    # Rückseitenanteil: Seitenränder bis zur Rimlinie (damit außen sauber)
    md.polygon([((CX - RX_T) * S, RIM_Y * S), ((CX + RX_T) * S, RIM_Y * S),
                ((CX + RX_B) * S, BOT_Y * S), ((CX - RX_B) * S, BOT_Y * S)], fill=255)
    # Rückseite oberhalb der Vorderkante wieder ausschneiden
    cut = Image.new("L", mask.size, 0)
    cd = ImageDraw.Draw(cut)
    cd.polygon([((CX - RX_T - 5) * S, (RIM_Y - 200) * S), ((CX + RX_T + 5) * S, (RIM_Y - 200) * S),
                ((CX + RX_T + 5) * S, RIM_Y * S)] + [((CX + RX_T * math.cos(math.radians(k))) * S, (RIM_Y + RY_T * math.sin(math.radians(k))) * S) for k in range(0, 181)] + [((CX - RX_T - 5) * S, RIM_Y * S)], fill=255)
    mask = ImageChops.subtract(mask, cut)
    mask = mask.resize((W, H), Image.LANCZOS)

    # Geflecht-Textur
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = np.clip((yy - RIM_Y) / (BOT_Y - RIM_Y), 0, 1)
    for _ in range(6):
        rx = RX_T + (RX_B - RX_T) * t
        ry = RY_T + (RY_B - RY_T) * t
        u = np.clip((xx - CX) / rx, -0.999, 0.999)
        t = np.clip((yy - RIM_Y - ry * np.sqrt(1 - u ** 2)) / (BOT_Y - RIM_Y), 0, 1)
    rx = RX_T + (RX_B - RX_T) * t
    phi = np.arcsin(np.clip((xx - CX) / rx, -0.999, 0.999))
    nb = 12.0
    band = t * nb
    bi = np.floor(band)
    f = band - bi
    s = phi * (RX_T + RX_B) * 0.5 / 40.0
    brick = np.floor(s + 0.5 * (bi % 2))
    fb = (s + 0.5 * (bi % 2)) - brick
    rng = np.random.RandomState(3)
    tab = rng.rand(64, 256).astype(np.float32)
    rnd = tab[(bi.astype(int) % 64), ((brick.astype(int) + 128) % 256)]
    base = np.array([198, 144, 80], np.float32)
    col = base[None, None, :] * (0.88 + 0.24 * rnd)[:, :, None]
    cell = ((brick.astype(int) + bi.astype(int)) % 2) == 0
    prof_h = np.sin(np.pi * np.clip(f, 0, 1)) ** 0.7          # waagerechte Weidenrute
    prof_v = np.sin(np.pi * np.clip(fb, 0, 1)) ** 0.7         # senkrechter Stab
    prof = np.where(cell, 0.45 + 0.65 * prof_h, 0.55 + 0.55 * prof_v)
    col *= prof[:, :, None]
    # Kanten zwischen den Zellen
    edge = np.exp(-((np.minimum(f, 1 - f)) / 0.06) ** 2) * 0.25 + np.exp(-((np.minimum(fb, 1 - fb)) / 0.05) ** 2) * 0.25
    col *= (1 - edge)[:, :, None]
    shade = 0.62 + 0.5 * np.cos(phi * 0.9 + 0.35)
    col *= shade[:, :, None]
    col *= (1 - 0.30 * t)[:, :, None]
    tex = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).convert("RGBA")
    tex.putalpha(mask)
    # weicher Schlagschatten auf den Tisch
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse([CX - 360, BOT_Y - 6, CX + 380, BOT_Y + 92], fill=(0, 0, 0, 170))
    sh = sh.filter(ImageFilter.GaussianBlur(22))
    return sh, tex


def front_rim_layer():
    S = 2
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    # Schatten unter dem Rand
    d = ImageDraw.Draw(lay)
    pts = [tuple(c * S for c in rim_pt(math.radians(k), y_off=0)) for k in range(0, 181)]
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).line([(x, y + 16 * S) for x, y in pts], fill=(0, 0, 0, 110), width=34 * S, joint="curve")
    sh = sh.filter(ImageFilter.GaussianBlur(10 * S))
    lay = Image.alpha_composite(lay, sh)
    d = ImageDraw.Draw(lay)
    twisted(d, pts, 36 * S)
    # Endkappen
    for k in (0, 180):
        x, y = pts[k]
        d.ellipse([x - 18 * S, y - 18 * S, x + 18 * S, y + 18 * S], fill=(188, 132, 70))
    return lay.resize((W, H), Image.LANCZOS)


# ---------- Schleife ----------
def bow_layer(cx, cy):
    S = 2
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    red, dark, hi = (150, 30, 42), (98, 16, 28), (196, 64, 74)

    def ell(rx, ry, ang, ox, oy, fill):
        sub = Image.new("RGBA", (int(rx * 2.4 * S), int(rx * 2.4 * S)), (0, 0, 0, 0))
        c = sub.width // 2
        ImageDraw.Draw(sub).ellipse([c - rx * S, c - ry * S, c + rx * S, c + ry * S], fill=fill)
        sub = sub.rotate(ang, resample=Image.BICUBIC)
        lay.alpha_composite(sub, (int((cx + ox) * S - c), int((cy + oy) * S - c)))

    d = ImageDraw.Draw(lay)
    # Bandenden
    d.polygon([((cx - 6) * S, (cy + 6) * S), ((cx - 58) * S, (cy + 120) * S), ((cx - 34) * S, (cy + 112) * S), ((cx - 22) * S, (cy + 140) * S), ((cx + 10) * S, (cy + 14) * S)], fill=dark)
    d.polygon([((cx + 6) * S, (cy + 6) * S), ((cx + 60) * S, (cy + 116) * S), ((cx + 36) * S, (cy + 110) * S), ((cx + 24) * S, (cy + 138) * S), ((cx - 10) * S, (cy + 14) * S)], fill=red)
    # Schlaufen
    ell(66, 34, 18, -64, -14, dark)
    ell(66, 34, -18, 64, -14, red)
    ell(44, 18, 18, -62, -16, (120, 20, 34))
    ell(44, 18, -18, 62, -16, (176, 44, 56))
    d.line([((cx + 30) * S, (cy - 38) * S), ((cx + 96) * S, (cy - 34) * S)], fill=hi, width=4 * S)
    # Knoten
    d.rounded_rectangle([(cx - 20) * S, (cy - 22) * S, (cx + 20) * S, (cy + 20) * S], radius=12 * S, fill=red)
    d.line([((cx - 10) * S, (cy - 12) * S), ((cx - 4) * S, (cy + 12) * S)], fill=hi, width=3 * S)
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    sh.paste((0, 0, 0, 120), (6 * S, 9 * S), lay.split()[3])
    sh = sh.filter(ImageFilter.GaussianBlur(6 * S))
    lay = Image.alpha_composite(sh, lay)
    return lay.resize((W, H), Image.LANCZOS)


# ---------- Produkte ----------
def item_shadow(im, pos, off=(10, 12), alpha=95, blur=12):
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    a = im.split()[3].point(lambda v: int(v * alpha / 255))
    sh.paste((0, 0, 0, 255), (pos[0] + off[0], pos[1] + off[1]), a)
    return sh.filter(ImageFilter.GaussianBlur(blur))


def place(canvas, im, cx_off, bottom, tilt=0):
    if tilt:
        im = im.rotate(tilt, expand=True, resample=Image.BICUBIC)
    x = int(CX + cx_off - im.width / 2)
    y = int(bottom - im.height)
    canvas = Image.alpha_composite(canvas, item_shadow(im, (x, y)))
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    layer.paste(im, (x, y), im)
    # leichte Abdunklung zum Korbinneren (Tiefe)
    return Image.alpha_composite(canvas, layer)


def straw_layer():
    S = 2
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cols = [(226, 184, 98), (240, 206, 128), (200, 150, 70), (250, 224, 160)]
    for _ in range(520):
        th = random.uniform(0.05, math.pi - 0.05)
        x0, y0 = rim_pt(th, y_off=-6)
        x0 += random.uniform(-14, 14)
        y0 += random.uniform(-4, 4)
        L = random.uniform(40, 110)
        ang = math.radians(random.uniform(-65, 65) - 90)
        x1 = x0 + L * math.cos(ang)
        y1 = y0 + L * math.sin(ang) * 0.9
        cx_ = (x0 + x1) / 2 + random.uniform(-14, 14)
        cy_ = (y0 + y1) / 2 + random.uniform(-6, 6)
        pts = []
        for k in range(0, 11):
            t = k / 10
            px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx_ + t ** 2 * x1
            py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy_ + t ** 2 * y1
            pts.append((px * S, py * S))
        d.line(pts, fill=random.choice(cols) + (255,), width=random.choice([3, 4, 5]))
    return lay.resize((W, H), Image.LANCZOS)


def main():
    scene = background()
    scene = vignette(scene)

    # Produkte vorbereiten
    P = {}
    P["ginja"] = main_object(cutout("ginja"))
    P["olive"] = main_object(cutout("olivenoel"))
    P["port"] = main_object(cutout("portwein"))
    P["rioja"] = main_object(cutout("wein-rioja"))
    P["verde"] = main_object(cutout("vinho-verde"))
    P["cafe"] = cutout("delta-cafe")
    P["cafe"] = main_object(P["cafe"], keep="area")
    P["mel"] = main_object(cutout("mel"), keep="area")
    P["mel"] = P["mel"].crop((0, 0, P["mel"].width, int(P["mel"].height * 0.70)))   # nur das Glas, ohne Schälchen
    P["jamon"] = main_object(cutout("jamon"), keep="area")
    P["sard"] = main_object(cutout("sardinhas"), keep="area")
    P["chou"] = main_object(cutout("chourico"), keep="area")
    P["kaese"] = main_object(cutout("queijo-cabra"), keep="area")
    P["kaese"] = P["kaese"].crop((0, 0, P["kaese"].width, int(P["kaese"].height * 0.70)))  # nur der Laib

    # Henkel und Rückseite
    canvas = Image.alpha_composite(scene, handle_layer())
    canvas = Image.alpha_composite(canvas, back_rim_layer())

    # Hintere Reihe (Flaschen)
    bb = 835
    canvas = place(canvas, fit(P["ginja"], height=470), -265, bb)
    canvas = place(canvas, fit(P["olive"], height=585), -130, bb)
    canvas = place(canvas, fit(P["port"], height=540), 10, bb)
    canvas = place(canvas, fit(P["rioja"], height=555), 150, bb)
    canvas = place(canvas, fit(P["verde"], height=500), 275, bb)

    # Mittlere Reihe
    canvas = place(canvas, fit(P["cafe"], height=360), -215, 860)
    canvas = place(canvas, fit(P["jamon"], width=300), 95, 855)
    # Vordere Reihe
    canvas = place(canvas, fit(P["mel"], height=250), -45, 880)
    canvas = place(canvas, fit(P["sard"], width=250), -205, 890)
    canvas = place(canvas, fit(P["kaese"], width=190), 245, 850)
    canvas = place(canvas, fit(P["chou"], width=280), 85, 930, tilt=-4)

    # Stroh am Rand, Korbkörper, vordere Randkante
    canvas = Image.alpha_composite(canvas, straw_layer())
    sh, body = body_layer()
    canvas = Image.alpha_composite(canvas, sh)
    canvas = Image.alpha_composite(canvas, body)
    canvas = Image.alpha_composite(canvas, front_rim_layer())

    # Schleife links am Henkelansatz
    canvas = Image.alpha_composite(canvas, bow_layer(CX - 120, RIM_Y + 105))

    # leichter Körnungs-/Wärmefilter
    arr = np.array(canvas.convert("RGB")).astype(np.float32)
    arr *= np.array([1.03, 1.0, 0.95], np.float32)
    arr += np.random.normal(0, 2.2, arr.shape).astype(np.float32)
    final = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    final.save(OUT, "WEBP", quality=82, method=6)
    print("geschrieben:", OUT, final.size, os.path.getsize(OUT) // 1024, "KB")


if __name__ == "__main__":
    main()
