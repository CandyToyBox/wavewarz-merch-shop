// app/api/checkout/route.ts
// Creates payment sessions for both Stripe (cards) and Coinbase Commerce (crypto)

import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20',
});

interface CartItem {
  variant_id: number;
  product_id: number;
  name: string;
  price: number;
  quantity: number;
  image: string;
}

interface CheckoutBody {
  payment_method: 'stripe' | 'coinbase';
  items: CartItem[];
  shipping: {
    name: string;
    address: string;
    city: string;
    state: string;
    zip: string;
    country: string;
    email: string;
  };
}

// ── Stripe Session ────────────────────────────────────────────────

async function createStripeSession(body: CheckoutBody) {
  const lineItems = body.items.map(item => ({
    price_data: {
      currency: 'usd',
      product_data: {
        name: item.name,
        images: item.image ? [item.image] : [],
      },
      unit_amount: Math.round(item.price * 100), // cents
    },
    quantity: item.quantity,
  }));

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card', 'apple_pay', 'google_pay'],
    line_items: lineItems,
    mode: 'payment',
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/shop/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/shop/cart`,
    customer_email: body.shipping.email,
    shipping_address_collection: {
      allowed_countries: ['US', 'CA', 'GB', 'AU', 'DE', 'FR', 'ES', 'IT', 'NL', 'MX', 'BR'],
    },
    metadata: {
      order_source: 'wavewarz_merch',
      items: JSON.stringify(body.items.map(i => ({
        variant_id: i.variant_id,
        quantity: i.quantity,
        name: i.name,
      }))),
      shipping_name: body.shipping.name,
      shipping_email: body.shipping.email,
    },
  });

  return {
    provider: 'stripe',
    checkout_url: session.url,
    session_id: session.id,
  };
}

// ── Coinbase Commerce Charge ──────────────────────────────────────

async function createCoinbaseCharge(body: CheckoutBody) {
  const subtotal = body.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = (subtotal + 5.99).toFixed(2); // Add flat shipping

  const response = await fetch('https://api.commerce.coinbase.com/charges', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CC-Api-Key': process.env.COINBASE_COMMERCE_API_KEY!,
      'X-CC-Version': '2018-03-22',
    },
    body: JSON.stringify({
      name: 'WaveWarz Merch Order',
      description: body.items.map(i => `${i.quantity}x ${i.name}`).join(', '),
      pricing_type: 'fixed_price',
      local_price: {
        amount: total,
        currency: 'USD',
      },
      metadata: {
        order_source: 'wavewarz_merch',
        customer_email: body.shipping.email,
        customer_name: body.shipping.name,
        items: JSON.stringify(body.items.map(i => ({
          variant_id: i.variant_id,
          quantity: i.quantity,
          name: i.name,
        }))),
        shipping_address: body.shipping.address,
        shipping_city: body.shipping.city,
        shipping_state: body.shipping.state,
        shipping_zip: body.shipping.zip,
        shipping_country: body.shipping.country,
      },
      redirect_url: `${process.env.NEXT_PUBLIC_APP_URL}/shop/success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/shop/cart`,
    }),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'Coinbase Commerce error');
  }

  const charge = await response.json();

  return {
    provider: 'coinbase',
    checkout_url: charge.data.hosted_url,
    charge_id: charge.data.id,
    charge_code: charge.data.code,
    // Accepted crypto: ETH, BTC, USDC, SOL, MATIC + more
    accepted_currencies: charge.data.payment_threshold?.overpayment_absolute_threshold 
      ? Object.keys(charge.data.addresses || {}) 
      : ['ETH', 'BTC', 'USDC', 'SOL', 'MATIC'],
  };
}

// ── Main Handler ──────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  let body: CheckoutBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body.items?.length) {
    return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
  }

  if (!body.payment_method || !['stripe', 'coinbase'].includes(body.payment_method)) {
    return NextResponse.json(
      { error: 'payment_method must be "stripe" or "coinbase"' },
      { status: 400 }
    );
  }

  try {
    let result;
    if (body.payment_method === 'stripe') {
      result = await createStripeSession(body);
    } else {
      result = await createCoinbaseCharge(body);
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    console.error('Checkout error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Checkout failed' },
      { status: 500 }
    );
  }
}

// ── Shipping Rate Estimate ────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const country = searchParams.get('country') || 'US';
  
  // Simple flat-rate structure — upgrade to live Printful rates if needed
  const rates: Record<string, { standard: string; express: string; label: string }> = {
    US: { standard: '5.99', express: '14.99', label: 'United States' },
    CA: { standard: '9.99', express: '24.99', label: 'Canada' },
    GB: { standard: '11.99', express: '27.99', label: 'United Kingdom' },
    AU: { standard: '12.99', express: '29.99', label: 'Australia' },
    DEFAULT: { standard: '14.99', express: '34.99', label: 'International' },
  };

  const rate = rates[country] || rates.DEFAULT;
  return NextResponse.json({ country, ...rate });
}
