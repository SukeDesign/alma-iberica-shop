// Edge Function create_checkout (datenmodell.md 4.10b)
// Der Browser schickt NUR { order_id, pay_token }. Positionen, Preise, Rabatt und Versand
// liest diese Funktion aus der Datenbank (nie aus dem Browser) und legt damit bei Stripe
// eine Checkout-Sitzung an. Antwort: { url } = Adresse der Stripe-Bezahlseite.
//
// Secrets (Supabase: Edge Functions > Secrets, NIE in den Code):
//   STRIPE_SECRET_KEY   sk_test_...   (Testmodus)
//   SITE_URL            z. B. http://localhost:8123 oder https://sukedesign.github.io/alma-iberica-shop
//   ALLOWED_ORIGINS     kommagetrennt, z. B. http://localhost:8123,https://sukedesign.github.io
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
//
// Deploy: "Verify JWT" ausschalten (--no-verify-jwt), weil der Publishable Key kein JWT ist.
// Der Schutz ist der geheime pay_token der Bestellung.

import Stripe from 'npm:stripe@17';
import { createClient } from 'npm:@supabase/supabase-js@2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  httpClient: Stripe.createFetchHttpClient(),
});
const db = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
);

const SITE = (Deno.env.get('SITE_URL') ?? '').replace(/\/$/, '');
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? SITE).split(',').map((s) => s.trim()).filter(Boolean);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0] ?? '',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function reply(req: Request, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, { error: 'methode' });
  if (!SITE) return reply(req, 500, { error: 'konfiguration' });

  let input: { order_id?: unknown; pay_token?: unknown };
  try { input = await req.json(); } catch { return reply(req, 400, { error: 'eingabe' }); }
  const orderId = Number(input.order_id);
  const token = String(input.pay_token ?? '');
  if (!Number.isInteger(orderId) || orderId < 1 || !UUID.test(token)) {
    return reply(req, 400, { error: 'eingabe' });
  }

  // Bestellung nur mit passendem pay_token und nur solange sie auf Zahlung wartet
  const { data: order, error } = await db
    .from('orders')
    .select('id,email,status,payment_status,checkout_session_id,subtotal_cents,discount_cents,shipping_cents,total_cents')
    .eq('id', orderId)
    .eq('pay_token', token)
    .maybeSingle();
  if (error) { console.error('orders lesen', error.message); return reply(req, 500, { error: 'datenbank' }); }
  if (!order) return reply(req, 404, { error: 'nicht_gefunden' });
  if (order.status === 'storniert' || order.payment_status !== 'offen') {
    return reply(req, 409, { error: order.payment_status === 'bezahlt' ? 'bereits_bezahlt' : 'nicht_offen' });
  }

  // Gibt es schon eine offene Sitzung (z. B. Zurück-Taste), dieselbe wieder anbieten
  if (order.checkout_session_id) {
    try {
      const old = await stripe.checkout.sessions.retrieve(order.checkout_session_id);
      if (old.status === 'open' && old.url) return reply(req, 200, { url: old.url });
    } catch (e) { console.error('alte Sitzung', (e as Error).message); }
  }

  const { data: items, error: e2 } = await db
    .from('order_items')
    .select('quantity,unit_price_cents,voucher_to,products(name)')
    .eq('order_id', orderId)
    .order('id');
  if (e2 || !items?.length) { console.error('Positionen', e2?.message); return reply(req, 500, { error: 'datenbank' }); }

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items.map((it) => {
    const p = it.products as { name?: string } | { name?: string }[] | null;
    const name = (Array.isArray(p) ? p[0]?.name : p?.name) ?? 'Artikel';
    return {
      quantity: it.quantity,
      price_data: {
        currency: 'eur',
        unit_amount: it.unit_price_cents,
        product_data: { name: it.voucher_to ? `${name} für ${it.voucher_to}` : name },
      },
    };
  });

  // Summe prüfen: Positionen - Rabatt + Versand muss total_cents ergeben
  const sum = items.reduce((s, it) => s + it.quantity * it.unit_price_cents, 0);
  if (sum - order.discount_cents + order.shipping_cents !== order.total_cents) {
    console.error('Summe passt nicht, Bestellung', orderId);
    return reply(req, 500, { error: 'summe' });
  }

  try {
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      line_items: lineItems,
      customer_email: order.email,
      client_reference_id: String(orderId),
      metadata: { order_id: String(orderId) },
      payment_intent_data: { metadata: { order_id: String(orderId) } },
      locale: 'de',
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,   // Stripe verlangt mindestens 30 Minuten
      success_url: `${SITE}/checkout.html?zahlung=ok`,
      cancel_url: `${SITE}/checkout.html?zahlung=abbruch`,
      shipping_options: [{
        shipping_rate_data: {
          display_name: 'Versand',
          type: 'fixed_amount',
          fixed_amount: { amount: order.shipping_cents, currency: 'eur' },
        },
      }],
    };
    if (order.discount_cents > 0) {
      const coupon = await stripe.coupons.create({
        amount_off: order.discount_cents, currency: 'eur', duration: 'once', name: 'Rabatt',
        max_redemptions: 1,
      });
      params.discounts = [{ coupon: coupon.id }];
    }
    const session = await stripe.checkout.sessions.create(params);
    if (session.amount_total !== order.total_cents) {
      console.error('Stripe-Summe weicht ab', orderId, session.amount_total, order.total_cents);
    }

    const { error: e3 } = await db.from('orders').update({ checkout_session_id: session.id })
      .eq('id', orderId).eq('payment_status', 'offen');
    if (e3) console.error('Sitzung speichern', e3.message);

    return reply(req, 200, { url: session.url });
  } catch (e) {
    console.error('Stripe', (e as Error).message);
    return reply(req, 502, { error: 'zahlungsdienst' });
  }
});
