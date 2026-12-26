/* RADIO WALL (Malik law 2026-12-08): main site radio = Grant Boy Records Suno 444 ONLY.
   Old / ReverbNation / library / lifeline / FastCast songs NEVER autoplay or play in the
   background on the main site. They live on the radio/DJ side only (#dj, explicit tap).
   This script loads FIRST, before every other player, and walls the sources off. */
(function(){"use strict";
if(window.__MW_RADIO_WALL__)return;window.__MW_RADIO_WALL__=true;
var SUNO_HOST="d2lwuy8qc234o3.cloudfront.net";
var BLOCK_RE=/reverbnation\.com|fastcast4u\.com|scene12-brotherhood|lifeline\/radio-(playlist|dayparts)\.json|\/api\/rn-sync|halalmusic|soundclick\.com/i;
function onDjSide(){return /(^#dj\b|^#dj\/)/.test(location.hash||"");}
function isSunoRadio(el){try{return el.id==="mw-radio-audio"||isUserVoice(el);}catch(_){return false;}}
/* Not songs: voice notes / audio posts the member taps (visible controls), walkie + AI speech (flagged). */
function isUserVoice(el){try{return !!el.__mwVoice||el.hasAttribute("controls");}catch(_){return false;}}
function blockedSrc(s){return !!s&&BLOCK_RE.test(String(s));}
/* 1) Playback wall: no non-Suno AUDIO plays on main. Video (MWTV/VOD) untouched
      unless its src is a blocked old-song source. Explicit #dj booth exempt. */
try{
 var origPlay=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){
  var el=this,src=el.currentSrc||el.src||"";
  if(blockedSrc(src)&&!onDjSide()){try{el.pause();}catch(_){}return Promise.reject(new DOMException("Blocked by radio wall: old/library song on main site","NotAllowedError"));}
  if(el.tagName==="AUDIO"&&!isSunoRadio(el)&&!onDjSide()){
   /* library/old player (#audio, booth decks, saved songs) — main site: silence */
   try{el.pause();el.muted=true;}catch(_){}
   return Promise.reject(new DOMException("Blocked by radio wall: main radio is Grant Boy Suno 444 only","NotAllowedError"));
  }
  return origPlay.apply(el,arguments);
 };
}catch(_){}
/* 2) Fetch/XHR wall: old catalogs cannot even load into main-site players. */
try{
 var origFetch=window.fetch;
 if(origFetch)window.fetch=function(input,init){
  var url=typeof input==="string"?input:(input&&input.url)||"";
  if(blockedSrc(url)&&!onDjSide())return Promise.resolve(new Response(JSON.stringify({walled:true,songs:[],tracks:[]}),{status:200,headers:{"Content-Type":"application/json"}}));
  return origFetch.apply(this,arguments);
 };
 var origOpen=XMLHttpRequest.prototype.open;
 XMLHttpRequest.prototype.open=function(method,url){
  if(blockedSrc(url)&&!onDjSide()){this.__mwWalled=true;url="data:application/json,%7B%22walled%22%3Atrue%2C%22songs%22%3A%5B%5D%7D";}
  return origOpen.apply(this,arguments.length>2?[method,url].concat([].slice.call(arguments,2)):[method,url]);
 };
}catch(_){}
/* 3) Sweep: kill any stray audio element that appears/starts on main. */
function sweep(){
 if(onDjSide())return;
 try{document.querySelectorAll("audio").forEach(function(a){
  if(isSunoRadio(a))return;
  if(!a.paused){try{a.pause();}catch(_){}}
  a.muted=true;a.removeAttribute("autoplay");
 });}catch(_){}
}
try{
 if(window.MutationObserver){
  var mo=new MutationObserver(function(){sweep();});
  var start=function(){try{mo.observe(document.documentElement,{childList:true,subtree:true});}catch(_){}sweep();};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
 }
 document.addEventListener("play",function(e){
  var el=e.target;
  if(el&&el.tagName==="AUDIO"&&!isSunoRadio(el)&&!onDjSide()){try{el.pause();el.muted=true;}catch(_){}}
 },true);
 addEventListener("hashchange",sweep);
 setInterval(sweep,4000);
}catch(_){}
/* 4) Malik law 2026-12-14, tightened 2026-12-26: a feed video you are not
      viewing gets PAUSED and MUTED — scrolled mostly out of view (<50%
      visible), tab/page hidden, or feed view left. Native video/audio:
      muted=true + pause() (pause -> radio resumes via MW_videoSound).
      TikTok player iframes: official postMessage mute+pause. YouTube
      embeds with enablejsapi=1: postMessage mute+pauseVideo. Any other
      interacted-with embed has no pause API, so it is blanked out of view
      (guaranteed silence) and restored muted, never autoplaying, when
      scrolled back. Nothing auto-unmutes or auto-resumes on return — the
      viewer taps play/sound themselves. Scope is #feed only: Suno radio
      (#mw-radio-audio) and MWTV are never touched. */
try{
 var feedIO=null;
 function feedRatio(el){var r=el.getBoundingClientRect();if(!r.height)return 0;var vh=window.innerHeight||document.documentElement.clientHeight||0;var vis=Math.max(0,Math.min(r.bottom,vh)-Math.max(r.top,0));return vis/Math.min(r.height,vh||r.height);}
 function feedEls(){return document.querySelectorAll("#feed video,#feed audio,#feed iframe");}
 function feedRelease(){try{if(![].some.call(feedEls(),function(m){return m.tagName!=="IFRAME"&&!m.paused&&!m.muted;})){if(window.MW_videoSound&&MW_videoSound.end)MW_videoSound.end();}}catch(_){}}
 function feedIframeCmd(el){
  var src=el.__mwSrc||el.getAttribute("src")||"",win=null;
  try{win=el.contentWindow;}catch(_){}
  if(!win||!src||src==="about:blank")return false;
  try{
   if(/tiktok\.com\/player\//.test(src)){
    win.postMessage({"x-tiktok-player":true,type:"mute"},"https://www.tiktok.com");
    win.postMessage({"x-tiktok-player":true,type:"pause"},"https://www.tiktok.com");
    return true;
   }
   if(/youtube(-nocookie)?\.com\/embed\//.test(src)&&/[?&]enablejsapi=1/.test(src)){
    var origin=src.indexOf("youtube-nocookie")>-1?"https://www.youtube-nocookie.com":"https://www.youtube.com";
    win.postMessage(JSON.stringify({event:"command",func:"mute",args:[]}),origin);
    win.postMessage(JSON.stringify({event:"command",func:"pauseVideo",args:[]}),origin);
    return true;
   }
  }catch(_){}
  return false;
 }
 function feedStop(el){
  if(el.tagName==="VIDEO"||el.tagName==="AUDIO"){
   try{el.muted=true;}catch(_){}
   if(!el.paused){try{el.pause();}catch(_){}}
   feedRelease();
   return;
  }
  if(el.tagName==="IFRAME"&&el.__mwArmed&&!el.__mwStopped){
   el.__mwStopped=true;
   el.__mwSrc=el.getAttribute("src")||el.__mwSrc||"";
   if(!feedIframeCmd(el)){try{el.src="about:blank";}catch(_){}}
   feedRelease();
  }
 }
 function feedBack(el){
  if(el.tagName!=="IFRAME"||!el.__mwStopped)return;
  el.__mwStopped=false;
  /* API-stopped embeds keep their src and stay paused+muted until tapped.
     Blanked embeds come back muted with autoplay stripped. */
  if(el.__mwSrc&&(el.getAttribute("src")||"")==="about:blank"){
   var src=el.__mwSrc;
   try{
    var u=new URL(src,location.href);
    u.searchParams.delete("autoplay");
    if(/tiktok\.com\/player\//.test(src))u.searchParams.set("mute","1");
    if(/youtube(-nocookie)?\.com\/embed\//.test(src))u.searchParams.set("mute","1");
    src=u.toString();
   }catch(_){}
   try{el.src=src;}catch(_){}
  }
 }
 function feedCheck(){
  feedEls().forEach(function(el){
   if(document.hidden||feedRatio(el)<0.5)feedStop(el);else feedBack(el);
  });
 }
 function feedScan(){
  feedEls().forEach(function(el){
   if(el.tagName==="IFRAME"){
    if(/[?&]autoplay=1/.test(el.getAttribute("src")||""))el.__mwArmed=true;
    if(!el.__mwArmWired){
     el.__mwArmWired=true;
     var arm=function(){el.__mwArmed=true;};
     el.addEventListener("pointerdown",arm,true);
     el.addEventListener("focus",arm,true);
     if(el.parentNode)el.parentNode.addEventListener("pointerdown",arm,true);
    }
   }
   if(feedIO&&!el.__mwFeedObserved){el.__mwFeedObserved=true;feedIO.observe(el);}
  });
 }
 if(window.IntersectionObserver){
  feedIO=new IntersectionObserver(function(entries){entries.forEach(function(en){var el=en.target;if(document.hidden||!en.isIntersecting||feedRatio(el)<0.5)feedStop(el);else feedBack(el);});},{threshold:[0,0.5,1]});
 }
 var feedStart=function(){
  feedScan();
  try{new MutationObserver(feedScan).observe(document.documentElement,{childList:true,subtree:true});}catch(_){}
  feedCheck();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",feedStart);else feedStart();
 setInterval(feedScan,4000);
 document.addEventListener("visibilitychange",function(){if(document.hidden)feedEls().forEach(feedStop);});
 addEventListener("pagehide",function(){feedEls().forEach(feedStop);});
 addEventListener("hashchange",function(){setTimeout(feedCheck,60);});
 /* Clicking into a cross-origin iframe blurs the parent window and makes
    the iframe the active element — that counts as interacting with it. */
 addEventListener("blur",function(){
  try{
   var a=document.activeElement;
   if(a&&a.tagName==="IFRAME"&&a.closest&&a.closest("#feed"))a.__mwArmed=true;
  }catch(_){}
 });
 window.MW_FEED_PAUSE={scan:feedScan,stop:feedStop,check:feedCheck,ratio:feedRatio};
}catch(_){}
window.MW_RADIO_WALL={sunoHost:SUNO_HOST,mainOnly:"grant-boy-suno-444",djSide:onDjSide};
})();
