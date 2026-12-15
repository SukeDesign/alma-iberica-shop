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
    "phone": "0176 12345678",
    "phone_raw": "+4917612345678",
    "email": "info@almaiberica.de",
    "whatsapp_url": "https://wa.me/4917612345678",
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
# Demo-Hinweis (Platzhalter {{demo_notice}} oben im <main> von index, shop und product)
DEMO_NOTICE = ('<div class="alert alert-info rounded-0 border-0 mb-0 py-2 small text-center" role="note">'
               '<i class="bi bi-info-circle" aria-hidden="true"></i> <strong>Demo-Shop:</strong> '
               'Alma Ibérica ist ein Prototyp mit erfundenen Daten. Die Bezahlung läuft im Testmodus, es wird nichts geliefert.</div>')
# Sterne und Bewertungszahl der Demo-Produkte (rating/count unten) sind erfunden. Solange es keine echten,
# geprüften Kundenbewertungen gibt, bleibt das False: Karten, Produktseite und JSON-LD zeigen dann keine Bewertung
# (erfundene Bewertungen sind unzulässig, § 5b UWG / Anhang Nr. 23b/23c). Erst True, wenn echte Bewertungen
# vorliegen und der Hinweis zur Echtheitsprüfung auf der Produktseite steht.
SHOW_RATINGS = False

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
BADGE = {"bestseller":("badge-bestseller","Bestseller"),"new":("badge-new","Neu"),"cool":("badge-cool","Kühlpflichtig"),"import":("badge-import","Importiert")}

def eur(x): return f"{x:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") + " €"
def base(p):
    per = p["price"] / p["amount"] * 1000
    return f"{eur(per)} / {p['unit']}"
def stock_html(p):
    if p["stock"] == 0: return '<span class="stock stock-out"><i class="bi bi-x-circle" aria-hidden="true"></i> Derzeit nicht verfügbar</span>'
    if p["stock"] <= 5: return f'<span class="stock stock-low"><i class="bi bi-exclamation-circle" aria-hidden="true"></i> Nur noch {p["stock"]}× verfügbar</span>'
    return '<span class="stock stock-ok"><i class="bi bi-check-circle" aria-hidden="true"></i> Auf Lager</span>'
def stars(r):
    full = int(r); half = 1 if r - full >= .5 else 0
    s = '<i class="bi bi-star-fill" aria-hidden="true"></i>' * full + ('<i class="bi bi-star-half" aria-hidden="true"></i>' if half else '') + '<i class="bi bi-star" aria-hidden="true"></i>' * (5 - full - half)
    return s

# Produktbilder, die mit KI erzeugt wurden -> Badge "KI-generiert"
AI_IMGS = {"bacalhau","chourico","farinheira","mel","pasteis","queijo-cabra","queijo-ilha","wein-alentejo","olivenoel","delta-cafe","gutschein","ginja","manchego","portwein","wein-rioja","jamon","sardinhas","vinho-verde","moscatel","rissois-camarao","korb-sabor"}
AI_BADGE = '<span class="ai-badge">KI-generiert</span>'

def rating_row(p):
    if not SHOW_RATINGS: return ""
    return f'<div><span class="stars" role="img" aria-label="Bewertung {str(p["rating"]).replace(".", ",")} von 5 Sternen">{stars(p["rating"])}</span> <span class="rating-count">({p["count"]})</span></div>\n    '

