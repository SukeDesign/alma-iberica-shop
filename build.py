#!/usr/bin/env python3
"""
ALMA IBÉRICA ONLINE SHOP – Mini-Generator
Setzt src/partials + src/pages zu fertigen HTML-Dateien zusammen (kein npm nötig).
Aufruf:  python3 build.py
Rebranding: BRAND-Block unten ändern + :root in assets/css/alma.css.
Die erzeugten HTML-Dateien liegen im Projektstamm und laufen ohne Server (Doppelklick).
"""
import html as _html, json, os, re, sys
from urllib.parse import quote
ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)

# ===================== KONFIGURATION (Global Theme) =====================
BRAND = {
    "brand": "Alma Ibérica",
    "promise": "Die Seele der Iberischen Halbinsel – authentisch, hochwertig, mit Liebe ausgewählt.",
    "base_url": "https://sukedesign.github.io/alma-iberica-shop",   # GitHub-Pages-URL (ohne Slash am Ende)
    "hours": "Mo–Fr 10–18 Uhr, Sa 10–14 Uhr",
    # --- Erfundene Kundendaten (Demo) ---
    "street": "Loremipsumstr. 422",
    "zip": "45128",
    "city": "Essen",
    "region_name": "Nordrhein-Westfalen",
    "region_code": "DE-NW",
    "country": "Deutschland",
    "lat": "51.4556",       # ungefähre Koordinaten Essen (Demo) – im Echtbetrieb exakt eintragen
    "lon": "7.0116",
    "address": "Loremipsumstr. 422, 45128 Essen",
    "pickup": "Essen, Loremipsumstr. 422",
    "phone": "0123 4567890",
    "phone_raw": "+491234567890",
    "email": "info@alma-iberica.shop",
    "whatsapp_url": "https://wa.me/491234567890",
    "free_ship": "69",      # Gratis-Versand ab (EUR)
    "ship_cost": "5.90",    # Standardversand
    "cool_cost": "4.90",    # Kühlversand-Aufschlag
    # Brief per Post (nur Gutscheine im Warenkorb) = Porto + Karte + Druck + Umschlag.
    # Porto: Standardbrief Deutsche Post (Stand Dez. 2026: 0,95 €; ab 01.01.2027 laut Ankündigung 1,15 €).
    # Karte, Druck, Umschlag: Richtwerte (geschätzt, keine Druckerei-Angebote). Summe muss zu place_order passen.
    "letter_cost": "1.95",  # Gesamtpreis Brief (EUR), = c_letter_cents in supabase/schema.sql
    "letter_cost_de": "1,95",  # dasselbe mit Komma für Texte
    "letter_detail_de": "Porto 0,95 € plus Karte, Druck und Umschlag (zusammen 1,95 €)",
}
BATCH = 8  # Produkte pro "Mehr laden"
# Sterne und Bewertungszahl der Demo-Produkte (rating/count unten) sind erfunden. Solange es keine echten,
# geprüften Kundenbewertungen gibt, bleibt das False: Karten, Produktseite und JSON-LD zeigen dann keine Bewertung
# (erfundene Bewertungen sind unzulässig, § 5b UWG / Anhang Nr. 23b/23c). Erst True, wenn echte Bewertungen
# vorliegen und der Hinweis zur Echtheitsprüfung auf der Produktseite steht.
SHOW_RATINGS = False

# ===================== SPRACHEN (i18n, Anleitung: i18n/ANLEITUNG.md) =====================
# Texte stehen in i18n/<sprache>.json (de = Quelle, pt/en/es = Übersetzungen). Deutsch liegt im Stammordner, die anderen
# Sprachen in den Ordnern pt/, en/ und es/ (gleiche Dateinamen). Fehlt ein Text oder ist er leer, erscheint der deutsche.
# i18n/sprachen.json: "freigegeben": false = Seiten gibt es, aber noindex und nicht in Sitemap/hreflang (Entwurf).
DEFAULT_LANG = "de"
SWITCH_ORDER = ["pt", "en", "es", "de"]   # Reihenfolge der Flaggen im Seitenkopf

def _load_json(path):
    try:
        with open(path, encoding="utf-8") as fh: return json.load(fh)
    except json.JSONDecodeError as ex:
        sys.exit(f"FEHLER in {os.path.relpath(path, ROOT)}: Zeile {ex.lineno}, Spalte {ex.colno}: {ex.msg}\n"
                 "  Häufige Ursachen: Komma am Zeilenende fehlt oder steht zu viel, oder ein \" im Text ist nicht als \\\" geschrieben.\n"
                 "  Prüfen: python tools/check_i18n.py")

LANGS = _load_json(P("i18n", "sprachen.json"))
TEXTS = {l: {k: v for k, v in (_load_json(P("i18n", l + ".json")) if os.path.exists(P("i18n", l + ".json")) else {}).items() if not k.startswith("_")} for l in LANGS}
CUR_LANG = DEFAULT_LANG      # Sprache der Seite, die gerade erzeugt wird (setzt der Hauptteil unten)
MISSING_KEYS = set()         # Schlüssel, die es nicht einmal auf Deutsch gibt (Tippfehler im Schlüssel)

def lang_prefix(lang): return "" if lang == DEFAULT_LANG else lang + "/"

def _tok(m):
    """{{platzhalter}} in Übersetzungen: Werte aus BRAND (z. B. {{phone}}); {{xyz_de}} = Zahl mit Komma; {{letter_detail}} = Brief-Kosten in der Sprache."""
    k = m.group(1)
    if k == "letter_detail": return T("brand.letter_detail")
    if k == "hours": return T("brand.hours")          # Öffnungszeiten in der Sprache der Seite
    if k == "promise": return T("brand.promise")
    if k.endswith("_de") and k[:-3] in BRAND and re.fullmatch(r"[\d.]+", str(BRAND[k[:-3]])): return str(BRAND[k[:-3]]).replace(".", ",")
    if k in BRAND: return str(BRAND[k])
    return m.group(0)

def T(key, **kw):
    """Text zum Schlüssel in der aktuellen Sprache (Rückfall: Deutsch). {name} in Texten wird aus kw ersetzt."""
    s = TEXTS.get(CUR_LANG, {}).get(key)
    if not isinstance(s, str) or not s.strip(): s = TEXTS.get(DEFAULT_LANG, {}).get(key)
    if not isinstance(s, str):
        MISSING_KEYS.add(key); return key
    s = re.sub(r"\{\{(\w+)\}\}", _tok, s)
    for k, v in kw.items(): s = s.replace("{" + k + "}", str(v))
    return s

def _kw(raw): return dict(x.split("=", 1) for x in raw.split("|") if "=" in x)

def apply_t(html):
    """{{t:schluessel}} = Text (wird maskiert, außer der Schlüssel endet auf _html); {{ta:schluessel}} = Text für ein Attribut (maskiert auch Anführungszeichen).
    Werte für {name}-Platzhalter: {{t:schluessel|name=Wert|n=3}}."""
    html = re.sub(r"\{\{t:([\w.\-]+)((?:\|\w+=[^|}]*)*)\}\}", lambda m: T(m.group(1), **_kw(m.group(2))) if m.group(1).endswith("_html") else _html.escape(T(m.group(1), **_kw(m.group(2))), quote=False), html)
    return re.sub(r"\{\{ta:([\w.\-]+)((?:\|\w+=[^|}]*)*)\}\}", lambda m: _html.escape(T(m.group(1), **_kw(m.group(2))), quote=True), html)

def Tx(key, default):
    """Wie T, aber ohne Fehlermeldung: gibt es den Schlüssel auch auf Deutsch nicht, gilt default (Seiten, die noch nicht umgestellt sind)."""
    s = TEXTS.get(CUR_LANG, {}).get(key)
    if isinstance(s, str) and s.strip(): return T(key)
    return T(key) if key in TEXTS.get(DEFAULT_LANG, {}) else default
def TH(key, **kw): return _html.escape(T(key, **kw), quote=False)    # Text für HTML-Inhalt aus Python (Schlüssel ohne _html)
def TA(key, **kw): return _html.escape(T(key, **kw), quote=True)     # Text für ein Attribut aus Python

def pt(p, field):
    """Produkttext (name oder desc) in der Sprache der Seite. Deutsch steht in PRODUCTS (build.py), die Übersetzungen unter prod.<id>.<feld> in i18n/<sprache>.json."""
    if CUR_LANG != DEFAULT_LANG:
        s = TEXTS.get(CUR_LANG, {}).get(f"prod.{p['id']}.{field}")
        if isinstance(s, str) and s.strip(): return s
    return p[field]
def pextra(pid, field, default):
    if CUR_LANG != DEFAULT_LANG:
        s = TEXTS.get(CUR_LANG, {}).get(f"prod.{pid}.{field}")
        if isinstance(s, str) and s.strip(): return s
    return default
ALLERGEN_KEYS = {"Fisch (Dorsch)": "allergen.fish_cod", "Fisch": "allergen.fish", "keine": "allergen.none", "Weizen": "allergen.wheat", "Milch": "allergen.milk", "Eier": "allergen.eggs", "Gluten": "allergen.gluten", "Sulfite": "allergen.sulfites"}
ORIGIN_KEYS = {"Portugal": "origin.pt", "Spanien": "origin.es", "Portugal (Azoren)": "origin.pt_azores"}
NUTRITION_KEYS = {"Brennwert": "nutrition.energy", "Fett": "nutrition.fat", "Kohlenhydrate": "nutrition.carbs", "Eiweiß": "nutrition.protein", "Salz": "nutrition.salt"}
def allergens_txt(p): return ", ".join(T(ALLERGEN_KEYS[t]) if t in ALLERGEN_KEYS else t for t in p["allergens"].split(", "))
def origin_txt(p): return T(ORIGIN_KEYS[p["origin"]]) if p["origin"] in ORIGIN_KEYS else p["origin"]
def faq_items():
    out, i = [], 1
    while TEXTS[DEFAULT_LANG].get(f"faq.{i}.q"):
        out.append((T(f"faq.{i}.q"), T(f"faq.{i}.a"))); i += 1
    return out

