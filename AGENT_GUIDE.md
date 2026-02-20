# WaveWarz Merch Agent — API Usage Guide

## Overview

The agent talks to your shop via a single API endpoint:

```
POST https://merch.wavewarz.com/api/agent
Authorization: Bearer <AGENT_API_SECRET>
Content-Type: application/json
```

---

## Actions

### 1. `get_templates` — See what products you can create

```json
{ "action": "get_templates" }
```

**Response:**
```json
{
  "available_types": [
    { "type": "tee-white", "description": "Premium Bella+Canvas unisex tee.", "default_price": "32.00" },
    { "type": "tee-black", "description": "Premium Bella+Canvas unisex black tee.", "default_price": "32.00" },
    { "type": "hoodie", "description": "Premium heavyweight pullover hoodie.", "default_price": "58.00" },
    { "type": "dad-hat", "description": "Classic unstructured dad hat.", "default_price": "28.00" },
    { "type": "tote", "description": "Natural canvas tote bag.", "default_price": "22.00" },
    { "type": "poster", "description": "18×24\" premium matte poster.", "default_price": "24.00" },
    { "type": "sticker", "description": "Vinyl kiss-cut sticker.", "default_price": "8.00" },
    { "type": "track-jacket", "description": "All-over print track jacket.", "default_price": "74.00" }
  ]
}
```

---

### 2. `upload_and_list` — ⭐ MAIN ACTION: Drop a new design

Give the agent a design file URL and which products to make. It uploads, generates mockups, and lists automatically.

```json
{
  "action": "upload_and_list",
  "design_url": "https://cdn.wavewarz.com/drops/season2_logo.png",
  "product_name": "WaveWarz Season 2 Drop",
  "product_types": ["tee-white", "tee-black", "hoodie", "dad-hat"],
  "description": "Limited drop celebrating Season 2 battle champions.",
  "price_override": {
    "hoodie": "64.00"
  }
}
```

**Notes for the agent:**
- `design_url` must be a publicly accessible PNG with transparent background (best results)
- `product_types` can be any combination from `get_templates`
- `price_override` is optional — use it to set custom prices per type
- Mockups are generated asynchronously — poll with `get_mockup` action

**Response:**
```json
{
  "ok": true,
  "listed": 4,
  "failed": 0,
  "results": [
    {
      "type": "tee-white",
      "success": true,
      "product_id": 123456,
      "mockup_task_key": "abc123xyz",
      "price": "32.00",
      "message": "Listed! Mockup generating..."
    }
  ]
}
```

---

### 3. `get_mockup` — Poll mockup generation status

```json
{
  "action": "get_mockup",
  "task_key": "abc123xyz"
}
```

**Response when complete:**
```json
{
  "status": "completed",
  "mockups": [
    {
      "variant_ids": [4011, 4012],
      "placement": "front",
      "mockup_url": "https://printful.com/mockup/..."
    }
  ]
}
```

---

### 4. `list_products` — See all products in the shop

```json
{ "action": "list_products" }
```

---

### 5. `update_product` — Change a product's name or price

```json
{
  "action": "update_product",
  "product_id": 123456,
  "name": "WaveWarz Season 2 Tee — Restocked",
  "retail_price": "34.00"
}
```

---

### 6. `remove_product` — Remove a product from the shop

```json
{
  "action": "remove_product",
  "product_id": 123456
}
```

---

### 7. `list_orders` — Check recent orders

```json
{
  "action": "list_orders",
  "status": "fulfilled",
  "limit": 10
}
```

Valid statuses: `draft`, `pending`, `canceled`, `onhold`, `inprocess`, `partial`, `fulfilled`

---

### 8. `get_order` — Get one order's status + tracking

```json
{
  "action": "get_order",
  "order_id": 789012
}
```

---

## Example: Full "New Drop" Workflow

When Candy says to the agent:
> "Drop the new Season 2 logo on tees, hoodies, and hats"

The agent should:

1. Call `get_templates` to confirm available types
2. Get the design URL from wherever Candy uploaded it (CDN, Cloudflare, etc.)
3. Call `upload_and_list` with the design URL + product types
4. Wait ~30 seconds, then poll `get_mockup` for each task_key
5. Report back: "✅ 3 products listed! Here are the mockup previews: [urls]"

---

## Design File Requirements

For best Printful print quality:
- Format: **PNG with transparent background**
- Resolution: **at least 150 DPI at print size** (recommended: 4500×5400px for full-front tee)
- Color mode: **RGB**
- The URL must be **publicly accessible** (no auth required)

Good hosting options: Cloudflare R2, AWS S3 (public), Supabase Storage (public bucket), imgbb.com

---

## Webhook Setup (Required for Crypto Auto-Fulfillment)

After deployment, configure these webhooks:

**Stripe:**
- URL: `https://merch.wavewarz.com/api/webhooks?provider=stripe`
- Events: `checkout.session.completed`

**Coinbase Commerce:**
- URL: `https://merch.wavewarz.com/api/webhooks?provider=coinbase`
- Events: `charge:confirmed`

---

## Environment Variables Needed

See `.env.example` for the full list. Minimum required:
- `PRINTFUL_API_KEY` — from Printful dashboard → Settings → API
- `PRINTFUL_STORE_ID` — your Printful store ID
- `STRIPE_SECRET_KEY` — from Stripe dashboard
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` — from Stripe dashboard  
- `STRIPE_WEBHOOK_SECRET` — from Stripe webhook config
- `COINBASE_COMMERCE_API_KEY` — from Coinbase Commerce settings
- `COINBASE_COMMERCE_WEBHOOK_SECRET` — from Coinbase Commerce webhooks
- `AGENT_API_SECRET` — generate with: `openssl rand -hex 32`
- `NEXT_PUBLIC_APP_URL` — your deployed shop URL
