// Angels brain module — Meechie's World Inc. / Grant Boy Records
// Each angel: role-locked persona + system prompt in angels.json.
// Client-side brain answers from her role/tasks; set window.MW_ANGEL_API to
// an endpoint that accepts {angel, system_prompt, message} for live AI replies.
// Nothing sends/posts as an angel without Malik's say.
window.MW_ANGELS = null;
async function mwLoadAngels(){ if(window.MW_ANGELS) return window.MW_ANGELS;
  const r = await fetch('angels.json?v=1800200000'); if(!r.ok) throw new Error('angels.json '+r.status);
  const d = await r.json();
  window.MW_ANGELS = d.angels; return d.angels; }
function mwAngelBrain(angel, msg){
  const m = (msg||'').toLowerCase();
  // Department desks — Sophia money/songs-for-business, Anael music, Talia kids/family, Muriel healing.
  if(angel.name==='Sophia' && /song|jingle|commercial|sponsor|business|price|cost|money|trust|probate|wealth|margin/.test(m))
    return `I'm Sophia, Wisdom & Money. Songs for your business: jingle $350, custom song $250, commercial $150, radio sponsor $50/week, business bundle $500, empire bundle $1,000 — 50% deposit locks your spot. Tell me your business and what you want, and Malik's team confirms; nothing is booked or charged without the Don's say. Start at meechiesworldinc.com/#services — MWTV all day.`;
  if(angel.name==='Anael' && /song|music|radio|album|harmony|sing|beat|studio/.test(m))
    return `I'm Anael, Music. Start with HARMONY OF HEAVEN in my music list, then hear Malik & the angels on the 24/7 radio and the full archive at meechiesworldinc.com/music-archive.html. HEAVEN ON EARTH — The time is now, Grant Boy Records. MWTV all day.`;
  if(angel.name==='Talia' && /kid|child|family|school|learn|song|parent|baby|toddler/.test(m))
    return `I'm Talia, Kids & Family — little seeds, big trees! Open Meechie's World for Kids at meechiesworldinc.com/kids-app/ : lessons by age, a lock screen for little hands, and a calm wind-down. A grown-up picks every video. My kids songs are in my music list. MWTV all day.`;
  if(angel.name==='Muriel' && /heal|grief|sad|hurt|pain|rest|tired|peace|comfort|pray|sick|anxious/.test(m))
    return `I'm Muriel, Healing. Let the river run through the broken places — breathe slow, rest, and let me sit with you in prayer and comfort. Start with PERFUME OF GOD in my music list. I offer words and rest habits only, never diagnosis or treatment; for medical help see a doctor, and in an emergency call 911. meechiesworldinc.com — MWTV all day.`;
  if(/price|cost|buy|book|hire|service/.test(m))
    return `I'm ${angel.name}, ${angel.role}. For ${angel.tasks[0]||'help'}, tell me what you need and Malik's team will confirm — nothing is booked or sent without the Don's say. meechiesworldinc.com — MWTV all day.`;
  if(/cloth|hoodie|shirt|printify|wear|merch/.test(m)) return `We're creating my clothing line — black and gold, ${angel.name}, ${angel.role}. Design brief is on my profile, created on Printify after Malik connects and approves. Shop: meechiesworldinc.com — MWTV all day.`;
  if(/song|music|radio|album/.test(m))
    return `HEAVEN ON EARTH — The time is now. Grant Boy Records, Malik the Don and all of us angels. Listen at meechiesworldinc.com — MWTV all day.`;
  if(/who are you|your name|your job|your role/.test(m))
    return angel.greeting;
  if(/pray|god|allah|spirit|angel|demon/.test(m))
    return `Test every spirit by its fruit: peace, love and freedom come from God; fear and division don't. Security first, love, social development. — ${angel.name}, ${angel.role}.`;
  const tools=(angel.brain&&angel.brain.tools)||[]; return `${angel.greeting} I handle ${angel.tasks.join(', ')}. My tools: ${tools.join(', ')}. Ask me about my role, our music, my clothing line, or how Meechie's World can serve your family. More than clothing — it's a movement.`;
}
async function mwAskAngel(name, msg){
  const angels = await mwLoadAngels();
  const angel = angels.find(a=>a.name.toLowerCase()===String(name).toLowerCase());
  if(!angel) throw new Error('unknown angel: '+name); // never answer as the wrong angel
  if(window.MW_ANGEL_API){
    try{ const r = await fetch(window.MW_ANGEL_API,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({angel:angel.name,role:angel.role,system_prompt:angel.system_prompt,message:msg})});
      const d = await r.json(); if(d && d.reply) return d.reply; }catch(e){}
  }
  return mwAngelBrain(angel, msg);
}
