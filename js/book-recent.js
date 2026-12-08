(function(){"use strict";
/* Removed 2026-12-08 per Malik: the old curated section is down.
   Malik posts as himself in the Book feed instead (js/malik-posts.js).
   This stub also removes the old section if a cached page still renders it. */
function kill(){var s=document.getElementById("book-recent");if(s)s.remove();}
kill();
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",kill);
setTimeout(kill,500);setTimeout(kill,2000);
})();
