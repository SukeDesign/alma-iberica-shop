-- =====================================================================
-- Alma Ibérica Online Shop - Datenbank-Schema für Supabase (PostgreSQL)
-- Quelle: datenmodell.md (Bauplan). Änderungen erst dort, dann hier.
--
-- Was diese Datei tut:
--   * legt die 11 Tabellen an (nur wenn sie fehlen),
--   * setzt Prüfregeln, Rechte (grant) und Zugriffsregeln (RLS),
--   * legt den Trigger an, der bei der Registrierung das Profil erzeugt.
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
  name          text not null check (length(name) between 1 and 200),
  brand         text not null check (length(brand) between 1 and 100),
  is_bundle     boolean not null default false,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  category_id   text not null references public.categories (id),
  region_id     text references public.regions (id),
  price_cents   integer not null check (price_cents >= 0),
  -- Menge in g bzw. ml (Grundpreis). Bei Sets leer erlaubt.
  amount        integer check (amount > 0),
  unit          text check (unit in ('kg', 'l')),
  -- Sets haben keinen eigenen Bestand
  stock         integer check (stock >= 0),
  reorder_level integer not null default 5 check (reorder_level >= 0),
  cool          boolean not null default false,
  description   text not null default '' check (length(description) <= 4000),
  allergens     text not null default 'keine' check (length(allergens) <= 500),
  bio           boolean not null default false,
  trad          boolean not null default false,
  badges        text[] not null default '{}'
                check (badges <@ array['bestseller', 'new', 'import']::text[]),
  -- Demo-Werte, später aus reviews berechnet
  rating        numeric(2,1) check (rating between 0 and 5),
  rating_count  integer not null default 0 check (rating_count >= 0),
  constraint products_stock_bundle check (
    (is_bundle and stock is null) or (not is_bundle and stock is not null)
  ),
  constraint products_amount_unit check (
    is_bundle or (amount is not null and unit is not null)
  )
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
  role            text not null default 'kunde' check (role in ('kunde', 'admin')),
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
  delivery_mode    text not null check (delivery_mode in ('versand', 'abholung')),
  email            text not null check (length(email) between 3 and 254),
  first_name       text not null check (length(first_name) between 1 and 100),
  last_name        text not null check (length(last_name) between 1 and 100),
  street           text not null default '' check (length(street) <= 200),
  postal_code      text not null default '' check (postal_code ~ '^([0-9]{5})?$'),
  city             text not null default '' check (length(city) <= 100),
  discount_percent integer not null default 0 check (discount_percent between 0 and 100),
  discount_cents   integer not null default 0 check (discount_cents >= 0),
  shipping_cents   integer not null check (shipping_cents >= 0),
  total_cents      integer not null check (total_cents >= 0),
  created_at       timestamptz not null default now(),
  -- bei Versand muss die Adresse vollständig sein
  constraint orders_address_for_shipping check (
    delivery_mode = 'abholung'
    or (street <> '' and postal_code ~ '^[0-9]{5}$' and city <> '')
  )
);

create table if not exists public.order_items (
  id               bigint generated always as identity primary key,
  order_id         bigint not null references public.orders (id) on delete cascade,
  product_id       text not null references public.products (id) on delete restrict,
  quantity         integer not null check (quantity between 1 and 99),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  unique (order_id, product_id)
);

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
  if exists (select 1 from public.products where id = new.product_id and is_bundle) then
    raise exception 'product_id % ist selbst ein Set', new.product_id;
  end if;
  return new;
end;
$$;

drop trigger if exists bundle_items_check on public.bundle_items;
create trigger bundle_items_check
  before insert or update on public.bundle_items
  for each row execute function public.check_bundle_item();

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
--    Die Rolle (kunde/admin) ändert nur der SQL Editor.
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
   where id = p_profile_id;
  if not found then
    raise exception 'Profil nicht gefunden';
  end if;
end;
$$;