# ===================== PRODUKTDATEN (Demo, erfundene Marken) =====================
# unit: "kg" oder "l"; amount in g bzw. ml
PRODUCTS = [
 dict(id="bacalhau-graudo", name="Bacalhau Graúdo, Stockfisch getrocknet", brand="Casa do Mar", cat="bacalhau", region="douro", price=24.90, amount=1000, unit="kg", rating=4.8, count=212, stock=14, badges=["import"], cool=False, img="bacalhau", bio=False, trad=True,
      desc="Handverlesener Gadus morhua, nach traditioneller Art gesalzen und luftgetrocknet. Vor der Zubereitung 36–48 Std. wässern.", allergens="Fisch (Dorsch)", origin="Portugal"),
 dict(id="azeite-alentejo", name="Azeite Virgem Extra, Alentejo 0,5 l", brand="Herdade Aurora", cat="oel", region="alentejo", price=11.90, amount=500, unit="l", rating=4.9, count=167, stock=40, badges=["bestseller"], cool=False, img="olivenoel", bio=True, trad=True,
      desc="Fruchtiges, leicht pfeffriges Olivenöl aus Cobrançosa- und Picual-Oliven, kalt extrahiert.", allergens="keine", origin="Portugal"),
 dict(id="pasteis-de-nata", name="Pastéis de Nata, tiefgekühlt, 6 Stück", brand="Doçaria Lusa", cat="brot", region="minho", price=6.90, amount=360, unit="kg", rating=4.9, count=341, stock=3, badges=["bestseller","cool"], cool=True, img="pasteis", bio=False, trad=True,
      desc="Blätterteig-Törtchen mit Vanillecreme – 12 Min. aufbacken, bis die Oberseite karamellisiert.", allergens="Weizen, Milch, Eier, Gluten", origin="Portugal"),
 dict(id="alentejo-tinto", name="Alentejo DOC Tinto 2021, 0,75 l", brand="Herdade Aurora", cat="wein", region="alentejo", price=12.90, amount=750, unit="l", rating=4.7, count=104, stock=26, badges=["new"], cool=False, img="wein-alentejo", bio=False, trad=False,
      desc="Samtiger Rotwein aus Aragonez und Trincadeira mit reifen roten Früchten und weichen Tanninen.", allergens="Sulfite", origin="Portugal"),
 dict(id="rioja-reserva", name="Rioja Reserva 2018, 0,75 l", brand="Bodega Vega Alta", cat="wein", region="rioja", price=16.50, amount=750, unit="l", rating=4.6, count=76, stock=18, badges=[], cool=False, img="wein-rioja", bio=False, trad=False,
      desc="Tempranillo-Cuvée, 24 Monate im Eichenfass gereift – Vanille, Leder und rote Frucht.", allergens="Sulfite", origin="Spanien"),
 dict(id="porto-tawny-10", name="Vinho do Porto Tawny 10 Anos, 0,75 l", brand="Quinta da Serra", cat="wein", region="douro", price=21.90, amount=750, unit="l", rating=4.8, count=121, stock=9, badges=["import"], cool=False, img="portwein", bio=False, trad=True,
      desc="Nussig-karamelliger Tawny im Fass gereift – ideal zu Käse und Schokolade.", allergens="Sulfite", origin="Portugal"),
 dict(id="jamon-iberico-bellota", name="Jamón Ibérico de Bellota, handgeschnitten, 100 g", brand="Dehesa Real", cat="schinken", region="andalusien", price=12.90, amount=100, unit="kg", rating=4.9, count=88, stock=22, badges=["cool"], cool=True, img="jamon", bio=False, trad=True,
      desc="Eichel-gemästeter Ibérico-Schinken, 36 Monate gereift, hauchdünn aufgeschnitten und vakuumiert.", allergens="keine", origin="Spanien"),
 dict(id="manchego-curado", name="Queso Manchego Curado D.O.P., 250 g", brand="Finca Llanura", cat="kaese", region="kastilien", price=8.90, amount=250, unit="kg", rating=4.7, count=134, stock=31, badges=["cool"], cool=True, img="manchego", bio=False, trad=True,
      desc="Schafskäse aus Rohmilch, 6 Monate gereift, kräftig-nussig im Geschmack.", allergens="Milch", origin="Spanien"),
 dict(id="chourico-carne", name="Chouriço de Carne, geräuchert, 250 g", brand="Casa do Monte", cat="schinken", region="alentejo", price=5.90, amount=250, unit="kg", rating=4.6, count=159, stock=45, badges=[], cool=False, img="chourico", bio=False, trad=True,
      desc="Paprikawurst nach Hausrezept, über Eichenholz geräuchert – perfekt für Feijoada und Grill.", allergens="keine", origin="Portugal"),
 dict(id="sardinhas-azeite", name="Sardinhas em Azeite, 120 g", brand="Conservas Atlântico", cat="konserven", region="minho", price=3.90, amount=120, unit="kg", rating=4.8, count=203, stock=120, badges=["import"], cool=False, img="sardinhas", bio=False, trad=True,
      desc="Sardinen von der Atlantikküste, von Hand verpackt und in Olivenöl eingelegt.", allergens="Fisch", origin="Portugal"),
 dict(id="cafe-torrado", name="Café Torrado em Grão, 500 g", brand="Torra Lusa", cat="kaffee", region="alentejo", price=9.90, amount=500, unit="kg", rating=4.5, count=64, stock=0, badges=[], cool=False, img="delta-cafe", bio=False, trad=True,
      desc="Mittelkräftige Röstung nach portugiesischer Art, mit Schokoladennote und wenig Säure.", allergens="keine", origin="Portugal"),
 dict(id="ginja-licor", name="Ginja Likör mit Sauerkirschen, 0,7 l", brand="Casa Óbidos", cat="spirituosen", region="alentejo", price=13.90, amount=700, unit="l", rating=4.7, count=57, stock=16, badges=[], cool=False, img="ginja", bio=False, trad=True,
      desc="Sauerkirschlikör nach klassischem Rezept – traditionell im Schokoladenbecher serviert.", allergens="keine", origin="Portugal"),
 dict(id="moscatel-setubal", name="Moscatel de Setúbal, Süßwein, 0,75 l", brand="Adega da Arrábida", cat="wein", region="setubal", price=14.90, amount=750, unit="l", rating=4.7, count=42, stock=21, badges=["import"], cool=False, img="moscatel", bio=False, trad=True,
      desc="Goldgelber, aromatischer Süßwein von der Halbinsel Setúbal mit Noten von Orangenblüte, Honig und getrockneten Aprikosen – schön zu Käse, Mandelgebäck und Desserts.", allergens="Sulfite", origin="Portugal"),
 dict(id="vinho-verde-doc", name="Vinho Verde DOC Branco, 0,75 l", brand="Quinta do Lima", cat="wein", region="minho", price=8.90, amount=750, unit="l", rating=4.6, count=91, stock=38, badges=[], cool=False, img="vinho-verde", bio=False, trad=False,
      desc="Leichter, spritziger Weißwein aus dem Minho mit Zitrus- und Apfelnoten – ideal zu Fisch und Meeresfrüchten.", allergens="Sulfite", origin="Portugal"),
 dict(id="queijo-de-cabra", name="Queijo de Cabra, Ziegenkäse, 250 g", brand="Serra Verde", cat="kaese", region="alentejo", price=7.50, amount=250, unit="kg", rating=4.7, count=63, stock=12, badges=["cool"], cool=True, img="queijo-cabra", bio=False, trad=True,
      desc="Cremig-milder Ziegenkäse mit feiner Säure, nach traditionellem Rezept gereift.", allergens="Milch", origin="Portugal"),
 dict(id="queijo-da-ilha", name="Queijo da Ilha, Schnittkäse, 300 g", brand="Ilha Azul", cat="kaese", region="azoren", price=9.90, amount=300, unit="kg", rating=4.8, count=72, stock=15, badges=["import","cool"], cool=True, img="queijo-ilha", bio=False, trad=True,
      desc="Würziger Kuhmilchkäse von den Azoren mit kräftigem Aroma und goldgelber Rinde.", allergens="Milch", origin="Portugal (Azoren)"),
 dict(id="farinheira", name="Farinheira, portugiesische Mehlwurst, 200 g", brand="Casa do Monte", cat="schinken", region="alentejo", price=4.90, amount=200, unit="kg", rating=4.5, count=48, stock=33, badges=[], cool=False, img="farinheira", bio=False, trad=True,
      desc="Geräucherte Wurst aus Weizenmehl und Schweinefett, gewürzt mit Paprika – klassisch gebraten oder im Eintopf.", allergens="Weizen, Gluten", origin="Portugal"),
 dict(id="mel-de-portugal", name="Mel de Portugal, Blütenhonig, 500 g", brand="Apiário Serra", cat="suess", region="alentejo", price=8.90, amount=500, unit="kg", rating=4.9, count=86, stock=52, badges=[], cool=False, img="mel", bio=False, trad=True,
      desc="Milder Blütenhonig aus portugiesischer Imkerei mit Lavendelnote.", allergens="keine", origin="Portugal"),
]
CATS = {"wein":"Wein","bacalhau":"Fisch","oel":"Olivenöl","brot":"Brot & Gebäck","schinken":"Schinken & Wurst","kaese":"Käse","konserven":"Konserven","kaffee":"Kaffee","spirituosen":"Spirituosen","suess":"Süßes & Gebäck"}
REGIONS = {"alentejo":"Alentejo","douro":"Douro","minho":"Minho","setubal":"Setúbal","lisboa":"Lisboa","porto":"Porto","rioja":"Rioja","andalusien":"Andalusien","katalonien":"Katalonien","kastilien":"Kastilien-La Mancha","azoren":"Azoren"}
BADGE = {"bestseller":("badge-bestseller","badge.bestseller"),"new":("badge-new","badge.new"),"cool":("badge-cool","badge.cool"),"import":("badge-import","badge.import")}   # zweiter Wert = Schlüssel in i18n/*.json

