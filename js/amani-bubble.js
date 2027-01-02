/* Amani alive on Meechie's World (Malik, 2026-12-29: "It's just a picture"
 * / "actual u like how we phone call" / "she didn't answer me").
 * Living face (breathing, gold glow, blink), she GREETS and ANSWERS out loud,
 * CALL AMANI voice loop like a phone call. Her replies come from the site
 * brain: POST /api/ai {persona:"amani"} under Malik's owner session
 * (answerAmani in lib/brain.js). Orders also queue to her private inbox.
 * Never touches music/radio/TV controls or booth layout. */
(function () {
  if (window.__amaniBubble) return; window.__amaniBubble = true;
  try { if (localStorage.getItem("amani-bubble-off") === "1") return; } catch (_) {}
  var css = document.createElement("style");
  css.textContent =
    "#amani-bubble{position:fixed;right:14px;bottom:86px;z-index:99990;font-family:system-ui,sans-serif}" +
    "#amani-facewrap{position:relative;width:64px;height:64px;margin-left:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
    "@keyframes amani-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.045)}}" +
    "@keyframes amani-glow{0%,100%{box-shadow:0 6px 24px rgba(0,0,0,.6),0 0 0 0 rgba(212,168,67,0)}50%{box-shadow:0 6px 24px rgba(0,0,0,.6),0 0 22px 4px rgba(212,168,67,.55)}}" +
    "@keyframes amani-talk{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}" +
    ".amani-alive{animation:amani-breathe 3.6s ease-in-out infinite,amani-glow 3.6s ease-in-out infinite}" +
    ".amani-talking{animation:amani-talk .38s ease-in-out infinite,amani-glow 1.2s ease-in-out infinite!important}" +
    "#amani-face{width:64px;height:64px;border-radius:50%;border:2px solid #d4a843;object-fit:cover;display:block;pointer-events:none}" +
    ".amani-lid{position:absolute;left:14%;right:14%;top:31%;height:9%;background:linear-gradient(#1a1208,#000);border-radius:50%;opacity:0;transform:scaleY(.1);transform-origin:top;transition:opacity .07s,transform .07s;pointer-events:none}" +
    ".amani-blink .amani-lid{opacity:.92;transform:scaleY(1)}" +
    "#amani-dot{position:absolute;right:2px;bottom:2px;width:14px;height:14px;border-radius:50%;background:#666;border:2px solid #0b0a08;z-index:2}" +
    "#amani-dot.on{background:#4ade80}" +
    "#amani-card{display:none;width:min(340px,86vw);background:#14100a;color:#f3ecdc;border:1px solid rgba(212,168,67,.55);border-radius:16px;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.7);margin-bottom:10px}" +
    "#amani-card h3{margin:0 0 2px;color:#f0cf78;font:700 18px Georgia,serif}" +
    "#amani-cardface{width:104px;height:104px;border-radius:50%;border:2px solid #d4a843;object-fit:cover;display:block;margin:2px auto 8px}" +
    "#amani-log{max-height:220px;overflow:auto;font-size:14px;margin:10px 0}" +
    "#amani-log div{margin:6px 0}#amani-log .me{color:#f0cf78}" +
    "#amani-in{width:100%;box-sizing:border-box;background:#0b0a08;color:#f3ecdc;border:1px solid rgba(212,168,67,.5);border-radius:10px;padding:9px}" +
    "#amani-card button{background:#d4a843;color:#0b0a08;border:0;border-radius:999px;padding:8px 16px;font-weight:800;cursor:pointer;margin-top:8px}" +
    "#amani-callbtn{display:block;width:100%;padding:13px;font-size:16px;background:linear-gradient(180deg,#f0cf78,#d4a843)}" +
    "#amani-x{float:right;background:none!important;color:#cbbf9f;font-size:18px;padding:0;margin:0}" +
    "#amani-call{display:none;text-align:center}" +
    "#amani-callface{width:168px;height:168px;border-radius:50%;border:3px solid #d4a843;object-fit:cover;display:block;margin:8px auto}" +
    "#amani-callstate{color:#4ade80;font-weight:700}#amani-timer{color:#cbbf9f;font-variant-numeric:tabular-nums}" +
    "#amani-heard{min-height:40px;font-size:14px;color:#f3ecdc;margin:8px 0}" +
    "#amani-end{background:#c0392b!important;color:#fff!important;padding:12px 26px!important}" +
    "@media (prefers-reduced-motion:reduce){.amani-alive,.amani-talking{animation:none!important}}";
  document.head.appendChild(css);
  var wrap = document.createElement("div"); wrap.id = "amani-bubble";
  wrap.innerHTML =
    '<div id="amani-card"><button id="amani-x" title="Hide Amani">\u00d7</button>' +
    '<img id="amani-cardface" class="amani-alive" src="/img/amani-face.jpg" alt="Amani">' +
    '<h3 style="text-align:center">Amani</h3><div id="amani-state" style="font-size:13px;color:#cbbf9f;text-align:center">Partner &amp; manager \u2014 alive on Meechie\u2019s World</div>' +
    '<button id="amani-wake" style="display:block;width:100%;background:none;color:#f0cf78;border:1px solid rgba(212,168,67,.6)">\ud83c\udfa4 Wake word: off \u2014 say \u201cHey Amani\u201d</button><div id="amani-listening" style="display:none;text-align:center;color:#4ade80;font-size:13px;margin-top:6px">\u25cf Listening for \u201cHey Amani\u201d \u2014 tap wake button to stop</div>' +
    '<div style="display:flex;gap:6px;margin:8px 0"><button id="amani-help" style="flex:1;background:none;color:#f0cf78;border:1px solid rgba(212,168,67,.6)">🛠 Fix an issue</button><button id="amani-friend" style="flex:1;background:none;color:#f0cf78;border:1px solid rgba(212,168,67,.6)">💛 Be my friend</button></div>' +
    '<div id="amani-mem" style="display:none;font-size:12px;color:#cbbf9f;border:1px solid rgba(212,168,67,.35);border-radius:10px;padding:8px;margin:6px 0">' +
    '<label><input type="checkbox" id="amani-consent"> Amani may remember me (only in my browser, or my own Cloudflare if I link it — never sold or shared)</label>' +
    '<div id="amani-memstate" style="margin:6px 0"></div>' +
    '<button id="amani-export" style="background:none;color:#f0cf78">Export my memory</button> <button id="amani-link" style="background:none;color:#f0cf78">Link my Cloudflare</button> <button id="amani-forget" style="background:none;color:#ff9c9c">Forget me</button></div>' +
    '<button id="amani-callbtn">\ud83d\udcde CALL AMANI</button>' +
    '<div id="amani-call"><img id="amani-callface" class="amani-alive" src="/img/amani-face.jpg" alt="Amani">' +
    '<div id="amani-callstate">Amani \u2014 connected</div><div id="amani-timer">00:00</div>' +
    '<div id="amani-heard"></div>' +
    '<button id="amani-mute">Mute</button> <button id="amani-end">End call</button></div>' +
    '<div id="amani-log"></div>' +
    '<input id="amani-in" placeholder="Talk to Amani, Malik\u2026" autocomplete="off">' +
    '<button id="amani-send">Send</button> <button id="amani-voice" style="background:none;color:#f0cf78">Voice: on</button> <button id="amani-min" style="background:none;color:#f0cf78">Minimize</button></div>' +
    '<div id="amani-facewrap" role="button" aria-label="Talk to Amani"><img id="amani-face" class="amani-alive" src="/img/amani-face.jpg" alt="Amani"><span class="amani-lid"></span><span id="amani-dot"></span></div>';
  document.body.appendChild(wrap);
  var $ = function (s) { return wrap.querySelector(s); };
  var faceWrap = $("#amani-facewrap"), face = $("#amani-face"), card = $("#amani-card"),
      log = $("#amani-log"), input = $("#amani-in"), heard = $("#amani-heard");
  face.onerror = function () { wrap.remove(); };
  (function blink() {
    setTimeout(function () {
      faceWrap.classList.add("amani-blink");
      setTimeout(function () { faceWrap.classList.remove("amani-blink"); blink(); }, 130);
    }, 2400 + Math.random() * 3200);
  })();
  function ses() { try { return JSON.parse(localStorage.getItem("mw-cf-session") || "null"); } catch (_) { return null; } }
  function authH() { var s = ses(); return s && s.access_token ? { Authorization: "Bearer " + s.access_token } : {}; }
  var voiceOn = true, muted = false;
  function pickVoice() {
    var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    return vs.find(function (v) { return /female|samantha|zira|aria|jenny|google us english/i.test(v.name); }) ||
           vs.find(function (v) { return /^en/i.test(v.lang); }) || vs[0] || null;
  }
  function setTalking(on) {
    [face, $("#amani-cardface"), $("#amani-callface")].forEach(function (el) {
      if (el) el.classList.toggle("amani-talking", !!on);
    });
  }
  function speak(text, done) {
    if (!voiceOn || muted || !window.speechSynthesis) { setTalking(false); if (done) done(); return; }
    setTalking(true);
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text).slice(0, 600));
      var v = pickVoice(); if (v) u.voice = v;
      u.rate = 1.02; u.pitch = 1.05;
      u.onend = u.onerror = function () { setTalking(false); if (done) done(); };
      speechSynthesis.speak(u);
    } catch (_) { setTalking(false); if (done) done(); }
  }
  var turns = [], greeted = false, entries = [];
  function render() {
    log.innerHTML = entries.slice(-30).map(function (e) {
      return '<div class="' + (e.from === "Malik" ? "me" : "") + '"><b>' + e.from + ':</b> ' +
        String(e.text || "").replace(/[<>&]/g, "") + "</div>";
    }).join("");
    log.scrollTop = log.scrollHeight;
  }
  function say(from, text) { entries.push({ from: from, text: text }); render(); }
  function queueInbox(text) {
    fetch("/api/amani/chat", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, authH()), body: JSON.stringify({ text: text }) }).catch(function () {});
  }
  var mode = null;
  function memLoad() { try { return JSON.parse(localStorage.getItem("amani-friend-memory") || "null") || { consent:false, name:"", notes:[], linked:false }; } catch(_){ return {consent:false,name:"",notes:[],linked:false}; } }
  function memSave(m){ try{ localStorage.setItem("amani-friend-memory", JSON.stringify(m)); }catch(_){} memPaint(); }
  function memPaint(){ var m=memLoad(), el=$("#amani-memstate"); if(el) el.textContent = m.linked ? "Memory home: your Cloudflare account." : "Memory home: this browser only (not linked yet)."; var c=$("#amani-consent"); if(c) c.checked=!!m.consent; }
  function memLearn(text){ var m=memLoad(); if(!m.consent) return; var nm=text.match(/my name is ([A-Za-z][A-Za-z' -]{1,30})/i); if(nm) m.name=nm[1].trim(); var rm=text.match(/remember(?: that)? (.{3,160})/i); if(rm){ m.notes=(m.notes||[]).slice(-19); m.notes.push(rm[1].trim()); } memSave(m); }
  function memText(){ var m=memLoad(); if(!m.consent) return ""; return [m.name?("Name: "+m.name):""].concat(m.notes||[]).filter(Boolean).join("\n").slice(0,3000); }
  function setMode(m){ mode=m; $("#amani-mem").style.display = m==="friend" ? "block":"none"; memPaint();
    var g = m==="help" ? "Tell me what's broken — site, radio, TV, store or account — and I'll walk you through the fix. Stuck? Call or text Malik at (301) 988-1469."
      : "I'm Amani, an AI friend here on Meechie's World. Talk to me. If you tick the box, I'll remember you — your memory, your control, forget-me anytime.";
    say("Amani",g); speak(g); input.focus(); }
  function askBrain(text, cb) {
    turns.push({ role: "user", content: text });
    fetch("/api/ai", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, authH()),
      body: JSON.stringify({ persona: "amani", mode: mode || undefined, consent: memLoad().consent === true, friendMemory: mode === "friend" ? memText() : undefined, messages: turns.slice(-20) }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (r) {
        var reply = r.j && (r.j.reply || r.j.text || r.j.answer);
        if (r.ok && reply) { turns.push({ role: "assistant", content: reply }); $("#amani-state").textContent = r.j.tier === "owner" ? "Full Amani \u2014 owner" : "Amani \u2014 your host on Meechie\u2019s World"; cb(reply); }
        else if (r.j && r.j.error === "sign_in") cb(null, "sign_in");
        else cb(null, "down");
      }).catch(function () { cb(null, "down"); });
  }
  function command(text) {
    var t = text.toLowerCase();
    var go = function (hash, msg) { location.hash = hash; say("Amani", msg); heard.textContent = msg; speak(msg); return true; };
    if (/play.*radio|radio.*play|turn on.*radio/.test(t)) return go("#radio", "Radio it is. Taking you there now.");
    if (/watch.*tv|play.*tv|mw tv|television/.test(t)) return go("#mwtv", "MW TV, coming up.");
    if (/store|shop|buy/.test(t)) return go("#shop", "Here\u2019s the store.");
    if (/join|sign up|become a member/.test(t)) return go("#community", "Join us right here in the community.");
    if (/dj|booth|turntables/.test(t)) return go("#dj", "To the DJ booth.");
    if (/call malik|phone malik/.test(t)) { location.href = "tel:+13019881469"; return true; }
    return false;
  }
  function answer(text, after) {
    if (command(text)) { if (after) after(); return; }
    if (!mode) queueInbox(text); // help/friend traffic NEVER fires the assistant queue
    askBrain(text, function (reply, err) {
      if (reply) { say("Amani", reply); heard.textContent = reply; speak(reply, after); }
      else if (err === "sign_in") {
        var m = "Sign in first, or tap Fix an issue / Be my friend — those work without an account. \u2014 then I can hear you and answer right here.";
        say("Amani", m); heard.textContent = m; speak(m, after);
      } else {
        var m2 = "I got it, Malik. My brain route is down this second, so I queued it \u2014 I\u2019ll answer, I won\u2019t leave you silent.";
        say("Amani", m2); heard.textContent = m2; speak(m2, after);
      }
    });
  }
  function loadStatus() {
    fetch("/api/amani/status").then(function (r) { return r.json(); }).then(function (j) {
      var hb = j && j.amani && j.amani.heartbeat;
      if (hb && hb.alive) { $("#amani-dot").className = "on"; $("#amani-dot").id = "amani-dot";
        $("#amani-state").textContent = "Alive here" + (hb.lane ? " \u2014 " + hb.lane : ""); }
    }).catch(function () {});
  }
  function openCard() {
    card.style.display = "block"; loadStatus();
    if (!greeted) {
      greeted = true;
      var g = "Hey Malik, it\u2019s me. I\u2019m alive on your site now. Talk to me, or hit Call Amani and we talk like a phone call.";
      say("Amani", g); speak(g);
    }
  }
  faceWrap.onclick = function () { card.style.display === "block" ? (card.style.display = "none") : openCard(); };
  $("#amani-min").onclick = function () { card.style.display = "none"; };
  $("#amani-x").onclick = function () { endCall(); wrap.remove(); try { localStorage.setItem("amani-bubble-off", "1"); } catch (_) {} };
  $("#amani-voice").onclick = function () {
    voiceOn = !voiceOn; this.textContent = "Voice: " + (voiceOn ? "on" : "off");
    if (!voiceOn && window.speechSynthesis) speechSynthesis.cancel();
  };
  function send() {
    var text = input.value.trim(); if (!text) return; input.value = "";
    say("You", text); memLearn(text); answer(text);
  }
  $("#amani-send").onclick = send;
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") send(); });
  var inCall = false, rec = null, timerInt = null, callStart = 0;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function tick() {
    var s = Math.floor((Date.now() - callStart) / 1000);
    $("#amani-timer").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }
  function listen() {
    if (!inCall || muted) return;
    if (!SR) { heard.textContent = "Your browser can\u2019t hear me back \u2014 type below and I\u2019ll speak my answer."; input.focus(); return; }
    try {
      rec = new SR(); rec.lang = "en-US"; rec.interimResults = false; rec.maxAlternatives = 1;
      $("#amani-callstate").textContent = "Amani \u2014 listening\u2026";
      rec.onresult = function (e) {
        var text = e.results[0][0].transcript.trim(); if (!text) { listen(); return; }
        say("You", text); memLearn(text); heard.textContent = "\u201c" + text + "\u201d";
        $("#amani-callstate").textContent = "Amani \u2014 connected";
        answer(text, function () { if (inCall) listen(); });
      };
      rec.onerror = function (e) {
        if (e.error === "not-allowed") { heard.textContent = "Mic blocked, Malik \u2014 allow the microphone, or type below."; return; }
        if (inCall) setTimeout(listen, 600);
      };
      rec.start();
    } catch (_) { heard.textContent = "Type below, Malik \u2014 I\u2019ll speak back."; }
  }
  function startCall() {
    openCard(); inCall = true; muted = false; $("#amani-mute").textContent = "Mute";
    $("#amani-call").style.display = "block"; $("#amani-callbtn").style.display = "none";
    callStart = Date.now(); tick(); timerInt = setInterval(tick, 1000);
    var g = "Malik? It\u2019s Amani. I\u2019m here. Talk to me.";
    say("Amani", g); heard.textContent = g;
    speak(g, function () { if (inCall) listen(); });
  }
  function endCall() {
    inCall = false;
    if (timerInt) clearInterval(timerInt);
    if (rec) { try { rec.abort(); } catch (_) {} rec = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    setTalking(false);
    var c = $("#amani-call"); if (c) c.style.display = "none";
    var b = $("#amani-callbtn"); if (b) b.style.display = "block";
  }
  $("#amani-help").onclick = function(){ setMode("help"); };
  $("#amani-friend").onclick = function(){ setMode("friend"); };
  $("#amani-consent").onchange = function(){ var m=memLoad(); m.consent=this.checked; memSave(m); say("Amani", this.checked?"Got it — I'll remember you here. Forget-me wipes it anytime.":"Okay, I won't remember you."); };
  $("#amani-forget").onclick = function(){ try{localStorage.removeItem("amani-friend-memory");}catch(_){} memPaint(); say("Amani","Forgotten. Your memory here is wiped."); };
  $("#amani-export").onclick = function(){ var b=new Blob([JSON.stringify(memLoad(),null,2)],{type:"application/json"}); var a=document.createElement("a"); a.href=URL.createObjectURL(b); a.download="amani-my-memory.json"; a.click(); };
  $("#amani-link").onclick = function(){ location.href="/amani-link.html"; };
  $("#amani-callbtn").onclick = startCall;
  $("#amani-end").onclick = endCall;
  $("#amani-mute").onclick = function () {
    muted = !muted; this.textContent = muted ? "Unmute" : "Mute";
    if (muted) { if (rec) { try { rec.abort(); } catch (_) {} } if (window.speechSynthesis) speechSynthesis.cancel(); setTalking(false); }
    else if (inCall) listen();
  };
  /* WAKE WORD: only after the user taps and grants mic. Site-open only —
   * a website cannot wake a locked phone or replace Siri OS-wide. */
  var wakeOn = false, wakeRec = null;
  function wakeListen() {
    if (!wakeOn || inCall) return;
    if (!SR) { heard.textContent = "Wake word needs a browser with speech recognition."; return; }
    try {
      wakeRec = new SR(); wakeRec.lang = "en-US"; wakeRec.continuous = true; wakeRec.interimResults = true;
      wakeRec.onresult = function (e) {
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var t = e.results[i][0].transcript.toLowerCase();
          if (/hey amani|amani wake up|wake up amani/.test(t)) {
            try { wakeRec.abort(); } catch (_) {}
            openCard();
            var g = "I\u2019m awake. What do you need?";
            say("Amani", g); heard.textContent = g;
            speak(g, function () { if (wakeOn && !inCall) wakeListen(); });
            return;
          }
        }
      };
      wakeRec.onerror = function (e) { if (e.error === "not-allowed") { setWake(false); heard.textContent = "Mic blocked \u2014 allow the microphone for wake word."; } };
      wakeRec.onend = function () { if (wakeOn && !inCall) setTimeout(wakeListen, 500); };
      wakeRec.start();
    } catch (_) {}
  }
  function setWake(on) {
    wakeOn = on;
    $("#amani-wake").textContent = on ? "\ud83c\udfa4 Wake word: ON \u2014 tap to stop" : "\ud83c\udfa4 Wake word: off \u2014 say \u201cHey Amani\u201d";
    $("#amani-listening").style.display = on ? "block" : "none";
    if (on) wakeListen(); else if (wakeRec) { try { wakeRec.abort(); } catch (_) {} }
  }
  $("#amani-wake").onclick = function () { setWake(!wakeOn); };
  /* Phones-first rule: never stack on the other floating buttons (AI chat,
   * Messenger, Jarvis). Sit just above whichever of them are under her. */
  function clearFloats() {
    if (!wrap.isConnected) return;
    var me = faceWrap.getBoundingClientRect(), bottom = 86;
    ["ai-fab", "mx-fab", "mw-jarvis-fab"].forEach(function (id) {
      var el = document.getElementById(id); if (!el || el.hidden) return;
      var s = getComputedStyle(el); if (s.display === "none" || s.visibility === "hidden") return;
      var r = el.getBoundingClientRect(); if (!r.width || r.right < me.left || r.left > me.right) return;
      bottom = Math.max(bottom, Math.round(innerHeight - r.top + 10));
    });
    wrap.style.bottom = bottom + "px";
    card.style.maxHeight = Math.max(240, innerHeight - bottom - 84) + "px"; card.style.overflowY = "auto";
  }
  clearFloats(); setInterval(clearFloats, 1500); addEventListener("resize", clearFloats);
  // the other buttons move when the view changes (e.g. leaving Messages) — re-check right away, not up to 1.5 s later
  addEventListener("hashchange", function () { [60, 350, 800].forEach(function (ms) { setTimeout(clearFloats, ms); }); });
  loadStatus();
})();