revoke all on function public.admin_set_customer(uuid, text, bigint) from public, anon;
grant execute on function public.admin_set_customer(uuid, text, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 4b. Admin: Nachbestell-Liste (Bestand <= Meldebestand)
--     Der Meldebestand ist für Besucher und Kunden nicht lesbar, nur über diese Funktion.
-- ---------------------------------------------------------------------

create or replace function public.admin_low_stock()
returns table (id text, name text, stock integer, reorder_level integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Kein Zugriff' using errcode = '42501';
  end if;
  return query
    select p.id, p.name, p.stock, p.reorder_level
      from public.products p
     where not p.is_bundle and p.stock <= p.reorder_level
     order by p.stock, p.name;
end;
$$;

revoke all on function public.admin_low_stock() from public, anon;
grant execute on function public.admin_low_stock() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Rechte (grant): erst alles entziehen, dann ausdrücklich vergeben.
--    Ohne grant gibt es "permission denied" (nicht "0 Zeilen").
-- ---------------------------------------------------------------------

revoke all on public.categories, public.regions, public.products, public.bundle_items,
              public.images, public.product_images, public.profiles, public.orders,
              public.order_items, public.discounts, public.reviews
  from anon, authenticated;

-- Besucher: nur Katalog lesen (welche Zeilen, regelt RLS)
grant select on public.categories, public.regions, public.bundle_items,
                public.images, public.product_images, public.reviews
  to anon, authenticated;

-- Produkte: alle Spalten außer reorder_level (Meldebestand ist intern).
-- Folge: Die Website fragt die Spalten namentlich ab, kein "select *" auf products.
-- Der Admin sieht den Meldebestand über admin_low_stock() (siehe unten).
grant select (id, name, brand, is_bundle, active, created_at, category_id, region_id,
              price_cents, amount, unit, stock, cool, description, allergens,
              bio, trad, badges, rating, rating_count)
  on public.products to anon, authenticated;

-- Angemeldete: zusätzlich eigene Daten lesen
grant select on public.profiles, public.orders, public.order_items, public.discounts
  to authenticated;

-- Kunde ändert nur Name und Adresse im eigenen Profil (nie Rolle, Status, Rabatt)
grant update (first_name, last_name, street, postal_code, city)
  on public.profiles to authenticated;

-- Admin pflegt den Katalog (RLS lässt nur Admins durch)
grant insert, update, delete on public.categories, public.regions, public.products,
                                public.bundle_items, public.images, public.product_images,
                                public.discounts, public.reviews
  to authenticated;

-- Admin ändert den Bestellstatus (sonst nichts an Bestellungen)
grant update (status) on public.orders to authenticated;

-- Bestellungen anlegen: bewusst noch kein Recht. Das kommt später über eine
-- Datenbank-Funktion (Preise, Lager, Rabatt, Versand in einem Zug).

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

-- categories, regions: alle lesen, Admin pflegt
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

-- products: aktive lesen, Admin alle
drop policy if exists products_read on public.products;
create policy products_read on public.products for select to anon, authenticated
  using (active or (select public.is_admin()));
drop policy if exists products_admin on public.products;
create policy products_admin on public.products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- bundle_items, product_images: nur zu aktiven Produkten sichtbar
drop policy if exists bundle_items_read on public.bundle_items;
create policy bundle_items_read on public.bundle_items for select to anon, authenticated
  using (
    exists (select 1 from public.products p where p.id = bundle_id and p.active)
    or (select public.is_admin())
  );
drop policy if exists bundle_items_admin on public.bundle_items;
create policy bundle_items_admin on public.bundle_items for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists product_images_read on public.product_images;
create policy product_images_read on public.product_images for select to anon, authenticated
  using (
    exists (select 1 from public.products p where p.id = product_id and p.active)
    or (select public.is_admin())
  );
drop policy if exists product_images_admin on public.product_images;
create policy product_images_admin on public.product_images for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- images: alle lesen (Pfad, Alt-Text, Bildnachweis sind öffentlich), Admin pflegt
drop policy if exists images_read on public.images;
create policy images_read on public.images for select to anon, authenticated using (true);
drop policy if exists images_admin on public.images;
create policy images_admin on public.images for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- reviews: freigegebene lesen, Admin alle
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select to anon, authenticated
  using (published or (select public.is_admin()));
drop policy if exists reviews_admin on public.reviews;
create policy reviews_admin on public.reviews for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- profiles: eigenes lesen/ändern (nur die per grant erlaubten Spalten), Admin liest alle
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- orders, order_items: eigene lesen, Admin alle; Admin ändert den Status
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists orders_update_admin on public.orders;
create policy orders_update_admin on public.orders for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists order_items_read on public.order_items;
create policy order_items_read on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.customer_id = (select auth.uid())
    )
    or (select public.is_admin())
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

commit;