def eur(x): return f"{x:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") + " €"
def base(p):
    per = p["price"] / p["amount"] * 1000
    return f"{eur(per)} / {p['unit']}"
def stock_html(p):
    if p["stock"] == 0: return f'<span class="stock stock-out"><i class="bi bi-x-circle" aria-hidden="true"></i> {T("stock.out")}</span>'
    if p["stock"] <= 5: return f'<span class="stock stock-low"><i class="bi bi-exclamation-circle" aria-hidden="true"></i> {T("stock.low", n=p["stock"])}</span>'
    return f'<span class="stock stock-ok"><i class="bi bi-check-circle" aria-hidden="true"></i> {T("stock.ok")}</span>'
def stars(r):
    full = int(r); half = 1 if r - full >= .5 else 0
    s = '<i class="bi bi-star-fill" aria-hidden="true"></i>' * full + ('<i class="bi bi-star-half" aria-hidden="true"></i>' if half else '') + '<i class="bi bi-star" aria-hidden="true"></i>' * (5 - full - half)
    return s

# Produktbilder, die mit KI erzeugt wurden -> Badge "KI-generiert"
AI_IMGS = {"bacalhau","chourico","farinheira","mel","pasteis","queijo-cabra","queijo-ilha","wein-alentejo","olivenoel","delta-cafe","gutschein","ginja","manchego","portwein","wein-rioja","jamon","sardinhas","vinho-verde","moscatel","rissois-camarao","korb-sabor"}
def ai_badge(): return f'<span class="ai-badge">{T("badge.ai")}</span>'

def rating_row(p):
    if not SHOW_RATINGS: return ""
    return f'<div><span class="stars" role="img" aria-label="{TA("rating.aria", v=str(p["rating"]).replace(".", ","))}">{stars(p["rating"])}</span> <span class="rating-count">({p["count"]})</span></div>\n    '

def pdp_rating(p):
    if not SHOW_RATINGS: return ""
    return f'<p><span class="stars" role="img" aria-label="{TA("rating.aria", v=str(p["rating"]).replace(".", ","))}">{stars(p["rating"])}</span> <span>{TH("rating.count", n=p["count"])}</span></p>'

BESTSELLER_IDS = ("bacalhau-graudo","azeite-alentejo","pasteis-de-nata","chourico-carne","alentejo-tinto","jamon-iberico-bellota","ginja-licor")
PDP_EXTRA = {   # Angaben, die nur für einzelne Produkte belegt sind (Zutaten, Nährwerte). Alle anderen zeigen einen Platzhalter in [ ].
 "bacalhau-graudo": dict(ingredients="Dorsch (Gadus morhua), Meersalz.", nutrition_caption="Durchschnittliche Nährwerte je 100 g (gewässert, Beispielwerte)",
                         nutrition=[("Brennwert","355 kJ / 84 kcal"),("Fett","0,7 g"),("Kohlenhydrate","0 g"),("Eiweiß","19 g"),("Salz","1,8 g")]),
}
def product_file(p):
    """Dateiname der vorab erzeugten Produktseite (Suchmaschinen und KI-Crawler brauchen eine eigene Adresse je Produkt)."""
    return f'produkt-{p["id"]}.html'
def weight_txt(p):
    """Nettomenge für die Produktseite: 1 kg, 250 g, 0,75 l"""
    a = p["amount"]
    if p["unit"] == "l": return f"{a / 1000:g}".replace(".", ",") + " l"
    return f"{a / 1000:g}".replace(".", ",") + " kg" if a >= 1000 else f"{a} g"
def related_ids(p, n=4):
    """Ähnliche Produkte: erst gleiche Kategorie, dann gleiche Region, dann Bestseller; nie das Produkt selbst."""
    pick = []
    for pool in ([q for q in PRODUCTS if q["cat"] == p["cat"]], [q for q in PRODUCTS if q["region"] == p["region"]], [q for q in PRODUCTS if q["id"] in BESTSELLER_IDS], PRODUCTS):
        for q in pool:
            if q["id"] != p["id"] and q["id"] not in pick and len(pick) < n: pick.append(q["id"])
    return pick

def card(p, hidden=False):
    nm = pt(p, "name")
    badges = "".join(f'<span class="badge {BADGE[b][0]}">{T(BADGE[b][1])}</span>' for b in p["badges"])
    out = p["stock"] == 0
    add = (f'<button type="button" class="btn p-add" disabled aria-label="{T("card.unavailable")}" title="{T("card.unavailable")}"><i class="bi bi-cart-x-fill" aria-hidden="true"></i></button>' if out else
           f'<button type="button" class="btn p-add" data-add="{p["id"]}" aria-label="{T("card.add_named", name=nm)}" title="{T("card.add")}"><i class="bi bi-cart-fill" aria-hidden="true"></i></button>')
    return f'''<article class="p-card" data-id="{p["id"]}" data-cat="{p["cat"]}" data-region="{p["region"]}" data-price="{p["price"]}" data-stock="{p["stock"]}" data-cool="{int(p["cool"])}" data-bio="{int(p["bio"])}" data-trad="{int(p["trad"])}" data-allergens="{p["allergens"].lower()}" data-rating="{p["rating"]}" data-name="{nm}" data-brand="{p["brand"]}"{" hidden" if hidden else ""}>
  <div class="p-media"><a class="p-media-link" href="{product_file(p)}" tabindex="-1" aria-hidden="true"><img src="assets/img/{p["img"]}.webp?v=2" alt="{nm}" width="307" height="409" loading="lazy" decoding="async"></a>{ai_badge() if p["img"] in AI_IMGS else ""}<div class="p-badges">{badges}</div>
    <button type="button" class="p-wish" data-wish="{p["id"]}" aria-pressed="false" aria-label="{T("wish.add_named", name=nm)}"><i class="bi bi-heart" aria-hidden="true"></i></button>
    <div class="p-add-wrap">{add}</div></div>
  <div class="p-body">
    <span class="p-brand">{p["brand"]}</span>
    <h3 class="p-title ai-clamp-2"><a href="{product_file(p)}">{nm}</a></h3>
    {rating_row(p)}<div class="p-priceline"><div class="p-price ai-price">{eur(p["price"])}</div><span class="p-ship ab-b-only"><i class="bi bi-truck" aria-hidden="true"></i> <span class="visually-hidden">{T("card.ship_std")} </span>{T("card.free_from", n=BRAND["free_ship"])}</span></div>
    <div class="p-base">{base(p)} · {T("card.vat")}</div>
    <div>{stock_html(p)}</div>
  </div>
</article>'''

def colcard(p, hidden=False):
    return f'<div class="col"{" hidden" if hidden else ""}>' + card(p) + '</div>'

def cards(sel):
    if sel == "all": ps = PRODUCTS
    elif sel == "bestseller": ps = [p for p in PRODUCTS if p["id"] in BESTSELLER_IDS]
    elif sel == "related": ps = [PRODUCTS[i] for i in (1, 9, 3, 8)]
    elif sel == "cross": ps = [PRODUCTS[i] for i in (1, 9, 8)]
    else: ps = [p for p in PRODUCTS if p["id"] in sel.split(",")]
    return ps

PAGES = {}  # filename -> dict(title, description, body_class, extra_head, robots, ld)
NOINDEX = "noindex, follow"
INDEX = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
def meta(f, title, desc, body_class="", extra_head="", ld=None, robots=INDEX): PAGES[f] = dict(title=title, description=desc, body_class=body_class, extra_head=extra_head, ld=ld, robots=robots)
SUF = " | Alma Ibérica"
# SEO: Titel ca. ≤ 60 Zeichen, Beschreibung ca. ≤ 155 Zeichen, Hauptkeyword + Ort (Essen) vorn
meta("index.html", None, None,
     extra_head='<link rel="preload" as="image" href="assets/img/slider/slide-1-640.webp" imagesrcset="assets/img/slider/slide-1-320.webp 320w, assets/img/slider/slide-1-480.webp 480w, assets/img/slider/slide-1-640.webp 640w, assets/img/slider/slide-1-800.webp 800w, assets/img/slider/slide-1-1280.webp 1280w" imagesizes="(min-width: 576px) 540px, 100vw" fetchpriority="high">')
meta("shop.html", None, None)
# product.html ist nur noch die Lade-Seite für Produkte, die ausschließlich in der Datenbank angelegt sind (?id=…), und leitet bekannte
# Produkte auf ihre eigene Seite um. Sie gehört nicht in die Trefferliste (noindex, nicht in der Sitemap); die Suchtreffer sind die produkt-*.html.
meta("product.html", None, None, "has-sticky-buy", robots=NOINDEX)
PAGES["product.html"].update(pdp=PRODUCTS[0], static=False)

def page_key(f): return "product.html" if f == "product.html" else f[:-5]
def page_text(f):
    """Titel und Beschreibung einer Seite in der Sprache der Seite (i18n/<sprache>.json: meta.<seite>.title / .desc; Produktseiten aus Name und Beschreibung)."""
    m = PAGES[f]
    if m.get("pdp") and m.get("static"): return product_title(m["pdp"]), product_desc(m["pdp"])
    k = page_key(f)
    return T(f"meta.{k}.title") + T("meta.product.suffix"), T(f"meta.{k}.desc")

