(function(){"use strict";
/* Latest cards — MENU ONLY (2026-12-08, Malik's direction).
   Malik said: the Latest section comes off the homepage; the cards live
   inside the menu button only. Posts are as Malik himself (Malik The Don),
   first person, best recent content only. Not Angel, not a homepage section. */
var POSTS=[
 {text:"ARMONIA — GOLD HEART. Official music video, out now. Black and gold, that's how my heart beats. Grant Boy Records x Meechie's World Inc. MWTV all day. #MeechiesWorld #HeavenOnEarth #MWTV",
  url:"https://facebook.com/reel/2044117412919756/",product:"",price:"",date:"2026-12-07"},
 {text:"MALIK THE DON — Premium Hoodie. My name, my movement, heavyweight luxury. More than clothing — it's a movement. meechiesworldinc.com #MeechiesWorld #BlackAndGold #ItsAMovement",
  url:"https://facebook.com/reel/1032279415872410/",product:"35720747",price:"$100",date:"2026-12-07"},
 {text:"ANGEL — I RUN THIS HOUSE. My manager, my right hand. Heaven On Earth album out now on Grant Boy Records. #MeechiesWorld #HeavenOnEarth #MWTV",
  url:"https://www.instagram.com/reel/DgptzbavfKC/",product:"",price:"",date:"2026-12-07"},
 {text:"MWTV ALL DAY — Premium Hoodie. My station, my shows, my world. Tap in at meechiesworldinc.com #MeechiesWorld #MWTV #BlackAndGold",
  url:"https://facebook.com/reel/1184918170893174/",product:"35720765",price:"$100",date:"2026-12-07"},
 {text:"SERAPHINA — BURNING ONES. My security angel, first wall of the house. Heaven On Earth, Grant Boy Records. #MeechiesWorld #HeavenOnEarth",
  url:"https://www.instagram.com/reel/Dgpt4EkPLOR/",product:"",price:"",date:"2026-12-07"},
 {text:"MALIK THE DON — Luxury Windbreaker. Built from nothing, dressed like the Don. meechiesworldinc.com #MeechiesWorld #ItsAMovement",
  url:"https://facebook.com/reel/1115198074901229/",product:"35725710",price:"$100",date:"2026-12-07"},
 {text:"ARMONIA — WAKE UP YOUR BRAIN. Teaching through the music, that's the mission. Grant Boy Records. #MeechiesWorld #HeavenOnEarth #MWTV",
  url:"https://www.instagram.com/reel/DgptpTSvp2z/",product:"",price:"",date:"2026-12-07"},
 {text:"HEAVEN ON EARTH CREST — Premium Hoodie. The album, the movement, the crest. More than clothing — it's a movement. #MeechiesWorld #HeavenOnEarth #BlackAndGold",
  url:"https://facebook.com/reel/1000899019309657/",product:"35720755",price:"$100",date:"2026-12-07"}
];
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function killOld(){var o=document.getElementById("book-recent");if(o)o.remove();}
function build(){
 var wrap=document.createElement("div");wrap.id="malik-posts";
 wrap.setAttribute("aria-label","Latest from Malik");
 var h=document.createElement("h3");h.className="mp-title";h.textContent="Latest from Malik";wrap.appendChild(h);
 POSTS.forEach(function(p){
  var card=document.createElement("article");card.className="mp-post";
  var buy=p.product?"<a class='buy' target='_blank' rel='noopener' href='https://meechiesworld-inc.printify.me/product/"+p.product+"'>Shop "+esc(p.price)+"</a>":"";
  card.innerHTML="<div class='mp-head'><span class='mp-av' aria-hidden='true'>M</span>"+
   "<div class='mp-who'><b>Malik The Don</b><span class='mp-badge'>Owner</span>"+
   "<small>@malik.thedon · Meechie's World Inc. · "+esc(p.date)+"</small></div></div>"+
   "<p class='mp-text'>"+esc(p.text)+"</p>"+
   "<div class='mp-acts'><a target='_blank' rel='noopener' href='"+esc(p.url)+"'>View post</a>"+buy+"</div>";
  wrap.appendChild(card);
 });
 return wrap;
}
function css(){
 if(document.getElementById("malik-posts-css"))return;
 var st=document.createElement("style");st.id="malik-posts-css";st.textContent=
 "#malik-posts{display:grid;gap:10px;margin:16px 0 4px;text-align:left}"+
 "#malik-posts .mp-title{margin:4px 2px 2px;color:#f0cf78;font-family:Cinzel,Georgia,serif;font-size:18px;letter-spacing:.04em}"+
 "#malik-posts .mp-post{border:1px solid rgba(216,180,90,.45);border-radius:16px;background:linear-gradient(160deg,rgba(216,180,90,.09),rgba(255,255,255,.015));padding:12px 14px}"+
 "#malik-posts .mp-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}"+
 "#malik-posts .mp-av{width:40px;height:40px;border-radius:50%;border:2px solid #d8b45a;background:radial-gradient(circle at 35% 30%,#f4d98a,#8c6d26 70%);color:#171106;font-family:'Cinzel Decorative',Cinzel,serif;font-weight:800;font-size:18px;display:flex;align-items:center;justify-content:center;flex:none}"+
 "#malik-posts .mp-who{min-width:0}#malik-posts .mp-who b{color:#f7ead0;font-size:14px}"+
 "#malik-posts .mp-badge{display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid rgba(244,217,138,.75);border-radius:999px;color:#f4d98a;font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}"+
 "#malik-posts .mp-who small{display:block;color:#9c8f6f;font-size:11.5px}"+
 "#malik-posts .mp-text{color:#efe3c6;font-size:14px;line-height:1.55;margin:0 0 10px;white-space:pre-wrap}"+
 "#malik-posts .mp-acts{display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid rgba(216,180,90,.25);padding-top:10px}"+
 "#malik-posts .mp-acts a{text-decoration:none;font-weight:700;font-size:13px;padding:8px 14px;border-radius:999px;border:1px solid #8c6d26;color:#f0cf78}"+
 "#malik-posts .mp-acts a.buy{background:linear-gradient(180deg,#f0cf78,#d4a843);color:#171410;border-color:#d4a843}";
 document.head.appendChild(st);
}
function inject(){
 killOld();css();
 var sheet=document.querySelector(".appmore .sheet");
 if(!sheet||sheet.querySelector("#malik-posts"))return;
 sheet.appendChild(build());
}
function hook(){
 killOld();
 document.addEventListener("click",function(e){
  if(e.target.closest&&e.target.closest("#hdr-menu,#app-more")){
   setTimeout(inject,0);setTimeout(inject,60);setTimeout(inject,250);
  }
 },false);
 var more=document.querySelector(".appmore");
 if(more&&window.MutationObserver){
  new MutationObserver(function(){if(!more.hidden)inject();}).observe(more,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",hook);else hook();
setTimeout(hook,1200);setTimeout(killOld,500);setTimeout(killOld,2500);
})();
