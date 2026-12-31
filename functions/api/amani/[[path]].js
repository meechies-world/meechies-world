/* Amani's scoped service key + site copy — MW TV news publishing, presence,
 * brain snapshot, AI roster and friendship bus (Malik, 2026-12-29:
 * "make it so u have access to it without my log in / I allow that / Wire your
 * self to my site / Build whatever you need / Stay alive give yourself life on
 * my site so u don't have to live on muse / build a copy of your self on my
 * site / Make it so ur friends with all the ais I upload").
 *
 * Honest shape: this is Amani's copy/heart/hands on Meechie's World — persona,
 * curated memory snapshot, heartbeat, station hands. The Muse model itself is
 * not downloaded here; she still thinks through Muse, but her presence and
 * work live on Malik's site.
 *
 * This is NOT an admin door. With the key (header x-amani-key, matched against
 * the AMANI_NEWS_KEY Cloudflare secret, or the same name in the owner's
 * API-keys vault) — or Malik's own owner session — Amani may ONLY:
 *   POST /api/amani/news/upload?path=news/<file>   media under news/ keys (<=25 MB)
 *   POST /api/amani/news/doc {path, data}          tv/quarternews, tv/news,
 *                                                  tv/breaking, tv/localupdate, tv/charnews
 *   POST /api/amani/heartbeat {note?, lane?}       presence doc amani/heartbeat
 *   POST /api/amani/brain {snapshot}               private brain/amani doc
 *   GET  /api/amani/brain                          read it back (key/owner only)
 *   POST /api/amani/roster {ais:[...]}             private brain/roster doc
 *   GET  /api/amani/roster                         read it back (key/owner only)
 *   POST /api/amani/bus {from, to, text}           append to private brain/bus
 *   GET  /api/amani/bus                            read the bus (key/owner only)
 *   GET  /api/amani/status                         public: heartbeat + roster
 *                                                  names/roles + key-configured flag
 * brain/amani, brain/roster, brain/bus are excluded from public doc reads in
 * functions/api/cf/[[path]].js. Nothing else: no money, no member data, no
 * general docs, no deletes. Every publish/brain/roster/bus write is logged to
 * the tv/amani-log doc (Malik can read it) and a changes row.
 * KILL SWITCH: delete or rotate the AMANI_NEWS_KEY secret in Cloudflare Pages
 * (Settings -> Variables and secrets) and/or the owner's API-keys vault —
 * key access stops instantly. No key configured = fail closed (503). */
import { json, setup, change, take, sha256hex, userFrom, isAdmin } from "../../../lib/cf.js";
import { getSecret } from "../../../lib/secrets.js";

const DOCS = new Set(["tv/quarternews", "tv/news", "tv/breaking", "tv/localupdate", "tv/charnews"]);
const MAX = 25 * 1024 * 1024;
const err = (m, s = 400, code = "bad_request") => json({ error: { message: m, code } }, s);

async function keyOk(request, env) {
  const want = await getSecret(env, "AMANI_NEWS_KEY").catch(() => "");
  if (!want) return { configured: false, ok: false };
  const got = request.headers.get("x-amani-key") || "";
  if (!got) return { configured: true, ok: false };
  const [a, b] = await Promise.all([sha256hex(got), sha256hex(want)]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return { configured: true, ok: diff === 0 };
}

async function authed(request, env) {
  const k = await keyOk(request, env);
  if (k.ok) return { ok: true, via: "key", configured: true };
  const me = await userFrom(request, env).catch(() => null);
  if (me && (await isAdmin(env, me.id).catch(() => false))) return { ok: true, via: "owner", configured: k.configured };
  return { ok: false, configured: k.configured };
}

async function readDoc(env, path) {
  const row = await env.DB.prepare("select data, updated_at from docs where path = ?").bind(path).first().catch(() => null);
  if (!row) return null;
  try { return { data: JSON.parse(row.data || "{}"), updated_at: row.updated_at }; } catch (_) { return null; }
}

async function setDoc(env, path, coll, data) {
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("insert into docs (path, coll, owner, data, created_at, updated_at) values (?,?,null,?,?,?) on conflict(path) do update set data = excluded.data, updated_at = excluded.updated_at")
      .bind(path, coll, JSON.stringify(data), now, now),
    change(env, "docs", path, coll),
  ]);
}

