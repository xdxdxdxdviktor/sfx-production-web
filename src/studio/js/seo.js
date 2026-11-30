/* SFX Studio — SEO centrum: kontrola všech stránek webu, co zlepšit pro Google i pro AI (GEO). */
import { $, $$, esc, ic, ring } from './lib.js';
import { CFG, UM } from './api.js';
import { header } from './main.js';
import { loadSite } from './sitedata.js';

const words = s => String(s || '').replace(/[#>*\-\[\]()!]/g, ' ').split(/\s+/).filter(Boolean).length;
const len = s => String(s || '').trim().length;
const arr = v => Array.isArray(v) ? v : [];
const txt = v => arr(v).map(x => typeof x === 'string' ? x : (x && (x.item || x.text || x.value)) || '').join(' ');

/* each check: [ok, weight, message, fix-hint] */
function checksFor(kind, x, all){
  const c = [], cs = x.cs || {}, en = x.en || {};
  const add = (ok, w, msg, how='') => c.push({ok:!!ok, w, msg, how});
  if(kind === 'services' || kind === 'regions'){
    const t = len(cs.seo?.title || cs.t), d = len(cs.seo?.desc || cs.lead);
    add(t >= 30 && t <= 60, 3, `Titulek pro Google: ${t} znaků`, 'ideálně 30–60, s hlavním slovem a místem');
    add(d >= 110 && d <= 160, 3, `Popis pro Google: ${d} znaků`, 'ideálně 110–160');
    add(words(txt(cs.intro)) >= (kind === 'services' ? 150 : 120), 3, `Úvodní text: ${words(txt(cs.intro))} slov`, 'aspoň 150 slov, Google i AI potřebují obsah');
    add(arr(cs.faq).length >= 3, 2, `Časté dotazy: ${arr(cs.faq).length}`, 'aspoň 3; přesně tyhle otázky lidé kladou AI');
    add(!!x.hero_image, 2, x.hero_image ? 'Vlastní hlavní fotka' : 'Chybí vlastní hlavní fotka', 'skutečná fotka z natáčení místo ilustrace');
    if(kind === 'services'){ const g = arr(x.gallery); add(g.length >= 4, 1, `Galerie: ${g.length} fotek`, 'aspoň 4 ukázky'); add(!g.some(i => !i.alt), 1, g.some(i => !i.alt) ? `${g.filter(i => !i.alt).length} fotek bez popisku` : 'Fotky mají popisky', 'popisek pomáhá Google Obrázkům'); }
    if(kind === 'regions') add(arr(x.cities).length >= 5, 2, `Města: ${arr(x.cities).length}`, 'vypište všechna města, kde točíte');
    add(len(en.t) && words(txt(en.intro)) > 40, 1, len(en.t) ? 'Anglická verze' : 'Chybí anglická verze', 'pro firmy a expaty v Praze');
  }
  if(kind === 'blog'){
    const t = len(cs.t), l = len(cs.lead), w = words(cs.body), h = (String(cs.body || '').match(/^##\s/mg) || []).length;
    add(t >= 30 && t <= 65, 3, `Nadpis: ${t} znaků`, '30–65');
    add(l >= 100 && l <= 170, 3, `Perex: ${l} znaků`, '100–170');
    add(w >= 500, 3, `Délka: ${w} slov`, 'aspoň 500; delší články vyhrávají');
    add(h >= 2, 2, `Mezititulky: ${h}`, 'aspoň 2 (##)');
    add(!!x.cover, 2, x.cover ? 'Úvodní fotka' : 'Chybí úvodní fotka');
    add(/(Ústí|Ústeck|Liberec|Libereck|Praha|Praze|Litoměř|Děčín|Teplic|Most|Chomutov|Jablonec)/i.test(cs.t + cs.lead + cs.body), 2, 'Zmínka lokality', 'zmiňte město nebo kraj');
    add(len(en.t) && len(en.body), 1, len(en.t) ? 'Anglická verze' : 'Chybí anglická verze');
  }
  if(kind === 'portfolio'){
    add(len(cs.d) >= 60, 3, `Popis: ${len(cs.d)} znaků`, 'aspoň 60, co, kde, pro koho');
    add(!!x.poster, 2, x.poster ? 'Plakátek' : 'Chybí plakátek');
    add(!!x.youtube, 2, x.youtube ? 'Celé video na YouTube' : 'Chybí odkaz na celé video', 'YouTube je druhý největší vyhledávač');
    add(!!(x.place || x.region), 2, x.place || x.region ? 'Místo natáčení' : 'Chybí místo natáčení', 'místo = lokální SEO');
    add(len(en.t), 1, len(en.t) ? 'Anglický název' : 'Chybí anglický název');
  }
  return c;
}
const score = c => { const t = c.reduce((a, x) => a + x.w, 0); return t ? Math.round(c.reduce((a, x) => a + (x.ok ? x.w : 0), 0) / t * 100) : 100; };

export async function render(main){
  main.innerHTML = header('SEO <em>centrum</em>', 'Google a doporučení od AI') + `<div id="seo"><div class="skel" style="height:300px;border-radius:20px"></div></div>`;
  let site; try{ site = await loadSite(true); }catch(e){ return $('#seo').innerHTML = `<div class="card empty">${ic('alert')}<b>${esc(e.message)}</b></div>`; }
  const pages = [];
  for(const s of site.services) pages.push({g:'Služby', t:s.cs?.t, href:`#/obsah/services/${s.id}`, c:checksFor('services', s)});
  for(const r of site.regions) pages.push({g:'Oblasti', t:r.cs?.t, href:`#/obsah/regions/${r.id}`, c:checksFor('regions', r)});
  for(const p of site.blog.filter(p => p.published !== false)) pages.push({g:'Blog', t:p.cs?.t, href:`#/blog/${p.id}`, c:checksFor('blog', p)});
  for(const w of site.portfolio.filter(w => w.published !== false)) pages.push({g:'Ukázky', t:w.cs?.t, href:`#/obsah/portfolio/${w.id}`, c:checksFor('portfolio', w)});
  /* whole-site checks (domain, Google profile, contacts, freshness) */
  const st = site.settings || {}, co = st.company || {}, br = st.branch || {}, same = txt(co.sameAs);
  const recent = site.blog.filter(p => p.published !== false && p.date && (Date.now() - new Date(p.date)) < 60 * 864e5).length;
  const refs = site.references.filter(r => r.published).length;
  const G = [
    {ok:!/github\.io/.test(CFG.site), w:6, msg:/github\.io/.test(CFG.site) ? 'Web nemá vlastní doménu' : 'Vlastní doména', how:'největší brzda SEO; po koupi domény ji napojím', crit:true},
    {ok:/google\.|g\.page|goo\.gl\/maps/.test(same), w:5, msg:/google/.test(same) ? 'Google Firemní profil je propojený' : 'Chybí odkaz na Google Firemní profil', how:'založte profil na business.google.com a vložte odkaz do Kontakty → Profily', href:'#/obsah/pages/settings', crit:true},
    {ok:!!(st.verify && st.verify.google), w:3, msg:st.verify?.google ? 'Google Search Console ověřen' : 'Není ověřen Google Search Console', how:'kód vložte v Kontakty → Ověření vyhledávačů', href:'#/obsah/pages/settings'},
    {ok:!!(st.verify && st.verify.bing), w:2, msg:st.verify?.bing ? 'Bing Webmaster ověřen' : 'Není ověřen Bing Webmaster', how:'Bing napájí ChatGPT; zdarma na bing.com/webmasters', href:'#/obsah/pages/settings'},
    {ok:same.split(/\s+/).filter(Boolean).length >= 3, w:3, msg:`Profily na sítích a katalozích: ${same.split(/\s+/).filter(Boolean).length}`, how:'Instagram, YouTube, Firmy.cz, Facebook – AI doporučuje firmy, o kterých se píše na víc místech', href:'#/obsah/pages/settings'},
    {ok:!!(br.street && br.city), w:3, msg:br.street ? 'Adresa provozovny' : 'Chybí adresa provozovny', how:'pro mapy a místní hledání', href:'#/obsah/pages/settings'},
    {ok:!!co.phone, w:2, msg:co.phone ? 'Veřejný telefon' : 'Chybí telefon', href:'#/obsah/pages/settings'},
    {ok:refs >= 3, w:3, msg:`Zveřejněné reference: ${refs}`, how:'aspoň 3; požádejte klienty odkazem', href:'#/obsah/references/pozadat'},
    {ok:recent >= 2, w:2, msg:`Nové články za 2 měsíce: ${recent}`, how:'2 články měsíčně udrží web „živý“', href:'#/blog/novy'},
    {ok:UM.ready() || !!st.analytics?.id, w:1, msg:'Měření návštěvnosti', href:'#/nastaveni'},
  ];
  const all = [...pages.flatMap(p => p.c), ...G];
  const total = score(all), siteScore = score(G);
  const groups = [...new Set(pages.map(p => p.g))].map(g => ({g, items:pages.filter(p => p.g === g)}));
  const todo = [...G.filter(x => !x.ok).map(x => ({...x, t:'Celý web'})), ...pages.flatMap(p => p.c.filter(x => !x.ok).map(x => ({...x, t:p.t, href:p.href})))].sort((a, b) => (b.crit ? 10 : 0) + b.w - (a.crit ? 10 : 0) - a.w);
  $('#seo').innerHTML = `<div class="grid g-12 fadein">
    <section class="card span-4 seo-hero">${ring(total)}<div><b>${total >= 80 ? 'Výborné' : total >= 60 ? 'Dobré, je co zlepšit' : 'Je na čem pracovat'}</b><p class="muted">Celkové skóre webu pro Google a AI. Celý web: ${siteScore} %, stránky: ${score(pages.flatMap(p => p.c))} %.</p></div></section>
    <section class="card span-8"><div class="card-h"><h2>Co udělat nejdřív</h2><span class="muted">${todo.length} k doplnění</span></div>
      <ol class="todo">${todo.slice(0, 8).map(x => `<li class="${x.crit ? 'crit' : ''}"><div><b>${esc(x.msg)}</b><small>${esc(x.t || '')}${x.how ? ' · ' + esc(x.how) : ''}</small></div>${x.href ? `<a class="btn sm" href="${x.href}">Opravit</a>` : ''}</li>`).join('') || '<li><b>Všechno hotovo.</b></li>'}</ol></section>
    ${groups.map(({g, items}) => `<section class="card span-6"><div class="card-h"><h2>${g}</h2><span class="muted">${score(items.flatMap(p => p.c))} %</span></div>
      <ul class="seol">${items.map(p => { const s = score(p.c), bad = p.c.filter(x => !x.ok);
        return `<li><details><summary><span class="sc ${s >= 80 ? 'ok' : s >= 55 ? 'mid' : 'low'}">${s}</span><b>${esc(p.t || '')}</b><span class="muted">${bad.length ? bad.length + ' k doplnění' : 'v pořádku'}</span></summary>
          <ul class="checks">${p.c.map(x => `<li class="${x.ok ? '' : 'bad'}">${esc(x.msg)}${!x.ok && x.how ? ` <span class="muted">· ${esc(x.how)}</span>` : ''}</li>`).join('')}</ul><a class="btn sm" href="${p.href}" style="margin-top:10px">Upravit</a></details></li>`; }).join('')}</ul></section>`).join('')}
    <section class="card span-12 geo"><div class="card-h"><h2>Jak se dostat do odpovědí AI</h2><span class="tag plan">GEO</span></div>
      <div class="geo-g">${[
        ['Web je pro AI čitelný', 'Strukturovaná data, llms.txt, rychlé stránky a jasné texty už web má.', true],
        ['Odpovídejte na otázky', 'Časté dotazy u služeb a článků typu „kolik stojí…“, „potřebuju povolení…“ jsou přesně to, co AI cituje.', arr(site.services[0]?.cs?.faq).length >= 3],
        ['Recenze a zmínky', 'AI doporučuje firmy s recenzemi na Googlu a zmínkami na víc webech (katalogy, weby klientů).', refs >= 3],
        ['Konkrétní fakta', 'Místo, typ zakázky, výsledek. Popisy ukázek s městy a čísly AI snáz použije.', true]].map(([t, d, ok]) => `<div class="${ok ? 'ok' : ''}"><b>${ok ? '✓' : '○'} ${t}</b><p>${d}</p></div>`).join('')}</div></section>
  </div>`;
}
