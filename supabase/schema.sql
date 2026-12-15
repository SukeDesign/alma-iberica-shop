-- =====================================================================
-- Alma Ibérica Online Shop - Datenbank-Schema für Supabase (PostgreSQL)
-- Quelle: datenmodell.md (Bauplan). Änderungen erst dort, dann hier.
--
-- Was diese Datei tut:
--   * legt die 18 Tabellen an (nur wenn sie fehlen),
--   * setzt Prüfregeln, Rechte (grant) und Zugriffsregeln (RLS),
--   * legt den Trigger an, der bei der Registrierung das Profil erzeugt,
--   * legt die Bestell-Funktion place_order an (auch für Gäste) und das Storno
--     admin_cancel_order (Admin oder Mitarbeiter mit Recht "bestellungen"),
--   * Rollen kunde / mitarbeiter / admin: Mitarbeiter bekommen einzelne Rechte
--     (staff_permissions, nur über admin_set_staff), Änderungen von Admins und
--     Mitarbeitern landen per Trigger im Änderungsprotokoll (audit_log),
--   * Statistik (events): Besucher tragen nur über track_event ein (nach
--     Einwilligung im Banner), nur der Admin liest (admin_stats) und löscht;
--     nach 30 Tagen löscht ein Aufräum-Job (Abschnitt 7, nach dem commit).
--   * Chatbot Galo (chat_messages, chat_usage, chat_token_usage, chat_knowledge): Fragen
--     nur mit Haken des Besuchers, eingetragen ausschließlich von der Edge Function "chat"
--     (service_role); chat_budget_take ist die Tagesbremse; chat_usage_add zählt Tokens
--     (Kosten), admin_chat zeigt dem Admin Gespräche und Kosten, chat_knowledge ist
--     Galos Wissen (vom Admin gepflegt); Aufräum-Job Abschnitt 9 (30 Tage).
--
-- Sie darf mehrfach laufen: Tabellen werden nie gelöscht oder geleert,
-- nur Regeln, Rechte und Funktionen werden neu gesetzt.
-- Alles in einem Durchgang: Bricht etwas ab, bleibt die Datenbank, wie sie war.
--
-- Wichtig: Der SQL Editor läuft als Besitzer (postgres) und umgeht alle Regeln.
-- Testen: Run as "Anonymous" bzw. "Authenticated" (siehe Kursunterlagen).
-- Keine Passwörter oder Schlüssel in diese Datei schreiben.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------

create table if not exists public.categories (
  id         text primary key check (id ~ '^[a-z0-9-]+$'),
  name       text not null unique,
  sort_order integer not null default 0
);

create table if not exists public.regions (
  id      text primary key check (id ~ '^[a-z0-9-]+$'),
  name    text not null,
  country text not null check (country in ('Portugal', 'Spanien'))
);

create table if not exists public.discounts (
  id      bigint generated always as identity primary key,
  name    text not null unique,
  percent integer not null unique check (percent between 1 and 100)
);

create table if not exists public.products (
  id            text primary key check (id ~ '^[a-z0-9-]+$'),
  -- Sets und Gutscheine haben keinen eigenen Bestand
  stock         integer check (stock >= 0),
  name          text not null check (length(name) between 1 and 200),
  brand         text not null check (length(brand) between 1 and 100),
  is_bundle     boolean not null default false,
  -- Wertgutschein: kein Bestand, keine Menge/Einheit, nie Kühlware, nie zugleich Set
  is_voucher    boolean not null default false,
  active        boolean not null default true,
  price_cents   integer not null check (price_cents >= 0),
  category_id   text not null references public.categories (id),
  region_id     text references public.regions (id),
  -- Menge in g bzw. ml (Grundpreis). Bei Sets leer erlaubt.
  amount        integer check (amount > 0),
  unit          text check (unit in ('kg', 'l')),
  reorder_level integer not null default 5 check (reorder_level >= 0),
  cool          boolean not null default false,
  allergens    text not null default 'keine' check (length(allergens) <= 500),
  bio           boolean not null default false,
  trad          boolean not null default false,
  badges        text[] not null default '{}'
                check (badges <@ array['bestseller', 'new', 'import']::text[]),
  -- Demo-Werte, später aus reviews berechnet
  rating        numeric(2,1) check (rating between 0 and 5),
  rating_count  integer not null default 0 check (rating_count >= 0),
  description   text not null default '' check (length(description) <= 4000),
  created_at    timestamptz not null default now(),
  constraint products_stock_bundle check (
    ((is_bundle or is_voucher) and stock is null)
    or (not is_bundle and not is_voucher and stock is not null)
  ),
  constraint products_amount_unit check (
    is_bundle or is_voucher or (amount is not null and unit is not null)
  ),
  constraint products_voucher_kind check (
    not is_voucher or (not is_bundle and not cool)
  )
);
-- Hauptbild: Dateiname ohne Endung in assets/img (dazu <img>-s.webp). Nachträglich
-- angefügt, deshalb "add column if not exists" (Schema darf mehrfach laufen).
alter table public.products add column if not exists img text
  check (img ~ '^[a-z0-9-]{1,100}$');

-- Nachtrag Wertgutschein (bestehende Datenbank: Spalte ergänzen, Prüfregeln ersetzen;
-- bei einer frischen Datenbank tut dieser Block nichts Neues).
alter table public.products add column if not exists is_voucher boolean not null default false;
alter table public.products drop constraint if exists products_stock_bundle;
alter table public.products add constraint products_stock_bundle check (
  ((is_bundle or is_voucher) and stock is null)
  or (not is_bundle and not is_voucher and stock is not null)
);
alter table public.products drop constraint if exists products_amount_unit;
alter table public.products add constraint products_amount_unit check (
  is_bundle or is_voucher or (amount is not null and unit is not null)
);
alter table public.products drop constraint if exists products_voucher_kind;
alter table public.products add constraint products_voucher_kind check (
  not is_voucher or (not is_bundle and not cool)
);

create table if not exists public.bundle_items (
  bundle_id  text not null references public.products (id) on delete cascade,
  product_id text not null references public.products (id) on delete restrict,
  quantity   integer not null check (quantity between 1 and 99),
  primary key (bundle_id, product_id)
);

create table if not exists public.images (
  id          bigint generated always as identity primary key,
  path        text not null unique check (length(path) <= 300),
  path_small  text check (length(path_small) <= 300),
  alt         text not null default '' check (length(alt) <= 300),
  author      text check (length(author) <= 300),
  license     text check (length(license) <= 300),
  source_url  text check (source_url is null or source_url ~ '^https://'),
  origin_note text check (length(origin_note) <= 1000),
  ai_generated boolean not null default false,
  credit_open boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.product_images (
  product_id text not null references public.products (id) on delete cascade,
  image_id   bigint not null references public.images (id) on delete restrict,
  is_main    boolean not null default false,
  sort_order integer not null default 0,
  primary key (product_id, image_id)
);
-- höchstens ein Hauptbild je Produkt
create unique index if not exists product_images_one_main
  on public.product_images (product_id) where is_main;

-- Profil = 1:1 zum Login-Konto (auth.users). Das Passwort liegt nur dort (als Hash).
-- Namen und Adresse dürfen leer sein ('' ), damit die Registrierung nie am Trigger scheitert.
create table if not exists public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  first_name      text not null default '' check (length(first_name) <= 100),
  last_name       text not null default '' check (length(last_name) <= 100),
  street          text not null default '' check (length(street) <= 200),
  postal_code     text not null default '' check (postal_code ~ '^([0-9]{5})?$'),
  city            text not null default '' check (length(city) <= 100),
  role            text not null default 'kunde',  -- Prüfregel profiles_role_check siehe unten
  customer_status text not null default 'neu'
                  check (customer_status in ('vip', 'premium', 'standard', 'neu')),
  discount_id     bigint references public.discounts (id) on delete set null,
  created_at      timestamptz not null default now()
);

create table if not exists public.orders (
  id               bigint generated always as identity (start with 1) primary key,
  customer_id      uuid references public.profiles (id) on delete set null,
  status           text not null default 'eingegangen'
                   check (status in ('eingegangen', 'versendet', 'storniert')),
  delivery_mode    text not null check (delivery_mode in ('versand', 'abholung', 'email')),
  email            text not null check (length(email) between 3 and 254),
  first_name       text not null check (length(first_name) between 1 and 100),
  last_name        text not null check (length(last_name) between 1 and 100),
  street           text not null default '' check (length(street) <= 200),
  postal_code      text not null default '' check (postal_code ~ '^([0-9]{5})?$'),
  city             text not null default '' check (length(city) <= 100),
  -- Warenwert vor Rabatt (Wert zum Bestellzeitpunkt)
  subtotal_cents   integer not null check (subtotal_cents >= 0),
  discount_percent integer not null default 0 check (discount_percent between 0 and 100),
  discount_cents   integer not null default 0 check (discount_cents >= 0),
  shipping_cents   integer not null check (shipping_cents >= 0),
  total_cents      integer not null check (total_cents >= 0),
  -- Zeitpunkt der Zustimmung zu AGB, Widerruf und Datenschutz
  terms_accepted_at timestamptz not null,
  created_at       timestamptz not null default now(),
  -- bei Versand muss die Adresse vollständig sein
  constraint orders_address_for_shipping check (
    delivery_mode in ('abholung', 'email')
    or (street <> '' and postal_code ~ '^[0-9]{5}$' and city <> '')
  )
);

-- Nachtrag Bezahlung (datenmodell.md 4.8 und 4.10b, Stripe Checkout, Testmodus).
-- Bestehende Bestellungen aus der Prototypzeit bekommen 'ohne_zahlung'; neue starten mit 'offen'.
alter table public.orders add column if not exists payment_status      text;
alter table public.orders add column if not exists payment_method      text;
alter table public.orders add column if not exists paid_at             timestamptz;
alter table public.orders add column if not exists checkout_session_id text;
alter table public.orders add column if not exists pay_token           uuid not null default gen_random_uuid();
update public.orders set payment_status = 'ohne_zahlung' where payment_status is null;
alter table public.orders alter column payment_status set default 'offen';
alter table public.orders alter column payment_status set not null;
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('offen', 'bezahlt', 'fehlgeschlagen', 'abgelaufen', 'ohne_zahlung'));
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method is null or payment_method in ('card', 'paypal', 'sepa_debit'));
create unique index if not exists orders_checkout_session_uq on public.orders (checkout_session_id);
create unique index if not exists orders_pay_token_uq on public.orders (pay_token);

create table if not exists public.order_items (
  id               bigint generated always as identity primary key,
  order_id         bigint not null references public.orders (id) on delete cascade,
  product_id       text not null references public.products (id) on delete restrict,
  quantity         integer not null check (quantity between 1 and 99),
  unit_price_cents integer not null check (unit_price_cents >= 0)
);

-- Nachtrag Wertgutschein mit freiem Betrag (datenmodell.md 4.9): Für, Von, Nachricht je Gutschein.
-- Mehrere personalisierte Gutscheine je Bestellung sind erlaubt, darum gilt "jedes Produkt einmal
-- je Bestellung" nur noch für Positionen ohne voucher_to.
alter table public.order_items add column if not exists voucher_to      text;
alter table public.order_items add column if not exists voucher_from    text;
alter table public.order_items add column if not exists voucher_message text;
alter table public.order_items drop constraint if exists order_items_voucher_len;
alter table public.order_items add constraint order_items_voucher_len check (
  length(voucher_to) between 1 and 60 and length(voucher_from) between 1 and 60
  and coalesce(length(voucher_message), 0) <= 200
  or (voucher_to is null and voucher_from is null and voucher_message is null)
);
alter table public.order_items drop constraint if exists order_items_order_id_product_id_key;
create unique index if not exists order_items_one_per_product
  on public.order_items (order_id, product_id) where voucher_to is null;

create table if not exists public.reviews (
  id          bigint generated always as identity primary key,
  product_id  text not null references public.products (id) on delete cascade,
  rating      integer not null check (rating between 1 and 5),
  title       text not null check (length(title) between 1 and 200),
  body        text not null check (length(body) between 1 and 4000),
  author_name text not null check (length(author_name) between 1 and 100),
  source_name text not null check (length(source_name) between 1 and 200),
  source_url  text not null check (source_url ~ '^https://'),
  reviewed_at date not null,
  published   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Rechte der Mitarbeiter: eine Zeile pro Recht. Admins brauchen keine Zeilen (haben alles).
-- Geschrieben wird nur über admin_set_staff (Abschnitt 4e).
create table if not exists public.staff_permissions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null
             check (permission in ('produkte', 'bestand', 'bestellungen', 'bewertungen')),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (profile_id, permission)
);

-- Änderungsprotokoll: schreiben nur Trigger (Abschnitt 4f), lesen nur Admins.
-- Keine Kundendaten (Name, Adresse, E-Mail) in "changes".
create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid references public.profiles (id) on delete set null,
  action     text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  record_id  text not null,
  changes    jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_at on public.audit_log (at desc);

-- Statistik-Ereignisse (datenmodell.md 4.15, Messplan in implementierungsplan.md).
-- Nur nach Einwilligung, nur über track_event (Abschnitt 4g), lesen nur der Admin.
-- Nie: Name, E-Mail, IP-Adresse, Konto-ID, Bestellnummer, Eingaben.
create table if not exists public.events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  session_id  uuid not null,
  name        text not null check (name in ('page_view', 'view_item', 'add_to_cart',
                'remove_from_cart', 'view_cart', 'purchase',
                'begin_checkout', 'add_to_wishlist', 'search')),
  path        text not null,
  product_id  text references public.products (id) on delete set null,
  quantity    integer check (quantity between 1 and 999),
  value_cents integer check (value_cents between 0 and 10000000),
  has_results boolean,
  test_id     text,   -- A/B-Test (datenmodell.md 4.15), nur nach Einwilligung
  variant     text
);
-- A/B-Test: beide Felder gehören zusammen oder bleiben leer. Welche Tests laufen,
-- steht in track_event (Positivliste); hier nur das Format, damit ein beendeter Test
-- keine Änderung der Tabelle braucht.
alter table public.events add column if not exists test_id text;
alter table public.events add column if not exists variant text;
alter table public.events drop constraint if exists events_ab_check;
alter table public.events add constraint events_ab_check check (
  (test_id is null and variant is null)
  or (test_id ~ '^t[0-9]{1,2}$' and variant in ('A', 'B'))
);
-- Nachträge, damit die Datei auch bei bestehender Tabelle mehrfach laufen kann:
-- (Seite gutschein.html ist neu in der Positivliste der Pfade.)
-- "items" gibt es nicht mehr (purchase trägt keine Artikel, siehe datenmodell.md 4.15);
-- erlaubt sind nur die echten Seiten des Shops (auch mit GitHub-Pages-Präfix).
alter table public.events drop column if exists items;
alter table public.events drop constraint if exists events_path_check;
alter table public.events add constraint events_path_check check (
  path ~ '^(/alma-iberica-shop)?/((index|shop|product|cart|checkout|search|gifts|gutschein|account|terms|privacy|imprint|withdrawal|shipping|faq|contact|accessibility|credits)\.html)?$'
);
create index if not exists events_created_at on public.events (created_at);
create index if not exists events_session on public.events (session_id, created_at);
create index if not exists events_product on public.events (product_id);