def pdp_rating(p):
    if not SHOW_RATINGS: return ""
    return f'<p><span class="stars" role="img" aria-label="Bewertung {str(p["rating"]).replace(".", ",")} von 5 Sternen">{stars(p["rating"])}</span> <span>{p["count"]} Bewertungen</span></p>'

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
    badges = "".join(f'<span class="badge {BADGE[b][0]}">{BADGE[b][1]}</span>' for b in p["badges"])
    out = p["stock"] == 0
    add = ('<button type="button" class="btn p-add" disabled aria-label="Nicht verfügbar" title="Nicht verfügbar"><i class="bi bi-cart-x-fill" aria-hidden="true"></i></button>' if out else
           f'<button type="button" class="btn p-add" data-add="{p["id"]}" aria-label="In den Warenkorb: {p["name"]}" title="In den Warenkorb"><i class="bi bi-cart-fill" aria-hidden="true"></i></button>')
    return f'''<article class="p-card" data-id="{p["id"]}" data-cat="{p["cat"]}" data-region="{p["region"]}" data-price="{p["price"]}" data-stock="{p["stock"]}" data-cool="{int(p["cool"])}" data-bio="{int(p["bio"])}" data-trad="{int(p["trad"])}" data-allergens="{p["allergens"].lower()}" data-rating="{p["rating"]}" data-name="{p["name"]}" data-brand="{p["brand"]}"{" hidden" if hidden else ""}>
  <div class="p-media"><a class="p-media-link" href="{product_file(p)}" tabindex="-1" aria-hidden="true"><img src="assets/img/{p["img"]}.webp?v=2" alt="{p["name"]}" width="307" height="409" loading="lazy" decoding="async"></a>{AI_BADGE if p["img"] in AI_IMGS else ""}<div class="p-badges">{badges}</div>
    <button type="button" class="p-wish" data-wish="{p["id"]}" aria-pressed="false" aria-label="{p["name"]} zu Meine Lieblinge hinzufügen"><i class="bi bi-heart" aria-hidden="true"></i></button>
    <div class="p-add-wrap">{add}</div></div>
  <div class="p-body">
    <span class="p-brand">{p["brand"]}</span>
    <h3 class="p-title ai-clamp-2"><a href="{product_file(p)}">{p["name"]}</a></h3>
    {rating_row(p)}<div class="p-priceline"><div class="p-price ai-price">{eur(p["price"])}</div><span class="p-ship ab-b-only"><i class="bi bi-truck" aria-hidden="true"></i> <span class="visually-hidden">Standardversand </span>frei ab {BRAND["free_ship"]} €</span></div>
    <div class="p-base">{base(p)} · inkl. MwSt., zzgl. Versand</div>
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
meta("index.html", "Iberische Feinkost online kaufen – aus Essen" + SUF, "Portugiesische & spanische Feinkost, Wein, Bacalhau und Olivenöl online bestellen. Kühlversand deutschlandweit, Click & Collect in Essen.",
     extra_head='<link rel="preload" as="image" href="assets/img/slider/slide-1-640.webp" imagesrcset="assets/img/slider/slide-1-320.webp 320w, assets/img/slider/slide-1-480.webp 480w, assets/img/slider/slide-1-640.webp 640w, assets/img/slider/slide-1-800.webp 800w, assets/img/slider/slide-1-1280.webp 1280w" imagesizes="(min-width: 576px) 540px, 100vw" fetchpriority="high">')
meta("shop.html", "Feinkost, Wein & Bacalhau aus Portugal & Spanien" + SUF, "Wein, Bacalhau, Olivenöl, Käse und Wurst aus Portugal & Spanien – filtern nach Region, Preis und Allergenen. Versand ab Essen, frei ab 69 €.")
# product.html ist nur noch die Lade-Seite für Produkte, die ausschließlich in der Datenbank angelegt sind (?id=…), und leitet bekannte
# Produkte auf ihre eigene Seite um. Sie gehört nicht in die Trefferliste (noindex, nicht in der Sitemap); die Suchtreffer sind die produkt-*.html.
meta("product.html", "Produkt" + SUF, "Produktseite von Alma Ibérica.", "has-sticky-buy", robots=NOINDEX)
PAGES["product.html"].update(pdp=PRODUCTS[0], static=False)

def product_title(p):
    w = weight_txt(p)
    return p["name"] + ("" if w in p["name"] else ", " + w) + SUF
def product_desc(p, limit=160):
    """Beschreibung für die Trefferliste. Vorrang hat der erste Satz der Produktbeschreibung (das ist das Einzigartige);
    passt er nicht in ca. 160 Zeichen, bleiben Name, Marke, Herkunft und Preis."""
    price = eur(p["price"]) + ("" if base(p).startswith(eur(p["price"])) else f' ({base(p)})')   # Grundpreis nur, wenn er sich vom Preis unterscheidet
    first = re.split(r"\.\s+(?=[A-ZÄÖÜ])", p["desc"])[0].rstrip(".") + "."   # Satzende nur vor Großbuchstaben (nicht bei „12 Min. bei …“)
    ship = f' Versand ab {BRAND["city"]} oder Abholung.'
    for text in (f'{p["name"]} aus {p["origin"]}: {first} {price}.{ship}', f'{p["name"]}: {first} {price}.{ship}', f'{p["name"]}: {first} {price}.'):
        if len(text) <= limit: return text
    return f'{p["name"]} von {p["brand"]} aus {p["origin"]}. {price}.{ship}'
# Eine vorab erzeugte Seite je Produkt (Pre-Rendering): Name, Preis, Beschreibung und strukturierte Daten stehen im HTML, nicht erst per JavaScript.
for _p in PRODUCTS:
    _f = product_file(_p)
    meta(_f, product_title(_p), product_desc(_p), "has-sticky-buy")
    PAGES[_f].update(pdp=_p, static=True, tpl="product.html", page="product", og_image=f'{BRAND["base_url"]}/assets/img/{_p["img"]}.webp', og_alt=_p["name"])
meta("cart.html", "Warenkorb" + SUF, "Ihr Warenkorb bei Alma Ibérica – Versandart wählen und sicher zur Kasse.", robots=NOINDEX)
meta("checkout.html", "Kasse – Kontakt, Zahlung, Übersicht" + SUF, "Sicher bestellen als Gast: Kontakt & Lieferart, Zahlung per Kreditkarte, Google Pay oder PayPal (Stripe, Testmodus).", robots=NOINDEX)
meta("search.html", "Suche" + SUF, "Suchergebnisse bei Alma Ibérica – nicht gefunden? Wir überprüfen, ob es möglich ist.", robots=NOINDEX)
meta("gifts.html", "Geschenkkörbe mit iberischen Spezialitäten" + SUF, "Geschenkkörbe und Gutscheine mit portugiesischen & spanischen Feinkost-Spezialitäten für Geburtstag, Weihnachten und Firmen – aus Essen.")
meta("gutschein.html", "Wertgutschein verschenken – Betrag frei wählen" + SUF, "Wertgutschein von Alma Ibérica ab 15 €: Betrag frei wählen, Namen und persönliche Nachricht eintragen, als PDF per E-Mail oder als Brief.")
meta("account.html", "Mein Konto – Login, Registrierung, Meine Lieblinge" + SUF, "Anmelden, registrieren oder Meine Lieblinge ansehen.", robots=NOINDEX)
STATIC = {
 "terms.html": ("Allgemeine Geschäftsbedingungen (AGB)", "AGB"), "privacy.html": ("Datenschutzerklärung", "Datenschutz"),
 "withdrawal.html": ("Widerrufsbelehrung & Vertrag widerrufen", "Widerruf"), "imprint.html": ("Impressum", "Impressum"),
 "shipping.html": ("Versand, Kühlversand & Click & Collect", "Versand"), "faq.html": ("Häufige Fragen (FAQ)", "FAQ"),
 "contact.html": ("Kontakt, Öffnungszeiten & Anfahrt", "Kontakt"), "accessibility.html": ("Erklärung zur Barrierefreiheit (BFSG)", "Barrierefreiheit"),
 "credits.html": ("Bildnachweis", "Bildnachweis"),
}
for f, (t, s_) in STATIC.items(): meta(f, t + SUF, f"{t} – Alma Ibérica, {BRAND['street']}, {BRAND['zip']} {BRAND['city']}.")
# Seiten mit echtem Inhalt: eigene, aussagekräftige Beschreibung statt der Standardzeile (SEO: je Seite einzigartig, ca. 70–155 Zeichen).
# AGB und Barrierefreiheit bleiben bei der Standardzeile, solange sie nur Platzhalter sind (sonst verspräche die Beschreibung Inhalt, den es nicht gibt).
LEGAL_DESC = {
 "privacy.html": "Datenschutzerklärung von Alma Ibérica: welche Daten der Shop verarbeitet, wozu, auf welcher Grundlage, an wen sie gehen und wie lange.",
 "withdrawal.html": "Vertrag widerrufen bei Alma Ibérica: Widerrufsfunktion nach § 356a BGB in zwei Schritten, mit Eingangsbestätigung per E-Mail.",
 "imprint.html": f"Impressum von Alma Ibérica: Anbieterangaben nach § 5 DDG, {BRAND['street']}, {BRAND['zip']} {BRAND['city']}, Kontakt per Telefon und E-Mail.",
 "credits.html": "Bildnachweis von Alma Ibérica: Herkunft, Urheber und Lizenz der Bilder im Shop, auch der KI-generierten Bilder.",
}
for f, d in LEGAL_DESC.items(): PAGES[f]["description"] = d
meta("faq.html", "FAQ: Lieferung, Kühlversand, Abholung in Essen" + SUF, "Antworten zu Lieferzeit, Kühlversand, Versandkosten, Zahlung und Abholung in Essen – Alma Ibérica, Ihr Shop für iberische Feinkost.")
meta("contact.html", "Kontakt & Anfahrt – Alma Ibérica in Essen" + SUF, f"Alma Ibérica, {BRAND['street']}, {BRAND['zip']} {BRAND['city']}. Tel. {BRAND['phone']}, {BRAND['email']}. Öffnungszeiten: {BRAND['hours']}.")
meta("shipping.html", "Versand, Kühlversand & Click & Collect in Essen" + SUF, "Versandkosten 5,90 € (frei ab 69 €), Lieferzeit 2–4 Werktage, Kühlversand für Käse & Schinken, Abholung in Essen.")

# ===================== SEO / GEO: strukturierte Daten (JSON-LD) =====================
def abs_(u): return f'{BRAND["base_url"]}/{"" if u == "index.html" else u}'  # Startseite = "/" (einheitlich mit Sitemap)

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
        {"@type":"WebSite","@id":b+"/#website","url":b,"name":BRAND["brand"]+" Online Shop","inLanguage":"de-DE","publisher":{"@id":b+"/#organization"},
         "potentialAction":{"@type":"SearchAction","target":{"@type":"EntryPoint","urlTemplate":b+"/search.html?q={search_term_string}"},"query-input":"required name=search_term_string"}}]}

def ld_for(f):
    b = BRAND["base_url"]; m = PAGES[f]
    page = lambda t: {"@context":"https://schema.org","@type":t,"@id":abs_(f)+"#webpage","url":abs_(f),"name":m["title"],"description":m["description"],"inLanguage":"de-DE","isPartOf":{"@id":b+"/#website"},"about":{"@id":b+"/#store"}}
    out = []
    if f == "index.html": out.append(page("WebPage"))
    if f == "shop.html":
        out.append(page("CollectionPage"))
        # Alle Produkte mit eigener Adresse, Preis und Verfügbarkeit direkt im HTML (KI-Crawler führen kein JavaScript aus).
        purl = lambda i, p: abs_(product_file(p))
        out.append({"@context":"https://schema.org","@type":"ItemList","name":"Produkte bei Alma Ibérica","numberOfItems":len(PRODUCTS),"itemListElement":[
            {"@type":"ListItem","position":i+1,"url":purl(i,p),"item":{"@type":"Product","name":p["name"],"url":purl(i,p),"sku":p["id"],"image":f'{BRAND["base_url"]}/assets/img/{p["img"]}.webp',
             "description":p["desc"],"brand":{"@type":"Brand","name":p["brand"]},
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
        out.append({"@context":"https://schema.org","@type":"Product","@id":abs_(f)+"#product","name":pid["name"],"sku":pid["id"],"image":[f"{b}/assets/img/{pid['img']}.webp"],"description":pid["desc"],
            "brand":{"@type":"Brand","name":pid["brand"]},"category":CATS[pid["cat"]],"countryOfOrigin":{"@type":"Country","name":pid["origin"].split(" (")[0]},
            **({"aggregateRating":{"@type":"AggregateRating","ratingValue":str(pid["rating"]),"reviewCount":str(pid["count"])}} if SHOW_RATINGS else {}),
            "offers":{"@type":"Offer","priceCurrency":"EUR","price":f"{pid['price']:.2f}","availability":"https://schema.org/InStock" if pid["stock"] > 0 else "https://schema.org/OutOfStock",
                "itemCondition":"https://schema.org/NewCondition","url":abs_(f),"seller":{"@id":b+"/#store"},"shippingDetails":ship,"hasMerchantReturnPolicy":ret}})
    if f == "faq.html":
        out.append({"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in FAQ]})
    return "".join(f'<script type="application/ld+json">{json.dumps(o, ensure_ascii=False)}</script>' for o in out)

# FAQ: kurze, in sich verständliche Antworten (Rich Results + Zitate in KI-Antworten / GEO)
FAQ = [
 ("Wo sitzt Alma Ibérica und kann ich vor Ort abholen?", f"Alma Ibérica sitzt in {BRAND['street']}, {BRAND['zip']} {BRAND['city']}. Per Click & Collect holen Sie Ihre Online-Bestellung dort ab ({BRAND['hours']}). Telefon: {BRAND['phone']}, E-Mail: {BRAND['email']}."),
 ("Was verkauft Alma Ibérica?", "Alma Ibérica ist ein Online-Shop für portugiesische und spanische Feinkost: Bacalhau (Stockfisch), Olivenöl, Wein, Portwein, Käse, Wurst, Schinken, Konserven, Kaffee und Gebäck wie Pastéis de Nata."),
 ("Wie lange dauert die Lieferung?", f"Der Standardversand innerhalb Deutschlands dauert 2–4 Werktage. Enthält Ihre Bestellung kühlpflichtige Ware (z. B. Käse, Schinken, Pastéis de Nata), reist die gesamte Bestellung zusammen im Kühlversand und kommt in 1–2 Werktagen (Aufschlag {BRAND['cool_cost'].replace('.', ',')} € je Bestellung, nicht je Artikel)."),
 ("Was kostet der Versand?", f"Der Standardversand kostet {BRAND['ship_cost'].replace('.', ',')} €. Ab einem Warenwert von {BRAND['free_ship']} € versenden wir innerhalb Deutschlands versandkostenfrei."),
 ("Liefern Sie auch nach Österreich oder in die Schweiz?", "Aktuell liefern wir innerhalb Deutschlands. Für andere EU-Länder fragen Sie uns bitte per E-Mail oder Telefon nach einer individuellen Lösung."),
 ("Kann ich meine Bestellung abholen?", f"Ja, per Click & Collect in {BRAND['pickup']}. Sie wählen beim Bestellen „Click & Collect“ und erhalten eine Benachrichtigung, sobald die Ware bereitliegt. Kühlware bleibt bis zur Abholung gekühlt."),
 ("Mein Produkt fehlt im Sortiment – was tun?", "Schreiben Sie uns per WhatsApp, E-Mail oder Kontaktformular. Wir überprüfen, ob es möglich ist."),
 ("Welche Zahlungsarten gibt es?", "Kreditkarte (Visa, Mastercard), Google Pay und PayPal. Bezahlt wird sicher auf der Bezahlseite von Stripe. Aktuell läuft der Shop im Testmodus, es wird kein echtes Geld abgebucht."),
 ("Woher stammen die Produkte?", "Alle Produkte stammen von ausgewählten Erzeugern aus Portugal und Spanien, z. B. aus dem Alentejo, dem Minho, dem Douro-Tal und aus La Rioja. Herkunft und Allergene stehen bei jedem Artikel."),
 # Schwellen: gleich halten wie refresh_customer_status und my_status_progress (schema.sql), datenmodell.md 4.7 und seed.sql/wissen.ts
 ("Wie funktionieren Kundenstatus und Rabatt?", "Mit einem Kundenkonto steigt Ihr Status automatisch mit Ihren Bestellungen: Neukunde, ab der 2. Bestellung Standard, ab 10 Bestellungen oder 100 € Warenwert Premium, ab 100 Bestellungen oder 1.000 € Warenwert VIP. Gezählt werden bezahlte, nicht stornierte Bestellungen mit Konto; der Warenwert ist der Betrag nach Rabatt ohne Versandkosten. Gastbestellungen zählen nicht, und ein erreichter Status sinkt nicht von allein. Der Status bringt nicht automatisch einen Rabatt: Die Rabattstufe (z. B. 5, 10 oder 15 %) legt der Shop fest, sie steht in „Mein Konto“. Wenn Sie angemeldet sind, können Sie Galo im Chat fragen, was Ihnen bis zur nächsten Stufe fehlt (zum Beispiel „Was fehlt mir bis Premium?“)."),
]

# Chatbot Galo (implementierungsplan-chatbot.md): Widget, CSS und JS nur auf diesen Seiten (dazu alle Produktseiten produkt-*.html).
# Neue Seite mit Chat: hier eintragen (und die Datenschutzseite, Abschnitt #chatbot, bleibt gültig).
GALO_PAGES = {"index.html", "shop.html", "product.html"}

def pdp_vars(p):
    """Platzhalter {{p_…}} der Produktvorlage src/pages/product.html. Alles aus PRODUCTS; Zutaten und Nährwerte nur, wo sie belegt sind (PDP_EXTRA)."""
    e = _html.escape
    extra = PDP_EXTRA.get(p["id"], {})
    badge_keys = list(p["badges"]) + (["bestseller"] if p["id"] in BESTSELLER_IDS else [])
    badges = "".join(f'<span class="badge {BADGE[b][0]}">{BADGE[b][1]}</span>' for b in dict.fromkeys(badge_keys))
    nutrition = ""
    if extra.get("nutrition"):
        rows = "".join(f'<tr><th scope="row">{e(k)}</th><td data-label="Wert">{e(v)}</td></tr>' for k, v in extra["nutrition"])
        nutrition = ('<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#p-nutrition" aria-expanded="false" aria-controls="p-nutrition">Nährwerte</button></h2>'
                     '<div id="p-nutrition" class="accordion-collapse collapse"><div class="accordion-body"><div class="table-responsive"><table class="table table-sm table-stack mb-0">'
                     f'<caption>{e(extra["nutrition_caption"])}</caption><thead><tr><th scope="col">Nährstoff</th><th scope="col">Wert</th></tr></thead><tbody>{rows}</tbody></table></div></div></div></div>')
    return dict(
        p_id=p["id"], p_lang="es" if p["origin"].startswith("Spanien") else "pt", p_img=p["img"], p_name=e(p["name"]), p_name_attr=e(p["name"], quote=True), p_brand=e(p["brand"]), p_badges=badges,
        p_price=eur(p["price"]), p_base=base(p), p_weight=weight_txt(p), p_stock=stock_html(p), p_desc=e(p["desc"]),
        p_ai_hidden="" if p["img"] in AI_IMGS else " hidden", p_add_disabled=" disabled" if p["stock"] == 0 else "",
        p_ingredients=e(extra["ingredients"]) if extra.get("ingredients") else "[Zutatenliste noch nicht hinterlegt]",
        p_allergens=e(p["allergens"]), p_origin=e(p["origin"]), p_nutrition=nutrition,
        p_related=",".join(related_ids(p)), p_rating=pdp_rating(p))

def render(f, body):
    m = PAGES[f]
    part = lambda n: open(P("src","partials",n+".html"), encoding="utf-8").read()
    galo = f in GALO_PAGES or bool(m.get("static"))
    vars_ = dict(BRAND)
    vars_.update(title=m["title"], description=m["description"], canonical=abs_(f), page=m.get("page", f.replace(".html","")), robots=m["robots"],
                 og_image=m.get("og_image", BRAND["base_url"] + "/assets/img/hero.webp"),
                 og_alt=_html.escape(m.get("og_alt", "Alma Ibérica – iberische Feinkost, Wein und Bacalhau aus Essen"), quote=True),
                 p_static=" data-static" if m.get("static") else "",
                 body_class=(m["body_class"] + " has-galo").strip() if galo else m["body_class"],
                 extra_head=m["extra_head"] + ('<link rel="stylesheet" href="assets/dist/galo.min.css">' if galo else ""),
                 galo_widget=part("galo") if galo else "",
                 galo_script='<script src="assets/dist/galo-aussprache.min.js" defer></script>\n<script src="assets/dist/galo.min.js" defer></script>' if galo else "",
                 account_script='<script src="assets/dist/account.min.js" defer></script>' if f == "account.html" else "",
                 checkout_script='<script src="assets/dist/checkout-prefill.min.js" defer></script>' if f == "checkout.html" else "",
                 demo_notice=DEMO_NOTICE)
    if m.get("pdp"):
        vars_.update(pdp_vars(m["pdp"]))
        body = body.replace("{{cards:related}}", "{{cards:" + vars_["p_related"] + "}}")
    vars_["ld_org"] = json.dumps(ld_business(), ensure_ascii=False)
    vars_["ld_page"] = ld_for(f)
    html = part("head") + part("header") + body + part("footer")
    html = re.sub(r"\{\{cards:([^}]+)\}\}", lambda mo: "\n".join(card(p, hidden=False) for p in cards(mo.group(1))), html)
    html = re.sub(r"\{\{colcards:([^}]+)\}\}", lambda mo: "\n".join(colcard(p) for p in cards(mo.group(1))), html)
    html = re.sub(r"\{\{shopcards\}\}", lambda mo: "\n".join(colcard(p, hidden=(i >= BATCH)) for i, p in enumerate(PRODUCTS)), html)
    for k, v in vars_.items(): html = html.replace("{{"+k+"}}", str(v))
    left = re.findall(r"\{\{[^}]+\}\}", html)
    if left: print("WARN ungelöste Platzhalter in", f, set(left))
    open(P(f), "w", encoding="utf-8").write(html)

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
    rows = ""
    for c in IMAGE_CREDITS:
        lic = (f'<a href="{c["link"]}" target="_blank" rel="noopener">{e(c["lizenz"])}<span class="visually-hidden"> (öffnet in neuem Tab)</span></a>' if c["link"] else e(c["lizenz"]))
        ual = (f'<a href="{c["urheber_link"]}" target="_blank" rel="noopener">{e(c["urheber"])}<span class="visually-hidden"> (Pexels-Profil, öffnet in neuem Tab)</span></a>' if c.get("urheber_link") else e(c["urheber"]))
        rows += (f'<tr><th scope="row">{e(c["motiv"])}</th><td data-label="Herkunft">{e(c["herkunft"])}</td><td data-label="Urheber/in">{ual}</td>'
                 f'<td data-label="Lizenz">{lic}</td></tr>\n')
    thanks = ", ".join(f'<a href="{c["urheber_link"]}" target="_blank" rel="noopener">{e(c["urheber"])}<span class="visually-hidden"> (Pexels-Profil, öffnet in neuem Tab)</span></a>' for c in IMAGE_CREDITS if c.get("urheber_link") and not c.get("eigen"))
    return f'''<p>Hier steht, woher die Bilder dieser Website stammen. Bilder unter einer Creative-Commons-Lizenz mit Namensnennung (CC BY) werden mit Urheber/in, Lizenz und Link aufgeführt. Ein Teil der Bilder ist mit KI erzeugt und im Shop als „KI-generiert“ gekennzeichnet (siehe auch <a href="imprint.html#ai-images">Impressum</a>).</p>
