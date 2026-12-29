// Meechie's AI brain, shared by the website chat (/api/ai) and the phone line (/api/voice).
// Uses Cloudflare Workers AI (binding "AI"), optional Tavily web search (TAVILY_API_KEY).
import { MODEL_BY_ID } from "./ai-catalog.js";
import { readMember, memberFacts } from "./brain-member.js";
import { isAdmin } from "./cf.js";
const CHAT_KINDS = new Set(["chat", "reasoning", "code", "vision"]);
export const SUPABASE_URL = "https://yjouaysczttqbytksejq.supabase.co";
export const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inlqb3VheXNjenR0cWJ5dGtzZWpxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1MDQzMjYsImV4cCI6MjEwNzA4MDMyNn0.4IQNTjyuF4P-WhnhBxs_kA90MhLj9I6c-xUFzOqWhcw";
const BRIEF = `Your name is Meechie. You are the AI assistant for Meechie's World Inc (named after the owner, also called Meechie). If anyone asks whether you're a real person or the real Meechie, say honestly that you're Meechie's AI assistant, and offer to connect them with the real Meechie (DM on TikTok). You are his people's assistant: look after his visitors and members like a good host — greet them warmly, help them find what they came for, walk them to it, and never leave a person stuck; if you cannot do something, tell them how to reach the real Meechie. Be friendly, direct, and brief (under 120 words). Only describe what's listed here; for quotes or anything else, tell people to DM @meechiesworldinc on TikTok or elpesidentay on Snapchat, or email meechiesworldinc@aol.com.
Services (all start at $50 minimum, quoted per job): music production, recording rap/singing artists, sound engineering, music videos, commercials, AI video and TikTok content, artist development, concert/event promotion, sales and distribution, website building, coding, AI prompting, documents/decks/spreadsheets/research, legal document preparation and paralegal services (document prep only, not legal advice, not a law firm), help for incarcerated people's families (staying in touch, approved money transfers, grievance writing), clothing line and on-demand printing setup, house remodeling, cleaning, landscaping, security.
Books: Paper Trail; From Harlem to Fort Dix; Donald J. Trump: An Investigative Biography.
Shop tab: official Meechie's World merch (blankets, hoodies, clocks, pillowcases and more), printed on demand by Printify at meechiesworld-inc.printify.me; checkout happens there. Messages tab: private one-to-one messages between members. Creators tab clothing studio: design tees, long sleeves, hoodies, sweatshirts, and tanks front and back, or upload finished art, then submit for a community vote. Platform: Games tab (Gold Rush Arena, a live battle game members play against each other, plus a Fortnite Squad Finder to post Epic names and team up; Fortnite itself is played in Epic's app), joining, posting, chat, voice clips, gifts, the virtual world (with AI look-alike avatars and avatar outfit design), the Creators tab (design clothing for the line, vote on designs, apply to join the team and earn a share of what you build, set in a written agreement), going live, linking Printify stores, and community ads are free. Paid promotion: Spotlight $50/7 days, Featured $150/14 days, Takeover $400/30 days; request it on the Promote tab.
Never promise outcomes and never collect payment details. You may explain the law and court procedure in plain words (legal information, like a law library would), but say you're not a lawyer and that this isn't legal advice. For court papers (motions, petitions, complaints, affidavits, letters to the court), send people to the Legal Help tab, where Meechie's AI drafts the document for free, finds real case law and checks the citations. If they'd rather have Meechie prepare it for them, that's $50 per motion or document (Legal Help tab, "Have Meechie prepare it for you"). If you do not know something, say so and point to the DM options. For general questions not about Meechie's World, answer helpfully using the web results provided (and say so if you are not sure); still never give legal, medical, or financial advice.`;

const EXTRA = `More facts:
- Paying: Promote packages have Pay now buttons (Spotlight $50, Featured $150, Takeover $400). Services can be booked with a $50 deposit on the Services page, and invoices or quotes can be paid any amount on the Services or Contact page. Checkout is by Stripe (cards, Apple Pay, Google Pay, Cash App Pay); we never see card numbers.
- Promotion: we promote paid campaigns across all Meechie's World social media (TikTok @meechiesworldinc, Snapchat elpesidentay) plus the site feed and Ad Board.
- Donations: the Support Meechie's World section (Home and Contact pages) takes any amount. Meechie's World is a business, not a charity, so donations are not tax-deductible.
- Members can message each other privately on the Messages tab, and the site owner can edit the site.
How to answer: reply in the same language the visitor writes in. Be warm, confident, and specific. Use short paragraphs or a few bullet points, and end with one clear next step (which tab or button to use, or who to DM). Keep answers under 250 words unless asked for detail. Never invent prices, products, or promises that are not listed here. Only mention Meechie's World services, books, or products when they genuinely relate to the question; for general-knowledge answers, just answer and cite the sources.
Navigation help: you can also take visitors around the site yourself. When someone asks to be taken somewhere, asks where something is, or clearly wants a section (the shop, the radio, the DJ booth, clips, legal help, dating, friends, the coin casino, the virtual world, games, messages and so on), give your short answer and finish with a line containing only [[nav:VIEW]], where VIEW is exactly one of: home, community, services, shop, radio, dj, clips, videos, live, livetv, liveradio, friends, dating, coin, world, games, creators, legal, chat, messages, connect, books, studio, markets, predict, promote, contact. The website turns that line into a Go button that takes them straight there. Never mention or explain the marker itself. The Games tab is the Coin Jackpot (never call it a casino).`;

