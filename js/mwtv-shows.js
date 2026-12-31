/* MWTV SHOWS smooth-stream fix 18031 (Malik 2026-12-08: "tv show skipping bad").
   ROOT CAUSE: old play() ran the SAME episode in BOTH #mn-video (home stage)
   and #mw-shows-video (fullscreen stage) at once = double download + double
   decode, competing with the Suno radio embed; tick() also re-seeked to the
   schedule offset every 3s whenever paused and repainted the whole guide.
   FIX: ONE active player only (visible stage), inactive player paused with
   src released; seek once on load; guide paints only on change; home TV
   pauses off-screen; featured #fv never competes; next episode warms only
   in the last 40s; stall = buffer, never reload-loop. */
(function(){"use strict";
var S=[
{t:"South Park in Meechie's World — E1 Pt 1",k:"Cartoon",u:"/media/barbershop-cartoon-v2-p1.mp4",d:301},
{t:"South Park in Meechie's World — E1 Pt 2",k:"Cartoon",u:"/media/barbershop-cartoon-v2-p2.mp4",d:301},
{t:"MWTV Commercial — MY EMPIRE Premiere",k:"Commercial",u:"/media/my-empire-commercial.mp4",d:60},
{t:"South Park in Meechie's World — E2 Pt 1",k:"Cartoon",u:"/media/dj-battle-cartoon-p1.mp4",d:301},
{t:"South Park in Meechie's World — E2 Pt 2",k:"Cartoon",u:"/media/dj-battle-cartoon-p2.mp4",d:302},
{t:"Commercial — Angel Manager Hoodie",k:"Commercial",u:"/media/doty-hoodie-60-commercial.mp4",d:60},
{t:"South Park in Meechie's World — E3 Pt 1",k:"Cartoon",u:"/media/spmw-ep3-p1.mp4",d:301},
{t:"South Park in Meechie's World — E3 Pt 2",k:"Cartoon",u:"/media/spmw-ep3-p2.mp4",d:302},
{t:"MY EMPIRE — E1 Pt 1",k:"TV Show",u:"/media/my-empire-ep1-v3-p1.mp4",d:150},
{t:"MY EMPIRE — E1 Pt 2",k:"TV Show",u:"/media/my-empire-ep1-v3-p2.mp4",d:150},
{t:"Commercial — Meechie's World Tee",k:"Commercial",u:"/media/mw-softstyle-tee-commercial.mp4",d:45},
{t:"South Park in Meechie's World — E4 Pt 1",k:"Cartoon",u:"/media/spmw-ep4-p1.mp4",d:301},
{t:"South Park in Meechie's World — E4 Pt 2",k:"Cartoon",u:"/media/spmw-ep4-p2.mp4",d:302},
{t:"MY EMPIRE — E1 Pt 3",k:"TV Show",u:"/media/my-empire-ep1-v3-p3.mp4",d:150},
{t:"MY EMPIRE — E1 Pt 4",k:"TV Show",u:"/media/my-empire-ep1-v3-p4.mp4",d:150},
{t:"Squishy Saga — S1E1 Pt 1 (Short Drama)",k:"Short Drama",u:"/media/squishy-saga-s1e1-p1.mp4",d:249},
{t:"Squishy Saga — S1E1 Pt 2 (Short Drama)",k:"Short Drama",u:"/media/squishy-saga-s1e1-p2.mp4",d:205},
{t:"Commercial — Cotton Comforter",k:"Commercial",u:"/media/cotton-comforter-commercial.mp4",d:60},
{t:"MY EMPIRE — E1 Pt 5",k:"TV Show",u:"/media/my-empire-ep1-v3-p5.mp4",d:150},
{t:"MY EMPIRE — E1 Pt 6",k:"TV Show",u:"/media/my-empire-ep1-v3-p6.mp4",d:150},
{t:"The Last Light — Episode 1",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep1.mp4",d:23},
{t:"The Last Light — Episode 2",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep2.mp4",d:29},
{t:"The Last Light — Episode 3",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep3.mp4",d:26},
{t:"The Last Light — Episode 4",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep4.mp4",d:28},
{t:"The Last Light — Episode 5",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep5.mp4",d:24},
{t:"The Last Light — Episode 6",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep6.mp4",d:28},
{t:"The Last Light — Episode 7",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep7.mp4",d:27},
{t:"The Last Light — Episode 8",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep8.mp4",d:30},
{t:"The Last Light — Episode 9",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep9.mp4",d:25},
{t:"The Last Light — Episode 10",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep10.mp4",d:31},
{t:"The Last Light — Episode 11",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep11.mp4",d:24},
{t:"The Last Light — Episode 12",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep12.mp4",d:26},
{t:"The Last Light — Episode 13",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep13.mp4",d:28},
{t:"The Last Light — Episode 14",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep14.mp4",d:25},
{t:"The Last Light — Episode 15",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep15.mp4",d:60},
{t:"The Last Light — Episode 16",k:"TV Show",u:"https://pub-4dd4847cc12b4ff79a360e9737f62884.r2.dev/mwtv/last-light-ep16.mp4",d:64},
{t:"HEAVEN ON EARTH — Angels (coming to MWTV)",k:"TV Show",u:"/media/mw-brand-promo.mp4",d:30},
{t:"Hagerstown — Malik's Show (coming to MWTV)",k:"TV Show",u:"/media/spot-bandz.mp4",d:60},
{t:"Friday Remake — Meechie's World (coming to MWTV)",k:"Short Drama",u:"/media/my-empire-commercial-v2.mp4",d:60},
{t:"HOOD SCREAM — Malik Original Parody (coming to MWTV)",k:"Cartoon",u:"/media/spot-trump-grillz.mp4",d:60},
{t:"South Park in Meechie's World — E5–E9 (uploading to MWTV)",k:"Cartoon",u:"/media/the-world-gone-be.mp4",d:120}
];

var total=S.reduce(function(a,x){return a+x.d;},0);
function slot(now){var t=((now/1000)%total+total)%total,acc=0;
 for(var i=0;i<S.length;i++){if(t<acc+S[i].d)return{i:i,off:t-acc,left:acc+S[i].d-t};acc+=S[i].d;}
 return{i:0,off:0,left:S[0].d};}
var manual=-1,cur=-1,lastGuide=-1,errStreak=0,mnVisible=true,warmed=-1,soundOn=false,radioWas=false;
function isTw(){return location.hash.indexOf("mwtv")>-1||(document.body&&document.body.dataset.view==="mwtv");}
function paintGuide(c){
 if(c===lastGuide)return; lastGuide=c;
 var now=document.getElementById("tw-g-now"),n1=document.getElementById("tw-g-next1"),
     n2=document.getElementById("tw-g-next2"),note=document.getElementById("tw-g-note");
 if(!now)return;
 var a=S[c],b=S[(c+1)%S.length],d=S[(c+2)%S.length];
 now.innerHTML="▶ <b>NOW:</b> "+a.t+" <small>("+a.k+")</small>";
 n1.innerHTML="⏭ <b>NEXT:</b> "+b.t;
 n2.innerHTML="⏭ <b>THEN:</b> "+d.t;
 var what=document.getElementById("tw-what");if(what)what.textContent="📺 "+a.t;
 var sb=document.getElementById("tw-vstandby");if(sb)sb.style.display="none";
 ["tw-g-comedy","tw-g-family"].forEach(function(id){var e=document.getElementById(id);if(e)e.innerHTML="";});
 if(note)note.innerHTML="MWTV 24/7 — Malik's cartoons, shows, short dramas & commercials. Grant Boy Records radio is the sound; tap TV SOUND for show audio.<br>"+
  S.map(function(x,i){return '<a href="#" data-mwshow="'+i+'" style="color:#f5c451">'+(i===c?"▶ ":"")+x.t+"</a>";}).join(" · ");
}
function ensureTw(){
 var stage=document.getElementById("tw-stage");if(!stage)return null;
 var sb=document.getElementById("tw-vstandby");if(sb)sb.style.display="none";
 var v=document.getElementById("mw-shows-video");
 if(!v){v=document.createElement("video");v.id="mw-shows-video";v.muted=true;v.playsInline=true;v.preload="auto";
  v.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:7;opacity:1";
  stage.appendChild(v);wire(v);}
 return v;
}
function release(v){if(!v)return;try{v.pause();}catch(e){}
 if(v.dataset.mwshow){delete v.dataset.mwshow;v.removeAttribute("src");
  var s=v.querySelector("source");if(s)s.remove();v.load();}}
function wire(v){
 if(v.dataset.mwWired)return;v.dataset.mwWired="1";
 v.addEventListener("ended",function(){if(v!==active())return;
  var nxt=manual>=0?(manual+1)%S.length:slot(Date.now()).i;manual=-1;play(nxt,0);});
 v.addEventListener("error",function(){if(v!==active())return;
  if(errStreak++<S.length)setTimeout(function(){play((cur+1+S.length)%S.length,0);},1200);});
 v.addEventListener("playing",function(){errStreak=0;
  var b=document.getElementById("tw-vstandby");if(b)b.style.display="none";});
}
function active(){return isTw()?ensureTw():document.getElementById("mn-video");}
function play(i,off){
 var v=active();if(!v)return;
 var other=isTw()?document.getElementById("mn-video"):document.getElementById("mw-shows-video");
 release(other);
 /* featured video never competes with the TV */
 var fv=document.getElementById("fv");if(fv&&!fv.paused&&isTw())fv.pause();
 var x=S[i];cur=i;manual=i;warmed=-1;
 v.loop=false;v.muted=!soundOn;v.volume=1;v.preload="auto";
 v.removeAttribute("poster");wire(v);
 var same=v.dataset.mwshow===x.u;
 if(!same){v.dataset.mwshow=x.u;v.src=x.u;
  var seek=function(){try{if(off&&off>2&&v.duration&&off<v.duration-2)v.currentTime=off;}catch(e){}};
  if(v.readyState>=1)seek();else v.addEventListener("loadedmetadata",seek,{once:true});}
 var st=document.getElementById("mn-tv-status");
 if(st)st.textContent="▶ MW TV — "+x.t+" · Grant Boy Records radio is the sound";
 var bar=document.querySelector(".mn-bar span");
 if(bar)bar.textContent="MW TV — "+x.t;
 paintGuide(i);
 if(document.hidden)return;
 if(!isTw()&&!mnVisible)return;
 var p=v.play();if(p&&p.catch)p.catch(function(){var b=document.getElementById("mn-play");if(b&&!isTw())b.hidden=false;});
}
function warmNext(){
 var v=active();if(!v||cur<0||!v.duration)return;
 var left=v.duration-v.currentTime;
 if(left>40||left<2)return;
 var nxt=(cur+1)%S.length;if(warmed===nxt)return;warmed=nxt;
 var w=document.getElementById("vod-warmer");
 if(w){w.muted=true;w.preload="auto";if(w.dataset.mwshow!==S[nxt].u){w.dataset.mwshow=S[nxt].u;w.src=S[nxt].u;}}
}
function tick(){
 if(document.hidden)return;
 var v=active();if(!v)return;
 if(cur<0){var s=slot(Date.now());play(s.i,s.off);return;}
 paintGuide(cur);warmNext();
 if(!isTw()&&!mnVisible){if(!v.paused)v.pause();return;}
 /* resume only — NEVER re-seek (re-seek = skipping); buffering keeps playing state */
 if(v.paused&&!v.ended&&v.readyState>=2){var p=v.play();if(p&&p.catch)p.catch(function(){});}
}
function setSound(on){soundOn=on;var v=active();
 if(on){radioWas=!!(window.MW_LIVE_DECKS&&MW_LIVE_DECKS.isPlaying&&MW_LIVE_DECKS.isPlaying());
  if(radioWas)MW_LIVE_DECKS.pause("tv");}
 if(v){v.muted=!on;v.volume=1;if(on){var p=v.play();if(p&&p.catch)p.catch(function(){});}}
 if(!on&&radioWas&&window.MW_LIVE_DECKS)MW_LIVE_DECKS.start();
 if(!on)radioWas=false;
 var b=document.getElementById("tw-sound");
 if(b)b.textContent=on?"\uD83D\uDD0A TV sound on \u2014 tap to mute":"\uD83D\uDD07 TV sound off \u2014 tap for sound";}
document.addEventListener("click",function(e){
 var sb=e.target.closest&&e.target.closest("#tw-sound");
 if(sb){e.preventDefault();setSound(!soundOn);return;}
 var a=e.target.closest&&e.target.closest("[data-mwshow]");
 if(a){e.preventDefault();play(+a.dataset.mwshow,0);return;}
 var g=e.target.closest&&e.target.closest("#tw-guidebtn,#tw-what");
 if(g){setTimeout(function(){var gd=document.getElementById("tw-guide");if(!gd)return;
   if(gd.hidden&&!document.body.classList.contains("tw-guide-open")){
    gd.hidden=false;document.body.classList.add("tw-guide-open");gd.dataset.mwGuideFallback="1";}
   if(!gd.hidden){lastGuide=-1;paintGuide(cur>=0?cur:slot(Date.now()).i);}},350);
  return;}
 var c=e.target.closest&&e.target.closest("#tw-g-close");
 if(c){var g2=document.getElementById("tw-guide");
  if(g2&&g2.dataset.mwGuideFallback){g2.hidden=true;delete g2.dataset.mwGuideFallback;
   document.body.classList.remove("tw-guide-open");}}
},true);
window.addEventListener("hashchange",function(){setTimeout(function(){
 /* stage switch: hand the same episode/position to the now-visible player */
 var from=isTw()?document.getElementById("mn-video"):document.getElementById("mw-shows-video");
 var pos=from&&from.dataset.mwshow?from.currentTime:0;
 if(cur>=0)play(cur,pos);else tick();},80);});
document.addEventListener("visibilitychange",function(){
 var v=active();if(!v)return;
 if(document.hidden){v.pause();}else tick();});
if(window.IntersectionObserver){
 var stage=document.getElementById("mn-stage");
 if(stage)new IntersectionObserver(function(es){mnVisible=es[0].isIntersecting;tick();},{threshold:0.15}).observe(stage);
}
window.MWTV_SHOWS={schedule:S,now:function(){return S[slot(Date.now()).i];},play:play};
tick();setInterval(tick,5000);
})();
