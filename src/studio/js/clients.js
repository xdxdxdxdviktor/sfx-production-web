/* SFX Studio — Klienti: kontakty s historií poptávek, zakázek a nabídek. */
import { $, $$, esc, ic, toast, confirmBox, fmtDate, czk, routeId } from './lib.js';
import { SB } from './api.js';
import { header, setGuard } from './main.js';
import { totals } from './offer.js';

const FIELDS = [['name','Jméno *','text'],['company','Firma','text'],['email','E-mail','email'],['phone','Telefon','tel'],['ico','IČO','text'],['address','Adresa','text']];

/* find a client by e-mail or create one from an enquiry; links the enquiry to the client */
export async function clientFromLead(l){
  const C = await SB.from('clients');
  let c = null;
  if(l.email){ const {data} = await C.select('*').ilike('email', l.email).limit(1); c = data && data[0]; }
  if(!c){ const {data, error} = await (await SB.from('clients')).insert({name:l.name, company:l.company, email:l.email, phone:l.phone, source:'poptávka z webu'}).select('*').single(); if(error) throw error; c = data; }
  await (await SB.from('leads')).update({client_id:c.id}).eq('id', l.id);
  return c;
}

export async function render(main, [rawId]){
  if(!SB.enabled()) return main.innerHTML = header('Klienti', 'potřebuje databázi') + `<div class="card empty">${ic('users')}<b>Zapněte databázi</b></div>`;
  const id = routeId(rawId);
  return id ? detail(main, id === 'novy' ? null : id) : list(main);
}

async function list(main){
  main.innerHTML = header('Klienti', 'kontakty a historie', `<a class="btn gold" href="#/klienti/novy">${ic('plus')}<span>Nový klient</span></a>`) +
    `<div class="toolbar"><label class="search"><span class="sr">Hledat</span>${ic('search')}<input class="in" id="q" placeholder="Hledat jméno, firmu, e-mail…"></label></div><div id="cl"><div class="skel" style="height:200px;border-radius:20px"></div></div>`;
  const {data, error} = await (await SB.from('clients')).select('id,name,company,email,phone,created_at').order('name').limit(1000);
  if(error) return $('#cl').innerHTML = `<div class="card empty">${ic('alert')}<b>${esc(error.message)}</b></div>`;
  const draw = q => { q = q.toLowerCase(); const l = data.filter(c => !q || [c.name, c.company, c.email, c.phone].join(' ').toLowerCase().includes(q));
    $('#cl').innerHTML = `<div class="rows">${l.map(c => `<a class="rowc" href="#/klienti/${c.id}"><span class="hub-i av-l">${esc((c.company || c.name || '?')[0].toUpperCase())}</span><div><b>${esc(c.company || c.name)}</b><small>${esc([c.company ? c.name : '', c.email, c.phone].filter(Boolean).join(' · '))}</small></div><span></span>${ic('back','chev')}</a>`).join('') ||
      `<div class="card empty">${ic('users')}<b>${data.length ? 'Nic nenalezeno' : 'Zatím žádní klienti'}</b><span>${data.length ? '' : 'Klienta uložíte i přímo z poptávky tlačítkem „Uložit klienta“.'}</span></div>`}</div>`; };
  draw(''); $('#q').addEventListener('input', e => draw(e.target.value));
}

