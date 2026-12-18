#!/usr/bin/env python3
"""
Prüft die Übersetzungsdateien in i18n/ (Anleitung: i18n/ANLEITUNG.md).

  python tools/check_i18n.py                 Prüfung (Syntax, Schlüssel, Platzhalter, Lücken)
  python tools/check_i18n.py --uebersicht    schreibt zusätzlich i18n/UEBERSICHT.md (alle Sprachen nebeneinander, zum Lesen und Korrigieren)

Fehler (Rückgabewert 1): kaputte JSON-Syntax, im Code benutzter Schlüssel fehlt in de.json, Platzhalter
({name}, {{phone}}) oder Links in einer Übersetzung passen nicht zum Deutschen.
Hinweise (kein Fehler): fehlende oder leere Übersetzungen (dann erscheint der deutsche Text), Übersetzungen,
die genau dem Deutschen entsprechen, Schlüssel, die nirgends benutzt werden.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
errors, notes = [], []


def load(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError:
        errors.append(f"{os.path.relpath(path, ROOT)}: Datei fehlt")
    except json.JSONDecodeError as ex:
        errors.append(f"{os.path.relpath(path, ROOT)}: Zeile {ex.lineno}, Spalte {ex.colno}: {ex.msg}\n"
                      "      Häufige Ursachen: Komma am Zeilenende fehlt oder steht zu viel; ein \" im Text muss \\\" geschrieben werden.")
    return None


def read_all(paths):
    out = ""
    for p in paths:
        try:
            out += open(p, encoding="utf-8").read() + "\n"
        except OSError:
            pass
    return out


def files_in(sub, exts, skip=()):
    d = P(*sub)
    if not os.path.isdir(d):
        return []
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(exts) and not f.startswith(skip) and os.path.isfile(os.path.join(d, f))]


langs = load(P("i18n", "sprachen.json")) or {}
texts = {}
for l in langs:
    data = load(P("i18n", l + ".json"))
    if data is not None:
        texts[l] = {k: v for k, v in data.items() if not k.startswith("_")}
if errors:
    print("FEHLER:"); [print("  " + e) for e in errors]; sys.exit(1)

de = texts.get("de", {})

# Produkttexte: Deutsch steht in build.py (PRODUCTS, PDP_EXTRA), nicht in de.json. Sie zählen hier zur deutschen Quelle.
sys.path.insert(0, ROOT)
import build
for p in build.PRODUCTS:
    de[f"prod.{p['id']}.name"] = p["name"]
    de[f"prod.{p['id']}.desc"] = p["desc"]
for pid, ex in build.PDP_EXTRA.items():
    de[f"prod.{pid}.ingredients"] = ex["ingredients"]
    de[f"prod.{pid}.nutrition_caption"] = ex["nutrition_caption"]
DYNAMIC = ("meta.", "faq.", "prod.", "cat.", "region.", "static.", "credit.", "legal.")   # Schlüssel, die build.py aus Teilen zusammensetzt (nicht als ganzer Text im Code)

# --- Schlüssel, die der Code benutzt ---
tpl = read_all(files_in(("src", "pages"), ".html") + files_in(("src", "partials"), ".html"))
py = read_all([P("build.py")])
js = read_all([p for p in files_in(("assets", "js"), ".js", skip=("i18n-",)) if not p.endswith("products.js")])
used_tpl = set(re.findall(r"\{\{ta?:([\w.\-]+)\}\}", tpl))
used_py = set(re.findall(r"""\bT[HA]?\(\s*["']([\w.\-]+)["']\s*[,)]""", py))
used_js = set(re.findall(r"""\btx\(\s*['"]([\w.\-]+)['"]""", js))
used = used_tpl | used_py | used_js
for k in sorted(used - set(de)):
    errors.append(f"Schlüssel '{k}' wird im Code benutzt, steht aber nicht in i18n/de.json")
# Schlüssel, die nur als Text im Code stehen (z. B. Zuordnungen in build.py), zählen auch als benutzt
blob = tpl + py + js
unused = [k for k in de if k not in used and k not in blob and not k.startswith(DYNAMIC)]
if unused:
    notes.append(f"{len(unused)} Schlüssel in de.json werden (noch) nirgends benutzt, z. B.: " + ", ".join(unused[:6]) + (" …" if len(unused) > 6 else ""))

# --- Platzhalter und Links je Übersetzung ---
ph = lambda s: sorted(re.sub(r"_de\}\}", "}}", t) for t in re.findall(r"\{\{\w+\}\}|\{\w+\}", s))   # {{cool_cost_de}} (Komma) und {{cool_cost}} (Punkt) gelten als gleich
hrefs = lambda s: sorted(re.findall(r'href="([^"]*)"', s))
tags = lambda s: sorted(re.findall(r"<(/?\w+)", s))
for l, d in texts.items():
    if l == "de":
        continue
    for k, v in d.items():
        if k not in de or not isinstance(v, str) or not v.strip():
            continue
        if ph(v) != ph(de[k]):
            errors.append(f"{l}.json  {k}: Platzhalter passen nicht (Deutsch: {ph(de[k])}, hier: {ph(v)}). Platzhalter in {{ }} nicht übersetzen.")
        if k.endswith("_html") and (hrefs(v) != hrefs(de[k]) or tags(v) != tags(de[k])):
            errors.append(f"{l}.json  {k}: Links oder HTML-Marken (<a>, <strong> …) weichen vom Deutschen ab. Nur den Text dazwischen übersetzen.")
        if not k.endswith("_html") and re.search(r"<\w+[^>]*>", v):
            notes.append(f"{l}.json  {k}: enthält ein HTML-Tag, wird aber als reiner Text ausgegeben (nur Schlüssel mit Endung _html dürfen HTML enthalten).")

# --- Lücken und unveränderte Texte ---
print("Sprachen:")
for l, d in texts.items():
    if l == "de":
        print(f"  de  Quelle, {len(d)} Texte")
        continue
    missing = [k for k in de if not isinstance(d.get(k), str) or not d.get(k).strip()]
    same = [k for k in de if isinstance(d.get(k), str) and d[k].strip() and d[k] == de[k] and re.search(r"[A-Za-zÄÖÜäöüß]{4,}", de[k]) and not k.startswith(("region.", "nav.vinho", "footer.cc", "delivery.cc", "meta.product", "origin."))]
    extra = [k for k in d if k not in de]
    status = langs.get(l, {}).get("status", "")
    live = "freigegeben" if langs.get(l, {}).get("freigegeben") else "Entwurf (noindex, nicht in der Sitemap)"
    print(f"  {l}  {len(d) - len(extra)} von {len(de)} Texten, {live}" + (f", Stand: {status}" if status else ""))
    if missing:
        notes.append(f"{l}.json: {len(missing)} Texte fehlen oder sind leer (es erscheint Deutsch), z. B.: " + ", ".join(missing[:5]) + (" …" if len(missing) > 5 else ""))
    if same:
        notes.append(f"{l}.json: {len(same)} Texte sind gleich wie Deutsch (vielleicht noch nicht übersetzt), z. B.: " + ", ".join(same[:5]) + (" …" if len(same) > 5 else ""))
    if extra:
        notes.append(f"{l}.json: {len(extra)} Schlüssel gibt es nicht in de.json (Tippfehler?): " + ", ".join(extra[:5]))

if errors:
    print("\nFEHLER:"); [print("  - " + e) for e in errors]
if notes:
    print("\nHinweise:"); [print("  - " + n) for n in notes]
if not errors:
    print("\nKeine Fehler." + ("" if notes else " Alles vollständig."))

# --- Übersicht zum Lesen und Korrigieren ---
if "--uebersicht" in sys.argv:
    cols = [l for l in ("de", "pt", "en", "es") if l in texts]
    esc = lambda s: str(s).replace("|", "\\|").replace("\n", " ")
    out = ["# Übersicht aller Texte (erzeugt von tools/check_i18n.py – nicht hier ändern, sondern in i18n/*.json)\n",
           "Gleiche Reihenfolge wie in den JSON-Dateien. Leere Zelle = noch nicht übersetzt (es erscheint der deutsche Text).\n",
           "| Schlüssel | " + " | ".join(c.upper() for c in cols) + " |", "|---|" + "---|" * len(cols)]
    raw = load(P("i18n", "pt.json")) or load(P("i18n", "de.json")) or {}   # pt.json hat alle Abschnitte, auch die Produkte
    for k in raw:
        if k.startswith("_"):
            out.append(f"| **{esc(k.strip('_ '))}** |" + " |" * len(cols))
        else:
            out.append(f"| `{k}` | " + " | ".join(esc(de.get(k, "") if c == "de" else texts[c].get(k, "")) for c in cols) + " |")
    open(P("i18n", "UEBERSICHT.md"), "w", encoding="utf-8").write("\n".join(out) + "\n")
    print("i18n/UEBERSICHT.md geschrieben.")

sys.exit(1 if errors else 0)