<div class="table-responsive"><table class="table table-stack align-middle"><caption class="visually-hidden">Herkunft und Lizenz der Bilder</caption>
<thead><tr><th scope="col">Motiv</th><th scope="col">Herkunft</th><th scope="col">Urheber/in</th><th scope="col">Lizenz</th></tr></thead>
<tbody>
{rows}</tbody>
<tbody data-credits-db></tbody></table></div>
<section class="alert alert-success mt-4" aria-labelledby="thanks-title"><h2 class="h3" id="thanks-title"><i class="bi bi-heart-fill" aria-hidden="true"></i> Ein riesengroßes Dankeschön!</h2>
<p class="mb-2">Die Bilder in unserem Slider stammen von leidenschaftlichen Fotografinnen und Fotografen, die ihre Arbeit kostenlos auf Pexels teilen. Ohne ihren Blick für Licht, Farben und Momente wäre unsere Startseite nur halb so schön. Vielen, vielen Dank an {thanks}!</p>
<p class="mb-0">Schaut gern auf ihren Profilen vorbei und lasst dort ein Dankeschön da.</p></section>
<p class="small mt-3">Angaben in [eckigen Klammern] sind noch zu ergänzen. Alle Produktdaten dieses Prototyps sind erfundene Demo-Daten.</p>'''

def static_body(f):
    title, short = STATIC[f]
    notes = {
     "terms.html": "[PLATZHALTER – AGB hier einfügen: Vertragspartner, Vertragsschluss, Preise & Zahlung, Lieferung, Eigentumsvorbehalt, Gewährleistung, Streitbeilegung (OS/VSBG). Vom Anwalt oder Rechtstexter-Dienst erstellen lassen.]",
     "privacy.html": "[PLATZHALTER – Datenschutzerklärung (DSGVO/TDDDG): Verantwortlicher, Zwecke & Rechtsgrundlagen, Cookies, Zahlungsdienstleister, Hosting, CDN, Betroffenenrechte.]",
     "withdrawal.html": "[PLATZHALTER – Widerrufsbelehrung inkl. Muster-Widerrufsformular vom Rechtstexter (Stand § 356a BGB, muss auf die Widerrufsfunktion unten hinweisen). Hinweis: Das Widerrufsrecht gilt nicht für schnell verderbliche Ware (§ 312g Abs. 2 BGB); welche Produkte das sind, klärt die Rechtsberatung, keine pauschale Klausel.]",
     "imprint.html": "<strong>Demo-Hinweis:</strong> Alma Ibérica ist ein Prototyp mit erfundenen Daten, kein echtes Unternehmen. Anschrift, Telefon und E-Mail sind Testdaten. Angaben in [eckigen Klammern] sind noch zu ergänzen, bevor ein echter Shop startet (Stand 11.12.2026, keine Rechtsberatung). Bitte vom Rechtstexter prüfen lassen.",
     "shipping.html": "[PLATZHALTER – Versandzonen & Preise: Deutschland / EU / Drittland. Kühlversand per [DHL Kühlversand / Paketdienst]. Click & Collect in Essen.]",
     "contact.html": "[PLATZHALTER – Anfahrt (Karte/ÖPNV/Parken) ergänzen.]",
     "accessibility.html": "[PLATZHALTER – Erklärung zur Barrierefreiheit nach BFSG: Stand der Vereinbarkeit (WCAG 2.2 AA), bekannte Einschränkungen, Feedback-Kontakt, Schlichtungsstelle.]",
    }
    if f == "faq.html":
        items = "".join(f'<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#faq{i}" aria-expanded="false" aria-controls="faq{i}">{q}</button></h2><div id="faq{i}" class="accordion-collapse collapse"><div class="accordion-body">{a}</div></div></div>' for i,(q,a) in enumerate(FAQ))
        inner = f'<div class="accordion" id="faqAcc">{items}</div>'
    elif f == "contact.html":
        inner = f'''<div class="row g-4"><div class="col-lg-6" id="kontaktformular"><h2 class="h4">Schreiben Sie uns</h2>
