/* SFX Studio — Náhled před zveřejněním.
   Runs the website's own page templates (assets/js/pages.js) with the edited, unsaved content, so the preview is the
   real page: same layout, styles and scripts. Nothing is saved or sent. */
import { $, $$, esc, ic, toast } from './lib.js';
import { loadSite, clean } from './sitedata.js';
import { buildModules } from './content-core.js';

const ABS = new URL('../assets/js/', location.href).href;
const SITE_ROOT = new URL('../', location.href).href;
const PAGE = {services:'service', regions:'region', blog:'post', portfolio:'work', references:'home#reference', about:'home#o-nas', home:'home', settings:'home#poptavka'};

/* build the page HTML in a hidden iframe that maps the generated content modules to the draft versions */
function renderIn(files, kind, id, lang){
  return new Promise((resolve, reject) => {
    const urls = Object.fromEntries(Object.entries(files).map(([n, src]) => [ABS + n, URL.createObjectURL(new Blob([src], {type:'text/javascript'}))]));
    const f = document.createElement('iframe'); f.hidden = true; f.setAttribute('aria-hidden', 'true');
    const key = 'pv' + Math.random().toString(36).slice(2);
    const done = e => { if(!e.data || e.data.key !== key) return; removeEventListener('message', done); f.remove(); Object.values(urls).forEach(URL.revokeObjectURL); e.data.error ? reject(new Error(e.data.error)) : resolve(e.data); };
    addEventListener('message', done);
    f.srcdoc = `<!doctype html><script type="importmap">${JSON.stringify({imports:urls})}<\/script><script type="module">
      try{
        const P = await import(${JSON.stringify(ABS + 'pages.js')}), R = await import(${JSON.stringify(ABS + 'routes.js')});
        const {SERVICES} = await import(${JSON.stringify(ABS + 'services.js')}), {POSTS} = await import(${JSON.stringify(ABS + 'posts.js')}), {REGIONS} = await import(${JSON.stringify(ABS + 'site-content.js')});
        const kind = ${JSON.stringify(kind)}, id = ${JSON.stringify(id)}, lang = ${JSON.stringify(lang)};
        let html, path;
        if(kind === 'service'){ const s = SERVICES.find(x => x.id === id); html = P.servicePage(s, lang); path = R.svcPath(s, lang); }
        else if(kind === 'region'){ const r = REGIONS.find(x => x.id === id); html = P.regionPage(r, lang); path = R.regionPath(r, lang); }
        else if(kind === 'post'){ const p = POSTS.find(x => x.id === id); if(!p) throw new Error('Článek se nenašel (je vyplněný nadpis a text?)'); html = P.postPage(p, lang); path = R.postPath(p, lang); }
        else if(kind === 'work'){ html = P.workPage(lang); path = R.PATHS.work[lang]; }
        else { html = P.homePage(lang); path = R.PATHS.home[lang]; }
        parent.postMessage({key:${JSON.stringify(key)}, html, path}, '*');
      }catch(err){ parent.postMessage({key:${JSON.stringify(key)}, error:String(err && err.message || err)}, '*'); }
    <\/script>`;
    document.body.appendChild(f);
    setTimeout(() => { removeEventListener('message', done); f.remove(); reject(new Error('Náhled se nepodařilo sestavit včas.')); }, 20000);
  });
}

/* col: 'services' | 'regions' | 'blog' | 'portfolio' | 'references' | 'about' | 'home' | 'settings'
   data: the edited JSON; blobs: [[ '/assets/uploads/x.webp', blobUrl ], …] for photos not uploaded yet */
export async function openPreview({col, data, blobs = []}){
  const ov = document.createElement('div'); ov.className = 'pv';
  ov.innerHTML = `<div class="pv-bar"><b>${ic('eye')}Náhled <span>neuloženo, vidíte jen vy</span></b>
      <div class="seg" id="pvDev"><button data-d="m" aria-pressed="true">Mobil</button><button data-d="d" aria-pressed="false">Počítač</button></div>
      <div class="seg" id="pvLang"><button data-l="cs" aria-pressed="true">CZ</button><button data-l="en" aria-pressed="false">EN</button></div>
      <button class="btn sm" id="pvX">${ic('x')}<span>Zavřít</span></button></div>
    <div class="pv-stage m" id="pvStage"><div class="pv-load"><span class="spin"></span>Sestavuji stránku…</div></div>`;
  document.body.appendChild(ov); document.body.classList.add('locked');
  const close = () => { ov.remove(); document.body.classList.remove('locked'); };
  $('#pvX', ov).onclick = close;
  const key = e => { if(e.key === 'Escape'){ close(); removeEventListener('keydown', key); } }; addEventListener('keydown', key);
  let lang = 'cs';
  const kind = (PAGE[col] || 'home').split('#'), anchor = kind[1] || '';
  const show = async () => {
    const stage = $('#pvStage', ov); stage.innerHTML = '<div class="pv-load"><span class="spin"></span>Sestavuji stránku…</div>';
    try{
      const site = clean(await loadSite()), d = clean(data);
      if(['about','home','settings'].includes(col)) site[col] = d;
      else { const list = site[col] || (site[col] = []); const i = list.findIndex(x => x.id === d.id); i >= 0 ? list[i] = d : list.push(d); }
      const {files} = buildModules(site, {force: d.id, today: col === 'blog' && d.date > new Date().toISOString().slice(0,10) ? d.date : undefined});
      let {html, path} = await renderIn(files, kind[0], d.id, lang);
      for(const [pub, url] of blobs){ const p = pub.replace(/^\//, ''); html = html.split(p.replace(/(\.\w+)$/, '-800$1')).join('§§' + url).split(p).join('§§' + url).replace(/(?:\.\.\/)*§§/g, ''); }
      const guard = `<base href="${SITE_ROOT}${path.replace(/^\//, '')}"><script>try{sessionStorage.setItem('sfx-intro','1')}catch(e){};(()=>{const f=window.fetch;window.fetch=(u,o)=>/formsubmit|supabase|umami/.test(String(u))?Promise.reject(new Error('náhled')):f(u,o)})();<\/script><style>#intro{display:none!important}</style>`;
      html = html.replace(/<head>/i, '<head>' + guard).replace(/<script[^>]+umami[^>]*><\/script>/g, '');
      const fr = document.createElement('iframe'); fr.className = 'pv-frame'; fr.title = 'Náhled stránky';
      fr.srcdoc = html; stage.innerHTML = ''; stage.appendChild(fr);
      if(anchor) fr.addEventListener('load', () => setTimeout(() => { try{ fr.contentDocument.getElementById(anchor)?.scrollIntoView(); }catch(e){} }, 600), {once:true});
    }catch(e){ stage.innerHTML = `<div class="pv-load">${ic('alert')}<b>Náhled se nepovedl</b><span>${esc(e.message)}</span></div>`; }
  };
  $('#pvDev', ov).onclick = e => { const b = e.target.closest('[data-d]'); if(!b) return; $$('#pvDev button', ov).forEach(x => x.setAttribute('aria-pressed', x===b)); $('#pvStage', ov).className = 'pv-stage ' + b.dataset.d; };
  $('#pvLang', ov).onclick = e => { const b = e.target.closest('[data-l]'); if(!b) return; lang = b.dataset.l; $$('#pvLang button', ov).forEach(x => x.setAttribute('aria-pressed', x===b)); show(); };
  if(innerWidth < 900) $('#pvDev', ov).hidden = true;
  show();
}
