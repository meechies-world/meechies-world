/* Meechie's World Coins: members buy coins (Stripe Checkout), send paid gifts, and the person who
 * receives a gift earns 40% of its value; Meechie keeps 60%. Members ask to cash out their earnings and
 * Meechie pays them himself (Cash App / PayPal / Zelle), then marks the request paid.
 *
 * Owner setup (he enters these himself in Cloudflare → Pages → meechies-world → Settings → Variables and secrets):
 *   STRIPE_SECRET_KEY      his Stripe secret key (sk_live_… or sk_test_… to try it first)
 *   STRIPE_WEBHOOK_SECRET  from Stripe → Developers → Webhooks, endpoint https://meechiesworldinc.com/api/coins/webhook,
 *                          event checkout.session.completed
 * Until STRIPE_SECRET_KEY is set, gifts stay free like before.
 *
 * 1 coin = 1 cent of value. Stripe's card fee comes out of Meechie's 60%. */
import { json, userFrom, isAdmin, setup, take, change, uuid, sha256hex } from "../../../lib/cf.js";
import { creditPurse, purseView, createProposal, decideProposal, setUsablePct, setFrozen } from "../../../lib/purse.js";
import { cjCreateOrder, cjPayBalance } from "../../../lib/cj.js";
import { getSecret } from "../../../lib/secrets.js";

export const PACKS = { p100: { coins: 100, cents: 100 }, p550: { coins: 550, cents: 500 }, p1150: { coins: 1150, cents: 1000 }, p3000: { coins: 3000, cents: 2500 }, p6250: { coins: 6250, cents: 5000 } };
/* Paid eBooks sold on the site itself (Stripe Checkout, $10 each). The book's
 * pages live in books/<id>.json on the site; a completed purchase unlocks
 * the reader for the buyer. Only books listed here can be bought — the
 * Harlem book joins once its pages file is on the site. */
const BOOKS = {
  "tiktok-the-opportunity": { name: "TikTok: The Opportunity", cents: 1000 },
  "meechies-world-story-and-blueprint": { name: "Meechie's World: The Story and the Blueprint", cents: 1000 },
  "faith-the-foundation": { name: "Faith: The Foundation", cents: 1000 },
  "spacex-the-mission": { name: "SpaceX: The Mission", cents: 1000 },
  "pyramids-of-egypt-luxury-edition": { name: "The Pyramids of Egypt — Complete Luxury Edition", cents: 1000 },
};
const bookOwned = async (env, uid, book) => !!(await env.DB.prepare("select 1 from book_orders where uid = ? and book = ?").bind(uid, book).first());
/* MwTiklivebot sold on the site itself (Stripe Checkout, one-time purchase).
 * Launch price $19.99 (1999 cents); regular price $25 (2500 cents) when the
 * launch ends — flip `cents` to 2500 then. FULL unlock $300 (30000 cents):
 * every advanced capability (browser, hands, brain, soul/heart, emotion AI,
 * SpaceX, growth, auto-battle, best-of-breed, coding) in one key, minted
 * with the "F" edition letter (see licenseMintKey below). The buyer is a
 * site member; the webhook records the order (mwtiklivebot_orders) and
 * lands the sale in Meechie's purse, then AUTOMATICALLY fulfils it: the
 * webhook mints a key, REGISTERS it on the license server (a key must be
 * registered before it can activate — see "ONLINE license server"
 * below, and ARCHITECTURE.md, step 9), and emails the buyer the key +
 * the Windows download link. Nobody touches anything. If the email
 * fails, the key is still on the buyer's success page (the delivery
 * row), and the order row is the fulfilment list for the owner. */
const MW_TIKLIVEBOT = { name: "MwTiklivebot", cents: 1999, regularCents: 2500, fullCents: 30000 };
/* MeechieBot Studio (/livebot/) unlock, paid with coins (owner, 2026-11-28: "$20 using the coin system").
 * 2,000 coins one-time (1 coin = 1 cent). The whole price is the owner's (no member share). The owner's
 * own accounts always count as unlocked. livebot_orders is the entitlement the /api/livebot relay checks. */
const LIVEBOT_COINS = 2000;
const livebotOwned = async (env, uid) => !!(await env.DB.prepare("select 1 from livebot_orders where uid = ?").bind(uid).first());
const mwtiklivebotOwned = async (env, uid) => !!(await env.DB.prepare("select 1 from mwtiklivebot_orders where uid = ?").bind(uid).first());
const mwtiklivebotOwnedFull = async (env, uid) => !!(await env.DB.prepare("select 1 from mwtiklivebot_orders where uid = ? and edition = 'full'").bind(uid).first());
/* Armonia — $20/month add-on subscription (2026-11-28, Malik's pick).
 * ARMONIA_CENTS is the monthly price in cents (2000 = $20.00); the
 * checkout uses inline recurring price_data, never a Stripe Price ID.
 * Entitlement is status == "active" ONLY — past_due, canceled,
 * unpaid and anything else all mean Armonia is off. */
const ARMONIA_CENTS = 2000;
const armoniaSubForUid = async (env, uid) => await env.DB.prepare("select stripe_subscription_id, status, current_period_end from armonia_subscriptions where uid = ? order by updated_at desc limit 1").bind(uid).first();
const armoniaActiveSub = async (env, uid) => {
  const row = await armoniaSubForUid(env, uid);
  return row && row.status === "active" ? row : null;
};

/* Fax Machine sold on the site itself (Stripe Checkout, 2026-12-02).
 * Four tiers: Starter $5/mo (50 pages/mo incl.), Standard $10/mo
 * (200 pages/mo incl.), Business $25/mo (1,000 pages/mo incl.),
 * Lifetime $150 one-time (500 pages/mo forever). Yearly = 10x the
 * monthly price (2 months free). The checkout uses inline price_data,
 * never a Stripe Price ID — same as the bot and Armonia.
 * Fulfilment: the app is single-owner, so every buyer gets their OWN
 * private copy — a downloadable package (zip) with the app + a
 * standalone server + a buyer README. The webhook records the order
 * (fax_orders) and emails the buyer the download link; the link is
 * also on the buyer's success page (fax_deliveries). The download
 * URL comes from env FAX_MACHINE_DOWNLOAD_URL (a Drive share link,
 * like MWTIKLIVEBOT_DOWNLOAD_URL for the bot), falling back to the
 * Drive link below when the env var is not set yet. Nothing of Malik's
 * — no keys, no numbers, no server secrets — ever ships in a buyer
 * copy. Entitlement: a Lifetime order OR a subscription whose status
 * is "active" — past_due, canceled, unpaid all mean the download is
 * off. 14-day refund, no questions asked — same as MwTiklivebot. */
const FAX_TIERS = {
  starter: { name: "Fax Machine — Starter", monthlyCents: 500, yearlyCents: 5000, pages: 50 },
  standard: { name: "Fax Machine — Standard", monthlyCents: 1000, yearlyCents: 10000, pages: 200 },
  business: { name: "Fax Machine — Business", monthlyCents: 2500, yearlyCents: 25000, pages: 1000 },
  lifetime: { name: "Fax Machine — Lifetime", cents: 15000, pages: 500 },
};
/* The buyer package on Drive (Fax-Machine.zip, 886,709 bytes, uploaded
 * 2026-12-02, anyone-with-link reader — revealed only to entitled
 * buyers via the signed-in GET route + the order email, same exposure
 * model as the bot's installer link). The Cloudflare env var
 * FAX_MACHINE_DOWNLOAD_URL overrides this when set. */
const FAX_DOWNLOAD_URL = "https://drive.google.com/uc?id=10Ahps1egDdvHD997rwpUYVuuDbXTItrI&export=download";
const faxOwnedLifetime = async (env, uid) => !!(await env.DB.prepare("select 1 from fax_orders where uid = ? and tier = 'lifetime'").bind(uid).first());
const faxSubForUid = async (env, uid) => await env.DB.prepare("select stripe_subscription_id, tier, interval, status, current_period_end from fax_subscriptions where uid = ? order by updated_at desc limit 1").bind(uid).first();
const faxActiveSub = async (env, uid) => {
  const row = await faxSubForUid(env, uid);
  return row && row.status === "active" ? row : null;
};
const faxOwned = async (env, uid) => (await faxOwnedLifetime(env, uid)) || !!(await faxActiveSub(env, uid));

/* Fax Machine top-up packs (2026-12-02): extra pages a buyer buys on
 * the site when the plan's included monthly pages run out — the
 * buyer's fax app draws from these pages instead of just tracking a
 * bill. ONE place to change sizes and prices: a pack is priced at
 * the buyer's tier overage rate — Starter/Standard/Lifetime
 * $0.05/page, Business $0.03/page — so 100/200/500 pages cost
 * $5/$10/$25 at the $0.05 rate and $3/$6/$15 at the Business rate.
 * The checkout, the webhook, the sale page and the tests all read
 * from this table; change it here and everything follows. */
const FAX_TOPUP_PACKS = {
  "100": { pages: 100 },
  "200": { pages: 200 },
  "500": { pages: 500 },
};
const FAX_TOPUP_RATE_CENTS = { starter: 5, standard: 5, lifetime: 5, business: 3 };
const faxTopupCents = (tier, pack) => (FAX_TOPUP_RATE_CENTS[tier] ?? 5) * FAX_TOPUP_PACKS[pack].pages;
/* The buyer's tier for top-up pricing: Lifetime wins, otherwise the
 * latest subscription row. The checkout route itself requires an
 * owned plan first, so by the time this runs it is the active tier. */
const faxTierForUid = async (env, uid) => {
  if (await faxOwnedLifetime(env, uid)) return "lifetime";
  const row = await faxSubForUid(env, uid);
  return row ? row.tier : null;
};
/* The top-up code: per buyer, issued at the first top-up purchase.
 * "FXTP-" + 24 hex chars from a crypto UUID (96 bits — not
 * guessable). The code is the app's only credential for balance
 * reads + usage reports, so it is shown ONLY to its owner (their
 * success page + their order email) and it never takes a uid
 * parameter — the code's own row is the owner. */
const faxMintTopupCode = () => "FXTP-" + uuid().replace(/-/g, "").slice(0, 24).toUpperCase();
const faxBalanceForUid = async (env, uid) => await env.DB.prepare("select uid, balance, topup_code, updated_at from fax_balances where uid = ?").bind(uid).first();
const faxBalanceForCode = async (env, code) => await env.DB.prepare("select uid, balance, topup_code, updated_at from fax_balances where topup_code = ?").bind(code).first();
/* CJdropshipping products sold on the site itself (Stripe Checkout).
 * Customer pays through Meechie's Stripe; on payment the webhook auto-creates
 * the CJ order (vid = CJ variant id) and pays it from his CJ balance, so CJ
 * ships it direct. vid/cost/ship are filled in from the CJ product lookup —
 * NEVER guess a vid; an order with a wrong vid goes to the wrong product.
 * cost_cents/ship_cents are the CJ product + shipping cost (US warehouse). */
