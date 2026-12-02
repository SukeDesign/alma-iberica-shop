/* =========================================================================
   Supabase-Verbindung (öffentliche Werte)
   - Project URL und Publishable Key (sb_publishable_…) DÜRFEN in die Website:
     Geschützt wird nicht über Geheimhaltung, sondern über die Regeln in der
     Datenbank (grant + RLS, siehe supabase/schema.sql).
   - Der Secret Key (sb_secret_…) und das Datenbank-Passwort gehören NIE in
     diese Datei, ins Repository oder in den Browser.
   - Ändert sich die URL, auch die Content-Security-Policy in
     src/partials/head.html (connect-src) anpassen, danach python build.py.
   ========================================================================= */
window.AI_SUPABASE = {
  url: 'https://ufpfhyhezxyyobyabunx.supabase.co',
  key: 'sb_publishable_-Qc0zU_ffm6-fEDjsiZxFg_htvA63x3'
};