<form id="contactForm" novalidate><div class="mb-3"><label class="form-label" for="contact-name">Name <span class="req" aria-hidden="true">*</span></label><input class="form-control" id="contact-name" name="name" autocomplete="name" maxlength="100" required aria-describedby="contact-name-err"><div class="field-error" id="contact-name-err" hidden></div></div>
<div class="mb-3"><label class="form-label" for="contact-mail">E-Mail <span class="req" aria-hidden="true">*</span></label><input class="form-control" type="email" id="contact-mail" name="email" autocomplete="email" maxlength="200" required aria-describedby="contact-mail-err"><div class="field-error" id="contact-mail-err" hidden></div></div>
<div class="mb-3"><label class="form-label" for="contact-msg">Nachricht <span class="req" aria-hidden="true">*</span></label><textarea class="form-control" id="contact-msg" name="message" rows="5" maxlength="3000" required aria-describedby="contact-msg-err"></textarea><div class="field-error" id="contact-msg-err" hidden></div></div>
<div class="visually-hidden" aria-hidden="true"><label for="contact-web">Bitte leer lassen</label><input id="contact-web" name="website" tabindex="-1" autocomplete="off"></div>
<button class="btn btn-primary" type="submit">Nachricht senden</button>
<p class="form-text mt-2 mb-0">Mit dem Absenden erhalten wir Ihren Namen, Ihre E-Mail-Adresse und Ihre Nachricht, um Ihnen zu antworten. Mehr dazu in der <a href="privacy.html#kontaktformular-daten">Datenschutzerklärung</a>.</p>
<div class="alert alert-success mt-3" id="contact-ok" role="status" tabindex="-1" hidden><i class="bi bi-check-circle-fill" aria-hidden="true"></i> Vielen Dank! Ihre Nachricht ist bei uns angekommen. Wir melden uns so bald wie möglich bei Ihnen.</div>
<div class="alert alert-danger mt-3" id="contact-fail" role="alert" tabindex="-1" hidden></div></form></div>
<div class="col-lg-6" id="opening-hours"><h2 class="h4">Öffnungszeiten &amp; Anfahrt</h2><p>{BRAND["hours"]}</p><p><a href="https://www.google.com/maps/search/?api=1&amp;query={quote(BRAND["address"] + ", " + BRAND["country"])}" target="_blank" rel="noopener noreferrer">{BRAND["street"]}, {BRAND["zip"]} {BRAND["city"]}<span class="visually-hidden"> (Google Maps, öffnet in neuem Tab)</span></a></p><p><a href="tel:{BRAND["phone_raw"]}">{BRAND["phone"]}</a> · <a href="mailto:{BRAND["email"]}">{BRAND["email"]}</a></p><p><a class="btn btn-outline-primary" href="{BRAND["whatsapp_url"]}" target="_blank" rel="noopener noreferrer"><i class="bi bi-whatsapp" aria-hidden="true"></i> WhatsApp-Chat</a></p></div></div>'''
    elif f == "shipping.html":
        inner = f'''<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {notes[f]}</p>
<div class="table-responsive"><table class="table table-stack align-middle"><caption class="visually-hidden">Versandkosten nach Zone</caption><thead><tr><th scope="col">Zone</th><th scope="col">Lieferzeit</th><th scope="col">Kosten</th></tr></thead><tbody>
<tr><th scope="row">Deutschland</th><td data-label="Lieferzeit">2–4 Werktage</td><td data-label="Kosten">{BRAND["ship_cost"].replace(".", ",")} € · frei ab {BRAND["free_ship"]} €</td></tr>
<tr><th scope="row">Wertgutschein (nur Gutscheine im Warenkorb)</th><td data-label="Lieferzeit">per E-Mail sofort, per Post 2–4 Werktage</td><td data-label="Kosten">E-Mail (PDF zum Selbstausdrucken) kostenlos · Brief {BRAND["letter_cost_de"]} € (Porto 0,95 € + Karte 0,60 € + Druck 0,30 € + Umschlag 0,10 €, Richtwerte)</td></tr>
<tr><th scope="row">Kühlversand (Aufschlag, wenn kühlpflichtige Ware im Warenkorb liegt; die ganze Bestellung reist zusammen)</th><td data-label="Lieferzeit">1–2 Werktage</td><td data-label="Kosten">+{BRAND["cool_cost"].replace(".", ",")} € je Bestellung</td></tr>
<tr><th scope="row">[EU-Länder]</th><td data-label="Lieferzeit">[x–y Werktage]</td><td data-label="Kosten">[Preis]</td></tr></tbody></table></div>
<h2 class="h4 mt-4" id="pickup">Click &amp; Collect</h2><p>Bestellen Sie online und holen Sie Ihre Ware in {BRAND["pickup"]} ab. Kühlware bleibt bis zur Abholung gekühlt.</p>'''
    elif f == "withdrawal.html":
        # Widerrufsfunktion (§ 356a BGB): zwei Schritte, Knopf "Vertrag widerrufen" -> "Widerruf bestätigen".
        # Logik: assets/js/alma.js (Block Widerruf), Funktion: supabase/functions/withdraw, Tabelle withdrawals.
        inner = f'''<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {notes[f]}</p>