export const CJ_PRODUCTS = {
  "pimple-patches-star": { name: "Star hydrocolloid pimple patches (7-color)", cents: 1999, vid: "2089600592274935810", cost_cents: 1300, ship_cents: 250 },
  "acne-patches-invisible": { name: "Invisible hydrocolloid acne patches", cents: 699, vid: "1395576142311854080", cost_cents: 78, ship_cents: 200 },
  "grater-peeler": { name: "Cucumber/carrot grater julienne peeler", cents: 849, vid: "1382144947280547840", cost_cents: 95, ship_cents: 200 },
  "flea-comb": { name: "Pet hair & flea comb", cents: 1299, vid: "1887DA9F-2823-4663-AB99-51FF76F6B45E", cost_cents: 582, ship_cents: 250 },
  "cat-scratch-mat": { name: "Cat anti-scratch mat", cents: 1499, vid: "1B69868E-3F9D-4009-8FB3-B80A5A87E034", cost_cents: 336, ship_cents: 300 },
  "hand-warmer": { name: "Rechargeable hand warmer, digital display", cents: 1999, vid: "1483833252266512384", cost_cents: 1106, ship_cents: 300 },
  "pet-hair-remover": { name: "Self-cleaning pet hair remover", cents: 999, vid: "1734502135620325376", cost_cents: 826, ship_cents: 200 },
  "mini-vacuum": { name: "Mini desktop vacuum cleaner (USB, with brush)", cents: 1499, vid: "0AD659A7-2AF4-4B9F-9D72-A0ECC8020608", cost_cents: 283, ship_cents: 300 },
  "bag-resealer": { name: "Magnetic bag resealer (fridge-mount)", cents: 799, vid: "2512030938411623700", cost_cents: 76, ship_cents: 200 },
  "magnetic-cable": { name: "Magnetic charging cable 2m, 3-in-1 tips", cents: 999, vid: "1C2A0B56-BEC1-4EDE-ADAF-89B608B65723", cost_cents: 153, ship_cents: 200 },
  "vent-phone-holder": { name: "Car air vent phone holder, 360 rotation", cents: 999, vid: "D28BE756-5C10-4EB8-8ABC-EFD54AACADDC", cost_cents: 340, ship_cents: 200 },
  "cleaning-cloths": { name: "Microfiber car cleaning cloth, 5-pack", cents: 799, vid: "10CD5E33-D41F-4AC2-9A85-A31E2E9B17E4", cost_cents: 111, ship_cents: 200 },
  "press-on-nails": { name: "Press-on nails kit (glue + file included)", cents: 1299, vid: "1605243713800908800", cost_cents: 449, ship_cents: 200 },
  "rosemary-oil": { name: "Rosemary hair oil / scalp serum", cents: 1499, vid: "2410121521111623000", cost_cents: 100, ship_cents: 250 },
  "lick-mat": { name: "Silicone lick mat / slow feeder", cents: 1299, vid: "1721808426055389184", cost_cents: 798, ship_cents: 250 },
  "deshedding-brush": { name: "Self-cleaning deshedding brush", cents: 1299, vid: "2605221134161607100", cost_cents: 118, ship_cents: 250 },
  "led-strips": { name: "LED strip lights 5m, USB, remote", cents: 1999, vid: "1396666677067911168", cost_cents: 1417, ship_cents: 250 },
  "cabinet-light": { name: "LED motion-sensor cabinet light bar, USB rechargeable", cents: 999, vid: "1392666345388249088", cost_cents: 293, ship_cents: 200 },
};
// Meechie's World gifts, smallest to biggest (1 coin = 1¢). "fx" gifts play a full-screen animation for everyone watching.
export const GIFTS = [
  ["rose", "🌹", "Rose", 1], ["heart", "💛", "Gold Heart", 5], ["mic", "🎤", "Mic Drop", 10], ["gg", "👏", "GG", 15], ["fire", "🔥", "Fire", 25],
  ["crown", "👑", "Crown", 50], ["cash", "💵", "Cash Stack", 99], ["diamond", "💎", "Diamond", 199], ["chain", "⛓️", "Gold Chain", 299],
  ["moneygun", "💸", "Money Gun", 500], ["lion", "🦁", "Lion", 1000], ["ride", "🚘", "Luxury Ride", 2000], ["jet", "🛩️", "Private Jet", 5000],
  ["mansion", "🏰", "Mansion", 10000], ["world", "🌍", "Meechie's World", 20000],
];
export const GIFT_COINS = Object.fromEntries(GIFTS.map((g) => [g[0], g[3]]));
GIFT_COINS.gold = 100; // older gift name, still accepted
const MEMBER_SHARE = 0.4;          // the person who receives the gift
const MIN_CASHOUT_CENTS = 1000;    // $10 — a 1000-coin cashout minimum (owner, 2026-10-27)
const OWNER_ID = "9c4f7de6-bd82-46f9-88af-7fac069fe0e9";
const SCHEMA = [
  "create table if not exists wallets (uid text primary key, coins integer not null default 0, earned_cents integer not null default 0, paid_cents integer not null default 0, updated_at integer)",
  "create table if not exists coin_tx (id text primary key, uid text not null, kind text not null, coins integer not null default 0, cents integer not null default 0, other text, at integer not null)",
  "create index if not exists coin_tx_uid on coin_tx (uid, at)",
  "create index if not exists coin_tx_kind on coin_tx (kind, at)",
  "create table if not exists cashouts (id integer primary key autoincrement, uid text not null, cents integer not null, method text, handle text, status text not null default 'requested', at integer not null, paid_at integer)",
  "create index if not exists cashouts_uid_status on cashouts (uid, status)",
  "create table if not exists game_pool (id integer primary key, coins integer not null default 0)",
  "insert or ignore into game_pool (id, coins) values (1, 0)",
  "create table if not exists game_pots (id text primary key, creator text not null, joiner text, bet integer not null, side text not null, status text not null default 'open', winner text, at integer not null, done_at integer)",
  "create index if not exists game_pots_status on game_pots (status, at)",
  // Paid eBooks sold on the site itself (Stripe Checkout). book_orders is the
  // entitlement record (one row per completed purchase, idempotent on the
  // Stripe session id); book_checkouts remembers a session just opened so a
  // buyer who comes back before the webhook lands resumes it instead of
  // opening (and paying) a second one.
  "create table if not exists book_orders (id text primary key, uid text not null, book text not null, cents integer not null default 0, at integer not null)",
  "create index if not exists book_orders_uid_book on book_orders (uid, book)",
  "create table if not exists book_checkouts (session text primary key, uid text not null, book text not null, url text not null, at integer not null)",
  "create index if not exists book_checkouts_uid_book on book_checkouts (uid, book, at)",
  // CJ auto-order: cj_orders is the fulfillment record (one row per completed
  // purchase, idempotent on the Stripe session id); cj_checkouts remembers a
  // session just opened so a buyer who comes back resumes it instead of
  // opening (and paying) a second one.
  "create table if not exists cj_orders (id text primary key, uid text not null, product text not null, cents integer not null default 0, cj_order_id text, cj_cost_cents integer not null default 0, profit_cents integer not null default 0, status text not null default 'pending', at integer not null)",
  "create index if not exists cj_orders_uid_product on cj_orders (uid, product)",
  "create table if not exists cj_checkouts (session text primary key, uid text not null, product text not null, url text not null, at integer not null)",
  "create index if not exists cj_checkouts_uid_product on cj_checkouts (uid, product, at)",
  // MwTiklivebot orders: mwtiklivebot_orders is the entitlement record (one
  // row per completed purchase, idempotent on the Stripe session id);
  // `edition` is 'launch' (base $19.99/$25) or 'full' ($300 unlock) — the
  // full checkout blocks a buyer who already owns a full order, and a
  // base order never blocks buying the FULL upgrade.
  // mwtiklivebot_checkouts remembers a session just opened so a buyer who
  // comes back before the webhook lands resumes it instead of opening (and
  // paying) a second one; its `edition` keeps a base resume from ever
  // handing back a FULL checkout (or the other way round).
  "create table if not exists livebot_orders (uid text primary key, coins integer not null, at integer not null)",
  "create table if not exists mwtiklivebot_orders (id text primary key, uid text not null, cents integer not null default 0, edition text not null default 'launch', at integer not null)",
  "create index if not exists mwtiklivebot_orders_uid on mwtiklivebot_orders (uid)",
  "create table if not exists mwtiklivebot_checkouts (session text primary key, uid text not null, edition text not null default 'launch', url text not null, at integer not null)",
  "create index if not exists mwtiklivebot_checkouts_uid on mwtiklivebot_checkouts (uid, at)",
  // Armonia — $20/month add-on subscription (2026-11-28, Malik's pick):
  // the buyer owns the base program first, then subscribes. One row
  // per Stripe subscription, idempotent on the Stripe subscription id.
  // status is Stripe's own (active / past_due / canceled / unpaid …)
  // and Armonia is entitled ONLY while status == "active". The
  // webhook writes this row on checkout.session.completed (first
  // payment) and keeps it current from customer.subscription.updated
  // / deleted and invoice.payment_succeeded / payment_failed.
  // armonia_checkouts remembers a subscription checkout just opened
  // so a buyer who comes back resumes it instead of opening (and
  // paying) a second one.
  "create table if not exists armonia_subscriptions (stripe_subscription_id text primary key, uid text not null, buyer_email text, stripe_customer_id text, status text not null default 'active', current_period_end integer, created_at integer not null, updated_at integer not null)",
  "create index if not exists armonia_subscriptions_uid on armonia_subscriptions (uid, status)",
  "create index if not exists armonia_subscriptions_email on armonia_subscriptions (buyer_email, status)",
  "create table if not exists armonia_checkouts (session text primary key, uid text not null, url text not null, at integer not null)",
  "create index if not exists armonia_checkouts_uid on armonia_checkouts (uid, at)",
  // Fax Machine (2026-12-02): same shape as the bot + Armonia.
  // fax_orders is the entitlement record (one row per completed
  // purchase, idempotent on the Stripe session id); `tier` is the
  // plan bought, `interval` is 'monthly', 'yearly', or 'once'
  // (Lifetime). fax_subscriptions is one row per Stripe
  // subscription, idempotent on the Stripe subscription id; the
  // download is entitled ONLY while status == "active". The
  // webhook writes both rows on checkout.session.completed and
  // keeps the subscription current from
  // customer.subscription.updated / deleted and
  // invoice.payment_succeeded / payment_failed. fax_checkouts
  // remembers a checkout just opened so a buyer who comes back
  // resumes it instead of opening (and paying) a second one.
  // fax_deliveries is one row per paid order — the webhook emails
  // the buyer their private download link and records it here, so
  // the buyer's own success page can show it again if the email
  // is slow.
  "create table if not exists fax_orders (id text primary key, uid text not null, tier text not null, interval text not null default 'monthly', cents integer not null default 0, at integer not null)",
  "create index if not exists fax_orders_uid on fax_orders (uid)",
  "create table if not exists fax_checkouts (session text primary key, uid text not null, tier text not null, interval text not null default 'monthly', url text not null, at integer not null)",
  "create index if not exists fax_checkouts_uid on fax_checkouts (uid, at)",
  "create table if not exists fax_subscriptions (stripe_subscription_id text primary key, uid text not null, buyer_email text, stripe_customer_id text, tier text not null, interval text not null default 'monthly', status text not null default 'active', current_period_end integer, created_at integer not null, updated_at integer not null)",
  "create index if not exists fax_subscriptions_uid on fax_subscriptions (uid, status)",
  "create table if not exists fax_deliveries (order_id text primary key, uid text not null, tier text not null, interval text not null default 'monthly', download_url text not null default '', emailed integer not null default 0, email_error text not null default '', at integer not null)",
  "create index if not exists fax_deliveries_uid on fax_deliveries (uid)",
  // Fax Machine top-ups (2026-12-02): fax_topups is the order
  // record (one row per completed top-up purchase, idempotent on
  // the Stripe session id); fax_balances is one row per buyer
  // holding their prepaid page balance + their top-up code;
  // fax_topup_checkouts remembers a top-up checkout just opened so
  // a buyer who comes back resumes it instead of opening (and
  // paying) a second one; fax_usage_reports is one row per usage
  // report from a buyer's app, idempotent on the client-generated
  // reportId so a retried report never decrements twice.
  "create table if not exists fax_topups (id text primary key, uid text not null, tier text not null, pack text not null, pages integer not null, cents integer not null default 0, topup_code text not null default '', at integer not null)",
  "create index if not exists fax_topups_uid on fax_topups (uid)",
  "create table if not exists fax_balances (uid text primary key, balance integer not null default 0, topup_code text not null default '', updated_at integer not null)",
  "create table if not exists fax_topup_checkouts (session text primary key, uid text not null, tier text not null, pack text not null, url text not null, at integer not null)",
  "create index if not exists fax_topup_checkouts_uid on fax_topup_checkouts (uid, at)",
  "create table if not exists fax_usage_reports (report_id text primary key, uid text not null, pages integer not null, balance_after integer not null, shortfall integer not null default 0, at integer not null)",
  "create index if not exists fax_usage_reports_uid on fax_usage_reports (uid, at)",
  // MwTiklivebot AUTOMATED fulfilment (2026-11-26): one delivery row
  // per paid order — the webhook mints + registers the key and emails
  // it, nobody touches anything. license_key is the RAW key the buyer
  // was sold, and this table is the ONLY place a raw key is kept, so
  // the buyer's own success page can show it again if the email is
  // slow. It is readable only by the owning uid (the signed-in
  // mwtiklivebot GET route below); no public route ever returns it.
  // The licenses table (the activation authority) still holds only
  // the SHA-256 hash — a key there can never be read back out.
  "create table if not exists mwtiklivebot_deliveries (order_id text primary key, uid text not null, license_key text not null, download_url text, emailed integer not null default 0, email_error text, at integer not null)",
  "create index if not exists mwtiklivebot_deliveries_uid on mwtiklivebot_deliveries (uid)",
  // MwTiklivebot ONLINE license activation (2026-11-25): the license
  // server is the authority — a key only activates if it is REGISTERED
  // here, and only on up to 2 devices. The raw key is NEVER stored:
  // key_hash is SHA-256 of the normalized key (the program sends the
  // raw key once at activation, only the hash afterwards). Devices are
  // rows in mwtiklivebot_license_devices (fingerprint = SHA-256 of the
  // buyer's Windows MachineGuid, hashed again on the PC — never the raw
  // id). license_events is the audit trail (activate / verify / revoke /
  // register) so Malik can see a key being passed around.
  "create table if not exists mwtiklivebot_licenses (key_hash text primary key, edition text not null, buyer_email text, order_ref text, status text not null default 'active', created_at integer not null, revoked_at integer)",
  "create index if not exists mwtiklivebot_licenses_status on mwtiklivebot_licenses (status)",
  "create table if not exists mwtiklivebot_license_devices (key_hash text not null, fingerprint text not null, name text, first_seen integer not null, last_seen integer not null, primary key (key_hash, fingerprint))",
  "create table if not exists mwtiklivebot_license_events (id integer primary key autoincrement, key_hash text not null, event text not null, fingerprint text, detail text, at integer not null)",
  "create index if not exists mwtiklivebot_license_events_key on mwtiklivebot_license_events (key_hash, at)",
];
let ready = null;
const ensure = (env) => (ready = ready || env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))).catch((e) => { ready = null; throw e; }));
const err = (m, s = 400) => json({ error: m }, s);
const wallet = async (env, uid) => (await env.DB.prepare("select coins, earned_cents, paid_cents from wallets where uid = ?").bind(uid).first()) || { coins: 0, earned_cents: 0, paid_cents: 0 };
const pending = async (env, uid) => ((await env.DB.prepare("select coalesce(sum(cents),0) n from cashouts where uid = ? and status = 'requested'").bind(uid).first()) || {}).n || 0;

async function stripe(env, path, form) {
  const r = await fetch("https://api.stripe.com/v1/" + path, { method: "POST", headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || "Stripe error " + r.status); return j;
}
// Stripe signs each webhook: "t=<time>,v1=<hmac-sha256 of `${t}.${body}`>"
async function stripeSigned(env, body, header) {
  if (!env.STRIPE_WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=")).filter((x) => x.length === 2 && x[0] !== "v1").map(([k, v]) => [k, v]));
  const sigs = header.split(",").filter((kv) => kv.startsWith("v1=")).map((kv) => kv.slice(3));
  const t = +parts.t; if (!t || Math.abs(Date.now() / 1000 - t) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(t + "." + body)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === mac.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0);
}

/* ---------------- Coin Casino (games for coins) ----------------
 * The house can never lose: every payout comes out of the prize pool, and the pool is only ever
 * filled by players — the losing part of every bet (minus a 10% house fee) plus any coins the
 * owner seeds in. A bet is refused up front when its biggest possible win beats the pool, so the
 * site never owes a coin it didn't collect first. Winnings are coins: spend them on gifts (the
 * person you gift earns cash value at the usual 40%) or play them again. Members flagged
 * under 18 can't play. */
const GAMES = {
  flip: { name: "Coin Flip", maxMult: 1.9 },
  highcard: { name: "High Card", maxMult: 1.9 },
  dice: { name: "Lucky Dice", maxMult: 5.4 },
  slots: { name: "Gold Slots", maxMult: 25 },
  race: { name: "Meechie Race", maxMult: 5 },
  wheel: { name: "Wheel of Gold", maxMult: 4.5 },
  plinko: { name: "Gold Drop", maxMult: 8 },
  triple: { name: "Triple Flip", maxMult: 7 },
};
const GAME_MIN_BET = 5, GAME_MAX_BET = 1000, GAME_FEE = 0.10;
const rnd = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const die = () => 1 + rnd(6);
function settleGame(game, bet, choice) {
  // pay = TOTAL coins credited back (0 = lost, bet = push)
  if (game === "flip") {
    const land = rnd(2) ? "tails" : "heads";
    return { pay: land === choice ? Math.floor(bet * 1.9) : 0, detail: { land } };
  }
  if (game === "highcard") {
    const you = 2 + rnd(13), dealer = 2 + rnd(13);
    return { pay: you > dealer ? Math.floor(bet * 1.9) : you === dealer ? bet : 0, detail: { you, dealer } };
  }
  if (game === "dice") {
    const d1 = die(), d2 = die(), sum = d1 + d2;
    const win = choice === "seven" ? sum === 7 : choice === "over" ? sum > 7 : sum < 7;
    return { pay: win ? Math.floor(bet * (choice === "seven" ? 5.4 : 2.2)) : 0, detail: { d1, d2, sum } };
  }
  if (game === "slots") {
    const W = [["🌹", 3], ["🎤", 3], ["🔥", 2], ["💵", 2], ["💎", 1], ["👑", 1]];
    const bag = W.flatMap(([s, w]) => Array(w).fill(s));
    const reels = [bag[rnd(12)], bag[rnd(12)], bag[rnd(12)]];
    const TRIPLE = { "👑": 25, "💎": 15, "💵": 10, "🔥": 10, "🎤": 8, "🌹": 6 };
    let pay = 0;
    if (reels[0] === reels[1] && reels[1] === reels[2]) pay = Math.floor(bet * TRIPLE[reels[0]]);
    else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) pay = Math.floor(bet * 1.2);
    return { pay, detail: { reels } };
  }
  if (game === "wheel") {
    // 12 segments; pays back about 92 per 100 bet over time, same house math as the rest of the floor
    const SEGS = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1.5, 2, 4.5];
    const seg = rnd(12), mult = SEGS[seg];
    return { pay: Math.floor(bet * mult), detail: { seg, mult } };
  }
  if (game === "plinko") {
    // 7 bounces, 8 slots: the middle is common and pays small, the edges are rare and pay big — about 89 back per 100
    const MULTS = [8, 2.5, 1, 0.3, 0.3, 1, 2.5, 8];
    const path = Array.from({ length: 7 }, () => rnd(2));
    const slot = path.reduce((a, b) => a + b, 0), mult = MULTS[slot];
    return { pay: Math.floor(bet * mult), detail: { path, slot, mult } };
  }
  if (game === "triple") {
    const flips = [rnd(2), rnd(2), rnd(2)], heads = flips.reduce((a, b) => a + b, 0);
    const win = choice === "heads3" ? heads === 3 : choice === "tails3" ? heads === 0 : heads === 1 || heads === 2;
    return { pay: win ? Math.floor(bet * (choice === "mixed" ? 1.2 : 7)) : 0, detail: { flips, heads } };
  }
  const rolls = [die(), die(), die(), die()], total = rolls.reduce((a, b) => a + b, 0); // race: 4 dice down a 24-space board
  return { pay: total >= 21 ? bet * 5 : total >= 17 ? Math.floor(bet * 1.8) : total >= 13 ? bet : 0, detail: { rolls, total } };
}
const poolRow = async (env) => ((await env.DB.prepare("select coins from game_pool where id = 1").first()) || { coins: 0 }).coins;

/* ---------------- Daily check-in ----------------
 * One claim per member per America/New_York day: 10 free coins, and every
 * 7th straight day pays a 40-coin bonus (50 total). The claim is a coin_tx
 * row with kind "daily" and a deterministic id, so a double claim can never
 * pay twice; the wallet is credited only when the insert actually landed. */
const DAILY_BASE = 10, DAILY_BONUS_EVERY = 7, DAILY_BONUS = 40;
const dayET = (back = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - back * 864e5));
const dailyDays = async (env, uid) => new Set(((await env.DB.prepare("select id from coin_tx where uid = ? and kind = 'daily' order by at desc limit 90").bind(uid).all()).results || []).map((r) => String(r.id).split(":").pop()));

