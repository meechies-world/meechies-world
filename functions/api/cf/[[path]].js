/* /api/cf/* — Meechie's World's own free sign-in + database (Cloudflare D1 + KV). See lib/cf.js for the rules. */
import { json, setup, hashPass, checkPass, newSession, publicUser, sessionOut, userFrom, isAdmin, take, change, bumpTracksVersion, checkInsert, checkUpdate, hasProfilePhoto, RuleError, verifyGoogle, sha256hex, uuid, randToken } from "../../../lib/cf.js";
import { bridgeUpstream } from "../../../lib/bridge.js";

// Google "Sign in with Google" client id (public; the Google Cloud project the site already uses)
const GOOGLE_CLIENT_ID = (env) => env.GOOGLE_CLIENT_ID || "";
/* LOGIN BRIDGE REDIRECT FIX (2026-11-08): redirect-mode Google sign-in must
 * always land on the one return address Google has approved for this site
 * (/api/cf/auth/google-redirect — js/social-login.js no longer switches it).
 * While the D1 quota wall is up, the D1-backed work behind that address
 * fails; ONLY that route, the original request (cloned before its form body
 * is read, so the phone stack runs its own CSRF + verify checks on the
 * untouched fields) is forwarded behind the scenes to the login bridge
 * (Malik own-stack phone build, same handler, no quota — the address comes from the shared
 * resolver lib/bridge.js — the same one functions/api/bridge/cf/[[path]].js uses) and its answer is returned
 * from this origin. WIDENED 2026-11-09: the bridge is tried on ANY failure
 * of that D1-backed work, not only wall-classified ones — a non-wall D1
 * failure stranded sign-ins on the 503 snag page while the bridge sat
 * healthy. Genuine client answers (CSRF 400, verify 401) and the healthy
 * path never reach the bridge; if the bridge is down or hangs (10 s fetch
 * timeout) the original response stands exactly. */
/* (the bridge address comes from the shared resolver, lib/bridge.js —
 * imported above; there is no constant here anymore) */
const WALL_RE = /D1_ERROR|exceeded|quota|1101/i;
const isWall = (e) => WALL_RE.test(String(e && e.message || e || ""));
const errToken = (e) => String((e && e.name ? e.name : "") + (e && e.message || e || "")).slice(0, 60).replace(/[^A-Za-z0-9]/g, "");
async function bridgeGoogleRedirect(clone) {
  if (!clone) return null;
  let up;
  try {
    const headers = new Headers(clone.headers);
    headers.delete("host");
    const init = { method: clone.method, headers, redirect: "manual", signal: AbortSignal.timeout(10000) };
    if (clone.method !== "GET" && clone.method !== "HEAD" && clone.body) { init.body = clone.body; init.duplex = "half"; }
    up = await fetch((await bridgeUpstream(new URL(clone.url).origin)) + "/api/cf/auth/google-redirect", init);
  } catch (_) { return null; }
  if (!up || up.status >= 500) return null;
  const out = new Headers();
  const ct = up.headers.get("content-type"); if (ct) out.set("content-type", ct);
  const cc = up.headers.get("cache-control"); if (cc) out.set("cache-control", cc);
  const loc = up.headers.get("location"); if (loc) out.set("location", loc);
  const cookies = typeof up.headers.getSetCookie === "function" ? up.headers.getSetCookie() : [];
  if (cookies.length) for (const c of cookies) out.append("set-cookie", c);
  else { const sc = up.headers.get("set-cookie"); if (sc) out.set("set-cookie", sc); }
  out.set("x-mw-redirect-err", "bridged");
  return new Response(up.body, { status: up.status, headers: out });
}
// one-time move from the old database: only a request carrying the key whose hash is below is accepted, once
const IMPORT_HASH = "1bfa482be0f068058d5b130298722a309e115245181f62870c5f0ad9c7010080";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const ip = (r) => r.headers.get("cf-connecting-ip") || "0";
const err = (message, status = 400, code = "bad_request") => json({ data: null, error: { message, code } }, status);
const parse = (row) => { if (!row) return row; const o = { ...row }; if (typeof o.data === "string") { try { o.data = JSON.parse(o.data); } catch (_) { o.data = {}; } } return o; };

/* mwCorpseGuard (2026-10-28): the station deadlock that client-side fixes could
 * not stop. A stuck booth tab whose adoption gate never lets it take a keeper
 * rescue keeps re-saving a deck that claims to still be playing long past its
 * own end, and every save re-stamps boothAt, so the keeper stands down
 * forever. Client cooperation cannot be relied on, so the block lives here,
 * at the client write door, for the radio/dj doc only: a poisoned deck
 * (flagged playing, more than 2 minutes past its own end) is parked in the
 * stored copy, and boothAt is frozen at the stored value, so once the keeper
 * freshness window lapses the station keeper takes ownership and its Auto-DJ
 * rotation keeps the music playing. Legit writes pass through untouched.
 * Keeper-originated writes never pass through this handler (station.js
 * writes the doc directly), so they are never guarded. */
async function corpseGuard(env, path, data) {
  if (path !== "radio/dj" || !data || typeof data !== "object" || Array.isArray(data)) return data;
  const nowMs = Date.now();
  let poisoned = false;
  const out = { ...data };
  for (const k of ["A", "B", "C", "D"]) {
    const dk = data[k];
    if (dk && typeof dk === "object" && dk.playing === true && +dk.dur > 0 && +dk.start > 0 && (nowMs - +dk.start) > (+dk.dur * 1000 + 120000)) { out[k] = { ...dk, playing: false }; poisoned = true; }
  }
  if (!poisoned) return data;
  const row = await env.DB.prepare("select data from docs where path = ?").bind(path).first();
  let stored = null; try { stored = row ? JSON.parse(row.data || "{}") : null; } catch (_) {}
  if (stored && stored.boothAt != null) out.boothAt = stored.boothAt; else delete out.boothAt;
  return out;
}

/* DJ BATTLES gate helpers (2026-10-29): while S.battle.phase is "live", the
 * battler whose uid === S.battle.turn may write performance fields to
 * radio/dj through the rpc door below. The sanitization below is the
 * guest-DJ relay's (functions/api/station.js kind:"guestdj") copied
 * field-for-field — same deck shape, same URL rules, same FX caps, same
 * "FX only while a deck is active" rule — never looser. The next doc is
 * built from the STORED doc, so a battler's write can never touch battle
 * state, the queue, the ticker, or anything outside the performance set. */
