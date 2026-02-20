# WaveWarz Agentic Merch Shop

A Next.js-powered print-on-demand merchandise platform with integrated agent API for automated product management.

## Features

- 🛍️ Print-on-demand integration with Printful
- 💳 Payment processing via Stripe + Coinbase Commerce
- 🤖 Agent API endpoint for automation (`/api/agent`)
- 📦 Product management with mockups
- 📊 Order tracking and fulfillment
- 🎨 Template-based product creation

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/YOUR-ORG/wavewarz-merch-shop.git
cd wavewarz-merch-shop
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env.local
```

Add these environment variables:

- **Printful**: `PRINTFUL_API_KEY`, `PRINTFUL_STORE_ID`
- **Stripe**: `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`
- **Coinbase Commerce**: `COINBASE_COMMERCE_API_KEY`, `COINBASE_COMMERCE_WEBHOOK_SECRET`
- **Agent Auth**: `AGENT_API_SECRET` (generate with `openssl rand -hex 32`)

### 3. Start Development Server

```bash
npm run dev
```

Visit `http://localhost:3000`

### 4. Deploy to Vercel

```bash
npm install -g vercel
vercel
```

## API Reference

### Agent API (`/api/agent`)

Base URL: `https://merch.wavewarz.com/api/agent` (after deployment)

**Authentication:**
```
Authorization: Bearer {AGENT_API_SECRET}
Content-Type: application/json
```

**Supported Actions:**

1. **get_templates** - List available product types
2. **upload_and_list** - Upload design → create mockups → list on Printful
3. **get_mockup** - Poll mockup generation status
4. **list_products** - Show full product catalog
5. **update_product** - Modify prices, names, descriptions
6. **list_orders** - Check sales and fulfillment status

See `AGENT_GUIDE.md` for detailed API documentation.

## Project Structure

```
wavewarz-merch-shop/
├── app/
│   ├── api/
│   │   ├── agent/route.ts          # Main agent API endpoint
│   │   ├── checkout/route.ts       # Stripe checkout
│   │   └── webhooks/route.ts       # Payment webhooks
│   ├── page.tsx                    # Home page
│   └── layout.tsx                  # Layout wrapper
├── lib/
│   ├── printful.ts                 # Printful API integration
│   └── payments.ts                 # Stripe/Coinbase integration
├── public/                         # Static assets
├── .env.example                    # Environment template
├── package.json
├── tsconfig.json
└── README.md                       # This file
```

## Workflow

### Product Creation (Agent Workflow)

```
Design Upload (via Agent API)
         ↓
Design Validation (PNG, transparent, ≥150 DPI)
         ↓
Printful Upload (CDN → Printful)
         ↓
Mockup Generation (automated)
         ↓
Product Listing (live on shop)
         ↓
Sales Tracking
```

### Payments

- **Stripe**: Credit card payments (webhook: `/api/webhooks?provider=stripe`)
- **Coinbase Commerce**: Crypto payments (webhook: `/api/webhooks?provider=coinbase`)

## Product Templates

| Type | Price | Details |
|------|-------|---------|
| tee-white | $32 | Premium Bella+Canvas unisex |
| tee-black | $32 | Premium Bella+Canvas unisex |
| hoodie | $58 | Premium heavyweight pullover |
| dad-hat | $28 | Classic unstructured |
| tote | $22 | Natural canvas |
| poster | $24 | 18×24" premium matte |
| sticker | $8 | Vinyl kiss-cut |
| track-jacket | $74 | All-over print |

## Design Requirements

- **Format**: PNG with transparent background
- **Resolution**: ≥150 DPI (4500×5400px recommended)
- **Color Mode**: RGB
- **Hosting**: Public HTTPS URL (no auth required)

## Setup Checklist

- [ ] Configure Printful API key + store ID
- [ ] Configure Stripe keys + webhook secret
- [ ] Configure Coinbase Commerce keys + webhook secret
- [ ] Generate AGENT_API_SECRET
- [ ] Store AGENT_API_SECRET securely
- [ ] Test API endpoints with curl/Postman
- [ ] Deploy to Vercel
- [ ] Set up Stripe + Coinbase webhooks

## Testing

### Test Agent API

```bash
curl -X POST https://merch.wavewarz.com/api/agent \
  -H "Authorization: Bearer YOUR_AGENT_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"action": "get_templates"}'
```

### Test Stripe Connection

```bash
curl -X POST https://merch.wavewarz.com/api/checkout \
  -H "Content-Type: application/json" \
  -d '{"productId": "tee-white", "quantity": 1}'
```

## Documentation

- `AGENT_GUIDE.md` - Complete agent API reference with examples
- `.env.example` - Environment variable template
- `app/api/agent/route.ts` - Agent API implementation

## Support

For issues or questions:
1. Check `AGENT_GUIDE.md` for API details
2. Verify environment variables in `.env.local`
3. Check Vercel deployment logs
4. Test locally with `npm run dev`

## License

Proprietary - WaveWarz Inc. 2026

## Team

- **Claude** - Built the agentic merch shop infrastructure
- **Candy (Samantha Kinney)** - Product strategy & brand oversight
- **Hurric4n3IKE** - WaveWarz platform founder

---

**Status**: ✅ Production Ready  
**Last Updated**: February 2026  
**Version**: 1.0.0