<section class="mt-4" id="vertrag-widerrufen" aria-labelledby="wd-h">
<h2 class="h3" id="wd-h" tabindex="-1">Vertrag widerrufen</h2>
<p>Sie haben online bei uns bestellt und möchten den Vertrag widerrufen? Füllen Sie die Felder aus. Einen Grund müssen Sie nicht nennen. Sie können die ganze Bestellung oder nur einzelne Artikel widerrufen. Abgeschickt wird Ihre Erklärung erst im zweiten Schritt mit „Widerruf bestätigen“.</p>
<p class="small">Sie können den Widerruf auch per E-Mail an <a href="mailto:{BRAND["email"]}">{BRAND["email"]}</a> erklären.</p>
<p class="small">Sie möchten nur Ihr Kundenkonto löschen? Das ist kein Widerruf und ändert nichts an Ihren Bestellungen. Das geht angemeldet unter <a href="account.html">Mein Konto</a> (Meine Daten, „Konto löschen“).</p>
<form id="withdrawForm" class="ai-wide" novalidate>
<div data-wd-step="1">
<p class="small" id="wd-req">Felder mit <span class="req" aria-hidden="true">*</span> sind Pflichtfelder.</p>
<div class="mb-3"><label class="form-label" for="wd-name">Ihr Name <span class="req" aria-hidden="true">*</span></label><input class="form-control" id="wd-name" name="name" autocomplete="name" maxlength="100" required aria-describedby="wd-name-err"><div class="field-error" id="wd-name-err" hidden></div></div>
<div class="mb-3"><label class="form-label" for="wd-order">Bestellnummer <span class="req" aria-hidden="true">*</span></label><input class="form-control" id="wd-order" name="order" inputmode="numeric" maxlength="12" required aria-describedby="wd-order-help wd-order-err"><div class="form-text" id="wd-order-help">Steht in Ihrer Bestellbestätigung, zum Beispiel 00012.</div><div class="field-error" id="wd-order-err" hidden></div></div>
<div class="mb-3"><label class="form-label" for="wd-mail">E-Mail-Adresse der Bestellung <span class="req" aria-hidden="true">*</span></label><input class="form-control" type="email" id="wd-mail" name="email" autocomplete="email" maxlength="200" required aria-describedby="wd-mail-err"><div class="field-error" id="wd-mail-err" hidden></div></div>
<fieldset class="mb-3"><legend class="h6 text-dark">Was möchten Sie widerrufen? <span class="req" aria-hidden="true">*</span></legend>
<div class="form-check"><input class="form-check-input" type="radio" name="scope" id="wd-scope-ganz" value="ganz" checked><label class="form-check-label" for="wd-scope-ganz">Die gesamte Bestellung</label></div>
<div class="form-check"><input class="form-check-input" type="radio" name="scope" id="wd-scope-teil" value="teil"><label class="form-check-label" for="wd-scope-teil">Nur bestimmte Artikel</label></div>
</fieldset>
<div class="mb-3" id="wd-items-wrap" hidden><label class="form-label" for="wd-items">Welche Artikel? <span class="req" aria-hidden="true">*</span></label><textarea class="form-control" id="wd-items" name="items" rows="3" maxlength="500" aria-describedby="wd-items-err"></textarea><div class="field-error" id="wd-items-err" hidden></div></div>
<div class="visually-hidden" aria-hidden="true"><label for="wd-web">Bitte leer lassen</label><input id="wd-web" name="website" tabindex="-1" autocomplete="off"></div>
<button class="btn btn-primary" type="submit" id="wd-next">Vertrag widerrufen</button>
</div>
<div data-wd-step="2" hidden>
<h3 class="h5" id="wd-review-h" tabindex="-1">Bitte prüfen und bestätigen</h3>
<dl class="row" id="wd-review" aria-labelledby="wd-review-h"></dl>
<button class="btn btn-outline-primary me-2" type="button" id="wd-back">Angaben ändern</button>
<button class="btn btn-primary" type="button" id="wd-confirm">Widerruf bestätigen</button>
</div>
<div class="alert alert-success mt-3" id="wd-ok" role="status" tabindex="-1" hidden></div>
<div class="alert alert-danger mt-3" id="wd-fail" role="alert" tabindex="-1" hidden></div>
</form>
</section>'''
    elif f == "imprint.html":
        # Pflichtangaben nach § 5 DDG (Digitale-Dienste-Gesetz). Anschrift/Telefon/E-Mail kommen aus BRAND (erfundene Demo-Daten),
        # alles andere sind Platzhalter in [ ]. Nicht zutreffende Zeilen im Echtbetrieb löschen. Anker #ai-images wird von credits.html verlinkt.
        inner = f'''<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {notes[f]}</p>
<h2 class="h4 mt-4" id="anbieter">Angaben nach § 5 DDG</h2>
<p>{BRAND["brand"]} ist der Name dieses Online-Shops. Anbieter ist:</p>
<p><strong>[Firmenname und Rechtsform, z. B. Alma Ibérica GmbH]</strong><br>{BRAND["street"]}<br>{BRAND["zip"]} {BRAND["city"]}<br>{BRAND["country"]}</p>
<p><strong>Vertreten durch:</strong> [Name der vertretungsberechtigten Person, z. B. Geschäftsführung] <span class="text-muted">(bei Einzelunternehmen: Inhaberin oder Inhaber mit vollem Namen)</span></p>

<h2 class="h4 mt-4" id="kontakt">Kontakt</h2>
<p>Wir sind schnell und direkt erreichbar:</p>
<ul class="list-unstyled">
<li>E-Mail: <a href="mailto:{BRAND["email"]}">{BRAND["email"]}</a></li>
<li>Telefon: <a href="tel:{BRAND["phone_raw"]}">{BRAND["phone"]}</a> ({BRAND["hours"]})</li>
<li>Kontaktformular: <a href="contact.html#kontaktformular">Nachricht schreiben</a></li>
</ul>

<h2 class="h4 mt-4" id="register">Registereintrag und Steuernummer</h2>
<ul class="list-unstyled">
<li><strong>Handelsregister:</strong> [Amtsgericht, z. B. Amtsgericht Essen], [HRB-Nummer] <span class="text-muted">(entfällt, wenn nicht im Handelsregister eingetragen)</span></li>
<li><strong>Umsatzsteuer-Identifikationsnummer nach § 27a UStG:</strong> [DE + 9 Ziffern] <span class="text-muted">(falls vorhanden; sonst ggf. Wirtschafts-Identifikationsnummer)</span></li>
<li><strong>Stammkapital:</strong> [Betrag in €, nur bei Gesellschaften mit Pflichtangabe, ggf. Hinweis auf nicht eingezahlte Einlagen]</li>
</ul>

<h2 class="h4 mt-4" id="aufsicht">Aufsicht und Berufsrecht</h2>
<p>[Nur ausfüllen, wenn zutreffend. Zuständige Aufsichtsbehörde, wenn die Tätigkeit einer behördlichen Zulassung bedarf, z. B. das Veterinär- und Lebensmittelüberwachungsamt [Ort] für den Handel mit Lebensmitteln. Bei reglementierten Berufen: Kammer, gesetzliche Berufsbezeichnung, Staat der Verleihung und die berufsrechtlichen Regelungen mit Fundstelle. Andernfalls diesen Abschnitt löschen.]</p>

<h2 class="h4 mt-4" id="inhalt">Verantwortlich für Inhalte nach § 18 Abs. 2 MStV</h2>
<p>[Vor- und Nachname, Anschrift (wie oben oder abweichend)] <span class="text-muted">(nur nötig, wenn die Seite journalistisch-redaktionelle Inhalte wie einen Blog enthält)</span></p>

<h2 class="h4 mt-4" id="streitbeilegung">Verbraucherstreitbeilegung</h2>
<p>[Wir sind bereit / Wir sind nicht bereit / Wir sind verpflichtet] (Nichtzutreffendes streichen), an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen (§ 36 VSBG). [Falls zutreffend: Zuständige Stelle mit Name, Anschrift und Webseite.]</p>

<h2 class="h4 mt-4" id="ai-images">KI-generierte Bilder</h2>
<p>Ein Teil der Bilder auf dieser Website (Produkt-, Teaser- und Hintergrundbilder sowie die Zeichnung des Chat-Maskottchens Galo) wurde mit Hilfe von künstlicher Intelligenz (KI) erzeugt. Diese Bilder zeigen keine echten Aufnahmen und können vom tatsächlichen Produkt abweichen. Maßgeblich sind die Produktangaben im Text und die Angaben auf der Verpackung.</p>'''
    elif f == "privacy.html":
        # Aufbau: kurze Karten (abwechselnd mit und ohne Hintergrund). Fett nur, was immer stimmt.
        # Der Abschnitt "Statistik" muss zur Technik passen (implementierungsplan.md, assets/js/track.js, supabase/schema.sql).
        # Banner, Datenschutzseite und Technik müssen dasselbe sagen. Anker: #kontaktformular-daten, #zahlung, #widerruf,
        # #chatbot, #statistik (werden von Banner, Kontaktformular und Chat verlinkt).
        inner = f'''
<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> Kurzfassung für diesen Demo-Shop (Stand 14.12.2026), keine Rechtsberatung. Bitte nur erfundene Angaben eingeben. Angaben in [eckigen Klammern] sind noch zu ergänzen.</p>

<section class="buy-box buy-box-grey mb-4" aria-labelledby="dp-kurz">
<h2 class="h5" id="dp-kurz"><i class="bi bi-shield-check" aria-hidden="true"></i> Das Wichtigste in Kürze</h2>
<ul class="mb-0">
<li>Wir sammeln nur Daten, die wir für Bestellung, Konto und Antworten brauchen.</li>
<li><strong>Ihre Kartendaten sehen und speichern wir nie.</strong></li>
<li><strong>Die Statistik zählt nur, wenn Sie „Annehmen“ wählen.</strong></li>
<li><strong>Der Chat speichert Ihre Fragen nur, wenn Sie im Banner „Annehmen“ wählen, und nie Aufnahmen.</strong></li>
<li>Einen Grund für einen Widerruf fragen wir nicht ab.</li>
</ul>
</section>

