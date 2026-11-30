/* SFX Studio — Nabídky: položky, součty, odeslání klientovi odkazem a PDF. */
import { $, $$, esc, ic, toast, confirmBox, fmtDate, czk, hashParams, routeId, shareOrCopy } from './lib.js';
import { CFG, SB } from './api.js';
import { header, setGuard } from './main.js';
import { offerHTML, OFFER_CSS, totals } from './offer.js';

export const Q_ST = {draft:['Koncept','draft'], sent:['Odesláno','plan'], accepted:['Přijato','live'], declined:['Odmítnuto','rec']};
export const quoteLink = q => new URL(`nabidka.html#${q.public_token}`, location.href.split('#')[0]).href;
const UNITS = ['ks','hod','den','min','m²','km','paušál'];
/* starter items the team can tap to add */
const PRESETS = [['Natáčecí den (kameraman + technika)','den',0],['Půl natáčecího dne','den',0],['Dron – letecké záběry','ks',0],['Střih a postprodukce','hod',0],['Color grading','hod',0],['Fotografie – focení','hod',0],['Úprava fotografií','ks',0],['Matterport 360° prohlídka','ks',0],['Doprava','km',0]];

let company = null;
const loadCompany = async () => company ||= (await import('../../assets/js/site-content.js').catch(() => ({SETTINGS:{}}))).SETTINGS || {};

export async function render(main, [rawId]){
  if(!SB.enabled()) return main.innerHTML = header('Nabídky', 'potřebuje databázi') + `<div class="card empty">${ic('doc')}<b>Zapněte databázi</b></div>`;
  const id = routeId(rawId);
  if(id) return editor(main, id === 'novy' ? null : id);
  return list(main);
}

async function list(main){
  main.innerHTML = header('Nabídky', 'cenové nabídky pro klienty', `<a class="btn gold" href="#/nabidky/novy">${ic('plus')}<span>Nová nabídka</span></a>`) + `<div id="ql"><div class="skel" style="height:200px;border-radius:20px"></div></div>`;
  const {data, error} = await (await SB.from('quotes')).select('id,number,title,client_name,client_company,status,items,discount,vat_rate,created_at,valid_until').order('created_at', {ascending:false}).limit(300);
  if(error) return $('#ql').innerHTML = `<div class="card empty">${ic('alert')}<b>${esc(error.message)}</b></div>`;
  const sum = k => data.filter(q => q.status === k).reduce((a, q) => a + totals(q).total, 0);
  $('#ql').innerHTML = (data.length ? `<div class="stat4 mini" style="margin-bottom:16px">
      <div class="card"><small class="lbl">Odeslané</small><div class="v">${czk(sum('sent'))}</div></div>
      <div class="card"><small class="lbl">Přijaté</small><div class="v" style="color:var(--ok)">${czk(sum('accepted'))}</div></div></div>` : '') +
    `<div class="rows">${data.map(q => { const s = Q_ST[q.status] || Q_ST.draft;
      return `<a class="rowc" href="#/nabidky/${q.id}"><span class="hub-i">${ic('doc')}</span><div><b>${esc(q.client_company || q.client_name || 'Bez klienta')} · ${czk(totals(q).total)}</b><small>č. ${esc(q.number || '—')} · ${esc(q.title)} · ${fmtDate(q.created_at)}</small></div><span class="rtags"><span class="tag ${s[1]}">${s[0]}</span></span>${ic('back','chev')}</a>`; }).join('') || `<div class="card empty">${ic('doc')}<b>Zatím žádné nabídky</b><span>Vytvořte první, nebo ji založte přímo z poptávky.</span><a class="btn gold" href="#/nabidky/novy">${ic('plus')}Nová nabídka</a></div>`}</div>`;
}