def product_title(p):
    w, nm = weight_txt(p), pt(p, "name")
    return nm + ("" if w in nm else ", " + w) + T("meta.product.suffix")
def product_desc(p, limit=160):
    """Beschreibung für die Trefferliste. Vorrang hat der erste Satz der Produktbeschreibung (das ist das Einzigartige);
    passt er nicht in ca. 160 Zeichen, bleiben Name, Marke, Herkunft und Preis."""
    price = eur(p["price"]) + ("" if base(p).startswith(eur(p["price"])) else f' ({base(p)})')   # Grundpreis nur, wenn er sich vom Preis unterscheidet
    nm, origin = pt(p, "name"), origin_txt(p)
    first = re.split(r"\.\s+(?=[A-ZÄÖÜÁÀÂÃÉÈÊÍÓÔÕÚÇÑ¿¡])", pt(p, "desc"))[0].rstrip(".") + "."   # Satzende nur vor Großbuchstaben (nicht bei „12 Min. bei …“)
    ship = T("meta.product.ship", city=BRAND["city"])
    for k in ("meta.product.d1", "meta.product.d2", "meta.product.d3"):
        text = T(k, name=nm, origin=origin, first=first, price=price, ship=ship)
        if len(text) <= limit: return text
    return T("meta.product.d4", name=nm, brand=p["brand"], origin=origin, price=price, ship=ship)
# Eine vorab erzeugte Seite je Produkt (Pre-Rendering): Name, Preis, Beschreibung und strukturierte Daten stehen im HTML, nicht erst per JavaScript.
for _p in PRODUCTS:
    _f = product_file(_p)
    meta(_f, None, None, "has-sticky-buy")
    PAGES[_f].update(pdp=_p, static=True, tpl="product.html", page="product", og_image=f'{BRAND["base_url"]}/assets/img/{_p["img"]}.webp')
meta("cart.html", None, None, robots=NOINDEX)
meta("checkout.html", None, None, robots=NOINDEX)
meta("search.html", None, None, robots=NOINDEX)
meta("gifts.html", None, None)
meta("gutschein.html", None, None)
meta("account.html", None, None, robots=NOINDEX)
STATIC = {
 "terms.html": ("Allgemeine Geschäftsbedingungen (AGB)", "AGB"), "privacy.html": ("Datenschutzerklärung", "Datenschutz"),
 "withdrawal.html": ("Widerrufsbelehrung & Vertrag widerrufen", "Widerruf"), "imprint.html": ("Impressum", "Impressum"),
 "shipping.html": ("Versand, Kühlversand & Click & Collect", "Versand"), "faq.html": ("Häufige Fragen (FAQ)", "FAQ"),
 "contact.html": ("Kontakt, Öffnungszeiten & Anfahrt", "Kontakt"), "accessibility.html": ("Erklärung zur Barrierefreiheit (BFSG)", "Barrierefreiheit"),
 "credits.html": ("Bildnachweis", "Bildnachweis"),
}
for f, (t, s_) in STATIC.items(): meta(f, None, None)
# Titel und Beschreibungen aller Seiten (auch der Rechtstexte) stehen in i18n/<sprache>.json unter meta.<seite>.title / .desc.
meta("faq.html", None, None)
meta("contact.html", None, None)
meta("shipping.html", None, None)

# ===================== SEO / GEO: strukturierte Daten (JSON-LD) =====================
def abs_(u, lang=None):   # Startseite = "/" bzw. "/en/" (einheitlich mit Sitemap); ohne lang: Sprache der Seite, die gerade erzeugt wird
    return f'{BRAND["base_url"]}/{lang_prefix(lang or CUR_LANG)}{"" if u == "index.html" else u}'

def ld_business():
    """Organization + lokales Geschäft + WebSite (auf jeder Seite). NAP-Daten (Name, Adresse, Telefon) kommen nur aus BRAND."""
    b = BRAND["base_url"]
    addr = {"@type":"PostalAddress","streetAddress":BRAND["street"],"postalCode":BRAND["zip"],"addressLocality":BRAND["city"],"addressRegion":BRAND["region_name"],"addressCountry":"DE"}
    hours = [{"@type":"OpeningHoursSpecification","dayOfWeek":["Monday","Tuesday","Wednesday","Thursday","Friday"],"opens":"10:00","closes":"18:00"},
             {"@type":"OpeningHoursSpecification","dayOfWeek":"Saturday","opens":"10:00","closes":"14:00"}]
    maps = "https://www.google.com/maps/search/?api=1&query=" + (BRAND["street"] + ", " + BRAND["zip"] + " " + BRAND["city"]).replace(" ", "+")
    return {"@context":"https://schema.org","@graph":[
        {"@type":"Organization","@id":b+"/#organization","name":BRAND["brand"],"alternateName":BRAND["brand"]+" Online Shop","url":b,"logo":b+"/assets/img/favicon.svg","slogan":BRAND["promise"],
         "email":BRAND["email"],"telephone":BRAND["phone_raw"],"address":addr,
         "contactPoint":[{"@type":"ContactPoint","contactType":"customer service","telephone":BRAND["phone_raw"],"email":BRAND["email"],"areaServed":"DE","availableLanguage":["de"]}]},
        {"@type":["Store","LocalBusiness"],"@id":b+"/#store","name":BRAND["brand"],"description":"Online-Shop und Abholstation für portugiesische und spanische Feinkost, Wein, Bacalhau und Olivenöl in Essen.",
         "url":b,"image":b+"/assets/img/hero.webp","logo":b+"/assets/img/favicon.svg","telephone":BRAND["phone_raw"],"email":BRAND["email"],"address":addr,
         "geo":{"@type":"GeoCoordinates","latitude":BRAND["lat"],"longitude":BRAND["lon"]},"hasMap":maps,
         "openingHoursSpecification":hours,"priceRange":"€€","currenciesAccepted":"EUR","paymentAccepted":"Kreditkarte, Google Pay, PayPal",
         "areaServed":[{"@type":"Country","name":"Deutschland"},{"@type":"City","name":BRAND["city"]}],
         "knowsAbout":["Portugiesische Feinkost","Spanische Feinkost","Bacalhau","Olivenöl","Portwein","Rioja","Jamón Ibérico"],
         "parentOrganization":{"@id":b+"/#organization"}},
        {"@type":"WebSite","@id":b+"/#website","url":b,"name":BRAND["brand"]+" Online Shop","inLanguage":LANGS[CUR_LANG]["hreflang"],"publisher":{"@id":b+"/#organization"},
         "potentialAction":{"@type":"SearchAction","target":{"@type":"EntryPoint","urlTemplate":b+"/search.html?q={search_term_string}"},"query-input":"required name=search_term_string"}}]}