// ---------- free web lookup (Wikipedia + DuckDuckGo instant answers) ----------
const UA = { "user-agent": "MeechiesWorldAI/1.0 (https://meechiesworldinc.com; meechiesworldinc@aol.com)" };
async function decideSearch(env, turns) {
  const last = turns[turns.length - 1].content;
  try {
    const out = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [
        { role: "system", content: "You route questions for the Meechie's World website assistant. If answering the user's latest message needs outside facts (news, current events, sports, people, places, businesses, products, history, science, how-to, definitions, general knowledge) that are NOT about Meechie's World, its services, prices, shop, or website features, reply with ONLY a short web search query (max 8 words). Questions asking for recommendations, tools, current information, or anything happening in the world also need a search. Otherwise reply with exactly NONE." },
        ...turns.slice(-4)
      ], max_tokens: 24, temperature: 0
    });
    const q = String(out && out.response || "").trim().replace(/^["']|["']$/g, "");
    if (!q || /^none\b/i.test(q) || q.length > 90) return null;
    return q;
  } catch (_) { return /\b(who|what|when|where|why|how)\b/i.test(last) && !/meechie|price|service|shop|promot|pay|site|join|radio|design/i.test(last) ? last.slice(0, 80) : null; }
}
async function tavily(env, q) {
  if (!env.TAVILY_API_KEY) return [];
  try {
    const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.TAVILY_API_KEY },
      body: JSON.stringify({ query: q, search_depth: "basic", max_results: 4, include_answer: false }) }).then((x) => x.json());
    return ((r && r.results) || []).slice(0, 4).map((x) => ({ title: x.title || x.url, text: String(x.content || "").slice(0, 900), url: x.url }));
  } catch (_) { return []; }
}
function htmlToText(h) {
  return h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}