-- Chatbot Galo (datenmodell.md 4.16 und 4.17, Plan in implementierungsplan-chatbot.md).
-- chat_messages: nur mit Haken des Besuchers, nur von der Edge Function "chat" (service_role)
-- eingetragen, bereits gefiltert (E-Mail, Telefon, IBAN, Adressen, "ich heiße ...").
-- Nie: IP-Adresse, User-Agent, Konto-ID, E-Mail, Name, Bestellnummer, Seite, Zahlungsdaten.
-- Lesen: der Admin über die Funktion admin_chat (Reiter "Chat"), sonst im Supabase Dashboard
-- (kein grant und keine Regel für anon/authenticated).
create table if not exists public.chat_messages (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  conv_id     uuid not null,
  lang        text not null check (lang in ('de', 'en', 'pt', 'es', 'andere')),
  question    text not null check (char_length(question) between 1 and 500),
  answer      text not null check (char_length(answer) between 1 and 1500),
  answered    boolean not null,
  topic       text not null check (topic in ('produkt', 'shop', 'galo', 'andere')),
  pii_removed boolean not null default false
);
create index if not exists chat_messages_created_at on public.chat_messages (created_at);

-- chat_usage: Tageszähler (ohne Inhalt) für die Kostenbremse; zählt ALLE Fragen, auch ohne Haken.
create table if not exists public.chat_usage (
  day   date primary key,
  calls integer not null default 0 check (calls >= 0)
);

-- Tag 54 (10.12.2026, datenmodell.md 4.16): Modell, Tokens und Auffällig-Marke je gespeicherter
-- Frage. Die Tokens stammen aus dem Feld "usage" der Anthropic-Antwort (nicht geschätzt).
-- Kosten werden NICHT gespeichert, sondern beim Anzeigen berechnet (chat_cost_usd).
-- Alte Zeilen bleiben leer (null).
alter table public.chat_messages add column if not exists suspicious         boolean not null default false;
alter table public.chat_messages add column if not exists model              text;
alter table public.chat_messages add column if not exists input_tokens       integer;
alter table public.chat_messages add column if not exists output_tokens      integer;
alter table public.chat_messages add column if not exists cache_write_tokens integer;
alter table public.chat_messages add column if not exists cache_read_tokens  integer;
alter table public.chat_messages drop constraint if exists chat_messages_tokens_check;
alter table public.chat_messages add constraint chat_messages_tokens_check check (
  input_tokens >= 0 and output_tokens >= 0 and cache_write_tokens >= 0 and cache_read_tokens >= 0
  and char_length(model) between 1 and 100
);

-- 14.12.2026 (datenmodell.md 4.16): Antwortzeit je gespeicherter Frage in Millisekunden.
-- Alte Zeilen bleiben leer (null).
alter table public.chat_messages add column if not exists duration_ms integer;
alter table public.chat_messages drop constraint if exists chat_messages_duration_check;
alter table public.chat_messages add constraint chat_messages_duration_check check (
  duration_ms is null or duration_ms between 0 and 600000
);

-- chat_token_usage (datenmodell.md 4.18): je Tag und Modell Anfragen an Claude, Ablehnungen,
-- Fehler und Tokens. OHNE Inhalt und ohne Personenbezug; zählt ALLE Fragen, auch ohne Haken.
-- Geschrieben nur von chat_usage_add (nur die Edge Function "chat"), gelesen nur über
-- admin_chat und admin_stats (Admin). Kein Tabellenrecht für anon/authenticated.
create table if not exists public.chat_token_usage (
  day                date    not null,
  model              text    not null check (char_length(model) between 1 and 100),
  calls              integer not null default 0 check (calls >= 0),
  refusals           integer not null default 0 check (refusals >= 0),
  errors             integer not null default 0 check (errors >= 0),
  input_tokens       bigint  not null default 0 check (input_tokens >= 0),
  output_tokens      bigint  not null default 0 check (output_tokens >= 0),
  cache_write_tokens bigint  not null default 0 check (cache_write_tokens >= 0),
  cache_read_tokens  bigint  not null default 0 check (cache_read_tokens >= 0),
  primary key (day, model)
);

-- chat_knowledge (datenmodell.md 4.19): Galos Wissen als Bausteine, vom Admin in der Tabelle
-- "Galo-Wissen" im Reiter "Chat" gepflegt. Nur Öffentliches (was auch auf der Website steht), keine Kundendaten,
-- Bestellungen, Interna und Schlüssel (Schutz: chat_knowledge_guard). Produkte, Preise und
-- Bestand stehen NICHT hier, sie kommen bei jeder Frage live aus products.
create table if not exists public.chat_knowledge (
  id         bigint generated always as identity primary key,
  area       text    not null check (area in ('galo', 'shop', 'stil')),
  title      text    not null check (char_length(title) between 1 and 80),
  content    text    not null check (char_length(content) between 1 and 1000),
  active     boolean not null default true,
  sort_order integer not null default 100 check (sort_order >= 0)
);
create index if not exists chat_knowledge_area on public.chat_knowledge (area, sort_order);

-- Rolle "mitarbeiter" erlauben (bei bestehenden Datenbanken die alte Prüfregel ersetzen)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('kunde', 'mitarbeiter', 'admin'));

-- Nachtrag an orders (für Datenbanken, die orders schon ohne diese Spalten haben:
-- "create table if not exists" ergänzt keine Spalten). Bei einer frischen Datenbank
-- tut dieser Block nichts Neues. Alte Zeilen werden aus vorhandenen Werten aufgefüllt.
alter table public.orders add column if not exists subtotal_cents integer
  check (subtotal_cents >= 0);
update public.orders
   set subtotal_cents = total_cents + discount_cents - shipping_cents
 where subtotal_cents is null;
alter table public.orders alter column subtotal_cents set not null;

alter table public.orders add column if not exists terms_accepted_at timestamptz;
update public.orders set terms_accepted_at = created_at where terms_accepted_at is null;
alter table public.orders alter column terms_accepted_at set not null;

-- Summe ist nachrechenbar; E-Mail grob im richtigen Format (not valid: alte Zeilen bleiben unberührt)
alter table public.orders drop constraint if exists orders_total_consistent;
alter table public.orders add constraint orders_total_consistent
  check (total_cents = subtotal_cents - discount_cents + shipping_cents);

alter table public.orders drop constraint if exists orders_email_format;
alter table public.orders add constraint orders_email_format
  check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') not valid;

-- Nachtrag Lieferart "email" (Gutschein zum Selbstausdrucken): Prüfregeln ersetzen
alter table public.orders drop constraint if exists orders_delivery_mode_check;
alter table public.orders add constraint orders_delivery_mode_check
  check (delivery_mode in ('versand', 'abholung', 'email'));
alter table public.orders drop constraint if exists orders_address_for_shipping;
alter table public.orders add constraint orders_address_for_shipping check (
  delivery_mode in ('abholung', 'email')
  or (street <> '' and postal_code ~ '^[0-9]{5}$' and city <> '')
);

-- Ein Set darf nur Einzelprodukte enthalten; der Korb muss is_bundle = wahr sein.
create or replace function public.check_bundle_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.products where id = new.bundle_id and is_bundle) then
    raise exception 'bundle_id % ist kein Set (is_bundle)', new.bundle_id;
  end if;
  if exists (select 1 from public.products where id = new.product_id and (is_bundle or is_voucher)) then
    raise exception 'product_id % ist selbst ein Set', new.product_id;
  end if;
  return new;
end;
$$;

drop trigger if exists bundle_items_check on public.bundle_items;
create trigger bundle_items_check
  before insert or update on public.bundle_items
  for each row execute function public.check_bundle_item();

-- Kontaktformular (datenmodell.md 4.20): Jede Anfrage steht zusätzlich zur E-Mail hier.
-- Eingetragen nur von der Edge Function "send_contact" (service_role, nur insert), nie vom
-- Browser. Enthält Name und E-Mail der Person: echte personenbezogene Daten, deshalb
-- Löschen nach 90 Tagen (Abschnitt 10). Lesen: nur der Admin über admin_contact_list (Reiter
-- "Anfragen") und das Supabase Dashboard; kein grant und keine Regel für anon/authenticated.
-- Die Edge Function "draft_reply" (Antwortentwurf, Tag 54 Bonus 2) liest nur id und message.
-- Nie: IP-Adresse, User-Agent, Konto-ID.
create table if not exists public.contact_messages (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text not null check (char_length(name) between 1 and 100),
  email      text not null check (char_length(email) between 3 and 200),
  message    text not null check (char_length(message) between 1 and 3000),
  mail_sent  boolean not null
);
create index if not exists contact_messages_created_at on public.contact_messages (created_at);

-- Speicherbremse (wie bei events und chat_messages): über 20 MB nimmt die Tabelle nichts mehr an.
-- Die E-Mail geht trotzdem raus (die Funktion ignoriert das).
create or replace function public.contact_messages_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.pg_total_relation_size('public.contact_messages'::regclass) > 20 * 1024 * 1024 then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function public.contact_messages_guard() from public, anon, authenticated;

drop trigger if exists contact_messages_guard on public.contact_messages;
create trigger contact_messages_guard before insert on public.contact_messages
  for each row execute function public.contact_messages_guard();

-- Widerruf (datenmodell.md 4.21, § 356a BGB): Jeder Widerruf über die Widerrufsfunktion steht hier
-- als Beleg über den Eingang (created_at = Zeitpunkt des Eingangs). Eingetragen nur von der Edge
-- Function "withdraw" (service_role), nie vom Browser. Keine automatische Löschung (Aufbewahrung
-- wie die Bestellung, Frist mit der Steuerberatung klären). Keine IP, kein Widerrufsgrund.
-- Lesen: Supabase Dashboard; kein grant und keine Regel für anon/authenticated.
create table if not exists public.withdrawals (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  order_id      bigint not null references public.orders (id) on delete restrict,
  name          text not null check (char_length(name) between 1 and 100),
  email         text not null check (char_length(email) between 3 and 200),
  scope         text not null check (scope in ('ganz', 'teil')),
  items_note    text check (items_note is null or char_length(items_note) between 1 and 500),
  status        text not null default 'eingegangen' check (status in ('eingegangen', 'bearbeitet')),
  mail_sent     boolean not null default false,
  shop_notified boolean not null default false,
  -- Teilwiderruf braucht die Angabe der Artikel, Gesamtwiderruf nicht
  constraint withdrawals_scope_note check ((scope = 'teil') = (items_note is not null))
);
create index if not exists withdrawals_order_id on public.withdrawals (order_id);

-- ---------------------------------------------------------------------
-- 2. Hilfsfunktion: ist der angemeldete Nutzer Admin?
--    security definer: liest profiles ohne selbst von RLS blockiert zu werden.
--    Die Rolle steht nur in profiles und wird nur im SQL Editor vergeben.
-- ---------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Gehört der angemeldete Nutzer zur Verwaltung (Admin oder Mitarbeiter)?
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('admin', 'mitarbeiter')
  );
$$;

revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- Hat der angemeldete Nutzer dieses Recht? Admin: immer. Mitarbeiter: nur mit
-- Zeile in staff_permissions. Kunde und Besucher: nie.
create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles pr
    where pr.id = (select auth.uid())
      and (
        pr.role = 'admin'
        or (pr.role = 'mitarbeiter' and exists (
              select 1 from public.staff_permissions sp
              where sp.profile_id = pr.id and sp.permission = p_permission))
      )
  );
$$;

revoke all on function public.has_permission(text) from public;
grant execute on function public.has_permission(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Registrierung: Trigger legt das Profil an
--    Vor- und Nachname kommen aus den Registrierungsangaben (user metadata).
--    Fehlt ein Name, bleibt das Feld leer; zu lange Namen werden gekürzt.
--    Rolle, Status und Rabatt kommen nie aus den Angaben, nur aus den Standardwerten.
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 100),
    left(trim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), 100)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. Admin: Kundenstatus und Rabatt zuweisen
--    Der Kunde darf beides nicht ändern (kein Spaltenrecht). Der Admin geht
--    über diese Funktion, die die Admin-Rolle selbst prüft.
--    Nur für Kundenkonten (Mitarbeiter und Admins haben keinen Status/Rabatt).
--    Die Rolle ändert admin_set_staff (kunde/mitarbeiter) bzw. der SQL Editor (admin).
-- ---------------------------------------------------------------------