def ld_for(f):
    b = BRAND["base_url"]; m = PAGES[f]
    page = lambda t: {"@context":"https://schema.org","@type":t,"@id":abs_(f)+"#webpage","url":abs_(f),"name":page_text(f)[0],"description":page_text(f)[1],"inLanguage":LANGS[CUR_LANG]["hreflang"],"isPartOf":{"@id":b+"/#website"},"about":{"@id":b+"/#store"}}
    out = []
    if f == "index.html": out.append(page("WebPage"))
    if f == "shop.html":
        out.append(page("CollectionPage"))
        # Alle Produkte mit eigener Adresse, Preis und Verfügbarkeit direkt im HTML (KI-Crawler führen kein JavaScript aus).
        purl = lambda i, p: abs_(product_file(p))
        out.append({"@context":"https://schema.org","@type":"ItemList","name":T("ld.products_list"),"numberOfItems":len(PRODUCTS),"itemListElement":[
            {"@type":"ListItem","position":i+1,"url":purl(i,p),"item":{"@type":"Product","name":pt(p,"name"),"url":purl(i,p),"sku":p["id"],"image":f'{BRAND["base_url"]}/assets/img/{p["img"]}.webp',
             "description":pt(p,"desc"),"brand":{"@type":"Brand","name":p["brand"]},
             "offers":{"@type":"Offer","priceCurrency":"EUR","price":f'{p["price"]:.2f}',"availability":"https://schema.org/InStock" if p["stock"] > 0 else "https://schema.org/OutOfStock","url":purl(i,p)}}}
            for i,p in enumerate(PRODUCTS)]})
    if f == "contact.html": out.append(page("ContactPage"))
    if m.get("static"):   # vorab erzeugte Produktseite: Product-Schema des jeweiligen Produkts
        pid = m["pdp"]
        cool = pid["cool"]
        rate = float(BRAND["ship_cost"]) + (float(BRAND["cool_cost"]) if cool else 0)   # Kühlware reist im Kühlversand (Aufschlag je Bestellung)
        ship = {"@type":"OfferShippingDetails","shippingRate":{"@type":"MonetaryAmount","value":f"{rate:.2f}","currency":"EUR"},"shippingDestination":{"@type":"DefinedRegion","addressCountry":"DE"},
                "deliveryTime":{"@type":"ShippingDeliveryTime","handlingTime":{"@type":"QuantitativeValue","minValue":0,"maxValue":1,"unitCode":"DAY"},"transitTime":{"@type":"QuantitativeValue","minValue":1 if cool else 2,"maxValue":2 if cool else 4,"unitCode":"DAY"}}}
        ret = {"@type":"MerchantReturnPolicy","applicableCountry":"DE","returnPolicyCategory":"https://schema.org/MerchantReturnFiniteReturnWindow","merchantReturnDays":14,"returnMethod":"https://schema.org/ReturnByMail"}
        out.append({"@context":"https://schema.org","@type":"Product","@id":abs_(f)+"#product","name":pt(pid,"name"),"sku":pid["id"],"image":[f"{b}/assets/img/{pid['img']}.webp"],"description":pt(pid,"desc"),
            "brand":{"@type":"Brand","name":pid["brand"]},"category":T("cat." + pid["cat"]),"countryOfOrigin":{"@type":"Country","name":pid["origin"].split(" (")[0]},
            **({"aggregateRating":{"@type":"AggregateRating","ratingValue":str(pid["rating"]),"reviewCount":str(pid["count"])}} if SHOW_RATINGS else {}),
            "offers":{"@type":"Offer","priceCurrency":"EUR","price":f"{pid['price']:.2f}","availability":"https://schema.org/InStock" if pid["stock"] > 0 else "https://schema.org/OutOfStock",
                "itemCondition":"https://schema.org/NewCondition","url":abs_(f),"seller":{"@id":b+"/#store"},"shippingDetails":ship,"hasMerchantReturnPolicy":ret}})
    if f == "faq.html":
        out.append({"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in faq_items()]})
    return "".join(f'<script type="application/ld+json">{json.dumps(o, ensure_ascii=False)}</script>' for o in out)

# FAQ: kurze, in sich verständliche Antworten (Rich Results + Zitate in KI-Antworten / GEO) stehen in i18n/<sprache>.json unter faq.<n>.q / faq.<n>.a (faq_items()).

# Chatbot Galo (implementierungsplan-chatbot.md): Widget, CSS und JS nur auf diesen Seiten (dazu alle Produktseiten produkt-*.html).
# Neue Seite mit Chat: hier eintragen (und die Datenschutzseite, Abschnitt #chatbot, bleibt gültig).
GALO_PAGES = {"index.html", "shop.html", "product.html"}

def pdp_vars(p):
    """Platzhalter {{p_…}} der Produktvorlage src/pages/product.html. Alles aus PRODUCTS; Zutaten und Nährwerte nur, wo sie belegt sind (PDP_EXTRA)."""
    e = _html.escape
    extra = PDP_EXTRA.get(p["id"], {})
    badge_keys = list(p["badges"]) + (["bestseller"] if p["id"] in BESTSELLER_IDS else [])
    badges = "".join(f'<span class="badge {BADGE[b][0]}">{T(BADGE[b][1])}</span>' for b in dict.fromkeys(badge_keys))
    nutrition = ""
    if extra.get("nutrition"):
        rows = "".join(f'<tr><th scope="row">{e(T(NUTRITION_KEYS[k]) if k in NUTRITION_KEYS else k)}</th><td data-label="{TA("pdp.value")}">{e(v)}</td></tr>' for k, v in extra["nutrition"])
        nutrition = (f'<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#p-nutrition" aria-expanded="false" aria-controls="p-nutrition">{TH("pdp.nutrition")}</button></h2>'
                     '<div id="p-nutrition" class="accordion-collapse collapse"><div class="accordion-body"><div class="table-responsive"><table class="table table-sm table-stack mb-0">'
                     f'<caption>{e(pextra(p["id"], "nutrition_caption", extra["nutrition_caption"]))}</caption><thead><tr><th scope="col">{TH("pdp.nutrient")}</th><th scope="col">{TH("pdp.value")}</th></tr></thead><tbody>{rows}</tbody></table></div></div></div></div>')
    return dict(
        p_id=p["id"], p_lang="es" if p["origin"].startswith("Spanien") else "pt", p_img=p["img"], p_name=e(pt(p, "name")), p_name_attr=e(pt(p, "name"), quote=True), p_brand=e(p["brand"]), p_badges=badges,
        p_price=eur(p["price"]), p_base=base(p), p_weight=weight_txt(p), p_stock=stock_html(p), p_desc=e(pt(p, "desc")),
        p_ai_hidden="" if p["img"] in AI_IMGS else " hidden", p_add_disabled=" disabled" if p["stock"] == 0 else "",
        p_ingredients=e(pextra(p["id"], "ingredients", extra["ingredients"])) if extra.get("ingredients") else T("pdp.no_ingredients"),
        p_allergens=e(allergens_txt(p)), p_origin=e(origin_txt(p)), p_nutrition=nutrition,
        p_related=",".join(related_ids(p)), p_rating=pdp_rating(p))

def lang_switch(f):
    """Sprachumschalter im Seitenkopf: Links auf dieselbe Seite in der anderen Sprache (nicht Schaltflächen, es wird die Seite gewechselt)."""
    out = []
    for l in SWITCH_ORDER:
        if l not in LANGS: continue
        here = l == CUR_LANG
        href = f if here else (lang_prefix(l) + f if CUR_LANG == DEFAULT_LANG else ("../" + lang_prefix(l) + f))
        out.append(f'<a class="lang-btn" href="{href}" lang="{l}" hreflang="{LANGS[l]["hreflang"]}" data-lang="{l}"{" aria-current=" + chr(34) + "true" + chr(34) if here else ""} aria-label="{_html.escape(LANGS[l]["name"], quote=True)}"><img src="assets/img/flags/{l}.svg" width="20" height="14" alt=""><span class="lang-code">{l.upper()}</span></a>')
    return "\n        ".join(out)

def hreflang_links(f):
    """Verweise auf die Sprachfassungen derselben Seite (nur freigegebene Sprachen; x-default = Deutsch)."""
    live = [l for l in LANGS if LANGS[l].get("freigegeben")]
    out = [f'<link rel="alternate" hreflang="{LANGS[l]["hreflang"]}" href="{abs_(f, l)}">' for l in live]
    return "\n  ".join(out + [f'<link rel="alternate" hreflang="x-default" href="{abs_(f, DEFAULT_LANG)}">'])

def rebase_assets(html):
    """Seiten in en/, pt/, es/ liegen eine Ebene tiefer: Pfade zu assets/ in allen Tags bekommen ../ davor."""
    return re.sub(r"<[^>]*>", lambda mo: re.sub(r"(?<=[\"'(, ])assets/", "../assets/", mo.group(0)), html)

LEGAL_PAGES = {"terms.html", "privacy.html", "withdrawal.html", "imprint.html", "accessibility.html"}
def legal_note(f):
    """Hinweis über dem Rechtstext in pt/en/es: Übersetzung nur zur Information, verbindlich ist die deutsche Seite (liegt eine Ebene höher)."""
    if CUR_LANG == DEFAULT_LANG or f not in LEGAL_PAGES: return ""
    return '<p class="alert alert-warning"><i class="bi bi-info-circle" aria-hidden="true"></i> ' + T("legal.note_html", href="../" + f) + '</p>'

def render(f, body):
    m = PAGES[f]
    part = lambda n: open(P("src","partials",n+".html"), encoding="utf-8").read()
    galo = f in GALO_PAGES or bool(m.get("static"))
    vars_ = dict(BRAND)
    live = bool(LANGS[CUR_LANG].get("freigegeben"))
    vars_.update(hours=T("brand.hours"), promise=T("brand.promise"), html_lang=CUR_LANG, og_locale=LANGS[CUR_LANG]["og_locale"], lang=CUR_LANG,
                 root="" if CUR_LANG == DEFAULT_LANG else "../", lang_switch=lang_switch(f), hreflang_links=hreflang_links(f),
                 i18n_script=f'<script src="assets/dist/i18n-{CUR_LANG}.min.js" defer></script>',
                 products_script=f'<script src="assets/dist/products{"" if CUR_LANG == DEFAULT_LANG else "-" + CUR_LANG}.min.js" defer></script>')
    title, description = page_text(f)
    title, description = title.replace('"', "&quot;"), description.replace('"', "&quot;")
    vars_.update(title=title, description=description, canonical=abs_(f), page=m.get("page", f.replace(".html","")), robots=m["robots"] if live else NOINDEX,
                 og_image=m.get("og_image", BRAND["base_url"] + "/assets/img/hero.webp"),
                 og_alt=_html.escape(pt(m["pdp"], "name") if m.get("pdp") and m.get("static") else T("meta.og_alt"), quote=True),
                 p_static=" data-static" if m.get("static") else "",
                 body_class=(m["body_class"] + " has-galo").strip() if galo else m["body_class"],
                 extra_head=m["extra_head"] + ('<link rel="stylesheet" href="assets/dist/galo.min.css">' if galo else ""),
                 legal_note=legal_note(f),
                 galo_widget=apply_t(part("galo")) if galo else "",
                 galo_script='<script src="assets/dist/galo-aussprache.min.js" defer></script>\n<script src="assets/dist/galo.min.js" defer></script>' if galo else "",
                 account_script='<script src="assets/dist/account.min.js" defer></script>' if f == "account.html" else "",
                 checkout_script='<script src="assets/dist/checkout-prefill.min.js" defer></script>' if f == "checkout.html" else "")
    if m.get("pdp"):
        vars_.update(pdp_vars(m["pdp"]))
        body = body.replace("{{cards:related}}", "{{cards:" + vars_["p_related"] + "}}")
    vars_["ld_org"] = json.dumps(ld_business(), ensure_ascii=False)
    vars_["ld_page"] = ld_for(f)
    html = part("head") + part("header") + body + part("footer")
    html = apply_t(html)
    html = re.sub(r"\{\{cards:([^}]+)\}\}", lambda mo: "\n".join(card(p, hidden=False) for p in cards(mo.group(1))), html)
    html = re.sub(r"\{\{colcards:([^}]+)\}\}", lambda mo: "\n".join(colcard(p) for p in cards(mo.group(1))), html)
    html = re.sub(r"\{\{shopcards\}\}", lambda mo: "\n".join(colcard(p, hidden=(i >= BATCH)) for i, p in enumerate(PRODUCTS)), html)
    for k, v in vars_.items(): html = html.replace("{{"+k+"}}", str(v))
    left = re.findall(r"\{\{[^}]+\}\}", html)
    if left: print("WARN ungelöste Platzhalter in", lang_prefix(CUR_LANG) + f, set(left))
    if CUR_LANG != DEFAULT_LANG:
        html = rebase_assets(html)
        os.makedirs(P(CUR_LANG), exist_ok=True)
    open(P(lang_prefix(CUR_LANG) + f), "w", encoding="utf-8").write(html)

# ===================== Bildnachweis =====================
# Jede Datei in assets/img muss hier über ein Muster (fnmatch, relativ zu assets/img) erfasst sein.
# Felder: dateien, motiv, herkunft, urheber, lizenz, link, offen (True = Herkunft noch nicht belegt).
# Bei Lizenz "CC BY …" sind urheber, link und lizenz Pflicht (Namensnennung wird auf der Seite gezeigt).
PEXELS = "Pexels-Lizenz (kostenlos nutzbar, auch kommerziell)"
IMAGE_CREDITS = [
 dict(dateien=["slider/slide-1-*"], motiv="Pastéis de Nata auf Holzbrett (Startseite, Bild 1)", herkunft="Pexels (pexels.com)", urheber="Jacqueline Goncalves", urheber_link="https://www.pexels.com/@jacqueline-goncalves-2155137161/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-2-*"], motiv="Straßenbahn Linie 25 in Lissabon (Bild 2)", herkunft="Pexels (pexels.com)", urheber="Rainer Rohtla", urheber_link="https://www.pexels.com/@rainer-rohtla-2157494180/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-3-*"], motiv="Pastelaria-Vitrine mit Gebäck (Bild 3)", herkunft="Pexels (pexels.com)", urheber="Kader Azra Namuslu", urheber_link="https://www.pexels.com/@kadernamuslu/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-4-*"], motiv="Atlantikbrandung an der Küste (Bild 4)", herkunft="Pexels (pexels.com)", urheber="Susana Pinho", urheber_link="https://www.pexels.com/@susana-pinho-557811/", lizenz=PEXELS, link="https://www.pexels.com/license/", eigen=True),
 dict(dateien=["slider/slide-5-*"], motiv="Pastéis de Nata mit Zimt (Bild 5)", herkunft="Pexels (pexels.com)", urheber="Recep Tayyip Çelik", urheber_link="https://www.pexels.com/@receptcelik/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-6-*"], motiv="Azulejos und Jugendstil-Gitter (Bild 6)", herkunft="Pexels (pexels.com)", urheber="Dominika Gregušová", urheber_link="https://www.pexels.com/@dominikagregus/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-7-*"], motiv="Denkmal der Entdeckungen (Bild 7)", herkunft="Pexels (pexels.com)", urheber="Farnaz Kohankhaki", urheber_link="https://www.pexels.com/@kohankhaki/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-8-*"], motiv="Blaue Azulejo-Wand (Bild 8)", herkunft="Pexels (pexels.com)", urheber="Dario Fernandez Ruz", urheber_link="https://www.pexels.com/@dario-fernandez-ruz/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["slider/slide-9-*"], motiv="Azulejo-Fassade mit Holztür (Bild 9)", herkunft="Pexels (pexels.com)", urheber="Vedat Kandemir", urheber_link="https://www.pexels.com/@vedat/", lizenz=PEXELS, link="https://www.pexels.com/license/"),
 dict(dateien=["olivenoel*", "delta-cafe*", "gutschein*", "ginja*", "manchego*", "portwein*", "wein-rioja*", "jamon*", "sardinhas*", "vinho-verde*", "moscatel*",
               "bacalhau*", "chourico*", "farinheira*", "mel*", "pasteis*", "queijo-cabra*", "queijo-ilha*", "korb-sabor*", "wein-alentejo*", "rissois-camarao*"],
      motiv="Alle Produktbilder (Bacalhau, Chouriço, Farinheira, Honig, Pastéis, Käse, Wein, Olivenöl, Jamón, Sardinen, Rissóis de Camarão, Wertgutschein, Geschenkkorb „Sabor de Portugal“ u. a.)",
      herkunft="Mit KI erzeugt (mehrere KI-Bildgeneratoren); im Shop als „KI-generiert“ gekennzeichnet", urheber="–", lizenz="KI-generiert, keine Rechte Dritter bekannt", link=""),
 dict(dateien=["geschenkkorb-gross*"], motiv="Großer Geschenkkorb (Gift-Bereich)", herkunft="Montage aus den KI-Produktbildern oben, erzeugt mit tools/make_gift_basket.py", urheber="Alma Ibérica (Eigenleistung)", lizenz="KI-generiert, keine Rechte Dritter bekannt", link=""),
 dict(dateien=["hero.webp", "import*", "geschenkkorb.webp", "geschenkkorb-s.webp"], motiv="Teaser- und Platzhalterbilder (Kachelmuster, Korb)", herkunft="Selbst erzeugt mit tools/make_images.py", urheber="Alma Ibérica (Eigenleistung)", lizenz="Eigene Werke, keine Rechte Dritter", link=""),
 dict(dateien=["flags/*", "favicon.svg"], motiv="Flaggen im Sprachumschalter und Favicon", herkunft="Vereinfachte Vektorgrafiken, im Projekt erstellt", urheber="Alma Ibérica (Eigenleistung)", lizenz="Eigene Werke, keine Rechte Dritter", link=""),
 # Chatbot Galo (implementierungsplan-chatbot.md, Abschnitt 11): Der Hahn ist eine Vektorzeichnung im Seitencode
 # (src/partials/galo.html), keine Datei in assets/img. Angabe der Nutzerin (09.12.2026): mit KI erzeugt nach Recherche
 # im Web, Animation und Details von ihr per Prompt vorgegeben. Das KI-Werkzeug muss nach ihrer Entscheidung nicht genannt
 # werden (wie bei den KI-Produktbildern). Bei einem richtigen Shop Nutzungsbedingungen des Werkzeugs und Rechte am Motiv prüfen.
 dict(dateien=[], motiv="Galo de Barcelos (Maskottchen im Chat, Vektorzeichnung mit Animation)", herkunft="Mit KI erzeugt (nach Recherche im Web); Animation und Details von Alma Ibérica per Prompt vorgegeben. Im Shop als KI-Assistent gekennzeichnet", urheber="Alma Ibérica (Prompts, Animation, Details); Zeichnung KI-generiert", lizenz="KI-generiert, keine Rechte Dritter bekannt", link=""),
]

