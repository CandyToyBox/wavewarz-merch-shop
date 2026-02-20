// app/api/agent/route.ts
// ================================================================
// WAVEWARZ MERCH AGENT API
// ================================================================
// This is the main endpoint your AI agent calls to manage the shop.
// Protected by AGENT_API_SECRET in Authorization header.
//
// Agent capabilities:
//   - Upload a design file URL → get mockups → auto-list products
//   - Update product prices, descriptions, names
//   - Get sales reports
//   - Manage catalog (add/remove products)
//   - Check order status
//   - Set featured products
//
// The agent authenticates with:
//   Authorization: Bearer <AGENT_API_SECRET>
// ================================================================

import { NextRequest, NextResponse } from 'next/server';
import {
  createStoreProduct,
  generateMockup,
  getMockupTask,
  uploadFile,
  getStoreProducts,
  getStoreProduct,
  updateStoreProduct,
  deleteStoreProduct,
  listOrders,
  getOrder,
  PRINTFUL_PRODUCTS,
} from '@/lib/printful';

// ── Auth middleware ───────────────────────────────────────────────

function authenticateAgent(req: NextRequest): boolean {
  const auth = req.headers.get('Authorization');
  if (!auth) return false;
  const token = auth.replace('Bearer ', '');
  return token === process.env.AGENT_API_SECRET;
}

// ── Music fan product templates ───────────────────────────────────
// Pre-configured product blueprints for common merch types
// Agent can use these shorthand names instead of raw Printful IDs

const PRODUCT_TEMPLATES: Record<string, {
  catalogProductId: number;
  variantIds: number[];
  placement: string;
  defaultPrice: string;
  description: string;
}> = {
  'tee-white': {
    catalogProductId: PRINTFUL_PRODUCTS.BELLA_CANVAS_TEE,
    variantIds: [4011, 4012, 4013, 4014, 4017], // S, M, L, XL, 2XL white
    placement: 'front',
    defaultPrice: '32.00',
    description: 'Premium Bella+Canvas unisex tee. Ultra-soft 100% cotton.',
  },
  'tee-black': {
    catalogProductId: PRINTFUL_PRODUCTS.BELLA_CANVAS_TEE,
    variantIds: [4011, 4012, 4013, 4014, 4017], // black variants
    placement: 'front',
    defaultPrice: '32.00',
    description: 'Premium Bella+Canvas unisex black tee.',
  },
  'hoodie': {
    catalogProductId: PRINTFUL_PRODUCTS.BELLA_CANVAS_HOODIE,
    variantIds: [9966, 9967, 9968, 9969, 9970], // S-2XL
    placement: 'front',
    defaultPrice: '58.00',
    description: 'Premium heavyweight pullover hoodie. Unisex fit.',
  },
  'dad-hat': {
    catalogProductId: PRINTFUL_PRODUCTS.DAD_HAT,
    variantIds: [12345], // update with real variant IDs
    placement: 'front',
    defaultPrice: '28.00',
    description: 'Classic unstructured dad hat with embroidered design.',
  },
  'snapback': {
    catalogProductId: PRINTFUL_PRODUCTS.SNAPBACK,
    variantIds: [12346],
    placement: 'front',
    defaultPrice: '34.00',
    description: 'Premium snapback cap.',
  },
  'tote': {
    catalogProductId: PRINTFUL_PRODUCTS.TOTE_BAG,
    variantIds: [10868],
    placement: 'front',
    defaultPrice: '22.00',
    description: 'Natural canvas tote bag. Eco-friendly.',
  },
  'poster': {
    catalogProductId: PRINTFUL_PRODUCTS.POSTER_18x24,
    variantIds: [7369],
    placement: 'default',
    defaultPrice: '24.00',
    description: '18×24" premium matte poster. Perfect wall art for music fans.',
  },
  'sticker': {
    catalogProductId: PRINTFUL_PRODUCTS.VINYL_STICKER,
    variantIds: [10151],
    placement: 'default',
    defaultPrice: '8.00',
    description: 'Vinyl kiss-cut sticker. Weatherproof.',
  },
  'track-jacket': {
    catalogProductId: PRINTFUL_PRODUCTS.TRACK_JACKET,
    variantIds: [13001, 13002, 13003, 13004],
    placement: 'front',
    defaultPrice: '74.00',
    description: 'All-over print track jacket. Bold statement piece.',
  },
};

