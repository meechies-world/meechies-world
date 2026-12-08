/* Haniel — Joy, in charge of Games. Luxury black-and-gold game floor.
   Free playable game, no coins, no gambling: tap the golden light, dodge shadow. */
(function () {
  'use strict';
  var MEN = ['Chamuel', 'Ariel', 'Cassiel', 'Raguel', 'Remiel', 'Gabriel'];
  function pronoun(name) { return MEN.indexOf(name) >= 0 ? 'his' : 'her'; }

  /* Pure game logic (unit-testable without a DOM) */
  function createGame(opts) {
    opts = opts || {};
    var duration = opts.duration || 30000;
    var state = { score: 0, combo: 0, best: 0, hits: 0, misses: 0, playing: false, endsAt: 0 };
    return {
      state: state,
      start: function (now) {
        state.score = 0; state.combo = 0; state.hits = 0; state.misses = 0;
        state.playing = true; state.endsAt = now + duration;
        return state;
      },
      tap: function (kind, now) {
        if (!state.playing || now >= state.endsAt) { state.playing = false; return state; }
        if (kind === 'gold') {
          state.combo += 1; state.hits += 1;
          state.score += 10 + Math.min(40, (state.combo - 1) * 2);
        } else {
          state.combo = 0; state.misses += 1;
          state.score = Math.max(0, state.score - 15);
        }
        if (state.score > state.best) state.best = state.score;
        return state;
      },
      tick: function (now) {
        if (state.playing && now >= state.endsAt) state.playing = false;
        return state;
      },
      timeLeft: function (now) { return Math.max(0, state.endsAt - now); }
    };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createGame: createGame, pronoun: pronoun };
  }
  if (typeof document === 'undefined') return;

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    var section = document.getElementById('v-games');
    if (!section || section.dataset.hanielLuxury) return;
    section.dataset.hanielLuxury = '1';
    var wrap = section.querySelector('.wrap') || section;

    var style = document.createElement('style');
    style.textContent = [
      '#v-games{position:relative;background:radial-gradient(90% 55% at 50% -5%,#e8c15a33,transparent 70%),radial-gradient(60% 40% at 92% 30%,#e8c15a1f,transparent),#030201}',
      '.haniel-hero{position:relative;overflow:hidden;border-radius:28px;border:1px solid #e8c15a99;box-shadow:0 30px 80px #000d,0 0 0 6px #0a0602,0 0 60px #e8c15a2e;background:#0a0602;margin:0 auto 34px;max-width:1080px}',
      '.haniel-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 18%;filter:saturate(1.12) contrast(1.05)}',
      '.haniel-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#030201e6 0%,#03020199 46%,transparent 78%),linear-gradient(0deg,#030201d9,transparent 55%)}',
      '.haniel-in{position:relative;z-index:2;padding:clamp(28px,6vw,64px);max-width:640px;color:#fff3cf}',
      '.haniel-in .kick{font-family:Cinzel,Georgia,serif;letter-spacing:.42em;font-size:11px;text-transform:uppercase;color:#ffe9a8}',
      '.haniel-in h2{font-family:\'Cinzel Decorative\',Cinzel,Georgia,serif;font-size:clamp(38px,8vw,72px);line-height:.95;margin:12px 0;text-transform:uppercase;background:linear-gradient(180deg,#fffbe9,#ffe9a8 35%,#e8c15a 58%,#8a6414);-webkit-background-clip:text;background-clip:text;color:transparent}',
      '.haniel-in p{font-size:clamp(16px,3.6vw,20px);line-height:1.55;text-shadow:0 2px 14px #000}',
      '.haniel-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}',
      '.haniel-chips span{border:1px solid #e8c15aaa;border-radius:999px;padding:8px 14px;background:#000000a6;color:#ffe9a8;letter-spacing:.14em;font-size:11px;text-transform:uppercase}',
      '.joy-game{max-width:1080px;margin:0 auto 34px;border-radius:28px;border:1px solid #e8c15a88;background:linear-gradient(180deg,#160d04,#030201);box-shadow:0 26px 70px #000c,inset 0 0 60px #e8c15a14;padding:clamp(18px,4vw,34px);color:#fff3cf}',
      '.joy-top{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center}',
      '.joy-top h3{font-family:\'Cinzel Decorative\',Cinzel,Georgia,serif;margin:0;font-size:clamp(26px,5vw,40px);text-transform:uppercase;letter-spacing:.04em;color:#ffe9a8}',
      '.joy-hud{display:flex;gap:10px;flex-wrap:wrap;font-size:14px}',
      '.joy-hud b{color:#ffe9a8;font-size:20px}',
      '.joy-stage{position:relative;height:min(56svh,460px);min-height:320px;margin-top:18px;border-radius:22px;overflow:hidden;border:1px solid #e8c15a66;background:radial-gradient(70% 60% at 50% 0%,#e8c15a2b,transparent 70%),#050302;touch-action:manipulation}',
      '.joy-orb{position:absolute;width:64px;height:64px;min-width:56px;min-height:56px;border-radius:50%;border:2px solid #ffe9a8;cursor:pointer;transform:translate(-50%,-50%);touch-action:manipulation}',
      '.joy-orb.gold{background:radial-gradient(circle at 35% 30%,#fffbe9,#ffe9a8 38%,#e8c15a 68%,#8a6414);box-shadow:0 0 34px #e8c15acc,0 10px 26px #000a}',
      '.joy-orb.shadow{background:radial-gradient(circle at 35% 30%,#3a332a,#14100b 65%,#000);border-color:#8a6414;box-shadow:0 0 18px #000}',
      '.joy-orb:focus-visible,.joy-btn:focus-visible{outline:3px solid #ffe9a8;outline-offset:3px}',
      '.joy-btn{font-family:Cinzel,Georgia,serif;min-height:52px;padding:14px 28px;border-radius:999px;border:1px solid #ffe9a8;background:linear-gradient(180deg,#ffe9a8,#e8c15a 55%,#b98a2e);color:#160d04;font-weight:800;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}',
      '.joy-msg{min-height:28px;margin:14px 0 0;font-size:17px}',
      '@media(max-width:640px){.haniel-hero{min-height:520px}.haniel-in{padding-top:250px}.joy-stage{height:52svh}.joy-orb{width:72px;height:72px}}',
      '@media(prefers-reduced-motion:reduce){.haniel-hero img{animation:none}}'
    ].join('\n');
    document.head.appendChild(style);

    var hero = document.createElement('div');
    hero.className = 'haniel-hero';
    hero.innerHTML =
      '<img id="haniel-pic" alt="Haniel — Joy of Meechie\'s World, in charge of Games" decoding="async">' +
      '<div class="haniel-in"><div class="kick">Haniel · Joy · In Charge of Games</div>' +
      '<h2>The Golden<br>Game Floor</h2>' +
      '<p>I\'m Haniel, Joy. Grace of God — smile, the light is on you. ' +
      'Every game here is mine to run: black and gold, cinematic, never basic. ' +
      'Play free right now, battle in the Arena, and chase the Coin Jackpot.</p>' +
      '<div class="haniel-chips"><span>Free to play</span><span>Phone ready</span>' +
      '<span>Gold Rush Arena</span><span>Coin Jackpot</span><span>MWTV all day</span></div></div>';

    var gameBox = document.createElement('div');
    gameBox.className = 'joy-game';
    gameBox.innerHTML =
      '<div class="joy-top"><div><h3>Haniel\'s Golden Joy</h3>' +
      '<p style="margin:6px 0 0">Tap the golden light. Dodge the shadow. 30 seconds, free, no coins needed.</p></div>' +
      '<div class="joy-hud" aria-live="polite"><span>Score <b id="joy-score">0</b></span>' +
      '<span>Combo <b id="joy-combo">0</b></span><span>Time <b id="joy-time">30</b></span>' +
      '<span>Best <b id="joy-best">0</b></span></div></div>' +
      '<div class="joy-stage" id="joy-stage" aria-label="Haniel Golden Joy game stage"></div>' +
      '<p class="joy-msg" id="joy-msg">Haniel says: press Play, then tap every golden orb you see.</p>' +
      '<button class="joy-btn" type="button" id="joy-play">Play — Free</button>';

    var head = wrap.querySelector('.section-head');
    if (head && head.nextSibling) {
      wrap.insertBefore(hero, head.nextSibling);
      wrap.insertBefore(gameBox, hero.nextSibling);
    } else {
      wrap.insertBefore(gameBox, wrap.firstChild);
      wrap.insertBefore(hero, gameBox);
    }

    /* Haniel portrait: reuse the approved angels picture, loaded only
       when the Games section is first shown (perf: no cost elsewhere). */
    var picLoaded = false;
    function loadHanielPic() {
      if (picLoaded) return; picLoaded = true;
      window.__ANGEL_PIC = window.__ANGEL_PIC || {};
      if (window.__ANGEL_PIC.haniel) {
        document.getElementById('haniel-pic').src = window.__ANGEL_PIC.haniel; return;
      }
      var s = document.createElement('script');
      s.src = 'angels-img-data/haniel.js?v=1800200000';
      s.onload = function () {
        if (window.__ANGEL_PIC.haniel) document.getElementById('haniel-pic').src = window.__ANGEL_PIC.haniel;
      };
      document.head.appendChild(s);
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { loadHanielPic(); io.disconnect(); } });
      }, { rootMargin: '400px' });
      io.observe(hero);
    } else loadHanielPic();

    /* Playable game wiring */
    var game = createGame({ duration: 30000 });
    try { game.state.best = parseInt(localStorage.getItem('mw-haniel-joy-best') || '0', 10) || 0; } catch (e) {}
    var stage = document.getElementById('joy-stage');
    var scoreEl = document.getElementById('joy-score');
    var comboEl = document.getElementById('joy-combo');
    var timeEl = document.getElementById('joy-time');
    var bestEl = document.getElementById('joy-best');
    var msgEl = document.getElementById('joy-msg');
    var playBtn = document.getElementById('joy-play');
    var timer = null, spawner = null;
    bestEl.textContent = game.state.best;

    function render(now) {
      scoreEl.textContent = game.state.score;
      comboEl.textContent = game.state.combo;
      bestEl.textContent = game.state.best;
      timeEl.textContent = Math.ceil(game.timeLeft(now || Date.now()) / 1000);
    }
    function spawn() {
      if (!game.state.playing) return;
      var gold = Math.random() < 0.78;
      var orb = document.createElement('button');
      orb.type = 'button';
      orb.className = 'joy-orb ' + (gold ? 'gold' : 'shadow');
      orb.setAttribute('aria-label', gold ? 'Golden light — tap it' : 'Shadow — do not tap');
      orb.style.left = (10 + Math.random() * 80) + '%';
      orb.style.top = (12 + Math.random() * 76) + '%';
      orb.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        game.tap(gold ? 'gold' : 'shadow', Date.now());
        msgEl.textContent = gold
          ? 'Joy! +' + 'light — combo ' + game.state.combo + '.'
          : 'Shadow touched — shake it off, keep smiling.';
        orb.remove(); render();
      });
      stage.appendChild(orb);
      setTimeout(function () { if (orb.parentNode) orb.remove(); }, 1150);
    }
    function finish() {
      clearInterval(timer); clearInterval(spawner);
      stage.innerHTML = '';
      playBtn.disabled = false;
      playBtn.textContent = 'Play Again — Free';
      try { localStorage.setItem('mw-haniel-joy-best', String(game.state.best)); } catch (e) {}
      msgEl.textContent = 'Time! Score ' + game.state.score + ' — ' + game.state.hits +
        ' golden lights, best ' + game.state.best + '. Haniel says: joy looks good on you. ' +
        'Now try Gold Rush Arena and the Coin Jackpot below.';
      render();
    }
    playBtn.addEventListener('click', function () {
      loadHanielPic();
      game.start(Date.now());
      stage.innerHTML = '';
      playBtn.disabled = true;
      playBtn.textContent = 'Playing…';
      msgEl.textContent = 'Go! Tap the golden light, dodge the shadow.';
      render();
      spawn(); spawn();
      spawner = setInterval(spawn, 620);
      timer = setInterval(function () {
        game.tick(Date.now()); render();
        if (!game.state.playing) finish();
      }, 200);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && game.state.playing) { game.state.playing = false; finish(); }
    });
  });
})();
