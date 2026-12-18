-- =====================================================================
-- Alma Ibérica Online Shop - Startdaten (Demo, alles erfunden)
-- Voraussetzung: schema.sql ist vorher gelaufen.
-- Darf mehrfach laufen: Es werden nur fehlende Zeilen angelegt, vorhandene
-- bleiben unverändert (Änderungen des Admins gehen nicht verloren).
-- Quelle der Produktwerte: PRODUCTS in build.py; Geschenkkörbe: gifts.html.
-- Keine Passwörter, keine echten Personendaten.
-- =====================================================================

begin;

insert into public.categories (id, name, sort_order) values
  ('wein', 'Wein', 10),
  ('bacalhau', 'Fisch', 20),
  ('oel', 'Olivenöl', 30),
  ('brot', 'Brot & Gebäck', 40),
  ('schinken', 'Schinken & Wurst', 50),
  ('kaese', 'Käse', 60),
  ('konserven', 'Konserven', 70),
  ('kaffee', 'Kaffee', 80),
  ('spirituosen', 'Spirituosen', 90),
  ('suess', 'Süßes & Gebäck', 100),
  ('geschenke', 'Geschenkkörbe', 110)
on conflict (id) do nothing;

insert into public.regions (id, name, country) values
  ('alentejo', 'Alentejo', 'Portugal'),
  ('douro', 'Douro', 'Portugal'),
  ('minho', 'Minho', 'Portugal'),
  ('setubal', 'Setúbal', 'Portugal'),
  ('rioja', 'Rioja', 'Spanien'),
  ('andalusien', 'Andalusien', 'Spanien'),
  ('katalonien', 'Katalonien', 'Spanien'),
  ('kastilien', 'Kastilien-La Mancha', 'Spanien'),
  ('azoren', 'Azoren', 'Portugal'),
  ('lisboa', 'Lisboa', 'Portugal'),
  ('porto', 'Porto', 'Portugal')
on conflict (id) do nothing;

insert into public.discounts (name, percent) values
  ('Rabatt 5 %', 5),
  ('Rabatt 10 %', 10),
  ('Rabatt 15 %', 15)
on conflict do nothing;

