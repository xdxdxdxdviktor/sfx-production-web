/* SFX Studio — Rychlá ukázka: fotka nebo YouTube, název, kategorie → hotovo. */
import { $, $$, esc, ic, toast, slugify, toWebp, blobToB64 } from './lib.js';
import { GH, deploys } from './api.js';
import { header, setGuard } from './main.js';
import { loadSite, dropSiteCache } from './sitedata.js';

const CATS = [['reality','Reality a dron',['dron','video']],['firmy','Reklama a firmy',['video','strih']],['event','Eventy',['video','foto']],['social','Sociální sítě',['video','strih']],['film','Film',['film','video']],['3d','3D a vizualizace',['3d','vizualizace']]];
const REG = [['','—'],['ustecky-kraj','Ústecký kraj'],['liberecky-kraj','Liberecký kraj'],['praha','Praha']];
const ytId = u => { const m = String(u||'').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };

export async function render(main){
  const s = {title:'', yt:'', cat:'reality', place:'', region:'', featured:false, vertical:false, desc:'', photo:null, url:''};
  main.innerHTML = header('Rychlá <em>ukázka</em>', 'za minutu na webu', `<a class="btn ghost" href="#/obsah/portfolio">${ic('back')}<span>Ukázky</span></a>`) + `
  <div class="quick-f card">
    <label class="qphoto" id="qp"><input type="file" accept="image/*" id="qf" hidden><div class="ph">${ic('image')}<b>Vyfotit nebo vybrat plakátek</b><span>Na šířku, záběr z videa. Když necháte prázdné, použije se náhled z YouTube.</span></div></label>
    <label class="field"><span>Odkaz na video (YouTube)</span><input class="in" id="qy" inputmode="url" placeholder="https://youtu.be/…"></label>
    <label class="field"><span>Název</span><input class="in big" id="qt" placeholder="Např. Rodinný dům Litoměřice"></label>
    <div class="field"><span>Kategorie</span><div class="chips" id="qc">${CATS.map(([k,t],i) => `<button type="button" class="chip" data-c="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div></div>
    <div class="grid" style="grid-template-columns:1fr 1fr"><label class="field"><span>Místo</span><input class="in" id="qpl" placeholder="Město"></label>
      <label class="field"><span>Oblast</span><select class="sel" id="qr">${REG.map(([k,t]) => `<option value="${k}">${t}</option>`).join('')}</select></label></div>
    <label class="field"><span>Krátký popis (nepovinné)</span><textarea class="ta" id="qd" rows="2" placeholder="Co video ukazuje a pro koho."></textarea></label>
    <label class="switch"><input type="checkbox" id="qft"><i></i><span>Ukázat i na úvodní stránce</span></label>
    <label class="switch"><input type="checkbox" id="qv"><i></i><span>Video na výšku (9:16)</span></label>
  </div>
  <div class="ed-actions"><span class="st" id="st">Rozpracováno</span><div style="display:flex;gap:10px"><a class="btn ghost" href="#/obsah/portfolio">Zrušit</a><button class="btn gold" id="qgo">${ic('rocket')}<span>Zveřejnit ukázku</span></button></div></div>`;
  const dirty = () => !!(s.title || s.photo || s.yt);
  $('#qf').onchange = async e => { const f = e.target.files[0]; if(!f) return;
    const {blob, ext} = await toWebp(f, 1600); s.photo = {blob, ext}; s.url = URL.createObjectURL(blob);
    $('#qp').classList.add('has'); $('#qp .ph').innerHTML = `<img src="${s.url}" alt=""><span class="re">${ic('image')} Vyměnit</span>`; };
  $('#qy').oninput = e => { s.yt = e.target.value.trim(); const id = ytId(s.yt);
    if(id && !s.photo){ $('#qp .ph').innerHTML = `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt=""><span class="re">${ic('image')} Náhled z YouTube · klepnutím vyfotíte vlastní</span>`; $('#qp').classList.add('has'); } };
  $('#qt').oninput = e => s.title = e.target.value.trim();
  $('#qpl').oninput = e => s.place = e.target.value.trim();
  $('#qd').oninput = e => s.desc = e.target.value.trim();
  $('#qr').onchange = e => s.region = e.target.value;
  $('#qft').onchange = e => s.featured = e.target.checked;
  $('#qv').onchange = e => s.vertical = e.target.checked;
  $('#qc').onclick = e => { const b = e.target.closest('[data-c]'); if(!b) return; s.cat = b.dataset.c; $$('#qc .chip').forEach(x => x.setAttribute('aria-pressed', x===b)); };
  $('#qgo').onclick = async () => {
    if(!s.title) return toast('Doplňte název.', 'err');
    if(!s.photo && !ytId(s.yt)) return toast('Přidejte fotku nebo odkaz na YouTube.', 'err');
    const b = $('#qgo'); b.disabled = true; b.innerHTML = '<span class="spin"></span><span>Zveřejňuji…</span>';
    try{
      const site = await loadSite(true);
      let id = slugify(s.title); if(site.portfolio.some(x => x.id === id)) id += '-' + Date.now().toString(36).slice(-4);
      const files = []; let poster = `https://i.ytimg.com/vi/${ytId(s.yt)}/hqdefault.jpg`;
      if(s.photo){ poster = `/assets/uploads/${id}-plakat.${s.photo.ext}`; files.push({path:'src' + poster, b64: await blobToB64(s.photo.blob)}); }
      const order = Math.max(0, ...site.portfolio.map(x => Number(x.order) || 0)) + 1;
      const item = {id, published:true, featured:s.featured, order, cat:s.cat, svcs:CATS.find(c => c[0]===s.cat)[2], region:s.region, vertical:s.vertical, place:s.place, client:'', poster, preview:'', youtube:s.yt,
        cs:{t:s.title, d:s.desc}, en:{t:'', d:''}};
      files.unshift({path:`content/portfolio/${id}.json`, text: JSON.stringify(item, null, 2) + '\n'});
      await GH.commit(files, `Nové: Ukázky práce – ${s.title}`);
      dropSiteCache(); deploys.expect(); setGuard(null);
      toast('Ukázka je uložená a za chvíli bude na webu. Pořadí změníte v Ukázkách tlačítkem Seřadit.');
      location.hash = '#/obsah/portfolio/' + id;
    }catch(e){ toast('Nepovedlo se: ' + esc(e.message), 'err'); b.disabled = false; b.innerHTML = `${ic('rocket')}<span>Zveřejnit ukázku</span>`; }
  };
  const guard = async () => !dirty() || confirm('Zahodit rozpracovanou ukázku?');
  guard.dirty = dirty; guard.hash = location.hash; setGuard(guard);
}