create or replace function public.admin_set_customer(
  p_profile_id uuid,
  p_status text,
  p_discount_id bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  update public.profiles
     set customer_status = p_status,
         discount_id = p_discount_id
   where id = p_profile_id and role = 'kunde';
  if not found then
    raise exception 'Kein Kundenkonto gefunden';
  end if;
end;
$$;

revoke all on function public.admin_set_customer(uuid, text, bigint) from public, anon;
grant execute on function public.admin_set_customer(uuid, text, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 4b. Nachbestell-Liste (Bestand <= Meldebestand), Recht "bestand"
--     Der Meldebestand ist für Besucher und Kunden nicht lesbar, nur über diese Funktion.
--     (Die Verwaltung nutzt inzwischen staff_stock(), Abschnitt 4e; diese bleibt erhalten.)
-- ---------------------------------------------------------------------

create or replace function public.admin_low_stock()
returns table (id text, name text, stock integer, reorder_level integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('bestand') then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  return query
    select p.id, p.name, p.stock, p.reorder_level
      from public.products p
     where not p.is_bundle and not p.is_voucher and p.stock <= p.reorder_level
     order by p.stock, p.name;
end;
$$;

revoke all on function public.admin_low_stock() from public, anon;
grant execute on function public.admin_low_stock() to authenticated;

-- ---------------------------------------------------------------------
-- 4b2. Automatischer Kundenstatus (datenmodell.md 4.7)
--      standard ab 2. Bestellung; premium ab 10 Bestellungen oder 100 € Umsatz;
--      vip ab 100 Bestellungen oder 1.000 € Umsatz. Gezählt: Bestellungen des Kunden
--      ohne 'storniert'; Umsatz = Warenwert nach Rabatt ohne Versand. Nur aufwärts,
--      nur Rolle 'kunde'. Wird von place_order aufgerufen, nicht vom Browser.
-- ---------------------------------------------------------------------

create or replace function public.refresh_customer_status(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Schwellen: MÜSSEN zu datenmodell.md 4.7 passen
  c_standard_orders constant integer := 2;
  c_premium_orders  constant integer := 10;
  c_premium_cents   constant bigint  := 10000;
  c_vip_orders      constant integer := 100;
  c_vip_cents       constant bigint  := 100000;

  v_orders integer;
  v_cents  bigint;
  v_new    text;
  v_old    text;
  v_rank   constant text[] := array['neu', 'standard', 'premium', 'vip'];
begin
  if p_profile_id is null then
    return;
  end if;

  select pr.customer_status into v_old
    from public.profiles pr
   where pr.id = p_profile_id and pr.role = 'kunde'
     for update;
  if not found then
    return;
  end if;

  select count(*), coalesce(sum(o.subtotal_cents - o.discount_cents), 0)
    into v_orders, v_cents
    from public.orders o
   where o.customer_id = p_profile_id and o.status <> 'storniert'
     and o.payment_status in ('bezahlt', 'ohne_zahlung');   -- unbezahlte zählen nicht (4.10b)

  v_new := case
    when v_orders >= c_vip_orders     or v_cents >= c_vip_cents     then 'vip'
    when v_orders >= c_premium_orders or v_cents >= c_premium_cents then 'premium'
    when v_orders >= c_standard_orders                              then 'standard'
    else 'neu'
  end;

  -- nur aufwärts
  if array_position(v_rank, v_new) > coalesce(array_position(v_rank, v_old), 1) then
    update public.profiles set customer_status = v_new where id = p_profile_id;
  end if;
end;
$$;

revoke all on function public.refresh_customer_status(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4b3. Eigener Stand zum Kundenstatus: my_status_progress (datenmodell.md 4.7, Chatbot Galo)
--      "Was fehlt mir bis Premium?" Nur LESEN, nur der EIGENE Stand: kein Parameter, die Funktion
--      nimmt auth.uid(). Ohne Anmeldung Fehler 42501. Nur Rolle 'kunde' bekommt eine Zeile
--      (Mitarbeiter, Admins und Konten ohne Profil: keine Zeile).
--      Aufruf nur aus dem Browser des Kunden (/rest/v1/rpc/my_status_progress), nie über die Funktion chat:
--      Die Zahlen gehen nicht an Anthropic. Rechenregel wie refresh_customer_status (4b2).
-- ---------------------------------------------------------------------

create or replace function public.my_status_progress()
returns table (
  status_now            text,
  discount_percent      integer,
  orders_counted        integer,
  revenue_cents         bigint,
  status_next           text,
  orders_missing        integer,
  revenue_missing_cents bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Schwellen: MÜSSEN zu refresh_customer_status (4b2) und datenmodell.md 4.7 passen
  c_standard_orders constant integer := 2;
  c_premium_orders  constant integer := 10;
  c_premium_cents   constant bigint  := 10000;
  c_vip_orders      constant integer := 100;
  c_vip_cents       constant bigint  := 100000;

  v_uid     uuid := auth.uid();
  v_role    text;
  v_status  text;
  v_percent integer;
  v_orders  integer;
  v_cents   bigint;
  v_next    text;
  v_miss_o  integer;
  v_miss_c  bigint;
begin
  if v_uid is null then
    raise exception 'Nicht angemeldet' using errcode = '42501';
  end if;

  select pr.role, pr.customer_status, d.percent
    into v_role, v_status, v_percent
    from public.profiles pr
    left join public.discounts d on d.id = pr.discount_id
   where pr.id = v_uid;
  if not found or v_role <> 'kunde' then
    return;   -- kein Kundenkonto: keine Zeile
  end if;

  select count(*)::integer, coalesce(sum(o.subtotal_cents - o.discount_cents), 0)::bigint
    into v_orders, v_cents
    from public.orders o
   where o.customer_id = v_uid and o.status <> 'storniert'
     and o.payment_status in ('bezahlt', 'ohne_zahlung');   -- gleiche Zählregel wie 4b2

  if v_status = 'neu' then
    v_next := 'standard';
    v_miss_o := greatest(0, c_standard_orders - v_orders);
    v_miss_c := null;                        -- bei Standard zählt nur die Bestellzahl
  elsif v_status = 'standard' then
    v_next := 'premium';
    v_miss_o := greatest(0, c_premium_orders - v_orders);
    v_miss_c := greatest(0, c_premium_cents - v_cents);
  elsif v_status = 'premium' then
    v_next := 'vip';
    v_miss_o := greatest(0, c_vip_orders - v_orders);
    v_miss_c := greatest(0, c_vip_cents - v_cents);
  else
    v_next := null;                          -- vip: höchste Stufe
    v_miss_o := null;
    v_miss_c := null;
  end if;

  return query select v_status, v_percent, v_orders, v_cents, v_next, v_miss_o, v_miss_c;
end;
$$;

revoke all on function public.my_status_progress() from public, anon;
grant execute on function public.my_status_progress() to authenticated;

-- ---------------------------------------------------------------------
-- 4b4. Eigenes Konto löschen: delete_my_account (datenmodell.md 4.7, Art. 17 DSGVO)
--      Kein Parameter, nur auth.uid(): Man kann nur das eigene Konto löschen.
--      Löscht die Zeile in auth.users; profiles folgt per "on delete cascade",
--      orders.customer_id wird geleert (set null), die Bestellungen bleiben zur
--      Aufbewahrung. Nur Rolle 'kunde' (Admin und Mitarbeiter nicht: sonst gäbe es
--      keinen Admin mehr und audit_log/staff_permissions würden auf das gelöschte Konto
--      zeigen). Nicht, solange eine Bestellung offen ist (eingegangen und offen/bezahlt).
--      Fehler (nur Code): nicht_angemeldet (42501), nur_kundenkonto, offene_bestellung.
-- ---------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'nicht_angemeldet' using errcode = '42501';
  end if;

  select pr.role into v_role from public.profiles pr where pr.id = v_uid;
  if v_role is distinct from 'kunde' then
    raise exception 'nur_kundenkonto';
  end if;

  if exists (
    select 1 from public.orders o
     where o.customer_id = v_uid
       and o.status = 'eingegangen'
       and o.payment_status in ('offen', 'bezahlt')
  ) then
    raise exception 'offene_bestellung';
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------
-- 4c. Bestellung aufgeben (auch als Gast): place_order
--     Einziger Weg, eine Bestellung anzulegen. Besucher haben kein Schreibrecht
--     auf Tabellen, nur das Recht, diese Funktion aufzurufen (grant execute unten).
--     Vom Browser kommen nur Lieferart, Kontaktdaten, Zustimmung und die Positionen
--     (Produkt-ID + Menge). Preise, Rabatt, Versand, Summe und Kunden-ID berechnet
--     die Funktion selbst. Alles läuft in einer Transaktion: Fehler = nichts gespeichert.
--     Rückgabe: nur {order_id, total_cents, pay_token} (pay_token für create_checkout, 4.10b).
--     Die Bestellung startet mit payment_status 'offen'; der Kundenstatus steigt erst bei
--     bestätigter Zahlung (payment_mark_paid). Fehler: nur ein Code als Meldung
--     (leer, menge, eingabe, adresse, zustimmung, nicht_verfuegbar, bestand,
--      preis_geaendert, zu_viele_bestellungen).
-- ---------------------------------------------------------------------

create or replace function public.place_order(
  p_delivery_mode        text,
  p_email                text,
  p_first_name           text,
  p_last_name            text,
  p_street               text,
  p_postal_code          text,
  p_city                 text,
  p_terms                boolean,
  p_items                jsonb,
  p_expected_total_cents integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Versandwerte in Cent. MÜSSEN zu BRAND in build.py passen (bis shop_settings kommt).
  c_free_ship_cents constant integer := 6900;  -- ab hier kostenlos (Warenwert nach Rabatt)
  c_ship_cents      constant integer := 590;
  c_cool_cents      constant integer := 490;   -- Kühlaufschlag, auch bei Gratisversand
  c_letter_cents    constant integer := 195;   -- Brief per Post (Porto 95 + Karte 60 + Druck 30 + Umschlag 10 Cent), wenn nur Gutscheine
  -- Grenzen gegen Missbrauch (siehe datenmodell.md 4.10a)
  c_max_positions   constant integer := 30;
  c_max_per_email_h constant integer := 3;     -- Bestellungen je E-Mail und Stunde
  c_max_per_10min   constant integer := 30;    -- Bestellungen insgesamt je 10 Minuten

  v_email    text := lower(trim(coalesce(p_email, '')));
  v_first    text := trim(coalesce(p_first_name, ''));
  v_last     text := trim(coalesce(p_last_name, ''));
  v_street   text := trim(coalesce(p_street, ''));
  v_postal   text := trim(coalesce(p_postal_code, ''));
  v_city     text := trim(coalesce(p_city, ''));
  v_items    jsonb;    -- [{product_id, qty}] zusammengefasst (ohne Gutscheine mit freiem Betrag)
  v_vouch    jsonb;    -- Wertgutscheine mit freiem Betrag, je Gutschein eine Position
  v_need     jsonb;    -- [{pid, n}] Bestand, der abgebucht wird (bei Sets die Bestandteile)
  v_subtotal bigint;
  v_cool     boolean;
  v_physical boolean;  -- mindestens ein Artikel, der versendet werden muss (kein Gutschein)
  v_short    boolean;
  v_customer uuid;
  v_percent  integer;
  v_discount integer;
  v_shipping integer;
  v_total    integer;
  v_order_id bigint;
  v_pay_token uuid;
begin
  -- 0. Eingabe prüfen ------------------------------------------------
  if p_delivery_mode is null or p_delivery_mode not in ('versand', 'abholung', 'email') then
    raise exception 'eingabe';
  end if;
  if p_terms is distinct from true then
    raise exception 'zustimmung';
  end if;
  if length(v_email) not between 3 and 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'eingabe';
  end if;
  if length(v_first) not between 1 and 100 or length(v_last) not between 1 and 100
     or length(v_street) > 200 or length(v_city) > 100 then
    raise exception 'eingabe';
  end if;
  if v_postal !~ '^([0-9]{5})?$' then
    raise exception 'adresse';
  end if;
  if p_delivery_mode = 'versand' and (v_street = '' or v_city = '' or v_postal = '') then
    raise exception 'adresse';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'leer';
  end if;
  if jsonb_array_length(p_items) > c_max_positions then
    raise exception 'menge';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
     where not coalesce(jsonb_typeof(e -> 'product_id') = 'string'
                        and (e ->> 'product_id') ~ '^[a-z0-9-]{1,100}$', false)
  ) then
    raise exception 'eingabe';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
     where not coalesce(jsonb_typeof(e -> 'quantity') = 'number'
                        and (e ->> 'quantity') ~ '^[1-9][0-9]?$', false)
  ) then
    raise exception 'menge';
  end if;

  -- Wertgutscheine mit freiem Betrag: Positionen mit amount_cents. Menge 1, ganze Euro von 15 bis 500,
  -- Für und Von Pflicht (bis 60 Zeichen), Nachricht höchstens 200 Zeichen.
  select coalesce(jsonb_agg(e), '[]'::jsonb) into v_vouch
    from jsonb_array_elements(p_items) e
   where e ? 'amount_cents';
  if exists (
    select 1 from jsonb_array_elements(v_vouch) e
     where not coalesce(
           (e ->> 'quantity') = '1'
       and jsonb_typeof(e -> 'amount_cents') = 'number'
       and case when (e ->> 'amount_cents') ~ '^[0-9]{4,5}$'
                then (e ->> 'amount_cents')::integer between 1500 and 50000
                 and (e ->> 'amount_cents')::integer % 100 = 0
                else false end
       and jsonb_typeof(e -> 'voucher_to') = 'string'
       and length(trim(e ->> 'voucher_to')) between 1 and 60
       and jsonb_typeof(e -> 'voucher_from') = 'string'
       and length(trim(e ->> 'voucher_from')) between 1 and 60
       and length(coalesce(e ->> 'voucher_message', '')) <= 200, false)
  ) then
    raise exception 'eingabe';
  end if;

  -- gleiche Produkte zusammenfassen, Summe je Produkt höchstens 99
  select coalesce(jsonb_agg(jsonb_build_object('product_id', s.product_id, 'qty', s.qty)), '[]'::jsonb)
    into v_items
    from (
      select e ->> 'product_id' as product_id,
             sum((e ->> 'quantity')::integer)::integer as qty
        from jsonb_array_elements(p_items) e
       where not (e ? 'amount_cents')
       group by 1
    ) s;
  if exists (
    select 1 from jsonb_to_recordset(v_items) as i(product_id text, qty integer) where i.qty > 99
  ) then
    raise exception 'menge';
  end if;

  -- Bremse gegen Massenbestellungen. Die Sperre schaltet gleichzeitige Bestellungen
  -- hintereinander, damit die Zählung stimmt.
  perform pg_advisory_xact_lock(hashtext('place_order'));
  if (select count(*) from public.orders o
       where lower(o.email) = v_email and o.created_at > now() - interval '1 hour') >= c_max_per_email_h
     or (select count(*) from public.orders o
          where o.created_at > now() - interval '10 minutes') >= c_max_per_10min then
    raise exception 'zu_viele_bestellungen';
  end if;

  -- 1. Bestand, der abgebucht wird: Einzelprodukt = es selbst, Set = seine Bestandteile
  select jsonb_agg(jsonb_build_object('pid', t.pid, 'n', t.n))
    into v_need
    from (
      select s.pid, sum(s.n)::integer as n
        from (
          select p.id as pid, i.qty as n
            from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
            join public.products p on p.id = i.product_id and not p.is_bundle and not p.is_voucher
          union all
          select bi.product_id, i.qty * bi.quantity
            from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
            join public.bundle_items bi on bi.bundle_id = i.product_id
        ) s
       group by s.pid
    ) t;

  -- betroffene Produktzeilen sperren (feste Reihenfolge gegen Deadlocks), erst danach prüfen
  perform 1
     from public.products p
    where p.id in (select i.product_id from jsonb_to_recordset(v_items) as i(product_id text, qty integer))
       or p.id in (select x.pid from jsonb_to_recordset(v_need) as x(pid text, n integer))
    order by p.id
      for update;

  -- Alle Produkte müssen es geben und aktiv sein; ein Set braucht einen Inhalt.
  if (select count(*)
        from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
        join public.products p on p.id = i.product_id and p.active)
     <> jsonb_array_length(v_items) then
    raise exception 'nicht_verfuegbar';
  end if;
  -- freier Betrag gibt es nur bei aktiven Wertgutscheinen
  if exists (
    select 1 from jsonb_array_elements(v_vouch) e
     where not exists (select 1 from public.products p
                        where p.id = e ->> 'product_id' and p.active and p.is_voucher)
  ) then
    raise exception 'nicht_verfuegbar';
  end if;
  if exists (
    select 1
      from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
      join public.products p on p.id = i.product_id and p.is_bundle
     where not exists (select 1 from public.bundle_items bi where bi.bundle_id = p.id)
  ) then
    raise exception 'nicht_verfuegbar';
  end if;

  -- Preis aus der Datenbank (nie aus dem Browser)
  select coalesce(sum(i.qty::bigint * p.price_cents), 0)
    into v_subtotal
    from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
    join public.products p on p.id = i.product_id;
  -- dazu die Wertgutscheine mit freiem Betrag (Betrag aus der Prüfung oben)
  v_subtotal := v_subtotal + coalesce((
    select sum((e ->> 'amount_cents')::bigint) from jsonb_array_elements(v_vouch) e
  ), 0);

  -- Nur Gutscheine im Warenkorb? Dann gibt es nichts zu versenden.
  select coalesce(bool_or(not p.is_voucher), false)
    into v_physical
    from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
    join public.products p on p.id = i.product_id;

  -- Kühlware und Bestand
  select coalesce(bool_or(p.cool), false), coalesce(bool_or(p.stock < x.n), false)
    into v_cool, v_short
    from jsonb_to_recordset(v_need) as x(pid text, n integer)
    join public.products p on p.id = x.pid;
  if v_short then
    raise exception 'bestand';
  end if;

  -- 2. Rabatt: nur für Angemeldete mit Profil, Gäste 0 % ---------------------
  v_customer := (select pr.id from public.profiles pr where pr.id = (select auth.uid()));
  v_percent := coalesce((
    select d.percent
      from public.profiles pr
      join public.discounts d on d.id = pr.discount_id
     where pr.id = v_customer
  ), 0);
  v_discount := round(v_subtotal * v_percent / 100.0)::integer;

  -- 3. Versand nach Warenwert NACH Rabatt; Abholung 0 € ----------------------
  if p_delivery_mode = 'email' and v_physical then
    raise exception 'eingabe';   -- E-Mail-Zustellung gibt es nur für reine Gutschein-Bestellungen
  end if;
  if p_delivery_mode = 'abholung' then
    v_shipping := 0;
  elsif not v_physical then
    -- nur Gutscheine: per E-Mail kostenlos, per Post (Brief) die Brief-Kosten
    v_shipping := case when p_delivery_mode = 'versand' then c_letter_cents else 0 end;
  else
    v_shipping := case when v_subtotal - v_discount >= c_free_ship_cents then 0 else c_ship_cents end
                  + case when v_cool then c_cool_cents else 0 end;
  end if;
  v_total := (v_subtotal - v_discount)::integer + v_shipping;

  -- Hat sich der Preis seit der Anzeige im Shop geändert? Dann nichts speichern.
  if p_expected_total_cents is not null and p_expected_total_cents <> v_total then
    raise exception 'preis_geaendert';
  end if;

  -- 4. Speichern ---------------------------------------------------------
  insert into public.orders (
    customer_id, delivery_mode, email, first_name, last_name,
    street, postal_code, city,
    subtotal_cents, discount_percent, discount_cents, shipping_cents, total_cents,
    terms_accepted_at
  ) values (
    v_customer, p_delivery_mode, v_email, v_first, v_last,
    v_street, v_postal, v_city,
    v_subtotal::integer, v_percent, v_discount, v_shipping, v_total,
    now()
  )
  returning id, pay_token into v_order_id, v_pay_token;

  insert into public.order_items (order_id, product_id, quantity, unit_price_cents)
  select v_order_id, i.product_id, i.qty, p.price_cents
    from jsonb_to_recordset(v_items) as i(product_id text, qty integer)
    join public.products p on p.id = i.product_id;

  -- Wertgutscheine mit freiem Betrag: je Gutschein eine Position mit Für, Von, Nachricht
  insert into public.order_items (order_id, product_id, quantity, unit_price_cents,
                                  voucher_to, voucher_from, voucher_message)
  select v_order_id, e ->> 'product_id', 1, (e ->> 'amount_cents')::integer,
         trim(e ->> 'voucher_to'), trim(e ->> 'voucher_from'),
         nullif(trim(coalesce(e ->> 'voucher_message', '')), '')
    from jsonb_array_elements(v_vouch) e;

  -- 4b. Kundenstatus: steigt erst nach bestätigter Zahlung (payment_mark_paid, 4.10b)

  -- 5. Bestand verringern (die Prüfregel stock >= 0 ist das Sicherheitsnetz) --
  update public.products p
     set stock = p.stock - x.n
    from jsonb_to_recordset(v_need) as x(pid text, n integer)
   where p.id = x.pid;

  return jsonb_build_object('order_id', v_order_id, 'total_cents', v_total, 'pay_token', v_pay_token);
end;
$$;

revoke all on function public.place_order(text, text, text, text, text, text, text, boolean, jsonb, integer) from public;
grant execute on function public.place_order(text, text, text, text, text, text, text, boolean, jsonb, integer)
  to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4d. Bestellung stornieren (Bestand zurückbuchen), Recht "bestellungen"
--     Nur aus dem Status 'eingegangen'. Bei Sets werden die Bestandteile nach der
--     AKTUELLEN Zusammensetzung zurückgebucht (Grenze: Wurde der Inhalt eines Korbs
--     nach der Bestellung geändert, weicht die Rückbuchung davon ab).
--     Der Trigger darunter erlaubt 'storniert' nur über diese Funktion.
-- ---------------------------------------------------------------------

-- Bestand einer Bestellung zurückbuchen (Sets: Bestandteile). Gemeinsamer Baustein von
-- admin_cancel_order und payment_release; nur intern, niemand ruft ihn direkt auf.
create or replace function public.restock_order(p_order_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_need jsonb;
begin
  select jsonb_agg(jsonb_build_object('pid', t.pid, 'n', t.n))
    into v_need
    from (
      select s.pid, sum(s.n)::integer as n
        from (
          select oi.product_id as pid, oi.quantity as n
            from public.order_items oi
            join public.products p on p.id = oi.product_id and not p.is_bundle and not p.is_voucher
           where oi.order_id = p_order_id
          union all
          select bi.product_id, oi.quantity * bi.quantity
            from public.order_items oi
            join public.bundle_items bi on bi.bundle_id = oi.product_id
           where oi.order_id = p_order_id
        ) s
       group by s.pid
    ) t;

  perform 1
     from public.products p
    where p.id in (select x.pid from jsonb_to_recordset(v_need) as x(pid text, n integer))
    order by p.id
      for update;

  update public.products p
     set stock = p.stock + x.n
    from jsonb_to_recordset(v_need) as x(pid text, n integer)
   where p.id = x.pid;
end;
$$;

revoke all on function public.restock_order(bigint) from public, anon, authenticated;

create or replace function public.admin_cancel_order(p_order_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not public.has_permission('bestellungen') then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;

  select o.status into v_status from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception 'nicht_gefunden';
  end if;
  if v_status = 'storniert' then
    raise exception 'bereits_storniert';
  end if;
  if v_status <> 'eingegangen' then
    raise exception 'nicht_stornierbar';
  end if;

  perform public.restock_order(p_order_id);

  perform set_config('app.allow_cancel', 'on', true);  -- nur für diese Transaktion
  update public.orders set status = 'storniert' where id = p_order_id;
end;
$$;

revoke all on function public.admin_cancel_order(bigint) from public, anon;
grant execute on function public.admin_cancel_order(bigint) to authenticated;

-- Status 'storniert' nur über admin_cancel_order (sonst bliebe der Bestand abgebucht);
-- aus 'storniert' gibt es keinen Weg zurück (sonst würde doppelt zurückgebucht).
create or replace function public.guard_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if old.status = 'storniert' then
      raise exception 'bereits_storniert';
    end if;
    if new.status = 'storniert'
       and coalesce(current_setting('app.allow_cancel', true), '') <> 'on' then
      raise exception 'storno_nur_ueber_funktion';
    end if;
    -- versendet wird nur, was bezahlt ist (datenmodell.md 4.10b)
    if new.status = 'versendet' and new.payment_status not in ('bezahlt', 'ohne_zahlung') then
      raise exception 'nicht_bezahlt';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_order_status() from public, anon, authenticated;

drop trigger if exists orders_status_guard on public.orders;
create trigger orders_status_guard
  before update of status on public.orders
  for each row execute function public.guard_order_status();

-- ---------------------------------------------------------------------
-- 4d2. Bezahlung (Stripe Checkout, datenmodell.md 4.10b)
--      Diese Funktionen ruft NUR die Edge Function mit dem Dienstschlüssel
--      (Rolle service_role) auf, nie der Browser. Beide sind idempotent:
--      Stripe darf dasselbe Ereignis mehrfach schicken.
-- ---------------------------------------------------------------------

-- Zahlung bestätigt (Ereignis checkout.session.completed mit Status "paid").
-- Fehler: nicht_gefunden, zahlart, bereits_storniert (Zahlung kam nach der Freigabe:
-- manuell in Stripe erstatten), nicht_offen.
create or replace function public.payment_mark_paid(p_order_id bigint, p_method text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay      text;
  v_status   text;
  v_customer uuid;
begin
  if p_method is null or p_method not in ('card', 'paypal', 'sepa_debit') then
    raise exception 'zahlart';
  end if;

  select o.payment_status, o.status, o.customer_id
    into v_pay, v_status, v_customer
    from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception 'nicht_gefunden';
  end if;
  if v_pay = 'bezahlt' then
    return;                                  -- schon verbucht (doppeltes Ereignis)
  end if;
  if v_status = 'storniert' then
    raise exception 'bereits_storniert';
  end if;
  if v_pay <> 'offen' then
    raise exception 'nicht_offen';
  end if;

  update public.orders
     set payment_status = 'bezahlt', payment_method = p_method, paid_at = now()
   where id = p_order_id;

  -- Kundenstatus steigt erst jetzt (Gäste: v_customer ist leer, nichts passiert)
  perform public.refresh_customer_status(v_customer);
end;
$$;

-- Zahlung gescheitert oder Sitzung abgelaufen: Bestellung stornieren, Bestand zurück.
-- Nur aus 'offen'; ist die Bestellung schon bezahlt oder freigegeben, passiert nichts.
create or replace function public.payment_release(p_order_id bigint, p_new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay text;
begin
  if p_new_status is null or p_new_status not in ('fehlgeschlagen', 'abgelaufen') then
    raise exception 'eingabe';
  end if;

  select o.payment_status into v_pay from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception 'nicht_gefunden';
  end if;
  if v_pay <> 'offen' then
    return;
  end if;

  perform public.restock_order(p_order_id);
  perform set_config('app.allow_cancel', 'on', true);  -- nur für diese Transaktion
  update public.orders
     set status = 'storniert', payment_status = p_new_status
   where id = p_order_id;
end;
$$;

-- Sicherheitsnetz (pg_cron, Abschnitt 7): unbezahlte Bestellungen nach 45 Minuten freigeben,
-- falls der Webhook ausfällt. Die Stripe-Sitzung läuft nach 30 Minuten ab.
create or replace function public.payment_expire_stale()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_n  integer := 0;
begin
  for v_id in
    select o.id from public.orders o
     where o.payment_status = 'offen' and o.created_at < now() - interval '45 minutes'
     order by o.id
  loop
    perform public.payment_release(v_id, 'abgelaufen');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke all on function public.payment_mark_paid(bigint, text)    from public, anon, authenticated;
revoke all on function public.payment_release(bigint, text)      from public, anon, authenticated;
revoke all on function public.payment_expire_stale()             from public, anon, authenticated;
grant execute on function public.payment_mark_paid(bigint, text) to service_role;
grant execute on function public.payment_release(bigint, text)   to service_role;

-- ---------------------------------------------------------------------
-- 4e. Mitarbeiter und Bestand
-- ---------------------------------------------------------------------

-- Admin macht ein Konto zum Mitarbeiter (mit Rechten) oder wieder zum Kunden.
--   * nur Admins; nie die eigene Rolle (sonst könnte sich der letzte Admin aussperren)
--   * Admins lassen sich hier nicht ändern (nur im SQL Editor)
--   * kunde = alle Rechte weg; mitarbeiter = Rabatt weg (Mitarbeiter sind keine Kunden)
-- Fehlercodes: eigene_rolle, admin_nur_sql, eingabe, nicht_gefunden
create or replace function public.admin_set_staff(
  p_profile_id  uuid,
  p_role        text,
  p_permissions text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_role text;
  v_perms    text[] := coalesce(p_permissions, '{}');
begin
  if not public.is_admin() then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  if p_profile_id = (select auth.uid()) then
    raise exception 'eigene_rolle';
  end if;
  if p_role is null or p_role not in ('kunde', 'mitarbeiter')
     or not (v_perms <@ array['produkte', 'bestand', 'bestellungen', 'bewertungen']::text[]) then
    raise exception 'eingabe';
  end if;

  select pr.role into v_old_role from public.profiles pr where pr.id = p_profile_id for update;
  if not found then
    raise exception 'nicht_gefunden';
  end if;
  if v_old_role = 'admin' then
    raise exception 'admin_nur_sql';
  end if;

  if p_role = 'kunde' then
    v_perms := '{}';
  end if;

  delete from public.staff_permissions sp
   where sp.profile_id = p_profile_id and not (sp.permission = any (v_perms));
  insert into public.staff_permissions (profile_id, permission, granted_by)
  select p_profile_id, x.perm, (select auth.uid())
    from (select distinct unnest(v_perms) as perm) x
  on conflict (profile_id, permission) do nothing;

  update public.profiles pr
     set role = p_role,
         discount_id = case when p_role = 'mitarbeiter' then null else pr.discount_id end
   where pr.id = p_profile_id
     and (pr.role is distinct from p_role or (p_role = 'mitarbeiter' and pr.discount_id is not null));
end;
$$;

revoke all on function public.admin_set_staff(uuid, text, text[]) from public, anon;
grant execute on function public.admin_set_staff(uuid, text, text[]) to authenticated;

-- Bestandsliste für die Verwaltung (Recht "bestand"): alle Einzelprodukte mit
-- Meldebestand, die nachzubestellenden zuerst.
create or replace function public.staff_stock()
returns table (id text, name text, active boolean, stock integer, reorder_level integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('bestand') then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  return query
    select p.id, p.name, p.active, p.stock, p.reorder_level
      from public.products p
     where not p.is_bundle and not p.is_voucher
     order by (p.stock <= p.reorder_level) desc, p.name;
end;
$$;

revoke all on function public.staff_stock() from public, anon;
grant execute on function public.staff_stock() to authenticated;

-- Bestand ändern (Recht "bestand"): Plus = Wareneingang, Minus = Korrektur (z. B. Bruch).
-- Der einzige Weg für die Verwaltung; die Spalte stock hat kein Schreibrecht (Abschnitt 5).
-- Rückgabe: neuer Bestand. Fehlercodes: menge, nicht_gefunden, bestand_negativ
create or replace function public.staff_adjust_stock(p_product_id text, p_change integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
begin
  if not public.has_permission('bestand') then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  if p_change is null or p_change = 0 or abs(p_change) > 100000 then
    raise exception 'menge';
  end if;
  begin
    update public.products p
       set stock = p.stock + p_change
     where p.id = p_product_id and not p.is_bundle and not p.is_voucher
    returning p.stock into v_stock;
  exception when check_violation then
    raise exception 'bestand_negativ';
  end;
  if v_stock is null then
    raise exception 'nicht_gefunden';
  end if;
  return v_stock;
end;
$$;

revoke all on function public.staff_adjust_stock(text, integer) from public, anon;
grant execute on function public.staff_adjust_stock(text, integer) to authenticated;

-- Neue Einzelprodukte starten mit Bestand 0 (die Spalte stock darf die Verwaltung
-- beim Anlegen nicht setzen; Wareneingang danach über staff_adjust_stock).
create or replace function public.products_default_stock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.is_bundle and not new.is_voucher and new.stock is null then
    new.stock := 0;
  end if;
  return new;
end;
$$;

revoke all on function public.products_default_stock() from public, anon, authenticated;

drop trigger if exists products_default_stock on public.products;
create trigger products_default_stock
  before insert on public.products
  for each row execute function public.products_default_stock();

-- ---------------------------------------------------------------------
-- 4f. Änderungsprotokoll (audit_log)
--     Ein Trigger je Tabelle. Erfasst werden nur Änderungen von Admins und
--     Mitarbeitern (Verkäufe über place_order und der SQL Editor nicht).
--     Argument 1: Schlüsselspalten (mit Komma), Argument 2 (optional): nur
--     diese Spalten protokollieren - so kommen nie Name, Adresse oder E-Mail hinein.
-- ---------------------------------------------------------------------

create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old     jsonb;
  v_new     jsonb;
  v_row     jsonb;
  v_changes jsonb;
  v_only    text[];
begin
  if (select auth.uid()) is null or not public.is_staff() then
    return null;
  end if;
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  if tg_nargs > 1 then
    v_only := string_to_array(tg_argv[1], ',');
  end if;

  if tg_op = 'UPDATE' then
    -- nur geänderte Felder, jeweils alt und neu
    select jsonb_object_agg(n.key, jsonb_build_object('alt', v_old -> n.key, 'neu', n.value))
      into v_changes
      from jsonb_each(v_new) n
     where n.value is distinct from v_old -> n.key
       and (v_only is null or n.key = any (v_only));
    if v_changes is null then
      return null;   -- nichts Relevantes geändert
    end if;
  else
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into v_changes
      from jsonb_each(v_row) e
     where v_only is null or e.key = any (v_only);
  end if;

  insert into public.audit_log (actor_id, action, table_name, record_id, changes)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    (select string_agg(v_row ->> k.col, ':' order by k.nr)
       from unnest(string_to_array(tg_argv[0], ',')) with ordinality as k(col, nr)),
    v_changes
  );
  return null;
end;
$$;

revoke all on function public.audit_row() from public, anon, authenticated;

drop trigger if exists audit_products on public.products;
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_row('id');
drop trigger if exists audit_categories on public.categories;
create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.audit_row('id');
drop trigger if exists audit_regions on public.regions;
create trigger audit_regions after insert or update or delete on public.regions
  for each row execute function public.audit_row('id');
drop trigger if exists audit_discounts on public.discounts;
create trigger audit_discounts after insert or update or delete on public.discounts
  for each row execute function public.audit_row('id');
drop trigger if exists audit_reviews on public.reviews;
create trigger audit_reviews after insert or update or delete on public.reviews
  for each row execute function public.audit_row('id');
drop trigger if exists audit_staff_permissions on public.staff_permissions;
create trigger audit_staff_permissions after insert or update or delete on public.staff_permissions
  for each row execute function public.audit_row('profile_id,permission');
-- Profile: nur Rolle, Status, Rabatt (nie Name oder Adresse)
drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after update of role, customer_status, discount_id on public.profiles
  for each row execute function public.audit_row('id', 'role,customer_status,discount_id');
-- Bestellungen: nur der Status (nie Name, Adresse, E-Mail)
drop trigger if exists audit_orders on public.orders;
create trigger audit_orders after update of status on public.orders
  for each row execute function public.audit_row('id', 'status');

-- Galos Wissen: jede Änderung mit alt und neu (so lässt sich ein Fehler nachlesen und zurücknehmen)
drop trigger if exists audit_chat_knowledge on public.chat_knowledge;
create trigger audit_chat_knowledge after insert or update or delete on public.chat_knowledge
  for each row execute function public.audit_row('id');

-- ---------------------------------------------------------------------
-- 4j. Bilder hochladen (Verwaltung, Reiter "Bilder"; datenmodell.md 4.5)
--     Die Datei liegt im öffentlichen Speicher (Storage-Bucket "product-images"), Alt-Text und
--     Bildnachweis in der Tabelle images. Recht "produkte" (wie der Rest des Katalogs).
--     Der Browser verkleinert das Bild vorher (3:4, WebP), darum 1 MB Grenze und nur image/webp.
--     path = <kurzname>.webp, path_small = <kurzname>-s.webp (180x240); products.img = <kurzname>.
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 1048576, array['image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/webp'];

-- Lesen darf jeder über die öffentliche Adresse (Bucket ist öffentlich). Hier nur die Rechte der
-- Verwaltung: anlegen und löschen (kein Überschreiben: der Dateiname bleibt für immer dasselbe Bild).
drop policy if exists product_images_obj_select on storage.objects;
create policy product_images_obj_select on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (select public.has_permission('produkte')));
drop policy if exists product_images_obj_insert on storage.objects;
create policy product_images_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.has_permission('produkte')));
drop policy if exists product_images_obj_delete on storage.objects;
create policy product_images_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select public.has_permission('produkte')));

-- Prüfregeln: Dateinamen, Alt-Text Pflicht, Bildnachweis Pflicht (außer "Herkunft noch offen")
alter table public.images drop constraint if exists images_path_format;
alter table public.images add constraint images_path_format
  check (path ~ '^[a-z0-9-]{1,100}\.webp$' and (path_small is null or path_small ~ '^[a-z0-9-]{1,100}-s\.webp$'));
alter table public.images drop constraint if exists images_alt_required;
alter table public.images add constraint images_alt_required
  check (length(btrim(alt)) >= 1);
alter table public.images drop constraint if exists images_credit_required;
alter table public.images add constraint images_credit_required
  check (credit_open or (length(btrim(coalesce(author, ''))) >= 1 and length(btrim(coalesce(license, ''))) >= 1));

-- Ein Bild, das noch ein Produkt benutzt, lässt sich nicht löschen (sonst gäbe es ein kaputtes Bild im Shop)
create or replace function public.images_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.products p where p.img = regexp_replace(old.path, '\.webp$', '')) then
    raise exception 'bild_in_benutzung';
  end if;
  return old;
end;
$$;
revoke all on function public.images_guard_delete() from public, anon, authenticated;
drop trigger if exists images_guard_delete on public.images;
create trigger images_guard_delete before delete on public.images
  for each row execute function public.images_guard_delete();

drop trigger if exists audit_images on public.images;
create trigger audit_images after insert or update or delete on public.images
  for each row execute function public.audit_row('id');


-- ---------------------------------------------------------------------
-- 4g. Statistik: Ereignis eintragen (jeder) und auswerten (nur Admin)
--     Der Browser sendet nur nach "Annehmen" im Banner (assets/js/track.js).
--     track_event prüft jeden Wert und verwirft Ungültiges still (kein Fehler,
--     damit der Shop nie wegen der Statistik hängt). Kein Tabellenrecht insert.
--     purchase, view_cart und begin_checkout tragen keinen Betrag und keine
--     Artikel (sonst ließe sich das Ereignis einer Bestellung zuordnen).
-- ---------------------------------------------------------------------

-- alte Fassung (mit Artikelliste) entfernen, sonst bliebe sie als Überladung
drop function if exists public.track_event(uuid, text, text, text, integer, integer, jsonb, boolean);
-- Fassung ohne A/B-Test entfernen (sonst zwei Überladungen, PostgREST wüsste nicht, welche)
drop function if exists public.track_event(uuid, text, text, text, integer, integer, boolean);

create or replace function public.track_event(
  p_session     uuid,
  p_name        text,
  p_path        text,
  p_product     text    default null,
  p_quantity    integer default null,
  p_value_cents integer default null,
  p_has_results boolean default null,
  p_test        text    default null,
  p_variant     text    default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_product text;
  v_quantity integer;
  v_value   integer;
begin
  -- Admin und Mitarbeiter nicht zählen (falls eine Anmeldung mitgeschickt wird)
  if public.is_staff() then
    return;
  end if;

  if p_session is null or p_name is null or p_path is null then
    return;
  end if;
  if p_name not in ('page_view', 'view_item', 'add_to_cart', 'remove_from_cart',
                    'view_cart', 'purchase', 'begin_checkout', 'add_to_wishlist',
                    'search') then
    return;
  end if;
  -- nur echte Seiten des Shops (Positivliste, gleiche Regel wie events_path_check)
  if length(p_path) > 200 or p_path !~ '^(/alma-iberica-shop)?/((index|shop|product|cart|checkout|search|gifts|gutschein|account|terms|privacy|imprint|withdrawal|shipping|faq|contact|accessibility|credits)\.html)?$' then
    return;
  end if;

  -- A/B-Test: nur laufende Tests (Positivliste) und nur A oder B. Test und Variante
  -- gehören zusammen; sonst wird das ganze Ereignis verworfen.
  -- Test beenden: Nummer hier entfernen. Neuer Test: Nummer ergänzen.
  if p_test is not null or p_variant is not null then
    if p_test is null or p_variant is null
       or p_test not in ('t1')
       or p_variant not in ('A', 'B') then
      return;
    end if;
  end if;

  -- Speicherbremse: Ist die Tabelle größer als 50 MB, wird nichts mehr angenommen
  -- (sonst könnte jemand mit Massen-Aufrufen den Datenbankspeicher füllen und den
  -- Shop lahmlegen). pg_total_relation_size liest nur die Dateigröße und ist billig.
  if pg_catalog.pg_total_relation_size('public.events'::regclass) > 50 * 1024 * 1024 then
    return;
  end if;

  -- Missbrauchsschutz: höchstens 60 Ereignisse je Sitzung und Minute,
  -- höchstens 300 insgesamt je Minute (gegen ständig neue Sitzungsnummern)
  if (select count(*) from public.events
      where session_id = p_session and created_at > now() - interval '1 minute') >= 60 then
    return;
  end if;
  if (select count(*) from public.events
      where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;

  -- Produkt nur bei Produkt-Ereignissen und nur, wenn es ein aktives Produkt gibt
  if p_name in ('view_item', 'add_to_cart', 'remove_from_cart', 'add_to_wishlist') then
    if p_product is not null and length(p_product) <= 100 then
      select pr.id into v_product
        from public.products pr
       where pr.id = p_product and pr.active;
    end if;
    if v_product is null then
      return;
    end if;
  end if;

  -- Menge nur beim Ein- und Auslegen, Betrag nur bei Produkt-Ereignissen
  -- (nie bei purchase, view_cart, begin_checkout: der Wert wäre fast die Bestellsumme)
  if p_name in ('add_to_cart', 'remove_from_cart') and p_quantity between 1 and 999 then
    v_quantity := p_quantity;
  end if;
  if p_name in ('view_item', 'add_to_cart', 'remove_from_cart')
     and p_value_cents between 0 and 10000000 then
    v_value := p_value_cents;
  end if;

  insert into public.events (session_id, name, path, product_id, quantity,
                             value_cents, has_results, test_id, variant)
  values (
    p_session,
    p_name,
    p_path,
    v_product,
    v_quantity,
    v_value,
    case when p_name = 'search' then p_has_results end,
    p_test,
    p_variant
  );
end;
$$;

revoke all on function public.track_event(uuid, text, text, text, integer, integer, boolean, text, text) from public;
grant execute on function public.track_event(uuid, text, text, text, integer, integer, boolean, text, text)
  to anon, authenticated;

-- Auswertung für den Tab "Statistik": nur der Admin. Die Datenbank rechnet,
-- der Browser zeigt nur an.
--   * Quoten und Trichter: aus den Ereignissen, je Sitzung, in Prozent mit einer
--     Nachkommastelle (leer, wenn die Grundlage 0 ist).
--   * Bestellungen, Umsatz und "bestellt je Produkt": aus orders und order_items
--     (nicht storniert), NICHT aus events: Ereignisse kann jeder senden und damit
--     fälschen, echte Bestellungen legt nur place_order an.
-- Höchstens die letzten 30 Tage. Nebenbei werden ältere Ereignisse gelöscht
-- (zweite Sicherung zum Aufräum-Job). Aufruf nur per POST (rpc-Standard), weil
-- die Funktion löscht; ein GET-Aufruf liefe in einer Nur-Lesen-Transaktion.
create or replace function public.admin_stats(p_days integer default 30)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_days   integer := least(greatest(coalesce(p_days, 30), 1), 30);
  v_from   timestamptz;
  v_totals jsonb;
  v_prod   jsonb;
  v_ab     jsonb;
  v_chat   jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  v_from := now() - make_interval(days => v_days);
  delete from public.events where created_at < now() - interval '30 days';

  with e as (
    select * from public.events where created_at >= v_from
  ), s as (
    select session_id,
           bool_or(name = 'add_to_cart')    as carted,
           bool_or(name = 'view_cart')      as viewed_cart,
           bool_or(name = 'begin_checkout') as checkout,
           bool_or(name = 'purchase')       as bought
      from e group by session_id
  ), k as (
    select count(*)                                      as sessions,
           count(*) filter (where carted)                as s_cart,
           count(*) filter (where viewed_cart)           as s_viewcart,
           count(*) filter (where checkout)              as s_checkout,
           count(*) filter (where bought)                as s_bought,
           count(*) filter (where carted and not bought) as s_abandoned
      from s
  )
  select jsonb_build_object(
    'days',               v_days,
    'sessions',           k.sessions,
    'page_views',         (select count(*) from e where name = 'page_view'),
    'item_views',         (select count(*) from e where name = 'view_item'),
    'sessions_cart',      k.s_cart,
    'sessions_viewcart',  k.s_viewcart,
    'sessions_checkout',  k.s_checkout,
    'sessions_purchase',  k.s_bought,
    'sessions_abandoned', k.s_abandoned,
    'cart_rate',          case when k.sessions > 0 then round(100.0 * k.s_cart / k.sessions, 1) end,
    'purchase_rate',      case when k.sessions > 0 then round(100.0 * k.s_bought / k.sessions, 1) end,
    'abandon_rate',       case when k.s_cart > 0 then round(100.0 * k.s_abandoned / k.s_cart, 1) end,
    'orders',             (select count(*) from public.orders o
                            where o.created_at >= v_from and o.status <> 'storniert'
                              and o.payment_status in ('bezahlt', 'ohne_zahlung')),
    'revenue_cents',      (select coalesce(sum(o.total_cents), 0) from public.orders o
                            where o.created_at >= v_from and o.status <> 'storniert'
                              and o.payment_status in ('bezahlt', 'ohne_zahlung')),
    'wishlist_adds',      (select count(*) from e where name = 'add_to_wishlist'),
    'searches',           (select count(*) from e where name = 'search'),
    'searches_empty',     (select count(*) from e where name = 'search' and has_results is false),
    'events_total',       (select count(*) from e)
  )
  into v_totals
  from k;

  with e as (
    select * from public.events where created_at >= v_from
  ), pv as (
    select product_id,
           count(*) filter (where name = 'view_item')                     as views,
           coalesce(sum(quantity) filter (where name = 'add_to_cart'), 0) as added,
           count(*) filter (where name = 'add_to_wishlist')               as wished
      from e where product_id is not null group by product_id
  ), po as (
    select oi.product_id, sum(oi.quantity) as ordered
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
     where o.created_at >= v_from and o.status <> 'storniert'
       and o.payment_status in ('bezahlt', 'ohne_zahlung')
     group by oi.product_id
  ), ids as (
    select product_id from pv union select product_id from po
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',      p.id,
           'name',    p.name,
           'views',   coalesce(pv.views, 0),
           'added',   coalesce(pv.added, 0),
           'ordered', coalesce(po.ordered, 0),
           'wished',  coalesce(pv.wished, 0))
         order by coalesce(pv.views, 0) desc, coalesce(po.ordered, 0) desc, p.name), '[]'::jsonb)
    into v_prod
    from ids
    join public.products p on p.id = ids.product_id
    left join pv on pv.product_id = p.id
    left join po on po.product_id = p.id;

  -- A/B-Tests: je Test und Variante die Quoten je Sitzung (nur aus events, kein
  -- Umsatz je Variante). Die Entscheidung "B gewinnt" trifft der Mensch erst bei
  -- erreichter Stichprobe; hier stehen nur Zahlen.
  with t as (
    select test_id, variant, session_id,
           bool_or(name = 'add_to_cart')    as carted,
           bool_or(name = 'view_cart')      as viewed_cart,
           bool_or(name = 'begin_checkout') as checkout,
           bool_or(name = 'purchase')       as bought
      from public.events
     where created_at >= v_from and test_id is not null
     group by test_id, variant, session_id
  ), g as (
    select test_id, variant,
           count(*)                                      as sessions,
           count(*) filter (where carted)                as s_cart,
           count(*) filter (where viewed_cart)           as s_viewcart,
           count(*) filter (where checkout)              as s_checkout,
           count(*) filter (where bought)                as s_bought,
           count(*) filter (where carted and not bought) as s_abandoned
      from t group by test_id, variant
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'test_id',            g.test_id,
           'variant',            g.variant,
           'sessions',           g.sessions,
           'sessions_cart',      g.s_cart,
           'sessions_viewcart',  g.s_viewcart,
           'sessions_checkout',  g.s_checkout,
           'sessions_purchase',  g.s_bought,
           'sessions_abandoned', g.s_abandoned,
           'cart_rate',          round(100.0 * g.s_cart / g.sessions, 1),
           'purchase_rate',      round(100.0 * g.s_bought / g.sessions, 1),
           'abandon_rate',       case when g.s_cart > 0 then round(100.0 * g.s_abandoned / g.s_cart, 1) end)
         order by g.test_id, g.variant), '[]'::jsonb)
    into v_ab
    from g;

  -- Chat-Zahlen für die Karten "Chat-Fragen" und "Chat-Kosten" (Abschnitt "Weitere Zahlen"):
  -- aus chat_usage und chat_token_usage (alle Fragen, auch ohne Haken), NICHT aus events.
  v_chat := public.chat_period_totals(v_days);

  return v_totals || jsonb_build_object(
    'products', v_prod, 'ab', v_ab,
    'chat_questions', v_chat -> 'questions',
    'chat_cost_usd', v_chat -> 'cost_usd',
    'chat_cost_partial', v_chat -> 'cost_partial');
end;
$$;

revoke all on function public.admin_stats(integer) from public, anon;
grant execute on function public.admin_stats(integer) to authenticated;

-- Alle Statistikdaten löschen (nur Admin). Löscht UND protokolliert in einem Schritt:
-- audit_log bekommt eine Zeile (table_name 'events', record_id 'alle', changes.anzahl).
-- Direktes Löschen auf events ist gesperrt (siehe Abschnitt 5/6), damit nichts ohne Spur geht.
create or replace function public.admin_clear_events()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  delete from public.events where true;
  get diagnostics v_count = row_count;
  insert into public.audit_log (actor_id, action, table_name, record_id, changes)
  values ((select auth.uid()), 'delete', 'events', 'alle', jsonb_build_object('anzahl', v_count));
  return v_count;
end;
$$;

revoke all on function public.admin_clear_events() from public, anon;
grant execute on function public.admin_clear_events() to authenticated;

-- ---------------------------------------------------------------------
-- 4h. Chatbot Galo: Tagesbremse und Speicherbremse
--     chat_budget_take(p_max): zählt die Fragen des Tages (Tag nach deutscher Zeit) um 1
--     hoch und liefert true, solange das Tageslimit p_max noch nicht erreicht ist, sonst
--     false (dann sagt Galo, dass er heute heiser ist). Atomar: zwei gleichzeitige Fragen
--     können das Limit nicht überschreiten. Aufrufen darf sie NUR die Edge Function "chat"
--     (service_role), nie ein Browser.
-- ---------------------------------------------------------------------

create or replace function public.chat_budget_take(p_max integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_calls integer;
begin
  if p_max is null or p_max < 1 then
    return false;
  end if;
  insert into public.chat_usage as u (day, calls)
  values ((now() at time zone 'Europe/Berlin')::date, 1)
  on conflict (day) do update
    set calls = u.calls + 1
    where u.calls < p_max
  returning u.calls into v_calls;
  return v_calls is not null;   -- kein Ergebnis = Limit war schon erreicht
end;
$$;

revoke all on function public.chat_budget_take(integer) from public, anon, authenticated;
grant execute on function public.chat_budget_take(integer) to service_role;

-- Speicherbremse (wie bei events): Ist chat_messages größer als 50 MB, wird nichts mehr
-- gespeichert. Die Antwort des Chatbots läuft trotzdem weiter (die Funktion ignoriert das).
create or replace function public.chat_messages_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.pg_total_relation_size('public.chat_messages'::regclass) > 50 * 1024 * 1024 then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function public.chat_messages_guard() from public, anon, authenticated;

drop trigger if exists chat_messages_guard on public.chat_messages;
create trigger chat_messages_guard before insert on public.chat_messages
  for each row execute function public.chat_messages_guard();

-- 15.12.2026 (datenmodell.md 4.16): Spracheingabe. NUR Transkripte, nie Audio (keine Audio-Spalte,
-- kein Bucket). modality = 'voice', wenn die Frage per Spracheingabe kam, sonst 'text'.
-- consent_v = Fassung des Hinweistextes mit Haken, dem zugestimmt wurde (PREF_V in galo.js).
alter table public.chat_messages add column if not exists modality  text not null default 'text';
alter table public.chat_messages add column if not exists consent_v smallint;
alter table public.chat_messages drop constraint if exists chat_messages_modality_check;
alter table public.chat_messages add constraint chat_messages_modality_check check (modality in ('text', 'voice'));
alter table public.chat_messages drop constraint if exists chat_messages_consent_v_check;
alter table public.chat_messages add constraint chat_messages_consent_v_check check (consent_v is null or consent_v between 1 and 99);

-- Eigenen Chat löschen (Art. 17 DSGVO): löscht alle gespeicherten Fragen mit dieser Chat-Nummer.
-- Die Nummer ist eine zufällige UUID und steht nur im sessionStorage des Tabs. Ergebnis: Anzahl der
-- gelöschten Zeilen, sonst nichts (kein Lesen von Inhalten).
create or replace function public.chat_delete_conversation(p_conv_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_conv_id is null then
    return 0;
  end if;
  delete from public.chat_messages where conv_id = p_conv_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.chat_delete_conversation(uuid) from public;
grant execute on function public.chat_delete_conversation(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4i. Chatbot Galo: Tokens, Kosten, Verwaltung und Wissen (Tag 54, datenmodell.md 4.16 bis 4.19)
--     chat_usage_add      zählt EINE Anfrage an Claude je Tag und Modell (auch Fehler und
--                         Ablehnungen) samt Tokens, ohne Inhalt. Nur die Edge Function "chat".
--     chat_cost_usd       rechnet Tokens in US-Dollar um. DIE Stelle für die Preise.
--     chat_period_totals  gemeinsame Zahlen für admin_stats (Karten) und admin_chat (Reiter).
--     admin_chat          Reiter "Chat": Gespräche nach Sitzung mit Kosten. Nur der Admin.
--     chat_knowledge_guard  Schutz für die Wissensbausteine (Größe, keine Schlüssel).
-- ---------------------------------------------------------------------

create or replace function public.chat_usage_add(
  p_model text, p_outcome text, p_in bigint, p_out bigint, p_cw bigint, p_cr bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_model is null or char_length(p_model) not between 1 and 100
     or coalesce(p_outcome, '') not in ('ok', 'refusal', 'error') then
    raise exception 'ungueltig' using errcode = '22023';
  end if;
  insert into public.chat_token_usage as u
    (day, model, calls, refusals, errors, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens)
  values (
    (now() at time zone 'Europe/Berlin')::date, p_model, 1,
    case when p_outcome = 'refusal' then 1 else 0 end,
    case when p_outcome = 'error'   then 1 else 0 end,
    greatest(coalesce(p_in, 0), 0), greatest(coalesce(p_out, 0), 0),
    greatest(coalesce(p_cw, 0), 0), greatest(coalesce(p_cr, 0), 0))
  on conflict (day, model) do update set
    calls              = u.calls + 1,
    refusals           = u.refusals + excluded.refusals,
    errors             = u.errors + excluded.errors,
    input_tokens       = u.input_tokens + excluded.input_tokens,
    output_tokens      = u.output_tokens + excluded.output_tokens,
    cache_write_tokens = u.cache_write_tokens + excluded.cache_write_tokens,
    cache_read_tokens  = u.cache_read_tokens + excluded.cache_read_tokens;
end;
$$;

revoke all on function public.chat_usage_add(text, text, bigint, bigint, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.chat_usage_add(text, text, bigint, bigint, bigint, bigint)
  to service_role;

-- PREISE: US-Dollar je 1 Million Token. Stand 10.12.2026: Haiku 5.5 Eingabe 0,10, Cache lesen
-- 0,01, Ausgabe 0,50 (Tag 54, Folien 8 und 24); Cache schreiben (5 Minuten) 0,125 laut
-- platform.claude.com/docs/en/about-claude/pricing. Ändert Anthropic die Preise oder kommt ein
-- Modell dazu: NUR HIER anpassen (danach ist alles neu berechnet, es sind keine Kosten gespeichert).
-- Unbekanntes Modell: null (die Verwaltung zeigt "Preis unbekannt").
-- Rechenprobe: 3000 Eingabe und 400 Ausgabe ergeben 0,0005 (3000 x 0,10 + 400 x 0,50 = 500, geteilt durch 1 Mio.).
create or replace function public.chat_cost_usd(
  p_model text, p_in bigint, p_out bigint, p_cw bigint, p_cr bigint)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_model like 'claude-haiku-5-5%' then
      (coalesce(p_in, 0) * 0.10 + coalesce(p_cw, 0) * 0.125
       + coalesce(p_cr, 0) * 0.01 + coalesce(p_out, 0) * 0.50) / 1000000.0
    else null
  end;
$$;

-- Niemand ruft die Preisfunktion direkt auf; admin_stats und admin_chat (security definer) nutzen sie.
revoke all on function public.chat_cost_usd(text, bigint, bigint, bigint, bigint)
  from public, anon, authenticated;

-- Gemeinsame Zahlen für den Zeitraum (höchstens 30 Tage): alle Fragen (chat_usage), Anfragen an
-- Claude, Ablehnungen, Fehler, Tokens und Kosten (chat_token_usage). Nur intern (kein Aufruf aus
-- dem Browser); die Prüfung auf Admin machen admin_stats und admin_chat.
create or replace function public.chat_period_totals(p_days integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with p as (
    select (now() at time zone 'Europe/Berlin')::date
           - least(greatest(coalesce(p_days, 30), 1), 30) as since
  ), q as (
    select coalesce(sum(u.calls), 0) as questions
      from public.chat_usage u, p
     where u.day > p.since
  ), t as (
    select coalesce(sum(x.calls), 0)              as api_calls,
           coalesce(sum(x.refusals), 0)           as refusals,
           coalesce(sum(x.errors), 0)             as errors,
           coalesce(sum(x.input_tokens), 0)       as input_tokens,
           coalesce(sum(x.output_tokens), 0)      as output_tokens,
           coalesce(sum(x.cache_write_tokens), 0) as cache_write_tokens,
           coalesce(sum(x.cache_read_tokens), 0)  as cache_read_tokens,
           sum(x.cost)                            as cost,
           coalesce(bool_or(x.cost is null), false) as partial
      from (
        select s.*,
               public.chat_cost_usd(s.model, s.input_tokens, s.output_tokens,
                                    s.cache_write_tokens, s.cache_read_tokens) as cost
          from public.chat_token_usage s, p
         where s.day > p.since
      ) x
  )
  select jsonb_build_object(
    'questions',          q.questions,
    'api_calls',          t.api_calls,
    'refusals',           t.refusals,
    'errors',             t.errors,
    'input_tokens',       t.input_tokens,
    'output_tokens',      t.output_tokens,
    'cache_write_tokens', t.cache_write_tokens,
    'cache_read_tokens',  t.cache_read_tokens,
    'cost_usd',           t.cost,
    'cost_partial',       t.partial)
  from q, t;
$$;

revoke all on function public.chat_period_totals(integer) from public, anon, authenticated;

-- Reiter "Chat" (nur der Admin): Kennzahlen, Kosten je Tag, Kosten-Alarm und die gespeicherten
-- Gespräche nach Sitzung (conv_id) mit Frage, Antwort, Tokens und Kosten. Die Datenbank rechnet,
-- der Browser zeigt nur an. Höchstens 200 Gespräche und 1000 Nachrichten der letzten 30 Tage.
-- Die Prüfung steht HIER in der Datenbank (nicht im Ausblenden des Reiters).
create or replace function public.admin_chat(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_alarm_min    constant numeric := 0.10;  -- Alarm erst ab diesem Tagesbetrag (US-Dollar) ...
  c_alarm_factor constant numeric := 3;     -- ... und wenn heute mehr als das Dreifache des Tagesschnitts
  v_days   integer := least(greatest(coalesce(p_days, 30), 1), 30);
  v_today  date := (now() at time zone 'Europe/Berlin')::date;
  v_from   timestamptz;
  v_totals jsonb;
  v_daily  jsonb;
  v_conv   jsonb;
  v_alarm  jsonb;
  v_cost_today numeric;
  v_cost_avg   numeric;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  v_from := now() - make_interval(days => v_days);

  v_totals := public.chat_period_totals(v_days) || (
    select jsonb_build_object(
             'conversations', count(distinct m.conv_id),
             'stored',        count(*),
             'unanswered',    count(*) filter (where not m.answered),
             'suspicious',    count(*) filter (where m.suspicious),
             'avg_ms',        round(avg(m.duration_ms)),
             'timed',         count(m.duration_ms))
      from public.chat_messages m
     where m.created_at >= v_from);

  -- je Tag: alle Fragen (chat_usage) neben Tokens, Fehlern und Kosten (chat_token_usage)
  select coalesce(jsonb_agg(jsonb_build_object(
           'day',                d.day,
           'questions',          d.questions,
           'api_calls',          d.calls,
           'refusals',           d.refusals,
           'errors',             d.errors,
           'input_tokens',       d.input_tokens,
           'output_tokens',      d.output_tokens,
           'cache_write_tokens', d.cache_write_tokens,
           'cache_read_tokens',  d.cache_read_tokens,
           'cost_usd',           d.cost) order by d.day desc), '[]'::jsonb)
    into v_daily
    from (
      select coalesce(u.day, t.day)            as day,
             coalesce(u.calls, 0)              as questions,
             coalesce(t.calls, 0)              as calls,
             coalesce(t.refusals, 0)           as refusals,
             coalesce(t.errors, 0)             as errors,
             coalesce(t.input_tokens, 0)       as input_tokens,
             coalesce(t.output_tokens, 0)      as output_tokens,
             coalesce(t.cache_write_tokens, 0) as cache_write_tokens,
             coalesce(t.cache_read_tokens, 0)  as cache_read_tokens,
             t.cost
        from public.chat_usage u
        full join (
          select s.day,
                 sum(s.calls)              as calls,
                 sum(s.refusals)           as refusals,
                 sum(s.errors)             as errors,
                 sum(s.input_tokens)       as input_tokens,
                 sum(s.output_tokens)      as output_tokens,
                 sum(s.cache_write_tokens) as cache_write_tokens,
                 sum(s.cache_read_tokens)  as cache_read_tokens,
                 sum(public.chat_cost_usd(s.model, s.input_tokens, s.output_tokens,
                                          s.cache_write_tokens, s.cache_read_tokens)) as cost
            from public.chat_token_usage s
           group by s.day
        ) t on t.day = u.day
       where coalesce(u.day, t.day) > v_today - v_days
    ) d;

  -- Kosten-Alarm: heute viel teurer als sonst (Tag 54, Folie 24: "Alarm, wenn die Kosten
  -- ungewöhnlich steigen"). Die Anthropic Console mit ihrem Ausgabenlimit bleibt die harte Grenze.
  select coalesce(sum(x.cost) filter (where x.day = v_today), 0),
         avg(x.cost) filter (where x.day < v_today)
    into v_cost_today, v_cost_avg
    from (
      select s.day,
             sum(public.chat_cost_usd(s.model, s.input_tokens, s.output_tokens,
                                      s.cache_write_tokens, s.cache_read_tokens)) as cost
        from public.chat_token_usage s
       where s.day > v_today - v_days
       group by s.day
    ) x;
  v_alarm := jsonb_build_object(
    'today_cost', v_cost_today,
    'avg_cost',   v_cost_avg,
    'active',     coalesce(v_cost_avg > 0 and v_cost_today >= c_alarm_min
                           and v_cost_today > c_alarm_factor * v_cost_avg, false));

  -- Gespräche nach Sitzung, neueste zuerst; je Nachricht die Tokens und die Kosten
  select coalesce(jsonb_agg(jsonb_build_object(
           'conv_id',    c.conv_id,
           'first_at',   c.first_at,
           'last_at',    c.last_at,
           'n',          c.n,
           'unanswered', c.unanswered,
           'cost_usd',   c.cost,
           'messages',   c.messages) order by c.last_at desc), '[]'::jsonb)
    into v_conv
    from (
      select g.*
        from (
          select m.conv_id,
                 min(m.created_at) as first_at,
                 max(m.created_at) as last_at,
                 count(*)          as n,
                 count(*) filter (where not m.answered) as unanswered,
                 sum(public.chat_cost_usd(m.model, m.input_tokens, m.output_tokens,
                                          m.cache_write_tokens, m.cache_read_tokens)) as cost,
                 jsonb_agg(jsonb_build_object(
                   'id',                 m.id,
                   'at',                 m.created_at,
                   'question',           m.question,
                   'answer',             m.answer,
                   'answered',           m.answered,
                   'topic',              m.topic,
                   'lang',               m.lang,
                   'pii_removed',        m.pii_removed,
                   'suspicious',         m.suspicious,
                   'model',              m.model,
                   'input_tokens',       m.input_tokens,
                   'output_tokens',      m.output_tokens,
                   'cache_write_tokens', m.cache_write_tokens,
                   'cache_read_tokens',  m.cache_read_tokens,
                   'duration_ms',        m.duration_ms,
                   'cost_usd',           public.chat_cost_usd(m.model, m.input_tokens, m.output_tokens,
                                                              m.cache_write_tokens, m.cache_read_tokens))
                   order by m.created_at) as messages
            from (
              select * from public.chat_messages
               where created_at >= v_from
               order by created_at desc
               limit 1000
            ) m
           group by m.conv_id
        ) g
       order by g.last_at desc
       limit 200
    ) c;

  return jsonb_build_object(
    'days',          v_days,
    'totals',        v_totals,
    'daily',         v_daily,
    'alarm',         v_alarm,
    'conversations', v_conv);
end;
$$;

revoke all on function public.admin_chat(integer) from public, anon;
grant execute on function public.admin_chat(integer) to authenticated;

-- Reiter "Anfragen" (nur der Admin, Tag 54 Teil C und Bonus 2): die Kontaktanfragen der letzten 90 Tage,
-- neueste zuerst, höchstens 200. Die Tabelle selbst bleibt für den Browser gesperrt (kein grant, keine
-- Regel); gelesen wird nur über diese Funktion, und die Prüfung auf Admin steht HIER in der Datenbank.
create or replace function public.admin_contact_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id',         c.id,
             'created_at', c.created_at,
             'name',       c.name,
             'email',      c.email,
             'message',    c.message,
             'mail_sent',  c.mail_sent) order by c.created_at desc, c.id desc)
      from (
        select * from public.contact_messages
         order by created_at desc, id desc
         limit 200
      ) c
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_contact_list() from public, anon;
grant execute on function public.admin_contact_list() to authenticated;

-- Widerrufe in der Verwaltung (Reiter "Bestellungen", Recht "bestellungen", Admin immer): die letzten 500
-- Widerrufe, neueste zuerst, OHNE E-Mail-Adresse (die steht bei der Bestellung). Die Tabelle bleibt für den
-- Browser gesperrt; die Prüfung steht HIER in der Datenbank. Datenmodell 4.21.
create or replace function public.staff_withdrawal_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('bestellungen') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id',         w.id,
             'created_at', w.created_at,
             'order_id',   w.order_id,
             'name',       w.name,
             'scope',      w.scope,
             'items_note', w.items_note,
             'status',     w.status,
             'mail_sent',  w.mail_sent) order by w.created_at desc, w.id desc)
      from (
        select * from public.withdrawals
         order by created_at desc, id desc
         limit 500
      ) w
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.staff_withdrawal_list() from public, anon;
grant execute on function public.staff_withdrawal_list() to authenticated;

-- Einen Widerruf als "bearbeitet" markieren (gleiche Prüfung). Ändert nur den Status, sonst nichts.
create or replace function public.staff_withdrawal_done(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('bestellungen') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.withdrawals set status = 'bearbeitet' where id = p_id;
  if not found then
    raise exception 'nicht_gefunden' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.staff_withdrawal_done(bigint) from public, anon;
grant execute on function public.staff_withdrawal_done(bigint) to authenticated;

-- Wissensbausteine schützen (Tag 54, Folien 10 und 16): Nie ein Geheimnis in die Systemanweisung
-- (OWASP LLM08) und nicht unbegrenzt viel Text (Kosten: jede Frage trägt das Wissen mit).
--   * Ein Baustein, der wie ein Schlüssel oder ein Passwort aussieht, wird abgelehnt.
--   * Alle aktiven Bausteine zusammen höchstens 30.000 Zeichen.
-- Die Meldungen (wissen_geheimnis, wissen_zu_lang) zeigt die Verwaltung auf Deutsch.
create or replace function public.chat_knowledge_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_secret constant text :=
    '(sb_secret_|sk-ant-|sk_(test|live)_|whsec_|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|(passwort|password|kennwort|api[_ -]?key|secret)\s*[:=])';
  c_max constant integer := 30000;
  v_total integer;
begin
  if new.title ~* c_secret or new.content ~* c_secret then
    raise exception 'wissen_geheimnis' using errcode = '22023';
  end if;
  if new.active then
    select coalesce(sum(char_length(k.content)), 0) into v_total
      from public.chat_knowledge k
     where k.active and k.id is distinct from new.id;
    if v_total + char_length(new.content) > c_max then
      raise exception 'wissen_zu_lang' using errcode = '22001';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.chat_knowledge_guard() from public, anon, authenticated;

drop trigger if exists chat_knowledge_guard on public.chat_knowledge;
create trigger chat_knowledge_guard before insert or update on public.chat_knowledge
  for each row execute function public.chat_knowledge_guard();

-- ---------------------------------------------------------------------
-- 5. Rechte (grant): erst alles entziehen, dann ausdrücklich vergeben.
--    Ohne grant gibt es "permission denied" (nicht "0 Zeilen").
-- ---------------------------------------------------------------------

revoke all on public.categories, public.regions, public.products, public.bundle_items,
              public.images, public.product_images, public.profiles, public.orders,
              public.order_items, public.discounts, public.reviews,
              public.staff_permissions, public.audit_log, public.events,
              public.chat_messages, public.chat_usage, public.chat_token_usage,
              public.chat_knowledge, public.contact_messages, public.withdrawals
  from anon, authenticated;

-- Besucher: nur Katalog lesen (welche Zeilen, regelt RLS)
grant select on public.categories, public.regions, public.bundle_items,
                public.images, public.product_images, public.reviews
  to anon, authenticated;

-- Produkte: alle Spalten außer reorder_level (Meldebestand ist intern).
-- Folge: Die Website fragt die Spalten namentlich ab, kein "select *" auf products.
-- Der Admin sieht den Meldebestand über admin_low_stock() (siehe unten).
grant select (id, name, brand, is_bundle, is_voucher, active, created_at, category_id, region_id,
              price_cents, amount, unit, stock, cool, description, allergens,
              bio, trad, badges, rating, rating_count, img)
  on public.products to anon, authenticated;

-- Angemeldete: zusätzlich eigene Daten lesen (welche Zeilen, regelt RLS)
grant select on public.profiles, public.order_items, public.discounts,
                public.staff_permissions, public.audit_log
  to authenticated;

-- Bestellungen: alle Spalten außer pay_token und checkout_session_id (4.10b). Die lesen nur
-- die Bezahl-Funktionen und die Edge Function (service_role). Folge: Die Website fragt
-- orders namentlich ab (ORDER_COLS in account.js), kein "select *" auf orders.
grant select (id, customer_id, status, delivery_mode, email, first_name, last_name,
              street, postal_code, city, subtotal_cents, discount_percent, discount_cents,
              shipping_cents, total_cents, terms_accepted_at,
              payment_status, payment_method, paid_at, created_at)
  on public.orders to authenticated;

-- Edge Functions der Bezahlung (service_role, nie der Browser): Bestellung, Positionen und
-- Produktnamen lesen, die Stripe-Sitzungsnummer speichern. Mehr nicht; den Zahlstatus
-- ändern nur payment_mark_paid / payment_release. (Neue Supabase-Projekte vergeben
-- service_role keine Tabellenrechte mehr von selbst, sonst: permission denied for table orders.)
grant select on public.orders, public.order_items, public.products to service_role;
grant update (checkout_session_id) on public.orders to service_role;

-- Edge Function "chat" (service_role, nie der Browser): Wissen lesen (Produkte stehen oben schon,
-- dort bewusst nur mit Spaltenliste abfragen), Kategorien und Regionen lesen, Fragen eintragen.
-- Sonst: permission denied for table categories / chat_messages.
-- chat_usage schreibt nur die Funktion chat_budget_take, chat_token_usage nur chat_usage_add
-- (beide security definer), kein grant nötig. Die Wissensbausteine liest die Funktion mit
-- service_role (sie sind NICHT öffentlich lesbar: Anweisungen von Galo gehören nicht ins Netz).
-- Tag 54 (Folie 7, Least Privilege): Produkte, Kategorien und Regionen liest die Funktion künftig mit
-- dem Publishable Key (anon, Regeln der Datenbank zeigen nur aktive Produkte). Die Rechte für
-- categories und regions unten brauchen nur noch die alte Funktion; nach dem Deploy der neuen
-- Funktion kann man sie entziehen: revoke select on public.categories, public.regions from service_role;
grant select on public.categories, public.regions to service_role;
grant select on public.chat_knowledge to service_role;
grant insert on public.chat_messages to service_role;
-- Edge Function "send_contact" (service_role): Anfrage eintragen, sonst nichts (kein select,
-- kein update). Sonst: permission denied for table contact_messages.
grant insert on public.contact_messages to service_role;
-- Edge Function "draft_reply" (Antwortentwurf, Tag 54 Bonus 2, service_role): liest EINE Anfrage, aber nur
-- diese zwei Spalten. Name und E-Mail-Adresse kann sie gar nicht lesen (Least Privilege), geschweige denn an
-- Anthropic schicken. Kein update, kein delete. Sonst: permission denied for table contact_messages.
revoke select on public.contact_messages from service_role;   -- falls die erste Fassung (mit name) schon lief
grant select (id, message) on public.contact_messages to service_role;
-- Edge Function "withdraw" (Widerrufsfunktion, service_role): Widerruf eintragen, danach den Stand der beiden
-- E-Mails nachtragen; id, Eingangszeit und Bestellnummer lesen (Rückgabe und Bremse: höchstens 10 Widerrufe je
-- Bestellung). Name und E-Mail kann sie nicht zurücklesen. Die Bestellung liest sie mit dem select auf orders (oben).
-- Sonst: permission denied for table withdrawals.
grant insert on public.withdrawals to service_role;
grant update (mail_sent, shop_notified) on public.withdrawals to service_role;
grant select (id, created_at, order_id) on public.withdrawals to service_role;
-- staff_permissions und audit_log: bewusst KEIN Schreibrecht. Rechte vergibt nur
-- admin_set_staff, das Protokoll schreiben nur Trigger.

-- Kunde ändert nur Name und Adresse im eigenen Profil (nie Rolle, Status, Rabatt)
grant update (first_name, last_name, street, postal_code, city)
  on public.profiles to authenticated;

-- Verwaltung pflegt den Katalog (RLS: Admin bzw. Mitarbeiter mit passendem Recht)
grant insert, update, delete on public.categories, public.regions,
                                public.bundle_items, public.product_images,
                                public.discounts, public.reviews
  to authenticated;
-- Bilder (Reiter "Bilder"): anlegen und löschen; ändern nur Alt-Text und Bildnachweis, nie Pfad oder Datei
grant insert, delete on public.images to authenticated;
grant update (alt, author, license, source_url, origin_note, ai_generated, credit_open)
  on public.images to authenticated;

-- Produkte: alle Spalten außer stock. Den Bestand ändern nur Funktionen
-- (place_order, admin_cancel_order, staff_adjust_stock); neue Produkte starten mit 0.
-- id, is_bundle und is_voucher sind nach dem Anlegen fest (id = URL, beides hängt am Bestand).
grant insert (id, name, brand, is_bundle, is_voucher, active, price_cents, category_id, region_id,
              amount, unit, reorder_level, cool, allergens, bio, trad, badges,
              rating, rating_count, description, img)
  on public.products to authenticated;
grant update (name, brand, active, price_cents, category_id, region_id,
              amount, unit, reorder_level, cool, allergens, bio, trad, badges,
              rating, rating_count, description, img)
  on public.products to authenticated;
grant delete on public.products to authenticated;

-- Verwaltung ändert den Bestellstatus (sonst nichts an Bestellungen)
grant update (status) on public.orders to authenticated;

-- Statistik: lesen und löschen nur der Admin (RLS). Bewusst KEIN insert und kein
-- update: Eintragen nur über track_event, Ereignisse ändert niemand.
-- Für anon gibt es gar nichts (auch nicht lesen).
grant select on public.events to authenticated;   -- Löschen nur über admin_clear_events() (mit Protokoll)

-- Galos Wissen: lesen und pflegen nur der Admin (RLS prüft is_admin). Besucher, Kunden und
-- Mitarbeiter haben gar nichts. chat_messages, chat_usage und chat_token_usage: kein grant,
-- gelesen wird nur über admin_chat und admin_stats.
grant select, insert, update, delete on public.chat_knowledge to authenticated;

-- Bestellungen anlegen: bewusst KEIN Tabellenrecht (insert) für anon/authenticated.
-- Das geht nur über die Funktion place_order (Abschnitt 4c), die Preise, Lager,
-- Rabatt und Versand in einem Zug prüft. Storno nur über admin_cancel_order (4d).

-- ---------------------------------------------------------------------
-- 6. Zugriffsregeln (Row Level Security)
-- ---------------------------------------------------------------------

alter table public.categories     enable row level security;
alter table public.regions        enable row level security;
alter table public.products       enable row level security;
alter table public.bundle_items   enable row level security;
alter table public.images         enable row level security;
alter table public.product_images enable row level security;
alter table public.profiles       enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.discounts      enable row level security;
alter table public.reviews        enable row level security;
alter table public.staff_permissions enable row level security;
alter table public.audit_log      enable row level security;
alter table public.events         enable row level security;
-- Chat: RLS an und BEWUSST keine Regel für anon/authenticated = kein Zugriff über die API.
-- (service_role umgeht RLS; das Dashboard liest als Besitzer. Der Admin liest über admin_chat.)
alter table public.chat_messages  enable row level security;
alter table public.chat_usage     enable row level security;
alter table public.chat_token_usage enable row level security;
-- Kontaktanfragen: RLS an und BEWUSST keine Regel für anon/authenticated (nur Dashboard und service_role).
-- Der Admin liest über admin_contact_list (Abschnitt 4i), nicht über die Tabelle.
alter table public.contact_messages enable row level security;
-- Widerrufe: wie Kontaktanfragen (RLS an, keine Regel für anon/authenticated; nur service_role und Dashboard).
alter table public.withdrawals enable row level security;
-- chat_knowledge: nur der Admin hat eine Regel (weiter unten), sonst niemand.
alter table public.chat_knowledge enable row level security;

-- Alte Regelnamen (vor den Mitarbeiterrechten) entfernen, damit keine doppelt gelten
drop policy if exists products_admin on public.products;
drop policy if exists bundle_items_admin on public.bundle_items;
drop policy if exists product_images_admin on public.product_images;
drop policy if exists images_admin on public.images;
drop policy if exists reviews_admin on public.reviews;
drop policy if exists orders_update_admin on public.orders;

-- categories, regions: alle lesen, nur der Admin pflegt
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to anon, authenticated using (true);
drop policy if exists categories_admin on public.categories;
create policy categories_admin on public.categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists regions_read on public.regions;
create policy regions_read on public.regions for select to anon, authenticated using (true);
drop policy if exists regions_admin on public.regions;
create policy regions_admin on public.regions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- products: aktive lesen; Recht "produkte" sieht und pflegt alle
drop policy if exists products_read on public.products;
create policy products_read on public.products for select to anon, authenticated
  using (active or (select public.has_permission('produkte')));
drop policy if exists products_staff on public.products;
create policy products_staff on public.products for all to authenticated
  using ((select public.has_permission('produkte')))
  with check ((select public.has_permission('produkte')));

-- bundle_items, product_images: nur zu aktiven Produkten sichtbar; Recht "produkte" pflegt
drop policy if exists bundle_items_read on public.bundle_items;
create policy bundle_items_read on public.bundle_items for select to anon, authenticated
  using (
    exists (select 1 from public.products p where p.id = bundle_id and p.active)
    or (select public.has_permission('produkte'))
  );
drop policy if exists bundle_items_staff on public.bundle_items;
create policy bundle_items_staff on public.bundle_items for all to authenticated
  using ((select public.has_permission('produkte')))
  with check ((select public.has_permission('produkte')));

drop policy if exists product_images_read on public.product_images;
create policy product_images_read on public.product_images for select to anon, authenticated
  using (
    exists (select 1 from public.products p where p.id = product_id and p.active)
    or (select public.has_permission('produkte'))
  );
drop policy if exists product_images_staff on public.product_images;
create policy product_images_staff on public.product_images for all to authenticated
  using ((select public.has_permission('produkte')))
  with check ((select public.has_permission('produkte')));

-- images: alle lesen (Pfad, Alt-Text, Bildnachweis sind öffentlich); Recht "produkte" pflegt
drop policy if exists images_read on public.images;
create policy images_read on public.images for select to anon, authenticated using (true);
drop policy if exists images_staff on public.images;
create policy images_staff on public.images for all to authenticated
  using ((select public.has_permission('produkte')))
  with check ((select public.has_permission('produkte')));

-- reviews: freigegebene lesen; Recht "bewertungen" sieht und pflegt alle
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select to anon, authenticated
  using (published or (select public.has_permission('bewertungen')));
drop policy if exists reviews_staff on public.reviews;
create policy reviews_staff on public.reviews for all to authenticated
  using ((select public.has_permission('bewertungen')))
  with check ((select public.has_permission('bewertungen')));

-- profiles: eigenes lesen/ändern (nur die per grant erlaubten Spalten), Admin liest alle
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- orders, order_items: eigene lesen; Recht "bestellungen" liest alle und ändert den Status
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.has_permission('bestellungen')));
drop policy if exists orders_update_staff on public.orders;
create policy orders_update_staff on public.orders for update to authenticated
  using ((select public.has_permission('bestellungen')))
  with check ((select public.has_permission('bestellungen')));

drop policy if exists order_items_read on public.order_items;
create policy order_items_read on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.customer_id = (select auth.uid())
    )
    or (select public.has_permission('bestellungen'))
  );

-- discounts: Admin alle, Kunde nur die eigene Stufe
drop policy if exists discounts_read on public.discounts;
create policy discounts_read on public.discounts for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.profiles pr
      where pr.id = (select auth.uid()) and pr.discount_id = discounts.id
    )
  );
drop policy if exists discounts_admin on public.discounts;
create policy discounts_admin on public.discounts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- staff_permissions: eigene Rechte lesen (für die Verwaltung im Browser), Admin alle.
-- Schreiben nur über admin_set_staff (kein grant).
drop policy if exists staff_permissions_read on public.staff_permissions;
create policy staff_permissions_read on public.staff_permissions for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

-- audit_log: nur der Admin liest; schreiben nur der Trigger (kein grant)
drop policy if exists audit_log_read on public.audit_log;
create policy audit_log_read on public.audit_log for select to authenticated
  using ((select public.is_admin()));

-- events: nur der Admin liest; löschen nur über admin_clear_events() (schreibt ins Protokoll);
-- eintragen nur über track_event
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated
  using ((select public.is_admin()));
drop policy if exists events_delete on public.events;

-- chat_knowledge (Galos Wissen): lesen, anlegen, ändern, löschen nur der Admin. Änderungen
-- stehen im Änderungsprotokoll (Trigger audit_chat_knowledge). Die Edge Function liest mit
-- service_role (umgeht RLS).
drop policy if exists chat_knowledge_admin on public.chat_knowledge;
create policy chat_knowledge_admin on public.chat_knowledge for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

commit;

-- ---------------------------------------------------------------------
-- 7. Aufräum-Job: Statistik-Ereignisse nach 30 Tagen löschen
--    Steht bewusst NACH dem commit: Klappt pg_cron einmal nicht, bleibt der
--    Rest trotzdem gespeichert. Läuft täglich um 03:15 Uhr (UTC) als postgres.
--    Zweite Sicherung: admin_stats löscht beim Öffnen des Dashboards mit.
--    Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------

create extension if not exists pg_cron with schema pg_catalog;

select cron.unschedule(jobid) from cron.job where jobname = 'events_cleanup';
select cron.schedule(
  'events_cleanup',
  '15 3 * * *',
  $$delete from public.events where created_at < now() - interval '30 days'$$
);

-- ---------------------------------------------------------------------
-- 8. Aufräum-Job Bezahlung: unbezahlte Bestellungen alle 10 Minuten freigeben
--    (Sicherheitsnetz, falls der Stripe-Webhook ausfällt; datenmodell.md 4.10b)
--    Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------

select cron.unschedule(jobid) from cron.job where jobname = 'payment_expire';
select cron.schedule(
  'payment_expire',
  '*/10 * * * *',
  $$select public.payment_expire_stale()$$
);

-- ---------------------------------------------------------------------
-- 9. Aufräum-Job Chatbot: Fragen, Tageszähler und Token-Summen nach 30 Tagen löschen
--    (datenmodell.md 4.16 bis 4.18). Läuft täglich um 03:20 Uhr (UTC) als postgres.
--    (chat_knowledge, Galos Wissen, bleibt: Es enthält keine Besucherdaten.)
--    Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------

select cron.unschedule(jobid) from cron.job where jobname = 'chat_cleanup';
select cron.schedule(
  'chat_cleanup',
  '20 3 * * *',
  $$delete from public.chat_messages where created_at < now() - interval '30 days';
    delete from public.chat_usage where day < (now() at time zone 'Europe/Berlin')::date - 30;
    delete from public.chat_token_usage where day < (now() at time zone 'Europe/Berlin')::date - 30$$
);

-- ---------------------------------------------------------------------
-- 10. Aufräum-Job Kontaktformular: Anfragen nach 90 Tagen löschen (datenmodell.md 4.20)
--     Enthält Name und E-Mail, darum nicht länger als nötig. Läuft täglich um 03:25 Uhr (UTC).
--     Die Frist (90 Tage) ist eine Annahme und gehört vor dem Livegang mit der Datenschutz-
--     erklärung abgestimmt (privacy.html, Abschnitt Kontaktformular).
--     Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------

select cron.unschedule(jobid) from cron.job where jobname = 'contact_cleanup';
select cron.schedule(
  'contact_cleanup',
  '25 3 * * *',
  $$delete from public.contact_messages where created_at < now() - interval '90 days'$$
);

-- Supabase soll die neuen Funktionen und Tabellen sofort kennen (sonst meldet die Verwaltung
-- kurz "Funktion nicht gefunden"). Schadet nie.
notify pgrst, 'reload schema';