function bNum(v, lo, hi, dflt) { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt; }
function bDeck(d) {
  d = d || {}; const src = String(d.src || ""), yt = String(d.yt || "");
  return {
    src: src.startsWith("https://") || src.startsWith("/m/") ? src.slice(0, 500) : "",
    yt: /^[A-Za-z0-9_-]{6,20}$/.test(yt) ? yt : "",
    title: String(d.title || "").slice(0, 120), cover: String(d.cover || "").slice(0, 300),
    start: bNum(d.start, 0, 1e15, 0), pos: bNum(d.pos, 0, 1e9, 0), playing: !!d.playing,
    vol: bNum(d.vol, 0, 2, 0.9), rate: bNum(d.rate, 0.25, 4, 1), dur: bNum(d.dur, 0, 1e9, 0),
  };
}
function battleMergePerf(S, src) {
  const b = (S && S.battle) || {};
  const next = { ...S };
  ["A", "B", "C", "D"].forEach((k) => { if (src[k]) next[k] = bDeck(src[k]); });
  if (typeof src.xf === "number") next.xf = bNum(src.xf, 0, 1, S.xf);
  if (typeof src.xf2 === "number") next.xf2 = bNum(src.xf2, 0, 1, S.xf2);
  if (typeof src.panY === "number") next.panY = bNum(src.panY, -1, 1, S.panY || 0);
  const anyActive = ["A", "B", "C", "D"].some((k) => next[k] && (next[k].src || next[k].yt));
  if (src.fx && anyActive) {
    const f = src.fx, o = S.fx || {};
    next.fx = { ...o, mf: bNum(f.mf, 0, 100, o.mf ?? 100), echo: bNum(f.echo, 0, 0.6, o.echo || 0), fb: bNum(f.fb, 0, 0.6, o.fb || 0), verb: bNum(f.verb, 0, 0.3, o.verb || 0), fla: bNum(f.fla, 0, 0.25, o.fla || 0), pha: bNum(f.pha, 0, 0.3, o.pha || 0), noise: bNum(f.noise, 0, 0.5, o.noise || 0), gate: 0, crush: bNum(f.crush, 0, 12, o.crush || 0), boost: bNum(f.boost, 1, 1.3, o.boost || 1) };
  }
  if (src.voice && src.voice.url && (String(src.voice.url).startsWith("https://") || String(src.voice.url).startsWith("/m/"))) {
    next.voice = { id: String(src.voice.id || ""), url: String(src.voice.url), at: +src.voice.at || Date.now() };
  }
  next.battle = { ...b, lastWrite: Date.now() };
  next.updatedAt = Date.now(); next.boothAt = Date.now(); next.by = "battle:" + b.turn;
  return next;
}

/* mwLeadLock (2026-10-28): server-side booth leadership for the radio/dj doc.
 * Two booth screens open at once must never fight over the decks again (a
 * zombie booth tab once re-saved dead decks over the live station for 40
 * minutes). The deck/transport fields in LEAD_PROTECTED may only be changed
 * by the current booth leader, enforced here, at the same client write door
 * as mwCorpseGuard. Leadership lives in the doc itself (leadTab + leadAt, a
 * 20-second lease renewed by every leader save). A non-leader save keeps the
 * stored protected fields and may only change the rest — unless it carries an
 * informed takeover claim: _lead.take set and _lead.base equal to the stored
 * updated_at, i.e. the writer based its takeover on the CURRENT state, not a
 * stale copy (the one-tap take-control path). The _lead claim object is
 * consumed here and never stored as-is. The keeper never passes this handler
 * (station.js writes the doc directly), so it is never gated.
 * Client note (dj.js follow-up): booth saves will send
 * _lead: { tab, base, take? } on each write and renew the lease by saving.
 * Compat window: until some client has claimed leadership on this doc (no
 * leadTab stored), writes pass through whole, exactly as before mwLeadLock —
 * so the current client, which sends no _lead, is completely unaffected.
 * Enforcement activates the moment the first claim is recorded.
 * Order vs mwCorpseGuard: the lock runs first (it decides WHICH fields a
 * write may change), then corpseGuard evaluates the surviving deck claims —
 * a leader writing a corpse still gets parked, and a stripped non-leader
 * write exposes only stored decks that were already validated. */
const LEAD_LEASE_MS = 20000;
const LEAD_PROTECTED = ["A", "B", "C", "D", "xf", "xf2", "vmix", "voice", "pausedAt", "boothAt", "live", "queue"];
async function leadLock(env, path, data) {
  if (path !== "radio/dj" || !data || typeof data !== "object" || Array.isArray(data)) return data;
  const nowMs = Date.now();
  const lead = (data._lead && typeof data._lead === "object" && !Array.isArray(data._lead)) ? data._lead : null;
  const claimTab = lead && typeof lead.tab === "string" && lead.tab ? lead.tab : null;
  const out = { ...data };
  delete out._lead;
  const row = await env.DB.prepare("select data, updated_at from docs where path = ?").bind(path).first();
  let S0 = null;
  if (row) { try { S0 = JSON.parse(row.data || "{}"); } catch (_) { S0 = null; } }
  if (!S0) {
    /* no stored doc yet: a claimed write is stored whole and becomes the
     * first leader; an unclaimed write stores only unprotected fields */
    if (claimTab) { out.leadTab = claimTab; out.leadAt = nowMs; return out; }
    for (const k of LEAD_PROTECTED) delete out[k];
    delete out.leadTab; delete out.leadAt;
    return out;
  }
  if (!S0.leadTab) {
    /* compat window: leadership has never been claimed on this doc, so
     * legacy writes keep passing whole. A claim, when one arrives, is
     * recorded — and enforcement is on from that write onward. */
    if (claimTab) { out.leadTab = claimTab; out.leadAt = nowMs; }
    else { delete out.leadTab; delete out.leadAt; }
    return out;
  }
  const leader = (nowMs - (+S0.leadAt || 0)) <= LEAD_LEASE_MS ? S0.leadTab : null;
  const takeover = !!claimTab && !!lead && lead.take === true && row.updated_at != null && lead.base === row.updated_at;
  if (claimTab && (leader === null || leader === claimTab || takeover)) {
    out.leadTab = claimTab; out.leadAt = nowMs; /* claim, renew, or informed takeover: stored whole */
    return out;
  }
  /* not the leader: protected fields stay at the stored values, everything
   * else in the write passes through, leadership fields are untouchable */
  for (const k of LEAD_PROTECTED) { if (k in S0) out[k] = S0[k]; else delete out[k]; }
  out.leadTab = S0.leadTab; out.leadAt = S0.leadAt;
  return out;
}

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  if (!env.DB) return err("The new database isn't connected yet.", 503, "not_ready");
  const parts = Array.isArray(params.path) ? params.path : [params.path || ""];
  const route = parts.join("/");
  const grClone = route === "auth/google-redirect" ? request.clone() : null;
  try {
    await setup(env);
    if (route === "health") return json({ ok: true });
    if (parts[0] === "auth") return await auth(parts[1], request, env);
    if (route === "rest" && request.method === "POST") return await rest(request, env);
    if (route === "rpc" && request.method === "POST") return await rpc(request, env);
    if (route === "changes") return await changes(request, env);
    if (parts[0] === "upload") return await upload(parts.slice(1), request, env);
    if (route === "import" && request.method === "POST") return await doImport(request, env);
    return err("Not found", 404, "not_found");
  } catch (e) {
    if (e instanceof RuleError) return err(e.message, 403, e.code);
    const orig = err("Something went wrong: " + String(e && e.message || e).slice(0, 160), 500, "server_error");
    if (grClone) { const b = await bridgeGoogleRedirect(grClone); if (b) return b; orig.headers.set("x-mw-redirect-err", errToken(e)); }
    return orig;
  }
}

