/* Live on the Decks 24/7 — Malik + angels only. TRUE AUTO rotation:
   only sources our own radio can start/advance itself after ONE tap on Start:
   hosted Malik MP3s (/lifeline/audio/) + angel full-cover songs on Malik's
   YouTube via the YouTube IFrame API (ENDED -> next, error -> skip).
   Single-song embeds that need a tap inside another player are NOT in this
   rotation; the full visible archive lives on /music-archive.html on demand.
   Shuffle bag: no repeats until the whole catalog cycles, then reshuffle. */
(function(){"use strict";
var CAT=[{"kind": "mp3", "title": "what is you saying you worshipping satin", "artist": "Malik", "src": "/lifeline/audio/f68448245c2242dfa9d8.mp3", "dur": 229}, {"kind": "mp3", "title": "they keep asking me howd i get llike this #1 on the charts", "artist": "Malik", "src": "/lifeline/audio/rn33117266i6fh5u.mp3", "dur": 405}, {"kind": "mp3", "title": "i give em wat i want", "artist": "Malik", "src": "/lifeline/audio/3e938d8b1d5e4f05beeb.mp3", "dur": 248}, {"kind": "mp3", "title": "point them niggas out that dont wana join my team", "artist": "Malik", "src": "/lifeline/audio/304e7d94a0194befa066.mp3", "dur": 243}, {"kind": "mp3", "title": "the world gone be what the world gone be", "artist": "Malik", "src": "/lifeline/audio/cc221417002b486cb618.mp3", "dur": 266}, {"kind": "mp3", "title": "imam malik", "artist": "Malik", "src": "/lifeline/audio/44605806dac14635be39.mp3", "dur": 528}, {"kind": "mp3", "title": "now watch me clean the streets", "artist": "Malik", "src": "/lifeline/audio/e4f1634f76f64f07846c.mp3", "dur": 263}, {"kind": "mp3", "title": "allah gave me this", "artist": "Malik", "src": "/lifeline/audio/561078ead1a4481bbed0.mp3", "dur": 280}, {"kind": "mp3", "title": "id be the man if i sold dope", "artist": "Malik", "src": "/lifeline/audio/33c9cc66b6b04e13b2e4.mp3", "dur": 251}, {"kind": "mp3", "title": "i keep them killas round me", "artist": "Malik", "src": "/lifeline/audio/1879e7272d87462aacb6.mp3", "dur": 186}, {"kind": "mp3", "title": "og -", "artist": "Malik", "src": "/lifeline/audio/rn33481139kesu4v.mp3", "dur": 284}, {"kind": "mp3", "title": "im the type a nigga take you out", "artist": "Malik", "src": "/lifeline/audio/rn33481163llp2bm.mp3", "dur": 201}, {"kind": "mp3", "title": "aint no body gone b there for u", "artist": "Malik", "src": "/lifeline/audio/rn33483912d2u1px.mp3", "dur": 275}, {"kind": "mp3", "title": "you know where i come from", "artist": "Malik", "src": "/lifeline/audio/rn33578337wlvkc8.mp3", "dur": 137}, {"kind": "mp3", "title": "my queen", "artist": "Malik", "src": "/lifeline/audio/rn3358975939etpg.mp3", "dur": 133}, {"kind": "mp3", "title": "i gave you my heart", "artist": "Malik", "src": "/lifeline/audio/rn33640782x86us8.mp3", "dur": 125}, {"kind": "mp3", "title": "i wana play wit yo body", "artist": "Malik", "src": "/lifeline/audio/rn33642580t74cud.mp3", "dur": 150}, {"kind": "mp3", "title": "I made it out the streets", "artist": "Malik", "src": "/lifeline/audio/rn336445974bnh25.mp3", "dur": 160}, {"kind": "mp3", "title": "malik the don im from the back block", "artist": "Malik", "src": "/lifeline/audio/rn3365150199wajx.mp3", "dur": 224}, {"kind": "mp3", "title": "i got them panties droppin", "artist": "Malik", "src": "/lifeline/audio/rn33654895ykq1zb.mp3", "dur": 117}, {"kind": "mp3", "title": "from the projects", "artist": "Malik", "src": "/lifeline/audio/rn33678319dnqerl.mp3", "dur": 178}, {"kind": "mp3", "title": "they been waiting", "artist": "Malik", "src": "/lifeline/audio/rn336809020rx8ad.mp3", "dur": 160}, {"kind": "mp3", "title": "We can do all night long the saga part 1 -///", "artist": "Malik", "src": "/lifeline/audio/rn33687876p0ki6d.mp3", "dur": 168}, {"kind": "mp3", "title": "im a dreamer baby", "artist": "Malik", "src": "/lifeline/audio/rn33707209jj4ix4.mp3", "dur": 163}, {"kind": "mp3", "title": "ya body remix freestyle", "artist": "Malik", "src": "/lifeline/audio/rn33707260ka0and.mp3", "dur": 257}, {"kind": "mp3", "title": "Smokey da bandit & Malik the don - i wana play wit yo body off pr rele- feat Smokey da bandit", "artist": "Malik", "src": "/lifeline/audio/rn33707538fnsun4.mp3", "dur": 185}, {"kind": "mp3", "title": "grant boy records presents 1 k beat the block down", "artist": "Malik", "src": "/lifeline/audio/rn337173128y2scs.mp3", "dur": 128}, {"kind": "mp3", "title": "223 remix feat the don malik", "artist": "Malik", "src": "/lifeline/audio/rn33728774812jhk.mp3", "dur": 248}, {"kind": "mp3", "title": "im gang bangin my chain hanging 2013", "artist": "Malik", "src": "/lifeline/audio/rn33730755l2l3xw.mp3", "dur": 278}, {"kind": "mp3", "title": "Pull up on me by ari feat malik the don", "artist": "Malik", "src": "/lifeline/audio/rn337356134yg4z9.mp3", "dur": 149}, {"kind": "mp3", "title": "when i pull up im like yea", "artist": "Malik", "src": "/lifeline/audio/rn33737042339dfd.mp3", "dur": 129}, {"kind": "mp3", "title": "she left her soul on the matress", "artist": "Malik", "src": "/lifeline/audio/rn337519384zlron.mp3", "dur": 138}, {"kind": "mp3", "title": "1 time", "artist": "Malik", "src": "/lifeline/audio/rn337637955hucng.mp3", "dur": 160}, {"kind": "mp3", "title": "nan one a yall takin nothin from me", "artist": "Malik", "src": "/lifeline/audio/a9da82beaeba46b4ac4e.mp3", "dur": 157}, {"kind": "mp3", "title": "i seek a better day", "artist": "Malik", "src": "/lifeline/audio/41dc1c7d17ed4b7bb347.mp3", "dur": 246}, {"kind": "mp3", "title": "allahu akbar", "artist": "Malik", "src": "/lifeline/audio/60a8cf566863408082ba.mp3", "dur": 220}, {"kind": "mp3", "title": "brotherhood", "artist": "Malik", "src": "/lifeline/audio/663aee6c306c4e81810b.mp3", "dur": 285}, {"kind": "mp3", "title": "I DREAM BIG", "artist": "Malik", "src": "/lifeline/audio/c340e5725d8e4c6e94d6.mp3", "dur": 274}, {"kind": "mp3", "title": "MAFIA", "artist": "Malik", "src": "/lifeline/audio/ada25a8df2c7486482fc.mp3", "dur": 350}, {"kind": "mp3", "title": "if u aint bowin on your knees then get from round me", "artist": "Malik", "src": "/lifeline/audio/a00905ce8d724992bd9b.mp3", "dur": 158}, {"kind": "mp3", "title": "clean up the streets the mixtape vol #1", "artist": "Malik", "src": "/lifeline/audio/d2508c08cef1426aa801.mp3", "dur": 245}, {"kind": "mp3", "title": "FOLLOW ME TO JENNA", "artist": "Malik", "src": "/lifeline/audio/a540e5e8248d4819b469.mp3", "dur": 318}, {"kind": "mp3", "title": "BISMILA NO LIMIT", "artist": "Malik", "src": "/lifeline/audio/ea06611cc00841e6a383.mp3", "dur": 316}, {"kind": "mp3", "title": "I'm living life different", "artist": "Malik", "src": "/lifeline/audio/f1bfa6012cc14d2eaa96.mp3", "dur": 248}, {"kind": "mp3", "title": "they want me to take a pic", "artist": "Malik", "src": "/lifeline/audio/b84546b6d0d1432a9236.mp3", "dur": 245}, {"kind": "mp3", "title": "i dont know if i do it could hurt you", "artist": "Malik", "src": "/lifeline/audio/8ca16e8165b349a39439.mp3", "dur": 245}, {"kind": "mp3", "title": "the picture", "artist": "Malik", "src": "/lifeline/audio/rn33106322wm109r.mp3", "dur": 306}, {"kind": "youtube", "title": "WAKE UP YOUR BRAIN", "artist": "Armonia", "id": "BdAXp0vw6tI", "dur": 220}, {"kind": "youtube", "title": "WE BUILD YOUR WORLD", "artist": "Armonia", "id": "TNbi0chTa5Y", "dur": 194}, {"kind": "youtube", "title": "I RUN THIS HOUSE", "artist": "Angel", "id": "WNcYf8NfZNg", "dur": 185}, {"kind": "youtube", "title": "BURNING ONES", "artist": "Seraphina", "id": "xTUYl81WUvY", "dur": 185}, {"kind": "youtube", "title": "HE WHO SEES GOD", "artist": "Chamuel", "id": "PhwAC_cJBp8", "dur": 232}, {"kind": "youtube", "title": "LION OF GOD", "artist": "Ariel", "id": "VRYS8FDWiks", "dur": 196}, {"kind": "youtube", "title": "BEAUTY OF GOD", "artist": "Jophiel", "id": "NchR0UZz2iw", "dur": 242}, {"kind": "youtube", "title": "GRACE OF GOD", "artist": "Haniel", "id": "XuygCEv3GvI", "dur": 243}, {"kind": "youtube", "title": "WISDOM HERSELF", "artist": "Sophia", "id": "KmV1sbl9DDI", "dur": 192}];
var KEY="mw-live-decks-247-v3", bag=[], pos=-1, playing=false, cur=null;
var yt=null, ytReady=false, ytPending=null, ytWanted=false, errStreak=0, advancing=false;
var root=document.getElementById("live-decks-247"); if(!root) return;
root.innerHTML='<div class="card" style="margin:18px 0;border:1px solid rgba(216,180,90,.65);background:linear-gradient(160deg,#171106,#050403 70%);box-shadow:0 0 34px rgba(216,180,90,.18)">'
+'<p class="eyebrow">🎛️ Live on the Decks · 24/7 · Grant Boy Records</p>'
+'<h3 style="margin-top:0;color:#f4d98a">Malik &amp; The Angels — Playing Through Your Radio, All Day</h3>'
+'<p class="muted">One tap starts it, then it plays itself song after song — shuffled, no repeats until the whole catalog cycles, then it reshuffles and keeps going. No tapping per song.</p>'
+'<div id="ld-now" style="font-weight:800;color:#f4d98a;margin:10px 0;font-size:1.05rem">Tap Start once — '+CAT.length+' songs in auto rotation</div>'
+'<div id="ld-yt-wrap" style="display:none;border:1px solid rgba(216,180,90,.5);border-radius:14px;overflow:hidden;margin:10px 0"><div id="ld-yt"></div></div>'
+'<audio id="ld-audio" controls preload="auto" style="width:100%;display:none"></audio>'
+'<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:14px">'
+'<button class="btn gold" type="button" id="ld-toggle" style="font-size:1.15rem;font-weight:900;padding:16px 26px;border-radius:999px">▶ START 24/7 — ONE TAP</button>'
+'<button class="btn ghost" type="button" id="ld-next" style="padding:14px 20px;border-radius:999px">Next ⏭</button>'
+'<span class="muted" id="ld-count"></span></div>'
+'<p class="muted" style="margin-top:12px">Full catalog archive (tap-to-play): <a href="/music-archive.html" style="color:#e8c15a">Music Archive — Radio Channel</a> · meechiesworldinc.com — MWTV all day</p></div>';
var audio=root.querySelector("#ld-audio"), now=root.querySelector("#ld-now"),
    tog=root.querySelector("#ld-toggle"), cnt=root.querySelector("#ld-count"),
    ytWrap=root.querySelector("#ld-yt-wrap");
function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function newBag(avoid){bag=shuffle(CAT.map(function(_,i){return i;}));
  if(avoid!=null&&bag.length>1&&bag[0]===avoid){var t=bag[0];bag[0]=bag[1];bag[1]=t;}pos=-1;save();}
function save(){try{localStorage.setItem(KEY,JSON.stringify({bag:bag,pos:pos}));}catch(_){}}
function load(){try{var s=JSON.parse(localStorage.getItem(KEY)||"null");
  if(s&&Array.isArray(s.bag)&&s.bag.length===CAT.length){bag=s.bag;pos=Math.min(s.pos||-1,bag.length-1);return;}}catch(_){}
  newBag(null);}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");}
function setNow(item){now.innerHTML="🎧 Now on the decks: "+esc(item.title)+" · "+esc(item.artist)
  +(item.kind==="youtube"?" · Angel full-cover":" · Malik original");
  cnt.textContent=(pos+1)+" / "+CAT.length+" this cycle · no repeats until it cycles";
  try{if(navigator.mediaSession&&window.MediaMetadata)
    navigator.mediaSession.metadata=new MediaMetadata({title:item.title,artist:item.artist,album:"Meechie's World Radio — Grant Boy Records"});}catch(_){}}
function skipSoon(){if(!playing)return;errStreak++;
  if(errStreak>=CAT.length){playing=false;tog.textContent="▶ START 24/7 — ONE TAP";
    now.textContent="⚠️ Every track failed to load — check connection, tap Start again.";return;}
  setTimeout(function(){if(playing)next();},700);}
function playAudio(){var p=audio.play();if(p&&p.catch)p.catch(function(){skipSoon();});}
function show(item){cur=item;setNow(item);save();
  if(item.kind==="youtube"){audio.pause();audio.removeAttribute("src");audio.style.display="none";
    ytWrap.style.display="block";ytWanted=true;
    if(ytReady&&yt){if(playing)yt.loadVideoById(item.id);else yt.cueVideoById(item.id);}
    else ytPending=item.id;
  }else{ytWanted=false;ytPending=null;
    if(ytReady&&yt&&yt.pauseVideo)try{yt.pauseVideo();}catch(_){}
    ytWrap.style.display="none";audio.style.display="block";
    audio.src=item.src;audio.load();if(playing)playAudio();}}
function next(){if(advancing)return;advancing=true;setTimeout(function(){advancing=false;},400);
  pos++;if(pos>=bag.length){var last=bag[bag.length-1];newBag(last);pos=0;}
  show(CAT[bag[pos]]);}
audio.addEventListener("ended",function(){if(playing&&cur&&cur.kind==="mp3")next();});
audio.addEventListener("error",function(){if(playing&&cur&&cur.kind==="mp3")skipSoon();});
audio.addEventListener("playing",function(){errStreak=0;});
/* YouTube IFrame API: our radio starts/advances these itself. */
/* Chain the global hook (dj.js, channels.js, vod.js share it) and start at once
   if the API is already loaded, else the rotation stalls on the first YouTube song. */
function ldInitYT(){if(yt)return;
  yt=new YT.Player("ld-yt",{width:"100%",height:"240",
    playerVars:{playsinline:1,rel:0,controls:1},
    events:{onReady:function(){ytReady=true;
        if(ytPending&&ytWanted){var id=ytPending;ytPending=null;
          if(playing)yt.loadVideoById(id);else yt.cueVideoById(id);}},
      onStateChange:function(e){
        if(e.data===YT.PlayerState.PLAYING)errStreak=0;
        if(e.data===YT.PlayerState.ENDED&&playing&&cur&&cur.kind==="youtube")next();},
      onError:function(){if(playing&&cur&&cur.kind==="youtube")skipSoon();}}});}
if(window.YT&&YT.Player)ldInitYT();
else{var ldPrevYT=window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady=function(){try{if(ldPrevYT)ldPrevYT();}catch(_){}ldInitYT();};
  var s=document.createElement("script");
  s.src="https://www.youtube.com/iframe_api";document.head.appendChild(s);}
root.querySelector("#ld-next").addEventListener("click",function(){
  playing=true;tog.textContent="⏸ Pause 24/7";next();});
tog.addEventListener("click",function(){
  if(!playing){playing=true;tog.textContent="⏸ Pause 24/7";
    if(!cur){next();return;}
    if(cur.kind==="mp3")playAudio();
    else if(ytReady&&yt)yt.playVideo();else ytPending=cur.id;
  }else{playing=false;tog.textContent="▶ START 24/7 — ONE TAP";
    audio.pause();if(ytReady&&yt&&yt.pauseVideo)try{yt.pauseVideo();}catch(_){}}});
load();
})();