async function editor(main, id){
  main.innerHTML = header(id ? 'Nabídka' : 'Nová <em>nabídka</em>', 'načítám…') + `<div class="card"><div class="skel" style="height:400px"></div></div>`;
  const T = await SB.from('quotes');
  let q;
  if(id){ const {data, error} = await T.select('*').eq('id', id).single(); if(error) return main.innerHTML = header('Nenalezeno', 'nabídky') + `<div class="card empty">${ic('alert')}<b>${esc(error.message)}</b></div>`; q = data; }
  else {
    const valid = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
    q = {title:'Nabídka', items:[{name:'', desc:'', qty:1, unit:'den', price:0}], discount:0, vat_rate:0, valid_until:valid, intro:'', note:'Termín natáčení potvrdíme po odsouhlasení nabídky. Cena zahrnuje licenci k užití výstupů pro uvedené účely.', status:'draft'};
    const P = hashParams();
    if(P.get('lead')){ const {data:l} = await (await SB.from('leads')).select('*').eq('id', P.get('lead')).single(); if(l){ Object.assign(q, {lead_id:l.id, client_id:l.client_id, client_name:l.name, client_company:l.company, client_email:l.email, title:`Nabídka – ${l.services_label || 'produkce'}`, intro:`Dobrý den,\n\nděkujeme za poptávku${l.services_label ? ' (' + l.services_label + ')' : ''}. Níže posíláme nabídku.`}); } }
    if(P.get('client')){ const {data:c} = await (await SB.from('clients')).select('*').eq('id', P.get('client')).single(); if(c) Object.assign(q, {client_id:c.id, client_name:c.name, client_company:c.company, client_email:c.email}); }
    if(P.get('job')) q.job_id = P.get('job');
  }
  const {data:clients} = await (await SB.from('clients')).select('id,name,company,email').order('name');
  const co = await loadCompany();
  if(!id && co.billing?.vat_payer) q.vat_rate = 21;
  let dirty = false, view = 'edit';

  const draw = () => {
    const s = Q_ST[q.status] || Q_ST.draft;
    main.innerHTML = header(id ? `Nabídka <em>${esc(q.number || '')}</em>` : 'Nová <em>nabídka</em>', id ? s[0].toLowerCase() : 'nabídky',
      `<a class="btn ghost" href="#/nabidky">${ic('back')}<span>Nabídky</span></a>`) + `
    <div class="mtabs on" id="qtabs"><button data-v="edit" aria-pressed="${view==='edit'}">Upravit</button><button data-v="doc" aria-pressed="${view==='doc'}">Náhled PDF</button></div>
    <div id="qbody"></div>
    <div class="ed-actions"><span class="st ${dirty?'dirty':''}" id="st">${dirty ? 'Neuložené změny' : 'Uloženo'}</span><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
      ${id ? `<button class="btn" id="qSend">${ic('share')}<span>${q.status === 'draft' ? 'Odeslat' : 'Odkaz'}</span></button>` : ''}
      <button class="btn gold" id="qSave">${ic('check')}<span>Uložit</span></button></div></div>`;
    $$('#qtabs button').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; draw(); }));
    if(view === 'doc') return drawDoc();
    const it = q.items || [];
    $('#qbody').innerHTML = `<div class="grid g-12">
      <section class="card span-8"><div class="card-h"><h2>Položky</h2><span class="muted" id="qTot"></span></div>
        <div class="qitems" id="qitems">${it.map((x, i) => `<div class="qi" data-i="${i}">
          <input class="in" data-f="name" placeholder="Položka" value="${esc(x.name)}"><input class="in qd" data-f="desc" placeholder="Popis (nepovinné)" value="${esc(x.desc || '')}">
          <div class="qn"><input class="in" data-f="qty" type="number" inputmode="decimal" step="0.5" value="${esc(x.qty)}"><select class="sel" data-f="unit">${UNITS.map(u => `<option${u===x.unit?' selected':''}>${u}</option>`).join('')}</select>
          <input class="in" data-f="price" type="number" inputmode="numeric" placeholder="Cena" value="${esc(x.price)}"><b class="qline">${czk((Number(x.qty)||0)*(Number(x.price)||0))}</b>
          <button type="button" class="btn sm icon ghost" data-rm="${i}" aria-label="Odebrat">${ic('trash')}</button></div></div>`).join('')}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn sm add" id="qAdd">${ic('plus')}<span>Prázdná položka</span></button>
          <details class="presets"><summary class="btn sm">${ic('bolt')}<span>Častá položka</span></summary><div>${PRESETS.map((p, i) => `<button type="button" class="chip" data-p="${i}">${esc(p[0])}</button>`).join('')}</div></details></div>
        <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:18px">
          <label class="field"><span>Sleva (Kč)</span><input class="in" id="qDisc" type="number" inputmode="numeric" value="${esc(q.discount || 0)}"></label>
          <label class="field"><span>DPH</span><select class="sel" id="qVat"><option value="0"${!Number(q.vat_rate)?' selected':''}>Bez DPH (neplátce)</option><option value="21"${Number(q.vat_rate)===21?' selected':''}>21 %</option><option value="12"${Number(q.vat_rate)===12?' selected':''}>12 %</option></select></label></div>
        <div class="qtotal" id="qTotal"></div></section>
      <section class="card span-4"><div class="card-h"><h2>Klient</h2></div>
        <label class="field"><span>Vybrat z klientů</span><select class="sel" id="qCl"><option value="">— vyplnit ručně —</option>${(clients||[]).map(c => `<option value="${c.id}"${c.id===q.client_id?' selected':''}>${esc(c.company || c.name)}${c.company ? ' · ' + esc(c.name) : ''}</option>`).join('')}</select></label>
        <label class="field" style="margin-top:12px"><span>Jméno</span><input class="in" data-q="client_name" value="${esc(q.client_name || '')}"></label>
        <label class="field" style="margin-top:12px"><span>Firma</span><input class="in" data-q="client_company" value="${esc(q.client_company || '')}"></label>
        <label class="field" style="margin-top:12px"><span>E-mail</span><input class="in" type="email" data-q="client_email" value="${esc(q.client_email || '')}"></label>
        <div class="card-h" style="margin-top:22px"><h2>Detaily</h2></div>
        <label class="field"><span>Název</span><input class="in" data-q="title" value="${esc(q.title)}"></label>
        <label class="field" style="margin-top:12px"><span>Platí do</span><input class="in" type="date" data-q="valid_until" value="${esc(q.valid_until || '')}"></label>
        ${id ? `<label class="field" style="margin-top:12px"><span>Stav</span><select class="sel" data-q="status">${Object.entries(Q_ST).map(([k,v]) => `<option value="${k}"${k===q.status?' selected':''}>${v[0]}</option>`).join('')}</select></label>` : ''}</section>
      <section class="card span-12"><label class="field"><span>Úvodní text</span><textarea class="ta" rows="4" data-q="intro">${esc(q.intro || '')}</textarea></label>
        <label class="field" style="margin-top:14px"><span>Poznámka na konci</span><textarea class="ta" rows="3" data-q="note">${esc(q.note || '')}</textarea></label></section>
      ${id ? `<div class="span-12" style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" id="qDup">${ic('copy')}<span>Duplikovat</span></button><button class="btn danger" id="qDel">${ic('trash')}<span>Smazat</span></button></div>` : ''}
    </div>`;
    sumUp(); bind();
  };
  const sumUp = () => { const t = totals(q); if(!$('#qTotal')) return;
    $('#qTotal').innerHTML = `${Number(q.discount) ? `<div><span>Mezisoučet</span><span>${czk(t.sub)}</span></div><div><span>Sleva</span><span>− ${czk(q.discount)}</span></div>` : ''}${Number(q.vat_rate) ? `<div><span>DPH ${q.vat_rate} %</span><span>${czk(t.vat)}</span></div>` : ''}<div class="big"><span>Celkem</span><b>${czk(t.total)}</b></div>`;
    $('#qTot').textContent = `${(q.items||[]).length} položek`;
    $$('.qi').forEach(r => { const x = q.items[r.dataset.i]; $('.qline', r).textContent = czk((Number(x.qty)||0)*(Number(x.price)||0)); }); };
  const touch = () => { dirty = true; const s = $('#st'); if(s){ s.textContent = 'Neuložené změny'; s.classList.add('dirty'); } };
  const bind = () => {
    $('#qitems').addEventListener('input', e => { const r = e.target.closest('.qi'); if(!r) return; const f = e.target.dataset.f; q.items[r.dataset.i][f] = ['qty','price'].includes(f) ? Number(e.target.value) : e.target.value; touch(); sumUp(); });
    $('#qitems').addEventListener('change', e => e.target.matches('select') && e.target.dispatchEvent(new Event('input', {bubbles:true})));
    $('#qitems').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if(!b) return; q.items.splice(+b.dataset.rm, 1); touch(); draw(); });
    $('#qAdd').addEventListener('click', () => { q.items.push({name:'', desc:'', qty:1, unit:'ks', price:0}); touch(); draw(); $$('.qi [data-f=name]').pop()?.focus(); });
    $$('.presets [data-p]').forEach(b => b.addEventListener('click', () => { const p = PRESETS[+b.dataset.p]; q.items = (q.items || []).filter(x => x.name || x.price); q.items.push({name:p[0], desc:'', qty:1, unit:p[1], price:p[2]}); touch(); draw(); }));
    $('#qDisc').addEventListener('input', e => { q.discount = Number(e.target.value) || 0; touch(); sumUp(); });
    $('#qVat').addEventListener('change', e => { q.vat_rate = Number(e.target.value); touch(); sumUp(); });
    $$('[data-q]').forEach(el => el.addEventListener('input', () => { q[el.dataset.q] = el.value || null; touch(); }));
    $$('select[data-q]').forEach(el => el.addEventListener('change', () => { q[el.dataset.q] = el.value; touch(); }));
    $('#qCl').addEventListener('change', e => { const c = (clients||[]).find(x => x.id === e.target.value); q.client_id = c ? c.id : null;
      if(c){ Object.assign(q, {client_name:c.name, client_company:c.company, client_email:c.email}); draw(); } touch(); });
    $('#qSave').addEventListener('click', save);
    $('#qSend') && $('#qSend').addEventListener('click', send);
    $('#qDup') && $('#qDup').addEventListener('click', dup);
    $('#qDel') && $('#qDel').addEventListener('click', del);
  };
  const drawDoc = () => {
    $('#qbody').innerHTML = `<style>${OFFER_CSS}</style><div class="offer-wrap">${offerHTML(q, co)}</div>
      <p class="muted" style="text-align:center;font-size:13px;margin-top:14px">${id && q.status !== 'draft' ? `PDF stáhnete na stránce nabídky tlačítkem <b>Uložit jako PDF</b>.` : 'Po uložení a odeslání dostane klient odkaz na tuto nabídku a může ji potvrdit nebo uložit jako PDF.'}</p>
      ${id ? `<p style="text-align:center"><a class="btn" href="${esc(quoteLink(q))}" target="_blank" rel="noopener">${ic('print')}<span>Otevřít stránku nabídky / PDF</span></a></p>` : ''}`;
    $('#qSave').addEventListener('click', save); $('#qSend') && $('#qSend').addEventListener('click', send);
  };
  const clean = () => { const o = {...q}; for(const k of ['id','created_at','public_token','accepted_at','accepted_name']) delete o[k]; o.items = (o.items || []).filter(x => x.name || Number(x.price)); o.updated_at = new Date().toISOString(); return o; };
  async function save(){
    const b = $('#qSave'); b.disabled = true;
    try{
      if(id){ const {error} = await (await SB.from('quotes')).update(clean()).eq('id', id); if(error) throw error; }
      else { const o = clean(); o.number = await SB.rpc('next_quote_number'); const {data, error} = await (await SB.from('quotes')).insert(o).select('id').single(); if(error) throw error;
        dirty = false; setGuard(null); toast(`Nabídka ${o.number} je uložená.`); location.hash = '#/nabidky/' + data.id; return; }
      dirty = false; toast('Uloženo.'); const s = $('#st'); if(s){ s.textContent = 'Uloženo'; s.classList.remove('dirty'); }
    }catch(e){ toast('Neuloženo: ' + esc(e.message), 'err'); }
    b.disabled = false;
  }
  async function send(){
    if(dirty) await save();
    if(q.status === 'draft'){ const {error} = await (await SB.from('quotes')).update({status:'sent', updated_at:new Date().toISOString()}).eq('id', id); if(error) return toast(esc(error.message), 'err'); q.status = 'sent'; }
    const url = quoteLink(q);
    const how = await shareOrCopy(url, `Nabídka ${q.number} – SFX production`);
    if(how === 'copy') toast('Odkaz na nabídku je zkopírovaný. Pošlete ho klientovi.');
    if(q.client_email && how !== 'share' && await confirmBox({title:'Poslat e-mailem?', text:`Otevřu e-mail pro ${q.client_email} s odkazem na nabídku.`, ok:'Otevřít e-mail'}))
      location.href = `mailto:${encodeURIComponent(q.client_email)}?subject=${encodeURIComponent('Nabídka ' + q.number + ' – SFX production')}&body=${encodeURIComponent('Dobrý den,\n\nposíláme nabídku: ' + url + '\n\nNabídku můžete potvrdit přímo na odkazu.\n\nS pozdravem\nSFX production')}`;
    draw();
  }
  async function dup(){ const o = clean(); o.status = 'draft'; o.number = await SB.rpc('next_quote_number'); const {data, error} = await (await SB.from('quotes')).insert(o).select('id').single(); if(error) return toast(esc(error.message), 'err'); toast(`Kopie ${o.number} je vytvořená.`); location.hash = '#/nabidky/' + data.id; }
  async function del(){ if(!await confirmBox({title:'Smazat nabídku?', text:'Smaže se natrvalo a klientův odkaz přestane fungovat.', ok:'Smazat', danger:true})) return;
    const {error} = await (await SB.from('quotes')).delete().eq('id', id); if(error) return toast(esc(error.message), 'err'); dirty = false; location.hash = '#/nabidky'; }

  draw();
  const guard = async () => !dirty || await confirmBox({title:'Odejít bez uložení?', text:'Nabídka má neuložené změny.', ok:'Odejít', danger:true});
  guard.dirty = () => dirty; guard.hash = location.hash; setGuard(guard);
}