/* ---------------- accounts ---------------- */
async function auth(what, request, env) {
  let body = {};
  let grClone = null;
  if (what === "google-redirect") {
    // Google's full-page sign-in (no pop-up window): Google posts the sign-in back here as a form
    grClone = request.clone();
    const f = await request.formData().catch(() => null);
    const cookie = (request.headers.get("cookie") || "").match(/(?:^|;\s*)g_csrf_token=([^;]+)/);
    if (!f || !cookie || f.get("g_csrf_token") !== cookie[1]) return page("Sign-in expired. Go back and try again.", 400);
    body = { credential: f.get("credential") };
  } else if (request.method === "POST") body = await request.json().catch(() => ({}));
  if (what === "settings") return json({ google: GOOGLE_CLIENT_ID(env) || null, facebook: !!(env.FACEBOOK_APP_ID && env.FACEBOOK_APP_SECRET) });

  if (what === "signup") {
    const email = String(body.email || "").trim().toLowerCase(), pw = String(body.password || "");
    if (!EMAIL.test(email)) return err("Enter a real email address.");
    if (pw.length < 6 || pw.length > 200) return err("Use a password with at least 6 characters.");
    if (!(await take(env, "signup:" + ip(request), 3600, 8))) return err("Too many new accounts from here. Try again in an hour.", 429, "rate_limited");
    if (await env.DB.prepare("select 1 from users where email = ?").bind(email).first()) return err("That email already has an account. Sign in instead.", 400, "user_already_exists");
    const meta = body.data && typeof body.data === "object" ? { full_name: String(body.data.full_name || "").slice(0, 30) } : {};
    const u = { id: uuid(), email, name: meta.full_name || "", pass: await hashPass(pw), meta: JSON.stringify(meta), created_at: new Date().toISOString() };
    await env.DB.prepare("insert into users (id, email, name, pass, meta, created_at) values (?,?,?,?,?,?)").bind(u.id, u.email, u.name, u.pass, u.meta, u.created_at).run();
    const session = await newSession(env, u);
    return json({ data: { user: session.user, session }, error: null });
  }

  if (what === "signin") {
    const email = String(body.email || "").trim().toLowerCase(), pw = String(body.password || "");
    if (!(await take(env, "signin:" + ip(request), 900, 20))) return err("Too many tries. Wait 15 minutes and try again.", 429, "rate_limited");
    const u = await env.DB.prepare("select * from users where email = ?").bind(email).first();
    if (!u || !u.pass) return err(u ? "This account uses Google. Tap “Continue with Google”, or sign in with Google and set a password in your profile." : "Wrong email or password.", 400, "invalid_credentials");
    if (!(await checkPass(pw, u.pass))) return err("Wrong email or password.", 400, "invalid_credentials");
    const session = await newSession(env, u);
    return json({ data: { user: session.user, session }, error: null });
  }

  if (what === "google" || what === "google-redirect") {
    const cid = GOOGLE_CLIENT_ID(env); if (!cid) return err("Google sign-in isn't set up yet.", 501);
    const g = await verifyGoogle(body.credential, cid);
    if (!g) return what === "google-redirect" ? page("Google sign-in didn't work. Go back and try again.", 401) : err("Google sign-in didn't work. Try again.", 401, "invalid_credentials");
    let u, session;
    try { u = await linkProvider(env, "gsub:" + g.sub, String(g.email || "").toLowerCase(), g.name, g.picture); session = await newSession(env, u); }
    catch (e) { if (what === "google-redirect") { const b = await bridgeGoogleRedirect(grClone); if (b) return b; const snag = page("Sign-in hit a snag just now. Go back and try again in a little while.", 503); snag.headers.set("x-mw-redirect-err", errToken(e)); return snag; } throw e; }
    if (what === "google-redirect") {
      return signedInPage(session);
    }
    return json({ data: { user: session.user, session }, error: null });
  }

  // Facebook sign-in (full page, no pop-up): /api/cf/auth/facebook → Facebook → /api/cf/auth/facebook-callback
  const FB_GRAPH = "v22.0"; // Meta retires Graph versions roughly every two years — keep this current
  if (what === "facebook" || what === "facebook-callback") {
    const appId = env.FACEBOOK_APP_ID, secret = env.FACEBOOK_APP_SECRET, origin = new URL(request.url).origin;
    if (!appId || !secret) return page("Facebook sign-in isn't switched on yet.", 501);
    const back = origin + "/api/cf/auth/facebook-callback";
    if (what === "facebook") {
      const state = randToken(18);
      return new Response(null, { status: 302, headers: { location: "https://www.facebook.com/" + FB_GRAPH + "/dialog/oauth?" + new URLSearchParams({ client_id: appId, redirect_uri: back, state, scope: "public_profile,email", response_type: "code" }), "set-cookie": `mw_fb_state=${state}; Path=/api/cf/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax`, "cache-control": "no-store" } });
    }
    const q = new URL(request.url).searchParams, cookie = (request.headers.get("cookie") || "").match(/(?:^|;\s*)mw_fb_state=([^;]+)/);
    if (q.get("error")) return page("Facebook sign-in was cancelled.", 400);
    if (!cookie || q.get("state") !== cookie[1] || !q.get("code")) return page("Sign-in expired. Go back and try again.", 400);
    const tok = await fetch("https://graph.facebook.com/" + FB_GRAPH + "/oauth/access_token?" + new URLSearchParams({ client_id: appId, client_secret: secret, redirect_uri: back, code: q.get("code") })).then((r) => r.json()).catch(() => ({}));
    if (!tok.access_token) return page("Facebook sign-in didn't work. Go back and try again.", 401);
    const fbme = await fetch("https://graph.facebook.com/" + FB_GRAPH + "/me?" + new URLSearchParams({ fields: "id,name,email,picture.width(200)", access_token: tok.access_token })).then((r) => r.json()).catch(() => ({}));
    if (!fbme.id) return page("Facebook sign-in didn't work. Go back and try again.", 401);
    // Bring the member's Facebook picture onto our own shelf: Facebook's picture links expire, ours don't.
    // (The grey default head — is_silhouette — is not a real photo, so it is never copied.)
    let picUrl = fbme.picture && fbme.picture.data && !fbme.picture.data.is_silhouette ? fbme.picture.data.url : null;
    if (picUrl && env.MEDIA) {
      try {
        const pr = await fetch(picUrl), ct = pr.headers.get("content-type") || "";
        if (pr.ok && /^image\//.test(ct)) {
          const buf = await pr.arrayBuffer();
          if (buf.byteLength > 0 && buf.byteLength <= 200000) { await env.MEDIA.put("media/fb/" + fbme.id + ".jpg", buf, { metadata: { type: ct, size: buf.byteLength } }); picUrl = origin + "/m/media/fb/" + fbme.id + ".jpg"; }
        }
      } catch (_) {}
    }
    const u = await linkProvider(env, "fbid:" + fbme.id, String(fbme.email || "").toLowerCase(), fbme.name, picUrl);
    return signedInPage(await newSession(env, u));
  }

  const me = await userFrom(request, env);
  if (what === "signout") {
    if (me) await env.DB.prepare("delete from sessions where token_hash = ?").bind(await sha256hex(me.token)).run();
    return json({ error: null });
  }
  if (!me) return err("Signed out", 401, "not_signed_in");
  if (what === "user" && request.method === "GET") return json({ data: { user: publicUser(me) }, error: null, admin: await isAdmin(env, me.id) });
  if (what === "session") return json({ data: { session: sessionOut(me.token, me, me.expires) }, error: null, admin: await isAdmin(env, me.id) });
  if (what === "user" && request.method === "POST") {
    if (body.password != null) {
      const pw = String(body.password); if (pw.length < 6 || pw.length > 200) return err("Use a password with at least 6 characters.");
      await env.DB.prepare("update users set pass = ? where id = ?").bind(await hashPass(pw), me.id).run();
    }
    if (body.data && typeof body.data === "object") {
      let meta = {}; try { meta = JSON.parse(me.meta || "{}"); } catch (_) {}
      for (const [k, v] of Object.entries(body.data).slice(0, 20)) if (/^[a-z_]{1,30}$/.test(k)) meta[k] = typeof v === "string" ? v.slice(0, 300) : v;
      const s = JSON.stringify(meta); if (s.length > 4000) return err("Too much profile info.");
      await env.DB.prepare("update users set meta = ? where id = ?").bind(s, me.id).run(); me.meta = s;
    }
    return json({ data: { user: publicUser(me) }, error: null });
  }
  return err("Not found", 404, "not_found");
}


