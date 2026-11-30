/* SFX Studio — AI asistent (beta). Runs without an API key on the free public pollinations.ai text service.
   Only website texts go there, never enquiries or client data. */
import { $, $$, esc, ic, toast, markdown, shareOrCopy } from './lib.js';
import { header } from './main.js';

const SYSTEM = `Jsi copywriter a SEO specialista české produkční firmy SFX production (video, foto, dron, 360° prohlídky Matterport, 3D, střih).
Působí v Ústeckém kraji, Libereckém kraji a v Praze. Tým: Jiří Hromádka (art director) a Jaroslav Lauerman (project manager).
Piš česky, srozumitelně, konkrétně a bez klišé, jako zkušený tvůrce, ne jako reklama. Nepoužívej pomlčky typu „—“. Nevymýšlej si čísla, ceny ani klienty.`;

/* one call to the free model; returns text (or parsed JSON). The free tier allows ~1 reply per 45 s,
   so when it says "retry after N s" we wait (onWait shows a countdown) and try again. */
let lastCall = 0;
export async function ask(prompt, {system = SYSTEM, json = false, temperature = 0.7, onWait = null} = {}){
  const body = {model:'openai', temperature, messages:[{role:'system', content:system + (json ? '\nOdpovídej POUZE platným JSON bez dalšího textu.' : '')}, {role:'user', content:prompt}]};
  const wait = async sec => { for(let i = Math.ceil(sec); i > 0; i--){ onWait && onWait(i); await new Promise(r => setTimeout(r, 1000)); } onWait && onWait(0); };
  const gap = 46000 - (Date.now() - lastCall); if(lastCall && gap > 0) await wait(gap / 1000);
  let lastErr;
  for(let i = 0; i < 4; i++){
    try{
      lastCall = Date.now();
      const r = await fetch('https://text.pollinations.ai/openai', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      const j = await r.json().catch(() => ({}));
      if(r.status === 402 || r.status === 429 || j.error?.code === 'FREE_LIMIT'){ const m = /(\d+)\s*s/.exec(j.error?.message || ''); await wait((m ? +m[1] : 45) + 1); lastErr = new Error('AI je vytížená, zkuste to prosím za chvilku.'); continue; }
      if(!r.ok) throw new Error(j.error?.message || j.error || 'AI neodpovídá (' + r.status + ').');
      let t = j.choices?.[0]?.message?.content || '';
      if(json){ t = t.replace(/^```(?:json)?\s*|\s*```$/g, ''); const k = [t.indexOf('{'), t.indexOf('[')].filter(x => x >= 0).sort((a, b) => a - b)[0] || 0; return JSON.parse(t.slice(k)); }
      return t.trim();
    }catch(e){ lastErr = e; if(e instanceof SyntaxError) break; }
  }
  throw lastErr;
}

/* translate any content object's Czech strings into English with the same shape */
export async function translateObj(cs, onWait){
  return ask(`Přelož do přirozené angličtiny všechny textové hodnoty v tomto JSON (klíče ani strukturu neměň, prázdné hodnoty nech prázdné, URL a cesty nepřekládej):\n${JSON.stringify(cs)}`, {json:true, temperature:0.3, onWait});
}

const TASKS = [
  {k:'article', t:'Napsat článek', i:'pen', ph:'O čem má článek být? Pár bodů stačí.\nNapř. jak se připravit na focení bytu, 5 tipů, pro makléře v Ústí', p:v => `Napiš článek na blog webu SFX production. Zadání:\n${v}\n\nVrať JSON {"t": nadpis 40–60 znaků, "lead": perex 120–160 znaků, "body": text v Markdownu 500–800 slov s 3–5 mezititulky (##) a odrážkami, kde to dává smysl, zmiň lokalitu pokud sedí}.`, json:true},
  {k:'seo', t:'Texty pro Google', i:'search', ph:'Vložte text stránky nebo popište, o čem stránka je.', p:v => `Navrhni 3 varianty titulku (30–60 znaků) a 3 varianty popisu pro Google (120–160 znaků) pro tuto stránku. Ať obsahují hlavní hledané slovo a lokalitu:\n${v}`},
  {k:'en', t:'Přeložit do angličtiny', i:'globe', ph:'Vložte český text.', p:v => `Přelož do přirozené angličtiny, zachovej formátování:\n${v}`},
  {k:'work', t:'Popis ukázky', i:'film', ph:'Co jste natočili, kde, pro koho, čím je to zajímavé?', p:v => `Napiš krátký popis videa do portfolia (2–3 věty, max 300 znaků), konkrétně, s místem:\n${v}`},
  {k:'ig', t:'Příspěvek na Instagram', i:'image', ph:'K čemu je příspěvek? (nové video, zákulisí natáčení…)', p:v => `Napiš příspěvek na Instagram (max 600 znaků, 3–6 hashtagů na konci, bez emoji přehánění):\n${v}`},
  {k:'faq', t:'Časté dotazy', i:'quote', ph:'Ke které službě? Např. dron, video pro reality…', p:v => `Navrhni 5 častých dotazů a stručných odpovědí (2–3 věty), které lidé kladou, když hledají tuto službu. Formát: **Otázka?** a pod ní odpověď.\n${v}`},
  {k:'free', t:'Volný dotaz', i:'spark', ph:'Na co se chcete zeptat?', p:v => v},
];

export async function render(main){
  let task = TASKS[0];
  main.innerHTML = header('AI <em>asistent</em>', 'beta · bez klíče, zdarma') + `
  <div class="ai fadein">
    <div class="ai-tasks" id="tasks">${TASKS.map((t, i) => `<button class="ai-t" data-k="${t.k}" aria-pressed="${!i}">${ic(t.i)}<span>${t.t}</span></button>`).join('')}</div>
    <div class="card ai-in"><textarea class="ta" id="aiIn" rows="5" placeholder="${esc(task.ph)}"></textarea>
      <div class="ai-row"><span class="muted" style="font-size:12.5px">Zdarma přes pollinations.ai: jedna odpověď za 45 s. Nevkládejte sem údaje klientů.</span><button class="btn gold" id="aiGo">${ic('spark')}<span>Vytvořit</span></button></div></div>
    <div id="aiOut"></div></div>`;
  $('#tasks').onclick = e => { const b = e.target.closest('[data-k]'); if(!b) return; task = TASKS.find(t => t.k === b.dataset.k); $$('.ai-t').forEach(x => x.setAttribute('aria-pressed', x===b)); $('#aiIn').placeholder = task.ph; $('#aiIn').focus(); };
  $('#aiGo').onclick = async () => {
    const v = $('#aiIn').value.trim(); if(!v) return toast('Napište zadání.', 'err');
    const b = $('#aiGo'); b.disabled = true; b.innerHTML = '<span class="spin"></span><span>Píšu…</span>';
    const out = document.createElement('div'); out.className = 'card ai-res'; out.innerHTML = `<div class="ai-q">${esc(task.t)} · ${esc(v.slice(0, 90))}${v.length > 90 ? '…' : ''}</div><div class="skel" style="height:120px"></div>`;
    $('#aiOut').prepend(out);
    try{
      const r = await ask(task.p(v), {json:!!task.json, onWait: n => { const q = $('.skel', out); if(q) q.outerHTML = ''; let w = $('.ai-wait', out); if(!w){ w = document.createElement('p'); w.className = 'ai-wait muted'; out.appendChild(w); } w.textContent = n ? `Bezplatná AI zvládne jednu odpověď za 45 s. Pošlu automaticky za ${n} s…` : 'Píšu…'; }});
      if(task.k === 'article'){
        out.innerHTML = `<div class="ai-q">${esc(task.t)}</div><article class="prev" style="max-height:none;border:0;padding:0;background:none"><h1>${esc(r.t)}</h1><p class="lead">${esc(r.lead)}</p>${markdown(r.body)}</article>
          <div class="ai-row"><span></span><button class="btn gold" data-use>${ic('pen')}<span>Otevřít jako nový článek</span></button></div>`;
        $('[data-use]', out).onclick = () => { try{ sessionStorage.setItem('studio-ai-draft', JSON.stringify(r)); }catch(e){} location.hash = '#/blog/novy'; };
      } else {
        out.innerHTML = `<div class="ai-q">${esc(task.t)}</div><div class="ai-text">${markdown(r)}</div><div class="ai-row"><span></span><button class="btn sm" data-copy>${ic('copy')}<span>Kopírovat</span></button></div>`;
        $('[data-copy]', out).onclick = () => navigator.clipboard.writeText(r).then(() => toast('Zkopírováno.'), () => shareOrCopy(r, 'Text'));
      }
    }catch(e){ out.innerHTML = `<div class="ai-q">${esc(task.t)}</div><p class="muted">${esc(e.message)}</p>`; }
    b.disabled = false; b.innerHTML = `${ic('spark')}<span>Vytvořit</span>`;
  };
}