<section class="mb-4" aria-labelledby="dp-uebersicht">
<h2 class="h5" id="dp-uebersicht"><i class="bi bi-table" aria-hidden="true"></i> Übersicht: Wer verarbeitet was?</h2>
<p>Die Karten darunter erklären jede Verarbeitung ausführlicher. Angaben in [eckigen Klammern] sind noch zu ergänzen.</p>
<div class="table-responsive"><table class="table table-stack align-middle small"><caption class="visually-hidden">Verarbeitungen mit Zweck, Rechtsgrundlage, Empfänger, Drittland und Speicherdauer</caption><thead><tr><th scope="col">Verarbeitung</th><th scope="col">Zweck</th><th scope="col">Rechtsgrundlage</th><th scope="col">Empfänger</th><th scope="col">Drittland</th><th scope="col">Speicherdauer</th></tr></thead><tbody>
<tr><th scope="row">Seite aufrufen (Hosting)</th><td data-label="Zweck">Seite ausliefern, Sicherheit</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. f DSGVO</td><td data-label="Empfänger">GitHub Pages (GitHub)</td><td data-label="Drittland">USA. [PLATZHALTER – Schutzgarantie prüfen, z. B. Standardvertragsklauseln]</td><td data-label="Speicherdauer">Kurz in den technischen Protokollen des Anbieters. [PLATZHALTER – Frist nach Angabe des Anbieters]</td></tr>
<tr><th scope="row">Browser-Speicher (Warenkorb, Lieblinge, Datenschutz-Wahl, Anmeldung)</th><td data-label="Zweck">Funktionen, die Sie nutzen</td><td data-label="Rechtsgrundlage">§ 25 Abs. 2 Nr. 2 TDDDG (technisch erforderlich)</td><td data-label="Empfänger">Keiner, die Daten bleiben in Ihrem Browser</td><td data-label="Drittland">Nein</td><td data-label="Speicherdauer">Bis Sie sie löschen; Anmeldung bis zur Abmeldung; offene Zahlung und Chat-Verlauf bis zum Schließen des Tabs</td></tr>
<tr><th scope="row">Konto und Bestellung</th><td data-label="Zweck">Vertrag, Lieferung, Konto</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. b DSGVO; Aufbewahrung lit. c</td><td data-label="Empfänger">Supabase (Datenbank, Anmeldung); Versanddienstleister [PLATZHALTER – eintragen]</td><td data-label="Drittland">Supabase: Daten in Frankfurt (EU). Versanddienstleister: [PLATZHALTER]</td><td data-label="Speicherdauer">Bestelldaten 10 Jahre; Konto bis Sie es löschen</td></tr>
<tr><th scope="row">Zahlung</th><td data-label="Zweck">Zahlung abwickeln</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. b DSGVO</td><td data-label="Empfänger">Stripe Payments Europe (Irland); je nach Ihrer Wahl PayPal oder Google Pay</td><td data-label="Drittland">Stripe verarbeitet auch in den USA. [PLATZHALTER – Schutzgarantie prüfen, z. B. Standardvertragsklauseln]</td><td data-label="Speicherdauer">Bei uns wie die Bestelldaten, 10 Jahre (Ergebnis der Zahlung). Bei Stripe, PayPal und Google Pay nach deren Regeln</td></tr>
<tr><th scope="row">Kontaktformular</th><td data-label="Zweck">Ihre Anfrage beantworten</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. f DSGVO, bei Vertragsfragen lit. b</td><td data-label="Empfänger">Resend (E-Mail); Supabase (Datenbank); Anthropic (nur der Nachrichtentext, nur wenn ein Mitarbeiter einen Antwortentwurf von der KI anfordert)</td><td data-label="Drittland">Resend und Anthropic: USA. [PLATZHALTER – Schutzgarantie prüfen, z. B. Standardvertragsklauseln]</td><td data-label="Speicherdauer">Datenbank 90 Tage, Postfach 6 Monate. Der KI-Entwurf wird nicht gespeichert</td></tr>
<tr><th scope="row">Widerruf</th><td data-label="Zweck">Widerruf nachweisen und bestätigen</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. b und c DSGVO, § 356a BGB</td><td data-label="Empfänger">Supabase (Datenbank); Resend (Bestätigung per E-Mail)</td><td data-label="Drittland">Resend: USA. [PLATZHALTER – Schutzgarantie prüfen, z. B. Standardvertragsklauseln]</td><td data-label="Speicherdauer">10 Jahre, wie die Bestelldaten</td></tr>
<tr><th scope="row">Chat mit Galo, Antwort</th><td data-label="Zweck">Ihre Frage beantworten</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. f DSGVO</td><td data-label="Empfänger">Supabase (Funktion); Anthropic (KI Claude)</td><td data-label="Drittland">Anthropic: USA. [PLATZHALTER – Schutzgarantie prüfen, z. B. Standardvertragsklauseln]</td><td data-label="Speicherdauer">Der Verlauf liegt nur in Ihrem Tab. Ein Tageszähler ohne Inhalt 30 Tage</td></tr>
<tr><th scope="row">Chat mit Galo, Fragen speichern (nur mit „Annehmen“ im Banner)</th><td data-label="Zweck">Fragen speichern, damit Galo besser wird</td><td data-label="Rechtsgrundlage">Art. 6 Abs. 1 lit. a DSGVO (Einwilligung)</td><td data-label="Empfänger">Supabase (Datenbank); sehen kann es nur der Administrator</td><td data-label="Drittland">Daten in Frankfurt (EU)</td><td data-label="Speicherdauer">30 Tage</td></tr>
<tr><th scope="row">Statistik (nur nach „Annehmen“)</th><td data-label="Zweck">Nutzung des Shops auswerten</td><td data-label="Rechtsgrundlage">Einwilligung: § 25 TDDDG, Art. 6 Abs. 1 lit. a DSGVO</td><td data-label="Empfänger">Supabase (Datenbank); sehen kann es nur der Administrator</td><td data-label="Drittland">Daten in Frankfurt (EU)</td><td data-label="Speicherdauer">30 Tage</td></tr>
</tbody></table></div>
</section>

<div class="row g-4">

<div class="col-md-6"><section class="buy-box h-100" aria-labelledby="dp-wer">
<h2 class="h5" id="dp-wer"><i class="bi bi-person-badge" aria-hidden="true"></i> Wer ist verantwortlich?</h2>
<p>[PLATZHALTER – Firmenname und Rechtsform, wie im Impressum]<br>{BRAND["street"]}, {BRAND["zip"]} {BRAND["city"]}<br>E-Mail: <a href="mailto:{BRAND["email"]}">{BRAND["email"]}</a><br>Telefon: {BRAND["phone"]}</p>
<p class="mb-0">Hier erreichen Sie uns auch bei allen Fragen zu Ihren Daten.</p>
</section></div>

<div class="col-md-6"><section class="buy-box buy-box-grey h-100" aria-labelledby="dp-besuch">
<h2 class="h5" id="dp-besuch"><i class="bi bi-globe2" aria-hidden="true"></i> Wenn Sie die Seite aufrufen</h2>
<p>Damit die Seite bei Ihnen ankommt, sieht der Anbieter, der sie ausliefert, technisch Ihre IP-Adresse und welche Seite Sie aufrufen. Das steht kurz in technischen Protokollen. Grundlage: unser Interesse an einer funktionierenden und sicheren Seite (Art. 6 Abs. 1 lit. f DSGVO).</p>
<p class="mb-0">Diese Demo-Seite liefert GitHub Pages (GitHub, USA) aus. Schriften und Bilder laden wir <strong>nie</strong> von fremden Servern.</p>
</section></div>

<div class="col-md-6"><section class="buy-box h-100" aria-labelledby="dp-browser">
<h2 class="h5" id="dp-browser"><i class="bi bi-window" aria-hidden="true"></i> Was in Ihrem Browser bleibt</h2>
<ul class="mb-2">
<li>Warenkorb, Meine Lieblinge, zuletzt angesehen und Ihre Datenschutz-Wahl: nur bei Ihnen, nicht bei uns.</li>
<li>Anmeldung (nur mit Konto): bis Sie sich abmelden.</li>
<li>Offene Zahlung und Chat-Verlauf: nur in diesem Tab, weg beim Schließen.</li>
</ul>
<p class="mb-0">Wir brauchen das, damit die Funktionen laufen, die Sie benutzen. Löschen können Sie es jederzeit in den Einstellungen Ihres Browsers.</p>
</section></div>

<div class="col-md-6"><section class="buy-box buy-box-grey h-100" aria-labelledby="dp-konto">
<h2 class="h5" id="dp-konto"><i class="bi bi-bag-check" aria-hidden="true"></i> Konto und Bestellung</h2>
<p>Wir speichern Name, E-Mail-Adresse, Anschrift, Artikel und Beträge in unserer Datenbank bei Supabase (EU, Frankfurt). Das brauchen wir für Vertrag und Lieferung (Art. 6 Abs. 1 lit. b DSGVO).</p>
<p>Bestelldaten bewahren wir zehn Jahre auf, weil Steuer- und Handelsrecht das verlangt (Art. 6 Abs. 1 lit. c DSGVO). Das gilt auch für Bestellungen ohne Konto.</p>
<p>Ein Konto bleibt, bis Sie es löschen: Unter „Mein Konto“ (Meine Daten) gibt es den Knopf „Konto löschen“. Dann entfallen Anmeldung, Name, Anschrift, Kundenstatus und Rabatt. Bestellungen bleiben wegen der Aufbewahrungspflicht gespeichert, gehören dann aber zu keinem Konto mehr. Solange eine Bestellung noch nicht versendet ist, geht das Löschen nicht. Daten bei unseren Dienstleistern (zum Beispiel Zahlung und E-Mail) löschen Sie dort oder auf Anfrage bei uns. Beim Anmelden kann unser Anmeldedienst (Supabase) technische Angaben wie Zeitpunkt und IP-Adresse protokollieren.</p>
<p class="mb-0">Änderungen unseres Teams (zum Beispiel der Bestellstatus) halten wir in einem internen Protokoll fest: wer, wann, was. Eine IP-Adresse steht dort nicht.</p>
</section></div>

