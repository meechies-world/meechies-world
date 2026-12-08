/* MWTV SHOWS (Malik 2026-12-07): TV plays Malik's own cartoons ONLY, TV shows,
   short dramas + commercials on a 24/7 schedule — not movies, not a poster.
   Master screen autoplay MUTED (Grant Boy Records radio is the sound) unless TV sound on.
   Guide lists now/next + full lineup; tap a playable title to watch it now. */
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
{t:"The Last Light — Short Drama",k:"Short Drama",u:"/media/the-last-light-final-v2.mp4",d:60},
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
var manual=-1;
function paintGuide(cur){
 var now=document.getElementById("tw-g-now"),n1=document.getElementById("tw-g-next1"),
     n2=document.getElementById("tw-g-next2"),note=document.getElementById("tw-g-note");
 if(!now)return;
 var a=S[cur],b=S[(cur+1)%S.length],c=S[(cur+2)%S.length];
 now.innerHTML="▶ <b>NOW:</b> "+a.t+" <small>("+a.k+")</small>";
 n1.innerHTML="⏭ <b>NEXT:</b> "+b.t;
 n2.innerHTML="⏭ <b>THEN:</b> "+c.t;
 var what=document.getElementById("tw-what");if(what)what.textContent="📺 "+a.t;
 var sb=document.getElementById("tw-vstandby");if(sb)sb.style.display="none";
 ["tw-g-comedy","tw-g-family"].forEach(function(id){var e=document.getElementById(id);if(e)e.innerHTML="";});
 if(note)note.innerHTML="MWTV 24/7 — Malik's cartoons, shows, short dramas & commercials. Grant Boy Records radio is the sound; tap TV SOUND for show audio.<br>"+
  S.map(function(x,i){return '<a href="#" data-mwshow="'+i+'" style="color:#f5c451">'+(i===cur?"▶ ":"")+x.t+"</a>";}).join(" · ");
}
var errStreak=0;
function ensureTw(){
 var stage=document.getElementById("tw-stage");if(!stage)return null;
 var sb=document.getElementById("tw-vstandby");if(sb)sb.style.display="none";
 var v=document.getElementById("mw-shows-video");
 if(!v){v=document.createElement("video");v.id="mw-shows-video";v.muted=true;v.autoplay=true;v.playsInline=true;v.preload="auto";
  v.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:7;opacity:1";
  stage.appendChild(v);
  v.addEventListener("ended",function(){var nxt=manual>=0?(manual+1)%S.length:slot(Date.now()).i;manual=-1;play(nxt,0);});
  v.addEventListener("error",function(){if(errStreak++<S.length)setTimeout(function(){play((manual+1+S.length)%S.length,0);},800);});
  v.addEventListener("playing",function(){errStreak=0;var b=document.getElementById("tw-vstandby");if(b)b.style.display="none";});
 }
 return v;
}
function play(i,off){
 var v=document.getElementById("mn-video");if(!v)return;
 var x=S[i];manual=i;
 v.loop=false;v.removeAttribute("poster");
 if(v.dataset.mwshow!==x.u){v.dataset.mwshow=x.u;v.src=x.u;}
 var seek=function(){try{if(off&&off>2&&v.duration&&off<v.duration-2)v.currentTime=off;}catch(e){}};
 if(v.readyState>=1)seek();else v.addEventListener("loadedmetadata",seek,{once:true});
 var st=document.getElementById("mn-tv-status");
 if(st)st.textContent="▶ MW TV — "+x.t+" · Grant Boy Records radio is the sound";
 var bar=document.querySelector(".mn-bar span");
 if(bar)bar.textContent="MW TV — "+x.t;
 paintGuide(i);
 var tv=ensureTw();
 if(tv){if(tv.dataset.mwshow!==x.u){tv.dataset.mwshow=x.u;tv.src=x.u;}
  var tseek=function(){try{if(off&&off>2&&tv.duration&&off<tv.duration-2)tv.currentTime=off;}catch(e){}};
  if(tv.readyState>=1)tseek();else tv.addEventListener("loadedmetadata",tseek,{once:true});
  var tp=tv.play();if(tp&&tp.catch)tp.catch(function(){});}
 var p=v.play();if(p&&p.catch)p.catch(function(){var b=document.getElementById("mn-play");if(b)b.hidden=false;});
}
function tick(){
 if(manual>=0){var tv=ensureTw();paintGuide(manual);
  if(tv&&tv.paused&&!tv.ended&&(location.hash.indexOf("mwtv")>-1||document.body.dataset.view==="mwtv")){var tp=tv.play();if(tp&&tp.catch)tp.catch(function(){});}
  return;}
 var s=slot(Date.now()),v=document.getElementById("mn-video");
 if(!v)return;
 if(v.dataset.mwshow!==S[s.i].u||v.paused&&!v.ended)play(s.i,s.off);
 else paintGuide(s.i);
}
document.addEventListener("click",function(e){
 var a=e.target.closest&&e.target.closest("[data-mwshow]");
 if(a){e.preventDefault();play(+a.dataset.mwshow,0);return;}
 var g=e.target.closest&&e.target.closest("#tw-guidebtn,#tw-what");
 if(g){/* dj.js owns GUIDE open/close (tvGuideOn); intercepting here toggled
   it twice and chanGuidePaint re-hid it = dead GUIDE. Paint our lineup after
   dj opens; fallback-open only if dj never loaded. Never toggle TV sound. */
  setTimeout(function(){var gd=document.getElementById("tw-guide");if(!gd)return;
   if(gd.hidden&&!document.body.classList.contains("tw-guide-open")){
    gd.hidden=false;document.body.classList.add("tw-guide-open");gd.dataset.mwGuideFallback="1";}
   if(!gd.hidden)paintGuide(manual>=0?manual:slot(Date.now()).i);},350);
  return;}
 var c=e.target.closest&&e.target.closest("#tw-g-close");
 if(c){var g2=document.getElementById("tw-guide");
  if(g2&&g2.dataset.mwGuideFallback){g2.hidden=true;delete g2.dataset.mwGuideFallback;
   document.body.classList.remove("tw-guide-open");}
  /* else dj.js close handler owns it */}
},true);
window.addEventListener("hashchange",function(){setTimeout(tick,80);});
var v=document.getElementById("mn-video");
if(v)v.addEventListener("ended",function(){var nxt=manual>=0?(manual+1)%S.length:slot(Date.now()).i;manual=-1;play(nxt,0);});
window.MWTV_SHOWS={schedule:S,now:function(){return S[slot(Date.now()).i];},play:play};
tick();setInterval(tick,3000);
})();
