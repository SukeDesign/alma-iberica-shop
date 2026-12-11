#!/usr/bin/env python3
"""
ALMA IBÉRICA ONLINE SHOP – Mini-Generator
Setzt src/partials + src/pages zu fertigen HTML-Dateien zusammen (kein npm nötig).
Aufruf:  python3 build.py
Rebranding: BRAND-Block unten ändern + :root in assets/css/alma.css.
Die erzeugten HTML-Dateien liegen im Projektstamm und laufen ohne Server (Doppelklick).
"""
import json, os, re, sys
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

def card(p, hidden=False):
    badges = "".join(f'<span class="badge {BADGE[b][0]}">{BADGE[b][1]}</span>' for b in p["badges"])
    out = p["stock"] == 0
    add = ('<button type="button" class="btn p-add" disabled aria-label="Nicht verfügbar" title="Nicht verfügbar"><i class="bi bi-cart-x-fill" aria-hidden="true"></i></button>' if out else
           f'<button type="button" class="btn p-add" data-add="{p["id"]}" aria-label="In den Warenkorb: {p["name"]}" title="In den Warenkorb"><i class="bi bi-cart-fill" aria-hidden="true"></i></button>')
    return f'''<article class="p-card" data-id="{p["id"]}" data-cat="{p["cat"]}" data-region="{p["region"]}" data-price="{p["price"]}" data-stock="{p["stock"]}" data-cool="{int(p["cool"])}" data-bio="{int(p["bio"])}" data-trad="{int(p["trad"])}" data-allergens="{p["allergens"].lower()}" data-rating="{p["rating"]}" data-name="{p["name"]}" data-brand="{p["brand"]}"{" hidden" if hidden else ""}>
  <div class="p-media"><a class="p-media-link" href="product.html?id={p["id"]}" tabindex="-1" aria-hidden="true"><img src="assets/img/{p["img"]}.webp?v=2" alt="{p["name"]}" width="307" height="409" loading="lazy" decoding="async"></a>{AI_BADGE if p["img"] in AI_IMGS else ""}<div class="p-badges">{badges}</div>
    <button type="button" class="p-wish" data-wish="{p["id"]}" aria-pressed="false" aria-label="{p["name"]} zu Meine Lieblinge hinzufügen"><i class="bi bi-heart" aria-hidden="true"></i></button>
    <div class="p-add-wrap">{add}</div></div>
  <div class="p-body">
    <span class="p-brand">{p["brand"]}</span>
    <h3 class="p-title ai-clamp-2"><a href="product.html?id={p["id"]}">{p["name"]}</a></h3>
    {rating_row(p)}<div class="p-priceline"><div class="p-price ai-price">{eur(p["price"])}</div><span class="p-ship ab-b-only"><i class="bi bi-truck" aria-hidden="true"></i> <span class="visually-hidden">Standardversand </span>frei ab {BRAND["free_ship"]} €</span></div>
    <div class="p-base">{base(p)} · inkl. MwSt.</div>
    <div>{stock_html(p)}</div>
  </div>
</article>'''

def colcard(p, hidden=False):
    return f'<div class="col"{" hidden" if hidden else ""}>' + card(p) + '</div>'

def cards(sel):
    if sel == "all": ps = PRODUCTS
    elif sel == "bestseller": ps = [p for p in PRODUCTS if p["id"] in ("bacalhau-graudo","azeite-alentejo","pasteis-de-nata","chourico-carne","alentejo-tinto","jamon-iberico-bellota","ginja-licor")]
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
     extra_head='<link rel="preload" as="image" href="assets/img/slider/slide-1-640.webp" imagesrcset="assets/img/slider/slide-1-320.webp 320w, assets/img/slider/slide-1-480.webp 480w, assets/img/slider/slide-1-640.webp 640w, assets/img/slider/slide-1-1280.webp 1280w" imagesizes="(min-width: 576px) 540px, 100vw" fetchpriority="high">')