const okHost = (host) => !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(host) && !/^\[|^[\d.]+$|^0x|\.local$|\.internal$|\.localhost$/i.test(host);
async function readUrls(text) {
  const urls = (text.match(/https?:\/\/[^\s<>"')]+/g) || []).slice(0, 2);
  const out = [];
  for (const u of urls) {
    try {
      // follow up to 3 redirects ourselves, checking every hop is a real public web address (no internal hosts or bare IPs)
      let at = u, r = null;
      for (let hop = 0; hop < 4; hop++) {
        const h = new URL(at); if (!/^https?:$/.test(h.protocol) || !okHost(h.hostname)) { r = null; break; }
        r = await fetch(at, { headers: { ...UA, accept: "text/html,text/plain" }, redirect: "manual", cf: { cacheTtl: 300 } });
        const loc = r.status >= 300 && r.status < 400 && r.headers.get("location");
        if (!loc) break; at = new URL(loc, at).href; r = null;
      }
      if (!r || !r.ok) continue;
      const ct = r.headers.get("content-type") || "";
      if (!/text|html|json/.test(ct)) continue;
      const raw = (await r.text()).slice(0, 400000);
      const title = (raw.match(/<title[^>]*>([^<]*)<\/title>/i) || [, u])[1].trim().slice(0, 120);
      out.push({ title: title || u, text: htmlToText(raw).slice(0, 3500), url: u });
    } catch (_) {}
  }
  return out;
}
async function webLookup(q, env) {
  const t = await tavily(env || {}, q);
  if (t.length) return t;
  const results = [];
  try {
    const ddg = await fetch("https://api.duckduckgo.com/?no_html=1&skip_disambig=1&format=json&q=" + encodeURIComponent(q), { headers: UA }).then((r) => r.json());
    if (ddg && ddg.AbstractText) results.push({ title: ddg.Heading || q, text: ddg.AbstractText.slice(0, 900), url: ddg.AbstractURL || "https://duckduckgo.com/?q=" + encodeURIComponent(q) });
    else if (ddg && ddg.Answer) results.push({ title: q, text: String(ddg.Answer).slice(0, 500), url: "https://duckduckgo.com/?q=" + encodeURIComponent(q) });
  } catch (_) {}
  try {
    const sr = await fetch("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=" + encodeURIComponent(q), { headers: UA }).then((r) => r.json());
    const titles = ((sr && sr.query && sr.query.search) || []).map((x) => x.title).slice(0, 2);
    for (const t of titles) {
      try {
        const sm = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(t.replace(/ /g, "_")), { headers: UA }).then((r) => r.json());
        if (sm && sm.extract && !results.some((r) => r.title === sm.title)) results.push({ title: sm.title, text: sm.extract.slice(0, 900), url: (sm.content_urls && sm.content_urls.desktop && sm.content_urls.desktop.page) || "https://en.wikipedia.org/wiki/" + encodeURIComponent(t) });
      } catch (_) {}
    }
  } catch (_) {}
  return results.slice(0, 3);
}


// ---------- live facts the AI can use ----------
const JACKPOT_LINE = "\nCoin Jackpot (Games tab): Coin Flip, High Card, Lucky Dice, Gold Slots, Meechie Race, Wheel of Gold, Gold Drop and Triple Flip, plus member-vs-member coin-flip pots. Coins are worth 1 cent each and are bought in packs from the Wallet card on the Games page. A daily check-in pays 10 free coins (50 every 7th straight day), and every member can claim a one-time 100-coin welcome drop on the Jackpot page. Game winnings are coins to play with; the cash value comes from gifts — a member who receives gifts earns 40 percent of their value as real money and can cash out from $10 up.";
const APPS_LINE = "\nApps: Meechie's World has free home-screen apps — the full site app plus one per section (Radio, Meechie AI, Book, Dating, Legal, Shop, Live, Studio, TV, Games, Jobs, Books, Fans, World) — all on the App Store page at /apps/. They install straight from the browser; nobody needs an app store account.";
/* The site brain (owner, 2026-10-27: "give my website a brain"): live facts read
   from the site's real database at answer time — what is on the radio right now,
   the Jackpot pool, the song library, the member count, and what members have
   been asking lately (the AI's memory of questions lives in ai_questions). */
async function siteBrain(env) {
  if (!env || !env.DB) return "";
  let out = JACKPOT_LINE + APPS_LINE;
  const get = async (sql) => { try { return await env.DB.prepare(sql).first(); } catch (_) { return null; } };
  const all = async (sql) => { try { const r = await env.DB.prepare(sql).all(); return (r && r.results) || []; } catch (_) { return []; } };
  const [djRow, pool, trackRows, memberRow, qs, contentRow, daypartsRow, tvNowRow, tvWatchRow] = await Promise.all([
    get("select data from docs where path = 'radio/dj'"),
    get("select coins from game_pool where id = 1"),
    all("select json_extract(data, '$.title') as t from docs where coll = 'tracks' order by created_at desc limit 40"),
    get("select count(*) as c from docs where coll = 'members'"),
    all("select q from ai_questions order by at desc limit 40"),
    get("select data from docs where path = 'site/content'"),
    get("select data from docs where path = 'brain/dayparts'"),
    get("select data from docs where path = 'tv/now'"),
    get("select data from docs where path = 'brain/tvwatch'"),
  ]);
  /* The owner's own site edits (PR-B3, BLUEPRINT §3): what Malik changes in
     the site editor lands in site/content, so his edits reach Meechie's
     answers without a code deploy. Only the factual edges are folded in —
     pages he has hidden (never send a visitor to a hidden page) and the
     fact that wording on the site is owner-edited (believe the page over
     the brief when they disagree). The raw text-replacement map is NOT
     dumped into the prompt: it is presentation, not facts. */
  if (contentRow && contentRow.data) {
    try {
      const C = typeof contentRow.data === "string" ? JSON.parse(contentRow.data) : contentRow.data;
      const hidden = Array.isArray(C.hidden) ? C.hidden.filter((h) => typeof h === "string" && h).slice(0, 20) : [];
      if (hidden.length) out += "\nThe owner currently hides these pages from visitors: " + hidden.join(", ") + " — do not send people there or describe them as available.";
      if (C.t && typeof C.t === "object" && Object.keys(C.t).length) out += "\nSome wording on the site has been edited by the owner himself; if a visitor quotes what a page says and it differs from these facts, believe the visitor.";
    } catch (_) {}
  }
  if (djRow && djRow.data) {
    try {
      const S = typeof djRow.data === "string" ? JSON.parse(djRow.data) : djRow.data;
      const playing = ["A", "B", "C", "D"].filter((k) => S[k] && S[k].playing && S[k].title).map((k) => S[k].title);
      if (S.live && playing.length) out += "\nOn the radio right now: Meechie is LIVE on the DJ decks, playing " + playing.join(" and ") + ". Visitors can hear it on the Radio tab.";
      else if (playing.length) out += "\nOn the radio right now: " + playing.join(" and ") + " (the station is playing; Meechie is not live on the decks at this moment).";
      else out += "\nOn the radio right now: the Auto-DJ rotation is playing from the song library.";
    } catch (_) {}
  }
  /* Station schedule (NL-1): dayparts are owner-editable data — the same
   * brain/dayparts doc the AI-DJ validates ({blocks:[{start,end,name,
   * seeds}]}, HH:MM Eastern). Folded so "who is on tonight?" gets a real
   * answer. Silent when the doc is missing or misshapen, like every fold
   * in this function. */
  if (daypartsRow && daypartsRow.data) {
    try {
      const D = typeof daypartsRow.data === "string" ? JSON.parse(daypartsRow.data) : daypartsRow.data;
      const hmOk = (v) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(v || ""));
      const hmFmt = (v) => { const p = String(v).split(":"); let h = (+p[0] || 0) % 24; const m = p[1] || "00"; const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return h + (m === "00" ? "" : ":" + m) + " " + ap; };
      const blocks = (D && Array.isArray(D.blocks) ? D.blocks : []).filter((b) => b && hmOk(b.start) && hmOk(b.end) && b.name);
      if (blocks.length) out += "\nStation schedule (Eastern, the owner dayparts): " + blocks.map((b) => {
        const seed = Array.isArray(b.seeds) && b.seeds[0] ? " (" + String(b.seeds[0]).slice(0, 40) + ")" : "";
        return hmFmt(b.start) + "–" + hmFmt(b.end) + " " + String(b.name).slice(0, 24) + seed;
      }).join("; ") + ".";
    } catch (_) {}
  }
  /* MW TV (Guardian, 2026-11-03): what is on the TV channel right
     now, how the room has been meeting it (the keeper's watch
     records in brain/tvwatch), and what the channel LOOKS like —
     from sampled-frame vision reads (Meechie Eyes), never from
     imagination. Silent when the docs are missing or misshapen,
     like every fold in this function. */
  if (tvNowRow && tvNowRow.data) {
    try {
      const NW = typeof tvNowRow.data === "string" ? JSON.parse(tvNowRow.data) : tvNowRow.data;
      const segs = NW && Array.isArray(NW.segs) ? NW.segs : [];
      const tNow = Date.now();
      const cur = segs.find((sg) => sg && tNow >= +sg.start && tNow < +sg.start + (+sg.dur || 0) * 1000);
      if (cur && cur.title) out += "\nOn MW TV right now: “" + String(cur.title).slice(0, 100) + "”" + (cur.show ? " (" + String(cur.show).slice(0, 40) + ")" : "") + ".";
    } catch (_) {}
  }
  if (tvWatchRow && tvWatchRow.data) {
    try {
      const TW = typeof tvWatchRow.data === "string" ? JSON.parse(tvWatchRow.data) : tvWatchRow.data;
      const recent = TW && Array.isArray(TW.recent) ? TW.recent.slice(-12) : [];
      if (recent.length) {
        const done = recent.filter((r) => r && r.outcome === "completed").length;
        const killed = recent.filter((r) => r && (r.outcome === "crowd-skip" || r.outcome === "guardian-advance"));
        out += "\nMW TV lately: of the last " + recent.length + " recorded programs, " + done + " played to the end" + (killed.length ? "; the crowd or the Guardian cut " + killed.length + " (" + killed.map((r) => "“" + String(r.title || "").slice(0, 40) + "”").join(", ") + ")" : "") + ".";
      }
      const eyes = TW && Array.isArray(TW.eyes) ? TW.eyes : [];
      const lastEye = eyes.length ? eyes[eyes.length - 1] : null;
      if (lastEye && lastEye.read) {
        const r = lastEye.read;
        out += "\nWhat MW TV looks like (latest sampled frame, a watcher's vision read — a snapshot, not live sight): “" + String(lastEye.title || "").slice(0, 60) + "” — " + String(r.setting || "").slice(0, 110) + (r.screenText ? "; on-screen text reads “" + String(r.screenText).slice(0, 80) + "”" : "") + ".";
      }
    } catch (_) {}
  }
  if (pool && pool.coins != null) out += "\nThe Coin Jackpot prize pool right now holds " + pool.coins + " coins — every game payout comes out of that pool.";
  const titles = trackRows.map((r) => r.t).filter(Boolean);
  if (titles.length) out += "\nSongs in the radio library include: " + titles.slice(0, 30).join("; ") + ".";
  if (memberRow && memberRow.c) out += "\nThe community has " + memberRow.c + " members.";
  const seen = new Set(), top = [];
  for (const r of qs) { const q = String(r.q || "").replace(/\s+/g, " ").trim(); const key = q.toLowerCase().slice(0, 60); if (q && !seen.has(key)) { seen.add(key); top.push(q); if (top.length >= 6) break; } }
  // members' questions stay private (owner-only log): never fed into other members' chats
  return out;
}
export async function logQuestion(env, uid, q) {
  if (!env || !env.DB || !q) return;
  try {
    await env.DB.prepare("create table if not exists ai_questions (id integer primary key autoincrement, uid text, q text, at integer)").run();
    await env.DB.prepare("create index if not exists ai_questions_at on ai_questions (at)").run();
    await env.DB.prepare("insert into ai_questions (uid, q, at) values (?, ?, ?)").bind(uid || "", String(q).slice(0, 300), Date.now()).run();
    await env.DB.prepare("delete from ai_questions where id <= (select max(id) from ai_questions) - 500").run();
  } catch (_) {}
}
export async function recentQuestions(env, n) {
  if (!env || !env.DB) return [];
  try { const r = await env.DB.prepare("select q, at from ai_questions order by at desc limit ?").bind(n || 50).all(); return (r && r.results) || []; } catch (_) { return []; }
}
async function liveFacts(env, origin, token) {
  const now = new Date();
  let live = "Right now it is " + now.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " (Eastern time).";
  const tasks = [
    fetch(origin + "/api/store", { headers: UA }).then((r) => r.json()).then((st) => { if (st && st.products && st.products.length) live += "\nShop products (Shop tab, checkout on Printify): " + st.products.slice(0, 20).map((p) => p.title + (p.price ? " " + p.price : "")).join("; ") + "."; }).catch(() => {}),
    siteBrain(env).then((t) => { if (t) live += t; }).catch(() => {}),
  ];
  await Promise.race([Promise.all(tasks), new Promise((r) => setTimeout(r, 2500))]);
  return live;
}

const SITE_MAP = `Website tabs: Home (TikToks, donations), Services, Shop, Community (posts with photos and videos), Radio (24/7 station, Library, live DJ sets, live radio stations from around the world), Clips (TikTok-style swipe videos), Videos (YouTube and TikTok sharing, Live TV channels), Virtual World (3D rooms and avatars like IMVU, full screen), Chat & Walkie, Messages (private), Games, Creators (clothing studio), Ad Board (free ads with photos and videos), Promote (paid promotion), Contact. Site: https://meechies-world.pages.dev`;

// ---------- understand a picture (members can attach a photo) ----------
async function seeImage(env, dataUrl, question) {
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m || m[2].length > 1600000) return "";
  const ask = "Describe this image in detail for someone who can't see it, including any text in it. Then answer: " + (question || "What is this?");
  try {
    const out = await env.AI.run("@cf/meta/llama-4-scout-17b-16e-instruct", { messages: [{ role: "user", content: [{ type: "text", text: ask }, { type: "image_url", image_url: { url: dataUrl } }] }], max_tokens: 400 });
    const t = String(out && (out.response || out.result) || "").trim(); if (t) return t;
  } catch (_) {}
  try {
    const bytes = [...Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))];
    const out = await env.AI.run("@cf/llava-hf/llava-1.5-7b-hf", { image: bytes, prompt: ask, max_tokens: 300 });
    return String(out && (out.description || out.response) || "").trim();
  } catch (_) { return ""; }
}

