/* SFX Studio — Obsah webu: ukázky, služby, stránky, reference, oblasti, kontakty. */
import { $, $$, esc, ic, toast, confirmBox, slugify } from './lib.js';
import { CFG, GH, SB, assetUrl, deploys } from './api.js';
import { header, setGuard } from './main.js';
import { createForm, blank } from './forms.js';
import { shareOrCopy } from './lib.js';
import { dropSiteCache } from './sitedata.js';

/* schema = the Sveltia config (one source of truth for both consoles) */
let schemaP = null;
const schema = () => schemaP ||= fetch('../admin/config.yml', {cache:'no-store'}).then(r => r.text()).then(t => JSON.parse(t.replace(/^#.*\n/, '')));

const SECTIONS = [
  {k:'blog', t:'Blog', d:'Články a návody', icon:'pen', href:'#/blog'},
  {k:'portfolio', t:'Ukázky práce', d:'Videa v portfoliu a na úvodu', icon:'film'},
  {k:'services', t:'Služby', d:'Texty, fotky, technika, dotazy', icon:'image'},
  {k:'pages/home', t:'Úvodní stránka', d:'Nadpis, showreel, texty', icon:'home'},
  {k:'pages/about', t:'O nás', d:'Tým, fotky a kontakty', icon:'users'},
  {k:'references', t:'Reference', d:'Citáty klientů se souhlasem', icon:'quote'},
  {k:'regions', t:'Kde působíme', d:'Kraje a města (místní SEO)', icon:'globe'},
  {k:'pages/settings', t:'Kontakty a fakturace', d:'IČO, provozovna, měření', icon:'mail'},
];
const SINGULAR = {portfolio:'ukázku', references:'referenci'};
const cache = new Map();
async function loadCol(col, force=false){
  if(!force && cache.has(col.name) && Date.now() - cache.get(col.name).at < 60000) return cache.get(col.name).items;
  const files = (await GH.list(col.folder)).filter(f => f.name.endsWith('.json'));
  const items = await Promise.all(files.map(async f => ({...(await GH.readJSON(f.path)), _file: f.path})));
  const key = (col.sortable_fields || [])[0];
  items.sort((a,b) => key ? (Number(a[key]) || 999) - (Number(b[key]) || 999) : String(a.id).localeCompare(b.id));
  cache.set(col.name, {at:Date.now(), items}); return items;
}
const fileId = it => (it._file || '').split('/').pop().replace(/\.json$/, '') || it.id;
const tpl = (s, o) => String(s || '').replace(/\{\{([\w.]+)\}\}/g, (m, p) => p.split('.').reduce((a,k) => a == null ? '' : a[k], o) ?? '').trim();
const imgOf = (col, it) => { const f = (col.fields || []).find(x => x.widget === 'image'); return f && it[f.name] ? assetUrl(it[f.name]) : ''; };

export async function render(main, [colKey, id, sub]){
  if(!colKey) return hub(main);
  const sc = await schema();
  if(colKey === 'pages'){ const col = sc.collections.find(c => c.name === 'pages'); const file = col.files.find(f => f.name === id);
    if(!file) return notFound(main); return editor(main, sc, {...file, folder:null, isFile:true, parent:'pages'}, null); }
  const col = sc.collections.find(c => c.name === colKey && c.folder); if(!col) return notFound(main);
  if(col.name === 'references' && id === 'pozadat') return askReference(main);
  if(id) return editor(main, sc, col, id === 'novy' ? null : id);
  return list(main, col);
}
function notFound(main){ main.innerHTML = header('Nenalezeno', 'obsah webu') + `<div class="card empty">${ic('alert')}<b>Tahle sekce neexistuje</b><a class="btn" href="#/obsah">${ic('back')}Obsah webu</a></div>`; }

/* ---------- hub ---------- */
function hub(main){
  main.innerHTML = header('Obsah <em>webu</em>', 'co se na webu ukazuje') + `<div class="hub fadein">${SECTIONS.map((s,i) => `<a class="hub-c" href="${s.href || '#/obsah/' + s.k}">
    <span class="hub-i">${ic(s.icon)}</span><div><b>${s.t}</b><small>${s.d}</small></div><i>${String(i+1).padStart(2,'0')}</i></a>`).join('')}</div>
    <p class="muted" style="font-size:13px;margin-top:22px">Každá uložená změna se na webu objeví zhruba do dvou minut. Starší administrace zůstává jako záloha na <a href="../admin/" style="color:var(--gold)">/admin/</a>.</p>`;
}

/* ---------- list ---------- */
async function list(main, col){
  const add = (col.name === 'portfolio' ? `<button class="btn" id="sortBtn">${ic('grip')}<span>Seřadit</span></button><a class="btn" href="#/rychla">${ic('bolt')}<span>Rychle</span></a>` : '')
    + (col.name === 'references' ? `<a class="btn" href="#/obsah/references/pozadat">${ic('share')}<span>Požádat klienta</span></a>` : '')
    + (col.create ? `<a class="btn gold" href="#/obsah/${col.name}/novy">${ic('plus')}<span>Přidat ${SINGULAR[col.name] || 'položku'}</span></a>` : '');
  main.innerHTML = header(esc(col.label), (col.description || '').split('.')[0].toLowerCase() || 'obsah webu', `<a class="btn ghost" href="#/obsah">${ic('back')}<span>Obsah webu</span></a>${add}`) +
    `<div id="lst"><div class="skel" style="height:300px;border-radius:20px"></div></div>`;
  let items; try{ items = await loadCol(col); }catch(e){ $('#lst').innerHTML = `<div class="card empty">${ic('alert')}<b>Nenačetlo se</b><span>${esc(e.message)}</span></div>`; return; }
  if(col.description) $('#lst').insertAdjacentHTML('beforebegin', `<p class="muted" style="margin:-8px 0 18px;max-width:70ch">${esc(col.description)}</p>`);
  const tags = it => [it.published === false ? '<span class="tag draft">Skryto</span>' : (it.published === true ? '<span class="tag live">Na webu</span>' : ''), it.featured ? '<span class="tag plan">Na úvodu</span>' : ''].join('');
  if(col.name === 'references') inbox(main);
  if(col.name === 'portfolio'){
    $('#sortBtn').onclick = () => reorder(col, items);
    $('#lst').innerHTML = `<div class="wgrid">${items.map(it => `<a class="wcard${it.vertical?' v':''}" href="#/obsah/${col.name}/${encodeURIComponent(fileId(it))}">
      <div class="wimg">${it.poster ? `<img src="${esc(assetUrl(it.poster))}" alt="" loading="lazy">` : ''}<div class="wtags">${tags(it)}</div><i class="wnum">${String(it.order||'').padStart(2,'0')}</i></div>
      <div class="wb"><b>${esc(it.cs?.t || it.id)}</b><small>${esc([it.place, it.client].filter(Boolean).join(' · '))}</small></div></a>`).join('')}</div>`;
  } else {
    $('#lst').innerHTML = `<div class="rows">${items.map(it => { const img = imgOf(col, it);
      return `<a class="rowc" href="#/obsah/${col.name}/${encodeURIComponent(fileId(it))}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="hub-i">${ic('text')}</span>`}
        <div><b>${esc(tpl(col.summary, it) || it.cs?.role || it.id)}</b><small>${esc(it.cs?.lead || it.cs?.quote || it.place || it.id).slice(0,140)}</small></div><span class="rtags">${tags(it)}</span>${ic('back','chev')}</a>`; }).join('') || `<div class="card empty">${ic('plus')}<b>Zatím prázdné</b></div>`}</div>`;
  }
}

/* ---------- drag & drop order (ukázky) ---------- */
async function reorder(col, items){
  if(!window.Sortable) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/Sortable/1.15.2/Sortable.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  const box = $('#lst');
  box.innerHTML = `<p class="muted" style="margin:0 0 12px">Chyťte ukázku za úchyt a přetáhněte ji. Prvních 8 se ukazuje na úvodní stránce (ty se značkou „Na úvodu“).</p>
    <div class="sortl" id="sortl">${items.map(it => `<div class="srow" data-id="${esc(it.id)}"><span class="grip">${ic('grip')}</span>${it.poster ? `<img src="${esc(assetUrl(it.poster))}" alt="">` : '<span class="hub-i"></span>'}<div><b>${esc(it.cs?.t || it.id)}</b><small>${it.featured ? 'Na úvodu · ' : ''}${esc(it.place || '')}</small></div><i class="num"></i></div>`).join('')}</div>
    <div class="ed-actions"><span class="st" id="st">Přetáhněte do nového pořadí</span><div style="display:flex;gap:10px"><button class="btn ghost" id="sCancel">Zrušit</button><button class="btn gold" id="sSave">${ic('check')}<span>Uložit pořadí</span></button></div></div>`;
  document.body.classList.add('editing');
  const nums = () => $$('#sortl .srow').forEach((r, i) => $('.num', r).textContent = String(i+1).padStart(2,'0'));
  nums();
  Sortable.create($('#sortl'), {handle:'.grip', animation:180, ghostClass:'ghost', onEnd: () => { nums(); $('#st').textContent = 'Neuložené pořadí'; $('#st').classList.add('dirty'); }});
  $('#sCancel').onclick = () => { document.body.classList.remove('editing'); list($('#main'), col); };
  $('#sSave').onclick = async () => {
    const ids = $$('#sortl .srow').map(r => r.dataset.id), files = [];
    ids.forEach((id, i) => { const it = items.find(x => x.id === id); if(Number(it.order) !== i + 1){ const o = {...it, order:i + 1}; delete o._file; files.push({path:it._file, text: JSON.stringify(o, null, 2) + '\n'}); } });
    if(!files.length) return toast('Pořadí se nezměnilo.');
    const b = $('#sSave'); b.disabled = true; b.innerHTML = '<span class="spin"></span><span>Ukládám…</span>';
    try{ await GH.commit(files, `Nové pořadí ukázek (${files.length})`); cache.delete(col.name); dropSiteCache(); deploys.expect(); toast('Pořadí je uložené, web se nasazuje.'); document.body.classList.remove('editing'); list($('#main'), col); }
    catch(e){ toast('Neuloženo: ' + esc(e.message), 'err'); b.disabled = false; }
  };
}

/* ---------- references sent by clients (Supabase) ---------- */
async function inbox(main){
  if(!SB.enabled()) return;
  const {data, error} = await (await SB.from('review_submissions')).select('*').eq('status', 'new').order('created_at', {ascending:false});
  if(error || !data || !data.length) return;
  $('#lst').insertAdjacentHTML('beforebegin', `<section class="card inbox" id="inbox"><div class="card-h"><h2>Od klientů · ke schválení</h2><span class="tag rec">${data.length}</span></div>
    ${data.map(r => `<div class="rv" data-id="${r.id}"><div class="rv-q">„${esc(r.quote)}“</div><div class="rv-m"><b>${esc(r.name)}</b>${r.company ? ' · ' + esc(r.company) : ''}${r.role ? ' · ' + esc(r.role) : ''}${r.rating ? ' · ' + '★'.repeat(r.rating) : ''}</div>
      <div class="rv-a"><button class="btn sm gold" data-ok>${ic('check')}<span>Zveřejnit na webu</span></button><button class="btn sm ghost" data-no>Zamítnout</button></div></div>`).join('')}</section>`);
  $('#inbox').addEventListener('click', async e => {
    const row = e.target.closest('.rv'); if(!row) return; const r = data.find(x => x.id === row.dataset.id);
    if(e.target.closest('[data-no]')){ await (await SB.from('review_submissions')).update({status:'rejected'}).eq('id', r.id); row.remove(); return toast('Zamítnuto.'); }
    if(e.target.closest('[data-ok]')){
      const b = e.target.closest('[data-ok]'); b.disabled = true;
      try{
        const sc = await schema(), col = sc.collections.find(c => c.name === 'references'), list = await loadCol(col, true);
        let id = slugify(r.company || r.name) || 'reference'; if(list.some(x => x.id === id)) id += '-' + Date.now().toString(36).slice(-4);
        const o = {id, published:true, order:Math.max(0, ...list.map(x => Number(x.order) || 0)) + 1, name:r.name, company:r.company || '', photo:'', link:r.link || '', project:r.project || '', cs:{role:r.role || '', quote:r.quote}, en:{role:'', quote:''}};
        await GH.commit([{path:`content/references/${id}.json`, text: JSON.stringify(o, null, 2) + '\n'}], `Nová reference od klienta: ${r.name}`);
        await (await SB.from('review_submissions')).update({status:'approved'}).eq('id', r.id);
        cache.delete('references'); deploys.expect(); toast('Reference je na webu do dvou minut. Můžete k ní ještě přidat fotku nebo logo.'); location.hash = '#/obsah/references/' + id;
      }catch(err){ toast('Nepovedlo se: ' + esc(err.message), 'err'); b.disabled = false; }
    }
  });
}
function askReference(main){
  const base = new URL('reference.html', location.href.split('#')[0]).href;
  main.innerHTML = header('Požádat o <em>referenci</em>', 'reference od klientů', `<a class="btn ghost" href="#/obsah/references">${ic('back')}<span>Reference</span></a>`) + `
  <div class="card ask"><p style="margin-top:0">Pošlete klientovi odkaz. Otevře hezký formulář, napíše pár vět a dá souhlas se zveřejněním. Vám pípne upozornění a referenci jedním klepnutím schválíte na web.</p>
    <div class="grid" style="grid-template-columns:1fr 1fr"><label class="field"><span>Jméno klienta (předvyplní se)</span><input class="in" id="an"></label><label class="field"><span>Firma</span><input class="in" id="ac"></label></div>
    <div class="linkbox"><code id="al">${esc(base)}</code></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><button class="btn gold" id="ash">${ic('share')}<span>Poslat odkaz</span></button><a class="btn" id="aop" href="${esc(base)}" target="_blank" rel="noopener">${ic('eye')}<span>Jak to vidí klient</span></a></div>
    <p class="muted" style="font-size:13px;margin:16px 0 0">Tip: po odeslání reference nabídne formulář klientovi i hodnocení na Googlu, pokud ho máte vyplněné v Kontaktech (Profily).</p></div>`;
  const url = () => { const u = new URL(base); const n = $('#an').value.trim(), c = $('#ac').value.trim(); if(n) u.searchParams.set('n', n); if(c) u.searchParams.set('c', c); return u.href; };
  const upd = () => { $('#al').textContent = url(); $('#aop').href = url(); };
  $('#an').oninput = upd; $('#ac').oninput = upd;
  $('#ash').onclick = async () => { const h = await shareOrCopy(url(), 'Napíšete nám referenci?'); if(h === 'copy') toast('Odkaz je zkopírovaný.'); };
}

/* ---------- editor ---------- */
async function editor(main, sc, col, id){
  const isNew = !col.isFile && !id;
  const back = col.isFile ? '#/obsah' : `#/obsah/${col.name}`;
  main.innerHTML = header(esc(col.label), 'načítám…') + `<div class="card"><div class="skel" style="height:420px"></div></div>`;
  let data, path;
  try{
    if(col.isFile){ path = col.file; data = await GH.readJSON(path); }
    else if(id){ path = `${col.folder}/${id}.json`; data = await GH.readJSON(path); }
    else { data = blank(col.fields); if('published' in data && data.published === '') data.published = false; if('order' in data){ const it = await loadCol(col).catch(() => []); data.order = (Math.max(0, ...it.map(x => Number(x.order) || 0)) + 1); } }
  }catch(e){ main.innerHTML = header('Nenalezeno', col.label) + `<div class="card empty">${ic('alert')}<b>${esc(e.message)}</b><a class="btn" href="${back}">${ic('back')}Zpět</a></div>`; return; }
  delete data._file;

  /* relation options (e.g. reference → portfolio project) */
  const relations = {};
  const rel = []; (function walk(fs){ for(const f of fs || []){ if(f.widget === 'relation') rel.push(f.collection); walk(f.fields); } })(col.fields);
  for(const r of rel){ const rc = sc.collections.find(c => c.name === r); if(rc) relations[r] = (await loadCol(rc).catch(() => [])).map(x => [x.id, x.cs?.t || x.id]); }

  const title = () => tpl(col.summary, data) || data.cs?.t || data.name || data.cs?.role || data.id || col.label;
  const live = !col.isFile && data.slug?.cs && col.name === 'services' ? `${CFG.site}/sluzby/${data.slug.cs}/` : col.name === 'regions' && data.slug?.cs ? `${CFG.site}/kde-pusobime/${data.slug.cs}/` : col.name === 'portfolio' ? `${CFG.site}/ukazky/` : col.isFile && col.name === 'home' ? `${CFG.site}/` : '';
  main.innerHTML = header(isNew ? `Nová <em>${esc(SINGULAR[col.name] || 'položka')}</em>` : esc(title()), isNew ? col.label : (col.isFile ? 'stránky a nastavení' : col.label),
    `<a class="btn ghost" href="${back}">${ic('back')}<span>${col.isFile ? 'Obsah webu' : esc(col.label)}</span></a>${col.fields.some(f => f.name === 'en') ? `<button class="btn" id="ctr">${ic('spark')}<span>Přeložit do EN</span></button>` : ''}${live ? `<a class="btn" href="${esc(live)}" target="_blank" rel="noopener">${ic('ext')}<span>Na webu</span></a>` : ''}`) + `
    <div class="ced"><div class="card cform" id="cform"></div>
      ${!col.isFile && !isNew && col.delete ? `<button class="btn danger" id="cdel" style="margin-top:16px">${ic('trash')}<span>Smazat</span></button>` : ''}</div>
    <div class="ed-actions"><span class="st" id="st">Uloženo</span><div style="display:flex;gap:10px"><button class="btn" id="cprev">${ic('eye')}<span>Náhled</span></button><button class="btn gold" id="csave">${ic('rocket')}<span>${isNew ? 'Vytvořit' : 'Uložit a nasadit'}</span></button></div></div>`;
  const h1 = $('.title h1', main); if(h1 && h1.textContent.length > 28) h1.classList.add('long');
  document.body.classList.add('editing');

  let dirty = false, saving = false;
  const form = createForm($('#cform'), col.fields, data, {relations, onChange(){ if(!dirty){ dirty = true; $('#st').textContent = 'Neuložené změny'; $('#st').classList.add('dirty'); } }});

  const save = async () => {
    if(saving) return;
    let fid = id;
    if(isNew){
      fid = slugify(data.id || data.cs?.t || data.name || data.company || '');
      if(!fid){ toast('Vyplňte prosím název, z něj se vytvoří identifikátor.', 'err'); return; }
      data.id = fid;
      if((await loadCol(col, true)).some(x => x.id === fid)){ toast(`Položka „${fid}“ už existuje. Změňte název nebo identifikátor.`, 'err'); return; }
      path = `${col.folder}/${fid}.json`;
    }
    const idf = col.fields.find(f => f.name === 'id' && f.pattern); if(idf && data.id && !new RegExp(idf.pattern[0]).test(data.id)){ toast('Identifikátor: ' + idf.pattern[1], 'err'); return; }
    saving = true; const btn = $('#csave'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span><span>Ukládám…</span>';
    try{
      await GH.commit([{path, text: JSON.stringify(data, null, 2) + '\n'}, ...form.files()], `${isNew ? 'Nové' : 'Úprava'}: ${col.label} – ${title()}`);
      form.clear(); dirty = false; cache.delete(col.name); $('#st').textContent = 'Uloženo, nasazuji…'; $('#st').classList.remove('dirty');
      deploys.expect(); track();
      if(isNew){ setGuard(null); location.hash = `#/obsah/${col.name}/${fid}`; return; }
    }catch(e){ toast('Uložení se nepovedlo: ' + esc(e.message), 'err', 8000); }
    saving = false; btn.disabled = false; btn.innerHTML = `${ic('rocket')}<span>Uložit a nasadit</span>`;
  };
  $('#csave').addEventListener('click', save);
  $('#ctr') && $('#ctr').addEventListener('click', async () => {
    const strip = o => JSON.parse(JSON.stringify(o || {}, (k, v) => typeof v === 'string' && /^(\/assets\/|https?:)/.test(v) ? undefined : v));
    if(data.en && JSON.stringify(data.en).replace(/[\s"{}\[\],:]|[a-z_]+(?=":)/g, '').length > 40 && !await confirmBox({title:'Přepsat angličtinu?', text:'Anglická verze už je vyplněná. AI ji přepíše překladem české.', ok:'Přeložit'})) return;
    const b = $('#ctr'); b.disabled = true; const t = toast('AI překládá…', 'busy', 0);
    try{ const { translateObj } = await import('./ai.js'); const en = await translateObj(strip(data.cs), n => t.set(n ? `AI je zdarma, jedna odpověď za 45 s. Překládám za ${n} s…` : 'AI překládá…')); data.en = {...(data.en || {}), ...en}; form.redraw(); dirty = true; $('#st').textContent = 'Neuložené změny'; $('#st').classList.add('dirty'); t.set('Přeloženo. Zkontrolujte záložku Angličtina a uložte.'); setTimeout(t.close, 4500); }
    catch(e){ t.close(); toast('Překlad se nepovedl: ' + esc(e.message), 'err'); }
    b.disabled = false; });
  $('#cprev').addEventListener('click', async () => { const { openPreview } = await import('./preview.js'); openPreview({col: col.isFile ? col.name : col.name, data: isNew ? {...data, id: data.id || slugify(data.cs?.t || data.name || 'novy')} : data, blobs: form.blobs()}); });
  const key = e => { if((e.metaKey || e.ctrlKey) && e.key === 's'){ e.preventDefault(); save(); } };
  document.addEventListener('keydown', key);
  $('#cdel') && $('#cdel').addEventListener('click', async () => {
    if(!await confirmBox({title:'Smazat?', text:`„${title()}“ zmizí z webu. V historii na GitHubu zůstane a dá se obnovit.`, ok:'Smazat', danger:true})) return;
    try{ await GH.commit([{path, delete:true}], `Smazáno: ${col.label} – ${title()}`); cache.delete(col.name); dirty = false; deploys.expect(); toast('Smazáno. Z webu zmizí do dvou minut.'); location.hash = back; }
    catch(e){ toast('Smazání se nepovedlo: ' + esc(e.message), 'err'); }
  });
  const guard = async () => !dirty || await confirmBox({title:'Odejít bez uložení?', text:'Máte neuložené změny. Když odejdete, ztratí se.', ok:'Odejít', danger:true});
  guard.dirty = () => dirty; guard.hash = location.hash; setGuard(guard);
  return () => { document.removeEventListener('keydown', key); };
}

function track(){
  const t = toast('Uloženo. Web se teď sestavuje…', 'busy', 0), start = Date.now();
  const off = deploys.on(runs => {
    const r = runs.find(x => new Date(x.created_at) >= new Date(start - 30000)); if(!r) return;
    if(r.status !== 'completed') t.set(`Nasazuji na web… <span class="muted">${Math.round((Date.now()-start)/1000)} s</span>`);
    else { t.set(r.conclusion === 'success' ? 'Hotovo, změna je na webu.' : 'Nasazení selhalo. Podívejte se na GitHub.'); if(r.conclusion !== 'success') t.el.classList.add('err');
      const st = $('#st'); if(st) st.textContent = r.conclusion === 'success' ? 'Na webu' : 'Chyba nasazení'; setTimeout(t.close, 8000); off(); }
  });
}