<div class="col-md-6"><section class="buy-box h-100" aria-labelledby="zahlung">
<h2 class="h5" id="zahlung"><i class="bi bi-credit-card" aria-hidden="true"></i> Zahlung</h2>
<p>Bezahlt wird auf der Seite von Stripe (Stripe Payments Europe, Irland). Dorthin leiten wir Sie weiter, sobald Sie „Zahlungspflichtig bestellen“ wählen. Dort wählen Sie Karte, Google Pay oder PayPal.</p>
<p><strong>Ihre Kartendaten und Zugangsdaten sehen und speichern wir nie.</strong></p>
<p>An Stripe geben wir: Bestellsumme, Artikelnamen (bei Gutscheinen mit dem Namen der beschenkten Person), unsere Bestellnummer und Ihre E-Mail-Adresse. Wir erhalten: ob, womit und wann bezahlt wurde. Grundlage: Vertrag (Art. 6 Abs. 1 lit. b DSGVO).</p>
<p>PayPal und Google Pay verarbeiten Ihre Daten zusätzlich nach ihren eigenen Datenschutzregeln.</p>
<p class="mb-0"><strong>Diese Demo läuft im Testmodus: Es wird kein echtes Geld abgebucht.</strong></p>
</section></div>

<div class="col-md-6"><section class="buy-box buy-box-grey h-100" aria-labelledby="kontaktformular-daten">
<h2 class="h5" id="kontaktformular-daten"><i class="bi bi-envelope" aria-hidden="true"></i> Kontaktformular</h2>
<p>Für die Antwort brauchen wir Name, E-Mail und Nachricht (Art. 6 Abs. 1 lit. f DSGVO, bei Vertragsfragen lit. b). Die Nachricht geht als E-Mail über Resend (USA) an unser Postfach. Zusätzlich liegt sie in unserer Datenbank bei Supabase (EU, Frankfurt), damit nichts verloren geht.</p>
<p>Löschfristen: Datenbank nach 90 Tagen, Postfach nach 6 Monaten. Auf Wunsch auch früher.</p>
<p class="mb-0">Ein Mitarbeiter kann sich von einer KI (Claude, Anthropic, USA) einen Antwortentwurf vorschlagen lassen. Dabei geht nur Ihr Nachrichtentext hin, nicht Ihr Name oder Ihre E-Mail-Adresse (steht Ihr Name im Text, kann er trotz Filter mitgehen). Der Entwurf wird nicht gespeichert, ein Mensch liest und antwortet.</p>
</section></div>

<div class="col-md-6"><section class="buy-box h-100" aria-labelledby="widerruf">
<h2 class="h5" id="widerruf"><i class="bi bi-arrow-return-left" aria-hidden="true"></i> Widerruf</h2>
<p>Wenn Sie einen Vertrag widerrufen, brauchen wir Ihren Namen, die Bestellnummer, die E-Mail-Adresse der Bestellung und bei einem Teilwiderruf die Artikel. Wir speichern das mit Datum und Uhrzeit als Nachweis in der Datenbank bei Supabase (EU, Frankfurt) und senden Ihnen eine Bestätigung per E-Mail (Resend, USA).</p>
<p><strong>Einen Grund für den Widerruf fragen wir nicht ab.</strong></p>
<p class="mb-0">Grundlage: Vertrag und gesetzliche Pflicht (Art. 6 Abs. 1 lit. b und c DSGVO, § 356a BGB). Aufbewahrung wie Bestelldaten, zehn Jahre.</p>
</section></div>

<div class="col-md-6"><section class="buy-box buy-box-grey h-100" aria-labelledby="dp-ip">
<h2 class="h5" id="dp-ip"><i class="bi bi-hdd-network" aria-hidden="true"></i> Ihre IP-Adresse</h2>
<p>Wir speichern sie nicht in unseren Tabellen (Bestellungen, Kontakt, Widerruf, Chat, Statistik).</p>
<p>Technisch fällt sie trotzdem an: Hoster und Supabase schreiben Protokolle, in denen sie stehen kann (auch beim Anmelden). Unsere Funktionen prüfen sie außerdem kurz im Arbeitsspeicher, um Missbrauch zu bremsen (zu viele Anfragen in kurzer Zeit). Dort wird sie nicht gespeichert.</p>
<p class="mb-0">Grundlage: Sicherheit und Betrieb (Art. 6 Abs. 1 lit. f DSGVO).</p>
</section></div>

<div class="col-12"><section class="buy-box h-100" aria-labelledby="chatbot">
<h2 class="h5" id="chatbot"><i class="bi bi-chat-dots" aria-hidden="true"></i> Chat mit Galo (KI-Assistent)</h2>
<p><strong>Galo ist ein KI-Assistent und keine Person.</strong> Er antwortet mit unserem Shop-Wissen (Produkte, Versand, Galo selbst) und kann sich irren. Den Chat gibt es auf der Startseite, im Shop und auf der Produktseite. Ihre Frage können Sie auch einsprechen und die Antwort vorlesen lassen (siehe „Spracheingabe und Vorlesen“).</p>
<div class="row g-4">
<div class="col-lg-4"><h3 class="h6 dp-sub">Ihre Frage</h3>
<p>Ihre Frage und die letzten 8 Nachrichten gehen an unsere Funktion bei Supabase (EU, Frankfurt). Dort entfernt ein Programm E-Mail-Adressen, Telefonnummern, IBAN, Internetadressen, Straßen mit Hausnummer, Bestellnummern und Namen nach „ich heiße …“. Der Text geht dann mit unserem Shop-Wissen an die KI Claude von Anthropic (USA). Ihre IP-Adresse geben wir nicht weiter.</p>
<p class="mb-0">Der Filter ist nicht perfekt. Bitte schreiben Sie keine Namen, Anschriften, E-Mail-Adressen oder Bestellnummern in den Chat. Grundlage: unser Interesse, Ihre Frage zu beantworten (Art. 6 Abs. 1 lit. f DSGVO).</p></div>
<div class="col-lg-4"><h3 class="h6 dp-sub">Speichern nur mit „Annehmen“</h3>
<p><strong>Ohne Ihr „Annehmen“ im Banner speichern wir keine Frage.</strong> Mit „Annehmen“ gilt das für Statistik und Chat zusammen; mit „Ablehnen“ wird nichts gezählt und nichts gespeichert.</p>
<p>Mit „Annehmen“ speichern wir 30 Tage: Frage, Antwort, Zeitpunkt, Sprache, Thema, ob die Frage gesprochen oder getippt war, welche Fassung des Banners Sie bestätigt haben, eine zufällige Chat-Nummer sowie KI-Modell und Verbrauch. Gesprochenes speichern wir nur als Text, <strong>nie als Aufnahme</strong>. Name, E-Mail, Konto, besuchte Seite und Zahlungsdaten gehören nicht dazu. Das ist pseudonymisiert, nicht anonym. Sehen kann es nur der Administrator.</p>
<p class="mb-0">Grundlage: Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Sie können sie jederzeit widerrufen: unten auf jeder Seite unter „Datenschutz-Einstellungen“ auf „Ablehnen“. Dann löschen wir die gespeicherten Fragen Ihres aktuellen Chats.</p></div>
<div class="col-lg-4"><h3 class="h6 dp-sub">Löschen und Zählen</h3>
<p>Die Chat-Nummer kennt nur Ihr Browser-Tab. Beim Widerruf („Ablehnen“) löschen wir die gespeicherten Fragen dieses Chats. Fragen aus früheren, schon geschlossenen Tabs können wir keiner Person zuordnen und deshalb nicht einzeln löschen; spätestens nach 30 Tagen sind sie weg.</p>
<p>Ohne Inhalt zählen wir pro Tag, wie viele Fragen gestellt und wie viel KI-Verbrauch anfällt (Kosten, 30 Tage), um Missbrauch und Kosten zu bremsen. Dazu gehört keine Person und kein Text.</p>
<p class="mb-0">Fragen Sie angemeldet nach Ihrem Kundenstatus, liest Ihr Browser Ihren eigenen Stand direkt aus der Datenbank. Das geht weder an die KI noch in den gespeicherten Verlauf.</p></div>
</div>
<h3 class="h6 dp-sub mt-4" id="spracheingabe">Spracheingabe und Vorlesen (freiwillig)</h3>
<div class="row g-4">
<div class="col-lg-6">
<p><strong>Sie können Ihre Frage einsprechen und sich die Antwort vorlesen lassen, müssen es aber nicht.</strong> Getippt antwortet Galo nur mit Text. Mit einem Klick auf das Mikrofon im Chat wechselt Galo in die Audio-Version: Er hört zu und liest die Antwort vor. Bietet Ihr Browser die Spracherkennung nicht an, zeigt der Chat einen Hinweis und Sie tippen wie gewohnt. Die Aufnahme startet erst, wenn Sie auf das Mikrofon klicken. Ohne Ihren Klick wird nichts aufgenommen.</p>
<p>Die Umwandlung in Text macht Ihr Browser, nicht wir. Je nach Browser verarbeitet sie Google (Chrome), Microsoft (Edge) oder Apple (Safari), manchmal nur Ihr Gerät. Dabei geht Ihre Aufnahme an den jeweiligen Hersteller, der dafür in eigener Verantwortung handelt; es gelten dessen Datenschutzhinweise. [PLATZHALTER – Übermittlung in die USA und Hinweise der Browser-Hersteller rechtlich prüfen]</p>
<p class="mb-0">Wir erhalten und speichern <strong>keine Aufnahme</strong>: keine Audiodatei, keine Audio-Adresse, kein Audio in der Datenbank. Die Aufnahme bleibt im Browser und wird nach der Umwandlung in Text verworfen.</p></div>
<div class="col-lg-6">
<p>Wir erhalten nur den erkannten Text. Er wird sofort als Frage an Galo gesendet und genauso behandelt wie eine getippte Frage: Persönliches wird entfernt, der Text geht an Claude (Anthropic, USA), und er wird nur gespeichert, wenn Sie im Banner „Annehmen“ gewählt haben (siehe „Speichern nur mit „Annehmen““), zusammen mit der Angabe „gesprochen“ oder „getippt“. Bitte sprechen Sie keine Namen, Anschriften, E-Mail-Adressen oder Bestellnummern.</p>
<p><strong>Vorlesen:</strong> Haben Sie Ihre Frage eingesprochen, liest Ihr Browser die Antwort von Galo vor (Sprachausgabe), mit hoher, flotter Kinderstimme: Tonhöhe und Tempo stellt unsere Seite ein, die Stimme selbst liefert Ihr Gerät. Ein Tipp auf das Mikrofon beendet das Vorlesen. Wir bevorzugen Stimmen, die auf Ihrem Gerät laufen. Gibt es keine, kann Ihr Browser den Antworttext an den Hersteller schicken (z. B. Online-Stimmen bei Google oder Microsoft). Eine Audiodatei entsteht dabei bei uns nicht. Persönliche Angaben wie Ihren Kundenstatus lesen wir nicht vor.</p>
<p class="mb-0">Grundlage: Ihre Einwilligung durch den Klick auf das Mikrofon (Art. 6 Abs. 1 lit. a DSGVO). Sie gilt nur für diese eine Aufnahme. Mit Esc, mit dem Schließen des Chats oder mit dem Tippen statt Sprechen hören Sie jederzeit auf (auch beim Vorlesen); das Mikrofon können Sie in den Einstellungen Ihres Browsers für diese Seite wieder sperren.</p></div>
</div>
</section></div>