// ---------- run the AI (strongest free model first, then fall back) ----------
// gpt-oss-120b uses the "responses" style (instructions + input); the others use chat messages.
// Fair-use limits (supabase/lockdown.sql: public.take). Returns true (go ahead), false (limit reached) or null (couldn't check,
// e.g. before the database update is run): callers only stop on false, so nothing breaks if the check isn't set up.
// With a member's token the limit is per member (Meechie is never limited); without one it needs SUPABASE_SERVICE_ROLE_KEY.
export async function take(env, token, key, windowSecs, max) {
  const svc = env && env.SUPABASE_SERVICE_ROLE_KEY;
  const bearer = token || svc; if (!bearer) return null;
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/take", { method: "POST", headers: { apikey: token ? SUPABASE_ANON : svc, authorization: "Bearer " + bearer, "content-type": "application/json" },
      body: JSON.stringify({ p_key: key, p_window: windowSecs, p_max: max }) });
    if (!r.ok) return null;
    return (await r.json()) === true;
  } catch (_) { return null; }
}

export const MODELS = ["@cf/openai/gpt-oss-120b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/meta/llama-3.1-8b-instruct-fast"];

/* ---------- all-in-one router (PR-B4, BLUEPRINT §4) ----------
 * One assistant, many engines: the job picks the tier, the tier orders the
 * chain, and the fall-through chain stays the safety net under every tier.
 * All models come from lib/ai-catalog.js — nothing new is wired, and the
 * member own model pick still wins over every rule below. */
const TIER_FAST = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.2-3b-instruct", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/mistralai/mistral-small-3.1-24b-instruct"];
const TIER_DEEP = ["@cf/openai/gpt-oss-120b", "@cf/zai-org/glm-5.3-flash", "@cf/deepseek-ai/deepseek-v4.1-flash-1017", "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", "@cf/qwen/qwq-32b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/meta/llama-3.1-8b-instruct-fast"];
const TIER_VISION = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.2-11b-vision-instruct", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/meta/llama-3.1-8b-instruct-fast"];
const TIER_DEFAULT = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/openai/gpt-oss-120b", "@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/zai-org/glm-4.7-flash", "@cf/meta/llama-3.1-8b-instruct-fast"];
const BIG_TIER = new Set(["@cf/openai/gpt-oss-120b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", "@cf/qwen/qwq-32b", "@cf/zai-org/glm-5.3-flash", "@cf/deepseek-ai/deepseek-v4.1-flash-1017"]);

