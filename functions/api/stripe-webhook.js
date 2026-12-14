/* Meechie's World Store — Stripe webhook → automatic supplier order.
 * Buy click → Stripe Payment Link checkout (Malik's Stripe) → this webhook
 * verifies Stripe's signature, records the order, and auto-forwards it to
 * the supplier (CJ Dropshipping / Printify) so the product ships straight
 * to the customer. Malik keeps retail − supplier − shipping − Stripe fee.
 *
 * Cloudflare Pages env vars (set in dashboard, never in code):
 *   STRIPE_WEBHOOK_SECRET  signing secret from Stripe webhook endpoint
 *   CJ_ACCESS_TOKEN        CJ Dropshipping API token (7 of 8 products)
 *   PRINTIFY_TOKEN         Printify API token (hoodie)
 *   PRINTIFY_SHOP_ID       Printify shop id
 *   CJ_PRODUCT_IDS         JSON map slug -> CJ variant id (vid)
 *   PRINTIFY_PRODUCT_ID / PRINTIFY_VARIANT_ID  hoodie ids
 * Without supplier tokens the paid order is recorded as QUEUED-FOR-FULFILLMENT
 * (never lost) and forwards automatically once tokens are set + event resent.
 */
const CATALOG = {
  "lav-mics":       { name: "Wireless Lav Mics 2-Pack",        price: 2999, supplier: "cj" },
  "spin-scrubber":  { name: "Electric Spin Scrubber 7-in-1",   price: 4499, supplier: "cj" },
  "charging-station":{ name: "3-in-1 Charging Station",        price: 2999, supplier: "cj" },
  "mini-vacuum":    { name: "Mini Desktop Vacuum",             price: 1999, supplier: "cj" },
  "pet-roller":     { name: "Pet Hair Roller — Self-Cleaning", price: 1499, supplier: "cj" },
  "hand-warmer":    { name: "Rechargeable Hand Warmer",        price: 1999, supplier: "cj" },
  "squishy-bundle": { name: "Squishy Dumpling & Butter Bundle",price: 1499, supplier: "cj" },
  "mw-hoodie":      { name: "Meechie's World Hoodie — Black & Gold", price: 4999, supplier: "printify" },
};

async function verifyStripeSignature(payload, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key,
    new TextEncoder().encode(parts.t + "." + payload));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === parts.v1;
}

