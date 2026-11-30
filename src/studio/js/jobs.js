/* SFX Studio — Zakázky: kalendář natáčení, detail zakázky, export do kalendáře v telefonu. */
import { $, $$, esc, ic, toast, confirmBox, fmtDate, czk, hashParams, routeId } from './lib.js';
import { SB } from './api.js';
import { header, setGuard } from './main.js';
import { SVCS } from './blog.js';
import { clientFromLead } from './clients.js';

export const J_ST = {planned:['Plánováno','draft','#8fb3e8'], confirmed:['Potvrzeno','plan','#d8be92'], shot:['Natočeno','warn','#e8b45c'], delivered:['Předáno','live','#7fc79a'], cancelled:['Zrušeno','rec','#7a6f66']};
const CREW = [['jirka','Jirka'],['jaroslav','Jaroslav']];
const MONTHS = ['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

export async function render(main, [rawId]){
  if(!SB.enabled()) return main.innerHTML = header('Zakázky', 'potřebuje databázi') + `<div class="card empty">${ic('cal')}<b>Zapněte databázi</b></div>`;
  const id = routeId(rawId);
  return id ? editor(main, id === 'novy' ? null : id) : calendar(main);
}

/* ---------- calendar ---------- */
async function calendar(main){
  const P = hashParams(); const now = new Date();
  let y = +(P.get('m') || '').slice(0,4) || now.getFullYear(), m = (+(P.get('m') || '').slice(5,7) || now.getMonth()+1) - 1, sel = iso(now);
  main.innerHTML = header('Zakázky', 'kalendář natáčení', `<a class="btn gold" href="#/zakazky/novy">${ic('plus')}<span>Nová zakázka</span></a>`) + `<div id="cal" class="fadein"></div>`;
  const draw = async () => {
    const first = new Date(y, m, 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const end = new Date(start); end.setDate(start.getDate() + 41);
    const {data, error} = await (await SB.from('jobs')).select('id,title,start_date,end_date,start_time,location,status,crew,client_id').lte('start_date', iso(end)).or(`end_date.gte.${iso(start)},start_date.gte.${iso(start)}`).order('start_date');
    if(error) return $('#cal').innerHTML = `<div class="card empty">${ic('alert')}<b>${esc(error.message)}</b></div>`;
    const on = d => data.filter(j => j.start_date <= d && (j.end_date || j.start_date) >= d && j.status !== 'cancelled');
    const days = []; for(let d = new Date(start); d <= end; d.setDate(d.getDate()+1)) days.push(iso(d));
    const {data:up} = await (await SB.from('jobs')).select('id,title,start_date,start_time,location,status').gte('start_date', iso(now)).neq('status','cancelled').order('start_date').limit(6);
    $('#cal').innerHTML = `<div class="grid g-12">
      <section class="card span-8 calc"><div class="cal-h"><button class="btn sm icon ghost" id="prev" aria-label="Předchozí měsíc">${ic('back')}</button><h2>${MONTHS[m]} <span>${y}</span></h2><button class="btn sm icon ghost flip" id="next" aria-label="Další měsíc">${ic('back')}</button><button class="btn sm ghost" id="today">Dnes</button></div>
        <div class="cal-g">${['Po','Út','St','Čt','Pá','So','Ne'].map(d => `<span class="cal-w">${d}</span>`).join('')}
        ${days.map(d => { const js = on(d), mo = +d.slice(5,7) - 1 === m;
          return `<button type="button" class="cal-d${mo?'':' out'}${d===iso(now)?' today':''}${d===sel?' sel':''}" data-d="${d}"><i>${+d.slice(8)}</i>${js.slice(0,3).map(j => `<span class="cal-j" style="--c:${J_ST[j.status][2]}">${esc(j.title)}</span>`).join('')}${js.length>3?`<span class="cal-more">+${js.length-3}</span>`:''}</button>`; }).join('')}</div></section>
      <section class="card span-4"><div class="card-h"><h2 id="dayH"></h2><a class="btn sm" id="addDay" href="#">${ic('plus')}<span>Přidat</span></a></div><div id="dayL"></div>
        <div class="card-h" style="margin-top:22px"><h2>Nejbližší</h2></div>
        <ul class="timeline">${(up||[]).map(j => `<li><span class="hub-i sm" style="--c:${J_ST[j.status][2]}">${ic('cal')}</span><div><b><a href="#/zakazky/${j.id}">${esc(j.title)}</a></b><small>${fmtDate(j.start_date)}${j.start_time?' · '+esc(j.start_time):''}${j.location?' · '+esc(j.location):''}</small></div><time></time></li>`).join('') || '<li><span class="muted" style="grid-column:1/-1">Žádné naplánované natáčení.</span></li>'}</ul></section></div>`;
    const day = () => { const js = on(sel); $('#dayH').textContent = fmtDate(sel); $('#addDay').href = `#/zakazky/novy?date=${sel}`;
      $('#dayL').innerHTML = js.map(j => `<a class="rowc sm" href="#/zakazky/${j.id}"><span class="dotc" style="--c:${J_ST[j.status][2]}"></span><div><b>${esc(j.title)}</b><small>${esc([j.start_time, j.location, (j.crew||[]).map(c=>c==='jirka'?'Jirka':'Jaroslav').join(' + ')].filter(Boolean).join(' · '))}</small></div><span class="tag ${J_ST[j.status][1]}">${J_ST[j.status][0]}</span></a>`).join('') || '<p class="muted" style="margin:0">Volno.</p>'; };
    day();
    $('#prev').onclick = () => { m--; if(m < 0){ m = 11; y--; } draw(); };
    $('#next').onclick = () => { m++; if(m > 11){ m = 0; y++; } draw(); };
    $('#today').onclick = () => { y = now.getFullYear(); m = now.getMonth(); sel = iso(now); draw(); };
    $$('.cal-d').forEach(b => b.onclick = () => { sel = b.dataset.d; $$('.cal-d').forEach(x => x.classList.toggle('sel', x===b)); day(); if(innerWidth < 900) $('#dayH').scrollIntoView({behavior:'smooth', block:'start'}); });
  };
  draw();
}

/* ---------- job editor ---------- */
async function editor(main, id){
  main.innerHTML = header(id ? 'Zakázka' : 'Nová <em>zakázka</em>', 'načítám…') + `<div class="card"><div class="skel" style="height:400px"></div></div>`;
  let j = {title:'', client_id:null, lead_id:null, start_date:hashParams().get('date') || new Date().toISOString().slice(0,10), end_date:null, start_time:'', location:'', services:[], crew:['jirka'], status:'planned', price:null, notes:''};
  if(id){ const {data, error} = await (await SB.from('jobs')).select('*').eq('id', id).single(); if(error) return main.innerHTML = header('Nenalezeno','zakázky') + `<div class="card empty">${ic('alert')}<b>${esc(error.message)}</b></div>`; j = data; }
  else {
    const P = hashParams();
    if(P.get('lead')){ const {data:l} = await (await SB.from('leads')).select('*').eq('id', P.get('lead')).single();
      if(l){ const c = l.client_id ? {id:l.client_id} : await clientFromLead(l).catch(() => null);
        Object.assign(j, {lead_id:l.id, client_id:c && c.id, title:`${l.services_label || 'Natáčení'} – ${l.company || l.name}`, location:l.location || '', services:l.services || [], notes:l.description || ''});
        if(/^\d{4}-\d{2}-\d{2}$/.test(l.date || '')) j.start_date = l.date; } }
    if(P.get('client')) j.client_id = P.get('client');
  }
  const {data:clients} = await (await SB.from('clients')).select('id,name,company').order('name');
  let dirty = false;
  main.innerHTML = header(id ? esc(j.title) : 'Nová <em>zakázka</em>', id ? J_ST[j.status][0].toLowerCase() : 'zakázky', `<a class="btn ghost" href="#/zakazky">${ic('back')}<span>Kalendář</span></a>`) + `
  <div class="grid g-12">
    <section class="card span-8">
      <label class="field"><span>Název</span><input class="in big" data-k="title" placeholder="Např. Video byt Ústí – Severní Terasa" value="${esc(j.title)}"></label>
      <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px">
        <label class="field"><span>Od</span><input class="in" type="date" data-k="start_date" value="${esc(j.start_date)}"></label>
        <label class="field"><span>Do (vícedenní)</span><input class="in" type="date" data-k="end_date" value="${esc(j.end_date || '')}"></label>
        <label class="field"><span>Čas</span><input class="in" type="time" data-k="start_time" value="${esc(j.start_time || '')}"></label>
        <label class="field"><span>Cena (Kč)</span><input class="in" type="number" inputmode="numeric" data-k="price" value="${esc(j.price ?? '')}"></label></div>
      <label class="field" style="margin-top:14px"><span>Místo</span><input class="in" data-k="location" placeholder="Adresa nebo město" value="${esc(j.location || '')}"></label>
      <div class="field" style="margin-top:14px"><span>Služby</span><div class="chips">${SVCS.map(([v,t]) => `<button type="button" class="chip" data-s="${v}" aria-pressed="${(j.services||[]).includes(v)}">${t}</button>`).join('')}</div></div>
      <label class="field" style="margin-top:14px"><span>Poznámky (co natočit, kontakt na místě…)</span><textarea class="ta" rows="5" data-k="notes">${esc(j.notes || '')}</textarea></label></section>
    <section class="card span-4">
      <label class="field"><span>Stav</span><select class="sel" data-k="status">${Object.entries(J_ST).map(([k,v]) => `<option value="${k}"${k===j.status?' selected':''}>${v[0]}</option>`).join('')}</select></label>
      <label class="field" style="margin-top:14px"><span>Klient</span><select class="sel" data-k="client_id"><option value="">—</option>${(clients||[]).map(c => `<option value="${c.id}"${c.id===j.client_id?' selected':''}>${esc(c.company || c.name)}</option>`).join('')}</select></label>
      <div class="field" style="margin-top:14px"><span>Kdo jede</span><div class="chips">${CREW.map(([v,t]) => `<button type="button" class="chip" data-c="${v}" aria-pressed="${(j.crew||[]).includes(v)}">${t}</button>`).join('')}</div></div>
      ${id ? `<div style="display:flex;flex-direction:column;gap:8px;margin-top:20px">
        ${j.location ? `<a class="btn" href="https://maps.google.com/?q=${encodeURIComponent(j.location)}" target="_blank" rel="noopener">${ic('globe')}<span>Navigovat</span></a>` : ''}
        <button class="btn" id="ics">${ic('cal')}<span>Přidat do kalendáře v telefonu</span></button>
        <a class="btn" href="#/nabidky/novy?job=${id}${j.client_id ? '&client=' + j.client_id : ''}">${ic('doc')}<span>Vytvořit nabídku</span></a>
        ${j.client_id ? `<a class="btn ghost" href="#/klienti/${j.client_id}">${ic('users')}<span>Karta klienta</span></a>` : ''}
        <button class="btn danger" id="jDel">${ic('trash')}<span>Smazat</span></button></div>` : ''}</section>
  </div>
  <div class="ed-actions"><span class="st" id="st">Uloženo</span><div style="display:flex;gap:10px"><a class="btn ghost" href="#/zakazky">Zavřít</a><button class="btn gold" id="jSave">${ic('check')}<span>Uložit</span></button></div></div>`;
  const touch = () => { dirty = true; $('#st').textContent = 'Neuložené změny'; $('#st').classList.add('dirty'); };
  $$('[data-k]', main).forEach(el => el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { j[el.dataset.k] = el.value === '' ? null : el.value; touch(); }));
  $$('[data-s]', main).forEach(b => b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); j.services = on ? [...(j.services||[]), b.dataset.s] : j.services.filter(x => x !== b.dataset.s); touch(); }));
  $$('[data-c]', main).forEach(b => b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); j.crew = on ? [...(j.crew||[]), b.dataset.c] : j.crew.filter(x => x !== b.dataset.c); touch(); }));
  $('#jSave').addEventListener('click', async () => {
    if(!String(j.title || '').trim()) return toast('Vyplňte název zakázky.', 'err');
    if(!j.start_date) return toast('Vyplňte datum.', 'err');
    const o = {...j}; for(const k of ['id','created_at']) delete o[k]; if(o.price === '') o.price = null;
    const T = await SB.from('jobs');
    const {data, error} = id ? await T.update(o).eq('id', id).select('id').single() : await T.insert(o).select('id').single();
    if(error) return toast('Neuloženo: ' + esc(error.message), 'err');
    if(!id && j.lead_id) await (await SB.from('leads')).update({status:'progress'}).eq('id', j.lead_id).eq('status', 'new');
    dirty = false; toast('Zakázka je uložená.'); $('#st').textContent = 'Uloženo'; $('#st').classList.remove('dirty');
    if(!id){ setGuard(null); location.hash = '#/zakazky/' + data.id; }
  });
  $('#ics') && $('#ics').addEventListener('click', () => {
    const d = s => s.replace(/-/g, ''), endD = new Date((j.end_date || j.start_date) + 'T00:00:00'); endD.setDate(endD.getDate() + 1);
    const t = j.start_time ? `DTSTART;TZID=Europe/Prague:${d(j.start_date)}T${j.start_time.replace(':','')}00\nDURATION:PT4H` : `DTSTART;VALUE=DATE:${d(j.start_date)}\nDTEND;VALUE=DATE:${iso(endD).replace(/-/g,'')}`;
    const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//SFX Studio//CS\nBEGIN:VEVENT\nUID:${id}@sfx-studio\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').slice(0,15)}Z\n${t}\nSUMMARY:${j.title.replace(/[,;]/g,' ')}\nLOCATION:${(j.location||'').replace(/[,;]/g,' ')}\nDESCRIPTION:${(j.notes||'').replace(/\n/g,'\\n').replace(/[,;]/g,' ').slice(0,900)}\nEND:VEVENT\nEND:VCALENDAR`.replace(/\n/g, '\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], {type:'text/calendar'})); a.download = 'zakazka.ics'; a.click();
  });
  $('#jDel') && $('#jDel').addEventListener('click', async () => { if(!await confirmBox({title:'Smazat zakázku?', text:'Smaže se natrvalo.', ok:'Smazat', danger:true})) return;
    const {error} = await (await SB.from('jobs')).delete().eq('id', id); if(error) return toast(esc(error.message), 'err'); dirty = false; location.hash = '#/zakazky'; });
  const guard = async () => !dirty || await confirmBox({title:'Odejít bez uložení?', text:'Máte neuložené změny.', ok:'Odejít', danger:true});
  guard.dirty = () => dirty; guard.hash = location.hash; setGuard(guard);
}
