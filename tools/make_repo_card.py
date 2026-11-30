"""Erzeugt die GitHub Repo Card (Social Preview) -> docs/repo-card.png (1280x640).

Aufruf:  python tools/make_repo_card.py   (braucht Pillow)
Alles selbst gezeichnet, keine Fremdbilder. Wichtiges bleibt innerhalb
eines 40-px-Randes, damit beim Zuschneiden nichts abgeschnitten wird.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT_BOLD = ROOT / "assets/fonts/amatic/amatic-bold.ttf"
SANS = "C:/Windows/Fonts/arial.ttf"
SANS_B = "C:/Windows/Fonts/arialbd.ttf"

VINHO, VINHO_TINT = (127, 29, 35), (248, 236, 236)
AZULEJO, INK, GRAY, WHITE = (94, 177, 191), (22, 24, 29), (90, 101, 112), (255, 255, 255)
W, H, M = 1280, 640, 40

img = Image.new("RGB", (W, H), WHITE)
d = ImageDraw.Draw(img)

# Weinrote Karte, umgeben von 40 px weißem Rand
d.rectangle([M, M, W - M, H - M], fill=VINHO)

def centered(text, font, y, fill):
    w = d.textlength(text, font=font)
    d.text(((W - w) / 2, y), text, font=font, fill=fill)

# Kleine Azulejo-Raute als Ornament
cx, cy = W // 2, 130
for r, col in ((26, WHITE), (14, VINHO), (6, AZULEJO)):
    d.polygon([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)], fill=col)

centered("Alma Ibérica Shop", ImageFont.truetype(str(FONT_BOLD), 150), 170, WHITE)
centered("Online-Shop für iberische Feinkost aus Portugal & Spanien",
         ImageFont.truetype(SANS_B, 30), 355, AZULEJO)
centered("Statischer Prototyp · HTML5 · Bootstrap 5 · Vanilla JS · Python-Generator",
         ImageFont.truetype(SANS, 24), 410, WHITE)

# Tech-Chips
chips = ["Barrierefrei (WCAG 2.2 AA)", "Kein Backend", "Demo-Daten"]
f = ImageFont.truetype(SANS_B, 22)
pad, gap, h = 22, 18, 46
widths = [d.textlength(c, font=f) + 2 * pad for c in chips]
x = (W - (sum(widths) + gap * (len(chips) - 1))) / 2
y = 475
for c, w in zip(chips, widths):
    d.rounded_rectangle([x, y, x + w, y + h], radius=10, fill=AZULEJO)
    d.text((x + pad, y + 10), c, font=f, fill=WHITE)
    x += w + gap

out = ROOT / "docs" / "repo-card.png"
img.save(out, optimize=True)
print("OK", out, img.size)
