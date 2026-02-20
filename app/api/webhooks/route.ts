// app/api/webhooks/route.ts
// Handles payment confirmations from Stripe and Coinbase Commerce
// On successful payment → auto-submit order to Printful

import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createOrder, confirmOrder } from '@/lib/printful';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20',
});

// ── Stripe Webhook ────────────────────────────────────────────────

async function handleStripeWebhook(req: NextRequest) {
  const sig = req.headers.get('stripe-signature');
  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      sig!,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch {
    return NextResponse.json({ error: 'Invalid Stripe signature' }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.CheckoutSession;
    
    if (session.payment_status === 'paid') {
      await fulfillOrder({
        external_id: session.id,
        email: session.customer_email || session.metadata?.shipping_email || '',
        name: session.shipping_details?.name || session.metadata?.shipping_name || '',
        address: session.shipping_details?.address,
        items: JSON.parse(session.metadata?.items || '[]'),
        total: (session.amount_total! / 100).toFixed(2),
        payment_method: 'stripe',
      });
    }
  }

  return NextResponse.json({ received: true });
}

// ── Coinbase Commerce Webhook ─────────────────────────────────────

async function handleCoinbaseWebhook(req: NextRequest) {
  const sig = req.headers.get('x-cc-webhook-signature');
  const rawBody = await req.text();
  
  // Verify webhook signature
  const crypto = await import('crypto');
  const computedSig = crypto
    .createHmac('sha256', process.env.COINBASE_COMMERCE_WEBHOOK_SECRET!)
    .update(rawBody)
    .digest('hex');

  if (sig !== computedSig) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const webhook = JSON.parse(rawBody);
  const event = webhook.event;

  // confirmed = crypto payment received and confirmed on-chain
  if (event.type === 'charge:confirmed') {
    const charge = event.data;
    const metadata = charge.metadata || {};

    await fulfillOrder({
      external_id: charge.id,
      email: metadata.customer_email || '',
      name: metadata.customer_name || '',
      address: {
        line1: metadata.shipping_address,
        city: metadata.shipping_city,
        state: metadata.shipping_state,
        postal_code: metadata.shipping_zip,
        country: metadata.shipping_country,
      },
      items: JSON.parse(metadata.items || '[]'),
      total: charge.pricing.local.amount,
      payment_method: 'crypto',
    });
  }

  return NextResponse.json({ received: true });
}

// ── Fulfill Order (Printful) ──────────────────────────────────────

async function fulfillOrder(data: {
  external_id: string;
  email: string;
  name: string;
  address: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
  } | null | undefined;
  items: Array<{ variant_id: number; quantity: number; name: string }>;
  total: string;
  payment_method: string;
}) {
  const addr = data.address;
  if (!addr) {
    console.error('No shipping address for order', data.external_id);
    return;
  }

  const nameParts = data.name.split(' ');
  
  try {
    const order = await createOrder({
      external_id: `wavewarz_${data.external_id}`,
      shipping: 'STANDARD',
      recipient: {
        name: data.name,
        address1: addr.line1 || '',
        address2: addr.line2,
        city: addr.city || '',
        state_code: addr.state || '',
        country_code: addr.country || 'US',
        zip: addr.postal_code || '',
        email: data.email,
      },
      items: data.items.map(item => ({
        sync_variant_id: item.variant_id,
        quantity: item.quantity,
        retail_price: '0', // Will use product price
        name: item.name,
      })),
    }) as { id: number };

    // Auto-confirm to push to fulfillment queue
    await confirmOrder(order.id);

    console.log(`✅ Printful order created: ${order.id} for ${data.email} (${data.payment_method})`);
  } catch (err) {
    console.error('❌ Printful order creation failed:', err);
    // In production: send to dead-letter queue, alert, retry
  }
}

// ── Route Handler ─────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const provider = new URL(req.url).searchParams.get('provider');

  if (provider === 'stripe') {
    return handleStripeWebhook(req);
  }

  if (provider === 'coinbase') {
    return handleCoinbaseWebhook(req);
  }

  return NextResponse.json({ error: 'provider param required: stripe or coinbase' }, { status: 400 });
}