/* ---------------- sign-in helpers shared by Google and Facebook ---------------- */
const page = (msg, status = 200) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Meechie's World</title><body style="background:#0b0a08;color:#f0cf78;font:600 17px system-ui;display:grid;place-items:center;height:100vh;text-align:center;padding:20px"><div>${msg}<br><br><a href="/" style="color:#fff">Back to Meechie's World</a></div>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
function signedInPage(session) {
  const data = JSON.stringify(session).replace(/</g, "\\u003c");
  return new Response(`<!doctype html><meta charset="utf-8"><title>Signing in…</title><body style="background:#0b0a08;color:#f0cf78;font:600 16px system-ui;display:grid;place-items:center;height:100vh">Signing you in…<script>try{localStorage.setItem("mw-cf-session",${JSON.stringify(data)});localStorage.setItem("mw-pres-fresh","1");localStorage.removeItem("mw_bridge");localStorage.removeItem("mw_bridge_session")}catch(e){}location.replace("/")</script>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "set-cookie": "mw_fb_state=; Path=/api/cf/auth; Max-Age=0" } });
}
// Find or make the member for a proven sign-in (Google / Facebook). `key` is e.g. "gsub:<google id>" or "fbid:<facebook id>".
async function linkProvider(env, key, email, name, picture) {
  const link = await env.DB.prepare("select v from kv where k = ?").bind(key).first();
  let u = link ? await env.DB.prepare("select * from users where id = ?").bind(link.v).first() : null;
  if (u) return u;
  const h = email ? await sha256hex("meechies-world:" + email) : null;
  const owner = h ? await env.DB.prepare("select v from kv where k = ?").bind("owner-email:" + h).first() : null;
  const byEmail = email ? await env.DB.prepare("select * from users where email = ?").bind(email).first() : null;
  // bring back the member's old profile: their saved find-by-email code matches this (proven) email
  const old = h ? await env.DB.prepare("select owner from docs where coll = 'members' and json_extract(data, '$.emailHash') = ? and owner not in (select id from users) limit 1").bind(h).first() : null;
  const id = (owner && owner.v) || (byEmail && byEmail.id) || (old && old.owner) || uuid();
  u = await env.DB.prepare("select * from users where id = ?").bind(id).first();
  const st = [];
  // The provider proved this email. Anyone else who signed up with it (no proof) loses it and gets signed out,
  // and a password set on this account before it was proven is cleared, so nobody else can keep access.
  if (byEmail && byEmail.id !== id) st.push(env.DB.prepare("update users set email = null where id = ?").bind(byEmail.id), env.DB.prepare("delete from sessions where uid = ?").bind(byEmail.id));
  if (u && u.pass && !(await env.DB.prepare("select 1 from kv where (k like 'gsub:%' or k like 'fbid:%') and v = ?").bind(id).first())) st.push(env.DB.prepare("update users set pass = null where id = ?").bind(id), env.DB.prepare("delete from sessions where uid = ?").bind(id));
  if (st.length) await env.DB.batch(st);
  if (!u) {
    const meta = { full_name: String(name || "").slice(0, 30), avatar_url: picture || "" };
    await env.DB.prepare("insert into users (id, email, name, meta, created_at) values (?,?,?,?,?)").bind(id, email || null, meta.full_name, JSON.stringify(meta), new Date().toISOString()).run();
  } else if (!u.email && email) await env.DB.prepare("update users set email = ? where id = ?").bind(email, id).run();
  await env.DB.prepare("insert or replace into kv (k, v) values (?, ?)").bind(key, id).run();
  return await env.DB.prepare("select * from users where id = ?").bind(id).first();
}

/* ---------------- tables ---------------- */
const DOC_COLS = ["path", "coll", "owner", "data", "created_at", "updated_at"];
/* Collections only the server writes (2026-10-30 daily check): paid gifts come from
 * /api/coins/gift, battle gifts/likes/votes from /api/battle, the owner's phone
 * subscriptions from /api/push/subscribe, the DJ brain from /api/brain/*. Through this
 * generic door a member could otherwise insert a battlegifts doc with any amount
 * (free gifts deciding a battle), raise their own battlelikes count, plant a pushsubs
 * row to receive the owner's doorbell alerts, or seed the brain docs. Admins keep
 * the door for repairs. */
const SERVER_COLLS = ["gifts", "battlegifts", "battlelikes", "battlevotes", "pushsubs", "brain"];
/* PROFILE PHOTO LAW (Malik, 2026-11-02): posting and commenting are for
 * members with a real profile photo. Profile create/update enforcement lives
 * in lib/cf.js (checkInsert / checkUpdate); this gate covers the content
 * doors for members whose profile predates the law — their account and old
 * content stay untouched, they just add a photo before the next post. */
const POST_COLL = (coll) => coll === "posts" || /^posts\/[^/]+\/replies$/.test(coll);
async function photoGate(env, coll, uid, admin) {
  if (admin || !uid || !POST_COLL(coll)) return;
  const row = await env.DB.prepare("select data from docs where path = ?").bind("members/" + uid).first();
  let photo = ""; try { photo = JSON.parse((row && row.data) || "{}").photo || ""; } catch (_) {}
  if (!hasProfilePhoto(photo)) { const e = new RuleError("Add your profile photo before you post — no blank profile pictures on Meechie's World."); e.code = "photo_required"; throw e; }
}
/* D1 BURN FIX (2026-11-06): per-isolate memo for the two hottest read-only
 * aggregates — the plays counter table (a full scan with no possible
 * filter, re-read every 5 min by every open tab) and docs count queries
 * (the member counter, re-read every 2 min per tab). Counts may lag up to
 * the TTL; nothing else changes. bump_play clears the memo on write. */
const _qCache = new Map();
function _qGet(k, ttl) { const e = _qCache.get(k); return e && Date.now() - e.at < ttl ? e.v : undefined; }
function _qSet(k, v) { _qCache.set(k, { at: Date.now(), v }); return v; }
/* D1 BURN FIX F1 (2026-11-07, AUDIT3): the expression index serving the
 * elims leaderboard ORDER BY (see rest() below). Ensured lazily in the
 * docs_requests_kind pattern: the CASE guard keeps a malformed doc from
 * breaking creation, and a failure to create it is contained — the
 * select still runs correctly, just unscanned. */
let elimsIdxTried = false;
async function ensureElimsIndex(env) {
  if (elimsIdxTried) return; elimsIdxTried = true;
  try { await env.DB.prepare("create index if not exists docs_elims on docs (coll, (case when json_valid(data) then json_extract(data, '$.elims') end))").run(); }
  catch (_) { elimsIdxTried = false; }
}

async function rest(request, env) {
  const q = await request.json().catch(() => null);
  if (!q || typeof q !== "object") return err("Bad request");
  const me = await userFrom(request, env), uid = me && me.id;
  const F = Array.isArray(q.filters) ? q.filters.slice(0, 6) : [];
  const f = (col, op = "eq") => { const x = F.find((r) => r[0] === col && r[1] === op); return x ? x[2] : undefined; };
  const limit = Math.max(1, Math.min(+q.limit || 100, 1000));

  if (q.table === "docs") {
    if (q.op === "select") {
      const cols = String(q.select || "path,data").split(",").map((c) => c.trim()).filter((c) => DOC_COLS.includes(c));
      const where = [], args = [];
      for (const c of ["coll", "path", "owner"]) { const v = f(c); if (v !== undefined) { where.push(c + " = ?"); args.push(String(v)); } }
      // reports are private to the sender and Meechie; the phone-alert channel only to Meechie (same as the old database)
      if (!(await isAdmin(env, uid))) { where.push("(coll <> 'reports' or owner = ?)", "path <> 'site/alerts'", "coll <> 'pushsubs'", "path not like 'brain/calls/%'", "path not like 'brain/texts/%'", "path not in ('brain/amani','brain/roster','brain/bus','brain/amani-inbox','brain/amani-queue')", "(path not like 'brain/member/%' or owner = ?)"); args.push(uid || "-", uid || "-"); }
      const W = where.length ? " where " + where.join(" and ") : "";
      /* D1 BURN FIX F5 (2026-11-07, AUDIT3): the counts memo was 60 s
       * per isolate, so the member count (social.js asks every 2 min
       * per tab) re-ran a count(*) over the whole members collection
       * on ~120 memo misses an hour. It is 600 s now — the same trade
       * Malik took for plays in S3. A count display can lag up to
       * 10 min; the count itself is unchanged whenever it runs. */
      if (q.count && q.head) { const ck = "count:" + W + "|" + args.join("|"); const cv = _qGet(ck, 600000); if (cv !== undefined) return json({ data: null, count: cv, error: null }); const r = await env.DB.prepare("select count(*) n from docs" + W).bind(...args).first(); return json({ data: null, count: _qSet(ck, r ? r.n : 0), error: null }); }
      let order = " order by created_at asc";
      if (q.order && q.order.col) {
        const m = /^data->([A-Za-z0-9_]{1,40})$/.exec(q.order.col), dir = q.order.asc === false ? "desc" : "asc";
        if (m) {
          /* D1 BURN FIX F1 (2026-11-07, AUDIT3): ordering by a data field
           * made SQLite scan + sort the whole collection on every read
           * (ORDER BY json_extract cannot use docs_coll; the LIMIT caps
           * only rows returned, so a page load examined whole collections).
           * createdAt/joinedAt/at are stamped by the client at the same
           * instant the server stamps created_at, so ordering by the
           * indexed created_at column returns the same order while the
           * index serves the read (LIMIT rows examined). addedAt is NOT
           * translated: rn-sync stamps it with a synthetic release-order
           * value (1700000000000 + i*1000), not the insert instant, so
           * its order is the radio's release order and must stay — the
           * tracks collection is ~150 rows, so leaving it scanned costs
           * ~nothing. elims (a true ranking field, no same-instant
           * column) keeps data ordering behind a json_valid CASE guard
           * — the old form threw "malformed JSON" on a single bad doc —
           * served by the docs_elims expression index (ensured below).
           * Any other field keeps the old form. One known placement
           * nuance, proved in the fix record: a doc missing the order
           * field used to sort last and now sorts at its true
           * chronological position; docs carrying the field keep their
           * exact relative order. */
          if (m[1] === "elims") { order = ` order by (case when json_valid(data) then json_extract(data, '$.elims') end) ${dir}`; await ensureElimsIndex(env); }
          else if (["createdAt", "joinedAt", "at"].includes(m[1])) order = ` order by created_at ${dir}`;
          else order = ` order by json_extract(data, '$.${m[1]}') is null, json_extract(data, '$.${m[1]}') ${dir}`;
        }
        else if (["created_at", "updated_at", "path"].includes(q.order.col)) order = ` order by ${q.order.col} ${dir}`;
      }
      const { results } = await env.DB.prepare("select " + (cols.length ? cols.join(",") : "path,data") + " from docs" + W + order + " limit ?").bind(...args, limit).all();
      return json({ data: results.map(parse), error: null });
    }
    if (q.op === "insert") {
      const rows = Array.isArray(q.values) ? q.values : [q.values];
      if (rows.length !== 1) return err("One at a time.");
      const r = rows[0] || {}, path = String(r.path || ""), coll = String(r.coll || "");
      if (coll === "gifts") throw new RuleError("Gifts are paid with coins. Update the page and try again."); // gifts only come from /api/coins/gift (paid)
      if (SERVER_COLLS.includes(coll) && !(await isAdmin(env, uid))) throw new RuleError("That isn't allowed.");
      const insAdmin = await isAdmin(env, uid);
      checkInsert(path, coll, r.data, uid, insAdmin);
      await photoGate(env, coll, uid, insAdmin);
      r.data = await leadLock(env, path, r.data); /* mwLeadLock */
      r.data = await corpseGuard(env, path, r.data); /* mwCorpseGuard */
      const now = new Date().toISOString();
      /* D1 WRITE CUT (2026-11-12): the insert runs on its own first —
       * on a duplicate the old batch still landed its changes row (a
       * wake-up for a write that never happened). The changes row (and
       * the tracks version bump) now land only when the doc did. */
      const insRes = await env.DB.prepare("insert or ignore into docs (path, coll, owner, data, created_at, updated_at) values (?,?,?,?,?,?)").bind(path, coll, uid, JSON.stringify(r.data), now, now).run();
      if (!insRes.meta.changes) return err("That already exists.", 409, "duplicate");
      const insStmts = [change(env, "docs", path, coll)];
      if (coll === "tracks") insStmts.push(bumpTracksVersion(env)); /* F3: library version stamp */
      await env.DB.batch(insStmts);
      if (Math.random() < 0.02) await env.DB.prepare("delete from changes where at < ?").bind(Date.now() - 864e5).run();
      return json({ data: null, error: null }, 201);
    }
    if (q.op === "delete") {
      const path = f("path"); if (typeof path !== "string") return err("Say which one.");
      const row = await env.DB.prepare("select owner, coll from docs where path = ?").bind(path).first();
      if (!row) return json({ data: null, error: null });
      if (!uid || !((row.owner === uid && row.coll !== "members" && !SERVER_COLLS.includes(row.coll)) || (await isAdmin(env, uid)))) throw new RuleError("You can only delete your own.");
      const delStmts = [env.DB.prepare("delete from docs where path = ?").bind(path), change(env, "docs", path, row.coll)];
      if (row.coll === "tracks") delStmts.push(bumpTracksVersion(env)); /* F3: library version stamp */
      await env.DB.batch(delStmts);
      return json({ data: null, error: null });
    }
  }

  if (q.table === "dms") {
    if (!uid) return err("Sign in first.", 401, "not_signed_in");
    if (q.op === "select") {
      const { results } = await env.DB.prepare("select * from (select * from dms where sender = ? union all select * from dms where recipient = ? and sender <> ?) order by created_at desc limit ?").bind(uid, uid, uid, Math.min(limit, 800)).all();
      return json({ data: results, error: null });
    }
    if (q.op === "insert") {
      const r = (Array.isArray(q.values) ? q.values[0] : q.values) || {};
      const to = String(r.recipient || ""), body = String(r.body || "");
      if (!UUID.test(to) || to === uid) return err("You can't message that person.");
      if (!body.trim() || body.length > 20000) return err("Type a message first.");
      if (!(await take(env, "dm:" + uid, 60, 40))) return err("Slow down a little — too many messages in a minute.", 429, "rate_limited");
      const now = new Date().toISOString();
      const res = await env.DB.batch([
        env.DB.prepare("insert into dms (sender, recipient, body, created_at) values (?,?,?,?)").bind(uid, to, body, now),
        change(env, "dms", null, null, uid, to),
      ]);
      return json({ data: [{ id: res[0].meta.last_row_id, sender: uid, recipient: to, body, created_at: now, read_at: null }], error: null }, 201);
    }
    if (q.op === "update") {
      if (f("recipient") !== uid) throw new RuleError("You can only mark your own messages as read.");
      const sender = f("sender"); const now = new Date().toISOString();
      const sql = "update dms set read_at = ? where recipient = ? and read_at is null" + (typeof sender === "string" ? " and sender = ?" : "");
      const st = env.DB.prepare(sql); const b = typeof sender === "string" ? st.bind(now, uid, sender) : st.bind(now, uid);
      await env.DB.batch([b, change(env, "dms", null, null, typeof sender === "string" ? sender : uid, uid)]);
      return json({ data: null, error: null });
    }
    if (q.op === "delete") {
      // either party may delete a DM row they are part of — disappearing messages use this
      // to remove their expired copies for real. Nobody can delete anyone else's mail.
      const id = f("id");
      if (typeof id !== "number" && typeof id !== "string") return err("Which message?");
      const row = await env.DB.prepare("select sender, recipient from dms where id = ?").bind(+id).first();
      if (!row) return json({ data: null, error: null });
      if (row.sender !== uid && row.recipient !== uid) throw new RuleError("That isn't your message.");
      await env.DB.batch([
        env.DB.prepare("delete from dms where id = ?").bind(+id),
        change(env, "dms", null, null, row.sender, row.recipient),
      ]);
      return json({ data: null, error: null });
    }
  }

  if (q.table === "admins" && q.op === "select") {
    const one = f("user_id");
    const { results } = one !== undefined ? await env.DB.prepare("select user_id from admins where user_id = ?").bind(String(one)).all() : await env.DB.prepare("select user_id from admins limit ?").bind(limit).all();
    return json({ data: results, error: null });
  }
  if (q.table === "plays" && q.op === "select") {
    const ck = "plays:" + Math.min(limit, 2000); const cv = _qGet(ck, 600000); if (cv !== undefined) return json({ data: cv, error: null });
    const { results } = await env.DB.prepare("select id, n from plays limit ?").bind(Math.min(limit, 2000)).all();
    return json({ data: _qSet(ck, results), error: null });
  }
  return err("That isn't allowed.", 403, "permission_denied");
}

async function rpc(request, env) {
  const { name, args = {} } = (await request.json().catch(() => ({}))) || {};
  const me = await userFrom(request, env), uid = me && me.id;
  if (name === "set_doc" || name === "merge_doc") {
    if (!uid) return err("Sign in first.", 401, "not_signed_in");
    const path = String(args.p_path || ""), admin = await isAdmin(env, uid);
    const row = await env.DB.prepare("select * from docs where path = ?").bind(path).first();
    const now = new Date().toISOString();
    if (!row) {
      if (name === "merge_doc") return err("That item no longer exists.", 404, "not_found");
      const coll = String(args.p_coll || "");
      if (coll === "gifts") throw new RuleError("Gifts are paid with coins.");
      if (SERVER_COLLS.includes(coll) && !admin) throw new RuleError("That isn't allowed.");
      checkInsert(path, coll, args.p_data, uid, admin);
      await photoGate(env, coll, uid, admin);
      let freshData = await leadLock(env, path, args.p_data); /* mwLeadLock */
      freshData = await corpseGuard(env, path, freshData); /* mwCorpseGuard */
      const setStmts = [env.DB.prepare("insert into docs (path, coll, owner, data, created_at, updated_at) values (?,?,?,?,?,?)").bind(path, coll, uid, JSON.stringify(freshData), now, now), change(env, "docs", path, coll)];
      if (coll === "tracks") setStmts.push(bumpTracksVersion(env)); /* F3: library version stamp */
      await env.DB.batch(setStmts);
      return json({ data: null, error: null });
    }
    /* DJ BATTLES gate (2026-10-29): while a battle is live, the battler on
     * turn writes performance fields through this door. Admins (Malik)
     * skip this branch entirely — owner writes always win, battle or not —
     * and when no battle is live nothing below runs, so the gate is
     * exactly today's behavior. The turn check reads the STORED doc. */
    if (path === "radio/dj" && !admin) {
      let storedB = null; try { storedB = JSON.parse(row.data || "{}"); } catch (_) {}
      const bt = storedB && storedB.battle;
      if (bt && bt.on && bt.phase === "live" && bt.id && bt.turn === uid && ((bt.p1 && bt.p1.uid === uid) || (bt.p2 && bt.p2.uid === uid))) {
        if (Date.now() - (+bt.lastWrite || 0) < 1500) return json({ data: null, error: null }); // same 1.5s relay throttle: a flooded write is a quiet no-op
        const src = name === "set_doc" ? (args.p_data || {}) : (args.p_patch || {});
        let bNext = battleMergePerf(storedB, src && typeof src === "object" ? src : {});
        bNext = await corpseGuard(env, path, bNext); /* mwCorpseGuard */
        if (JSON.stringify(bNext) === (row.data || "")) return json({ data: null, error: null }); /* D1 WRITE CUT (2026-11-12): unchanged payload — no doc write, no changes row */
        await env.DB.batch([env.DB.prepare("update docs set data = ?, updated_at = ? where path = ?").bind(JSON.stringify(bNext), now, path), change(env, "docs", path, row.coll)]);
        return json({ data: null, error: null });
      }
    }
    if (SERVER_COLLS.includes(row.coll) && !admin) throw new RuleError("That isn't allowed.");
    let next;
    if (name === "set_doc") next = args.p_data;
    else { const patch = args.p_patch; if (!patch || typeof patch !== "object" || Array.isArray(patch)) return err("Bad change."); next = { ...JSON.parse(row.data || "{}"), ...patch }; }
    checkUpdate(row, next, uid, admin);
    next = await leadLock(env, path, next); /* mwLeadLock */
    next = await corpseGuard(env, path, next); /* mwCorpseGuard */
    /* D1 WRITE CUT (2026-11-12): an update whose payload is byte-
     * identical to the stored doc changes nothing any client can see —
     * skip the doc write AND its changes row (the wake-up every open
     * tab would otherwise chase to re-read the same bytes). */
    if (JSON.stringify(next) === (row.data || "")) return json({ data: null, error: null });
    const updStmts = [env.DB.prepare("update docs set data = ?, updated_at = ? where path = ?").bind(JSON.stringify(next), now, path), change(env, "docs", path, row.coll)];
    if (path.startsWith("tracks/")) updStmts.push(bumpTracksVersion(env)); /* F3: library version stamp */
    await env.DB.batch(updStmts);
    return json({ data: null, error: null });
  }
  if (name === "bump_play") {
    const id = String(args.p_id || "");
    if (!uid || !/^[A-Za-z0-9:_-]{1,80}$/.test(id)) return json({ data: null, error: null });
    const day = new Date().toISOString().slice(0, 10);
    const r = await env.DB.prepare("insert or ignore into plays_seen (uid, id, day) values (?,?,?)").bind(uid, id, day).run();
    if (r.meta.changes) {
      await env.DB.prepare("insert into plays (id, n, updated_at) values (?, 1, ?) on conflict(id) do update set n = n + 1, updated_at = excluded.updated_at").bind(id, new Date().toISOString()).run();
      /* D1 BURN FIX F4 (2026-11-07, AUDIT3): the old code cleared the
       * whole per-isolate memo here, wiping the counts memo too and
       * forcing a fresh full plays scan on the next select. The payload
       * after a bump is the same rows with this id's count +1, so update
       * every cached plays table in place instead — and never touch the
       * counts memo. A fresh scan returns rows in rowid order, so a new
       * id (highest rowid) appends at the end — but only when the cached
       * table is under its limit, since a full cached table would not
       * have included it either. */
      for (const [k, e] of _qCache) {
        if (!k.startsWith("plays:")) continue;
        const rows = e.v, lim = +k.slice(6) || 2000;
        const row = rows.find((x) => x && x.id === id);
        if (row) row.n = (+row.n || 0) + 1;
        else if (rows.length < lim) rows.push({ id, n: 1 });
      }
    }
    return json({ data: null, error: null });
  }
  return err("Unknown action", 404, "not_found");
}

/* ---------------- live refresh: "what changed since N?" ---------------- */
/* Live rooms ride along with the regular "anything new?" check (one request instead of two):
 * the phone says which rooms it's in, its "presence" (who it is, what it's doing) and any messages to send;
 * it gets back who else is in each room and the messages since last time. Used for Live video set-up,
 * battles, games and "online now" — free, no Supabase needed. */
const ROOM_RE = /^[\w:.-]{1,80}$/, PEER_RE = /^[\w-]{4,64}$/;
async function rooms(env, uid, R) {
  const out = {}, now = Date.now(), st = [];
  const list = Object.entries(R && typeof R === "object" ? R : {}).filter(([n, r]) => ROOM_RE.test(n) && r && PEER_RE.test(String(r.peer || ""))).slice(0, 8);
  for (const [name, r] of list) {
    if (r.leave) { st.push(env.DB.prepare("delete from room_peers where room = ? and peer = ?").bind(name, r.peer)); continue; }
    if (r.p !== undefined) { const p = JSON.stringify(r.p ?? {}); if (p.length <= 2000) st.push(env.DB.prepare("insert into room_peers (room, peer, uid, p, at) values (?,?,?,?,?) on conflict(room, peer) do update set uid = excluded.uid, p = excluded.p, at = excluded.at").bind(name, r.peer, uid, p, now)); }
    for (const m of (Array.isArray(r.send) ? r.send : []).slice(0, 30)) {
      const ev = String(m.ev || ""), payload = JSON.stringify(m.payload ?? null);
      if (/^[\w.-]{1,40}$/.test(ev) && payload.length <= 16000) st.push(env.DB.prepare("insert into room_msgs (room, peer, ev, payload, at) values (?,?,?,?,?)").bind(name, r.peer, ev, payload, now));
    }
  }
  if (st.length) await env.DB.batch(st);
  if (Math.random() < 0.03) await env.DB.batch([env.DB.prepare("delete from room_msgs where at < ?").bind(now - 120000), env.DB.prepare("delete from room_peers where at < ?").bind(now - 120000)]);
  for (const [name, r] of list) {
    if (r.leave) continue;
    const peers = (await env.DB.prepare("select peer, uid, p from room_peers where room = ? and at > ? limit 300").bind(name, now - 45000).all()).results || [];
    const since = Math.max(0, +r.since || 0);
    const top = (await env.DB.prepare("select max(id) m from room_msgs where room = ?").bind(name).first()) || {};
    const msgs = since ? ((await env.DB.prepare("select id, peer, ev, payload from room_msgs where room = ? and id > ? and at > ? order by id limit 100").bind(name, since, now - 120000).all()).results || []) : [];
    out[name] = { peers: peers.map((x) => ({ peer: x.peer, uid: x.uid, p: JSON.parse(x.p || "{}") })), msgs: msgs.map((m) => ({ id: m.id, peer: m.peer, ev: m.ev, payload: JSON.parse(m.payload || "null") })), last: top.m || 0 };
  }
  return out;
}
async function changes(request, env) {
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  const raw = body.since !== undefined ? body.since : new URL(request.url).searchParams.get("since"); const since = raw === null || raw === undefined || raw === "" ? -1 : Math.max(0, +raw || 0);
  const me = await userFrom(request, env), uid = (me && me.id) || "-";
  const roomOut = body.rooms ? await rooms(env, me ? me.id : null, body.rooms) : undefined;
  const res = await changesRows(env, since, uid);
  if (roomOut) { const j = await res.json(); j.rooms = roomOut; return json(j); }
  return res;
}
async function changesRows(env, since, uid) {
  const top = await env.DB.prepare("select max(seq) s from changes").first();
  const last = (top && top.s) || 0;
  if (since < 0 || since >= last) return json({ seq: last, rows: [] }); // first check just says where things are
  const { results } = await env.DB.prepare("select seq, tbl, path, coll from changes where seq > ? and (tbl <> 'dms' or a = ? or b = ?) order by seq limit 200").bind(since, uid, uid).all();
  return json({ seq: last, rows: results });
}

/* ---------------- uploads (Cloudflare KV, free) ---------------- */
const MAX = 25 * 1024 * 1024;
async function upload(parts, request, env) {
  const bucket = parts[0], path = parts.slice(1).join("/");
  if (!["media", "assets"].includes(bucket) || !/^[A-Za-z0-9._/-]{3,200}$/.test(path) || path.includes("..")) return err("Bad file name.");
  if (!env.MEDIA) return err("File storage isn't connected yet.", 503, "not_ready");
  const me = await userFrom(request, env); if (!me) return err("Sign in first.", 401, "not_signed_in");
  const admin = await isAdmin(env, me.id);
  if (bucket === "assets" ? !admin : !(path.split("/")[0] === me.id || admin)) throw new RuleError("You can only change your own files.");
  const key = bucket + "/" + path;
  if (request.method === "DELETE") { await env.MEDIA.delete(key); return json({ error: null }); }
  if (request.method !== "POST" && request.method !== "PUT") return err("Not allowed", 405);
  const type = request.headers.get("content-type") || "application/octet-stream";
  if (bucket === "media" && (!/^(audio|image|video)\//i.test(type) || /svg|xml|html|javascript/i.test(type))) return err("That file type isn't supported."); // no SVG/HTML: they could run code on the site
  const len = +request.headers.get("content-length") || 0; if (len > MAX) return err("That file is over 25 MB. Post a shorter clip.", 413);
  if (!admin && !(await take(env, "up:" + me.id, 86400, 60))) return err("Upload limit reached for today. Try again tomorrow.", 429, "rate_limited");
  const buf = await request.arrayBuffer(); if (buf.byteLength > MAX) return err("That file is over 25 MB. Post a shorter clip.", 413);
  await env.MEDIA.put(key, buf, { metadata: { type, size: buf.byteLength } });
  return json({ Key: key, error: null });
}

/* ---------------- one-time move from the old database ---------------- */
async function doImport(request, env) {
  const key = request.headers.get("x-import-key") || "";
  if ((await sha256hex(key)) !== IMPORT_HASH) return err("Not allowed", 403);
  if (await env.DB.prepare("select 1 from kv where k = 'import_done'").first()) return err("Already moved.", 409);
  const b = await request.json().catch(() => ({}));
  const st = [];
  for (const d of (Array.isArray(b.docs) ? b.docs : []).slice(0, 500)) {
    if (!d || typeof d.path !== "string" || typeof d.coll !== "string") continue;
    st.push(env.DB.prepare("insert or ignore into docs (path, coll, owner, data, created_at, updated_at) values (?,?,?,?,?,?)").bind(d.path, d.coll, d.owner || null, JSON.stringify(d.data || {}), d.created_at || new Date().toISOString(), d.updated_at || d.created_at || new Date().toISOString()));
  }
  for (const m of (Array.isArray(b.dms) ? b.dms : []).slice(0, 500)) {
    if (!m || !UUID.test(m.sender || "") || !UUID.test(m.recipient || "")) continue;
    st.push(env.DB.prepare("insert or ignore into dms (id, sender, recipient, body, created_at, read_at) values (?,?,?,?,?,?)").bind(+m.id, m.sender, m.recipient, String(m.body || ""), m.created_at, m.read_at || null));
  }
  for (const p of (Array.isArray(b.plays) ? b.plays : []).slice(0, 2000)) if (p && typeof p.id === "string") st.push(env.DB.prepare("insert or ignore into plays (id, n, updated_at) values (?,?,?)").bind(p.id, +p.n || 0, p.updated_at || null));
  for (const a of (Array.isArray(b.admins) ? b.admins : [])) if (UUID.test(a || "")) st.push(env.DB.prepare("insert or ignore into admins (user_id) values (?)").bind(a));
  for (const o of (Array.isArray(b.owners) ? b.owners : [])) if (o && /^[0-9a-f]{64}$/.test(o.h || "") && UUID.test(o.id || "")) st.push(env.DB.prepare("insert or ignore into kv (k, v) values (?, ?)").bind("owner-email:" + o.h, o.id));
  if (b.done) st.push(env.DB.prepare("insert or ignore into kv (k, v) values ('import_done', ?)").bind(new Date().toISOString()));
  for (let i = 0; i < st.length; i += 100) await env.DB.batch(st.slice(i, i + 100));
  const n = await env.DB.prepare("select (select count(*) from docs) d, (select count(*) from dms) m").first();
  return json({ ok: true, wrote: st.length, docs: n.d, dms: n.m });
}
