/* SFX production — quote document. One renderer for the Studio preview and the client's link (nabidka.html),
   styled to print as a clean A4 PDF. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const czk = n => new Intl.NumberFormat('cs-CZ', {style:'currency', currency:'CZK', maximumFractionDigits:0}).format(Math.round(Number(n) || 0));
const date = d => d ? new Date(d).toLocaleDateString('cs-CZ', {day:'numeric', month:'long', year:'numeric'}) : '';

export function totals(q){
  const items = Array.isArray(q.items) ? q.items : [];
  const sub = items.reduce((a, i) => a + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const base = Math.max(0, sub - (Number(q.discount) || 0));
  const vat = base * (Number(q.vat_rate) || 0) / 100;
  return {sub, base, vat, total: base + vat};
}

/* company = SETTINGS from the site content (name, contacts, billing) */
export function offerHTML(q, company = {}){
  const c = company.company || {}, b = company.billing || {}, t = totals(q);
  const addr = [b.street, [b.zip, b.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const st = {sent:'Čeká na potvrzení', accepted:'Přijato', declined:'Odmítnuto', draft:'Koncept'}[q.status] || '';
  return `<article class="offer">
  <header class="of-h">
    <div class="of-logo"><b>SFX</b><span>production</span></div>
    <div class="of-meta"><span class="of-k">Nabídka</span><b>č. ${esc(q.number || '—')}</b><span>${esc(date(q.created_at || new Date()))}</span>${q.valid_until ? `<span>platí do ${esc(date(q.valid_until))}</span>` : ''}</div>
  </header>
  <section class="of-parties">
    <div><span class="of-k">Dodavatel</span><b>${esc(b.owner || c.name || 'SFX production')}</b><span>${esc(c.name && b.owner && b.owner !== c.name ? c.name : '')}</span><span>${esc(addr)}</span>${b.ico ? `<span>IČO ${esc(b.ico)}${b.dic ? ' · DIČ ' + esc(b.dic) : ''}</span>` : ''}<span>${b.vat_payer ? 'Plátce DPH' : 'Neplátce DPH'}</span><span>${esc([c.email, c.phone].filter(Boolean).join(' · '))}</span></div>
    <div><span class="of-k">Pro</span><b>${esc(q.client_company || q.client_name || '')}</b>${q.client_company && q.client_name ? `<span>${esc(q.client_name)}</span>` : ''}${q.client_email ? `<span>${esc(q.client_email)}</span>` : ''}</div>
  </section>
  <h1 class="of-title">${esc(q.title || 'Nabídka')}</h1>
  ${q.intro ? `<p class="of-intro">${esc(q.intro).replace(/\n/g, '<br>')}</p>` : ''}
  <table class="of-items"><thead><tr><th>Položka</th><th class="n">Množství</th><th class="n">Cena za j.</th><th class="n">Celkem</th></tr></thead>
    <tbody>${(q.items || []).map(i => `<tr><td><b>${esc(i.name)}</b>${i.desc ? `<span>${esc(i.desc)}</span>` : ''}</td><td class="n">${esc(i.qty)} ${esc(i.unit || 'ks')}</td><td class="n">${czk(i.price)}</td><td class="n">${czk((Number(i.qty)||0) * (Number(i.price)||0))}</td></tr>`).join('')}</tbody></table>
  <div class="of-sum">
    ${Number(q.discount) ? `<div><span>Mezisoučet</span><span>${czk(t.sub)}</span></div><div><span>Sleva</span><span>− ${czk(q.discount)}</span></div>` : ''}
    ${Number(q.vat_rate) ? `<div><span>Základ</span><span>${czk(t.base)}</span></div><div><span>DPH ${esc(q.vat_rate)} %</span><span>${czk(t.vat)}</span></div>` : ''}
    <div class="of-total"><span>Celkem${Number(q.vat_rate) ? ' s DPH' : ''}</span><b>${czk(t.total)}</b></div>
    ${!Number(q.vat_rate) ? '<small>Nejsem plátce DPH.</small>' : ''}
  </div>
  ${q.note ? `<p class="of-note">${esc(q.note).replace(/\n/g, '<br>')}</p>` : ''}
  ${q.status === 'accepted' ? `<p class="of-ok">✓ Přijato ${esc(date(q.accepted_at))}${q.accepted_name ? ' · ' + esc(q.accepted_name) : ''}</p>` : st && q.status !== 'sent' ? `<p class="of-st">${esc(st)}</p>` : ''}
  <footer class="of-f"><span>${esc(c.name || 'SFX production')} · ${esc(c.email || '')} · ${esc(c.phone || '')}</span><span>Video · Foto · Dron · 360° · 3D</span></footer>
</article>`;
}

export const OFFER_CSS = `
.offer{--g:#b8955e;max-width:820px;margin:0 auto;background:#fff;color:#1a1612;font:14px/1.55 'Hanken Grotesk',Helvetica,Arial,sans-serif;padding:56px 60px;border-radius:6px;box-shadow:0 30px 80px -30px rgba(0,0,0,.6)}
.of-h{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:26px;border-bottom:2px solid #1a1612}
.of-logo b{display:block;font:900 54px/.8 'Big Shoulders Display',Impact,sans-serif;letter-spacing:.02em}
.of-logo span{font-size:13px;letter-spacing:.42em;margin-left:3px}
.of-meta{display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:13px;color:#5b5248}
.of-meta b{font-size:18px;color:#1a1612}
.of-k{display:block;font-size:10.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--g);margin-bottom:4px}
.of-parties{display:grid;grid-template-columns:1fr 1fr;gap:32px;padding:26px 0;border-bottom:1px solid #e6dfd4}
.of-parties div{display:flex;flex-direction:column;font-size:13px;color:#5b5248}
.of-parties b{font-size:16px;color:#1a1612;margin-bottom:2px}
.of-title{font:800 34px/1.05 'Big Shoulders Display',Impact,sans-serif;text-transform:uppercase;letter-spacing:.01em;margin:30px 0 12px}
.of-intro,.of-note{color:#3d362f;margin:0 0 22px;white-space:normal}
.of-items{width:100%;border-collapse:collapse;margin:8px 0 18px}
.of-items th{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#8a7f72;text-align:left;padding:10px 8px;border-bottom:1px solid #1a1612}
.of-items td{padding:13px 8px;border-bottom:1px solid #ece6dc;vertical-align:top}
.of-items td span{display:block;color:#7a7066;font-size:12.5px;margin-top:2px}
.of-items .n{text-align:right;white-space:nowrap}
.of-sum{margin-left:auto;width:min(340px,100%);display:flex;flex-direction:column;gap:6px;font-size:14px}
.of-sum>div{display:flex;justify-content:space-between}
.of-total{border-top:2px solid #1a1612;padding-top:10px;margin-top:4px;align-items:baseline}
.of-total b{font:800 30px/1 'Big Shoulders Display',Impact,sans-serif}
.of-sum small{color:#8a7f72;text-align:right}
.of-note{margin-top:26px;padding:14px 16px;background:#f6f2ec;border-radius:8px;font-size:13px}
.of-ok{margin:24px 0 0;padding:14px 16px;border-radius:8px;background:#eaf6ee;color:#1f6b3a;font-weight:700}
.of-st{margin:24px 0 0;color:#8a7f72}
.of-f{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:40px;padding-top:16px;border-top:1px solid #e6dfd4;font-size:11.5px;color:#8a7f72}
@media (max-width:640px){.offer{padding:26px 20px;border-radius:0}.of-parties{grid-template-columns:1fr;gap:18px}.of-logo b{font-size:40px}.of-title{font-size:26px}.of-items th:nth-child(3),.of-items td:nth-child(3){display:none}}
@media print{@page{size:A4;margin:14mm}body{background:#fff!important}.offer{box-shadow:none;padding:0;max-width:none}.no-print{display:none!important}}
`;
