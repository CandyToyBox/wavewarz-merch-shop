// lib/printful.ts
// Printful API v1 + v2 client for WaveWarz Merch Shop

const PRINTFUL_BASE = 'https://api.printful.com';
const PRINTFUL_BASE_V2 = 'https://api.printful.com/v2';

function getHeaders() {
  return {
    'Authorization': `Bearer ${process.env.PRINTFUL_API_KEY}`,
    'Content-Type': 'application/json',
    'X-PF-Store-Id': process.env.PRINTFUL_STORE_ID || '',
  };
}

async function pfFetch(path: string, options: RequestInit = {}, v2 = false) {
  const base = v2 ? PRINTFUL_BASE_V2 : PRINTFUL_BASE;
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { ...getHeaders(), ...(options.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `Printful error: ${res.status}`);
  return v2 ? data.data : data.result;
}

// ── CATALOG ──────────────────────────────────────────

/** Get all catalog products (paginated). Returns first 100 apparel/accessories */
export async function getCatalogProducts(categoryId?: number) {
  const params = new URLSearchParams({ limit: '100' });
  if (categoryId) params.set('category_id', String(categoryId));
  return pfFetch(`/products?${params}`);
}

/** Get a single catalog product with variants */
export async function getCatalogProduct(productId: number) {
  return pfFetch(`/products/${productId}`);
}

/** Get variants for a product */
export async function getCatalogVariants(productId: number) {
  return pfFetch(`/products/${productId}/variants`);
}

// ── STORE PRODUCTS ────────────────────────────────────

/** List all products in your Printful store */
export async function getStoreProducts() {
  return pfFetch('/store/products');
}

/** Get a specific store product with sync variants */
export async function getStoreProduct(productId: number | string) {
  return pfFetch(`/store/products/${productId}`);
}

/** 
 * Create a new product in your Printful store.
 * This is what the agent calls after uploading a design.
 * 
 * @param payload - Product creation payload
 * @example
 * createStoreProduct({
 *   sync_product: { name: "WaveWarz Logo Tee", thumbnail: "https://..." },
 *   sync_variants: [
 *     {
 *       retail_price: "29.99",
 *       variant_id: 4011, // Bella+Canvas 3001 - S
 *       files: [{ url: "https://your-cdn.com/design.png", type: "front" }]
 *     }
 *   ]
 * })
 */
export async function createStoreProduct(payload: {
  sync_product: {
    name: string;
    thumbnail?: string;
    is_ignored?: boolean;
  };
  sync_variants: Array<{
    variant_id: number;
    retail_price: string;
    files: Array<{
      url: string;
      type: string; // "front", "back", "label", etc.
    }>;
  }>;
}) {
  return pfFetch('/store/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Update a store product */
export async function updateStoreProduct(productId: number | string, payload: object) {
  return pfFetch(`/store/products/${productId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

/** Delete a store product */
export async function deleteStoreProduct(productId: number | string) {
  return pfFetch(`/store/products/${productId}`, { method: 'DELETE' });
}

// ── MOCKUPS ───────────────────────────────────────────

/**
 * Generate mockup images for a product.
 * Mockups are async — poll or use webhook.
 * 
 * @param catalogProductId - Printful catalog product ID (e.g. 71 = Bella+Canvas Tee)
 * @param variantIds - Array of variant IDs to generate mockups for
 * @param designUrl - Public URL to your design file (PNG, transparent bg)
 * @param placement - "front" | "back" | "left" | "right"
 */
export async function generateMockup(
  catalogProductId: number,
  variantIds: number[],
  designUrl: string,
  placement: string = 'front'
) {
  return pfFetch(`/mockup-generator/create-task/${catalogProductId}`, {
    method: 'POST',
    body: JSON.stringify({
      variant_ids: variantIds,
      format: 'jpg',
      files: [
        {
          placement,
          image_url: designUrl,
          position: {
            area_width: 1800,
            area_height: 2400,
            width: 1800,
            height: 1800,
            top: 300,
            left: 0,
          },
        },
      ],
    }),
  });
}

/** Get mockup task result (poll after generateMockup) */
export async function getMockupTask(taskKey: string) {
  return pfFetch(`/mockup-generator/task?task_key=${taskKey}`);
}

/** Get available mockup styles for a product */
export async function getMockupStyles(catalogProductId: number) {
  return pfFetch(`/mockup-generator/templates/${catalogProductId}`);
}

// ── FILES ─────────────────────────────────────────────

/**
 * Upload a design file to Printful's library.
 * Returns a file object with an ID you can reference in orders.
 */
export async function uploadFile(fileUrl: string, filename: string, type: string = 'default') {
  return pfFetch('/files', {
    method: 'POST',
    body: JSON.stringify({
      type,
      url: fileUrl,
      filename,
    }),
  });
}

/** Get a file from Printful library */
export async function getFile(fileId: number) {
  return pfFetch(`/files/${fileId}`);
}

// ── ORDERS ────────────────────────────────────────────

/**
 * Submit an order to Printful for fulfillment.
 * Call this after payment is confirmed (via Stripe/Coinbase webhook).
 */
export async function createOrder(payload: {
  external_id: string; // Your order ID
  shipping: string;    // "STANDARD", "EXPRESS", etc.
  recipient: {
    name: string;
    address1: string;
    address2?: string;
    city: string;
    state_code: string;
    country_code: string;
    zip: string;
    email: string;
    phone?: string;
  };
  items: Array<{
    sync_variant_id?: number;
    variant_id?: number;
    quantity: number;
    retail_price: string;
    name: string;
    files?: Array<{ url: string; type: string }>;
  }>;
  retail_costs?: {
    subtotal: string;
    shipping: string;
    total: string;
    currency: string;
  };
}) {
  return pfFetch('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Confirm a draft order (moves it to fulfillment queue) */
export async function confirmOrder(orderId: number | string) {
  return pfFetch(`/orders/${orderId}/confirm`, { method: 'POST' });
}

/** Get order status */
export async function getOrder(orderId: number | string) {
  return pfFetch(`/orders/${orderId}`);
}

/** List orders */
export async function listOrders(status?: string, limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (status) params.set('status', status);
  return pfFetch(`/orders?${params}`);
}

// ── SHIPPING ──────────────────────────────────────────

/** Get shipping rates for a cart */
export async function getShippingRates(payload: {
  recipient: {
    address1: string;
    city: string;
    country_code: string;
    zip: string;
    state_code?: string;
  };
  items: Array<{
    variant_id?: number;
    sync_variant_id?: number;
    quantity: number;
  }>;
  currency?: string;
}) {
  return pfFetch('/shipping/rates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── CATEGORIES ────────────────────────────────────────

/** Get Printful product categories (for filtering) */
export async function getCategories() {
  return pfFetch('/categories');
}

// ── MUSIC FAN PRODUCT IDs (Printful catalog) ─────────
// Common product IDs for quick reference
export const PRINTFUL_PRODUCTS = {
  BELLA_CANVAS_TEE: 71,           // Bella+Canvas 3001 Unisex Tee
  BELLA_CANVAS_HOODIE: 146,       // Bella+Canvas Unisex Hoodie
  GILDAN_TEE: 19,                 // Gildan 64000 Unisex Tee
  PREMIUM_TEE: 586,               // Premium Heavyweight Box Cut Tee
  DAD_HAT: 325,                   // Classic Dad Hat
  SNAPBACK: 330,                  // Snapback Hat
  FLEXFIT_SNAPBACK: 334,          // Premium Snapback
  TOTE_BAG: 68,                   // Natural Canvas Tote
  PHONE_CASE_IPHONE: 266,         // iPhone Snap Case
  ENAMEL_PIN: 651,                // Custom Enamel Pin
  POSTER_18x24: 160,              // Premium Poster 18x24
  VINYL_STICKER: 358,             // Vinyl Kiss Cut Sticker Sheet
  MUG_11oz: 19,                   // White 11oz Mug
  SOCKS: 489,                     // All-Over Print Socks
  TRACK_JACKET: 447,              // All-Over Print Track Jacket
};

// Default variant IDs for common sizes (Bella+Canvas 3001)
export const TEE_VARIANTS = {
  WHITE: {
    S: 4011, M: 4012, L: 4013, XL: 4014, '2XL': 4017
  },
  BLACK: {
    S: 4011, M: 4012, L: 4013, XL: 4014, '2XL': 4017
  }
};