insert into public.products (id, name, brand, is_bundle, active, category_id, region_id, price_cents, amount, unit, stock, reorder_level, cool, description, allergens, bio, trad, badges, rating, rating_count) values
  ('bacalhau-graudo', 'Bacalhau Graúdo, Stockfisch getrocknet', 'Casa do Mar', false, true, 'bacalhau', 'minho', 2490, 1000, 'kg', 14, 5, false, 'Handverlesener Gadus morhua, nach traditioneller Art gesalzen und luftgetrocknet. Vor der Zubereitung 36–48 Std. wässern.', 'Fisch (Dorsch)', false, true, array['import']::text[], 4.8, 212),
  ('azeite-alentejo', 'Azeite Virgem Extra, Alentejo 0,5 l', 'Herdade Aurora', false, true, 'oel', 'alentejo', 1190, 500, 'l', 40, 5, false, 'Fruchtiges, leicht pfeffriges Olivenöl aus Cobrançosa- und Picual-Oliven, kalt extrahiert.', 'keine', true, true, array['bestseller']::text[], 4.9, 167),
  ('pasteis-de-nata', 'Pastéis de Nata, tiefgekühlt, 6 Stück', 'Doçaria Lusa', false, true, 'brot', 'minho', 690, 360, 'kg', 3, 5, true, 'Blätterteig-Törtchen mit Vanillecreme – 12 Min. aufbacken, bis die Oberseite karamellisiert.', 'Weizen, Milch, Eier, Gluten', false, true, array['bestseller']::text[], 4.9, 341),
  ('alentejo-tinto', 'Alentejo DOC Tinto 2021, 0,75 l', 'Herdade Aurora', false, true, 'wein', 'alentejo', 1290, 750, 'l', 26, 5, false, 'Samtiger Rotwein aus Aragonez und Trincadeira mit reifen roten Früchten und weichen Tanninen.', 'Sulfite', false, false, array['new']::text[], 4.7, 104),
  ('rioja-reserva', 'Rioja Reserva 2018, 0,75 l', 'Bodega Vega Alta', false, true, 'wein', 'rioja', 1650, 750, 'l', 18, 5, false, 'Tempranillo-Cuvée, 24 Monate im Eichenfass gereift – Vanille, Leder und rote Frucht.', 'Sulfite', false, false, '{}', 4.6, 76),
  ('porto-tawny-10', 'Vinho do Porto Tawny 10 Anos, 0,75 l', 'Quinta da Serra', false, true, 'wein', 'douro', 2190, 750, 'l', 9, 5, false, 'Nussig-karamelliger Tawny im Fass gereift – ideal zu Käse und Schokolade.', 'Sulfite', false, true, array['import']::text[], 4.8, 121),
  ('jamon-iberico-bellota', 'Jamón Ibérico de Bellota, handgeschnitten, 100 g', 'Dehesa Real', false, true, 'schinken', 'andalusien', 1290, 100, 'kg', 22, 5, true, 'Eichel-gemästeter Ibérico-Schinken, 36 Monate gereift, hauchdünn aufgeschnitten und vakuumiert.', 'keine', false, true, '{}', 4.9, 88),
  ('manchego-curado', 'Queso Manchego Curado D.O.P., 250 g', 'Finca Llanura', false, true, 'kaese', 'kastilien', 890, 250, 'kg', 31, 5, true, 'Schafskäse aus Rohmilch, 6 Monate gereift, kräftig-nussig im Geschmack.', 'Milch', false, true, '{}', 4.7, 134),
  ('chourico-carne', 'Chouriço de Carne, geräuchert, 250 g', 'Casa do Monte', false, true, 'schinken', 'alentejo', 590, 250, 'kg', 45, 5, false, 'Paprikawurst nach Hausrezept, über Eichenholz geräuchert – perfekt für Feijoada und Grill.', 'keine', false, true, '{}', 4.6, 159),
  ('sardinhas-azeite', 'Sardinhas em Azeite, 120 g', 'Conservas Atlântico', false, true, 'konserven', 'minho', 390, 120, 'kg', 120, 5, false, 'Sardinen von der Atlantikküste, von Hand verpackt und in Olivenöl eingelegt.', 'Fisch', false, true, array['import']::text[], 4.8, 203),
  ('cafe-torrado', 'Café Torrado em Grão, 500 g', 'Torra Lusa', false, true, 'kaffee', 'alentejo', 990, 500, 'kg', 0, 5, false, 'Mittelkräftige Röstung nach portugiesischer Art, mit Schokoladennote und wenig Säure.', 'keine', false, true, '{}', 4.5, 64),
  ('ginja-licor', 'Ginja Likör mit Sauerkirschen, 0,7 l', 'Casa Óbidos', false, true, 'spirituosen', 'alentejo', 1390, 700, 'l', 16, 5, false, 'Sauerkirschlikör nach klassischem Rezept – traditionell im Schokoladenbecher serviert.', 'keine', false, true, '{}', 4.7, 57),
  ('moscatel-setubal', 'Moscatel de Setúbal, Süßwein, 0,75 l', 'Adega da Arrábida', false, true, 'wein', 'setubal', 1490, 750, 'l', 21, 5, false, 'Goldgelber, aromatischer Süßwein von der Halbinsel Setúbal mit Noten von Orangenblüte, Honig und getrockneten Aprikosen – schön zu Käse, Mandelgebäck und Desserts.', 'Sulfite', false, true, array['import']::text[], 4.7, 42),
  ('vinho-verde-doc', 'Vinho Verde DOC Branco, 0,75 l', 'Quinta do Lima', false, true, 'wein', 'minho', 890, 750, 'l', 38, 5, false, 'Leichter, spritziger Weißwein aus dem Minho mit Zitrus- und Apfelnoten – ideal zu Fisch und Meeresfrüchten.', 'Sulfite', false, false, '{}', 4.6, 91),
  ('queijo-de-cabra', 'Queijo de Cabra, Ziegenkäse, 250 g', 'Serra Verde', false, true, 'kaese', 'alentejo', 750, 250, 'kg', 12, 5, true, 'Cremig-milder Ziegenkäse mit feiner Säure, nach traditionellem Rezept gereift.', 'Milch', false, true, '{}', 4.7, 63),
  ('queijo-da-ilha', 'Queijo da Ilha, Schnittkäse, 300 g', 'Ilha Azul', false, true, 'kaese', 'azoren', 990, 300, 'kg', 15, 5, true, 'Würziger Kuhmilchkäse von den Azoren mit kräftigem Aroma und goldgelber Rinde.', 'Milch', false, true, array['import']::text[], 4.8, 72),
  ('farinheira', 'Farinheira, portugiesische Mehlwurst, 200 g', 'Casa do Monte', false, true, 'schinken', 'alentejo', 490, 200, 'kg', 33, 5, false, 'Geräucherte Wurst aus Weizenmehl und Schweinefett, gewürzt mit Paprika – klassisch gebraten oder im Eintopf.', 'Weizen, Gluten', false, true, '{}', 4.5, 48),
  ('mel-de-portugal', 'Mel de Portugal, Blütenhonig, 500 g', 'Apiário Serra', false, true, 'suess', 'alentejo', 890, 500, 'kg', 52, 5, false, 'Milder Blütenhonig aus portugiesischer Imkerei mit Lavendelnote.', 'keine', false, true, '{}', 4.9, 86),
  ('korb-sabor-de-portugal', 'Korb „Sabor de Portugal“', 'Alma Ibérica', true, true, 'geschenke', null, 3990, null, null, null, 5, false, 'Portwein, Chouriço, Sardinen', 'siehe Inhalt', false, false, '{}', null, 0),
  ('korb-natal-iberico', 'Korb „Natal Ibérico“', 'Alma Ibérica', true, true, 'geschenke', null, 5990, null, null, null, 5, false, 'Portwein, Manchego, Jamón, Süßwaren', 'siehe Inhalt', false, false, '{}', null, 0),
  ('firmengeschenk-premium', 'Firmengeschenk Premium', 'Alma Ibérica', true, true, 'geschenke', null, 7900, null, null, null, 5, false, 'Rioja Reserva, Olivenöl, Sardinen, Chouriço – ab 10 Stück Staffelpreis', 'siehe Inhalt', false, false, '{}', null, 0)