def product_images():
    """Auswahlliste für die Verwaltung: alle Bilder mit Hauptdatei <name>.webp UND kleiner Variante <name>-s.webp
    direkt in assets/img. Markiert KI-Bilder und Bilder, deren Bildnachweis noch offen ist."""
    import fnmatch
    root = P("assets", "img")
    names = sorted(n[:-5] for n in os.listdir(root) if n.endswith(".webp") and not n.endswith("-s.webp")
                   and os.path.exists(os.path.join(root, n[:-5] + "-s.webp")))
    def credit(n): return next((c for c in IMAGE_CREDITS if any(fnmatch.fnmatch(n + ".webp", p) for p in c["dateien"])), None)
    return [dict(img=n, ai=n in AI_IMGS, offen=bool((credit(n) or {"offen": True}).get("offen"))) for n in names]

def check_image_credits():
    """Warnt bei Bildern ohne Nachweis, bei CC-BY-Einträgen ohne Pflichtangaben und zählt offene Einträge."""
    import fnmatch
    root = P("assets", "img")
    files = [os.path.relpath(os.path.join(d, n), root).replace(os.sep, "/") for d, _, ns in os.walk(root) for n in ns]
    pats = [(c, p) for c in IMAGE_CREDITS for p in c["dateien"]]
    miss = [f for f in files if not any(fnmatch.fnmatch(f, p) for _, p in pats)]
    if miss: print("WARN Bilder ohne Eintrag in IMAGE_CREDITS:", ", ".join(sorted(miss)))
    for c in IMAGE_CREDITS:
        if "CC BY" in c["lizenz"] and not (c["urheber"] and c["link"]): print("WARN CC BY ohne Urheber/Link:", c["dateien"])
    offen = [c["motiv"] for c in IMAGE_CREDITS if c.get("offen")]
    if offen: print(f"HINWEIS Bildnachweis: {len(offen)} Einträge noch offen (Platzhalter in [ ])")

def credits_body():
    from html import escape as e
    LIC = {PEXELS: "credit.lic.pexels", "KI-generiert, keine Rechte Dritter bekannt": "credit.lic.ai", "Eigene Werke, keine Rechte Dritter": "credit.lic.own"}
    def slug(c): return re.sub(r"[^a-z0-9]+", "_", c["dateien"][0].lower()).strip("_") if c["dateien"] else "galo"
    def cr(c, field):    # Text des Eintrags in der Sprache der Seite (Deutsch steht in IMAGE_CREDITS, Übersetzungen in i18n/<sprache>.json unter credit.<eintrag>.<feld>)
        k = f"credit.{slug(c)}.{field}"
        if field == "lizenz" and c[field] in LIC: return T(LIC[c[field]])
        return T(k) if k in TEXTS[DEFAULT_LANG] else c[field]
    nt, pp = TH("credits.new_tab"), TH("credits.pexels_profile")
    rows = ""
    for c in IMAGE_CREDITS:
        lic = (f'<a href="{c["link"]}" target="_blank" rel="noopener">{e(cr(c, "lizenz"))}<span class="visually-hidden">{nt}</span></a>' if c["link"] else e(cr(c, "lizenz")))
        ual = (f'<a href="{c["urheber_link"]}" target="_blank" rel="noopener">{e(c["urheber"])}<span class="visually-hidden">{pp}</span></a>' if c.get("urheber_link") else e(cr(c, "urheber")))
        rows += (f'<tr><th scope="row">{e(cr(c, "motiv"))}</th><td data-label="{TA("credits.col.herkunft")}">{e(cr(c, "herkunft"))}</td><td data-label="{TA("credits.col.urheber")}">{ual}</td>'
                 f'<td data-label="{TA("credits.col.lizenz")}">{lic}</td></tr>\n')
    thanks = ", ".join(f'<a href="{c["urheber_link"]}" target="_blank" rel="noopener">{e(c["urheber"])}<span class="visually-hidden">{pp}</span></a>' for c in IMAGE_CREDITS if c.get("urheber_link") and not c.get("eigen"))
    return f'''<p>{T("credits.intro_html")}</p>
<div class="table-responsive"><table class="table table-stack align-middle"><caption class="visually-hidden">{TH("credits.caption")}</caption>
<thead><tr><th scope="col">{TH("credits.col.motiv")}</th><th scope="col">{TH("credits.col.herkunft")}</th><th scope="col">{TH("credits.col.urheber")}</th><th scope="col">{TH("credits.col.lizenz")}</th></tr></thead>
<tbody>
{rows}</tbody>
<tbody data-credits-db></tbody></table></div>
<section class="alert alert-success mt-4" aria-labelledby="thanks-title"><h2 class="h3" id="thanks-title"><i class="bi bi-heart-fill" aria-hidden="true"></i> {TH("credits.thanks_h")}</h2>
<p class="mb-2">{T("credits.thanks_p1_html", names=thanks)}</p>
<p class="mb-0">{TH("credits.thanks_p2")}</p></section>
<p class="small mt-3">{TH("credits.small")}</p>'''

