-- =====================================================================
-- Alma Ibérica - Prüfung der Chat-Rechte und der Kosten (Tag 54, "Gegenprobe")
-- NUR "select": Diese Datei ändert nichts. Im SQL Editor ausführen (nach schema.sql und seed.sql).
-- Jede Abfrage einzeln markieren und ausführen. "soll" sagt, was herauskommen muss.
-- Hintergrund: Nicht die Seite verstecken, sondern die Daten schützen. Der Reiter "Chat" (mit der
-- Tabelle "Galo-Wissen") ist nur ausgeblendet; geschützt ist alles durch Rechte und Regeln der Datenbank.
-- =====================================================================

-- 1. Wer darf welche Funktion ausführen?
--    soll:
--      admin_chat, admin_stats     anon = false, authenticated = true (die Funktion prüft selbst is_admin())
--      chat_usage_add              anon = false, authenticated = false, service_role = true
--      chat_budget_take            anon = false, authenticated = false, service_role = true
--      chat_cost_usd               anon = false, authenticated = false (nur intern, von admin_chat/admin_stats)
--      chat_period_totals          anon = false, authenticated = false (nur intern)
--      chat_knowledge_guard        anon = false, authenticated = false (Trigger-Funktion)
--      my_status_progress          anon = false, authenticated = true (eigener Kundenstatus im Chat; ohne Parameter,
--                                  nimmt auth.uid(); service_role ist hier egal)
select p.proname as funktion,
       has_function_privilege('anon', p.oid, 'execute')          as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       has_function_privilege('service_role', p.oid, 'execute')  as service_role
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('admin_chat', 'admin_stats', 'chat_usage_add', 'chat_budget_take',
                     'chat_cost_usd', 'chat_period_totals', 'chat_knowledge_guard', 'my_status_progress')
 order by p.proname;

-- 2. Wer darf welche Chat-Tabelle lesen oder ändern?
--    soll:
--      chat_messages, chat_usage, chat_token_usage:  anon und authenticated überall false
--        (gelesen wird nur über admin_chat / admin_stats)
--      chat_knowledge:  anon überall false; authenticated lesen/eintragen/ändern/löschen = true,
--        ABER die Regel (Abfrage 3) lässt nur den Admin durch; service_role: lesen = true
--      chat_messages:   service_role: eintragen = true
select c.relname as tabelle, r.rolname as rolle,
       has_table_privilege(r.rolname, c.oid, 'select') as lesen,
       has_table_privilege(r.rolname, c.oid, 'insert') as eintragen,
       has_table_privilege(r.rolname, c.oid, 'update') as aendern,
       has_table_privilege(r.rolname, c.oid, 'delete') as loeschen
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 cross join (values ('anon'), ('authenticated'), ('service_role')) as r(rolname)
 where n.nspname = 'public' and c.relkind = 'r'
   and c.relname in ('chat_messages', 'chat_usage', 'chat_token_usage', 'chat_knowledge')
 order by c.relname, r.rolname;

