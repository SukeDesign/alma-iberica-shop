"""Erzeugt die kleine Icon-Schrift assets/vendor/bootstrap-icons/fonts/bootstrap-icons-subset.woff2
(nur die Symbole, die der Shop benutzt; ca. 9 statt 127 KiB) und die Liste subset-icons.txt.

Aufruf (aus dem Projektordner):  python tools/make_icon_subset.py
Braucht einmalig:  pip install fonttools brotli
Wann: nach jedem neuen Symbol (build.py warnt: "Symbole fehlen in der Icon-Schrift").
Die Vendor-Dateien (bootstrap-icons.woff2/.woff/.css) bleiben unverändert; alma.css bindet die kleine Datei ein.
Namen ohne Präfix (bi('name'), ico('name') in account.js) findet das Skript über Zeichenketten in JS/Python."""
import re, glob, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
css = open(os.path.join(ROOT, "assets/vendor/bootstrap-icons/bootstrap-icons.min.css"), encoding="utf-8").read()
# .bi-name::before{content:"\f123"}
icons = {m.group(1): int(m.group(2), 16) for m in re.finditer(r'\.bi-([a-z0-9-]+)::before\{content:"\\([0-9a-f]+)"\}', css)}
print("Symbole in der Schrift:", len(icons))

files = []
for pat in ("src/**/*.html", "assets/js/*.js", "assets/css/*.css", "build.py"):
    files += glob.glob(os.path.join(ROOT, pat), recursive=True)
files += [f for f in glob.glob(os.path.join(ROOT, "*.html"))]
used = set()
for f in files:
    t = open(f, encoding="utf-8", errors="ignore").read()
    for m in re.finditer(r"\bbi-([a-z0-9-]+)", t):
        if m.group(1) in icons: used.add(m.group(1))
    # Namen ohne Präfix: nur in JS/Python als Zeichenkette in Anführungszeichen
    if f.endswith((".js", ".py")):
        for m in re.finditer(r"""['"]([a-z0-9-]+)['"]""", t):
            if m.group(1) in icons: used.add(m.group(1))
print("benutzt:", len(used))
open(os.path.join(ROOT, "assets/vendor/bootstrap-icons/fonts/subset-icons.txt"), "w", encoding="utf-8", newline="\n").write("\n".join(sorted(used)) + "\n")
cps = sorted(icons[n] for n in used)

from fontTools import subset
src = os.path.join(ROOT, "assets/vendor/bootstrap-icons/fonts/bootstrap-icons.woff2")
dst = os.path.join(ROOT, "assets/vendor/bootstrap-icons/fonts/bootstrap-icons-subset.woff2")
opts = subset.Options()
opts.flavor = "woff2"; opts.layout_features = []; opts.name_IDs = [1, 2]; opts.notdef_outline = True
opts.hinting = False; opts.glyph_names = False; opts.legacy_kern = False
font = subset.load_font(src, opts)
s = subset.Subsetter(opts); s.populate(unicodes=cps); s.subset(font)
subset.save_font(font, dst, opts)
print("vorher", os.path.getsize(src) // 1024, "KiB -> nachher", os.path.getsize(dst) // 1024, "KiB")