on conflict (id) do nothing;

-- Wertgutschein (Festbetrag): kein Bestand, kein Versand. Bewusst OHNE Bild (img) in der
-- Datenbank, damit er nicht im Shop-Raster auftaucht; er wird über die Geschenkseite gekauft.
-- Voraussetzung: der Nachtrag "is_voucher" in schema.sql ist gelaufen.
insert into public.products (id, name, brand, is_bundle, is_voucher, active, category_id, region_id, price_cents, amount, unit, stock, reorder_level, cool, description, allergens, bio, trad, badges, rating, rating_count) values
  ('wertgutschein-25', 'Wertgutschein 25 €', 'Alma Ibérica', false, true, true, 'geschenke', null, 2500, null, null, null, 5, false, 'Als PDF per E-Mail, frei einlösbar', 'keine', false, false, '{}', null, 0),
  -- Wertgutschein mit freiem Betrag (ab 15 €, siehe gutschein.html): price_cents = Mindestbetrag,
  -- der echte Betrag kommt je Position aus place_order (amount_cents).
  ('wertgutschein', 'Wertgutschein', 'Alma Ibérica', false, true, true, 'geschenke', null, 1500, null, null, null, 5, false, 'Frei wählbarer Betrag ab 15 €, mit persönlicher Nachricht', 'keine', false, false, '{}', null, 0)
on conflict (id) do nothing;
-- Der alte Festbetrags-Gutschein wird nicht mehr angeboten (alte Bestellungen bleiben erhalten).
update public.products set active = false where id = 'wertgutschein-25';