meta("shop.html", "Feinkost, Wein & Bacalhau aus Portugal & Spanien" + SUF, "Wein, Bacalhau, Olivenöl, Käse und Wurst aus Portugal & Spanien – filtern nach Region, Preis und Allergenen. Versand ab Essen, frei ab 69 €.")
meta("product.html", "Bacalhau Graúdo, Stockfisch getrocknet, 1 kg" + SUF, "Bacalhau Graúdo (Gadus morhua) aus Portugal, traditionell gesalzen und getrocknet. 24,90 € pro kg. Versand ab Essen oder Abholung.", "has-sticky-buy")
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
    pid = PRODUCTS[0]; b = BRAND["base_url"]; m = PAGES[f]
    crumbs = lambda items: {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":i+1,"name":n,"item":abs_(u)} for i,(n,u) in enumerate(items)]}
    page = lambda t: {"@context":"https://schema.org","@type":t,"@id":abs_(f)+"#webpage","url":abs_(f),"name":m["title"],"description":m["description"],"inLanguage":"de-DE","isPartOf":{"@id":b+"/#website"},"about":{"@id":b+"/#store"}}
    out = []
    if f == "index.html": out.append(page("WebPage"))
    if f == "shop.html":
        out.append(crumbs([("Start","index.html"),("Shop","shop.html")])); out.append(page("CollectionPage"))
        out.append({"@context":"https://schema.org","@type":"ItemList","name":"Produkte bei Alma Ibérica","itemListElement":[{"@type":"ListItem","position":i+1,"name":p["name"],"url":abs_("product.html") if i == 0 else abs_("shop.html")} for i,p in enumerate(PRODUCTS[:12])]})
    if f == "gifts.html": out.append(crumbs([("Start","index.html"),("Geschenkkörbe","gifts.html")]))
    if f == "gutschein.html": out.append(crumbs([("Start","index.html"),("Geschenke","gifts.html"),("Wertgutschein","gutschein.html")]))
    if f == "contact.html": out.append(crumbs([("Start","index.html"),("Kontakt","contact.html")])); out.append(page("ContactPage"))
    if f == "shipping.html": out.append(crumbs([("Start","index.html"),("Versand","shipping.html")]))
    if f == "product.html":
        out.append(crumbs([("Start","index.html"),("Fisch","shop.html?kat=bacalhau"),(pid["name"],"product.html")]))
        ship = {"@type":"OfferShippingDetails","shippingRate":{"@type":"MonetaryAmount","value":BRAND["ship_cost"],"currency":"EUR"},"shippingDestination":{"@type":"DefinedRegion","addressCountry":"DE"},
                "deliveryTime":{"@type":"ShippingDeliveryTime","handlingTime":{"@type":"QuantitativeValue","minValue":0,"maxValue":1,"unitCode":"DAY"},"transitTime":{"@type":"QuantitativeValue","minValue":2,"maxValue":4,"unitCode":"DAY"}}}
        ret = {"@type":"MerchantReturnPolicy","applicableCountry":"DE","returnPolicyCategory":"https://schema.org/MerchantReturnFiniteReturnWindow","merchantReturnDays":14,"returnMethod":"https://schema.org/ReturnByMail"}
        out.append({"@context":"https://schema.org","@type":"Product","@id":abs_("product.html")+"#product","name":pid["name"],"sku":pid["id"],"image":[f"{b}/assets/img/{pid['img']}.webp"],"description":pid["desc"],
            "brand":{"@type":"Brand","name":pid["brand"]},"category":"Fisch","countryOfOrigin":{"@type":"Country","name":pid["origin"]},
            **({"aggregateRating":{"@type":"AggregateRating","ratingValue":str(pid["rating"]),"reviewCount":str(pid["count"])}} if SHOW_RATINGS else {}),
            "offers":{"@type":"Offer","priceCurrency":"EUR","price":f"{pid['price']:.2f}","availability":"https://schema.org/InStock" if pid["stock"] > 0 else "https://schema.org/OutOfStock",
                "itemCondition":"https://schema.org/NewCondition","url":abs_("product.html"),"seller":{"@id":b+"/#store"},"shippingDetails":ship,"hasMerchantReturnPolicy":ret}})
    if f == "faq.html":
        out.append(crumbs([("Start","index.html"),("FAQ","faq.html")]))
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

# Chatbot Galo (implementierungsplan-chatbot.md): Widget, CSS und JS nur auf diesen Seiten.
# Neue Seite mit Chat: hier eintragen (und die Datenschutzseite, Abschnitt #chatbot, bleibt gültig).
GALO_PAGES = {"index.html", "shop.html", "product.html"}

def render(f, body):
    m = PAGES[f]
    part = lambda n: open(P("src","partials",n+".html"), encoding="utf-8").read()
    galo = f in GALO_PAGES
    vars_ = dict(BRAND)
    vars_.update(title=m["title"], description=m["description"], canonical=abs_(f), page=f.replace(".html",""), robots=m["robots"],
                 body_class=(m["body_class"] + " has-galo").strip() if galo else m["body_class"],
                 extra_head=m["extra_head"] + ('<link rel="stylesheet" href="assets/css/galo.css">' if galo else ""),
                 galo_widget=part("galo") if galo else "",
                 galo_script='<script src="assets/js/galo.js" defer></script>' if galo else "",
                 pdp_rating=pdp_rating(PRODUCTS[0]))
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
{rows}</tbody></table></div>
<section class="alert alert-success mt-4" aria-labelledby="thanks-title"><h2 class="h3" id="thanks-title"><i class="bi bi-heart-fill" aria-hidden="true"></i> Ein riesengroßes Dankeschön!</h2>
<p class="mb-2">Die Bilder in unserem Slider stammen von leidenschaftlichen Fotografinnen und Fotografen, die ihre Arbeit kostenlos auf Pexels teilen. Ohne ihren Blick für Licht, Farben und Momente wäre unsere Startseite nur halb so schön. Vielen, vielen Dank an {thanks}!</p>
<p class="mb-0">Schaut gern auf ihren Profilen vorbei und lasst dort ein Dankeschön da.</p></section>
<p class="small mt-3">Angaben in [eckigen Klammern] sind noch zu ergänzen. Alle Produktdaten dieses Prototyps sind erfundene Demo-Daten.</p>'''

def static_body(f):
    title, short = STATIC[f]
    bc = f'<nav aria-label="Brotkrümelnavigation" class="mb-3"><ol class="breadcrumb mb-0"><li class="breadcrumb-item"><a href="index.html">Start</a></li><li class="breadcrumb-item active" aria-current="page">{short}</li></ol></nav>'
    notes = {
     "terms.html": "[PLATZHALTER – AGB hier einfügen: Vertragspartner, Vertragsschluss, Preise & Zahlung, Lieferung, Eigentumsvorbehalt, Gewährleistung, Streitbeilegung (OS/VSBG). Vom Anwalt oder Rechtstexter-Dienst erstellen lassen.]",
     "privacy.html": "[PLATZHALTER – Datenschutzerklärung (DSGVO/TDDDG): Verantwortlicher, Zwecke & Rechtsgrundlagen, Cookies, Zahlungsdienstleister, Hosting, CDN, Betroffenenrechte.]",
     "withdrawal.html": "[PLATZHALTER – Widerrufsbelehrung inkl. Muster-Widerrufsformular vom Rechtstexter (Stand § 356a BGB, muss auf die Widerrufsfunktion unten hinweisen). Hinweis: Das Widerrufsrecht gilt nicht für schnell verderbliche Ware (§ 312g Abs. 2 BGB); welche Produkte das sind, klärt die Rechtsberatung, keine pauschale Klausel.]",
     "imprint.html": "[PLATZHALTER – Impressum nach § 5 DDG: Firmenname, Rechtsform, Anschrift, Vertretungsberechtigte, Kontakt, Handelsregister, USt-IdNr., ggf. Lebensmittelkontrolle.]",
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
        inner = f'''<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {notes[f]}</p>
<h2 class="h4 mt-4" id="ai-images">KI-generierte Bilder</h2>
<p>Ein Teil der Bilder auf dieser Website (Produkt-, Teaser- und Hintergrundbilder sowie die Zeichnung des Chat-Maskottchens Galo) wurde mit Hilfe von künstlicher Intelligenz (KI) erzeugt. Diese Bilder zeigen keine echten Aufnahmen und können vom tatsächlichen Produkt abweichen. Maßgeblich sind die Produktangaben im Text und die Angaben auf der Verpackung.</p>'''
    elif f == "privacy.html":
        # Der Rest bleibt Platzhalter; der Abschnitt "Statistik" muss zur Technik passen (implementierungsplan.md,
        # assets/js/track.js, supabase/schema.sql). Banner, Datenschutzseite und Technik müssen dasselbe sagen.
        inner = '''
<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> Kurzfassung für diesen Demo-Shop (Stand 09.12.2026), keine Rechtsberatung. Bitte nur erfundene Angaben eingeben. Angaben in [eckigen Klammern] sind zu ergänzen.</p>
<div class="row g-4">
<div class="col-lg-7 legal-text">
<section class="mt-4"><h2 class="h4">Verantwortlicher</h2>
<p>[PLATZHALTER – Name, Anschrift und E-Mail des Verantwortlichen]</p></section>
<section class="mt-4"><h2 class="h4">Browser-Speicher</h2>
<p>Warenkorb, Meine Lieblinge und Ihre Datenschutz-Wahl werden nur in Ihrem Browser gespeichert und nicht übertragen. Diese Seite lädt keine Schriften oder Bilder von fremden Servern.</p>
<p>Nutzen Sie den Chat mit Galo, kommen Ihre Chat-Wahl (der Haken zum Speichern, ohne Kennung) und der Verlauf des Gesprächs hinzu. Die Wahl bleibt in Ihrem Browser, der Verlauf liegt nur im Speicher dieses Tabs und ist weg, sobald Sie ihn schließen. Was der Chat überträgt, steht im Abschnitt <a href="#chatbot">Chatbot Galo</a>.</p></section>
<section class="mt-4"><h2 class="h4">Konto und Bestellung</h2>
<p>Bei einem Konto oder einer Bestellung speichern wir Name, E-Mail-Adresse, Anschrift und die bestellten Artikel in unserer Datenbank bei Supabase (EU, Frankfurt) [PLATZHALTER – Vertrag zur Auftragsverarbeitung prüfen]. Bestelldaten (Name, E-Mail-Adresse, Anschrift, Artikel, Beträge) müssen wir nach Handels- und Steuerrecht für eine gesetzliche Frist aufbewahren (Art. 6 Abs. 1 lit. c DSGVO) und löschen sie danach [PLATZHALTER – Aufbewahrungsfrist mit der Steuerberatung festlegen]. Das gilt auch für Gastbestellungen. Ein Konto bleibt bestehen, bis Sie die Löschung verlangen [PLATZHALTER – Ablauf der Löschung und Frist festlegen].</p></section>
<section class="mt-4"><h2 class="h4" id="kontaktformular-daten">Kontaktformular</h2>
<p>Wenn Sie uns über das Kontaktformular schreiben, übertragen wir Name, E-Mail-Adresse und Nachricht an unsere Funktion bei Supabase (EU, Frankfurt), die daraus eine E-Mail an unser Postfach erstellt. Den E-Mail-Versand übernimmt der Dienst Resend (Resend, Inc., USA; Auftragsverarbeiter) [PLATZHALTER – Vertrag zur Auftragsverarbeitung, Standardvertragsklauseln und Serverstandort prüfen]. Zusätzlich speichern wir Name, E-Mail-Adresse und Nachricht in unserer Datenbank bei Supabase (EU, Frankfurt), damit keine Anfrage verloren geht; die Datenbank löscht sie automatisch nach 90 Tagen [PLATZHALTER – Aufbewahrungsfrist festlegen und prüfen]. Auf Wunsch löschen wir Ihre Anfrage vorher. Zur Beantwortung kann ein Mitarbeiter mit Admin-Rechten sich einen Antwortentwurf von einem KI-Dienst (Claude, Anthropic, USA) vorschlagen lassen; dabei wird nur Ihre Nachricht übertragen, nicht Ihr Name, Ihre E-Mail-Adresse, Telefonnummer, Bestellnummer und Ähnliches (steht der Name im Nachrichtentext, kann er trotz automatischer Filterung mit übertragen werden) [PLATZHALTER – Vertrag zur Auftragsverarbeitung und Übermittlung in die USA prüfen]. Der Entwurf wird nicht gespeichert, ein Mensch liest und ändert ihn, bevor er antwortet; eine automatische Antwort gibt es nicht. Auch im E-Mail-Postfach wird die Nachricht gelöscht, sobald die Anfrage erledigt ist [PLATZHALTER – Aufbewahrungsfrist festlegen]. Rechtsgrundlage ist unser berechtigtes Interesse an der Beantwortung Ihrer Anfrage (Art. 6 Abs. 1 lit. f DSGVO), bei Fragen zu einem Vertrag die Vertragsanbahnung (lit. b). Zum Schutz vor Missbrauch prüft die Funktion kurzzeitig die Absenderadresse Ihres Geräts (IP-Adresse) im Arbeitsspeicher, ohne sie zu speichern.</p></section>
<section class="mt-4"><h2 class="h4" id="widerruf">Widerruf</h2>
<p>Wenn Sie über die Widerrufsfunktion („Vertrag widerrufen“) einen Vertrag widerrufen, übertragen wir Ihren Namen, die Bestellnummer, die E-Mail-Adresse der Bestellung und, bei einem Teilwiderruf, die genannten Artikel an unsere Funktion bei Supabase (EU, Frankfurt) [PLATZHALTER – Vertrag zur Auftragsverarbeitung prüfen]. Sie speichert den Widerruf mit dem Zeitpunkt des Eingangs als Nachweis in unserer Datenbank. Danach senden wir über den Dienst Resend (Resend, Inc., USA; Auftragsverarbeiter) [PLATZHALTER – Vertrag zur Auftragsverarbeitung, Standardvertragsklauseln und Serverstandort prüfen] eine Eingangsbestätigung mit Datum und Uhrzeit an die E-Mail-Adresse Ihrer Bestellung und eine Nachricht an unser Postfach. Einen Grund für den Widerruf fragen wir nicht ab. Rechtsgrundlage ist die Abwicklung des Vertrags und unsere rechtliche Pflicht zur Widerrufsfunktion (Art. 6 Abs. 1 lit. b und c DSGVO, § 356a BGB). Wir bewahren den Widerruf wie die Bestelldaten für die gesetzliche Frist auf [PLATZHALTER – Aufbewahrungsfrist festlegen]. Zum Schutz vor Missbrauch prüft die Funktion kurzzeitig die Absenderadresse Ihres Geräts (IP-Adresse) im Arbeitsspeicher, ohne sie zu speichern.</p></section>
<section class="mt-4"><h2 class="h4" id="zahlung">Zahlung (Stripe)</h2>
<p>Bezahlt wird auf der Bezahlseite von Stripe (Stripe Payments Europe, Ltd., Irland; Auftragsverarbeiter) mit Kreditkarte (Visa, Mastercard), Google Pay oder PayPal. Dorthin leiten wir Sie weiter, sobald Sie „Zahlungspflichtig bestellen“ wählen. Ihre Kartendaten oder PayPal-Zugangsdaten sehen und speichern wir nie. Stripe teilen wir Bestellsumme, Artikelnamen (bei Wertgutscheinen mit dem Namen der beschenkten Person), unsere Bestellnummer und Ihre E-Mail-Adresse mit; von Stripe erhalten wir nur Zahlstatus, Zahlart und Zeitpunkt. Rechtsgrundlage ist die Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO). Stripe kann Daten auch in Drittländern verarbeiten [PLATZHALTER – Datenschutzhinweise von Stripe, Vertrag zur Auftragsverarbeitung und Garantien prüfen]. Dieser Demo-Shop läuft im Testmodus: Es wird kein echtes Geld abgebucht.</p></section>
<section class="mt-4"><h2 class="h4" id="chatbot">Chatbot Galo (KI-Assistent)</h2>
<p>Auf der Startseite, im Shop und auf der Produktseite können Sie dem Maskottchen Galo Fragen stellen, zum Beispiel zu Produkten, zum Versand oder zu Galo selbst. Galo ist ein KI-Assistent und keine Person; er antwortet nur auf Grundlage unseres Shop-Wissens und kann sich irren. Bevor Sie die erste Frage stellen, weist der Chat Sie auf die folgenden Punkte hin.</p>
<p><strong>Was übertragen wird:</strong> Sobald Sie eine Frage absenden, gehen der Text Ihrer Frage und der bisherige Verlauf dieses Gesprächs (höchstens die letzten 8 Nachrichten) an unsere Funktion bei Supabase (EU, Frankfurt). <strong>Dort entfernt ein Programm aus Ihrem Text automatisch E-Mail-Adressen, Telefonnummern, IBAN, Internetadressen, Straßen mit Hausnummer, Bestellnummern und Namen nach „ich heiße …“, bevor etwas weitergegeben wird.</strong> Dieser Filter ist nicht perfekt. Den bereinigten Text leitet die Funktion zusammen mit unserem Shop-Wissen (Produktliste, Versandangaben) an die KI Claude von Anthropic weiter (Anthropic Ireland, Limited bzw. Anthropic PBC, USA; Auftragsverarbeitung) und gibt die Antwort an Sie zurück. Ihre IP-Adresse und eine Kennung Ihres Geräts geben wir nicht an Anthropic weiter. Zum Schutz vor Missbrauch prüft die Funktion kurzzeitig die Absenderadresse Ihres Geräts im Arbeitsspeicher, ohne sie zu speichern. <strong>Bitte schreiben Sie keine Namen, E-Mail-Adressen, Telefonnummern, Anschriften oder Bestellnummern in den Chat.</strong> Nach Angabe von Anthropic ist ein Datenverarbeitungszusatz (DPA) mit Standardvertragsklauseln Bestandteil seiner Geschäftsbedingungen, Eingaben und Ausgaben der API werden dort in der Regel nach 30 Tagen gelöscht und nicht zum Training der Modelle verwendet. [PLATZHALTER – Vertrag zur Auftragsverarbeitung, Übermittlung in die USA, Rechtsgrundlage und die Angaben von Anthropic (Stand 2026) vor dem Livegang prüfen]</p>
<p><strong>Speichern nur mit Ihrem Haken:</strong> Ihre Fragen werden nicht gespeichert, solange Sie nicht im Chat den Haken „Meine Fragen ohne Namen 30 Tage speichern, damit Galo besser wird“ setzen (er ist anfangs aus). Die gespeicherten Fragen sind nicht mit Ihrem Namen verknüpft, tragen aber eine zufällige Chat-Nummer; sie sind damit pseudonymisiert, nicht anonym. Mit Haken speichern wir Ihre Frage und Galos Antwort in unserer Datenbank, damit wir erkennen, was Galo noch nicht weiß, und sein Wissen verbessern können. Gespeichert werden nur der Zeitpunkt, Frage und Antwort, die Sprache, das Thema, eine zufällige Chat-Nummer, ein Vermerk, ob etwas entfernt wurde, ein Vermerk, ob die Frage wie ein Versuch aussah, Galo auszutricksen, sowie das verwendete KI-Modell und die Zahl der dabei verbrauchten Token (Recheneinheiten der KI, für die Kosten). <strong>Nie gespeichert werden IP-Adresse, Name, E-Mail-Adresse, Konto, besuchte Seite oder Zahlungsdaten.</strong> Vorher entfernt ein Programm aus Ihrem Text E-Mail-Adressen, Telefonnummern, IBAN, Internetadressen, Straßen mit Hausnummer, Bestellnummern und Namen nach „ich heiße …“. Dieser Filter ist nicht perfekt; deshalb bitten wir, keine persönlichen Daten zu schreiben.</p>
<p><strong>Dauer und Zugriff:</strong> Gespeicherte Fragen werden nach 30 Tagen automatisch gelöscht, sehen kann sie nur der Betreiber dieses Shops im geschützten Verwaltungsbereich (Zugriff nur mit Anmeldung und nur für Administratoren). Die Chat-Nummer merkt sich nur Ihr Browser-Tab, sie wird Ihnen nicht angezeigt. Ohne sie können wir Ihre Fragen nicht Ihnen zuordnen und deshalb auf Anfrage nicht einzeln heraussuchen und löschen; spätestens nach 30 Tagen verschwinden sie von selbst. Entfernen Sie den Haken wieder (im Chat unter „Datenschutz &amp; Speichern“), werden ab dann keine weiteren Fragen gespeichert; dort können Sie auch den Verlauf in Ihrem Tab löschen. Unabhängig vom Haken zählen wir ohne jeden Inhalt, wie viele Fragen pro Tag gestellt werden und wie viele Token die KI dafür verbraucht hat, um die Kosten zu begrenzen und zu überwachen; diese Tageszahlen löschen wir ebenfalls nach 30 Tagen.</p>
<p><strong>Ihr Kundenstatus im Chat (ohne KI):</strong> Sind Sie angemeldet und fragen im Chat nach Ihrem Kundenstatus (zum Beispiel „Was fehlt mir bis Premium?“), fragt Ihr Browser mit Ihrer Anmeldung Ihren <em>eigenen</em> Stand direkt bei unserer Datenbank bei Supabase (EU, Frankfurt) ab: Status, Rabattstufe sowie Zahl und Warenwert Ihrer gezählten Bestellungen. Der Chat zeigt ihn nur auf Ihrem Bildschirm an. <strong>Diese Angaben gehen nicht an unsere Chat-Funktion und nicht an Anthropic</strong>, werden nicht im Verlauf des Chats gespeichert (auch nicht in Ihrem Tab) und kommen nie in die gespeicherten Fragen, auch nicht mit Haken. Eine Frage, die der Chat so erkennt, wird ebenfalls nicht an die KI geschickt. Erkennt er sie nicht (oder sind Sie nicht angemeldet), geht sie wie jede andere Frage an die KI; Galo kennt Ihren Stand dann nicht und erklärt nur die allgemeinen Regeln.</p>
<p>Rechtsgrundlage: [PLATZHALTER – Rechtsgrundlagen für die Beantwortung Ihrer Frage und für das Speichern mit Ihrem Haken festlegen (Art. 6 DSGVO)]. Der Chat erzeugt keine Ereignisse in der Statistik.</p></section>
<section class="mt-4"><h2 class="h4">Ihre Rechte</h2>
<p>Auskunft, Berichtigung, Löschung, Einschränkung, Übertragbarkeit, Widerruf und Beschwerde bei einer Aufsichtsbehörde (Art. 15–21, 77 DSGVO) [PLATZHALTER – zuständige Aufsichtsbehörde].</p>
</section>
</div>
<div class="col-lg-5">
<section class="ai-tint p-4 rounded-3 mt-4"><h2 class="h4" id="statistik">Statistik (nur mit Ihrer Einwilligung)</h2>
<p>Nur wenn Sie im Banner „Annehmen“ wählen, zählen wir, welche Seiten und Produkte aufgerufen und in den Warenkorb gelegt werden. <strong>Gespeichert werden nur Ereignis, Seitenpfad, Produkt, Zeitpunkt und eine zufällige Sitzungsnummer – nie Name, E-Mail, IP-Adresse, Suchbegriff oder Zahlungsdaten.</strong> Die Daten liegen in unserer Datenbank bei Supabase (EU, Frankfurt), nur wir sehen sie (einsehbar nur für den Administrator), und nach 30 Tagen werden sie gelöscht. Keine Weitergabe an Dritte. Der Warenkorb und alle anderen Funktionen des Shops funktionieren in jedem Fall, auch wenn Sie ablehnen.</p>
<p><strong>A/B-Tests:</strong> Mit Ihrer Einwilligung testen wir zeitweise zwei Fassungen einer Stelle im Shop (zum Beispiel einen Hinweis unter dem Preis). Ihr Browser würfelt dafür einmal „A“ oder „B“ und merkt es sich nur im Speicher dieses Tabs (<code>sessionStorage</code>); mit dem Schließen des Tabs, mit „Ablehnen“ und beim Widerruf wird es gelöscht. Zu jedem gezählten Ereignis speichern wir zusätzlich die Testnummer und „A“ oder „B“, sonst nichts. Ohne Einwilligung sehen Sie immer Fassung A.</p>
<p>Rechtsgrundlage ist Ihre Einwilligung (§ 25 TDDDG, Art. 6 Abs. 1 lit. a DSGVO). Ablehnen hat keine Nachteile.</p></section>
</div>
</div>
<div class="legal-text mt-4">
<p class="mb-2"><button type="button" class="btn btn-primary" data-cookie-settings><i class="bi bi-sliders" aria-hidden="true"></i> Datenschutz-Einstellungen öffnen</button></p>
<p class="small text-muted">Hier können Sie Ihre Entscheidung zur Statistik jederzeit ansehen und ändern.</p>
</div>
'''
    elif f == "credits.html":
        inner = credits_body()
    else:
        inner = f'<p class="alert alert-info"><i class="bi bi-info-circle" aria-hidden="true"></i> {notes.get(f, "[PLATZHALTER]")}</p>'
    return f'<main id="main"><div class="container ai-section">{bc}<h1 class="mb-4">{title}</h1><div class="ai-wide">{inner}</div></div></main>'

def write_seo_files():
    """robots.txt, sitemap.xml und llms.txt (für Suchmaschinen und KI-Assistenten)."""
    import datetime
    b = BRAND["base_url"]; today = datetime.date.today().isoformat()
    pages = [f for f in PAGES if PAGES[f]["robots"] != NOINDEX]
    prio = {"index.html": "1.0", "shop.html": "0.9", "product.html": "0.8", "gifts.html": "0.7", "gutschein.html": "0.6", "faq.html": "0.6", "contact.html": "0.6", "shipping.html": "0.6"}
    urls = "".join(f"  <url><loc>{b}/{'' if f == 'index.html' else f}</loc><lastmod>{today}</lastmod><priority>{prio.get(f, '0.3')}</priority></url>\n" for f in pages)
    open(P("sitemap.xml"), "w", encoding="utf-8").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '</urlset>\n')
    ai_bots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"]
    robots = "# Automatisch erzeugt von build.py\nUser-agent: *\nAllow: /\nDisallow: /cart.html\nDisallow: /checkout.html\nDisallow: /account.html\nDisallow: /search.html\n\n"
    robots += "# KI-Crawler ausdrücklich erlaubt (GEO) – bei Bedarf auf 'Disallow: /' ändern\n" + "".join(f"User-agent: {a}\nAllow: /\n\n" for a in ai_bots)
    robots += f"Sitemap: {b}/sitemap.xml\n"
    open(P("robots.txt"), "w", encoding="utf-8").write(robots)
    c = lambda k: BRAND[k].replace(".", ",")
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

if __name__ == "__main__":
    # products.js (gemeinsame Datenquelle für Suche, Quick-View, Warenkorb)
    data = [dict(id=p["id"], name=p["name"], brand=p["brand"], cat=p["cat"], price=p["price"], base=base(p), img=p["img"], desc=p["desc"], cool=p["cool"], stock=p["stock"], ai=p["img"] in AI_IMGS) for p in PRODUCTS]
    cfg = dict(cats=CATS, regions=REGIONS)
    open(P("assets","js","products.js"), "w", encoding="utf-8").write("/* AUTOMATISCH ERZEUGT von build.py – nicht von Hand ändern. Im echten Shop: API/JSON des Shopsystems. */\nwindow.AI_PRODUCTS = " + json.dumps(data, ensure_ascii=False) + ";\nwindow.AI_CATS = " + json.dumps(CATS, ensure_ascii=False) + ";\nwindow.AI_IMAGES = " + json.dumps(product_images(), ensure_ascii=False) + ";\n")
    n = 0
    for f in PAGES:
        src = P("src","pages",f)
        body = open(src, encoding="utf-8").read() if os.path.exists(src) else (static_body(f) if f in STATIC else None)
        if body is None: print("FEHLT:", src); continue
        render(f, body); n += 1
    print(n, "Seiten erzeugt")
    write_seo_files()
    check_image_credits()