def static_body(f):
    title, short = STATIC[f]
    title = T("static." + f[:-5])    # Überschrift der Seite
    if f == "faq.html":
        items = "".join(f'<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#faq{i}" aria-expanded="false" aria-controls="faq{i}">{q}</button></h2><div id="faq{i}" class="accordion-collapse collapse"><div class="accordion-body">{a}</div></div></div>' for i,(q,a) in enumerate(faq_items()))
        inner = f'<div class="accordion" id="faqAcc">{items}</div>'
    elif f == "contact.html":
        inner = f'''<div class="row g-4"><div class="col-lg-6" id="kontaktformular"><h2 class="h4">{TH("contact.write_us")}</h2>
<form id="contactForm" novalidate><div class="mb-3"><label class="form-label" for="contact-name">{TH("contact.name")} <span class="req" aria-hidden="true">*</span></label><input class="form-control" id="contact-name" name="name" autocomplete="name" maxlength="100" required aria-describedby="contact-name-err"><div class="field-error" id="contact-name-err" hidden></div></div>
<div class="mb-3"><label class="form-label" for="contact-mail">{TH("form.email")} <span class="req" aria-hidden="true">*</span></label><input class="form-control" type="email" id="contact-mail" name="email" autocomplete="email" maxlength="200" required aria-describedby="contact-mail-err"><div class="field-error" id="contact-mail-err" hidden></div></div>
<div class="mb-3"><label class="form-label" for="contact-msg">{TH("contact.message")} <span class="req" aria-hidden="true">*</span></label><textarea class="form-control" id="contact-msg" name="message" rows="5" maxlength="3000" required aria-describedby="contact-msg-err"></textarea><div class="field-error" id="contact-msg-err" hidden></div></div>
<div class="visually-hidden" aria-hidden="true"><label for="contact-web">{TH("checkout.hp")}</label><input id="contact-web" name="website" tabindex="-1" autocomplete="off"></div>
<button class="btn btn-primary" type="submit">{TH("contact.send")}</button>
<p class="form-text mt-2 mb-0">{T("contact.privacy_html")}</p>
<div class="alert alert-success mt-3" id="contact-ok" role="status" tabindex="-1" hidden><i class="bi bi-check-circle-fill" aria-hidden="true"></i> {TH("contact.ok")}</div>
<div class="alert alert-danger mt-3" id="contact-fail" role="alert" tabindex="-1" hidden></div></form></div>
<div class="col-lg-6" id="opening-hours"><h2 class="h4">{TH("contact.hours_title")}</h2><p>{TH("brand.hours")}</p><p><a href="https://www.google.com/maps/search/?api=1&amp;query={quote(BRAND["address"] + ", " + BRAND["country"])}" target="_blank" rel="noopener noreferrer">{BRAND["street"]}, {BRAND["zip"]} {BRAND["city"]}<span class="visually-hidden"> {TH("contact.maps_hidden")}</span></a></p><p><a href="tel:{BRAND["phone_raw"]}">{BRAND["phone"]}</a> · <a href="mailto:{BRAND["email"]}">{BRAND["email"]}</a></p><p><a class="btn btn-outline-primary" href="{BRAND["whatsapp_url"]}" target="_blank" rel="noopener noreferrer"><i class="bi bi-whatsapp" aria-hidden="true"></i> {TH("contact.whatsapp")}</a></p></div></div>'''
    elif f == "shipping.html":
        inner = f'''<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {T("shipping.note")}</p>
<div class="table-responsive"><table class="table table-stack align-middle"><caption class="visually-hidden">{TH("shipping.caption")}</caption><thead><tr><th scope="col">{TH("shipping.zone")}</th><th scope="col">{TH("shipping.time")}</th><th scope="col">{TH("shipping.cost")}</th></tr></thead><tbody>
<tr><th scope="row">{TH("shipping.germany")}</th><td data-label="{TA("shipping.time")}">{TH("shipping.d_time")}</td><td data-label="{TA("shipping.cost")}">{TH("shipping.d_cost")}</td></tr>
<tr><th scope="row">{TH("shipping.voucher_zone")}</th><td data-label="{TA("shipping.time")}">{TH("shipping.voucher_time")}</td><td data-label="{TA("shipping.cost")}">{TH("shipping.voucher_cost")}</td></tr>
<tr><th scope="row">{TH("shipping.cool_zone")}</th><td data-label="{TA("shipping.time")}">{TH("shipping.cool_time")}</td><td data-label="{TA("shipping.cost")}">{TH("shipping.cool_cost")}</td></tr>
<tr><th scope="row">{TH("shipping.eu_zone")}</th><td data-label="{TA("shipping.time")}">{TH("shipping.eu_time")}</td><td data-label="{TA("shipping.cost")}">{TH("shipping.eu_cost")}</td></tr></tbody></table></div>
<h2 class="h4 mt-4" id="pickup">{TH("delivery.cc")}</h2><p>{TH("shipping.pickup_text")}</p>'''
    elif f == "credits.html":
        inner = credits_body()
    else:
        inner = f'<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {TH("legal." + f[:-5] + ".note") if ("legal." + f[:-5] + ".note") in TEXTS[DEFAULT_LANG] else "[PLATZHALTER]"}</p>'
    return f'<main id="main"><div class="container ai-section"><h1 class="mb-4">{title}</h1><div class="ai-wide">{inner}</div></div></main>'

def write_seo_files():
    """robots.txt, sitemap.xml und llms.txt (für Suchmaschinen und KI-Assistenten)."""
    import subprocess
    b = BRAND["base_url"]
    pages = [f for f in PAGES if PAGES[f]["robots"] != NOINDEX]
    prio = {"index.html": "1.0", "shop.html": "0.9", "gifts.html": "0.7", "gutschein.html": "0.6", "faq.html": "0.6", "contact.html": "0.6", "shipping.html": "0.6"}
    def lastmod(f):
        """Datum der letzten Änderung der Seiten-Quelle laut Git. Ohne eigene Quelldatei (Seite entsteht in build.py) oder ohne Git: keine Angabe
        (ein falsches Datum, z. B. immer 'heute', würde Google dazu bringen, lastmod zu ignorieren)."""
        src = "src/pages/" + f
        if not os.path.exists(P("src", "pages", f)): return ""
        try:
            d = subprocess.run(["git", "log", "-1", "--format=%cs", "--", src], cwd=ROOT, capture_output=True, text=True, timeout=10).stdout.strip()
        except Exception:
            return ""
        return f"<lastmod>{d}</lastmod>" if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) else ""
    # Sprachfassungen: nur freigegebene Sprachen (i18n/sprachen.json), jede Seite verweist auf alle Fassungen (hreflang)
    live = [l for l in LANGS if LANGS[l].get("freigegeben")]
    def alts(f): return "".join(f'<xhtml:link rel="alternate" hreflang="{LANGS[l]["hreflang"]}" href="{abs_(f, l)}"/>' for l in live) + f'<xhtml:link rel="alternate" hreflang="x-default" href="{abs_(f, DEFAULT_LANG)}"/>' if len(live) > 1 else ""
    urls = "".join(f"  <url><loc>{abs_(f, l)}</loc>{lastmod(f)}{alts(f)}<priority>{prio.get(f, '0.8' if f.startswith('produkt-') else '0.3')}</priority></url>\n" for l in live for f in pages)
    open(P("sitemap.xml"), "w", encoding="utf-8").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + urls + '</urlset>\n')
    # Such- und Abruf-Bots dürfen kommen (sonst fehlt der Shop in KI-Antworten); Training (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended) ist hier ebenfalls erlaubt.
    # Wer das Training nicht will, setzt bei genau diesen Zeilen 'Disallow: /' statt 'Allow: /'.
    ai_bots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Applebot-Extended"]
    # Wichtig: Seiten mit 'noindex' (Warenkorb, Kasse, Konto, Suche) NICHT hier sperren. Sonst kann Google sie nicht abrufen und sieht das noindex nie.
    # Hinweis: Auf GitHub Pages im Unterordner (…github.io/alma-iberica-shop/) liest kein Crawler diese Datei; erst im Hauptverzeichnis einer eigenen Domain wirkt sie.
    # Die Sitemap dort deshalb direkt in der Google Search Console und den Bing Webmaster Tools melden.
    robots = "# Automatisch erzeugt von build.py\nUser-agent: *\nAllow: /\n\n"
    robots += "# KI-Crawler ausdrücklich erlaubt (GEO), je Bot eine eigene Gruppe – bei Bedarf auf 'Disallow: /' ändern\n" + "".join(f"User-agent: {a}\nAllow: /\n\n" for a in ai_bots)
    robots += f"Sitemap: {b}/sitemap.xml\n"
    open(P("robots.txt"), "w", encoding="utf-8").write(robots)
    c = lambda k: BRAND[k].replace(".", ",")
    products_md = "\n".join(f"- [{q['name']}]({b}/{product_file(q)}): {eur(q['price'])} ({base(q)}), {q['brand']}, {q['origin']}" for q in PRODUCTS)
    llms = f"""# {BRAND['brand']}

> {BRAND['promise']} Online-Shop für portugiesische und spanische Feinkost mit Sitz in {BRAND['city']}, {BRAND['region_name']}.

## Fakten
- Sortiment: Bacalhau, Olivenöl, Wein, Portwein, Käse, Wurst, Schinken, Konserven, Kaffee, Gebäck, Geschenkkörbe
- Herkunft: Portugal und Spanien (Alentejo, Minho, Douro, La Rioja u. a.)
- Standort und Abholung (Click & Collect): {BRAND['street']}, {BRAND['zip']} {BRAND['city']}, {BRAND['country']}
- Öffnungszeiten: {BRAND['hours']}
- Telefon: {BRAND['phone']} · E-Mail: {BRAND['email']}
- Versand: innerhalb Deutschlands, 2–4 Werktage, {c('ship_cost')} € (frei ab {BRAND['free_ship']} €); Kühlversand +{c('cool_cost')} €
- Zahlung: Kreditkarte (Visa, Mastercard), Google Pay, PayPal über Stripe (Testmodus)
- Sprache: Deutsch

## Produkte
{products_md}

## Wichtige Seiten
- [Startseite]({b}/): Überblick und Bestseller
- [Alle Produkte]({b}/shop.html): Sortiment mit Filtern
- [Geschenkkörbe]({b}/gifts.html)
- [Wertgutschein ab 15 €]({b}/gutschein.html)
- [Versand & Click & Collect]({b}/shipping.html)
- [Häufige Fragen]({b}/faq.html)
- [Kontakt & Anfahrt]({b}/contact.html)
"""
    open(P("llms.txt"), "w", encoding="utf-8").write(llms)

