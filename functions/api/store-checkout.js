/* Meechie's World Store checkout — uses the SAME Stripe already connected
 * to this site for Coins/DJ (Cloudflare Pages env STRIPE_SECRET_KEY).
 * Buy click -> POST {slug} -> Stripe Checkout Session (Malik's prices,
 * server-side catalog, shipping address + phone collected) -> customer
 * pays on Stripe -> /api/stripe-webhook auto-orders from supplier.
 * No key in code, ever. Key presence only is reported on GET. */
const CATALOG = {
  "lav-mics":        { name: "Wireless Lav Mics 2-Pack",              price: 2999 },
  "spin-scrubber":   { name: "Electric Spin Scrubber 7-in-1",         price: 4499 },
  "charging-station":{ name: "3-in-1 Charging Station",               price: 2999 },
  "mini-vacuum":     { name: "Mini Desktop Vacuum",                   price: 1999 },
  "pet-roller":      { name: "Pet Hair Roller — Self-Cleaning",       price: 1499 },
  "hand-warmer":     { name: "Rechargeable Hand Warmer",              price: 1999 },
  "squishy-bundle":  { name: "Squishy Dumpling & Butter Bundle",      price: 1499 },
  "mw-hoodie":       { name: "Meechie's World Hoodie — Black & Gold", price: 4999 },
};

export async function onRequestGet(ctx) {
  return Response.json({ ok: true, service: "mw-store-checkout",
    stripe_key_present: !!ctx.env.STRIPE_SECRET_KEY,
    products: Object.keys(CATALOG) });
}

export async function onRequestPost(ctx) {
  if (!ctx.env.STRIPE_SECRET_KEY)
    return Response.json({ error: "Stripe not switched on yet." }, { status: 501 });
  const b = await ctx.request.json().catch(() => ({}));
  const slug = String(b.slug || "").trim();
  const product = CATALOG[slug];
  if (!product) return Response.json({ error: "Unknown product." }, { status: 400 });
  const origin = new URL(ctx.request.url).origin;
  const form = {
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(product.price),
    "line_items[0][price_data][product_data][name]": product.name,
    "shipping_address_collection[allowed_countries][0]": "US",
    "phone_number_collection[enabled]": "true",
    client_reference_id: slug,
    "metadata[slug]": slug,
    "metadata[source]": "mw-store",
    success_url: origin + "/store/?paid=1",
    cancel_url: origin + "/store/",
  };
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: "Bearer " + ctx.env.STRIPE_SECRET_KEY,
      "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url)
    return Response.json({ error: (j.error && j.error.message) || "Stripe error " + r.status },
      { status: 502 });
  return Response.json({ url: j.url, livemode: !!j.livemode, slug });
}