async function detail(main, id){
  let c = {name:'', company:'', email:'', phone:'', ico:'', address:'', notes:''}, rel = {leads:[], jobs:[], quotes:[]};
  if(id){
    const {data, error} = await (await SB.from('clients')).select('*').eq('id', id).single();
    if(error) return main.innerHTML = header('Nenalezeno', 'klienti') + `<div class="card empty">${ic('alert')}<b>${esc(error.message)}</b></div>`;
    c = data;
    const [l, j, q] = await Promise.all([
      (await SB.from('leads')).select('id,created_at,services_label,status').eq('client_id', id).order('created_at', {ascending:false}),
      (await SB.from('jobs')).select('id,title,start_date,status').eq('client_id', id).order('start_date', {ascending:false}),
      (await SB.from('quotes')).select('id,number,title,status,items,discount,vat_rate').eq('client_id', id).order('created_at', {ascending:false})]);
    rel = {leads:l.data || [], jobs:j.data || [], quotes:q.data || []};
  }
  let dirty = false;
  main.innerHTML = header(id ? esc(c.company || c.name) : 'Nový <em>klient</em>', 'klienti', `<a class="btn ghost" href="#/klienti">${ic('back')}<span>Klienti</span></a>`) + `
  <div class="grid g-12">
    <section class="card span-7"><div class="card-h"><h2>Kontakt</h2>${c.phone ? `<a class="btn sm" href="tel:${esc(c.phone.replace(/\s/g,''))}">${ic('phone')}<span>Volat</span></a>` : ''}</div>
      <div class="grid" style="grid-template-columns:1fr 1fr">${FIELDS.map(([k,l,t]) => `<label class="field"><span>${l}</span><input class="in" type="${t}" data-k="${k}" value="${esc(c[k] || '')}"></label>`).join('')}</div>
      <label class="field" style="margin-top:14px"><span>Poznámky</span><textarea class="ta" rows="4" data-k="notes">${esc(c.notes || '')}</textarea></label></section>
    ${id ? `<section class="card span-5"><div class="card-h"><h2>Historie</h2></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"><a class="btn sm" href="#/zakazky/novy?client=${id}">${ic('cal')}<span>Zakázka</span></a><a class="btn sm" href="#/nabidky/novy?client=${id}">${ic('doc')}<span>Nabídka</span></a>${c.email ? `<a class="btn sm" href="mailto:${esc(c.email)}">${ic('mail')}<span>E-mail</span></a>` : ''}</div>
      <ul class="timeline">${[
        ...rel.jobs.map(j => `<li><span class="hub-i sm">${ic('cal')}</span><div><b><a href="#/zakazky/${j.id}">${esc(j.title)}</a></b><small>zakázka · ${fmtDate(j.start_date)}</small></div><time></time></li>`),
        ...rel.quotes.map(q => `<li><span class="hub-i sm">${ic('doc')}</span><div><b><a href="#/nabidky/${q.id}">Nabídka ${esc(q.number || '')} · ${czk(totals(q).total)}</a></b><small>${esc(q.title)}</small></div><time></time></li>`),
        ...rel.leads.map(l => `<li><span class="hub-i sm">${ic('inbox')}</span><div><b>Poptávka · ${esc(l.services_label || '')}</b><small>${fmtDate(l.created_at)}</small></div><time></time></li>`)].join('') || '<li><span class="muted" style="grid-column:1/-1">Zatím nic.</span></li>'}</ul></section>` : ''}
  </div>
  ${id ? `<button class="btn danger" id="cDel" style="margin-top:16px">${ic('trash')}<span>Smazat klienta</span></button>` : ''}
  <div class="ed-actions"><span class="st" id="st">Uloženo</span><div style="display:flex;gap:10px"><a class="btn ghost" href="#/klienti">Zavřít</a><button class="btn gold" id="cSave">${ic('check')}<span>Uložit</span></button></div></div>`;
  $$('[data-k]', main).forEach(el => el.addEventListener('input', () => { c[el.dataset.k] = el.value; dirty = true; $('#st').textContent = 'Neuložené změny'; $('#st').classList.add('dirty'); }));
  $('#cSave').addEventListener('click', async () => {
    if(!String(c.name || '').trim()) return toast('Vyplňte jméno.', 'err');
    const o = {}; for(const [k] of FIELDS) o[k] = (c[k] || '').trim() || null; o.name = c.name.trim(); o.notes = c.notes || null;
    const T = await SB.from('clients');
    const {data, error} = id ? await T.update(o).eq('id', id).select('id').single() : await T.insert(o).select('id').single();
    if(error) return toast('Neuloženo: ' + esc(error.message), 'err');
    dirty = false; toast('Klient je uložený.'); $('#st').textContent = 'Uloženo'; $('#st').classList.remove('dirty');
    if(!id){ setGuard(null); location.hash = '#/klienti/' + data.id; }
  });
  $('#cDel') && $('#cDel').addEventListener('click', async () => { if(!await confirmBox({title:'Smazat klienta?', text:'Zakázky, nabídky a poptávky zůstanou, jen se od klienta odpojí.', ok:'Smazat', danger:true})) return;
    const {error} = await (await SB.from('clients')).delete().eq('id', id); if(error) return toast(esc(error.message), 'err'); dirty = false; location.hash = '#/klienti'; });
  const guard = async () => !dirty || await confirmBox({title:'Odejít bez uložení?', text:'Máte neuložené změny.', ok:'Odejít', danger:true});
  guard.dirty = () => dirty; guard.hash = location.hash; setGuard(guard);
}