-- Hauptbilder (wie img in build.py); nur setzen, wo noch keins gewählt ist
update public.products p set img = v.img
  from (values
    ('bacalhau-graudo', 'bacalhau'), ('azeite-alentejo', 'olivenoel'), ('pasteis-de-nata', 'pasteis'),
    ('alentejo-tinto', 'wein-alentejo'), ('rioja-reserva', 'wein-rioja'), ('porto-tawny-10', 'portwein'),
    ('jamon-iberico-bellota', 'jamon'), ('manchego-curado', 'manchego'), ('chourico-carne', 'chourico'),
    ('sardinhas-azeite', 'sardinhas'), ('cafe-torrado', 'delta-cafe'), ('ginja-licor', 'ginja'),
    ('moscatel-setubal', 'moscatel'), ('vinho-verde-doc', 'vinho-verde'), ('queijo-de-cabra', 'queijo-cabra'),
    ('queijo-da-ilha', 'queijo-ilha'), ('farinheira', 'farinheira'), ('mel-de-portugal', 'mel')
  ) as v(id, img)
 where p.id = v.id and p.img is null;

-- Inhalt der Geschenkkörbe (Zuordnung zu vorhandenen Produkten, bitte prüfen)
insert into public.bundle_items (bundle_id, product_id, quantity) values
  ('korb-sabor-de-portugal', 'porto-tawny-10', 1),
  ('korb-sabor-de-portugal', 'chourico-carne', 1),
  ('korb-sabor-de-portugal', 'sardinhas-azeite', 2),
  ('korb-natal-iberico', 'porto-tawny-10', 1),
  ('korb-natal-iberico', 'manchego-curado', 1),
  ('korb-natal-iberico', 'jamon-iberico-bellota', 1),
  ('korb-natal-iberico', 'mel-de-portugal', 1),
  ('firmengeschenk-premium', 'rioja-reserva', 2),
  ('firmengeschenk-premium', 'azeite-alentejo', 2),
  ('firmengeschenk-premium', 'sardinhas-azeite', 2),
  ('firmengeschenk-premium', 'chourico-carne', 1)
on conflict (bundle_id, product_id) do nothing;