// ── Action Handlers ───────────────────────────────────────────────

/**
 * ACTION: upload_and_list
 * 
 * The most common agent action. Give it a design URL and product types,
 * it handles the rest: uploads design, generates mockups, creates listings.
 * 
 * Payload:
 * {
 *   action: "upload_and_list",
 *   design_url: "https://your-cdn.com/design.png",  // public URL, transparent PNG
 *   product_name: "WaveWarz Season 1 Drop",
 *   product_types: ["tee-white", "tee-black", "hoodie", "dad-hat"],
 *   price_override?: { "tee-white": "35.00" },       // optional custom prices
 *   description?: "Limited drop for Season 1 battles."
 * }
 */
async function handleUploadAndList(body: {
  design_url: string;
  product_name: string;
  product_types: string[];
  price_override?: Record<string, string>;
  description?: string;
}) {
  const results = [];

  for (const type of body.product_types) {
    const template = PRODUCT_TEMPLATES[type];
    if (!template) {
      results.push({ type, error: `Unknown product type: ${type}` });
      continue;
    }

    try {
      // 1. Upload design file to Printful
      const file = await uploadFile(
        body.design_url,
        `${body.product_name.replace(/\s+/g, '_')}_${type}.png`,
        'default'
      );

      // 2. Generate mockup (async — returns task key)
      const mockupTask = await generateMockup(
        template.catalogProductId,
        template.variantIds,
        body.design_url,
        template.placement
      );

      // 3. Create store product listing
      const price = body.price_override?.[type] || template.defaultPrice;

      const product = await createStoreProduct({
        sync_product: {
          name: `${body.product_name} — ${type.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}`,
          thumbnail: body.design_url,
        },
        sync_variants: template.variantIds.map(variantId => ({
          variant_id: variantId,
          retail_price: price,
          files: [
            {
              url: body.design_url,
              type: template.placement,
            },
          ],
        })),
      });

      results.push({
        type,
        success: true,
        product_id: product.id,
        product_name: product.name,
        mockup_task_key: mockupTask.task_key,
        price,
        message: `Listed! Mockup generating (poll /api/agent with action=get_mockup&task_key=${mockupTask.task_key})`,
      });

    } catch (err: unknown) {
      results.push({
        type,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    success: true,
    listed: results.filter(r => (r as { success?: boolean }).success).length,
    failed: results.filter(r => (r as { error?: string }).error).length,
    results,
  };
}

/**
 * ACTION: get_mockup
 * Poll the status of an async mockup generation task.
 */
async function handleGetMockup(taskKey: string) {
  const task = await getMockupTask(taskKey);
  return {
    status: task.status, // "pending" | "completed" | "failed"
    mockups: task.mockups || [],
    message: task.status === 'pending'
      ? 'Still generating, try again in 10 seconds'
      : task.status === 'completed'
        ? 'Mockups ready!'
        : 'Generation failed',
  };
}

/**
 * ACTION: list_products
 * Get all products currently in the shop.
 */
async function handleListProducts() {
  const products = await getStoreProducts();
  return {
    count: products.length,
    products: products.map((p: {
      id: number;
      sync_product: { name: string; thumbnail_url: string };
      synced: number;
      sync_variant_count: number;
    }) => ({
      id: p.id,
      name: p.sync_product.name,
      thumbnail: p.sync_product.thumbnail_url,
      variants: p.sync_variant_count,
      is_synced: p.synced > 0,
    })),
  };
}

/**
 * ACTION: update_product
 * Update a product's name, price, or description.
 */
async function handleUpdateProduct(body: {
  product_id: number | string;
  name?: string;
  retail_price?: string;
}) {
  const update: Record<string, unknown> = {};
  if (body.name) {
    update.sync_product = { name: body.name };
  }
  if (body.retail_price) {
    // Get current product to update all variants
    const current = await getStoreProduct(body.product_id) as {
      sync_variants: Array<{ id: number }>;
    };
    update.sync_variants = current.sync_variants.map((v) => ({
      id: v.id,
      retail_price: body.retail_price,
    }));
  }

  const updated = await updateStoreProduct(body.product_id, update);
  return { success: true, product: updated };
}

/**
 * ACTION: remove_product
 * Remove a product from the shop.
 */
async function handleRemoveProduct(productId: number | string) {
  await deleteStoreProduct(productId);
  return { success: true, message: `Product ${productId} removed.` };
}

/**
 * ACTION: list_orders
 * Get recent orders. Useful for the agent to report on shop performance.
 */
async function handleListOrders(status?: string, limit = 20) {
  const orders = await listOrders(status, limit);
  return {
    count: orders.length,
    orders: orders.map((o: {
      id: number;
      status: string;
      external_id: string;
      shipping_service_name: string;
      retail_costs: { total: string; currency: string };
      created: number;
    }) => ({
      id: o.id,
      status: o.status,
      external_id: o.external_id,
      shipping: o.shipping_service_name,
      total: o.retail_costs.total,
      currency: o.retail_costs.currency,
      created: new Date(o.created * 1000).toISOString(),
    })),
  };
}

/**
 * ACTION: get_order
 * Get a single order's status and tracking.
 */
async function handleGetOrder(orderId: number | string) {
  const order = await getOrder(orderId) as {
    id: number;
    status: string;
    external_id: string;
    recipient: { name: string; address1: string; city: string; country_code: string };
    items: Array<{ name: string; quantity: number; retail_price: string }>;
    retail_costs: { total: string; currency: string };
    shipments: Array<{ tracking_number: string; tracking_url: string; ship_date: string }>;
  };
  return {
    id: order.id,
    status: order.status,
    external_id: order.external_id,
    recipient: order.recipient,
    items: order.items,
    total: order.retail_costs.total,
    tracking: order.shipments?.[0] || null,
  };
}

/**
 * ACTION: get_templates
 * Returns available product type templates the agent can use.
 */
function handleGetTemplates() {
  return {
    available_types: Object.entries(PRODUCT_TEMPLATES).map(([key, val]) => ({
      type: key,
      description: val.description,
      default_price: val.defaultPrice,
    })),
    usage_example: {
      action: 'upload_and_list',
      design_url: 'https://your-cdn.com/design.png',
      product_name: 'Battle Season 2 Drop',
      product_types: ['tee-white', 'tee-black', 'hoodie'],
      description: 'Limited drop for WaveWarz Season 2 winners.',
    },
  };
}

// ── Main Route Handler ────────────────────────────────────────────

export async function POST(req: NextRequest) {
  if (!authenticateAgent(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const action = body.action as string;

  try {
    let result;

    switch (action) {
      case 'upload_and_list':
        result = await handleUploadAndList(body as Parameters<typeof handleUploadAndList>[0]);
        break;

      case 'get_mockup':
        result = await handleGetMockup(body.task_key as string);
        break;

      case 'list_products':
        result = await handleListProducts();
        break;

      case 'update_product':
        result = await handleUpdateProduct(body as Parameters<typeof handleUpdateProduct>[0]);
        break;

      case 'remove_product':
        result = await handleRemoveProduct(body.product_id as number | string);
        break;

      case 'list_orders':
        result = await handleListOrders(
          body.status as string | undefined,
          body.limit as number | undefined
        );
        break;

      case 'get_order':
        result = await handleGetOrder(body.order_id as number | string);
        break;

      case 'get_templates':
        result = handleGetTemplates();
        break;

      default:
        return NextResponse.json({
          error: `Unknown action: ${action}`,
          available_actions: [
            'upload_and_list',
            'get_mockup',
            'list_products',
            'update_product',
            'remove_product',
            'list_orders',
            'get_order',
            'get_templates',
          ],
        }, { status: 400 });
    }

    return NextResponse.json({ ok: true, action, ...result });

  } catch (err: unknown) {
    console.error(`Agent action ${action} failed:`, err);
    return NextResponse.json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  if (!authenticateAgent(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');

  if (action === 'get_templates') {
    return NextResponse.json({ ok: true, ...handleGetTemplates() });
  }

  if (action === 'list_products') {
    const result = await handleListProducts();
    return NextResponse.json({ ok: true, ...result });
  }

  if (action === 'get_mockup') {
    const taskKey = searchParams.get('task_key');
    if (!taskKey) return NextResponse.json({ error: 'task_key required' }, { status: 400 });
    const result = await handleGetMockup(taskKey);
    return NextResponse.json({ ok: true, ...result });
  }

  return NextResponse.json({
    message: 'WaveWarz Merch Agent API',
    version: '1.0',
    docs: 'POST /api/agent with action + payload. GET /api/agent?action=get_templates for available actions.',
    auth: 'Authorization: Bearer <AGENT_API_SECRET>',
  });
}
