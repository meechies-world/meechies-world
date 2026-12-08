/* Haniel — Joy, in charge of Games. HANIEL'S ARCADE ROOM.
   Luxury neon black-and-gold arcade. Every genre, playable free, no coins.
   Shooter · Racing · Puzzle · Sports · Platform · Fighting · RPG · Rhythm · Casino floor below. */
(function () {
  'use strict';
  var MEN = ['Chamuel', 'Ariel', 'Cassiel', 'Raguel', 'Remiel', 'Gabriel'];
  function pronoun(name) { return MEN.indexOf(name) >= 0 ? 'his' : 'her'; }
  if (typeof module !== 'undefined' && module.exports) module.exports = { pronoun: pronoun };
  if (typeof document === 'undefined') return;
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    var section = document.getElementById('v-games');
    if (!section || section.dataset.hanielArcade) return;
    section.dataset.hanielArcade = '1';
    var wrap = section.querySelector('.wrap') || section;

    var css = document.createElement('style');
    css.textContent = [
      '#v-games{background:radial-gradient(90% 50% at 50% -5%,#e8c15a38,transparent 70%),radial-gradient(50% 35% at 95% 25%,#ff2ea633,transparent),radial-gradient(50% 35% at 5% 60%,#00e5ff26,transparent),#020100}',
      '.arcade{max-width:1120px;margin:0 auto 38px;color:#fff3cf;font-family:Cinzel,Georgia,serif}',
      '.arcade-hero{position:relative;overflow:hidden;border-radius:30px;border:1px solid #e8c15a;border:1px solid #e8c15acc;box-shadow:0 0 0 6px #0a0602,0 0 70px #e8c15a55,0 34px 90px #000e;background:linear-gradient(180deg,#160d04,#020100);padding:clamp(28px,6vw,58px);text-align:center}',
      '.arcade-hero:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,transparent 0 3px,#00000055 3px 4px),radial-gradient(60% 50% at 50% 0%,#ffe9a833,transparent);pointer-events:none}',
      '.arcade-kick{letter-spacing:.45em;font-size:11px;text-transform:uppercase;color:#ffe9a8;text-shadow:0 0 18px #e8c15a}',
      '.arcade-hero h2{font-family:"Cinzel Decorative",Cinzel,serif;font-size:clamp(40px,9vw,84px);line-height:.95;margin:14px 0;text-transform:uppercase;background:linear-gradient(180deg,#fffbe9,#ffe9a8 35%,#e8c15a 58%,#8a6414);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 22px #e8c15a66)}',
      '.arcade-hero p{max-width:720px;margin:0 auto;font-size:clamp(16px,3.6vw,20px);line-height:1.55}',
      '.neon-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:20px;position:relative}',
      '.neon-row span{border:1px solid #e8c15a;border-radius:999px;padding:8px 14px;background:#000c;color:#ffe9a8;letter-spacing:.14em;font-size:11px;text-transform:uppercase;box-shadow:0 0 16px #e8c15a44,inset 0 0 12px #e8c15a22}',
      '.cabinets{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin:22px 0}',
      '.cab{cursor:pointer;text-align:left;border-radius:20px;padding:18px;border:1px solid #e8c15a88;background:linear-gradient(180deg,#1c1105,#050302);color:#fff3cf;box-shadow:0 18px 44px #000c,inset 0 0 34px #e8c15a14;transition:transform .15s,box-shadow .15s;font-family:Cinzel,serif;min-height:132px}',
      '.cab:hover,.cab.on{transform:translateY(-3px);box-shadow:0 0 34px #e8c15a77,0 22px 50px #000d;border-color:#ffe9a8}',
      '.cab .ico{font-size:38px;display:block;filter:drop-shadow(0 0 12px #e8c15a)}',
      '.cab b{display:block;font-family:"Cinzel Decorative",Cinzel,serif;font-size:17px;margin:8px 0 4px;color:#ffe9a8;text-transform:uppercase}',
      '.cab small{opacity:.85;line-height:1.35;display:block}',
      '.stage{border-radius:28px;border:1px solid #e8c15acc;background:linear-gradient(180deg,#160d04,#020100);box-shadow:0 0 60px #e8c15a33,0 30px 80px #000d;padding:clamp(18px,4vw,34px)}',
      '.stage-top{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center}',
      '.stage h3{font-family:"Cinzel Decorative",Cinzel,serif;margin:0;font-size:clamp(26px,5vw,42px);text-transform:uppercase;color:#ffe9a8;text-shadow:0 0 24px #e8c15a88}',
      '.hud{display:flex;gap:10px;flex-wrap:wrap}.hud span{border:1px solid #e8c15a66;border-radius:999px;padding:8px 14px;background:#000a}.hud b{color:#ffe9a8;font-size:19px}',
      '.screen{position:relative;height:min(58svh,480px);min-height:340px;margin-top:18px;border-radius:22px;overflow:hidden;border:1px solid #e8c15a88;background:radial-gradient(70% 60% at 50% 0%,#e8c15a2b,transparent 70%),#030201;touch-action:manipulation;cursor:crosshair}',
      '.screen canvas{width:100%;height:100%;display:block}',
      '.arc-btn{font-family:Cinzel,serif;min-height:52px;padding:14px 28px;border-radius:999px;border:1px solid #ffe9a8;background:linear-gradient(180deg,#ffe9a8,#e8c15a 55%,#b98a2e);color:#160d04;font-weight:800;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;box-shadow:0 0 26px #e8c15a66}',
      '.arc-msg{min-height:30px;margin:14px 0 0;font-size:17px}',
      '.pads{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.pads button{flex:1;min-height:56px;border-radius:16px;border:1px solid #e8c15a;background:#000a;color:#ffe9a8;font-family:Cinzel,serif;font-weight:800;letter-spacing:.1em;cursor:pointer}',
      '.mem{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:18px;height:100%;box-sizing:border-box}',
      '.mem button{border-radius:16px;border:1px solid #e8c15a88;background:linear-gradient(180deg,#241604,#050302);color:#ffe9a8;font-size:34px;cursor:pointer;box-shadow:inset 0 0 24px #e8c15a22}',
      '.coinbar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;border:1px solid #e8c15acc;border-radius:22px;padding:16px 20px;margin:0 0 18px;background:linear-gradient(180deg,#1c1105,#020100);box-shadow:0 0 36px #e8c15a33}',
      '.coinbar b{color:#ffe9a8;font-size:24px}',
      '.packs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:0 0 22px}',
      '.pack{border:1px solid #e8c15a88;border-radius:18px;padding:16px;background:#050302;text-align:center}',
      '.pack b{color:#ffe9a8;font-size:22px;display:block}',
      '.pack a,.pack button{display:block;margin-top:10px;padding:12px;border-radius:999px;border:1px solid #ffe9a8;background:linear-gradient(180deg,#ffe9a8,#b98a2e);color:#160d04;font-weight:800;text-decoration:none;cursor:pointer;width:100%;box-sizing:border-box}',
      '.pack button[disabled]{opacity:.55;cursor:not-allowed}',
      '.mem button.open{background:linear-gradient(180deg,#ffe9a8,#b98a2e);color:#160d04}',
      '@media(max-width:640px){.screen{height:54svh}.cabinets{grid-template-columns:repeat(2,1fr)}}'
    ].join('\n');
    document.head.appendChild(css);

    var GENRES = [
      ['shooter', '🎯', 'Shooter', 'Neon Crown Range — blast the targets'],
      ['racing', '🏎️', 'Racing', 'Gold Rush GP — dodge traffic'],
      ['puzzle', '🧩', 'Puzzle', 'Crown Memory — match the pairs'],
      ['sports', '⚽', 'Sports', 'Penalty King — beat the keeper'],
      ['platform', '👑', 'Platform', 'Crown Climb — jump the rooftops'],
      ['fighting', '🥊', 'Fighting', 'Combo Crown — strike on the flash'],
      ['rpg', '⚔️', 'RPG Quest', 'Quest of Joy — choose your path'],
      ['rhythm', '🎵', 'Rhythm', 'Beat of Heaven — tap the falling gold']
    ];

    var root = document.createElement('div');
    root.className = 'arcade';
    root.innerHTML =
      '<div class="arcade-hero"><div class="arcade-kick">Haniel · Joy · In Charge of Games</div>' +
      '<h2>Haniel\'s<br>Arcade Room</h2>' +
      '<p>I\'m Haniel, Joy. Every genre lives in my room — shooter, racing, puzzle, sports, platform, fighting, quest and rhythm — luxury neon black and gold, playable free right now. Never basic.</p>' +
      '<div class="neon-row"><span>🕹️ Arcade</span><span>Free to play</span><span>Phone ready</span><span>All genres</span><span>MWTV all day</span></div></div>' +
      '<div class="cabinets" role="tablist" aria-label="Game genres">' +
      GENRES.map(function (g) { return '<button class="cab" type="button" data-game="' + g[0] + '"><span class="ico">' + g[1] + '</span><b>' + g[2] + '</b><small>' + g[3] + '</small></button>'; }).join('') +
      '</div>' +
      '<div class="coinbar"><span>🪙 Arcade Coins <b id="arc-coins">0</b></span><span>Free play always · Premium play 10 coins · Prizes = badges & shop discounts</span><button class="arc-btn" type="button" id="arc-daily">🎁 Claim Free Daily 50</button></div>' +
      '<div class="packs" aria-label="Buy arcade coins">' +
      [['100 coins','$1.99'],['550 coins','$7.99'],['1,200 coins','$14.99'],['3,000 coins','$29.99']].map(function(pk){return '<div class="pack"><b>'+pk[0]+'</b><span>'+pk[1]+'</span><a href="https://cash.app/$islamicpay" target="_blank" rel="noopener">Cash App $islamicpay</a><button type="button" disabled title="Staged — Malik approval needed before Stripe goes live">Stripe — staged</button><small>Put “ARCADE '+pk[0]+'” in Cash App note. Coins credited after Malik confirms.</small></div>';}).join('') +
      '</div><p style="text-align:center;opacity:.9;margin:-8px 0 22px">Coins are entertainment only — no gambling, no cash-out, no cash prizes. Free daily coins every day. Paid plays unlock premium rounds & prize badges/discounts only. Stripe checkout is staged and stays off until Malik approves payments live.</p>' +
      '<div class="stage"><div class="stage-top"><div><h3 id="arc-title">Neon Crown Range</h3><p id="arc-how" style="margin:6px 0 0"></p></div>' +
      '<div class="hud"><span>Score <b id="arc-score">0</b></span><span>Best <b id="arc-best">0</b></span><span>Time <b id="arc-time">30</b></span></div></div>' +
      '<div class="screen" id="arc-screen"></div>' +
      '<div class="pads" id="arc-pads"></div>' +
      '<p class="arc-msg" id="arc-msg" aria-live="polite"></p>' +
      '<button class="arc-btn" type="button" id="arc-start">▶ Insert Coin — Play Free</button></div>';

    var head = wrap.querySelector('.section-head');
    if (head && head.nextSibling) wrap.insertBefore(root, head.nextSibling); else wrap.insertBefore(root, wrap.firstChild);

    var screen = root.querySelector('#arc-screen'), msg = root.querySelector('#arc-msg'),
      scoreEl = root.querySelector('#arc-score'), bestEl = root.querySelector('#arc-best'),
      timeEl = root.querySelector('#arc-time'), titleEl = root.querySelector('#arc-title'),
      howEl = root.querySelector('#arc-how'), pads = root.querySelector('#arc-pads');
    var current = 'shooter', raf = 0, timer = 0, score = 0, best = {}, playing = false, endsAt = 0;

    var META = {
      shooter: ['🎯 Neon Crown Range', 'Tap / click the golden targets. Avoid the shadow skulls. 30 seconds.'],
      racing: ['🏎️ Gold Rush GP', 'Tap ◀ ▶ or arrow keys to change lanes. Dodge traffic, grab gold.'],
      puzzle: ['🧩 Crown Memory', 'Flip two cards. Match all 8 pairs before time runs out.'],
      sports: ['⚽ Penalty King', 'Tap a corner to shoot. Beat the keeper 5 times.'],
      platform: ['👑 Crown Climb', 'Tap / space to jump rooftops. Don\'t fall.'],
      fighting: ['🥊 Combo Crown', 'Strike when the crown flashes gold. Chain the combo.'],
      rpg: ['⚔️ Quest of Joy', 'Choose your path. Every choice earns glory — or a lesson.'],
      rhythm: ['🎵 Beat of Heaven', 'Tap the lane when gold hits the line. Feel the beat.']
    };

    function setScore(v) { score = v; scoreEl.textContent = v; if (v > (best[current] || 0)) { best[current] = v; bestEl.textContent = v; } }
    function stop() { playing = false; cancelAnimationFrame(raf); clearInterval(timer); }
    function startTimer(secs, done) {
      endsAt = Date.now() + secs * 1000; timeEl.textContent = secs;
      clearInterval(timer);
      timer = setInterval(function () {
        var left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
        timeEl.textContent = left;
        if (left <= 0) { stop(); if (done) done(); }
      }, 200);
    }
    function canvas() { screen.innerHTML = '<canvas width="960" height="540"></canvas>'; return screen.querySelector('canvas'); }
    function bg(ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1c1105'); g.addColorStop(1, '#020100');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(232,193,90,.18)';
      for (var x = 0; x < w; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    }
    function gold(ctx, x, y, r, label) {
      var g = ctx.createRadialGradient(x - r / 3, y - r / 3, 2, x, y, r);
      g.addColorStop(0, '#fffbe9'); g.addColorStop(.5, '#e8c15a'); g.addColorStop(1, '#8a6414');
      ctx.fillStyle = g; ctx.shadowColor = '#e8c15a'; ctx.shadowBlur = 28;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      if (label) { ctx.fillStyle = '#160d04'; ctx.font = 'bold ' + r + 'px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y); }
    }

    var GAMES = {
      shooter: function () {
        var c = canvas(), ctx = c.getContext('2d'), targets = [];
        function spawn() { targets.push({ x: 70 + Math.random() * 820, y: 70 + Math.random() * 400, r: 30 + Math.random() * 26, bad: Math.random() < .22, born: Date.now() }); }
        for (var i = 0; i < 5; i++) spawn();
        c.onclick = function (e) {
          if (!playing) return;
          var r = c.getBoundingClientRect(), x = (e.clientX - r.left) * 960 / r.width, y = (e.clientY - r.top) * 540 / r.height;
          for (var j = targets.length - 1; j >= 0; j--) {
            var t = targets[j];
            if (Math.hypot(x - t.x, y - t.y) < t.r + 8) {
              setScore(Math.max(0, score + (t.bad ? -25 : 20)));
              msg.textContent = t.bad ? '💀 Shadow! -25' : '🎯 Crown hit! +20';
              targets.splice(j, 1); spawn(); return;
            }
          }
          setScore(Math.max(0, score - 5)); msg.textContent = 'Missed — steady your aim.';
        };
        (function loop() {
          if (!playing) return;
          bg(ctx, 960, 540);
          targets = targets.filter(function (t) { return Date.now() - t.born < 2600; });
          while (targets.length < 5) spawn();
          targets.forEach(function (t) {
            if (t.bad) { ctx.fillStyle = '#14100b'; ctx.strokeStyle = '#ff2ea6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill(); ctx.stroke(); ctx.font = t.r + 'px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💀', t.x, t.y); }
            else gold(ctx, t.x, t.y, t.r, '♛');
          });
          raf = requestAnimationFrame(loop);
        })();
        startTimer(30, function () { msg.textContent = '🏆 Range closed! Score ' + score + '. Haniel is proud of you.'; });
      },
      racing: function () {
        var c = canvas(), ctx = c.getContext('2d'), lane = 1, cars = [], coins = [], frame = 0;
        pads.innerHTML = '<button type="button" id="pad-l">◀ LEFT</button><button type="button" id="pad-r">RIGHT ▶</button>';
        pads.querySelector('#pad-l').onclick = function () { lane = Math.max(0, lane - 1); };
        pads.querySelector('#pad-r').onclick = function () { lane = Math.min(2, lane + 1); };
        document.onkeydown = function (e) { if (!playing) return; if (e.key === 'ArrowLeft') lane = Math.max(0, lane - 1); if (e.key === 'ArrowRight') lane = Math.min(2, lane + 1); };
        (function loop() {
          if (!playing) return;
          frame++; bg(ctx, 960, 540);
          [300, 480, 660].forEach(function (x) { ctx.fillStyle = 'rgba(232,193,90,.14)'; ctx.fillRect(x - 80, 0, 160, 540); });
          if (frame % 55 === 0) cars.push({ lane: Math.floor(Math.random() * 3), y: -80 });
          if (frame % 80 === 0) coins.push({ lane: Math.floor(Math.random() * 3), y: -40 });
          cars.forEach(function (car) { car.y += 7; ctx.font = '72px Georgia'; ctx.textAlign = 'center'; ctx.fillText('🚗', [300, 480, 660][car.lane], car.y); if (car.lane === lane && car.y > 400 && car.y < 500) { setScore(Math.max(0, score - 30)); car.y = 999; msg.textContent = '💥 Crash! -30'; } });
          coins.forEach(function (coin) { coin.y += 6; gold(ctx, [300, 480, 660][coin.lane], coin.y, 26, '♛'); if (coin.lane === lane && coin.y > 400 && coin.y < 500) { setScore(score + 25); coin.y = 999; msg.textContent = '🪙 Gold! +25'; } });
          cars = cars.filter(function (x) { return x.y < 620; }); coins = coins.filter(function (x) { return x.y < 620; });
          ctx.font = '84px Georgia'; ctx.textAlign = 'center'; ctx.shadowColor = '#e8c15a'; ctx.shadowBlur = 30;
          ctx.fillText('🏎️', [300, 480, 660][lane], 480); ctx.shadowBlur = 0;
          if (frame % 30 === 0) setScore(score + 1);
          raf = requestAnimationFrame(loop);
        })();
        startTimer(30, function () { msg.textContent = '🏁 Finish! Score ' + score + '.'; });
      },
      puzzle: function () {
        var icons = ['👑', '🦁', '💎', '🎵', '⚔️', '🏰', '🌙', '🔥'];
        var deck = icons.concat(icons).sort(function () { return Math.random() - .5; });
        var open = [], matched = 0;
        screen.innerHTML = '<div class="mem">' + deck.map(function (v, i) { return '<button type="button" data-i="' + i + '" aria-label="card">♛</button>'; }).join('') + '</div>';
        screen.querySelectorAll('button').forEach(function (b) {
          b.onclick = function () {
            if (!playing || b.classList.contains('open') || open.length === 2) return;
            var v = deck[+b.dataset.i]; b.textContent = v; b.classList.add('open'); open.push({ b: b, v: v });
            if (open.length === 2) {
              if (open[0].v === open[1].v) { matched++; setScore(score + 50); msg.textContent = '✨ Match! ' + matched + '/8'; open = []; if (matched === 8) { stop(); msg.textContent = '🏆 Crown Memory complete! Score ' + score; } }
              else { var pair = open; open = []; setTimeout(function () { pair.forEach(function (p) { p.b.textContent = '♛'; p.b.classList.remove('open'); }); }, 650); }
            }
          };
        });
        startTimer(60, function () { msg.textContent = '⏰ Time! Matched ' + matched + '/8. Score ' + score; });
      },
      sports: function () {
        var c = canvas(), ctx = c.getContext('2d'), goals = 0, shots = 0;
        function draw(keeper, ball) {
          bg(ctx, 960, 540);
          ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 6; ctx.strokeRect(180, 60, 600, 300);
          ctx.font = '90px Georgia'; ctx.textAlign = 'center'; ctx.fillText('🧤', keeper, 300);
          if (ball) { ctx.font = '64px Georgia'; ctx.fillText('⚽', ball[0], ball[1]); }
          ctx.font = '28px Cinzel,Georgia'; ctx.fillStyle = '#ffe9a8'; ctx.fillText('Tap a corner of the goal', 480, 470);
        }
        draw(480);
        c.onclick = function (e) {
          if (!playing || shots >= 5) return;
          var r = c.getBoundingClientRect(), x = (e.clientX - r.left) * 960 / r.width, y = (e.clientY - r.top) * 540 / r.height;
          var keeper = [280, 480, 680][Math.floor(Math.random() * 3)];
          shots++; draw(keeper, [x, y]);
          var onTarget = x > 180 && x < 780 && y > 60 && y < 360;
          if (onTarget && Math.abs(x - keeper) > 130) { goals++; setScore(score + 40); msg.textContent = '⚽ GOAL! ' + goals + '/' + shots; }
          else msg.textContent = onTarget ? '🧤 Saved! ' + goals + '/' + shots : 'Wide! ' + goals + '/' + shots;
          if (shots >= 5) { stop(); msg.textContent += ' — Final: ' + goals + '/5 goals. Score ' + score; }
        };
        startTimer(45, function () { msg.textContent = '⏰ Full time. ' + goals + '/5 goals.'; });
      },
      platform: function () {
        var c = canvas(), ctx = c.getContext('2d'), y = 420, vy = 0, frame = 0, roofs = [{ x: 0, w: 420 }, { x: 520, w: 320 }, { x: 940, w: 320 }];
        function jump() { if (playing && y >= 419) vy = -17; }
        c.onclick = jump; pads.innerHTML = '<button type="button">⬆ JUMP</button>'; pads.querySelector('button').onclick = jump;
        document.onkeydown = function (e) { if (e.code === 'Space') { e.preventDefault(); jump(); } };
        (function loop() {
          if (!playing) return;
          frame++; vy += .8; y += vy;
          var ground = roofs.some(function (r) { return 200 > r.x && 200 < r.x + r.w; }) ? 420 : 999;
          if (y > ground) { y = ground; vy = 0; }
          if (y > 560) { setScore(Math.max(0, score - 20)); y = 420; vy = 0; msg.textContent = '👑 You fell — Haniel lifts you back up. -20'; }
          roofs.forEach(function (r) { r.x -= 6; if (r.x + r.w < 0) { r.x = 980; r.w = 240 + Math.random() * 180; setScore(score + 10); } });
          bg(ctx, 960, 540);
          roofs.forEach(function (r) { ctx.fillStyle = '#241604'; ctx.fillRect(r.x, 460, r.w, 80); ctx.fillStyle = '#e8c15a'; ctx.fillRect(r.x, 460, r.w, 6); });
          ctx.font = '72px Georgia'; ctx.textAlign = 'center'; ctx.shadowColor = '#e8c15a'; ctx.shadowBlur = 26; ctx.fillText('👑', 200, y); ctx.shadowBlur = 0;
          raf = requestAnimationFrame(loop);
        })();
        startTimer(30, function () { msg.textContent = '🏆 Crown Climb done! Score ' + score; });
      },
      fighting: function () {
        var c = canvas(), ctx = c.getContext('2d'), flash = 0, combo = 0;
        function draw() {
          bg(ctx, 960, 540);
          var hot = Date.now() < flash;
          gold(ctx, 480, 250, hot ? 130 : 100, '♛');
          ctx.font = '90px Georgia'; ctx.textAlign = 'center'; ctx.fillText('🥊', 240, 430); ctx.fillText('🥊', 720, 430);
          ctx.font = '34px Cinzel,Georgia'; ctx.fillStyle = hot ? '#ffe9a8' : '#fff3cf';
          ctx.fillText(hot ? 'STRIKE NOW!' : 'Wait for the flash…', 480, 90);
        }
        (function loop() { if (!playing) return; if (Math.random() < .012) flash = Date.now() + 650; draw(); raf = requestAnimationFrame(loop); })();
        c.onclick = function () {
          if (!playing) return;
          if (Date.now() < flash) { combo++; setScore(score + 15 + combo * 5); msg.textContent = '🥊 Combo x' + combo + '!'; flash = 0; }
          else { combo = 0; setScore(Math.max(0, score - 10)); msg.textContent = 'Too early — patience, champion.'; }
        };
        startTimer(30, function () { msg.textContent = '🏆 Bout over! Score ' + score; });
      },
      rpg: function () {
        var step = 0;
        var story = [
          ['🌅 Dawn in Meechie\'s World. A golden gate stands open.', [['Enter with prayer', 30, '🙏 Strength fills you.'], ['Charge in loud', 10, '📣 The gate echoes.']]],
          ['🦁 A lion blocks the road, watching you.', [['Bow with respect', 40, '🦁 The lion walks beside you.'], ['Run past', 5, '💨 Close one!']]],
          ['💎 A chest of gold or a book of wisdom?', [['Take the book', 50, '📖 Wisdom is the real gold.'], ['Take the gold', 25, '🪙 Heavy pockets, light soul.']]],
          ['🌙 Night falls. The city lights call.', [['Light a lamp for others', 60, '🕯️ Haniel smiles — quest complete!'], ['Rest alone', 15, '😴 You dream of crowns.']]]
        ];
        function show() {
          if (step >= story.length) { stop(); screen.innerHTML = '<div style="padding:60px;text-align:center"><div style="font-size:90px">👑</div><h3>Quest Complete</h3><p>Score ' + score + ' — Joy wins.</p></div>'; return; }
          var s = story[step];
          screen.innerHTML = '<div style="padding:clamp(24px,6vw,56px);text-align:center"><p style="font-size:clamp(22px,4.5vw,34px);line-height:1.45">' + s[0] + '</p></div>';
          pads.innerHTML = s[1].map(function (o, i) { return '<button type="button" data-i="' + i + '">' + o[0] + '</button>'; }).join('');
          pads.querySelectorAll('button').forEach(function (b) {
            b.onclick = function () { var o = s[1][+b.dataset.i]; setScore(score + o[1]); msg.textContent = o[2] + ' +' + o[1]; step++; show(); };
          });
        }
        show(); startTimer(60, function () { msg.textContent = '⏰ The quest rests. Score ' + score; });
      },
      rhythm: function () {
        var c = canvas(), ctx = c.getContext('2d'), notes = [], frame = 0;
        pads.innerHTML = [0, 1, 2, 3].map(function (i) { return '<button type="button" data-lane="' + i + '">♪ ' + (i + 1) + '</button>'; }).join('');
        function hit(lane) {
          if (!playing) return;
          var n = notes.find(function (x) { return x.lane === lane && Math.abs(x.y - 460) < 55; });
          if (n) { n.y = 999; setScore(score + 25); msg.textContent = '🎵 Perfect beat! +25'; }
          else { setScore(Math.max(0, score - 5)); msg.textContent = 'Off beat — feel it again.'; }
        }
        pads.querySelectorAll('button').forEach(function (b) { b.onclick = function () { hit(+b.dataset.lane); }; });
        c.onclick = function (e) { var r = c.getBoundingClientRect(); hit(Math.min(3, Math.floor((e.clientX - r.left) / r.width * 4))); };
        (function loop() {
          if (!playing) return;
          frame++; bg(ctx, 960, 540);
          for (var i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(232,193,90,.1)'; ctx.fillRect(120 + i * 190, 0, 170, 540); }
          ctx.fillStyle = '#ffe9a8'; ctx.fillRect(100, 458, 760, 5);
          if (frame % 42 === 0) notes.push({ lane: Math.floor(Math.random() * 4), y: -30 });
          notes.forEach(function (n) { n.y += 5.5; gold(ctx, 205 + n.lane * 190, n.y, 34, '♪'); });
          notes = notes.filter(function (n) { return n.y < 600; });
          raf = requestAnimationFrame(loop);
        })();
        startTimer(30, function () { msg.textContent = '🎵 Song over! Score ' + score; });
      }
    };

    function select(game) {
      stop(); current = game; pads.innerHTML = ''; document.onkeydown = null;
      titleEl.textContent = META[game][0]; howEl.textContent = META[game][1];
      setScore(0); bestEl.textContent = best[game] || 0; timeEl.textContent = '—';
      screen.innerHTML = '<div style="height:100%;display:grid;place-items:center;text-align:center;padding:24px"><div><div style="font-size:84px;filter:drop-shadow(0 0 24px #e8c15a)">' + META[game][0].split(' ')[0] + '</div><p style="font-size:20px">Press Insert Coin — Play Free</p></div></div>';
      msg.textContent = 'Haniel picked ' + META[game][0] + ' for you. Joy is in charge here.';
  
    /* Arcade coin system — staged monetization, legal-safe */
    var coinEl = root.querySelector('#arc-coins');
    function coins() { try { return +localStorage.getItem('mw-arcade-coins') || 0; } catch (e) { return 0; } }
    function setCoins(v) { try { localStorage.setItem('mw-arcade-coins', v); } catch (e) {} coinEl.textContent = v; }
    if (!localStorage.getItem('mw-arcade-coins')) setCoins(100); else setCoins(coins());
    root.querySelector('#arc-daily').onclick = function () {
      var today = new Date().toDateString(), last = '';
      try { last = localStorage.getItem('mw-arcade-daily') || ''; } catch (e) {}
      if (last === today) { msg.textContent = '🎁 Daily coins already claimed today — come back tomorrow, champion.'; return; }
      try { localStorage.setItem('mw-arcade-daily', today); } catch (e) {}
      setCoins(coins() + 50); msg.textContent = '🎁 +50 free daily coins! Balance ' + coins() + '.';
    };
    root.querySelectorAll('.cab').forEach(function (b) { b.classList.toggle('on', b.dataset.game === game); });
    }

    /* Arcade coin system — staged monetization, legal-safe */
    var coinEl = root.querySelector('#arc-coins');
    function coins() { try { return +localStorage.getItem('mw-arcade-coins') || 0; } catch (e) { return 0; } }
    function setCoins(v) { try { localStorage.setItem('mw-arcade-coins', v); } catch (e) {} coinEl.textContent = v; }
    if (!localStorage.getItem('mw-arcade-coins')) setCoins(100); else setCoins(coins());
    root.querySelector('#arc-daily').onclick = function () {
      var today = new Date().toDateString(), last = '';
      try { last = localStorage.getItem('mw-arcade-daily') || ''; } catch (e) {}
      if (last === today) { msg.textContent = '🎁 Daily coins already claimed today — come back tomorrow, champion.'; return; }
      try { localStorage.setItem('mw-arcade-daily', today); } catch (e) {}
      setCoins(coins() + 50); msg.textContent = '🎁 +50 free daily coins! Balance ' + coins() + '.';
    };
    root.querySelectorAll('.cab').forEach(function (b) { b.onclick = function () { select(b.dataset.game); }; });
    root.querySelector('#arc-start').onclick = function () {
      stop(); pads.innerHTML = ''; document.onkeydown = null; setScore(0); playing = true;
      if (coins() >= 10) { setCoins(coins() - 10); msg.textContent = '🕹️ Premium play -10 coins · ' + META[current][0] + ' — go, champion! Prize badge at 200+.'; } else { msg.textContent = '🕹️ Free play · ' + META[current][0] + ' — claim daily coins for premium prize rounds!'; }
      GAMES[current]();
    };
    select('shooter');
  });
})();
