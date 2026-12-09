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
window.MW_RADIO_WALL={sunoHost:SUNO_HOST,mainOnly:"grant-boy-suno-444",djSide:onDjSide};
})();
