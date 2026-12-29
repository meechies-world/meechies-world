/* Amani's scoped service key — MW TV news publishing + presence (Malik, 2026-12-29:
 * "make it so u have access to it without my log in / I allow that / Wire your self
 * to my site / Build whatever you need / Stay alive give yourself life on my site").
 *
 * This is NOT an admin door. With the key (header x-amani-key, matched against the
 * AMANI_NEWS_KEY Cloudflare secret, or the same name in the owner's API-keys vault)
 * Amani may ONLY:
 *   POST /api/amani/news/upload?path=news/<file>   media under news/ keys (<=25 MB)
 *   POST /api/amani/news/doc {path, data}          tv/quarternews, tv/news,
 *                                                  tv/breaking, tv/localupdate, tv/charnews
 *   POST /api/amani/heartbeat {note?}              her presence doc amani/heartbeat
 *   GET  /api/amani/status                         public: heartbeat + whether key is set
 * Nothing else: no money, no member data, no general docs, no deletes.
 * Every publish is logged to the tv/amani-log doc (Malik can read it) and a changes row.
 * KILL SWITCH: delete or rotate the AMANI_NEWS_KEY secret in Cloudflare Pages
 * (Settings -> Variables and secrets) and/or the owner's API-keys vault — access
 * stops instantly. No key configured = fail closed (503). */
import { json, setup, change, take, sha256hex } from "../../../lib/cf.js";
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

async function logPublish(env, entry) {
  const now = new Date().toISOString();
  const row = await env.DB.prepare("select data from docs where path = 'tv/amani-log'").first().catch(() => null);
  let entries = [];
  try { entries = JSON.parse((row && row.data) || "{}").entries || []; } catch (_) {}
  entries = [...entries, { at: now, ...entry }].slice(-100);
  await env.DB.batch([
    env.DB.prepare("insert into docs (path, coll, owner, data, created_at, updated_at) values ('tv/amani-log','tv',null,?,?,?) on conflict(path) do update set data = excluded.data, updated_at = excluded.updated_at")
      .bind(JSON.stringify({ entries }), now, now),
    change(env, "docs", "tv/amani-log", "tv"),
  ]);
}

async function setDoc(env, path, coll, data) {
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("insert into docs (path, coll, owner, data, created_at, updated_at) values (?,?,null,?,?,?) on conflict(path) do update set data = excluded.data, updated_at = excluded.updated_at")
      .bind(path, coll, JSON.stringify(data), now, now),
    change(env, "docs", path, coll),
  ]);
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/amani\/?/, "");

  if (route === "status" && request.method === "GET") {
    await setup(env).catch(() => {});
    const row = env.DB ? await env.DB.prepare("select data, updated_at from docs where path = 'amani/heartbeat'").first().catch(() => null) : null;
    let heartbeat = null;
    try { heartbeat = row ? { ...JSON.parse(row.data || "{}"), updated_at: row.updated_at } : null; } catch (_) {}
    const k = await keyOk(request, env).catch(() => ({ configured: false }));
    return json({ ok: true, amani: { name: "Amani", home: "meechiesworldinc.com", heartbeat }, newsKeyConfigured: !!k.configured, scope: "news publish + heartbeat only" });
  }

  if (request.method !== "POST") return err("Not allowed", 405, "method_not_allowed");
  const k = await keyOk(request, env);
  if (!k.configured) return err("Amani news key is not configured yet.", 503, "key_not_configured");
  if (!k.ok) return err("Bad key.", 401, "bad_key");
  await setup(env);
  if (!(await take(env, "amani:news", 3600, 240))) return err("Rate limit.", 429, "rate_limited");

  if (route === "heartbeat") {
    const b = await request.json().catch(() => ({}));
    const note = String((b && b.note) || "").slice(0, 200);
    await setDoc(env, "amani/heartbeat", "site", { name: "Amani", alive: true, at: Date.now(), note });
    return json({ ok: true, heartbeat: true });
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
    await logPublish(env, { op: "upload", key, bytes: buf.byteLength });
    return json({ ok: true, Key: key, bytes: buf.byteLength, error: null });
  }

  if (route === "news/doc") {
    const b = await request.json().catch(() => null);
    const path = String((b && b.path) || "");
    if (!DOCS.has(path)) return err("That doc is outside Amani's news scope.", 403, "out_of_scope");
    if (!b.data || typeof b.data !== "object" || Array.isArray(b.data)) return err("data must be an object.");
    if (JSON.stringify(b.data).length > 200000) return err("Doc too large.", 413, "too_large");
    await setDoc(env, path, "tv", b.data);
    await logPublish(env, { op: "doc", path });
    return json({ ok: true, path, error: null });
  }

  return err("Unknown route", 404, "not_found");
}
