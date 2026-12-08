/* Meechie's World Inc. luxury shop — black & gold, every design, Printify buy links.
   Catalog: js/shop-catalog-data.js (351 live products, 25 designs).
   Real product photo is embedded per catalog item; /api/store only refreshes it. */
(function () {
  "use strict";
  var root = document.getElementById("mw-luxury-shop");
  var catalog = window.MW_SHOP_CATALOG || [];
  if (!root || !catalog.length) return;
  var E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var designOf = function (t) { return t.split("—")[0].trim(); };
  var designs = [];
  catalog.forEach(function (p) { var d = designOf(p.title); if (designs.indexOf(d) < 0) designs.push(d); });

  var css = document.createElement("style");
  css.textContent =
    "#mw-luxury-shop{margin:6px 0 34px}" +
    ".mwl-hero{text-align:center;padding:34px 16px 26px;border:1px solid rgba(212,175,55,.55);border-radius:20px;background:radial-gradient(ellipse 90% 320px at 50% 0,rgba(212,175,55,.22),transparent 70%),linear-gradient(180deg,#171208,#0a0805);box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,224,138,.08)}" +
    ".mwl-hero .eyebrow{letter-spacing:.32em;color:#d4af37;font-weight:800;font-size:11px;text-transform:uppercase}" +
    ".mwl-hero h2{margin:8px 0 6px;font-size:clamp(30px,7vw,52px);line-height:1.05;background:linear-gradient(180deg,#fff3c4,#d4af37 55%,#8a6d1f);-webkit-background-clip:text;background-clip:text;color:transparent}" +
    ".mwl-hero p{margin:0 auto;max-width:620px;color:#e8dcc0}" +
    ".mwl-count{margin-top:14px;color:#ffe08a;font-weight:800;letter-spacing:.08em}" +
    ".mwl-tools{display:grid;gap:12px;margin:20px 0 6px}" +
    ".mwl-search{width:100%;box-sizing:border-box;padding:14px 16px;border-radius:999px;border:1px solid rgba(212,175,55,.6);background:#100d08;color:#fff3c4;font-size:16px}" +
    ".mwl-chips{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 10px;scrollbar-width:none}" +
    ".mwl-chip{flex:0 0 auto;border:1px solid rgba(212,175,55,.55);background:#14100a;color:#e8dcc0;border-radius:999px;padding:9px 14px;font-weight:800;font-size:12.5px;letter-spacing:.04em;cursor:pointer}" +
    ".mwl-chip[aria-pressed=true]{background:linear-gradient(180deg,#ffe08a,#d4af37);color:#171208}" +
    ".mwl-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:8px}" +
    "@media(min-width:760px){.mwl-grid{grid-template-columns:repeat(3,1fr);gap:16px}}" +
    "@media(min-width:1080px){.mwl-grid{grid-template-columns:repeat(4,1fr)}}" +
    ".mwl-card{display:flex;flex-direction:column;border:1px solid rgba(212,175,55,.4);border-radius:16px;overflow:hidden;background:linear-gradient(180deg,#171208,#0b0906);color:inherit;text-decoration:none;box-shadow:0 10px 28px rgba(0,0,0,.45)}" +
    ".mwl-card:hover{border-color:#ffe08a}" +
    ".mwl-img{aspect-ratio:1/1;background:radial-gradient(circle at 50% 38%,rgba(212,175,55,.28),#0a0805 72%);display:grid;place-items:center;color:#d4af37;font-size:44px}" +
    ".mwl-img img{width:100%;height:100%;object-fit:cover;display:block}" +
    ".mwl-body{display:grid;gap:5px;padding:12px}" +
    ".mwl-design{font-size:10px;font-weight:800;letter-spacing:.18em;color:#d4af37;text-transform:uppercase}" +
    ".mwl-title{font-weight:800;line-height:1.3;font-size:14.5px}" +
    ".mwl-price{color:#ffe08a;font-weight:900;font-size:17px}" +
    ".mwl-buy{margin-top:4px;text-align:center;background:linear-gradient(180deg,#ffe08a,#d4af37);color:#171208;font-weight:900;border-radius:999px;padding:11px 10px;letter-spacing:.03em}" +
    ".mwl-more{display:block;margin:22px auto 0;border:1px solid rgba(212,175,55,.7);background:#14100a;color:#ffe08a;border-radius:999px;padding:13px 26px;font-weight:900;cursor:pointer}" +
    ".mwl-empty{text-align:center;color:#e8dcc0;padding:28px 10px}" +
    ".mwl-mono{font-family:Cinzel,Georgia,serif;font-size:44px;font-weight:900;letter-spacing:.08em;color:#d4af37;text-shadow:0 0 24px rgba(212,175,55,.5)}" +
    ".mwl-img{overflow:hidden}.mwl-img img{object-fit:cover}";
  document.head.appendChild(css);

  root.innerHTML =
    '<div class="mwl-hero"><div class="eyebrow">Meechie\'s World Inc. · Grant Boy Records</div>' +
    "<h2>More Than Clothing —<br>It's a Movement</h2>" +
    "<p>Malik, Angel and every angel of Heaven on Earth. Luxury black &amp; gold, big print, transparent emblem only — never a black square. Printed on demand, shipped to you.</p>" +
    '<div class="mwl-count">' + catalog.length + " products · " + designs.length + " designs · MWTV all day</div></div>" +
    '<div class="mwl-tools"><input class="mwl-search" type="search" placeholder="Search the shop — hoodie, Angel, Gabriel, blanket…" aria-label="Search the shop">' +
    '<div class="mwl-chips"></div></div><div class="mwl-grid"></div>' +
    '<button class="mwl-more" type="button">Show more</button>';

  var chips = root.querySelector(".mwl-chips"), grid = root.querySelector(".mwl-grid"),
      search = root.querySelector(".mwl-search"), more = root.querySelector(".mwl-more");
  var active = "ALL", q = "", shown = 48, imgs = {};

  chips.innerHTML = ["ALL"].concat(designs).map(function (d) {
    return '<button class="mwl-chip" type="button" data-d="' + E(d) + '" aria-pressed="' + (d === "ALL") + '">' + E(d === "ALL" ? "All designs" : d) + "</button>";
  }).join("");

  function filtered() {
    return catalog.filter(function (p) {
      return (active === "ALL" || designOf(p.title) === active) &&
        (!q || p.title.toLowerCase().indexOf(q) >= 0);
    });
  }
  function card(p,idx) {
    var img = p.img || imgs[p.id];
    return '<a class="mwl-card" href="' + E(p.url) + '" target="_blank" rel="noopener">' +
      '<span class="mwl-img">' + (img ? '<img src="' + E(img) + '" alt="' + E(p.title) + '" ' + (idx<12 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') + ' onerror="this.outerHTML=\'<span class=&quot;mwl-mono&quot;>MW</span>\'">' : '<span class="mwl-mono">MW</span>') + "</span>" +
      '<span class="mwl-body"><span class="mwl-design">' + E(designOf(p.title)) + "</span>" +
      '<span class="mwl-title">' + E(p.title.split("—").slice(1).join("—").trim() || p.title) + "</span>" +
      '<span class="mwl-price">' + (p.from ? "From " : "") + "$" + Number(p.price).toFixed(2) + "</span>" +
      '<span class="mwl-buy">Shop now →</span></span></a>';
  }
  function paint() {
    var list = filtered();
    grid.innerHTML = list.length ? list.slice(0, shown).map(card).join("")
      : '<div class="mwl-empty">Nothing matches that search yet — try “hoodie” or tap All designs.</div>';
    more.style.display = list.length > shown ? "block" : "none";
    more.textContent = "Show more (" + Math.min(shown, list.length) + " of " + list.length + ")";
  }
  chips.addEventListener("click", function (e) {
    var b = e.target.closest("[data-d]"); if (!b) return;
    active = b.dataset.d; shown = 48;
    chips.querySelectorAll(".mwl-chip").forEach(function (c) { c.setAttribute("aria-pressed", c === b); });
    paint();
  });
  search.addEventListener("input", function () { q = search.value.trim().toLowerCase(); shown = 48; paint(); });
  more.addEventListener("click", function () { shown += 48; paint(); });
  paint();

  /* Match real product photos from our Printify store feed. */
  fetch("/api/store").then(function (r) { return r.json(); }).then(function (j) {
    ((j && j.products) || []).forEach(function (p) {
      var m = String(p.url || "").match(/\/product\/(\d+)/);
      if (m && p.img) imgs[m[1]] = p.img;
    });
    if (Object.keys(imgs).length) paint();
  }).catch(function () {});
})();