<div class="col-md-6"><section class="buy-box buy-box-grey h-100" aria-labelledby="statistik">
<h2 class="h5" id="statistik"><i class="bi bi-bar-chart" aria-hidden="true"></i> Statistik (nur mit Ihrer Einwilligung)</h2>
<p><strong>Ohne Ihr „Annehmen“ im Banner wird nichts gezählt und keine Chat-Frage gespeichert.</strong> Der Shop und der Chat funktionieren in jedem Fall gleich. Das „Annehmen“ gilt für beides: die Statistik hier und das Speichern der Chat-Fragen (siehe „Chat mit Galo“).</p>
<p>Mit „Annehmen“ zählen wir, welche Seiten und Produkte angesehen und in den Warenkorb gelegt werden. Gespeichert werden Ereignis, Seitenpfad, Produkt, Zeitpunkt und eine zufällige Sitzungsnummer, nicht Name, E-Mail, Suchbegriff oder Zahlungsdaten. Die Daten liegen bei Supabase (EU, Frankfurt), sehen kann sie nur der Administrator, nach 30 Tagen werden sie gelöscht. Wir geben sie nicht an Werbe- oder Analysedienste weiter.</p>
<p>A/B-Tests: Zeitweise testen wir zwei Fassungen einer Stelle im Shop. Ihr Browser würfelt dafür „A“ oder „B“ und merkt es sich nur in diesem Tab. Zum gezählten Ereignis speichern wir die Testnummer und „A“ oder „B“.</p>
<p>Grundlage: Ihre Einwilligung (§ 25 TDDDG, Art. 6 Abs. 1 lit. a DSGVO). Widerruf jederzeit mit Wirkung für die Zukunft: unten auf jeder Seite unter „Datenschutz-Einstellungen“.</p>
<p class="mb-0"><button type="button" class="btn btn-primary" data-cookie-settings><i class="bi bi-sliders" aria-hidden="true"></i> Datenschutz-Einstellungen öffnen</button></p>
</section></div>

<div class="col-md-6"><section class="buy-box h-100" aria-labelledby="dp-partner">
<h2 class="h5" id="dp-partner"><i class="bi bi-diagram-3" aria-hidden="true"></i> Wer noch Daten bekommt</h2>
<p>Diese Anbieter verarbeiten Daten in unserem Auftrag: Supabase (Datenbank, Anmeldung, Funktionen; Frankfurt), Stripe (Zahlung), Resend (E-Mail), Anthropic (Chat-KI) und der Anbieter, der die Seite ausliefert.</p>
<p>Stripe, Resend und Anthropic sitzen in den USA oder verarbeiten dort. Für solche Übermittlungen verlangt die EU besondere Schutzmaßnahmen, zum Beispiel Standardvertragsklauseln.</p>
<p>Nutzen Sie das Mikrofon im Chat, verarbeitet der Hersteller Ihres Browsers (z. B. Google, Microsoft, Apple) Ihre Aufnahme (und je nach Stimme den vorgelesenen Text) in eigener Verantwortung, nicht in unserem Auftrag (siehe <a href="#spracheingabe">Spracheingabe</a>).</p>
<p>Für die Zustellung geben wir Name und Anschrift an das Versandunternehmen weiter. [PLATZHALTER – Versanddienstleister eintragen]</p>
<p class="mb-0">Links zu WhatsApp und Google Maps verbinden Sie erst mit dem Anbieter, wenn Sie darauf klicken.</p>
</section></div>

<div class="col-12"><section class="buy-box buy-box-grey" aria-labelledby="dp-rechte">
<h2 class="h5" id="dp-rechte"><i class="bi bi-person-check" aria-hidden="true"></i> Ihre Rechte</h2>
<p>Sie können von uns verlangen: Auskunft über Ihre Daten, Berichtigung, Löschung, Einschränkung der Verarbeitung und Ihre Daten in einem gängigen Format (Art. 15 bis 20 DSGVO). Sie können der Verarbeitung widersprechen (Art. 21) und eine Einwilligung jederzeit widerrufen. Schreiben Sie uns dazu eine E-Mail an <a href="mailto:{BRAND["email"]}">{BRAND["email"]}</a>.</p>
<p class="mb-0">Beschweren können Sie sich bei der Datenschutzbehörde (Art. 77 DSGVO). Für uns in Essen ist das die Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen (LDI NRW), <a href="https://www.ldi.nrw.de" target="_blank" rel="noopener noreferrer">www.ldi.nrw.de<span class="visually-hidden"> (öffnet in neuem Tab)</span></a>.</p>
</section></div>

</div>
'''
    elif f == "credits.html":
        inner = credits_body()
    else:
        inner = f'<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {notes.get(f, "[PLATZHALTER]")}</p>'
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
    urls = "".join(f"  <url><loc>{b}/{'' if f == 'index.html' else f}</loc>{lastmod(f)}<priority>{prio.get(f, '0.8' if f.startswith('produkt-') else '0.3')}</priority></url>\n" for f in pages)
    open(P("sitemap.xml"), "w", encoding="utf-8").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '</urlset>\n')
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
    data = [dict(id=p["id"], name=p["name"], brand=p["brand"], cat=p["cat"], price=p["price"], base=base(p), img=p["img"], desc=p["desc"], cool=p["cool"], stock=p["stock"], ai=p["img"] in AI_IMGS, url=product_file(p)) for p in PRODUCTS]
    cfg = dict(cats=CATS, regions=REGIONS)
    open(P("assets","js","products.js"), "w", encoding="utf-8").write("/* AUTOMATISCH ERZEUGT von build.py – nicht von Hand ändern. Im echten Shop: API/JSON des Shopsystems. */\nwindow.AI_PRODUCTS = " + json.dumps(data, ensure_ascii=False) + ";\nwindow.AI_CATS = " + json.dumps(CATS, ensure_ascii=False) + ";\nwindow.AI_IMAGES = " + json.dumps(product_images(), ensure_ascii=False) + ";\n")
    n = 0
    for f in PAGES:
        src = P("src","pages",PAGES[f].get("tpl", f))
        body = open(src, encoding="utf-8").read() if os.path.exists(src) else (static_body(f) if f in STATIC else None)
        if body is None: print("FEHLT:", src); continue
        render(f, body); n += 1
    # Produktseiten, die es nicht mehr gibt (Produkt aus PRODUCTS entfernt), nicht liegen lassen
    for old in os.listdir(ROOT):
        if old.startswith("produkt-") and old.endswith(".html") and old not in PAGES: os.remove(P(old)); print("entfernt:", old)
    print(n, "Seiten erzeugt")
    write_seo_files()
    check_image_credits()
    check_icon_subset()
    write_min_assets()