/* ---------------- Welcome promo drop ----------------
 * One-time 100 free coins per member (owner promo, 2026-10-27). Same
 * insert-or-ignore claim shape as the daily, so nobody can claim twice.
 * The drop costs the owner nothing out of pocket by design: game payouts
 * only ever come out of the player-funded prize pool, and every game pays
 * back less than fair odds, so promo coins played here mostly flow back
 * into the pool and the house fee — and players who run out buy packs. */
const PROMO_ID = "launch100", PROMO_COINS = 100;
const streakFrom = (days, includeToday) => { let n = 0; for (let i = includeToday ? 0 : 1; ; i++) { if (days.has(dayET(i))) n++; else break; } return n; };
const isUnder18 = async (env, uid) => { const r = await env.DB.prepare("select data from docs where path = ?").bind("members/" + uid).first(); try { return !!(r && JSON.parse(r.data || "{}").under18); } catch (_) { return false; } };

export async function onRequest({ request, env, params }) {
  if (!env.DB) return err("Database not connected.", 503);
  await setup(env); await ensure(env);
  const parts = Array.isArray(params.path) ? params.path : [params.path || ""];
  const route = parts.join("/"), method = request.method;
  const paid = !!env.STRIPE_SECRET_KEY;

  // public: is the coin shop on, what things cost
  if (route === "info") return json({ paid, packs: PACKS, gifts: GIFT_COINS, catalog: GIFTS.map(([k, e, n, c]) => ({ k, e, n, c, fx: c >= 500 })), memberShare: MEMBER_SHARE, minCashout: MIN_CASHOUT_CENTS });

  /* ---------------- MwTiklivebot AUTOMATED fulfilment (2026-11-26) ----
   * A buyer pays, and nobody touches anything: the webhook mints a
   * launch key, registers it, and emails it with the Windows download
   * link. This block sits ABOVE the webhook on purpose — the webhook
   * runs before the license-server section below, so anything it calls
   * must already be defined (a `const` used before its line is a
   * ReferenceError, and the webhook's try/catch would swallow it).
   * Minting mirrors license.py exactly (Crockford alphabet, edition
   * letter + 13 random chars, 2-char HMAC-SHA256 checksum under
   * MWTIKLICENSE_SECRET) — a key minted here checks out under the
   * licenseChecksumOk below and under Python's checksum_valid. The
   * letter is "L" for a launch/base order, "R" for regular, "F" for a
   * $300 FULL order — the program reads the tier off that letter, so
   * minting the wrong one sells the wrong product. Never
   * mint with the LEGACY secret: that one only verifies keys minted
   * before the server existed. If MWTIKLICENSE_SECRET is not set, no
   * key is minted at all — the order is still recorded, and the next
   * webhook delivery (after the secret is set) fulfils it.
   *
   * Email goes through Resend (free tier: 100/day, 3,000/month):
   *   RESEND_API_KEY            from resend.com/api-keys
   * The from address (orders@meechiesworldinc.com) must be a verified
   * domain in Resend — one-time DNS setup (SPF + DKIM TXT records in
   * Cloudflare DNS). Replies go to meechiesworldinc@gmail.com.
   *
   * Download link: MWTIKLIVEBOT_DOWNLOAD_URL — the Drive share link
   * for MwTiklivebot-Setup-1.0.0.exe (the ~99 MB installer cannot live
   * in the repo: Cloudflare Pages caps static files at 25 MB). If it
   * is not set yet, the email still delivers the key and says the
   * download link is coming — the sale is never blocked on the link,
   * but the link MUST be set before launch or buyers pay for a
   * download they cannot reach. */
  const LICENSE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const licenseMintKey = async (env, edition) => {
    const secret = env.MWTIKLICENSE_SECRET;
    if (!secret) return null;
    const letter = edition === "full" ? "F" : edition === "regular" ? "R" : "L";
    const rand = new Uint8Array(13);
    crypto.getRandomValues(rand);
    const payload14 = letter + [...rand].map((b) => LICENSE_ALPHABET[b % 32]).join("");
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(payload14)));
    const first = mac[0] >> 3;
    const second = ((mac[0] & 0x07) << 2) | (mac[1] >> 6);
    const payload = payload14 + LICENSE_ALPHABET[first] + LICENSE_ALPHABET[second];
    return "MWTL-" + [payload.slice(0, 4), payload.slice(4, 8), payload.slice(8, 12), payload.slice(12, 16)].join("-");
  };
  const escapeHtml = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const sendMwtiklivebotEmail = async (env, to, key, downloadUrl, edition) => {
    if (!env.RESEND_API_KEY) return { sent: false, error: "no_resend_key" };
    const isFull = edition === "full";
    const subject = isFull ? "Your MwTiklivebot FULL license key — you're in" : "Your MwTiklivebot license key — you're in";
    const intro = isFull ? "You're in — thanks for buying the MwTiklivebot FULL unlock!" : "You're in — thanks for buying MwTiklivebot!";
    const dlHtml = downloadUrl
      ? `<p><b>Download MwTiklivebot for Windows:</b><br><a href="${escapeHtml(downloadUrl)}">${escapeHtml(downloadUrl)}</a></p>`
      : `<p><b>Windows download:</b> the download link is being posted on the <a href="https://meechiesworldinc.com/mwtiklivebot/">MwTiklivebot page</a> — check there in a little while. Your key below already works.</p>`;
    const dlText = downloadUrl
      ? `Download MwTiklivebot for Windows:\n${downloadUrl}\n`
      : `Windows download: the download link is being posted on the MwTiklivebot page (https://meechiesworldinc.com/mwtiklivebot/) — check there in a little while. Your key below already works.\n`;
    const text = `${intro}\n\nYour license key (works on 2 devices):\n${key}\n\n${dlText}\nHow to start:\n1. Run the installer, then open MwTiklivebot.\n2. In the setup wizard, type your license key when it asks.\n3. Make your character from a picture, link your store, and go LIVE on TikTok.\n\nYour key is also on the MwTiklivebot page while you're signed in, in case this email is slow.\n\n14-day refund, no questions asked — reply to this email.\n— Meechie's World Inc`;
    const html = `<p>${escapeHtml(intro)}</p><p><b>Your license key (works on 2 devices):</b><br><span style="font-size:20px;letter-spacing:.06em"><b>${escapeHtml(key)}</b></span></p>${dlHtml}<p><b>How to start:</b></p><ol><li>Run the installer, then open MwTiklivebot.</li><li>In the setup wizard, type your license key when it asks.</li><li>Make your character from a picture, link your store, and go LIVE on TikTok.</li></ol><p>Your key is also on the MwTiklivebot page while you're signed in, in case this email is slow.</p><p>14-day refund, no questions asked — reply to this email.<br>— Meechie's World Inc</p>`;
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from: "Meechie's World <orders@meechiesworldinc.com>", reply_to: "meechiesworldinc@gmail.com", to: [to], subject, html, text }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return { sent: false, error: String((j && j.message) || ("resend_" + r.status)).slice(0, 120) }; }
      return { sent: true };
    } catch (e) { return { sent: false, error: String((e && e.message) || e).slice(0, 120) }; }
  };
  const fulfilMwtiklivebotOrder = async (env, s, uid, now) => {
    const orderId = "cs:" + s.id;
    const done = await env.DB.prepare("select 1 from mwtiklivebot_deliveries where order_id = ?").bind(orderId).first();
    if (done) return { already: true };
    if (!env.MWTIKLICENSE_SECRET) return { ok: false, error: "no_license_secret" };
    // The checkout route stamps the edition on the session: "full" for a
    // $300 FULL order, anything else (or an older session without it) is
    // the base launch key. The letter minted and the edition registered
    // must match what the buyer paid for.
    const edition = (s.metadata && s.metadata.edition) === "full" ? "full" : "launch";
    const key = await licenseMintKey(env, edition);
    if (!key) return { ok: false, error: "mint_failed" };
    const keyHash = await sha256hex(key);
    const email = String((s.customer_details && s.customer_details.email) || s.customer_email || "").slice(0, 120);
    const downloadUrl = String(env.MWTIKLIVEBOT_DOWNLOAD_URL || "");
    const batchRes = await env.DB.batch([
      env.DB.prepare("insert or ignore into mwtiklivebot_licenses (key_hash, edition, buyer_email, order_ref, status, created_at, revoked_at) values (?,?,?,?,'active',?,NULL)").bind(keyHash, edition, email, orderId, now),
      env.DB.prepare("insert into mwtiklivebot_license_events (key_hash, event, fingerprint, detail, at) values (?,?,?,?,?)").bind(keyHash, "register", "", email + " " + orderId, now),
      env.DB.prepare("insert or ignore into mwtiklivebot_deliveries (order_id, uid, license_key, download_url, emailed, email_error, at) values (?,?,?,?,0,?,?)").bind(orderId, uid, key, downloadUrl, "", now),
    ]);
    const claimed = batchRes[2] && batchRes[2].meta && batchRes[2].meta.changes === 1;
    if (!claimed) return { already: true };
    let emailed = false, emailError = "";
    if (email) {
      const sent = await sendMwtiklivebotEmail(env, email, key, downloadUrl, edition);
      emailed = sent.sent; emailError = sent.error || "";
    } else {
      emailError = "no_buyer_email";
    }
    await env.DB.prepare("update mwtiklivebot_deliveries set emailed = ?, email_error = ? where order_id = ?").bind(emailed ? 1 : 0, emailError, orderId).run();
    return { ok: true, key, emailed, emailError };
  };

  // Stripe → us: a purchase finished

  /* Fax Machine fulfilment (2026-12-02): the buyer gets their OWN
   * private copy — a downloadable zip (the app + a standalone
   * server + a buyer README with their Telnyx setup steps). The
   * webhook records the delivery row and emails the download link;
   * the link is also on the buyer's success page. Idempotent on
   * the session id — a webhook replay never emails twice. If
   * Resend is down, the order is still recorded and the link is
   * still on the success page; the email_error says so. */
  const sendFaxEmail = async (env, to, tier, interval, downloadUrl) => {
    if (!env.RESEND_API_KEY) return { sent: false, error: "no_resend_key" };
    const T = FAX_TIERS[tier] || FAX_TIERS.standard;
    const planLabel = tier === "lifetime" ? "Lifetime" : (tier.charAt(0).toUpperCase() + tier.slice(1) + " (" + (interval === "yearly" ? "yearly" : "monthly") + ")");
    const subject = "Your Fax Machine download — you're in";
    const dlHtml = downloadUrl
      ? `<p><b>Download your Fax Machine:</b><br><a href="${escapeHtml(downloadUrl)}">${escapeHtml(downloadUrl)}</a></p>`
      : `<p><b>Download:</b> the download link is being posted on the <a href="https://meechiesworldinc.com/fax-machine/">Fax Machine page</a> — check there in a little while.</p>`;
    const dlText = downloadUrl
      ? `Download your Fax Machine:\n${downloadUrl}\n`
      : `Download: the download link is being posted on the Fax Machine page (https://meechiesworldinc.com/fax-machine/) — check there in a little while.\n`;
    const text = `You're in — thanks for buying Fax Machine (${planLabel})!\n\n${dlText}\nHow to start:\n1. Download the zip and unzip it on your computer.\n2. Double-click start (start.bat on Windows, start.sh on Mac/Linux) — it opens Fax Machine in your browser.\n3. In Telnyx Setup, add YOUR OWN Telnyx API key and YOUR OWN fax number (create your Telnyx account and buy your number at telnyx.com — about $1/month, paid to Telnyx). The app stays Not connected until you do.\n\nYour download link is also on the Fax Machine page while you're signed in, in case this email is slow.\n\n14-day refund, no questions asked — reply to this email.\n— Meechie's World Inc`;
    const html = `<p>You're in — thanks for buying Fax Machine (${escapeHtml(planLabel)})!</p>${dlHtml}<p><b>How to start:</b></p><ol><li>Download the zip and unzip it on your computer.</li><li>Double-click start (start.bat on Windows, start.sh on Mac/Linux) — it opens Fax Machine in your browser.</li><li>In Telnyx Setup, add <b>your own</b> Telnyx API key and <b>your own</b> fax number (create your Telnyx account and buy your number at telnyx.com — about $1/month, paid to Telnyx). The app stays Not connected until you do.</li></ol><p>Your download link is also on the Fax Machine page while you're signed in, in case this email is slow.</p><p>14-day refund, no questions asked — reply to this email.<br>— Meechie's World Inc</p>`;
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from: "Meechie's World <orders@meechiesworldinc.com>", reply_to: "meechiesworldinc@gmail.com", to: [to], subject, html, text }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return { sent: false, error: String((j && j.message) || ("resend_" + r.status)).slice(0, 120) }; }
      return { sent: true };
    } catch (e) { return { sent: false, error: String((e && e.message) || e).slice(0, 120) }; }
  };
  const fulfilFaxOrder = async (env, s, uid, now) => {
    const orderId = "cs:" + s.id;
    const done = await env.DB.prepare("select 1 from fax_deliveries where order_id = ?").bind(orderId).first();
    if (done) return { already: true };
    const tier = String((s.metadata && s.metadata.tier) || "standard");
    const interval = String((s.metadata && s.metadata.interval) || "monthly");
    const email = String((s.customer_details && s.customer_details.email) || s.customer_email || "").slice(0, 120);
    const downloadUrl = String(env.FAX_MACHINE_DOWNLOAD_URL || FAX_DOWNLOAD_URL);
    const claimed = await env.DB.prepare("insert or ignore into fax_deliveries (order_id, uid, tier, interval, download_url, emailed, email_error, at) values (?,?,?,?,?,0,?,?)").bind(orderId, uid, tier, interval, downloadUrl, "", now).run();
    if (!claimed.meta.changes) return { already: true };
    let emailed = false, emailError = "";
    if (email) {
      const sent = await sendFaxEmail(env, email, tier, interval, downloadUrl);
      emailed = sent.sent; emailError = sent.error || "";
    } else {
      emailError = "no_buyer_email";
    }
    await env.DB.prepare("update fax_deliveries set emailed = ?, email_error = ? where order_id = ?").bind(emailed ? 1 : 0, emailError, orderId).run();
    return { ok: true, emailed, emailError };
  };

  /* Fax Machine top-up fulfilment (2026-12-02): credit the pack pages
   * to the buyer's balance and email them the pack + new balance +
   * their top-up code. Idempotent on the session id — the order row
   * is insert-or-ignore, so a webhook replay never credits twice.
   * The code is issued at the first top-up purchase (insert-or-
   * ignore on the balance row keeps the first code) and reused
   * after that. If Resend is down, the pages are still credited
   * and the code is still on the buyer's success page. */
  const sendFaxTopupEmail = async (env, to, tier, pack, pages, cents, balance, code) => {
    if (!env.RESEND_API_KEY) return { sent: false, error: "no_resend_key" };
    const planLabel = tier === "lifetime" ? "Lifetime" : (tier.charAt(0).toUpperCase() + tier.slice(1));
    const subject = "Your Fax Machine top-up — " + pages + " extra pages";
    const text = "Thanks — your Fax Machine top-up is in!\n\nPack: " + pages + " pages (" + planLabel + " rate, $" + (cents / 100).toFixed(2) + ")\nYour top-up balance: " + balance + " pages\n\nYour top-up code — paste it in your Fax Machine app under Settings, then hit Check my balance:\n" + code + "\n\nKeep the code private — anyone with it can read your balance and report usage for your account. Your code and balance are also on the Fax Machine page while you're signed in.\n\n14-day refund, no questions asked — reply to this email.\n— Meechie's World Inc";
    const html = "<p>Thanks — your Fax Machine top-up is in!</p><p><b>Pack:</b> " + pages + " pages (" + escapeHtml(planLabel) + " rate, $" + (cents / 100).toFixed(2) + ")<br><b>Your top-up balance:</b> " + balance + " pages</p><p><b>Your top-up code</b> — paste it in your Fax Machine app under Settings, then hit Check my balance:<br><span style=\"font-size:20px;letter-spacing:.06em\"><b>" + escapeHtml(code) + "</b></span></p><p>Keep the code private — anyone with it can read your balance and report usage for your account. Your code and balance are also on the Fax Machine page while you're signed in.</p><p>14-day refund, no questions asked — reply to this email.<br>— Meechie's World Inc</p>";
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from: "Meechie's World <orders@meechiesworldinc.com>", reply_to: "meechiesworldinc@gmail.com", to: [to], subject, html, text }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return { sent: false, error: String((j && j.message) || ("resend_" + r.status)).slice(0, 120) }; }
      return { sent: true };
    } catch (e) { return { sent: false, error: String((e && e.message) || e).slice(0, 120) }; }
  };
  const fulfilFaxTopup = async (env, s, uid, now) => {
    const orderId = "cs:" + s.id;
    const tier = String((s.metadata && s.metadata.tier) || "standard");
    const pack = String((s.metadata && s.metadata.pack) || "");
    const P = FAX_TOPUP_PACKS[pack];
    if (!P) return { ok: false, error: "bad_pack" };
    const pages = P.pages;
    const cents = s.amount_total || 0;
    const claimed = await env.DB.prepare("insert or ignore into fax_topups (id, uid, tier, pack, pages, cents, topup_code, at) values (?,?,?,?,?,?,?,?)").bind(orderId, uid, tier, pack, pages, cents, "", now).run();
    if (!claimed.meta.changes) return { already: true };
    const code = faxMintTopupCode();
    await env.DB.prepare("insert or ignore into fax_balances (uid, balance, topup_code, updated_at) values (?,?,?,?)").bind(uid, 0, code, now).run();
    await env.DB.prepare("update fax_balances set balance = balance + ?, updated_at = ? where uid = ?").bind(pages, now, uid).run();
    const bal = await faxBalanceForUid(env, uid);
    const balance = bal ? bal.balance : pages;
    const topupCode = bal ? bal.topup_code : code;
    await env.DB.prepare("update fax_topups set topup_code = ? where id = ?").bind(topupCode, orderId).run();
    const email = String((s.customer_details && s.customer_details.email) || s.customer_email || "").slice(0, 120);
    let emailed = false, emailError = "";
    if (email) {
      const sent = await sendFaxTopupEmail(env, email, tier, pack, pages, cents, balance, topupCode);
      emailed = sent.sent; emailError = sent.error || "";
    } else {
      emailError = "no_buyer_email";
    }
    return { ok: true, pages, balance, code: topupCode, emailed, emailError };
  };
  if (route === "webhook" && method === "POST") {
    const body = await request.text();
    if (!(await stripeSigned(env, body, request.headers.get("stripe-signature")))) return err("bad signature", 400);
    const ev = JSON.parse(body);
    if (ev.type === "checkout.session.completed") {
      const s = ev.data.object, uid = s.metadata && s.metadata.uid, coins = +(s.metadata && s.metadata.coins) || 0;
      if (uid && coins > 0 && s.payment_status === "paid") {
        const now = Date.now();
        const r = await env.DB.prepare("insert or ignore into coin_tx (id, uid, kind, coins, cents, at) values (?,?,?,?,?,?)").bind("cs:" + s.id, uid, "buy", coins, s.amount_total || 0, now).run();
        if (r.meta.changes) {
          await env.DB.prepare("insert into wallets (uid, coins, updated_at) values (?,?,?) on conflict(uid) do update set coins = coins + excluded.coins, updated_at = excluded.updated_at").bind(uid, coins, now).run();
          // the purse IS this coin account (Malik, 2026-11-05): a confirmed
          // site receipt lands in Meechie's purse at the coin system's own
          // rate (1 coin = 1¢ of value), credited by dollar value received.
          // Idempotent by the session id — a webhook replay never pays twice.
          await creditPurse(env, { coins: s.amount_total || 0, cents: s.amount_total || 0, source: "coin-pack", ref: "cs:" + s.id, data: { uid, packCoins: coins } });
        }
      }
      // a paid eBook: record the purchase (idempotent on the session id) and
      // land the $10 in Meechie's purse as a book sale
      if (s.metadata && s.metadata.kind === "book" && s.payment_status === "paid") {
        const book = String(s.metadata.book || ""), BK = BOOKS[book];
        if (uid && BK) {
          const now = Date.now();
          const r = await env.DB.prepare("insert or ignore into book_orders (id, uid, book, cents, at) values (?,?,?,?,?)").bind("cs:" + s.id, uid, book, s.amount_total || 0, now).run();
          if (r.meta.changes) await creditPurse(env, { coins: s.amount_total || 0, cents: s.amount_total || 0, source: "book-sale", ref: "cs:" + s.id, data: { uid, book } });
        }
      }
      // a paid MwTiklivebot: record the purchase (idempotent on the session
      // id) and land the sale in Meechie's purse as a MwTiklivebot sale —
      // $19.99 base or $300 FULL, whichever the buyer paid — then fulfil
      // it AUTOMATICALLY (2026-11-26): mint + REGISTER the license key
      // and email it to the buyer with the Windows download link — nobody
      // touches anything. fulfilMwtiklivebotOrder is idempotent on the
      // session id, so a webhook replay never mints a second key, and a
      // failure inside it never fails the webhook — the order is already
      // recorded and the key is on the buyer's success page.
      if (s.metadata && s.metadata.kind === "mwtiklivebot" && s.payment_status === "paid") {
        if (uid) {
          const now = Date.now();
          const edition = (s.metadata && s.metadata.edition) === "full" ? "full" : "launch";
          const r = await env.DB.prepare("insert or ignore into mwtiklivebot_orders (id, uid, cents, edition, at) values (?,?,?,?,?)").bind("cs:" + s.id, uid, s.amount_total || 0, edition, now).run();
          if (r.meta.changes) await creditPurse(env, { coins: s.amount_total || 0, cents: s.amount_total || 0, source: "mwtiklivebot-sale", ref: "cs:" + s.id, data: { uid, edition } });
          try { await fulfilMwtiklivebotOrder(env, s, uid, now); } catch (e) { console.error("mwtiklivebot fulfilment failed for cs:" + s.id, e); }
        }
      }
      // a paid Armonia subscription (first payment): record the
      // subscription in armonia_subscriptions (idempotent on the
      // Stripe subscription id) and land the first $20 in Meechie's
      // purse as an armonia-subscription sale. The purse credit runs
      // only when the subscription row is newly inserted, so a
      // webhook replay never pays twice. current_period_end starts
      // NULL — the invoice.payment_succeeded event for the first
      // invoice fills it in within seconds. Renewals credit the
      // purse on invoice.payment_succeeded (see below), never here.
      if (s.metadata && s.metadata.kind === "mwtiklivebot-armonia" && s.payment_status === "paid") {
        const subId = String(s.subscription || "");
        if (uid && subId) {
          const now = Date.now();
          const email = String((s.customer_details && s.customer_details.email) || s.customer_email || "").slice(0, 120);
          const r = await env.DB.prepare("insert or ignore into armonia_subscriptions (stripe_subscription_id, uid, buyer_email, stripe_customer_id, status, current_period_end, created_at, updated_at) values (?,?,?,?,'active',NULL,?,?)").bind(subId, uid, email, String(s.customer || ""), now, now).run();
          if (r.meta.changes) await creditPurse(env, { coins: s.amount_total || 0, cents: s.amount_total || 0, source: "armonia-subscription", ref: "cs:" + s.id, data: { uid, subscription: subId } });
        }
      }
      // a paid Fax Machine (2026-12-02): record the purchase
      // (idempotent on the session id) and land the sale in
      // Meechie's purse as a fax-machine sale, then fulfil it
      // AUTOMATICALLY: record the delivery row and email the buyer
      // their private download link — nobody touches anything.
      // A subscription also records its row in fax_subscriptions
      // (idempotent on the Stripe subscription id); a Lifetime
      // order has no subscription. fulfilFaxOrder is idempotent
      // on the session id, so a webhook replay never emails twice.
      if (s.metadata && s.metadata.kind === "fax-machine" && s.payment_status === "paid") {
        if (uid) {
          const now = Date.now();
          const tier = String(s.metadata.tier || "standard");
          const interval = String(s.metadata.interval || "monthly");
          const r = await env.DB.prepare("insert or ignore into fax_orders (id, uid, tier, interval, cents, at) values (?,?,?,?,?,?)").bind("cs:" + s.id, uid, tier, interval, s.amount_total || 0, now).run();
          if (r.meta.changes) await creditPurse(env, { coins: s.amount_total || 0, cents: s.amount_total || 0, source: "fax-machine-sale", ref: "cs:" + s.id, data: { uid, tier, interval } });
          const subId = String(s.subscription || "");
          if (subId) {
            const email = String((s.customer_details && s.customer_details.email) || s.customer_email || "").slice(0, 120);
            await env.DB.prepare("insert or ignore into fax_subscriptions (stripe_subscription_id, uid, buyer_email, stripe_customer_id, tier, interval, status, current_period_end, created_at, updated_at) values (?,?,?,?,?,?,'active',NULL,?,?)").bind(subId, uid, email, String(s.customer || ""), tier, interval, now, now).run();
          }
          try { await fulfilFaxOrder(env, s, uid, now); } catch (e) { console.error("fax-machine fulfilment failed for cs:" + s.id, e); }
        }
      }
      // a paid Fax Machine top-up (2026-12-02): credit the pack pages
      // to the buyer's balance and land the sale in Meechie's purse
      // as a fax-machine-topup sale, then email the buyer the pack +
      // their new balance + their top-up code. fulfilFaxTopup is
      // idempotent on the session id, so a webhook replay never
      // credits twice — the purse credit runs only when the
      // fulfilment says the order was new.
      if (s.metadata && s.metadata.kind === "fax-machine-topup" && s.payment_status === "paid") {
        if (uid) {
          const now = Date.now();
          try {
            const done = await fulfilFaxTopup(env, s, uid, now);
            if (done && done.ok) await creditPurse(env, { coins: s.amount_total || 0, cents: s.amount_total || 0, source: "fax-machine-topup", ref: "cs:" + s.id, data: { uid, tier: String(s.metadata.tier || ""), pack: String(s.metadata.pack || ""), pages: done.pages } });
          } catch (e) { console.error("fax-machine-topup fulfilment failed for cs:" + s.id, e); }
        }
      }
      // a paid CJ product: auto-create the CJ order and pay it from his CJ
      // balance, so CJ ships it direct. Idempotent on the session id — a
      // retried webhook never double-orders. The profit (what the customer
      // paid minus what CJ charged) lands in Meechie's purse as a CJ sale.
      if (s.metadata && s.metadata.kind === "cj" && s.payment_status === "paid") {
        const prod = String(s.metadata.product || ""), P = CJ_PRODUCTS[prod];
        if (uid && P && P.vid) {
          const now = Date.now();
          const r = await env.DB.prepare("insert or ignore into cj_orders (id, uid, product, cents, cj_order_id, cj_cost_cents, profit_cents, status, at) values (?,?,?,?,?,?,?,?,?)").bind("cs:" + s.id, uid, prod, s.amount_total || 0, "", 0, 0, "pending", now).run();
          if (r.meta.changes) {
            try {
              const sd = s.shipping_details || (s.collected_information && s.collected_information.shipping_details) || {}, cd = s.customer_details || {}; // newer Stripe API versions moved shipping_details under collected_information
              const addr = {
                firstName: (sd.name || (cd.name || "")).split(" ")[0] || "",
                lastName: (sd.name || (cd.name || "")).split(" ").slice(1).join(" ") || "",
                countryCode: (sd.address && sd.address.country) || "US",
                country: (sd.address && sd.address.country) || "United States",
                province: (sd.address && sd.address.state) || "",
                city: (sd.address && sd.address.city) || "",
                address: (sd.address && sd.address.line1) || "",
                address2: (sd.address && sd.address.line2) || "",
                zip: (sd.address && sd.address.postal_code) || "",
                phone: (cd.phone || sd.phone) || "",
                email: cd.email || "",
              };
              const cj = await cjCreateOrder(env, { orderNumber: "MW-" + s.id.replace(/^cs_/, "").slice(0, 20), address: addr, items: [{ vid: P.vid, quantity: 1 }] });
              const cjOrderId = String((cj && (cj.orderId || cj.orderNumber)) || "");
              let cjCost = (P.cost_cents || 0) + (P.ship_cents || 0), cjPaid = false;
              try {
                const pay = await cjPayBalance(env, [cjOrderId]);
                const paidAmt = pay && (pay.totalAmount || pay.amount);
                if (paidAmt != null) cjCost = Math.round(Number(paidAmt) * 100);
                cjPaid = true;
              } catch (payErr) { /* order created but pay failed (e.g. low CJ balance) — mark unpaid, no profit yet */ }
              const profit = Math.max(0, (s.amount_total || 0) - cjCost);
              await env.DB.prepare("update cj_orders set cj_order_id = ?, cj_cost_cents = ?, profit_cents = ?, status = ? where id = ?").bind(cjOrderId, cjCost, cjPaid ? profit : 0, cjPaid ? "ordered" : "unpaid", "cs:" + s.id).run();
              if (cjPaid && profit > 0) await creditPurse(env, { coins: profit, cents: profit, source: "cj-sale", ref: "cs:" + s.id, data: { uid, product: prod, cjOrderId } });
            } catch (cjErr) {
              await env.DB.prepare("update cj_orders set status = ? where id = ?").bind("cj-error", "cs:" + s.id).run();
            }
          }
        }
      }
    }
    // Armonia subscription lifecycle (2026-11-28): Stripe tells us
    // when a subscription changes, and the program's Armonia gate
    // reads armonia_subscriptions — active ONLY while status is
    // "active". Every handler is an idempotent update keyed on the
    // Stripe subscription id, so replays change nothing twice.
    // NOTE: the Stripe dashboard must send these events to this
    // endpoint (in addition to checkout.session.completed) — see
    // LAUNCH-READINESS.md § "Stripe setup still needed".
    if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
      const sub = ev.data.object;
      const status = ev.type === "customer.subscription.deleted" ? "canceled" : String(sub.status || "active");
      const cpe = sub.current_period_end ? sub.current_period_end * 1000 : null;
      await env.DB.prepare("update armonia_subscriptions set status = ?, current_period_end = coalesce(?, current_period_end), updated_at = ? where stripe_subscription_id = ?").bind(status, cpe, Date.now(), String(sub.id)).run();
      await env.DB.prepare("update fax_subscriptions set status = ?, current_period_end = coalesce(?, current_period_end), updated_at = ? where stripe_subscription_id = ?").bind(status, cpe, Date.now(), String(sub.id)).run();
    }
    if (ev.type === "invoice.payment_succeeded") {
      const inv = ev.data.object, subId = String(inv.subscription || "");
      if (subId) {
        const row = await env.DB.prepare("select uid from armonia_subscriptions where stripe_subscription_id = ?").bind(subId).first();
        const period = inv.lines && inv.lines.data && inv.lines.data[0] && inv.lines.data[0].period ? inv.lines.data[0].period.end * 1000 : null;
        // Re-activate: this is also the past_due recovery path — a
        // buyer whose payment failed, then paid, is active again.
        await env.DB.prepare("update armonia_subscriptions set status = 'active', current_period_end = coalesce(?, current_period_end), updated_at = ? where stripe_subscription_id = ?").bind(period, Date.now(), subId).run();
        // Renewal purse credit: ONLY subscription_cycle invoices.
        // The first invoice's $20 was already credited at
        // checkout.session.completed above — crediting it here too
        // would pay it twice. Idempotent on the invoice id.
        if (row && inv.billing_reason === "subscription_cycle" && inv.amount_paid > 0) {
          const tx = await env.DB.prepare("insert or ignore into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("armonia-inv:" + inv.id, row.uid, "armonia-renewal", 0, inv.amount_paid, subId, Date.now()).run();
          if (tx.meta.changes) await creditPurse(env, { coins: inv.amount_paid, cents: inv.amount_paid, source: "armonia-subscription", ref: "armonia-inv:" + inv.id, data: { uid: row.uid, subscription: subId } });
        }
        // Fax Machine renewal (2026-12-02): same shape as Armonia —
        // re-activate on a paid invoice, credit the purse ONLY on
        // subscription_cycle invoices (the first invoice was already
        // credited at checkout.session.completed above).
        const faxRow = await env.DB.prepare("select uid from fax_subscriptions where stripe_subscription_id = ?").bind(subId).first();
        const faxPeriod = inv.lines && inv.lines.data && inv.lines.data[0] && inv.lines.data[0].period ? inv.lines.data[0].period.end * 1000 : null;
        await env.DB.prepare("update fax_subscriptions set status = 'active', current_period_end = coalesce(?, current_period_end), updated_at = ? where stripe_subscription_id = ?").bind(faxPeriod, Date.now(), subId).run();
        if (faxRow && inv.billing_reason === "subscription_cycle" && inv.amount_paid > 0) {
          const faxTx = await env.DB.prepare("insert or ignore into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("fax-inv:" + inv.id, faxRow.uid, "fax-renewal", 0, inv.amount_paid, subId, Date.now()).run();
          if (faxTx.meta.changes) await creditPurse(env, { coins: inv.amount_paid, cents: inv.amount_paid, source: "fax-machine-subscription", ref: "fax-inv:" + inv.id, data: { uid: faxRow.uid, subscription: subId } });
        }
      }
    }
    if (ev.type === "invoice.payment_failed") {
      const inv = ev.data.object, subId = String(inv.subscription || "");
      if (subId) await env.DB.prepare("update armonia_subscriptions set status = 'past_due', updated_at = ? where stripe_subscription_id = ?").bind(Date.now(), subId).run();
    }
    if (ev.type === "invoice.payment_failed") {
      const inv = ev.data.object, subId = String(inv.subscription || "");
      if (subId) await env.DB.prepare("update fax_subscriptions set status = 'past_due', updated_at = ? where stripe_subscription_id = ?").bind(Date.now(), subId).run();
    }
    return json({ received: true });
  }

  // public list of the cheap CJ deals (no sign-in needed to browse)
  if (route === "cj-products" && method === "GET") {
    return json({ products: Object.entries(CJ_PRODUCTS).filter(([, p]) => p.vid).map(([id, p]) => ({ id, name: p.name, cents: p.cents })) });
  }

  /* ---------------- MwTiklivebot ONLINE license server ----------------
   * One key = one buyer, up to 2 devices. The SERVER is the authority:
   * a key only activates if it is REGISTERED in mwtiklivebot_licenses
   * (web orders register automatically in the webhook — see
   * fulfilMwtiklivebotOrder below; off-site keys are registered with
   * register_license.py in the program repo), and a 3rd device is
   * refused because the server counts, not the buyer's PC. The raw key
   * is NEVER stored in this table — only its SHA-256 hash. (The one
   * exception is mwtiklivebot_deliveries, the buyer's own receipt: it
   * holds the raw key so the signed-in success page can show it again.
   * Nothing public ever reads that table.) Activate / verify /
   * deactivate are PUBLIC (the key itself is the credential, and the
   * buyer may not be signed in to the site on their PC); register /
   * revoke / status are OWNER-ONLY via the MWTIKLICENSE_ADMIN secret
   * (Bearer token), never a site sign-in.
   *
   * Honest limit: this stops casual sharing and reselling — a key
   * handed to a friend stops working on the 3rd device, and a revoked
   * key stops everywhere. It does not stop a determined reverse
   * engineer who patches the program itself. Nobody sane sells a
   * program claiming otherwise.
   *
   * Secrets (Cloudflare → Pages → meechies-world → Settings →
   * Variables and secrets):
   *   MWTIKLICENSE_SECRET        HMAC secret for key checksums (the
   *                              minter on Malik's PC uses the same
   *                              value; see license.py)
   *   MWTIKLICENSE_SECRET_LEGACY keys minted before the server existed
   *                              still check out under this one (the
   *                              old value from license.py). Optional
   *                              once those keys are retired.
   *   MWTIKLICENSE_ADMIN         owner-only token for register /
   *                              revoke / status (a long random string;
   *                              keep it private, same as a password) */
  // LICENSE_ALPHABET lives above the webhook (the fulfilment helpers
  // need it first) — it is the same Crockford alphabet license.py uses.
  const LICENSE_MAX_DEVICES = 2;
  const licenseNormalize = (raw) => String(raw || "").trim().toUpperCase().replace(/[\s\-]+/g, "-");
  const licenseChecksumOk = async (key, env) => {
    const m = /^MWTL-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(key);
    if (!m) return false;
    const payload = m.slice(1).join("");
    if (payload[0] !== "L" && payload[0] !== "R" && payload[0] !== "F") return false;
    const secrets = [env.MWTIKLICENSE_SECRET, env.MWTIKLICENSE_SECRET_LEGACY].filter(Boolean);
    for (const secret of secrets) {
      const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(payload.slice(0, 14))));
      const first = mac[0] >> 3;
      const second = ((mac[0] & 0x07) << 2) | (mac[1] >> 6);
      if (LICENSE_ALPHABET[first] + LICENSE_ALPHABET[second] === payload.slice(14)) return true;
    }
    return false;
  };
  const licenseAdmin = (request, env) => {
    const want = env.MWTIKLICENSE_ADMIN;
    if (!want) return false;
    const got = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (got.length !== want.length) return false;
    let d = 0;
    for (let i = 0; i < want.length; i++) d |= got.charCodeAt(i) ^ want.charCodeAt(i);
    return d === 0;
  };
  const licEvent = (env, keyHash, event, fingerprint, detail) =>
    env.DB.prepare("insert into mwtiklivebot_license_events (key_hash, event, fingerprint, detail, at) values (?,?,?,?,?)").bind(keyHash, event, fingerprint || "", detail || "", Date.now()).run();
  const licDevices = async (env, keyHash) =>
    (await env.DB.prepare("select fingerprint, name, first_seen from mwtiklivebot_license_devices where key_hash = ? order by first_seen").bind(keyHash).all()).results || [];
  const licDeviceList = (devices, thisFp) => devices.map((d) => ({ name: d.name || "a PC", first_seen: d.first_seen, this_device: thisFp ? d.fingerprint === thisFp : false }));

  // Armonia entitlement for a license. A FULL ($300) key INCLUDES
  // her (Malik's pick, 2026-11-28: "Armonia included in FULL") —
  // no subscription needed, no expiry. Otherwise, by the buyer
  // email on the license row (the subscription row carries the same
  // Stripe customer email): active ONLY while the subscription
  // status == "active". The program's gate (license.py
  // armonia_gate) reads this block off every verify/activate
  // answer. If the base was bought with a different email than the
  // subscription, the join misses and Armonia reads "none" — that
  // buyer contacts support and Malik links the two (the product
  // page, which reads by site uid, still shows the right state).
  const armoniaForLicense = async (env, lic) => {
    if (lic && lic.edition === "full") return { active: true, status: "active", current_period_end: null, included_via: "full" };
    const email = lic && lic.buyer_email;
    if (!email) return { active: false, status: "none", current_period_end: null };
    const row = await env.DB.prepare("select status, current_period_end from armonia_subscriptions where buyer_email = ? order by updated_at desc limit 1").bind(email).first();
    if (!row) return { active: false, status: "none", current_period_end: null };
    return { active: row.status === "active", status: row.status, current_period_end: row.current_period_end || null };
  };


  // activate: first time a buyer types their key on a PC. Needs the raw
  // key (once) so the server can check its checksum; after this the
  // program only ever sends the key hash.
  if (route === "mwtiklivebot-license/activate" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const key = licenseNormalize(b.key);
    const fp = String(b.fingerprint || "").slice(0, 64);
    const name = String(b.device_name || "a PC").slice(0, 80);
    if (!/^MWTL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) return json({ ok: false, error: "bad_key", message: "That key doesn't look right — a key looks like MWTL-XXXX-XXXX-XXXX-XXXX." }, 400);
    if (!fp) return json({ ok: false, error: "bad_device", message: "This PC could not be identified — try again." }, 400);
    if (!(await take(env, "lic-act:" + fp, 3600, 30))) return err("Too many tries. Wait a little.", 429);
    if (!(await licenseChecksumOk(key, env))) return json({ ok: false, error: "bad_checksum", message: "Bad checksum — check for a typo (0 vs O, 1 vs I) and retype the key." }, 400);
    const keyHash = await sha256hex(key);
    if (!(await take(env, "lic-key:" + keyHash.slice(0, 16), 3600, 60))) return err("Too many tries. Wait a little.", 429);
    const lic = await env.DB.prepare("select edition, status, buyer_email from mwtiklivebot_licenses where key_hash = ?").bind(keyHash).first();
    if (!lic) return json({ ok: false, error: "key_not_registered", message: "This key isn't registered yet — it may not have been emailed to you, or it was typed wrong. Check the key, or contact support." }, 400);
    if (lic.status === "revoked") return json({ ok: false, error: "key_revoked", message: "This key has been revoked — contact support." }, 403);
    const devices = await licDevices(env, keyHash);
    const now = Date.now();
    if (devices.some((d) => d.fingerprint === fp)) {
      await env.DB.prepare("update mwtiklivebot_license_devices set last_seen = ? where key_hash = ? and fingerprint = ?").bind(now, keyHash, fp).run();
      return json({ ok: true, edition: lic.edition, devices_used: devices.length, devices: licDeviceList(devices, fp), armonia: await armoniaForLicense(env, lic) });
    }
    if (devices.length >= LICENSE_MAX_DEVICES) return json({ ok: false, error: "devices_full", message: "This key is already activated on 2 devices — the limit for one purchase. Free a slot: run `python license.py deactivate` on a PC you no longer use, or contact support.", devices_used: devices.length }, 403);
    await env.DB.batch([
      env.DB.prepare("insert into mwtiklivebot_license_devices (key_hash, fingerprint, name, first_seen, last_seen) values (?,?,?,?,?)").bind(keyHash, fp, name, now, now),
      env.DB.prepare("insert into mwtiklivebot_license_events (key_hash, event, fingerprint, detail, at) values (?,?,?,?,?)").bind(keyHash, "activate", fp, name, now),
    ]);
    const after = await licDevices(env, keyHash);
    return json({ ok: true, edition: lic.edition, devices_used: after.length, devices: licDeviceList(after, fp), armonia: await armoniaForLicense(env, lic) });
  }

  // verify: the program re-checks at most once every 7 days (and never
  // blocks a live show if the server can't be reached — the program
  // keeps its cached activation). Also flushes any deactivations the
  // program queued while offline.
  if (route === "mwtiklivebot-license/verify" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const keyHash = String(b.key_hash || "").slice(0, 64);
    const fp = String(b.fingerprint || "").slice(0, 64);
    if (!/^[0-9a-f]{64}$/.test(keyHash) || !fp) return json({ ok: false, error: "bad_request", message: "Missing key or device." }, 400);
    if (!(await take(env, "lic-ver:" + fp, 3600, 60))) return err("Too many tries. Wait a little.", 429);
    const lic = await env.DB.prepare("select edition, status, buyer_email from mwtiklivebot_licenses where key_hash = ?").bind(keyHash).first();
    if (!lic) return json({ ok: false, error: "key_not_registered", message: "This key isn't registered — contact support." }, 400);
    if (lic.status === "revoked") return json({ ok: false, error: "key_revoked", message: "This key has been revoked — contact support." }, 403);
    const now = Date.now();
    const pending = Array.isArray(b.pending_deactivations) ? b.pending_deactivations.map(String).slice(0, 10) : [];
    for (const gone of pending) {
      await env.DB.prepare("delete from mwtiklivebot_license_devices where key_hash = ? and fingerprint = ?").bind(keyHash, gone).run();
      await licEvent(env, keyHash, "deactivate", gone, "synced from PC (was offline)");
    }
    const devices = await licDevices(env, keyHash);
    if (!devices.some((d) => d.fingerprint === fp)) return json({ ok: false, error: "device_not_listed", message: "This PC is not on the activation list for this key — it may have been deactivated. Activate the key again to use this PC." }, 403);
    await env.DB.prepare("update mwtiklivebot_license_devices set last_seen = ? where key_hash = ? and fingerprint = ?").bind(now, keyHash, fp).run();
    return json({ ok: true, edition: lic.edition, devices_used: devices.length, devices: licDeviceList(devices, fp), armonia: await armoniaForLicense(env, lic) });
  }

  // deactivate: free this PC's slot (idempotent — saying it twice is fine).
  if (route === "mwtiklivebot-license/deactivate" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const keyHash = String(b.key_hash || "").slice(0, 64);
    const fp = String(b.fingerprint || "").slice(0, 64);
    if (!/^[0-9a-f]{64}$/.test(keyHash) || !fp) return json({ ok: false, error: "bad_request", message: "Missing key or device." }, 400);
    if (!(await take(env, "lic-deact:" + fp, 3600, 30))) return err("Too many tries. Wait a little.", 429);
    const gone = await env.DB.prepare("delete from mwtiklivebot_license_devices where key_hash = ? and fingerprint = ?").bind(keyHash, fp).run();
    if (gone.meta.changes) await licEvent(env, keyHash, "deactivate", fp, "");
    const devices = await licDevices(env, keyHash);
    return json({ ok: true, devices_used: devices.length, devices: licDeviceList(devices, fp) });
  }

  // register: OWNER-ONLY. For keys minted off-site (mint_key.py) — web
  // orders register themselves in the webhook, so this route is the
  // manual path. Until a key is registered here, it cannot activate
  // anywhere (so even a forged key is useless). Idempotent: registering
  // the same key twice just returns the existing row.
  if (route === "mwtiklivebot-license/register" && method === "POST") {
    if (!licenseAdmin(request, env)) return err("owner_only", 403);
    const b = await request.json().catch(() => ({}));
    const key = licenseNormalize(b.key);
    if (!/^MWTL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) return json({ ok: false, error: "bad_key", message: "That key doesn't look right." }, 400);
    if (!(await licenseChecksumOk(key, env))) return json({ ok: false, error: "bad_checksum", message: "Bad checksum — this key was not minted with the current secret." }, 400);
    const keyHash = await sha256hex(key);
    const payload = key.replace(/^MWTL-/, "").replace(/-/g, "");
    const edition = payload[0] === "L" ? "launch" : payload[0] === "F" ? "full" : "regular";
    const now = Date.now();
    const ins = await env.DB.prepare("insert or ignore into mwtiklivebot_licenses (key_hash, edition, buyer_email, order_ref, status, created_at, revoked_at) values (?,?,?,?,'active',?,NULL)").bind(keyHash, edition, String(b.buyer_email || "").slice(0, 120), String(b.order_ref || "").slice(0, 80), now).run();
    if (ins.meta.changes) await licEvent(env, keyHash, "register", "", String(b.buyer_email || "") + " " + String(b.order_ref || ""));
    const lic = await env.DB.prepare("select edition, status, buyer_email, order_ref from mwtiklivebot_licenses where key_hash = ?").bind(keyHash).first();
    return json({ ok: true, existed: !ins.meta.changes, edition: lic.edition, status: lic.status, buyer_email: lic.buyer_email, order_ref: lic.order_ref, key_hash: keyHash.slice(0, 12) + "…" });
  }

  // revoke / un-revoke: OWNER-ONLY. A revoked key stops everywhere on
  // the next check (within 7 days at most, immediately on the next
  // activate/verify). Pass status "revoked" or "active".
  if (route === "mwtiklivebot-license/revoke" && method === "POST") {
    if (!licenseAdmin(request, env)) return err("owner_only", 403);
    const b = await request.json().catch(() => ({}));
    const key = licenseNormalize(b.key);
    const status = String(b.status || "revoked");
    if (!["revoked", "active"].includes(status)) return json({ ok: false, error: "bad_status", message: "status must be 'revoked' or 'active'." }, 400);
    if (!/^MWTL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) return json({ ok: false, error: "bad_key", message: "That key doesn't look right." }, 400);
    const keyHash = await sha256hex(key);
    const now = Date.now();
    const upd = await env.DB.prepare("update mwtiklivebot_licenses set status = ?, revoked_at = ? where key_hash = ?").bind(status, status === "revoked" ? now : null, keyHash).run();
    if (!upd.meta.changes) return json({ ok: false, error: "key_not_registered", message: "No such key is registered." }, 404);
    await licEvent(env, keyHash, status === "revoked" ? "revoke" : "unrevoke", "", String(b.reason || "").slice(0, 120));
    return json({ ok: true, status });
  }

  // status: OWNER-ONLY lookup — what is this key, who bought it, which
  // PCs is it on, what happened to it.
  if (route === "mwtiklivebot-license/status" && method === "POST") {
    if (!licenseAdmin(request, env)) return err("owner_only", 403);
    const b = await request.json().catch(() => ({}));
    const key = licenseNormalize(b.key);
    if (!/^MWTL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) return json({ ok: false, error: "bad_key", message: "That key doesn't look right." }, 400);
    const keyHash = await sha256hex(key);
    const lic = await env.DB.prepare("select edition, status, buyer_email, order_ref, created_at, revoked_at from mwtiklivebot_licenses where key_hash = ?").bind(keyHash).first();
    if (!lic) return json({ ok: false, error: "key_not_registered", message: "No such key is registered." }, 404);
    const devices = await licDevices(env, keyHash);
    const events = (await env.DB.prepare("select event, fingerprint, detail, at from mwtiklivebot_license_events where key_hash = ? order by at desc limit 10").bind(keyHash).all()).results || [];
    return json({ ok: true, edition: lic.edition, status: lic.status, buyer_email: lic.buyer_email, order_ref: lic.order_ref, created_at: lic.created_at, revoked_at: lic.revoked_at, devices: licDeviceList(devices), events });
  }

  /* ---------------- Fax Machine top-ups — code-authenticated (2026-12-02) ----
   * These two routes are authenticated by the buyer's TOP-UP CODE, not
   * by the site session — the standalone app has no browser session.
   * The code grants balance-read and usage-report ONLY, nothing else,
   * and it can never name another buyer: there is no uid parameter
   * anywhere here, the code's own row is the owner. A wrong code is
   * rejected; a code never reads or spends another buyer's balance.
   * They sit ABOVE the sign-in gate on purpose, like the license
   * routes above them. */
  if (route === "fax-machine-balance" && method === "GET") {
    let code = "";
    try { code = String(new URL(request.url).searchParams.get("code") || "").trim().slice(0, 64); } catch (_) { code = ""; }
    if (!/^FXTP-[0-9A-F]{24}$/.test(code)) return err("That top-up code isn't right.", 401);
    const bal = await faxBalanceForCode(env, code);
    if (!bal) return err("That top-up code isn't right.", 401);
    return json({ balance: bal.balance || 0 });
  }
  if (route === "fax-machine-usage" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const code = String(b.code || "").trim().slice(0, 64);
    if (!/^FXTP-[0-9A-F]{24}$/.test(code)) return err("That top-up code isn't right.", 401);
    const bal = await faxBalanceForCode(env, code);
    if (!bal) return err("That top-up code isn't right.", 401);
    const pages = Number(b.pages);
    if (!Number.isInteger(pages) || pages < 1 || pages > 10000) return err("Pages must be 1–10000.");
    const reportId = String(b.reportId || "").trim().slice(0, 64);
    if (!reportId) return err("A report id is required.");
    const now = Date.now();
    const uid = bal.uid;
    // Insert-or-ignore on reportId: a retried report is a replay and
    // never decrements twice — the stored row is the answer. The
    // balance write is guarded by its expected value, so a
    // concurrent report can't over-decrement either; the loop fixes
    // the report row to the fresh numbers and retries.
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await faxBalanceForUid(env, uid);
      const before = cur ? cur.balance : 0;
      const spent = Math.min(pages, before);
      const shortfall = pages - spent;
      const after = before - spent;
      const claimed = await env.DB.prepare("insert or ignore into fax_usage_reports (report_id, uid, pages, balance_after, shortfall, at) values (?,?,?,?,?,?)").bind(reportId, uid, pages, after, shortfall, now).run();
      if (!claimed.meta.changes) {
        const prev = await env.DB.prepare("select pages, balance_after, shortfall from fax_usage_reports where report_id = ?").bind(reportId).first();
        if (!prev) continue; // lost a race with a concurrent first insert — retry
        return json({ balance: prev.balance_after, spent: prev.pages - prev.shortfall, shortfall: prev.shortfall, replay: true });
      }
      const upd = await env.DB.prepare("update fax_balances set balance = ?, updated_at = ? where uid = ? and balance = ?").bind(after, now, uid, before).run();
      if (upd.meta.changes) return json({ balance: after, spent, shortfall, replay: false });
      const fresh = await faxBalanceForUid(env, uid);
      const fb = fresh ? fresh.balance : 0;
      const fspent = Math.min(pages, fb);
      const fafter = fb - fspent;
      await env.DB.prepare("update fax_usage_reports set balance_after = ?, shortfall = ? where report_id = ?").bind(fafter, pages - fspent, reportId).run();
      const upd2 = await env.DB.prepare("update fax_balances set balance = ?, updated_at = ? where uid = ? and balance = ?").bind(fafter, now, uid, fb).run();
      if (upd2.meta.changes) return json({ balance: fafter, spent: fspent, shortfall: pages - fspent, replay: false });
    }
    return err("Couldn't record that usage — try again.", 500);
  }

  const me = await userFrom(request, env);
  if (!me) return err("Sign in first.", 401);
  const admin = await isAdmin(env, me.id);

  /* ---------------- MeechieBot Studio unlock (coins) ---------------- */
  if (route === "livebot" && method === "GET") {
    const w = await wallet(env, me.id);
    return json({ owned: admin || (await livebotOwned(env, me.id)), owner: admin, price: LIVEBOT_COINS, coins: w.coins, paid });
  }
  if (route === "livebot/buy" && method === "POST") {
    if (admin || (await livebotOwned(env, me.id))) return json({ ok: true, owned: true, coins: (await wallet(env, me.id)).coins });
    if (!(await take(env, "livebot-buy:" + me.id, 60, 10))) return err("Slow down a little.", 429);
    const now = Date.now();
    // claim the order row first so two taps can never charge twice, then take the coins in one statement
    const claim = await env.DB.prepare("insert or ignore into livebot_orders (uid, coins, at) values (?,?,?)").bind(me.id, LIVEBOT_COINS, now).run();
    if (!claim.meta.changes) return json({ ok: true, owned: true, coins: (await wallet(env, me.id)).coins });
    const spent = await env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(LIVEBOT_COINS, now, me.id, LIVEBOT_COINS).run();
    if (!spent.meta.changes) {
      await env.DB.prepare("delete from livebot_orders where uid = ?").bind(me.id).run();
      return json({ error: "not_enough_coins", price: LIVEBOT_COINS, coins: (await wallet(env, me.id)).coins }, 402);
    }
    await env.DB.batch([
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("lb:" + me.id, me.id, "livebot_unlock", -LIVEBOT_COINS, 0, "MeechieBot Studio", now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("lbo:" + me.id, OWNER_ID, "livebot_sale", 0, LIVEBOT_COINS, me.id, now),
    ]);
    return json({ ok: true, owned: true, coins: (await wallet(env, me.id)).coins });
  }

  if (route === "me" && method === "GET") {
    const w = await wallet(env, me.id), p = await pending(env, me.id);
    const recent = (await env.DB.prepare("select kind, coins, cents, other, at from coin_tx where uid = ? order by at desc limit 30").bind(me.id).all()).results || [];
    const outs = (await env.DB.prepare("select id, cents, method, status, at, paid_at from cashouts where uid = ? order by at desc limit 10").bind(me.id).all()).results || [];
    return json({ paid, coins: w.coins, earnedCents: w.earned_cents, paidOutCents: w.paid_cents, pendingCents: p, availableCents: w.earned_cents - w.paid_cents - p, recent, cashouts: outs });
  }

  /* ---------------- Coin Casino routes ---------------- */
  if (route === "games" && method === "GET") {
    const pool = await poolRow(env);
    const maxBet = {}; for (const [k, g] of Object.entries(GAMES)) maxBet[k] = Math.max(0, Math.min(GAME_MAX_BET, Math.floor(pool / (g.maxMult - 1))));
    const pots = (await env.DB.prepare("select id, creator, bet, side, at from game_pots where status = 'open' order by at desc limit 20").all()).results || [];
    const wins = (await env.DB.prepare("select uid, kind, coins, other, at from coin_tx where kind in ('game_win','pot_win') order by at desc limit 12").all()).results || [];
    const mine = (await env.DB.prepare("select kind, coins, other, at from coin_tx where (uid = ? and kind like 'game%') or (uid = ? and kind like 'pot%') order by at desc limit 10").bind(me.id, me.id).all()).results || [];
    const promoClaimed = !!(await env.DB.prepare("select 1 from coin_tx where id = ?").bind("promo:" + PROMO_ID + ":" + me.id).first());
    return json({ pool, games: Object.fromEntries(Object.entries(GAMES).map(([k, g]) => [k, { name: g.name, maxMult: g.maxMult }])), maxBet, minBet: GAME_MIN_BET, fee: GAME_FEE, pots, wins, mine, admin, paid, promo: { amount: PROMO_COINS, claimed: promoClaimed } });
  }

  if (route === "daily" && method === "GET") {
    const days = await dailyDays(env, me.id);
    const claimed = days.has(dayET(0));
    return json({ claimed, base: DAILY_BASE, bonusEvery: DAILY_BONUS_EVERY, bonus: DAILY_BONUS, streak: streakFrom(days, claimed), coins: (await wallet(env, me.id)).coins });
  }

  if (route === "daily/claim" && method === "POST") {
    if (!(await take(env, "daily:" + me.id, 60, 10))) return err("Slow down a little.", 429);
    const days = await dailyDays(env, me.id);
    const streak = streakFrom(days, false) + 1;
    const amount = DAILY_BASE + (streak % DAILY_BONUS_EVERY === 0 ? DAILY_BONUS : 0);
    const now = Date.now();
    const ins = await env.DB.prepare("insert or ignore into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("daily:" + me.id + ":" + dayET(0), me.id, "daily", amount, 0, "checkin", now).run();
    if (!ins.meta.changes) return err("You already claimed today's coins. Come back tomorrow for more.");
    await env.DB.prepare("insert into wallets (uid, coins, updated_at) values (?,?,?) on conflict(uid) do update set coins = coins + excluded.coins, updated_at = excluded.updated_at").bind(me.id, amount, now).run();
    return json({ ok: true, amount, streak, bonus: amount - DAILY_BASE, coins: (await wallet(env, me.id)).coins });
  }

  if (route === "promo/claim" && method === "POST") {
    if (!(await take(env, "promo:" + me.id, 60, 10))) return err("Slow down a little.", 429);
    const now = Date.now();
    const ins = await env.DB.prepare("insert or ignore into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("promo:" + PROMO_ID + ":" + me.id, me.id, "promo", PROMO_COINS, 0, "welcome drop", now).run();
    if (!ins.meta.changes) return err("You already claimed your welcome drop.");
    await env.DB.prepare("insert into wallets (uid, coins, updated_at) values (?,?,?) on conflict(uid) do update set coins = coins + excluded.coins, updated_at = excluded.updated_at").bind(me.id, PROMO_COINS, now).run();
    return json({ ok: true, amount: PROMO_COINS, coins: (await wallet(env, me.id)).coins });
  }

  if (route === "play" && method === "POST") {
    if (await isUnder18(env, me.id)) return err("Members under 18 can't play coin games.");
    if (!(await take(env, "play:" + me.id, 60, 120))) return err("Slow down a little.", 429);
    const b = await request.json().catch(() => ({}));
    const game = String(b.game || ""), G = GAMES[game]; if (!G) return err("Pick a game.");
    const bet = Math.round(+b.bet || 0);
    if (!(bet >= GAME_MIN_BET && bet <= GAME_MAX_BET)) return err("Bets are " + GAME_MIN_BET + " to " + GAME_MAX_BET + " coins.");
    let choice = String(b.choice || "");
    if (game === "flip" && !["heads", "tails"].includes(choice)) return err("Pick heads or tails.");
    if (game === "dice" && !["under", "over", "seven"].includes(choice)) return err("Pick under 7, over 7, or exactly 7.");
    if (game === "triple" && !["heads3", "tails3", "mixed"].includes(choice)) return err("Pick all heads, all tails, or mixed.");
    const pool = await poolRow(env);
    const maxNow = Math.min(GAME_MAX_BET, Math.floor(pool / (G.maxMult - 1)));
    if (bet > maxNow) return err(pool < GAME_MIN_BET ? "The prize pool is empty right now. PvP pots are still open, and every lost bet refills the pool." : "The prize pool (" + pool + " coins) caps this game's bet at " + maxNow + " right now.");
    const now = Date.now(), id = uuid();
    const spent = await env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(bet, now, me.id, bet).run();
    if (!spent.meta.changes) return err("not_enough_coins", 402);
    const { pay, detail } = settleGame(game, bet, choice);
    const fee = Math.floor(bet * GAME_FEE);
    const tx = (pfx, uid2, kind, coins, cents) => env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind(pfx + id, uid2, kind, coins, cents, game, now);
    let stmts, note = "";
    if (pay > bet) {
      stmts = [tx("gb:", me.id, "game_bet", -bet, 0),
        env.DB.prepare("update game_pool set coins = coins - ? where id = 1 and coins >= ?").bind(pay - bet, pay - bet),
        env.DB.prepare("update wallets set coins = coins + ?, updated_at = ? where uid = ?").bind(pay, now, me.id),
        tx("gw:", me.id, "game_win", pay, 0)];
    } else if (pay === bet) {
      stmts = [tx("gb:", me.id, "game_bet", -bet, 0),
        env.DB.prepare("update wallets set coins = coins + ?, updated_at = ? where uid = ?").bind(bet, now, me.id),
        tx("gp:", me.id, "game_push", bet, 0)];
    } else if (pay > 0) {
      const fee2 = Math.min(fee, bet - pay);
      stmts = [tx("gb:", me.id, "game_bet", -bet, 0),
        env.DB.prepare("update wallets set coins = coins + ?, updated_at = ? where uid = ?").bind(pay, now, me.id),
        tx("gw:", me.id, "game_win", pay, 0),
        env.DB.prepare("update game_pool set coins = coins + ? where id = 1").bind(bet - pay - fee2)];
      if (fee2) stmts.push(tx("gf:", OWNER_ID, "game_fee", 0, fee2));
    } else {
      stmts = [tx("gb:", me.id, "game_bet", -bet, 0),
        env.DB.prepare("update game_pool set coins = coins + ? where id = 1").bind(bet - fee)];
      if (fee) stmts.push(tx("gf:", OWNER_ID, "game_fee", 0, fee));
    }
    const res = await env.DB.batch(stmts);
    let finalPay = pay;
    if (pay > bet && !res[1].meta.changes) {
      // two big wins landed at the same moment and the pool can't fund this profit: the round becomes a push, bet back
      await env.DB.batch([
        env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(pay - bet, Date.now(), me.id, pay - bet),
        env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("gx:" + id, me.id, "game_push", bet, 0, game, Date.now()),
      ]);
      finalPay = bet; note = "The prize pool just ran low, so this round is a push — your bet is back.";
    }
    const w = await wallet(env, me.id);
    return json({ ok: true, game, bet, pay: finalPay, detail, note, coins: w.coins, pool: await poolRow(env) });
  }

  if (route === "pot/create" && method === "POST") {
    if (await isUnder18(env, me.id)) return err("Members under 18 can't play coin games.");
    if (!(await take(env, "pot:" + me.id, 60, 10))) return err("Slow down a little.", 429);
    const b = await request.json().catch(() => ({}));
    const bet = Math.round(+b.bet || 0), side = String(b.side || "");
    if (!(bet >= GAME_MIN_BET && bet <= GAME_MAX_BET)) return err("Bets are " + GAME_MIN_BET + " to " + GAME_MAX_BET + " coins.");
    if (!["heads", "tails"].includes(side)) return err("Pick heads or tails.");
    const open = await env.DB.prepare("select count(*) n from game_pots where creator = ? and status = 'open'").bind(me.id).first();
    if (open && open.n >= 3) return err("You already have 3 open pots. Wait for a player or cancel one.");
    const now = Date.now(), id = uuid();
    const spent = await env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(bet, now, me.id, bet).run();
    if (!spent.meta.changes) return err("not_enough_coins", 402);
    await env.DB.batch([
      env.DB.prepare("insert into game_pots (id, creator, bet, side, status, at) values (?,?,?,?,'open',?)").bind(id, me.id, bet, side, now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("pb:" + id, me.id, "pot_bet", -bet, 0, "flip-pvp", now),
    ]);
    return json({ ok: true, id });
  }

  if (route === "pot/join" && method === "POST") {
    if (await isUnder18(env, me.id)) return err("Members under 18 can't play coin games.");
    const b = await request.json().catch(() => ({})); const id = String(b.id || "");
    const pot = await env.DB.prepare("select * from game_pots where id = ? and status = 'open'").bind(id).first();
    if (!pot) return err("That pot is gone — someone beat you to it.");
    if (pot.creator === me.id) return err("That's your own pot.");
    const now = Date.now();
    const spent = await env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(pot.bet, now, me.id, pot.bet).run();
    if (!spent.meta.changes) return err("not_enough_coins", 402);
    const claim = await env.DB.prepare("update game_pots set status = 'done', joiner = ?, done_at = ? where id = ? and status = 'open'").bind(me.id, now, id).run();
    if (!claim.meta.changes) { await env.DB.prepare("update wallets set coins = coins + ?, updated_at = ? where uid = ?").bind(pot.bet, now, me.id).run(); return err("That pot just got taken. Your coins are back."); }
    const land = rnd(2) ? "tails" : "heads";
    const creatorWon = land === pot.side, winner = creatorWon ? pot.creator : me.id, loser = creatorWon ? me.id : pot.creator;
    const potTotal = pot.bet * 2, rake = Math.floor(potTotal * GAME_FEE), prize = potTotal - rake;
    await env.DB.batch([
      env.DB.prepare("update game_pots set winner = ? where id = ?").bind(winner, id),
      env.DB.prepare("update wallets set coins = coins + ?, updated_at = ? where uid = ?").bind(prize, now, winner),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("pb:" + id + ":j", me.id, "pot_bet", -pot.bet, 0, "flip-pvp", now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("pw:" + id, winner, "pot_win", prize, 0, "flip-pvp", now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("pf:" + id, OWNER_ID, "game_fee", 0, rake, loser, now),
    ]);
    const w = await wallet(env, me.id);
    return json({ ok: true, land, creatorSide: pot.side, youWon: winner === me.id, prize, coins: w.coins });
  }

  if (route === "pot/cancel" && method === "POST") {
    const b = await request.json().catch(() => ({})); const id = String(b.id || "");
    const pot = await env.DB.prepare("select * from game_pots where id = ? and status = 'open' and creator = ?").bind(id, me.id).first();
    if (!pot) return err("No open pot of yours with that id.");
    const now = Date.now();
    const shut = await env.DB.prepare("update game_pots set status = 'cancelled', done_at = ? where id = ? and status = 'open'").bind(now, id).run();
    if (!shut.meta.changes) return err("That pot was just taken.");
    await env.DB.batch([
      env.DB.prepare("update wallets set coins = coins + ?, updated_at = ? where uid = ?").bind(pot.bet, now, me.id),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("pc:" + id, me.id, "pot_refund", pot.bet, 0, "flip-pvp", now),
    ]);
    return json({ ok: true });
  }

  if (route === "pool/seed" && method === "POST") {
    const b = await request.json().catch(() => ({})); const amt = Math.round(+b.coins || 0);
    if (!(amt >= 1 && amt <= 100000)) return err("Pick an amount.");
    const now = Date.now();
    const spent = await env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(amt, now, me.id, amt).run();
    if (!spent.meta.changes) return err("not_enough_coins", 402);
    await env.DB.batch([
      env.DB.prepare("update game_pool set coins = coins + ? where id = 1").bind(amt),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("ps:" + uuid(), me.id, "pool_seed", -amt, 0, "casino", now),
    ]);
    return json({ ok: true, pool: await poolRow(env) });
  }

  if (route === "admin/grant" && method === "POST") {
    if (!admin) return err("owner_only", 403);
    const b = await request.json().catch(() => ({})); const amt = Math.round(+b.coins || 0); const to = String(b.to || me.id);
    if (!(amt >= 1 && amt <= 1000000)) return err("Pick an amount.");
    if (!/^[0-9a-f-]{36}$/.test(to)) return err("Bad member id.");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("insert into wallets (uid, coins, updated_at) values (?,?,?) on conflict(uid) do update set coins = coins + excluded.coins, updated_at = excluded.updated_at").bind(to, amt, now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("ag:" + uuid(), to, "grant", amt, 0, "casino", now),
    ]);
    return json({ ok: true });
  }

  if (route === "checkout" && method === "POST") {
    if (!paid) return err("The coin shop isn't switched on yet.", 501);
    if (!(await take(env, "buy:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const b = await request.json().catch(() => ({})); const pk = PACKS[b.pack]; if (!pk) return err("Pick a coin pack.");
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "checkout/sessions", {
      mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(pk.cents),
      "line_items[0][price_data][product_data][name]": pk.coins + " Meechie's World Coins", "metadata[uid]": me.id, "metadata[coins]": String(pk.coins),
      client_reference_id: me.id, success_url: origin + "/#coins-thanks", cancel_url: origin + "/#coins",
    });
    return json({ url: s.url });
  }

  /* ---------------- Paid eBooks (Stripe) ---------------- */
  if (route === "book-checkout" && method === "POST") {
    if (!paid) return err("The book shop isn't switched on yet.", 501);
    if (!(await take(env, "bookbuy:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const b = await request.json().catch(() => ({}));
    const id = String(b.book || ""), BK = BOOKS[id];
    if (!BK) return err("That book isn't for sale here yet.");
    if (admin || (await bookOwned(env, me.id, id))) return json({ owned: true });
    // resume a checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from book_checkouts where uid = ? and book = ? and at > ? order by at desc limit 1").bind(me.id, id, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "checkout/sessions", {
      mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(BK.cents),
      "line_items[0][price_data][product_data][name]": BK.name + " eBook", "metadata[uid]": me.id, "metadata[kind]": "book", "metadata[book]": id,
      client_reference_id: me.id, success_url: origin + "/#books", cancel_url: origin + "/#books",
    });
    await env.DB.prepare("insert or ignore into book_checkouts (session, uid, book, url, at) values (?,?,?,?,?)").bind(s.id, me.id, id, s.url, Date.now()).run();
    return json({ url: s.url });
  }

  /* ---------------- MwTiklivebot (Stripe, one-time) ---------------- */
  if (route === "mwtiklivebot-checkout" && method === "POST") {
    if (!paid) return err("The MwTiklivebot shop isn't switched on yet.", 501);
    if (!(await take(env, "mwtikbuy:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    if (admin || (await mwtiklivebotOwned(env, me.id))) return json({ owned: true });
    // resume a BASE checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from mwtiklivebot_checkouts where uid = ? and edition = 'launch' and at > ? order by at desc limit 1").bind(me.id, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "checkout/sessions", {
      mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(MW_TIKLIVEBOT.cents),
      "line_items[0][price_data][product_data][name]": MW_TIKLIVEBOT.name + " — TikTok LIVE AI co-host", "metadata[uid]": me.id, "metadata[kind]": "mwtiklivebot", "metadata[edition]": "launch",
      client_reference_id: me.id, success_url: origin + "/mwtiklivebot/?paid=1", cancel_url: origin + "/mwtiklivebot/",
    });
    await env.DB.prepare("insert or ignore into mwtiklivebot_checkouts (session, uid, edition, url, at) values (?,?,?,?,?)").bind(s.id, me.id, "launch", s.url, Date.now()).run();
    return json({ url: s.url });
  }

  /* ---------------- MwTiklivebot FULL unlock (Stripe, one-time, $300) ----
   * The same program, every advanced capability switched on: browser,
   * hands, brain/memory, soul/heart, emotion AI, SpaceX module, growth
   * autonomy, auto-battle, best-of-breed Tier 1, coding. The buyer gets
   * an "F" key (MWTL-F…) — the program reads the FULL tier off that
   * letter. A buyer who already owns the base program can still buy
   * this (it is the upgrade path); a buyer who already owns FULL gets
   * {owned:true} instead of a second checkout. The webhook fulfils it
   * exactly like a base order, with edition "full" on the session. */
  if (route === "mwtiklivebot-full-checkout" && method === "POST") {
    if (!paid) return err("The MwTiklivebot shop isn't switched on yet.", 501);
    if (!(await take(env, "mwtikbuyfull:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    if (admin || (await mwtiklivebotOwnedFull(env, me.id))) return json({ owned: true });
    // resume a FULL checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from mwtiklivebot_checkouts where uid = ? and edition = 'full' and at > ? order by at desc limit 1").bind(me.id, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "checkout/sessions", {
      mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(MW_TIKLIVEBOT.fullCents),
      "line_items[0][price_data][product_data][name]": MW_TIKLIVEBOT.name + " — FULL unlock (browser, hands, brain, soul, emotion AI, SpaceX, growth, auto-battle, coding)", "metadata[uid]": me.id, "metadata[kind]": "mwtiklivebot", "metadata[edition]": "full",
      client_reference_id: me.id, success_url: origin + "/mwtiklivebot/?paid=1", cancel_url: origin + "/mwtiklivebot/",
    });
    await env.DB.prepare("insert or ignore into mwtiklivebot_checkouts (session, uid, edition, url, at) values (?,?,?,?,?)").bind(s.id, me.id, "full", s.url, Date.now()).run();
    return json({ url: s.url });
  }

  /* ---------------- Armonia — $20/month add-on subscription (2026-11-28) ----
   * Malik's pick: buyers buy the base program once ($19.99 launch /
   * $25 regular), then Armonia is a $20/month subscription ON TOP.
   * NOT a standalone edition. A $300 FULL owner gets her INCLUDED
   * (Malik's pick, 2026-11-28: "Armonia included in FULL") — no
   * subscription needed; the checkout route answers {owned:true}
   * for them instead of opening a session, and the license server
   * answers her included for a FULL key. Stripe Checkout in
   * mode "subscription", inline recurring price_data, 2000 cents a
   * month, metadata.kind "mwtiklivebot-armonia", metadata.edition
   * "armonia-sub". No Stripe Price IDs anywhere — same as the base
   * and FULL checkouts. Guards: sign-in required; the buyer must
   * OWN the base program first (a non-owner gets need_base, not a
   * session); a buyer with an active subscription gets {owned:true}
   * instead of a second subscription; an open subscription checkout
   * from the last 30 minutes is resumed. The webhook records the
   * subscription in armonia_subscriptions and credits Meechie's
   * purse $20 on the first payment; renewals credit on
   * invoice.payment_succeeded (billing_reason subscription_cycle).
   * Armonia is entitled ONLY while status == "active" — cancelled
   * and past_due both switch her off in the program — except a
   * FULL owner, whose inclusion never expires. */
  if (route === "mwtiklivebot-armonia-checkout" && method === "POST") {
    if (!paid) return err("The MwTiklivebot shop isn't switched on yet.", 501);
    if (!(await take(env, "armoniabuy:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    if (!admin && !(await mwtiklivebotOwned(env, me.id))) return json({ ok: false, error: "need_base", message: "Buy MwTiklivebot first — Armonia is an add-on for owners of the program ($19.99 launch). Buy the program above, then add Armonia." }, 403);
    if (admin || (await mwtiklivebotOwnedFull(env, me.id)) || (await armoniaActiveSub(env, me.id))) return json({ owned: true, armonia: true });
    // resume a subscription checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from armonia_checkouts where uid = ? and at > ? order by at desc limit 1").bind(me.id, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "checkout/sessions", {
      mode: "subscription", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(ARMONIA_CENTS),
      "line_items[0][price_data][recurring][interval]": "month",
      "line_items[0][price_data][product_data][name]": "Armonia — AI co-host add-on for MwTiklivebot ($20/month)",
      "metadata[uid]": me.id, "metadata[kind]": "mwtiklivebot-armonia", "metadata[edition]": "armonia-sub",
      "subscription_data[metadata][uid]": me.id, "subscription_data[metadata][kind]": "mwtiklivebot-armonia", "subscription_data[metadata][edition]": "armonia-sub",
      client_reference_id: me.id, success_url: origin + "/mwtiklivebot/?paid=1&armonia=1", cancel_url: origin + "/mwtiklivebot/",
    });
    await env.DB.prepare("insert or ignore into armonia_checkouts (session, uid, url, at) values (?,?,?,?)").bind(s.id, me.id, s.url, Date.now()).run();
    return json({ url: s.url });
  }

  /* ---------------- Armonia — manage / cancel (Stripe Billing Portal) ----
   * The portal is where a subscriber cancels or updates their card.
   * It needs the Billing Portal enabled in the Stripe dashboard
   * (Settings → Billing → Customer portal) — see LAUNCH-READINESS.md.
   * The Stripe customer id lives on the buyer's armonia_subscriptions
   * row. Without a subscription row there is nothing to manage. */
  if (route === "mwtiklivebot-armonia-portal" && method === "POST") {
    if (!paid) return err("The MwTiklivebot shop isn't switched on yet.", 501);
    if (!(await take(env, "armoniaportal:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const row = await env.DB.prepare("select stripe_customer_id from armonia_subscriptions where uid = ? order by updated_at desc limit 1").bind(me.id).first();
    if (!row || !row.stripe_customer_id) return err("No Armonia subscription on this account yet.");
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "billing_portal/sessions", { customer: row.stripe_customer_id, return_url: origin + "/mwtiklivebot/" });
    return json({ url: s.url });
  }

  /* ---------------- Fax Machine (Stripe, 2026-12-02) ----------------
   * Four tiers (see FAX_TIERS): Starter $5/mo, Standard $10/mo,
   * Business $25/mo, Lifetime $150 one-time. Yearly = 10x monthly
   * (2 months free). Monthly plans are Stripe subscriptions
   * (mode "subscription", recurring month or year); Lifetime is a
   * one-time payment. Inline price_data, never a Stripe Price ID —
   * same as the bot and Armonia. Guards: sign-in required; a
   * Lifetime owner or a buyer with an active subscription gets
   * {owned:true} instead of a second purchase (plan changes go
   * through the Billing Portal below); an open checkout from the
   * last 30 minutes is resumed. The webhook records the order +
   * subscription and emails the download link; renewals credit
   * the purse on invoice.payment_succeeded (billing_reason
   * subscription_cycle). The download is entitled while the buyer
   * owns Lifetime or holds an active subscription. */
  if (route === "fax-machine-checkout" && method === "POST") {
    if (!paid) return err("The Fax Machine shop isn't switched on yet.", 501);
    if (!(await take(env, "faxbuy:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const b = await request.json().catch(() => ({}));
    const tier = String(b.tier || "standard");
    const T = FAX_TIERS[tier];
    if (!T) return err("Pick a Fax Machine plan.");
    const interval = tier === "lifetime" ? "once" : (String(b.interval || "monthly") === "yearly" ? "yearly" : "monthly");
    if (admin || (await faxOwnedLifetime(env, me.id)) || (await faxActiveSub(env, me.id))) return json({ owned: true });
    // resume a checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from fax_checkouts where uid = ? and tier = ? and interval = ? and at > ? order by at desc limit 1").bind(me.id, tier, interval, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const cents = tier === "lifetime" ? T.cents : (interval === "yearly" ? T.yearlyCents : T.monthlyCents);
    const form = {
      "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(cents),
      "line_items[0][price_data][product_data][name]": T.name + (tier === "lifetime" ? " — yours forever (500 pages a month)" : " — " + interval + " (" + T.pages + " pages a month included)"),
      "metadata[uid]": me.id, "metadata[kind]": "fax-machine", "metadata[tier]": tier, "metadata[interval]": interval,
      client_reference_id: me.id, success_url: origin + "/fax-machine/?paid=1", cancel_url: origin + "/fax-machine/",
    };
    if (tier === "lifetime") {
      form.mode = "payment";
    } else {
      form.mode = "subscription";
      form["line_items[0][price_data][recurring][interval]"] = interval === "yearly" ? "year" : "month";
      form["subscription_data[metadata][uid]"] = me.id;
      form["subscription_data[metadata][kind]"] = "fax-machine";
      form["subscription_data[metadata][tier]"] = tier;
      form["subscription_data[metadata][interval]"] = interval;
    }
    const s = await stripe(env, "checkout/sessions", form);
    await env.DB.prepare("insert or ignore into fax_checkouts (session, uid, tier, interval, url, at) values (?,?,?,?,?,?)").bind(s.id, me.id, tier, interval, s.url, Date.now()).run();
    return json({ url: s.url });
  }

  // already own it? (the buy page asks this so a returning buyer sees
  // their download instead of a second buy button). When the buyer
  // owns it, the delivery row hands back their download link too —
  // the success page shows it even if the email is slow. This route
  // is behind the sign-in gate and scoped to the buyer's own uid, so
  // a download link is never shown to anyone but its buyer (or the
  // owner). `tier` / `interval` tell the page which plan the buyer
  // holds, so the button can read "you own Standard" instead of a
  // second buy button.
  if (route === "fax-machine" && method === "GET") {
    const ownedNow = admin || (await faxOwned(env, me.id));
    const subRow = await faxSubForUid(env, me.id);
    let delivery = null;
    if (ownedNow) delivery = await env.DB.prepare("select download_url, emailed, tier, interval, at from fax_deliveries where uid = ? order by at desc limit 1").bind(me.id).first();
    const downloadUrl = (delivery && delivery.download_url) || String(env.FAX_MACHINE_DOWNLOAD_URL || FAX_DOWNLOAD_URL);
    const topBal = await faxBalanceForUid(env, me.id);
    return json({ owned: ownedNow, tier: delivery ? delivery.tier : (subRow ? subRow.tier : null), interval: delivery ? delivery.interval : (subRow ? subRow.interval : null), accessUrl: ownedNow ? downloadUrl : "", emailSent: delivery ? !!delivery.emailed : false, subscription: subRow ? { active: subRow.status === "active", status: subRow.status, currentPeriodEnd: subRow.current_period_end || null } : { active: false, status: "none", currentPeriodEnd: null }, topupBalance: topBal ? topBal.balance : 0, topupCode: topBal ? topBal.topup_code : "" });
  }

  /* ---------------- Fax Machine top-up checkout (2026-12-02) --------
   * One-time Stripe Checkout for a pack of extra pages (100/200/500),
   * priced at the buyer's tier overage rate from FAX_TOPUP_PACKS +
   * FAX_TOPUP_RATE_CENTS. Inline price_data, never a Price ID.
   * Guards: sign-in required; the buyer must own a fax plan (any
   * tier, Lifetime included) or it errors; an open top-up checkout
   * from the last 30 minutes is resumed. The webhook credits the
   * pack to the buyer's balance and emails the pack + new balance +
   * the top-up code. */
  if (route === "fax-machine-topup-checkout" && method === "POST") {
    if (!paid) return err("The Fax Machine shop isn't switched on yet.", 501);
    if (!(await take(env, "faxtopup:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const b = await request.json().catch(() => ({}));
    const pack = String(b.pack || "");
    const P = FAX_TOPUP_PACKS[pack];
    if (!P) return err("Pick a top-up pack — 100, 200 or 500 pages.");
    if (!admin && !(await faxOwned(env, me.id))) return err("Buy a Fax Machine plan first — top-ups are extra pages for plan owners.");
    const tier = (await faxTierForUid(env, me.id)) || "standard";
    // resume a checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from fax_topup_checkouts where uid = ? and tier = ? and pack = ? and at > ? order by at desc limit 1").bind(me.id, tier, pack, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const cents = faxTopupCents(tier, pack);
    const form = {
      mode: "payment",
      "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(cents),
      "line_items[0][price_data][product_data][name]": "Fax Machine — " + P.pages + " extra pages (" + (FAX_TIERS[tier] || FAX_TIERS.standard).name + ")",
      "metadata[uid]": me.id, "metadata[kind]": "fax-machine-topup", "metadata[tier]": tier, "metadata[pack]": pack, "metadata[pages]": String(P.pages),
      client_reference_id: me.id, success_url: origin + "/fax-machine/?paid=topup", cancel_url: origin + "/fax-machine/",
    };
    const s = await stripe(env, "checkout/sessions", form);
    await env.DB.prepare("insert or ignore into fax_topup_checkouts (session, uid, tier, pack, url, at) values (?,?,?,?,?,?)").bind(s.id, me.id, tier, pack, s.url, Date.now()).run();
    return json({ url: s.url });
  }

  /* ---------------- Fax Machine — manage / cancel (Stripe Billing Portal) ----
   * The portal is where a subscriber cancels, changes plan, or updates
   * their card. It needs the Billing Portal enabled in the Stripe
   * dashboard (Settings → Billing → Customer portal) — the same
   * setting the Armonia portal uses. The Stripe customer id lives on
   * the buyer's fax_subscriptions row. Without a subscription row
   * there is nothing to manage (Lifetime owners have no subscription). */
  if (route === "fax-machine-portal" && method === "POST") {
    if (!paid) return err("The Fax Machine shop isn't switched on yet.", 501);
    if (!(await take(env, "faxportal:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const row = await env.DB.prepare("select stripe_customer_id from fax_subscriptions where uid = ? order by updated_at desc limit 1").bind(me.id).first();
    if (!row || !row.stripe_customer_id) return err("No Fax Machine subscription on this account yet.");
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "billing_portal/sessions", { customer: row.stripe_customer_id, return_url: origin + "/fax-machine/" });
    return json({ url: s.url });
  }

  // already own it? (the buy page asks this so a returning buyer sees their
  // download instead of a second buy button). When the buyer owns it, the
  // delivery row hands back their license key + download link too — the
  // success page shows the key even if the email is slow. This route is
  // behind the sign-in gate and scoped to the buyer's own uid, so a key
  // is never shown to anyone but its buyer (or the owner). `ownsFull`
  // tells the page whether the FULL button should read "you own FULL"
  // or stay open as the $300 upgrade for a base owner.
  if (route === "mwtiklivebot" && method === "GET") {
    const ownedNow = admin || (await mwtiklivebotOwned(env, me.id));
    const ownsFullNow = admin || (await mwtiklivebotOwnedFull(env, me.id));
    const armoniaRow = await armoniaSubForUid(env, me.id);
    let delivery = null;
    if (ownedNow) delivery = await env.DB.prepare("select license_key, download_url, emailed, at from mwtiklivebot_deliveries where uid = ? order by at desc limit 1").bind(me.id).first();
    return json({ owned: ownedNow, ownsFull: ownsFullNow, cents: MW_TIKLIVEBOT.cents, regularCents: MW_TIKLIVEBOT.regularCents, fullCents: MW_TIKLIVEBOT.fullCents, key: delivery ? delivery.license_key : null, downloadUrl: (delivery && delivery.download_url) || env.MWTIKLIVEBOT_DOWNLOAD_URL || "", emailSent: delivery ? !!delivery.emailed : false, armoniaCents: ARMONIA_CENTS, armonia: ownsFullNow ? { active: true, status: "active", currentPeriodEnd: null, includedVia: "full" } : armoniaRow ? { active: armoniaRow.status === "active", status: armoniaRow.status, currentPeriodEnd: armoniaRow.current_period_end || null } : { active: false, status: "none", currentPeriodEnd: null } });
  }

  /* CJ products sold on the site itself (Stripe Checkout). Customer pays
   * through Meechie's Stripe (shipping address collected at checkout); on
   * payment the webhook auto-creates the CJ order and pays it from his CJ
   * balance, so CJ ships it direct to the buyer. */
  if (route === "cj-checkout" && method === "POST") {
    if (!paid) return err("The shop isn't switched on yet.", 501);
    if (!(await take(env, "cjbuy:" + me.id, 3600, 20))) return err("Too many tries. Wait a little.", 429);
    const b = await request.json().catch(() => ({}));
    const id = String(b.product || ""), P = CJ_PRODUCTS[id];
    if (!P) return err("That product isn't for sale here yet.");
    if (!P.vid) return err("That product isn't linked to CJ yet.", 501);
    // Don't take a customer's money until the CJ key is in the vault — otherwise
    // the paid order could never be placed with CJ. The key goes on the API Keys page.
    if (!(await getSecret(env, "CJ_API_KEY"))) return err("The shop isn't ready yet.", 501);
    // resume a checkout opened in the last 30 minutes instead of a second one
    const pend = await env.DB.prepare("select url from cj_checkouts where uid = ? and product = ? and at > ? order by at desc limit 1").bind(me.id, id, Date.now() - 30 * 60 * 1000).first();
    if (pend && pend.url) return json({ url: pend.url });
    const origin = new URL(request.url).origin;
    const s = await stripe(env, "checkout/sessions", {
      mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(P.cents),
      "line_items[0][price_data][product_data][name]": P.name + " — Meechie's World",
      "shipping_address_collection[allowed_countries][0]": "US",
      "metadata[uid]": me.id, "metadata[kind]": "cj", "metadata[product]": id,
      client_reference_id: me.id, success_url: origin + "/#shop", cancel_url: origin + "/#shop",
    });
    await env.DB.prepare("insert or ignore into cj_checkouts (session, uid, product, url, at) values (?,?,?,?,?)").bind(s.id, me.id, id, s.url, Date.now()).run();
    return json({ url: s.url });
  }


  if (route.startsWith("book/") && method === "GET") {
    const id = route.slice(5);
    if (!BOOKS[id]) return err("No such book.", 404);
    return json({ owned: admin || (await bookOwned(env, me.id, id)) });
  }

  if (route === "gift" && method === "POST") {
    if (!paid) return err("free_mode", 409);
    if (!(await take(env, "gift:" + me.id, 60, 150))) return err("Slow down a little.", 429);
    const b = await request.json().catch(() => ({}));
    const qty = Math.max(1, Math.min(99, Math.round(+b.qty || 1)));
    const to = String(b.to || ""), kind = String(b.kind || ""), cost = (Object.prototype.hasOwnProperty.call(GIFT_COINS, kind) ? GIFT_COINS[kind] : NaN) * qty;
    if (!GIFT_COINS[kind]) return err("Pick a gift.");
    if (!/^[0-9a-f-]{36}$/.test(to) || to === me.id) return err("You can't send a gift to that person.");
    if (!(await env.DB.prepare("select 1 from docs where path = ?").bind("members/" + to).first())) return err("That member doesn't exist.");
    const note = String(b.note || "").slice(0, 80), now = Date.now(), id = uuid();
    const earn = Math.floor(cost * MEMBER_SHARE);           // coins are cents of value
    // take the coins only if they have enough (one statement, so two taps can't spend the same coins twice)
    const spent = await env.DB.prepare("update wallets set coins = coins - ?, updated_at = ? where uid = ? and coins >= ?").bind(cost, now, me.id, cost).run();
    if (!spent.meta.changes) return err("not_enough_coins", 402);
    const gift = { from: me.id, to, kind, qty, note, coins: cost, paid: true, context: String(b.context || "").slice(0, 20), battle: String(b.battle || "").slice(0, 40), createdAt: now };
    const gp = "gifts/" + id, iso = new Date(now).toISOString();
    await env.DB.batch([
      env.DB.prepare("insert into wallets (uid, earned_cents, updated_at) values (?,?,?) on conflict(uid) do update set earned_cents = earned_cents + excluded.earned_cents, updated_at = excluded.updated_at").bind(to, earn, now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("gs:" + id, me.id, "gift_sent", -cost, 0, to, now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("gr:" + id, to, "gift_received", 0, earn, me.id, now),
      env.DB.prepare("insert into coin_tx (id, uid, kind, coins, cents, other, at) values (?,?,?,?,?,?,?)").bind("go:" + id, OWNER_ID, "gift_fee", 0, cost - earn, me.id, now),
      env.DB.prepare("insert into docs (path, coll, owner, data, created_at, updated_at) values (?,?,?,?,?,?)").bind(gp, "gifts", me.id, JSON.stringify(gift), iso, iso),
      change(env, "docs", gp, "gifts"),
    ]);
    const w = await wallet(env, me.id);
    return json({ ok: true, coins: w.coins, gift });
  }

  if (route === "cashout" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const methodName = String(b.method || "").slice(0, 20), handle = String(b.handle || "").trim().slice(0, 80);
    if (!["Cash App", "PayPal", "Zelle", "Venmo"].includes(methodName) || handle.length < 3) return err("Tell us where to send it (Cash App, PayPal, Zelle or Venmo).");
    if (/\b\d{3}-?\d{2}-?\d{4}\b|\b\d{12,19}\b/.test(handle)) return err("Never send your Social Security or card number. Just your $cashtag, PayPal email or Zelle phone/email.");
    const w = await wallet(env, me.id), avail = w.earned_cents - w.paid_cents - (await pending(env, me.id));
    if (avail < MIN_CASHOUT_CENTS) return err("You can cash out once you've earned $" + (MIN_CASHOUT_CENTS / 100).toFixed(0) + ".");
    const now = Date.now();
    // one statement re-checks the balance, so two taps at once can't ask for the same money twice
    const ask = await env.DB.prepare("insert into cashouts (uid, cents, method, handle, at) select ?,?,?,?,? where (select earned_cents - paid_cents from wallets where uid = ?) - (select coalesce(sum(cents),0) from cashouts where uid = ? and status = 'requested') >= ?").bind(me.id, avail, methodName, handle, now, me.id, me.id, avail).run();
    if (!ask.meta.changes) return err("That cash-out is already on its way.");
    // let Meechie know privately
    await env.DB.batch([
      env.DB.prepare("insert into dms (sender, recipient, body, created_at) values (?,?,?,?)").bind(me.id, OWNER_ID, `💸 Cash-out request: $${(avail / 100).toFixed(2)} by ${methodName} to ${handle}. Pay it, then mark it paid in Coins → Payouts.`, new Date(now).toISOString()),
      change(env, "dms", null, null, me.id, OWNER_ID),
    ]);
    return json({ ok: true, cents: avail });
  }

  /* ---------------- Meechie's Purse (the coin account IS the purse) ----------------
   * Owner-only doors onto lib/purse.js: the booth panel reads the whole
   * purse (balance, the 40% usable share, the append-only log, the
   * proposal queue), decides proposals, sets the usable percent and
   * flips the freeze switch. Meechie's own proposal path is the same
   * lib door his hands call server-side; this HTTP door is the owner's.
   * NOTHING here executes a payment — approvals are ledger commitments. */
  if (route === "purse" && method === "GET") {
    if (!admin) return err("owner_only", 403);
    return json(await purseView(env));
  }
  if (route === "purse/propose" && method === "POST") {
    if (!admin) return err("owner_only", 403);
    const b = await request.json().catch(() => ({}));
    const r = await createProposal(env, b, me.id);
    return r.ok ? json({ ok: true, proposal: r.proposal }) : err(r.error, 422);
  }
  if (route === "purse/decide" && method === "POST") {
    if (!admin) return err("owner_only", 403);
    const b = await request.json().catch(() => ({}));
    const r = await decideProposal(env, String(b.id || ""), String(b.decision || ""), me.id);
    return r.ok ? json(r) : err(r.error, r.code === "not_found" ? 404 : 422);
  }
  if (route === "purse/config" && method === "POST") {
    if (!admin) return err("owner_only", 403);
    const b = await request.json().catch(() => ({}));
    if (b.usablePct != null) { const r = await setUsablePct(env, b.usablePct, me.id); if (!r.ok) return err(r.error, 422); }
    if (b.frozen != null) await setFrozen(env, !!b.frozen, me.id);
    return json(await purseView(env));
  }

  // owner only: everything that's been bought and earned, and payouts to make
  if (route === "admin" && method === "GET") {
    if (!admin) return err("owner_only", 403);
    const reqs = (await env.DB.prepare("select c.id, c.uid, c.cents, c.method, c.handle, c.status, c.at, c.paid_at, json_extract(d.data, '$.handle') name from cashouts c left join docs d on d.path = 'members/' || c.uid order by c.status = 'requested' desc, c.at desc limit 100").all()).results || [];
    const sum = await env.DB.prepare("select coalesce(sum(case when kind='buy' then cents end),0) sold, coalesce(sum(case when kind='gift_fee' then cents end),0) yours, coalesce(sum(case when kind='gift_received' then cents end),0) members from coin_tx").first();
    return json({ paid, cashouts: reqs, soldCents: sum.sold, yourShareCents: sum.yours, memberShareCents: sum.members });
  }
  if (route === "admin/paid" && method === "POST") {
    if (!admin) return err("owner_only", 403);
    const b = await request.json().catch(() => ({})); const id = +b.id;
    const row = await env.DB.prepare("select * from cashouts where id = ? and status = 'requested'").bind(id).first(); if (!row) return err("Not found or already paid.", 404);
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("update cashouts set status = 'paid', paid_at = ? where id = ?").bind(now, id),
      env.DB.prepare("update wallets set paid_cents = paid_cents + ?, updated_at = ? where uid = ?").bind(row.cents, now, row.uid),
      env.DB.prepare("insert into dms (sender, recipient, body, created_at) values (?,?,?,?)").bind(OWNER_ID, row.uid, `✅ Your cash-out of $${(row.cents / 100).toFixed(2)} was sent by ${row.method}. Thanks for being part of Meechie's World!`, new Date(now).toISOString()),
      change(env, "dms", null, null, OWNER_ID, row.uid),
    ]);
    return json({ ok: true });
  }
  return err("Not found", 404);
}
