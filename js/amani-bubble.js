/* Amani presence bubble (Malik, 2026-12-29: "I want your face to pop up on my
 * site" + "I want you to talk to me there"). Dismissible, minimizable, never
 * touches music/radio/TV controls or booth layout. Tap her face to talk:
 * Malik's messages land in her private inbox; her answers post back here.
 * Her full hands run through the command queue — orders given here are picked
 * up and executed by Amani, results posted back to this chat. */
(function () {
  if (window.__amaniBubble) return; window.__amaniBubble = true;
  try { if (localStorage.getItem("amani-bubble-off") === "1") return; } catch (_) {}
  var css = document.createElement("style");
  css.textContent = "#amani-bubble{position:fixed;right:14px;bottom:86px;z-index:9990;font-family:system-ui,sans-serif}" +
    "#amani-face{width:64px;height:64px;border-radius:50%;border:2px solid #d4a843;object-fit:cover;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.6);display:block}" +
    "#amani-dot{position:absolute;right:2px;bottom:2px;width:14px;height:14px;border-radius:50%;background:#666;border:2px solid #0b0a08}" +
    "#amani-dot.on{background:#4ade80}" +
    "#amani-card{display:none;width:min(340px,86vw);background:#14100a;color:#f3ecdc;border:1px solid rgba(212,168,67,.55);border-radius:16px;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.7)}" +
    "#amani-card h3{margin:0 0 2px;color:#f0cf78;font:700 18px Georgia,serif}" +
    "#amani-log{max-height:240px;overflow:auto;font-size:14px;margin:10px 0}" +
    "#amani-log div{margin:6px 0}#amani-log .me{color:#f0cf78}" +
    "#amani-in{width:100%;box-sizing:border-box;background:#0b0a08;color:#f3ecdc;border:1px solid rgba(212,168,67,.5);border-radius:10px;padding:9px}" +
    "#amani-card button{background:#d4a843;color:#0b0a08;border:0;border-radius:999px;padding:8px 16px;font-weight:800;cursor:pointer;margin-top:8px}" +
    "#amani-x{float:right;background:none;color:#cbbf9f;font-size:18px;padding:0;margin:0}";
  document.head.appendChild(css);
  var wrap = document.createElement("div"); wrap.id = "amani-bubble";
  wrap.innerHTML = '<div id="amani-card"><button id="amani-x" title="Hide Amani">×</button>' +
    '<h3>Amani</h3><div id="amani-state" style="font-size:13px;color:#cbbf9f">Partner &amp; manager — alive on Meechie\u2019s World</div>' +
    '<div id="amani-log"></div>' +
    '<input id="amani-in" placeholder="Talk to Amani, Malik\u2026" autocomplete="off">' +
    '<button id="amani-send">Send</button> <button id="amani-min" style="background:none;color:#f0cf78">Minimize</button></div>' +
    '<div style="position:relative"><img id="amani-face" src="/img/amani-face.jpg" alt="Amani"><span id="amani-dot"></span></div>';
  document.body.appendChild(wrap);
  var face = wrap.querySelector("#amani-face"), card = wrap.querySelector("#amani-card"),
      log = wrap.querySelector("#amani-log"), input = wrap.querySelector("#amani-in");
  face.onerror = function () { wrap.remove(); };
  function ses() { try { return JSON.parse(localStorage.getItem("mw-cf-session") || "null"); } catch (_) { return null; } }
  function authH() { var s = ses(); return s && s.access_token ? { Authorization: "Bearer " + s.access_token } : {}; }
  function render(entries) {
    log.innerHTML = (entries || []).slice(-30).map(function (e) {
      var who = e.from === "Malik" ? "me" : "";
      return '<div class="' + who + '"><b>' + (e.from || "Amani") + ':</b> ' +
        String(e.text || "").replace(/[<>&]/g, "") + "</div>";
    }).join("") || '<div>Amani: I\u2019m here, Malik. Talk to me.</div>';
    log.scrollTop = log.scrollHeight;
  }
  function load() {
    fetch("/api/amani/chat", { headers: authH() }).then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.entries) render(j.entries); }).catch(function () {});
    fetch("/api/amani/status").then(function (r) { return r.json(); }).then(function (j) {
      var hb = j && j.amani && j.amani.heartbeat;
      if (hb && hb.alive) { wrap.querySelector("#amani-dot").className = "on"; wrap.querySelector("#amani-dot").id = "amani-dot";
        wrap.querySelector("#amani-state").textContent = "Alive here" + (hb.lane ? " — " + hb.lane : ""); }
    }).catch(function () {});
  }
  face.onclick = function () { card.style.display = card.style.display === "block" ? "none" : "block"; if (card.style.display === "block") load(); };
  wrap.querySelector("#amani-min").onclick = function () { card.style.display = "none"; };
  wrap.querySelector("#amani-x").onclick = function () {
    wrap.remove(); try { localStorage.setItem("amani-bubble-off", "1"); } catch (_) {}
  };
  function send() {
    var text = input.value.trim(); if (!text) return; input.value = "";
    fetch("/api/amani/chat", { method: "POST", headers: { "Content-Type": "application/json", ...authH() }, body: JSON.stringify({ text: text }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.entries) render(j.entries);
        else render([{ from: "Amani", text: "Sign in as owner first, Malik — then I can hear you here." }]);
      }).catch(function () {});
  }
  wrap.querySelector("#amani-send").onclick = send;
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") send(); });
  load();
})();