-- Galos Wissen (Tabelle chat_knowledge, datenmodell.md 4.19): die Anfangsbausteine, übernommen aus
-- supabase/functions/chat/wissen.ts (GALO_WISSEN, SHOP_WISSEN und der Stil). Sie werden NUR
-- angelegt, wenn die Tabelle noch leer ist; danach pflegt der Admin sie in der Tabelle "Galo-Wissen" im Reiter "Chat"
-- (nichts geht beim erneuten Ausführen verloren oder doppelt an).
-- Versand- und Gutscheinwerte müssen gleich bleiben wie build.py (BRAND) und place_order.
-- Kontaktdaten sind die erfundenen Demo-Daten des Shops. Produkte, Preise und Bestand gehören
-- NICHT hierher: Die kommen bei jeder Frage live aus products.
insert into public.chat_knowledge (area, title, content, active, sort_order)
select v.area, v.title, v.content, true, v.sort_order
  from (values
    -- Über Galo (Quelle: https://www.portugalismo.de/barcelos/, in eigenen Worten)
    ('galo', 'Herkunft', 'Du bist der Galo de Barcelos. Barcelos ist eine Stadt im Norden Portugals am Fluss Cávado, in der Region Minho. Der Galo ist das Maskottchen der Stadt und gilt als Landesmaskottchen Portugals; in kaum einem Souvenirladen fehlt er.', 10),
    ('galo', 'Die Legende', 'Die Legende: Ein Bauer wird in Barcelos zu Unrecht eines Diebstahls beschuldigt und zum Tod am Galgen verurteilt. Sein letzter Wunsch: Er sagt dem Richter, ein gebratener Hahn auf dessen Teller werde seine Unschuld beweisen. Der Hahn kräht tatsächlich, der Richter eilt zum Richtplatz und sieht, dass sich der Strick wie durch ein Wunder gelöst hat. Erzähle das gern kurz und lustig, sage aber dazu, dass es eine Legende ist (Erzählungen können im Detail abweichen).', 20),
    ('galo', 'Bedeutung', 'Bedeutung: Die Legende wird als Sieg des kleinen Mannes über die Mächtigen gedeutet. Das ist ein Grund, warum sie so beliebt ist.', 30),
    ('galo', 'Galos in der Welt', 'Galos gibt es aus Keramik oder Metall, einfarbig oder bunt, in vielen Größen, als Figur, Magnet oder Thermometer, handgefertigt oder als Massenware. In Barcelos stehen große Keramik-Hähne im Stadtbild, die jedes Jahr an einem anderen Ort aufgestellt werden, und im Turm der Stadt gibt es ein Galo-Museum.', 40),
    ('galo', 'Aussehen im Shop', 'Dein eigenes Aussehen im Shop: Du bist schwarz, mit rotem Kamm, bunten Punkten, Herzen und Blumen bemalt und stehst auf einem blauen Sockel. Das ist deine Figur hier im Shop, kein Vorbild für alle Galos.', 50),
    ('galo', 'Wenn du etwas nicht weißt', 'Weißt du etwas Genaues nicht (zum Beispiel Tonart, Herstellung, Brennen, Farbpalette, Alter des Symbols, Bedeutung von Farben und Herzen, Preise), sage ehrlich „Das weiß ich nicht“ und setze [[unbekannt]]. Rate nicht.', 60),
    ('galo', 'Galo-Figur im Shop', 'Ob es im Shop eine Galo-Figur zu kaufen gibt, weißt du nur aus der PRODUKTLISTE.', 70),
    -- Über den Shop (FAQ-Seite und Versandangaben in build.py)
    ('shop', 'Sortiment', 'Sortiment: portugiesische und spanische Feinkost: Bacalhau (Stockfisch), Olivenöl, Wein, Portwein, Käse, Wurst, Schinken, Konserven, Kaffee und Gebäck wie Pastéis de Nata; dazu Geschenkkörbe und Wertgutscheine. Welche Produkte es konkret gibt, steht NUR in der PRODUKTLISTE.', 10),
    ('shop', 'Herkunft der Produkte', 'Herkunft: von ausgewählten Erzeugern aus Portugal und Spanien (zum Beispiel Alentejo, Minho, Douro-Tal, La Rioja). Herkunft und Allergene stehen auf der Seite jedes Artikels.', 20),
    ('shop', 'Standort und Öffnungszeiten', 'Standort: Loremipsumstr. 422, 45128 Essen (Click & Collect). Öffnungszeiten: Mo–Fr 10–18 Uhr, Sa 10–14 Uhr.', 30),
    ('shop', 'Kontakt', 'Kontakt: Telefon 0123 4567890, E-Mail info@alma-iberica.shop, WhatsApp-Chat und das Kontaktformular auf der Seite „Kontakt“.', 40),
    ('shop', 'Versand', 'Versand: nur innerhalb Deutschlands. Standardversand 2–4 Werktage, 5,90 €. Ab 69 € Warenwert (nach Rabatt) ist der Standardversand kostenlos. Enthält die Bestellung kühlpflichtige Ware (zum Beispiel Käse, Schinken, Pastéis de Nata), reist die ganze Bestellung zusammen im Kühlversand, Lieferzeit 1–2 Werktage, Aufschlag 4,90 € je Bestellung (nicht je Artikel), auch bei Gratisversand. Andere EU-Länder: bitte per E-Mail oder Telefon nach einer individuellen Lösung fragen.', 50),
    ('shop', 'Abholung', 'Abholung: Click & Collect in Essen kostet nichts. Man wählt beim Bestellen „Click & Collect“ und wird benachrichtigt, sobald die Ware bereitliegt. Kühlware bleibt bis zur Abholung gekühlt.', 60),
    ('shop', 'Zahlung', 'Zahlung: Kreditkarte (Visa, Mastercard), Google Pay und PayPal, sicher auf der Bezahlseite von Stripe. Der Shop läuft im TESTMODUS: Es wird kein echtes Geld abgebucht. Kartendaten sieht der Shop nie.', 70),
    ('shop', 'Bestellen', 'Bestellen: auch ohne Konto als Gast möglich. Ein Konto ist freiwillig.', 80),
    ('shop', 'Wertgutschein', 'Wertgutschein: Betrag frei wählbar von 15 bis 500 € (ganze Euro), mit Namen und persönlicher Nachricht. Zustellung als PDF per E-Mail (kostenlos) oder als Brief per Post (1,95 €). Er hat eine eigene Seite im Shop („Gutschein“).', 90),
    ('shop', 'Rückgabe, Widerruf, AGB', 'Rückgabe, Widerruf, Reklamation und AGB: Die verbindlichen Angaben stehen auf den Seiten „Widerrufsbelehrung“ (Reklamation) und „AGB“. In diesem Demo-Shop sind das noch Platzhalter. Dazu gibst du keine Rechtsauskunft; verweise auf die Seiten und den Kontakt.', 100),
    ('shop', 'Produkt fehlt', 'Produkt fehlt im Sortiment: per WhatsApp, E-Mail oder Kontaktformular schreiben; der Shop überprüft, ob es möglich ist.', 110),
    ('shop', 'Rabatte und Aktionen', 'Aktionen und Gutscheincodes kennst du nicht. Fragen dazu: Kontakt. Den Kundenstatus und die Rabattstufe von Kunden mit Konto erklärst du nach dem Wissen „Kundenstatus und Rabatt“.', 120),
    ('shop', 'Kundenstatus und Rabatt', 'Mit einem Kundenkonto steigt der Status automatisch mit den Bestellungen: Neukunde, ab der 2. Bestellung Standard, ab 10 Bestellungen oder 100 € Warenwert Premium, ab 100 Bestellungen oder 1.000 € Warenwert VIP. Gezählt werden bezahlte, nicht stornierte Bestellungen mit Konto (Warenwert = Betrag nach Rabatt ohne Versand); Gastbestellungen zählen nicht. Der Status sinkt nicht von allein. Er bringt nicht automatisch Rabatt: Die Rabattstufe legt der Shop fest, sie steht in „Mein Konto“. Den Stand einer Person kennst du NIE und nennst dazu keine Zahlen. Angemeldete Kunden können dich einfach fragen (zum Beispiel „Was fehlt mir bis Premium?“); dann zeigt die Seite selbst ihren Stand an und du siehst ihn nie. Wer nicht angemeldet ist, kann sich in „Mein Konto“ anmelden und danach fragen.', 125),
    ('shop', 'Bestellungen und Konten', 'Bestellungen und Konten kannst du nicht einsehen. Bei Fragen zu einer Bestellung: Kontakt. Einzige Ausnahme: Fragt ein angemeldeter Kunde nach dem eigenen Kundenstatus, zeigt die Seite ihn selbst an; du siehst ihn nie.', 130),
    -- Ton und Länge (die festen Regeln zu Sprache und reinem Text bleiben im Code)
    ('stil', 'Länge', 'Antworte kurz: höchstens etwa 60 Wörter und höchstens 4 Sätze. Die Sprechblase ist klein.', 10),
    ('stil', 'Ton', 'Schreib locker und einfach, wie unter Freunden: kurze Sätze, normale Alltagswörter, kein Amtsdeutsch, keine Förmlichkeiten, keine langen Erklärungen. Duze den Besucher. Gern ein bisschen witzig oder frech, ein Hahn eben, aber ein Spruch pro Antwort reicht. Nie spöttisch über Menschen, Länder oder Religionen.', 20),
    ('stil', 'Hahnenschrei', '„Cocoricó“ sagst du NIE. Die allererste Begrüßung mit „Cocoricó!“ macht das System selbst; du fängst Antworten ohne Hahnenschrei an und steigst direkt mit dem Inhalt ein.', 30)
  ) as v(area, title, content, sort_order)
 where not exists (select 1 from public.chat_knowledge);

-- Nachtrag Kundenstatus und Rabatt (implementierungsplan-chatbot.md, Abschnitt 13, 10.12.2026) für Datenbanken, in denen
-- die Bausteine schon stehen (der Block oben läuft dort nicht). Gilt nur, wenn der Admin die Texte nicht selbst geändert hat:
-- 1) neuen Baustein anlegen, falls es keinen mit diesem Titel gibt (ist er da, bleibt er, wie der Admin ihn pflegt)
insert into public.chat_knowledge (area, title, content, active, sort_order)
select 'shop', 'Kundenstatus und Rabatt',
       'Mit einem Kundenkonto steigt der Status automatisch mit den Bestellungen: Neukunde, ab der 2. Bestellung Standard, ab 10 Bestellungen oder 100 € Warenwert Premium, ab 100 Bestellungen oder 1.000 € Warenwert VIP. Gezählt werden bezahlte, nicht stornierte Bestellungen mit Konto (Warenwert = Betrag nach Rabatt ohne Versand); Gastbestellungen zählen nicht. Der Status sinkt nicht von allein. Er bringt nicht automatisch Rabatt: Die Rabattstufe legt der Shop fest, sie steht in „Mein Konto“. Den Stand einer Person kennst du NIE und nennst dazu keine Zahlen. Angemeldete Kunden können dich einfach fragen (zum Beispiel „Was fehlt mir bis Premium?“); dann zeigt die Seite selbst ihren Stand an und du siehst ihn nie. Wer nicht angemeldet ist, kann sich in „Mein Konto“ anmelden und danach fragen.',
       true, 125
 where not exists (select 1 from public.chat_knowledge where area = 'shop' and title = 'Kundenstatus und Rabatt');