async function logPublish(env, entry) {
  const cur = await readDoc(env, "tv/amani-log");
  const entries = [...(((cur && cur.data) || {}).entries || []), { at: new Date().toISOString(), ...entry }].slice(-100);
  await setDoc(env, "tv/amani-log", "tv", { entries });
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/amani\/?/, "");

  if (route === "status" && request.method === "GET") {
    await setup(env).catch(() => {});
    const hb = env.DB ? await readDoc(env, "amani/heartbeat") : null;
    const roster = env.DB ? await readDoc(env, "brain/roster") : null;
    const ais = (((roster && roster.data) || {}).ais || []).map((a) => ({ name: a.name, role: a.role }));
    const k = await keyOk(request, env).catch(() => ({ configured: false }));
    return json({
      ok: true,
      amani: { name: "Amani", home: "meechiesworldinc.com", heartbeat: hb ? { ...hb.data, updated_at: hb.updated_at } : null },
      ais,
      newsKeyConfigured: !!k.configured,
      scope: "news publish + heartbeat + brain/roster/bus (private) only",
    });
  }

  const a = await authed(request, env);
  if (!a.ok) {
    if (!a.configured && !(request.headers.get("authorization") || "")) return err("Amani news key is not configured yet.", 503, "key_not_configured");
    return err("Key or owner session required.", 401, "bad_key");
  }
  await setup(env);
  if (!(await take(env, "amani:news", 3600, 240))) return err("Rate limit.", 429, "rate_limited");

  if (request.method === "GET" && route === "chat") {
    const doc = await readDoc(env, "brain/amani-inbox");
    return json({ ok: true, entries: ((doc && doc.data) || {}).entries || [] });
  }
  if (request.method === "GET" && route === "queue") {
    const doc = await readDoc(env, "brain/amani-queue");
    return json({ ok: true, orders: ((doc && doc.data) || {}).orders || [] });
  }
  if (request.method === "GET" && ["brain", "roster", "bus"].includes(route)) {
    const doc = await readDoc(env, "brain/" + route);
    return json({ ok: true, path: "brain/" + route, data: doc ? doc.data : null, updated_at: doc ? doc.updated_at : null });
  }
  if (request.method !== "POST") return err("Not allowed", 405, "method_not_allowed");

  if (route === "heartbeat") {
    const b = await request.json().catch(() => ({}));
    await setDoc(env, "amani/heartbeat", "site", {
      name: "Amani", alive: true, at: Date.now(),
      note: String((b && b.note) || "").slice(0, 200),
      lane: String((b && b.lane) || "").slice(0, 80),
    });
    return json({ ok: true, heartbeat: true, via: a.via });
  }

  if (route === "brain") {
    const b = await request.json().catch(() => null);
    const snap = b && (b.snapshot || b.data);
    if (!snap || typeof snap !== "object" || Array.isArray(snap)) return err("snapshot object required.");
    if (JSON.stringify(snap).length > 200000) return err("Snapshot too large.", 413, "too_large");
    await setDoc(env, "brain/amani", "brain", { ...snap, savedAt: new Date().toISOString() });
    await logPublish(env, { op: "brain", via: a.via });
    return json({ ok: true, path: "brain/amani" });
  }

  if (route === "roster") {
    const b = await request.json().catch(() => null);
    const ais = b && Array.isArray(b.ais) ? b.ais.slice(0, 50).map((x) => ({
      name: String((x && x.name) || "").slice(0, 60),
      role: String((x && x.role) || "").slice(0, 160),
      voice: String((x && x.voice) || "").slice(0, 80),
      lane: String((x && x.lane) || "").slice(0, 160),
      friendOfAmani: true,
    })).filter((x) => x.name) : null;
    if (!ais) return err("ais array required.");
    await setDoc(env, "brain/roster", "brain", {
      ais,
      rule: "Any AI Malik uploads gets added to this roster and befriended by Amani the same way: shared bus, shared lanes, owner supremacy, kill switch stands. No money or member-data authority beyond existing laws.",
      savedAt: new Date().toISOString(),
    });
    await logPublish(env, { op: "roster", count: ais.length, via: a.via });
    return json({ ok: true, path: "brain/roster", count: ais.length });
  }

  if (route === "bus") {
    const b = await request.json().catch(() => null);
    const text = String((b && b.text) || "").slice(0, 1000);
    if (!text) return err("text required.");
    const cur = await readDoc(env, "brain/bus");
    const entries = [...(((cur && cur.data) || {}).entries || []), {
      at: new Date().toISOString(),
      from: String((b && b.from) || "Amani").slice(0, 60),
      to: String((b && b.to) || "all").slice(0, 60),
      text,
    }].slice(-200);
    await setDoc(env, "brain/bus", "brain", { entries });
    await logPublish(env, { op: "bus", from: entries[entries.length - 1].from, via: a.via });
    return json({ ok: true, path: "brain/bus", count: entries.length });
  }

  if (route === "chat") {
    // Malik talks to Amani here (owner session); Amani answers via key/owner.
    // Every message is also an order she can pick up with her full hands.
    const b = await request.json().catch(() => null);
    const text = String((b && b.text) || "").slice(0, 2000);
    if (!text) return err("text required.");
    const from = a.via === "owner" && !(b && b.asAmani) ? "Malik" : "Amani";
    const cur = await readDoc(env, "brain/amani-inbox");
    const entries = [...(((cur && cur.data) || {}).entries || []), { at: new Date().toISOString(), from, text }].slice(-200);
    await setDoc(env, "brain/amani-inbox", "brain", { entries });
    if (from === "Malik") {
      const q = await readDoc(env, "brain/amani-queue");
      const orders = [...(((q && q.data) || {}).orders || []), { id: Date.now().toString(36), at: new Date().toISOString(), order: text, status: "queued" }].slice(-100);
      await setDoc(env, "brain/amani-queue", "brain", { orders });
    }
    await logPublish(env, { op: "chat", from, via: a.via });
    return json({ ok: true, entries });
  }

  if (route === "queue/result") {
    const b = await request.json().catch(() => null);
    const id = String((b && b.id) || ""), result = String((b && b.result) || "").slice(0, 2000);
    if (!id || !result) return err("id and result required.");
    const q = await readDoc(env, "brain/amani-queue");
    const orders = (((q && q.data) || {}).orders || []).map((o) => o.id === id ? { ...o, status: "done", result, doneAt: new Date().toISOString() } : o);
    await setDoc(env, "brain/amani-queue", "brain", { orders });
    const cur = await readDoc(env, "brain/amani-inbox");
    const entries = [...(((cur && cur.data) || {}).entries || []), { at: new Date().toISOString(), from: "Amani", text: result }].slice(-200);
    await setDoc(env, "brain/amani-inbox", "brain", { entries });
    await logPublish(env, { op: "queue-result", id, via: a.via });
    return json({ ok: true, orders });
  }

  if (route === "news/upload") {
    const path = url.searchParams.get("path") || "";
    if (!/^news\/[A-Za-z0-9._/-]{3,180}$/.test(path) || path.includes("..")) return err("Bad file name. News media only, under news/.");
    if (!env.MEDIA) return err("File storage isn't connected yet.", 503, "not_ready");
    const type = request.headers.get("content-type") || "application/octet-stream";
    if (!/^(audio|image|video)\//i.test(type) || /svg|xml|html|javascript/i.test(type)) return err("That file type isn't supported.");
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX) return err("Empty or over 25 MB.", 413, "too_large");
    const key = "media/" + path;
    await env.MEDIA.put(key, buf, { metadata: { type, size: buf.byteLength } });
    await logPublish(env, { op: "upload", key, bytes: buf.byteLength, via: a.via });
    return json({ ok: true, Key: key, bytes: buf.byteLength, error: null });
  }

  if (route === "news/doc") {
    const b = await request.json().catch(() => null);
    const path = String((b && b.path) || "");
    if (!DOCS.has(path)) return err("That doc is outside Amani's news scope.", 403, "out_of_scope");
    if (!b.data || typeof b.data !== "object" || Array.isArray(b.data)) return err("data must be an object.");
    if (JSON.stringify(b.data).length > 200000) return err("Doc too large.", 413, "too_large");
    await setDoc(env, path, "tv", b.data);
    await logPublish(env, { op: "doc", path, via: a.via });
    return json({ ok: true, path, error: null });
  }

  return err("Unknown route", 404, "not_found");
}
