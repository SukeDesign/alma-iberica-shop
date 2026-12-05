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
  ('bacalhau', 'Bacalhau', 20),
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

commit;