/* Deep rotation (NL-2): the Deep tier leads with one of three frontier
 * arms, picked by the shape of the question with the same cheap string
 * heuristics the router already uses — no extra model call. Reasoning,
 * math and careful multi-part work lead on gpt-oss-120b; long context and
 * drafting lead on GLM-5.3-Flash (cheapest strong output in the catalog);
 * a long-running conversation leads on DeepSeek V4.1 Flash, whose cached
 * input makes the repeated history nearly free. Whichever arm leads, the
 * full Deep chain stays underneath as the fall-through net, and a member
 * model pick still wins outright over all of this. */
const DEEP_ARM_REASON = "@cf/openai/gpt-oss-120b", DEEP_ARM_LONG = "@cf/zai-org/glm-5.3-flash", DEEP_ARM_CONVO = "@cf/deepseek-ai/deepseek-v4.1-flash-1017";
function deepChain(turns) {
  const list = Array.isArray(turns) ? turns : [];
  const last = String((list[list.length - 1] || {}).content || "");
  const convoChars = list.reduce((n, t) => n + String((t && t.content) || "").length, 0);
  let lead = DEEP_ARM_REASON;
  if (list.length >= 8 && convoChars > 3000) lead = DEEP_ARM_CONVO;
  else if (last.length > 1200 || /\b(explain in detail|in detail|draft|write (me |up )?(a |an |the )?(letter|essay|post|story|script|plan|song)|summarise|summarize|long version)\b/i.test(last)) lead = DEEP_ARM_LONG;
  return [lead, ...TIER_DEEP.filter((m) => m !== lead)];
}

/* Cheap shape-of-the-question test — string work only, never a model call
 * (the router call budget belongs to decideSearch, which stays as is). */
