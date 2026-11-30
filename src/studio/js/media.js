/* SFX Studio — Knihovna médií: všechny fotky a videa webu, kde se používají, hromadné nahrávání. */
import { $, $$, esc, ic, toast, confirmBox, slugify, toWebp, blobToB64, shareOrCopy } from './lib.js';
import { GH, assetUrl, deploys } from './api.js';
import { header } from './main.js';
import { loadSite, dropSiteCache } from './sitedata.js';

const KIND = p => p.startsWith('src/assets/uploads/') ? 'up' : p.startsWith('src/assets/portfolio/') ? 'work' : 'built';
const isMedia = p => /^src\/assets\/(uploads|portfolio|img)\/[^/]+\.(webp|jpe?g|png|gif|mp4|webm|svg)$/i.test(p) && !/-800\.|icon|favicon|apple-touch/.test(p);
const pub = p => p.replace(/^src/, '');
const kb = n => n > 1048576 ? (n/1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(n/1024) + ' kB';

export async function render(main, [sub]){
  main.innerHTML = header('Média', 'fotky a videa webu', `<button class="btn gold" id="up">${ic('upload')}<span>Nahrát fotky</span></button>`) +
    `<div class="toolbar"><label class="search"><span class="sr">Hledat</span>${ic('search')}<input class="in" id="q" placeholder="Hledat podle názvu…"></label>
     <div class="chips" id="flt">${[['all','Vše'],['up','Nahrané'],['work','Ukázky'],['built','Vestavěné'],['unused','Nepoužité']].map(([k,t],i) => `<button class="chip" data-f="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div></div>
     <div id="mg"><div class="skel" style="height:300px;border-radius:20px"></div></div><input type="file" id="files" accept="image/*" multiple hidden>`;
  let items = [], used = new Map(), f = 'all', q = '';
  const load = async () => {
    const [tree, site] = await Promise.all([GH.tree(), loadSite(true)]);
    items = tree.filter(t => t.type === 'blob' && isMedia(t.path)).map(t => ({path:t.path, size:t.size, kind:KIND(t.path)}));
    used = new Map();
    const scan = (label, href, o) => { const s = JSON.stringify(o); for(const it of items) if(s.includes(pub(it.path)) || (it.kind === 'built' && s.includes('"' + it.path.split('/').pop().replace(/\.\w+$/, '') + '"'))) (used.get(it.path) || used.set(it.path, []).get(it.path)).push([label, href]); };
    for(const x of site.portfolio) scan('Ukázka: ' + (x.cs?.t || x.id), `#/obsah/portfolio/${x.id}`, x);
    for(const x of site.services) scan('Služba: ' + (x.cs?.t || x.id), `#/obsah/services/${x.id}`, x);
    for(const x of site.blog) scan('Článek: ' + (x.cs?.t || x.id), `#/blog/${x.id}`, x);
    for(const x of site.regions) scan('Oblast: ' + (x.cs?.t || x.id), `#/obsah/regions/${x.id}`, x);
    for(const x of site.references) scan('Reference: ' + (x.name || x.company || x.id), `#/obsah/references/${x.id}`, x);
    scan('O nás', '#/obsah/pages/about', site.about); scan('Úvodní stránka', '#/obsah/pages/home', site.home);
    draw();
  };
  const draw = () => {
    const ql = q.toLowerCase();
    const l = items.filter(it => (f === 'all' || (f === 'unused' ? !used.has(it.path) && it.kind === 'up' : it.kind === f)) && (!ql || it.path.toLowerCase().includes(ql)));
    const total = l.reduce((a, it) => a + it.size, 0);
    $('#mg').innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:13px">${l.length} souborů · ${kb(total)}</p><div class="mgrid">${l.map(it => `<button class="mcell${used.has(it.path)?'':' unused'}" data-p="${esc(it.path)}">
      ${/\.(mp4|webm)$/i.test(it.path) ? `<video src="${esc(assetUrl(pub(it.path)))}#t=1" muted preload="metadata"></video><span class="mtype">VIDEO</span>` : `<img src="${esc(assetUrl(pub(it.path)))}" alt="" loading="lazy">`}
      <span class="mname">${esc(it.path.split('/').pop())}</span></button>`).join('')}</div>`;
  };
  const detail = p => {
    const it = items.find(x => x.path === p), u = used.get(p) || [], src = assetUrl(pub(p));
    const d = document.createElement('div'); d.className = 'drawer';
    d.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Soubor"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b style="word-break:break-all">${esc(p.split('/').pop())}</b><button class="btn icon ghost" data-x aria-label="Zavřít">${ic('x')}</button></div>
      <div class="mprev">${/\.(mp4|webm)$/i.test(p) ? `<video src="${esc(src)}" controls muted playsinline></video>` : `<img src="${esc(src)}" alt="">`}</div>
      <dl class="dl"><dt>Velikost</dt><dd>${kb(it.size)}${it.size > 1500000 && !/\.mp4$/.test(p) ? ' <span class="tag warn">velký soubor</span>' : ''}</dd><dt>Cesta</dt><dd><code>${esc(pub(p))}</code></dd>
        <dt>Použito</dt><dd>${u.length ? u.map(([l,h]) => `<a href="${h}" style="color:var(--gold);display:block">${esc(l)}</a>`).join('') : '<span class="muted">Nikde, jen leží v knihovně.</span>'}</dd></dl>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" id="mCopy">${ic('copy')}<span>Kopírovat cestu</span></button><a class="btn" href="${esc(src)}" target="_blank" rel="noopener">${ic('ext')}<span>Otevřít</span></a>
        ${it.kind === 'up' && !u.length ? `<button class="btn danger" id="mDel">${ic('trash')}<span>Smazat</span></button>` : ''}</div></div>`;
    const close = () => d.remove();
    d.addEventListener('click', e => { if(e.target === d || e.target.closest('[data-x]') || e.target.closest('a[href^="#/"]')) close(); });
    $('#mCopy', d).onclick = () => shareOrCopy(pub(p), 'Cesta k souboru').then(h => h === 'copy' && toast('Cesta je zkopírovaná.'));
    $('#mDel', d) && ($('#mDel', d).onclick = async () => { if(!await confirmBox({title:'Smazat soubor?', text:'Nikde se nepoužívá. V historii na GitHubu zůstane.', ok:'Smazat', danger:true})) return;
      try{ await GH.commit([{path:p, delete:true}], 'Smazán soubor: ' + p.split('/').pop()); items = items.filter(x => x.path !== p); close(); draw(); deploys.expect(); toast('Smazáno.'); }catch(e){ toast(esc(e.message), 'err'); } });
    document.body.appendChild(d);
  };
  const upload = async files => {
    files = [...files].filter(x => /^image\//.test(x.type)); if(!files.length) return;
    const t = toast(`Připravuji ${files.length} fotek…`, 'busy', 0), out = [];
    try{
      for(const [i, file] of files.entries()){ t.set(`Zmenšuji fotku ${i+1} z ${files.length}…`);
        const {blob, ext} = await toWebp(file); const name = (slugify(file.name.replace(/\.[^.]+$/, '')) || 'foto') + '-' + Date.now().toString(36) + i + '.' + ext;
        out.push({path:'src/assets/uploads/' + name, b64: await blobToB64(blob), size: blob.size}); }
      t.set('Nahrávám na web…');
      await GH.commit(out.map(({path, b64}) => ({path, b64})), `Nahráno ${out.length} ${out.length === 1 ? 'fotka' : out.length < 5 ? 'fotky' : 'fotek'} do knihovny`);
      items = [...out.map(o => ({path:o.path, size:o.size, kind:'up'})), ...items]; dropSiteCache(); deploys.expect();
      t.set(`Hotovo, ${out.length} fotek je v knihovně. Vložíte je u ukázky, služby nebo článku.`); setTimeout(t.close, 6000); f = 'up'; $$('#flt .chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.f === 'up')); draw();
    }catch(e){ t.close(); toast('Nahrání se nepovedlo: ' + esc(e.message), 'err'); }
  };
  $('#up').onclick = () => $('#files').click();
  $('#files').onchange = e => { upload(e.target.files); e.target.value = ''; };
  $('#q').oninput = e => { q = e.target.value; draw(); };
  $('#flt').onclick = e => { const b = e.target.closest('[data-f]'); if(!b) return; f = b.dataset.f; $$('#flt .chip').forEach(c => c.setAttribute('aria-pressed', c===b)); draw(); };
  $('#mg').onclick = e => { const c = e.target.closest('[data-p]'); c && detail(c.dataset.p); };
  try{ await load(); }catch(e){ $('#mg').innerHTML = `<div class="card empty">${ic('alert')}<b>Knihovna se nenačetla</b><span>${esc(e.message)}</span></div>`; }
  if(sub === 'nahrat'){ $('#up').classList.add('pulse'); toast('Klepněte na „Nahrát fotky“ a vyberte jich klidně víc naráz.'); }
}
