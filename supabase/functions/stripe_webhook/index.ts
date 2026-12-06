// Edge Function stripe_webhook (datenmodell.md 4.10b)
// Stripe meldet hier, ob bezahlt wurde. Wichtig: Nur Ereignisse mit gültiger Signatur
// zählen. Die Funktion ruft die Datenbank-Funktionen payment_mark_paid / payment_release
// auf (nur mit dem Dienstschlüssel erlaubt). Doppelte Ereignisse sind harmlos.
//
// Secrets (Supabase: Edge Functions > Secrets, NIE in den Code):
//   STRIPE_SECRET_KEY       sk_test_...
//   STRIPE_WEBHOOK_SECRET   whsec_...   (aus dem Stripe-Webhook bzw. "stripe listen")
//
// Deploy: "Verify JWT" AUSSCHALTEN (--no-verify-jwt). Stripe schickt kein Supabase-JWT;
// der Schutz ist die Signaturprüfung unten.
//
// Stripe-Ereignisse, die der Webhook abonnieren muss:
//   checkout.session.completed, checkout.session.async_payment_succeeded,
//   checkout.session.async_payment_failed, checkout.session.expired

import Stripe from 'npm:stripe@17';
import { createClient } from 'npm:@supabase/supabase-js@2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  httpClient: Stripe.createFetchHttpClient(),
});
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);
const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';

// Zahlart von Stripe auf die erlaubten Werte der Datenbank abbilden (Google Pay läuft als Karte)
function methodOf(type: string | undefined): string {
  return type === 'paypal' ? 'paypal' : type === 'sepa_debit' ? 'sepa_debit' : 'card';
}

async function markPaid(session: Stripe.Checkout.Session): Promise<Response> {
  const orderId = Number(session.metadata?.order_id ?? session.client_reference_id);
  if (!Number.isInteger(orderId)) { console.error('keine Bestellnummer', session.id); return new Response('ok', { status: 200 }); }

  // Betrag gegenprüfen: nur bezahlt buchen, wenn die Summe zur Bestellung passt
  const { data: order, error } = await db.from('orders').select('total_cents,checkout_session_id')
    .eq('id', orderId).maybeSingle();
  if (error || !order) { console.error('Bestellung nicht gefunden', orderId, error?.message); return new Response('nicht gefunden', { status: 500 }); }
  if (order.total_cents !== session.amount_total || session.currency !== 'eur') {
    console.error('Betrag passt nicht', orderId, session.amount_total, order.total_cents);
    return new Response('betrag', { status: 409 });
  }
  if (order.checkout_session_id && order.checkout_session_id !== session.id) {
    console.error('Sitzung gehört nicht zur Bestellung', orderId);
    return new Response('sitzung', { status: 409 });
  }

  // Zahlart aus dem PaymentIntent lesen
  let type: string | undefined;
  try {
    const full = await stripe.checkout.sessions.retrieve(session.id, { expand: ['payment_intent.payment_method'] });
    const pi = full.payment_intent as Stripe.PaymentIntent | null;
    type = (pi?.payment_method as Stripe.PaymentMethod | null)?.type;
  } catch (e) { console.error('Zahlart lesen', (e as Error).message); }

  const { error: e2 } = await db.rpc('payment_mark_paid', { p_order_id: orderId, p_method: methodOf(type) });
  if (e2) {
    console.error('payment_mark_paid', orderId, e2.message);
    // Zahlung kam nach der Freigabe: Stripe nicht erneut versuchen lassen, von Hand erstatten
    if (e2.message?.includes('bereits_storniert') || e2.message?.includes('nicht_offen')) return new Response('ok', { status: 200 });
    return new Response('fehler', { status: 500 });
  }
  return new Response('ok', { status: 200 });
}

async function release(session: Stripe.Checkout.Session, status: 'fehlgeschlagen' | 'abgelaufen'): Promise<Response> {
  const orderId = Number(session.metadata?.order_id ?? session.client_reference_id);
  if (!Number.isInteger(orderId)) return new Response('ok', { status: 200 });
  const { error } = await db.rpc('payment_release', { p_order_id: orderId, p_new_status: status });
  if (error) { console.error('payment_release', orderId, error.message); return new Response('fehler', { status: 500 }); }
  return new Response('ok', { status: 200 });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('methode', { status: 405 });
  const sig = req.headers.get('stripe-signature');
  if (!sig || !WEBHOOK_SECRET) return new Response('signatur', { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), sig, WEBHOOK_SECRET, undefined, cryptoProvider);
  } catch (e) {
    console.error('Signatur ungültig', (e as Error).message);
    return new Response('signatur', { status: 400 });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  switch (event.type) {
    case 'checkout.session.completed':
      // Bei Zahlarten mit Verzögerung (z. B. Lastschrift) ist payment_status noch 'unpaid'
      return session.payment_status === 'paid' ? markPaid(session) : new Response('ok', { status: 200 });
    case 'checkout.session.async_payment_succeeded':
      return markPaid(session);
    case 'checkout.session.async_payment_failed':
      return release(session, 'fehlgeschlagen');
    case 'checkout.session.expired':
      return release(session, 'abgelaufen');
    default:
      return new Response('ok', { status: 200 });
  }
});