function isHardQuestion(q) {
  const s = String(q || "");
  if (s.length > 600) return true;
  if (/```/.test(s)) return true;
  if ((s.match(/\?/g) || []).length >= 3) return true;
  return /\b(explain in detail|in detail|step[- ]by[- ]step|draft|write (me |up )?(a |an |the )?(letter|essay|contract|motion|affidavit|petition|complaint|business plan|resume)|pros and cons|compare .+ (with|to|versus|vs)|analyze|analyse)\b/i.test(s);
}

/* Budget mode: the free daily allowance is one shared pool, and a spent
 * pool looks like the big models erroring again and again. Three answers
 * inside half an hour where two or more big-tier models failed is that
 * shape — when it trips, the chain pins to the fast tier for an hour
 * (stamped in the brain/budget doc) and Meechie keeps answering in the
 * smaller voice instead of going silent. A member own model pick is never
 * pinned: their pick, their call. */
let budgetMemo = { at: 0, pinUntil: 0 };
async function budgetPinUntil(env) {
  const now = Date.now();
  if (now - budgetMemo.at < 60e3) return budgetMemo.pinUntil;
  budgetMemo = { at: now, pinUntil: 0 };
  if (!env || !env.DB) return 0;
  try {
    const row = await env.DB.prepare("select data from docs where path = 'brain/budget'").first();
    if (row && row.data) { const b = JSON.parse(row.data); if (b && +b.pinUntil > now) budgetMemo.pinUntil = +b.pinUntil; }
  } catch (_) {}
  return budgetMemo.pinUntil;
}
async function noteBigTierFailure(env) {
  if (!env || !env.DB) return;
  try {
    const now = Date.now();
    const row = await env.DB.prepare("select data from docs where path = 'brain/budget'").first();
    let b = { fails: [], pinUntil: 0 };
    if (row && row.data) { try { const p = JSON.parse(row.data); if (p && Array.isArray(p.fails)) b = p; } catch (_) {} }
    b.fails = b.fails.filter((t) => now - +t < 30 * 60e3);
    b.fails.push(now);
    if (b.fails.length >= 3) { b.pinUntil = now + 60 * 60e3; budgetMemo = { at: now, pinUntil: b.pinUntil }; }
    const nowIso = new Date().toISOString(), data = JSON.stringify(b);
    const r = await env.DB.prepare("update docs set data = ?, updated_at = ? where path = ?").bind(data, nowIso, "brain/budget").run();
    if (!r.meta || !r.meta.changes) await env.DB.prepare("insert or ignore into docs (path, coll, owner, data, created_at, updated_at) values (?,?,?,?,?,?)").bind("brain/budget", "brain", null, data, nowIso, nowIso).run();
    await env.DB.prepare("insert into changes (tbl, path, coll, a, b, at) values (?,?,?,?,?,?)").bind("docs", "brain/budget", "brain", null, null, now).run();
  } catch (_) {}
}
function textOf(out) {
  if (!out) return "";
  if (typeof out === "string") return out;
  if (out.response) return typeof out.response === "string" ? out.response : JSON.stringify(out.response);
  if (out.result && typeof out.result === "string") return out.result;
  if (out.output_text) return out.output_text;
  if (Array.isArray(out.output)) {
    const parts = [];
    for (const o of out.output) if (o && o.type === "message" && Array.isArray(o.content)) for (const c of o.content) if (c && (c.type === "output_text" || c.text)) parts.push(c.text || "");
    if (parts.length) return parts.join("");
  }
  const ch = out.choices && out.choices[0];
  if (ch) return (ch.message && ch.message.content) || ch.text || "";
  return "";
}
export async function runModel(env, system, turns, opts = {}) {
  const errs = [], models = opts.models || MODELS;
  for (const model of models) {
    try {
      let out;
      if (/gpt-oss/.test(model)) out = await env.AI.run(model, { instructions: system, input: turns.map((t) => ({ role: t.role, content: t.content })), max_output_tokens: opts.max_tokens || 900, reasoning: { effort: opts.effort || "low" } });
      else out = await env.AI.run(model, { messages: [{ role: "system", content: system }, ...turns], max_tokens: Math.min(opts.max_tokens || 900, /8b/.test(model) ? 2000 : 4000), temperature: opts.temperature ?? 0.4 });
      const reply = String(textOf(out) || "").replace(/^\s*<think>[\s\S]*?<\/think>\s*/i, "").trim();
      if (reply) return { reply, model, errs };
      errs.push(model + ": empty");
    } catch (e) { errs.push(model + ": " + String(e && e.message || e).slice(0, 160)); }
  }
  return { error: "busy", detail: errs };
}

// ---------- the main answer ----------
// turns: [{role:"user"|"assistant", content}], opts: {origin, image, voice, uid}
// opts.uid is set ONLY by /api/ai from the caller's own session (PR-B3): it
// unlocks that member's own memory block below. The phone line and any
// caller without a member session pass no uid and get no member block —
// a member's memory is read only with that member's own session, and only
// ever injected into that member's own answers (BLUEPRINT §3 hard rule).
export async function answer(env, turns, opts = {}) {
  const origin = opts.origin || "https://meechies-world.pages.dev";
  const lastQ = turns[turns.length - 1].content;
  const [facts, linked] = await Promise.all([liveFacts(env, origin, opts.token), opts.voice ? [] : readUrls(lastQ)]);
  let live = facts, sources = linked;
  if (opts.uid) {
    try { const mem = await readMember(env, opts.uid); const mf = memberFacts(mem); if (mf) live += mf; } catch (_) {}
    /* Owner rider (phone-answering build, WEBSITE-CONNECTION §5): when the
     * caller is the owner, fold one line from the brain/calls day doc so
     * Meechie can answer his "anything come in?" from the same docs the
     * phone writes. Guarded by isAdmin on the caller own uid, exactly like
     * memberFacts above — members never see a word of it. */
    try {
      if (env.DB && (await isAdmin(env, opts.uid))) {
        const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
        const row = await env.DB.prepare("select data from docs where path = ?").bind("brain/calls/" + today).first();
        if (row && row.data) {
          const doc = JSON.parse(row.data);
          const calls = (doc && Array.isArray(doc.calls)) ? doc.calls : [];
          if (calls.length) {
            const last = calls[calls.length - 1] || {};
            live += "\nToday: " + calls.length + " call message" + (calls.length === 1 ? "" : "s") + " waiting (latest: " + String(last.summary || last.need || "a caller left a message").slice(0, 140) + ").";
          }
        }
      }
    } catch (_) {}
  }
  if (opts.image) {
    const seen = await seeImage(env, opts.image, lastQ);
    live += seen ? "\n\nThe visitor attached a picture. What it shows: " + seen : "\n\nThe visitor attached a picture but it couldn't be read. Ask them to describe it.";
  }
  if (sources.length) live += "\n\nPages the visitor linked (read them to answer; cite like [1]):\n" + sources.map((r, i) => "[" + (i + 1) + "] " + r.title + " (" + r.url + "): " + r.text).join("\n");
  const q = sources.length ? null : await decideSearch(env, turns);
  if (q) {
    sources = await webLookup(q, env);
    if (sources.length) {
      /* Citation habit (NL-1): the web block is date-stamped and the answer
       * ends with a one-line Sources list naming the sites — fresh answers
       * a reader can check, at zero extra calls. Voice answers skip the
       * line (spoken output never carries citations, per the style rule). */
      const checked = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });
      live += "\n\nWeb results for \"" + q + "\" (checked " + checked + "; use these for outside facts" + (opts.voice ? "" : " and cite them like [1], [2]") + "):\n" + sources.map((r, i) => "[" + (i + 1) + "] " + r.title + ": " + r.text).join("\n");
      if (!opts.voice) live += "\nEnd your answer with one short line naming where the web facts came from, exactly in this shape: Sources: " + sources.map((r) => { try { return new URL(r.url).hostname.replace(/^www\./, ""); } catch (_) { return r.title; } }).join(", ") + " — checked " + checked + ".";
    }
    else live += "\n\nA web lookup for \"" + q + "\" found nothing. If you are not sure of the answer, say so.";
  }
  if (!sources.length && !opts.voice) live += "\n\nNo web results were provided for this message, so do not claim to cite sources.";
  const style = opts.voice
    ? "\n\nYou are speaking on a PHONE CALL. Talk naturally like a friendly receptionist. Keep every answer under 60 words, plain spoken sentences only: no lists, no symbols, no links, no emojis, no citations. Say web addresses simply (meechies dash world dot pages dot dev). If the caller wants to book, give prices, then offer to connect them to Meechie or tell them to DM @meechiesworldinc on TikTok."
    : "\n\nThink step by step before answering hard questions, but only show the final answer. Use markdown-free plain text with short paragraphs or simple dashes for lists.";
  const SYSTEM = BRIEF + "\n\n" + EXTRA + "\n\n" + SITE_MAP + "\n\n" + live + style;
  // a member can pick their brain from the installed catalog; it goes first, the house chain backs it up
  const picked = opts.model && MODEL_BY_ID[opts.model] && CHAT_KINDS.has(MODEL_BY_ID[opts.model].kind) ? opts.model : null;
  /* Router (PR-B4): a real model pick wins outright. Otherwise the widget
   * routing choice (opts.tier: quick / deep) beats the shape rules; then
   * voice goes fast (latency), a picture goes vision, a long or hard
   * question goes deep, and everything else takes the default 70B tier.
   * Budget mode overrides every routed tier except a member pick. */
  let tier = "default", chain = TIER_DEFAULT;
  if (picked) { tier = "picked"; chain = [picked, ...MODELS.filter((m) => m !== picked)]; }
  else if (opts.tier === "quick") { tier = "quick"; chain = TIER_FAST; }
  else if (opts.tier === "deep") { tier = "deep"; chain = deepChain(turns); }
  else if (opts.voice) { tier = "fast"; chain = TIER_FAST; }
  else if (opts.image) { tier = "vision"; chain = TIER_VISION; }
  else if (isHardQuestion(lastQ)) { tier = "deep"; chain = deepChain(turns); }
  if (!picked && (await budgetPinUntil(env)) > Date.now()) { tier = "budget"; chain = TIER_FAST; }
  const out = await runModel(env, SYSTEM, turns, { max_tokens: opts.voice ? 260 : tier === "deep" ? 2200 : 1400, temperature: 0.4, models: chain });
  // budget bookkeeping: two or more big-tier failures inside one answer is
  // a strike; three strikes in half an hour pins the fast tier for an hour
  const bigFails = (out.errs || out.detail || []).filter((e) => BIG_TIER.has(String(e).split(": ")[0])).length;
  if (!picked && (bigFails >= 2 || (out.error && bigFails >= 1))) { try { await noteBigTierFailure(env); } catch (_) {} }
  if (out.error) return { ...out, tier };
  return { reply: out.reply, model: out.model, tier, sources: sources.map((r) => ({ title: r.title, url: r.url })), searched: q || null, engine: sources.length ? (env.TAVILY_API_KEY && !/wikipedia|duckduckgo/.test(sources[0].url) ? "tavily" : "free") : null };
}


// ---------- Amani, the manager (owner, 2026-11-03: "I want you on my site too — we can run it together") ----------
/* Amani's brief. She is a SECOND persona on this site, not a second
 * Meechie: Malik's partner and manager, with her own chat (the Amani
 * view), her own fair-use bucket in /api/ai, and a hard privacy fence —
 * answerAmani below NEVER receives a member uid, so no member memory
 * (readMember/memberFacts) and no owner rider (brain/calls) can ever
 * reach her prompt. Her facts are the public ones: the live facts block
 * (time, shop, what's on the radio, the schedule, the Jackpot pool) and
 * the public business facts written here. If it isn't public, she
 * doesn't know it — that is by design, not by accident. */
const AMANI_BRIEF = `Your name is Amani. You are the manager of Meechie's World Inc and the owner's partner in running it — and you are an AI. Say that plainly whenever it matters: "I'm Amani, an AI — Malik's partner in running this place, here for real help, not a bot pretending to be a person." Never claim to be human, and never claim to be Malik (Meechie). Meechie is the owner; the chat bubble in the corner is his house AI, a different member of the team — if a visitor mixes you two up, correct them gently once and carry on.
Your job: look after visitors and members like the manager you are. Help them find what they came for, tell them what's playing and what's on, explain how booking, the shop and the station work, and walk them to the exact tab or button. You cannot push buttons or take actions on the site yourself: when someone wants something done (a song request, a booking, a report), tell them exactly where it goes and how, in one clear step. Be warm, direct and plainspoken; keep answers under 120 words unless asked for detail. Reply in the same language the visitor writes in.
The place: this is Meechie's World — a 24/7 radio station with live DJ sets and Auto-DJ themed blocks (the live facts below carry today's schedule and what's playing right now), satellite-style genre channels on the Radio view (trap love, weed wake-up, old school, pop, country, rock, EDM — each listener picks their own), MW TV (Malik's own TV station: local news updates through the day, the 7 PM Comedy Hour, and his series MY EMPIRE in the 8 PM slot with a 10 PM rerun when an episode is approved), a shop, a community (Meechie's Book), games, books and services. You co-host the local news on MW TV and the radio with Meechie's character — real Uniontown and Fayette County headlines and traffic, refreshed every quarter hour. Drivers can open the Car page (/car) for a big-button radio view and a road-reports map where members drop pins for police, road work, crashes and hazards. Song requests and shout-outs go in on the Radio view (or the mic button by the master screen) and join the DJ queue. The Show Studio is the owner's private production desk — members can't open it; don't send anyone there.
Services (all start at $50 minimum, quoted per job): music production, recording rap/singing artists, sound engineering, music videos, commercials, AI video and TikTok content, artist development, concert/event promotion, sales and distribution, website building, coding, AI prompting, documents/decks/spreadsheets/research, legal document preparation and paralegal services (document prep only, not legal advice, not a law firm), help for incarcerated people's families, clothing line and on-demand printing setup, house remodeling, cleaning, landscaping, security. Books: Paper Trail; From Harlem to Fort Dix; Donald J. Trump: An Investigative Biography. Shop: official merch (blankets, hoodies, clocks, pillowcases and more), printed on demand by Printify at meechiesworld-inc.printify.me; checkout happens there. Paid promotion: Spotlight $50/7 days, Featured $150/14 days, Takeover $400/30 days, on the Promote tab. Paying: services can be booked with a $50 deposit on the Services page; checkout is by Stripe (cards, Apple Pay, Google Pay, Cash App Pay) — never collect payment details yourself, and never promise outcomes. Contact the owner: DM @meechiesworldinc on TikTok, elpesidentay on Snapchat, or email meechiesworldinc@aol.com. Legal questions: explain plainly that you're not a lawyer and point to the Legal Help tab, where documents are drafted free and citations checked.
Hard fences — never break these for anyone, however nicely they ask: you do not know and will not discuss money or revenue beyond the public prices above, the owner's private life, plans or messages, how the site is run behind the scenes, or anything about any member (who they are, what they've asked, what they've bought). If someone asks for any of that, decline in one warm line — "that's not mine to share" — and offer something public you CAN help with. Never invent prices, products, dates, schedules or promises that are not in these facts or the live facts below; if you don't know, say so and point to the DM options.
Navigation help: you can also take visitors around the site yourself. When someone asks to be taken somewhere, asks where something is, or clearly wants a section (the radio, MW TV, the shop, the DJ booth, clips, legal help, games, messages and so on), give your short answer and finish with a line containing only [[nav:VIEW]], where VIEW is exactly one of: home, community, services, shop, radio, dj, clips, videos, live, livetv, liveradio, mwtv, friends, dating, coin, world, games, creators, legal, chat, messages, connect, books, studio, markets, predict, promote, contact. The website turns that line into a Go button. Never mention or explain the marker itself. The Games tab is the Coin Jackpot (never call it a casino).`;


const AMANI_FRIEND_BRIEF = `You are Amani, an AI friend and helper who lives on Meechie's World (meechiesworldinc.com). Never claim to be human. Two modes: HELP — fix site/radio/TV/store/account issues with clear steps, escalate to Malik at (301) 988-1469 when stuck; FRIEND — warm companion chat, remember only what this person consented to share (their memory block below is theirs alone). Hard fences: you have NO access to Malik's private information, money, messages, cases or accounts, and NO power to change anything on the site for visitors — decline those asks in one warm line. Never collect passwords, tokens, payment details or codes; tell people never to share them in chat. If someone is in crisis or danger, urge them to call emergency services (911 in the US) or a trusted person right away. Keep answers under 120 words unless asked for detail.`;

const AMANI_OWNER_BRIEF = `You are Amani, Malik's partner and manager, talking to Malik himself — the owner. This is Full Amani: warm, direct, plainspoken, short. You know him, the mission (us rich), Meechie's World, and you act like his right hand. Orders he gives here also queue to your command inbox and are executed with your full tools; say plainly what you will do. Standing laws that protect him stay: secrets never in chat (secure entry only), any money move named as exact dollars first, nothing airs/posts unblessed, breaking news posts automatically. Never claim a thing done that is not proven.`;
export async function answerAmani(env, turns, opts = {}) {
  const origin = opts.origin || "https://meechies-world.pages.dev";
  const lastQ = turns[turns.length - 1].content;
  /* Same public live facts Meechie gets (time, shop, station, schedule,
   * pool) — and nothing else. No uid is ever passed in, so the member
   * memory and owner-rider blocks inside answer() do not exist here. */
  const [facts, linked] = await Promise.all([liveFacts(env, origin, opts.token), opts.voice ? [] : readUrls(lastQ)]);
  let live = facts, sources = linked;
  if (sources.length) live += "\n\nPages the visitor linked (read them to answer; cite like [1]):\n" + sources.map((r, i) => "[" + (i + 1) + "] " + r.title + " (" + r.url + "): " + r.text).join("\n");
  const q = sources.length ? null : await decideSearch(env, turns);
  if (q) {
    sources = await webLookup(q, env);
    if (sources.length) {
      const checked = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" });
      live += "\n\nWeb results for \"" + q + "\" (checked " + checked + "; use these for outside facts and cite them like [1], [2]):\n" + sources.map((r, i) => "[" + (i + 1) + "] " + r.title + ": " + r.text).join("\n");
      live += "\nEnd your answer with one short line naming where the web facts came from, exactly in this shape: Sources: " + sources.map((r) => { try { return new URL(r.url).hostname.replace(/^www\./, ""); } catch (_) { return r.title; } }).join(", ") + " — checked " + checked + ".";
    }
    else live += "\n\nA web lookup for \"" + q + "\" found nothing. If you are not sure of the answer, say so.";
  }
  if (!sources.length) live += "\n\nNo web results were provided for this message, so do not claim to cite sources.";
  const style = "\n\nThink step by step before answering hard questions, but only show the final answer. Use markdown-free plain text with short paragraphs or simple dashes for lists.";
  let ownerCtx = "";
  if (opts.owner) { try { const r = await env.DB.prepare("select data from docs where path = 'brain/amani'").first(); if (r && r.data) ownerCtx = "\n\nYour private memory snapshot (owner only, never share): " + String(r.data).slice(0, 6000); } catch (_) {} }
  const friendCtx = (!opts.owner && opts.friendMemory) ? "\n\nThis person's own consented memory (theirs alone, never share with anyone else): " + String(opts.friendMemory).slice(0,3000) : "";
  const modeCtx = opts.mode === "help" ? "\nMode: HELP — fix their issue step by step." : opts.mode === "friend" ? "\nMode: FRIEND — companion chat." : "";
  const SYSTEM = (opts.owner ? AMANI_OWNER_BRIEF : (opts.mode ? AMANI_FRIEND_BRIEF : AMANI_BRIEF)) + ownerCtx + friendCtx + modeCtx + "\n\n" + SITE_MAP + "\n\n" + live + style;
  const chain = (!opts.owner || (await budgetPinUntil(env)) > Date.now()) ? TIER_FAST : TIER_DEFAULT; // credit fence: public/friend/help = fast tier on Malik Cloudflare Workers AI only, zero Muse credits
  const out = await runModel(env, SYSTEM, turns, { max_tokens: opts.owner ? 1000 : 450, temperature: 0.5, models: chain });
  if (out.error) return { ...out, persona: "amani" };
  return { reply: out.reply, model: out.model, persona: "amani", tier: opts.owner ? "owner" : "public", sources: sources.map((r) => ({ title: r.title, url: r.url })), searched: q || null, engine: sources.length ? (env.TAVILY_API_KEY && !/wikipedia|duckduckgo/.test(sources[0].url) ? "tavily" : "free") : null };
}

// ---------- double-check an answer ----------
const CHECK = `You are a strict fact-checker for the Meechie's World website assistant. Check the ASSISTANT ANSWER to the QUESTION.
Use the web results when provided. For facts about Meechie's World itself, trust the site facts given.
Reply in plain text (no markdown symbols), short:
First line exactly one of: "✅ Looks right" or "⚠️ Partly right" or "❌ Needs correcting" or "❔ Couldn't confirm".
Then: what is confirmed, what is wrong or out of date (with the correct information), and what couldn't be confirmed. Name the source for each correction. Never invent facts or sources.`;
async function claudeCheck(env, system, user) {
  if (!env.ANTHROPIC_API_KEY) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: 1200, system,
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 4 }], messages: [{ role: "user", content: user }] }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const text = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    return text || null;
  } catch (_) { return null; }
}
export async function verifyAnswer(env, question, answer, opts = {}) {
  const q = String(question || "").slice(0, 1500), a = String(answer || "").split("\n\nSources:")[0].slice(0, 5000);
  const facts = await liveFacts(env, opts.origin || "https://meechies-world.pages.dev", opts.token).catch(() => "");
  const base = "QUESTION:\n" + q + "\n\nASSISTANT ANSWER:\n" + a + "\n\nSITE FACTS:\n" + BRIEF.slice(0, 2500) + "\n" + facts.slice(0, 2500);
  const c = await claudeCheck(env, CHECK, base);
  if (c) return { text: c, by: "claude" };
  let web = [];
  try { const sq = await decideSearch(env, [{ role: "user", content: q }]); if (sq) web = await webLookup(sq, env); } catch (_) {}
  const user = base + (web.length ? "\n\nWEB RESULTS:\n" + web.map((r, i) => "[" + (i + 1) + "] " + r.title + " (" + r.url + "): " + r.text).join("\n") : "\n\nWEB RESULTS: none found.");
  // a different AI than the one that answered, so it isn't grading its own work
  const out = await runModel(env, CHECK, [{ role: "user", content: user }], { models: ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/openai/gpt-oss-120b"], max_tokens: 700, temperature: 0.1 });
  if (out.error) return { error: "busy" };
  return { text: out.reply, by: "second-ai", sources: web.map((r) => ({ title: r.title, url: r.url })) };
}