async function recordDoc(env, path, data) {
  // Site law: every server doc write also inserts a changes row.
  const base = env.MW_API_BASE || "https://meechiesworldinc.com/api/cf/rest";
  const headers = { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 MW-Store-Webhook" };
  if (env.MW_API_TOKEN) headers.Authorization = "Bearer " + env.MW_API_TOKEN;
  const post = (body) => fetch(base, { method: "POST", headers, body: JSON.stringify(body) });
  let ok = false;
  try {
    const r = await post({ table: "docs", op: "insert", rows: [{ path, data }] });
    ok = r.ok;
    await post({ table: "changes", op: "insert",
      rows: [{ path, data: { kind: "store-order", at: new Date().toISOString() } }] });
  } catch (e) { ok = false; }
  return ok;
}

async function forwardCJ(env, slug, order) {
  if (!env.CJ_ACCESS_TOKEN) return { status: "QUEUED-FOR-FULFILLMENT", reason: "CJ token not set" };
  let vids = {};
  try { vids = JSON.parse(env.CJ_PRODUCT_IDS || "{}"); } catch (e) {}
  if (!vids[slug]) return { status: "QUEUED-FOR-FULFILLMENT", reason: "CJ variant id not mapped for " + slug };
  const a = order.shipping || {};
  const r = await fetch("https://developers.cjdropshipping.com/api2.0/v1/shopping/order/createOrderV2", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CJ-Access-Token": env.CJ_ACCESS_TOKEN },
    body: JSON.stringify({
      orderNumber: order.id, shippingZip: a.postal_code || "", shippingCountryCode: a.country || "US",
      shippingCountry: a.country || "United States", shippingProvince: a.state || "",
      shippingCity: a.city || "", shippingAddress: [a.line1, a.line2].filter(Boolean).join(" "),
      shippingCustomerName: order.customer_name || "", shippingPhone: order.customer_phone || "",
      remark: "Meechie's World Store " + slug, fromCountryCode: "US",
      products: [{ vid: vids[slug], quantity: order.quantity || 1 }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok && j.result
    ? { status: "SUPPLIER-ORDERED", supplier: "cj", supplier_order: j.data && j.data.orderId }
    : { status: "QUEUED-FOR-FULFILLMENT", reason: "CJ rejected: " + (j.message || r.status) };
}

async function forwardPrintify(env, slug, order) {
  if (!env.PRINTIFY_TOKEN || !env.PRINTIFY_SHOP_ID)
    return { status: "QUEUED-FOR-FULFILLMENT", reason: "Printify token/shop not set" };
  const a = order.shipping || {};
  const r = await fetch(`https://api.printify.com/v1/shops/${env.PRINTIFY_SHOP_ID}/orders.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.PRINTIFY_TOKEN },
    body: JSON.stringify({
      external_id: order.id, label: "Meechie's World Store " + slug,
      line_items: [{ product_id: env.PRINTIFY_PRODUCT_ID,
        variant_id: Number(env.PRINTIFY_VARIANT_ID || 0), quantity: order.quantity || 1 }],
      shipping_method: 1, is_printify_express: false, send_shipping_notification: true,
      address_to: { first_name: (order.customer_name || "Customer").split(" ")[0],
        last_name: (order.customer_name || "").split(" ").slice(1).join(" ") || "-",
        email: order.customer_email || "", phone: order.customer_phone || "",
        country: a.country || "US", region: a.state || "", address1: a.line1 || "",
        address2: a.line2 || "", city: a.city || "", zip: a.postal_code || "" },
    }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok
    ? { status: "SUPPLIER-ORDERED", supplier: "printify", supplier_order: j.id }
    : { status: "QUEUED-FOR-FULFILLMENT", reason: "Printify rejected: " + r.status };
}

export async function onRequestPost(ctx) {
  const payload = await ctx.request.text();
  const ok = await verifyStripeSignature(payload,
    ctx.request.headers.get("stripe-signature"), ctx.env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return new Response("Invalid signature", { status: 400 });
  let event;
  try { event = JSON.parse(payload); } catch (e) { return new Response("Bad JSON", { status: 400 }); }
  if (event.type !== "checkout.session.completed")
    return Response.json({ received: true, ignored: event.type });
  const s = event.data.object;
  if (s.payment_status !== "paid") return Response.json({ received: true, unpaid: true });
  const slug = (s.client_reference_id || (s.metadata && s.metadata.slug) || "").trim();
  const product = CATALOG[slug];
  const order = {
    id: s.id, slug, product: product ? product.name : slug,
    amount_paid_cents: s.amount_total, currency: s.currency,
    customer_email: s.customer_details && s.customer_details.email,
    customer_name: (s.shipping_details && s.shipping_details.name) ||
      (s.customer_details && s.customer_details.name),
    customer_phone: s.customer_details && s.customer_details.phone,
    shipping: (s.shipping_details && s.shipping_details.address) ||
      (s.customer_details && s.customer_details.address) || {},
    quantity: 1, paid_at: new Date().toISOString(),
    price_matches_catalog: product ? s.amount_total >= product.price : false,
  };
  let fulfillment = { status: "QUEUED-FOR-FULFILLMENT", reason: "unknown product slug" };
  if (product && order.price_matches_catalog) {
    fulfillment = product.supplier === "printify"
      ? await forwardPrintify(ctx.env, slug, order)
      : await forwardCJ(ctx.env, slug, order);
  }
  order.fulfillment = fulfillment;
  order.recorded = await recordDoc(ctx.env, "store/orders/" + s.id, order);
  return Response.json({ received: true, order: s.id, fulfillment: fulfillment.status });
}

export async function onRequestGet() {
  return Response.json({ ok: true, service: "mw-store-stripe-webhook",
    expects: "POST checkout.session.completed from Stripe" });
}