def i18n_js_keys():
    """Alle Schlüssel, die der Browser-Code braucht: tx('schluessel') in assets/js/*.js (ohne die erzeugten Dateien)."""
    keys = set()
    d = P("assets", "js")
    for f in sorted(os.listdir(d)):
        if f.endswith(".js") and not f.startswith(("i18n-", "products")) and os.path.isfile(os.path.join(d, f)):
            keys |= set(re.findall(r"""\btx\(\s*['"]([\w.\-]+)['"]""", open(os.path.join(d, f), encoding="utf-8").read()))
    return keys

def write_i18n_js():
    """assets/js/i18n-<sprache>.js: Texte für den Browser-Code (alma.js, db.js …). Die Seiten laden nur die Datei ihrer Sprache."""
    global CUR_LANG
    keys = sorted(i18n_js_keys() | {k for k in TEXTS[DEFAULT_LANG] if k.startswith(("cat.", "region.", "nav.portugal", "nav.spain"))})   # Kategorien und Regionen braucht db.js für die Filterlisten
    for lang in LANGS:
        CUR_LANG = lang
        dic = {k: T(k) for k in keys}
        code = ("/* AUTOMATISCH ERZEUGT von build.py aus i18n/" + lang + ".json - nicht von Hand aendern. */\n"
                "window.AI_LANG = " + json.dumps(lang) + "; window.AI_LOCALE = " + json.dumps(LANGS[lang]["hreflang"]) + ";\n"
                "window.AI_T = " + json.dumps(dic, ensure_ascii=False) + ";\n"
                "window.AI_t = function (key, vars) {\n"
                "  var s = Object.prototype.hasOwnProperty.call(window.AI_T, key) ? window.AI_T[key] : key;\n"
                "  return vars ? s.replace(/\\{(\\w+)\\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m; }) : s;\n"
                "};\n")
        open(P("assets", "js", "i18n-" + lang + ".js"), "w", encoding="utf-8", newline="\n").write(code)
    CUR_LANG = DEFAULT_LANG

def write_min_assets():
    """Verkleinerte Kopien von assets/css/*.css und assets/js/*.js nach assets/dist/ (Seiten laden nur diese).
    Quellen bleiben unverändert; nie in assets/dist von Hand ändern. Verfahren: tools/minify.py."""
    from tools.minify import minify_js, minify_css
    dist = P("assets", "dist"); os.makedirs(dist, exist_ok=True)
    made, big, small = set(), 0, 0
    for sub, ext, fn in (("js", ".js", minify_js), ("css", ".css", minify_css)):
        d = P("assets", sub)
        for f in sorted(os.listdir(d)):
            if not f.endswith(ext) or not os.path.isfile(os.path.join(d, f)): continue
            raw = open(os.path.join(d, f), "rb").read()
            mini = ("/* erzeugt von build.py aus assets/%s/%s - nicht von Hand aendern */\n" % (sub, f)) + fn(raw.decode("utf-8"))
            name = f[:-len(ext)] + ".min" + ext
            open(os.path.join(dist, name), "w", encoding="utf-8", newline="\n").write(mini)
            made.add(name); big += len(raw); small += len(mini.encode("utf-8"))
    for old in os.listdir(dist):
        if old not in made: os.remove(os.path.join(dist, old)); print("entfernt:", old)
    print("%d CSS/JS-Dateien verkleinert: %d KiB -> %d KiB" % (len(made), round(big / 1024), round(small / 1024)))

def check_icon_subset():
    """Warnt, wenn der Shop ein Symbol benutzt (Klasse bi-<name>), das in der kleinen Icon-Schrift fehlt."""
    lst = P("assets", "vendor", "bootstrap-icons", "fonts", "subset-icons.txt")
    have = set(open(lst, encoding="utf-8").read().split()) if os.path.exists(lst) else set()
    vendor = open(P("assets", "vendor", "bootstrap-icons", "bootstrap-icons.min.css"), encoding="utf-8").read()
    known = set(re.findall(r"\.bi-([a-z0-9-]+)::before", vendor))
    used = set()
    for sub in (("src", "pages"), ("src", "partials"), ("assets", "js")):
        d = P(*sub)
        for f in os.listdir(d):
            if f.endswith((".html", ".js")) and os.path.isfile(os.path.join(d, f)):
                used |= set(re.findall(r"\bbi-([a-z0-9-]+)", open(os.path.join(d, f), encoding="utf-8").read()))
    used |= set(re.findall(r"\bbi-([a-z0-9-]+)", open(P("build.py"), encoding="utf-8").read()))
    miss = sorted((used & known) - have)
    if miss: print("WARN Symbole fehlen in der Icon-Schrift (python tools/make_icon_subset.py ausführen):", ", ".join(miss))

if __name__ == "__main__":
    # products.js (gemeinsame Datenquelle für Suche, Quick-View, Warenkorb)
    # products.js (Deutsch) und products-<sprache>.js: gemeinsame Datenquelle für Suche, Schnellansicht, Warenkorb (Namen, Beschreibungen, Kategorien in der Sprache der Seite)
    for lang in LANGS:
        CUR_LANG = lang
        data = [dict(id=p["id"], name=pt(p, "name"), brand=p["brand"], cat=p["cat"], price=p["price"], base=base(p), img=p["img"], desc=pt(p, "desc"), cool=p["cool"], stock=p["stock"], ai=p["img"] in AI_IMGS, url=product_file(p)) for p in PRODUCTS]
        cats = {k: T("cat." + k) for k in CATS}
        fn = "products.js" if lang == DEFAULT_LANG else f"products-{lang}.js"
        open(P("assets", "js", fn), "w", encoding="utf-8").write("/* AUTOMATISCH ERZEUGT von build.py – nicht von Hand ändern. Im echten Shop: API/JSON des Shopsystems. */\nwindow.AI_PRODUCTS = " + json.dumps(data, ensure_ascii=False) + ";\nwindow.AI_CATS = " + json.dumps(cats, ensure_ascii=False) + ";\nwindow.AI_IMAGES = " + json.dumps(product_images(), ensure_ascii=False) + ";\n")
    CUR_LANG = DEFAULT_LANG
    n = 0
    for lang in LANGS:                      # jede Sprache einmal: Deutsch im Stammordner, die anderen in pt/, en/, es/
        CUR_LANG = lang
        for f in PAGES:
            src = P("src","pages",PAGES[f].get("tpl", f))
            body = open(src, encoding="utf-8").read() if os.path.exists(src) else (static_body(f) if f in STATIC else None)
            if body is None: print("FEHLT:", src); continue
            render(f, body); n += 1
        # Produktseiten, die es nicht mehr gibt (Produkt aus PRODUCTS entfernt), nicht liegen lassen
        d = P(lang) if lang != DEFAULT_LANG else ROOT
        if os.path.isdir(d):
            for old in os.listdir(d):
                if old.startswith("produkt-") and old.endswith(".html") and old not in PAGES: os.remove(os.path.join(d, old)); print("entfernt:", lang_prefix(lang) + old)
    CUR_LANG = DEFAULT_LANG
    print(n, "Seiten erzeugt (" + ", ".join(LANGS) + ")")
    if MISSING_KEYS: print("WARN Schlüssel ohne deutschen Text (Tippfehler?):", ", ".join(sorted(MISSING_KEYS)))
    write_i18n_js()
    write_seo_files()
    check_image_credits()
    check_icon_subset()
    write_min_assets()