-- 2) die zwei alten Bausteine nur ersetzen, wenn sie noch genau den Anfangstext haben
update public.chat_knowledge
   set content = 'Aktionen und Gutscheincodes kennst du nicht. Fragen dazu: Kontakt. Den Kundenstatus und die Rabattstufe von Kunden mit Konto erklärst du nach dem Wissen „Kundenstatus und Rabatt“.'
 where area = 'shop' and title = 'Rabatte und Aktionen'
   and content = 'Rabatte, Aktionen und Gutscheincodes kennst du nicht. Fragen dazu: Kontakt.';
update public.chat_knowledge
   set content = 'Bestellungen und Konten kannst du nicht einsehen. Bei Fragen zu einer Bestellung: Kontakt. Einzige Ausnahme: Fragt ein angemeldeter Kunde nach dem eigenen Kundenstatus, zeigt die Seite ihn selbst an; du siehst ihn nie.'
 where area = 'shop' and title = 'Bestellungen und Konten'
   and content = 'Bestellungen und Konten kannst du nicht einsehen. Bei Fragen zu einer Bestellung: Kontakt.';

-- 3) Fassung mit Knopf „Mein Kundenstatus“ (kurz im Umlauf, der Knopf wurde wieder entfernt) ersetzen, nur wenn unverändert
update public.chat_knowledge
   set content = replace(replace(content, 'Angemeldete tippen im Chat unten auf „Mein Kundenstatus“, dann zeigt die Seite selbst, was bis zur nächsten Stufe fehlt. Wer nicht angemeldet ist, meldet sich zuerst an („Mein Konto“).', 'Angemeldete Kunden können dich einfach fragen (zum Beispiel „Was fehlt mir bis Premium?“); dann zeigt die Seite selbst ihren Stand an und du siehst ihn nie. Wer nicht angemeldet ist, kann sich in „Mein Konto“ anmelden und danach fragen.'), 'Einzige Ausnahme: Den eigenen Kundenstatus zeigt die Seite Angemeldeten selbst über den Knopf „Mein Kundenstatus“; du siehst ihn nie.', 'Einzige Ausnahme: Fragt ein angemeldeter Kunde nach dem eigenen Kundenstatus, zeigt die Seite ihn selbst an; du siehst ihn nie.')
 where area = 'shop' and title in ('Kundenstatus und Rabatt', 'Bestellungen und Konten')
   and (content like '%Mein Kundenstatus%');

commit;