-- 3. Zugriffsregeln (Row Level Security)
--    soll: rls_an = true bei allen vier; regeln: chat_messages 0, chat_usage 0, chat_token_usage 0,
--          chat_knowledge 1 (nur der Admin)
select c.relname as tabelle, c.relrowsecurity as rls_an,
       (select count(*) from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as regeln
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('chat_messages', 'chat_usage', 'chat_token_usage', 'chat_knowledge')
 order by c.relname;

--    soll: eine Regel chat_knowledge_admin, roles = {authenticated}, cmd = ALL, die Bedingung ruft is_admin() auf
select policyname, roles, cmd, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename = 'chat_knowledge';

-- 4. Trigger auf chat_knowledge
--    soll: audit_chat_knowledge (Änderungsprotokoll) und chat_knowledge_guard (Größe, keine Schlüssel)
select tgname as trigger
  from pg_trigger
 where tgrelid = 'public.chat_knowledge'::regclass and not tgisinternal
 order by tgname;

-- 5. Rechenprobe der Kosten (Tag 54, Folie 24). Preise: US-Dollar je 1 Mio. Token, Haiku 5.5:
--    Eingabe 0,10 / Cache schreiben 0,125 / Cache lesen 0,01 / Ausgabe 0,50
--    soll:  0,0005     (3000 x 0,10 + 400 x 0,50 = 500, geteilt durch 1 Mio.)
select public.chat_cost_usd('claude-haiku-5-5', 3000, 400, 0, 0) as kosten, 0.0005 as soll;
--    soll:  0,0001147  (412 x 0,10 + 85 x 0,50 + 3100 x 0,01 = 114,7, geteilt durch 1 Mio.)
select public.chat_cost_usd('claude-haiku-5-5', 412, 85, 0, 3100) as kosten, 0.0001147 as soll;
--    soll:  leer (null): unbekanntes Modell, die Verwaltung zeigt "Preis unbekannt"
select public.chat_cost_usd('irgendein-modell', 1000, 100, 0, 0) as kosten;

-- 6. Neue Spalten in chat_messages
--    soll: suspicious (boolean, not null), model, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens
select column_name, data_type, is_nullable
  from information_schema.columns
 where table_schema = 'public' and table_name = 'chat_messages'
 order by ordinal_position;

-- 6b. Sprachmodus (15.12.2026): soll modality (text, not null, Standard 'text') und consent_v (smallint) zeigen,
--     und es darf KEINE Audio-Spalte geben (die Abfrage soll 0 Zeilen liefern)
select column_name, data_type, column_default from information_schema.columns
 where table_schema = 'public' and table_name = 'chat_messages' and column_name in ('modality', 'consent_v');
select column_name from information_schema.columns
 where table_schema = 'public' and column_name ~* '(audio|voice_blob|media)';       -- soll: leer
select to_regclass('public.chat_media') as chat_media_tabelle;                    -- soll: leer (null)
-- Löschfunktion: anon und authenticated dürfen ausführen, sonst niemand (soll: anon true, authenticated true)
select has_function_privilege('anon', 'public.chat_delete_conversation(uuid)', 'execute') as anon,
       has_function_privilege('authenticated', 'public.chat_delete_conversation(uuid)', 'execute') as authenticated;

-- 7. Aufräum-Job: soll auch chat_token_usage löschen (30 Tage)
select jobname, schedule, command from cron.job where jobname = 'chat_cleanup';

-- 8. Was ist bisher gezählt? (nach ein paar Fragen im Shop-Chat; Kosten steht erst im Reiter "Chat")
select day, model, calls, refusals, errors, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens
  from public.chat_token_usage
 order by day desc, model
 limit 10;

-- =====================================================================
-- Gegenprobe als Besucher (von Hand, schreibt nichts):
--   Im SQL Editor rechts neben "Run" die Rolle "anon" wählen und ausführen:
--     select count(*) from public.chat_knowledge;      -- soll: permission denied
--     select count(*) from public.chat_token_usage;    -- soll: permission denied
--     select count(*) from public.chat_messages;       -- soll: permission denied
--     select public.admin_chat(30);                    -- soll: permission denied for function
--   Dasselbe mit der Rolle "authenticated" (ein angemeldeter Kunde, kein Admin):
--     select count(*) from public.chat_knowledge;      -- soll: 0 (die Regel lässt nur den Admin durch)
--     select public.admin_chat(30);                    -- soll: Fehler 42501 (not_admin)
--     select public.admin_stats(30);                   -- soll: Fehler 42501 (not_admin)
--
-- Schutz vor Schlüsseln im Wissen (schreibt nichts dauerhaft, weil rollback; in EINEM Durchgang
-- markieren und ausführen):
--   begin;
--   insert into public.chat_knowledge (area, title, content) values ('shop', 'Test', 'sb_secret_abc');
--   rollback;                                          -- soll: Fehler wissen_geheimnis
-- =====================================================================
