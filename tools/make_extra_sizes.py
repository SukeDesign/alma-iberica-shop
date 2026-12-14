"""Erzeugt zusätzliche, kleinere Bildgrößen aus vorhandenen Dateien (für schnellere Ladezeit auf dem Handy).

Aufruf (aus dem Projektordner):  python tools/make_extra_sizes.py
- assets/img/slider/slide-N-800.webp  (aus slide-N-1280.webp): Handys mit scharfem Display (Faktor 1,75 bis 2)
  brauchen etwa 700 bis 800 Pixel Breite; vorher wurde dafür die 1280er-Datei geladen.
- assets/img/geschenkkorb-gross-m.webp (aus geschenkkorb-gross.webp): kleinere Fassung für Handy/Tablet
  (CSS: max-width 767.98px in alma.css).
Überschreibt nur diese erzeugten Dateien, nie Originale."""
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
IMG = os.path.join(ROOT, "assets", "img")

for i in range(1, 10):
    src = os.path.join(IMG, "slider", f"slide-{i}-1280.webp")
    im = Image.open(src).convert("RGB")
    out = im.resize((800, 450), Image.LANCZOS)
    dst = os.path.join(IMG, "slider", f"slide-{i}-800.webp")
    out.save(dst, "WEBP", quality=78, method=6)
    print(os.path.basename(dst), os.path.getsize(dst) // 1024, "KiB")

src = os.path.join(IMG, "geschenkkorb-gross.webp")
im = Image.open(src).convert("RGB")
out = im.resize((1200, 800), Image.LANCZOS)
dst = os.path.join(IMG, "geschenkkorb-gross-m.webp")
out.save(dst, "WEBP", quality=72, method=6)
print(os.path.basename(dst), os.path.getsize(dst) // 1024, "KiB")
