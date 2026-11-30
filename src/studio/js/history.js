/* SFX Studio — Historie změn: každá úprava webu s možností jedním tlačítkem vrátit. */
import { $, $$, esc, ic, toast, confirmBox, ago, fmtDate } from './lib.js';
import { CFG, GH, deploys } from './api.js';
import { header } from './main.js';
import { dropSiteCache } from './sitedata.js';

const NICE = f => f.replace(/^content\//, '').replace(/^src\/assets\/uploads\//, 'foto: ').replace(/\.json$/, '').replace(/^blog\//, 'článek: ').replace(/^portfolio\//, 'ukázka: ').replace(/^services\//, 'služba: ').replace(/^regions\//, 'oblast: ').replace(/^references\//, 'reference: ');
const ST = {added:['přidáno','live'], removed:['smazáno','rec'], modified:['upraveno','plan'], renamed:['přejmenováno','plan']};

export async function render(main){
  main.innerHTML = header('Historie', 'změny webu a jejich vrácení', `<a class="btn ghost" href="https://github.com/${esc(CFG.repo)}/commits" target="_blank" rel="noopener">${ic('ext')}<span>GitHub</span></a>`) +
    `<p class="muted" style="margin:-8px 0 18px;max-width:70ch">Každé uložení je tady. Tlačítko <b>Vrátit</b> obnoví soubory do stavu před danou změnou a web se sám znovu nasadí. Nic se tím nemaže, vrácení je taky jen další změna, takže jde vrátit zpátky.</p><div id="hl"><div class="skel" style="height:300px;border-radius:20px"></div></div>`;
  let cs;
  try{ cs = await GH.commits(40); }catch(e){ return $('#hl').innerHTML = `<div class="card empty">${ic('alert')}<b>${esc(e.message)}</b></div>`; }
  const studio = c => /\(SFX Studio\)/.test(c.commit.message) || /^(Úprava|Nové|Nový|Smazáno|Smazán|Nahráno|Vráceno)/.test(c.commit.message);
  $('#hl').innerHTML = `<div class="hist">${cs.map((c, i) => { const msg = c.commit.message.split('\n')[0];
    return `<details class="hrow" data-sha="${c.sha}"><summary><span class="hdot${studio(c)?' s':''}"></span><div><b>${esc(msg)}</b><small>${esc(c.commit.author.name)} · ${ago(c.commit.author.date)} · ${fmtDate(c.commit.author.date)}</small></div>${i === 0 ? '<span class="tag live">Aktuální</span>' : ''}</summary><div class="hbody"><div class="skel" style="height:60px"></div></div></details>`; }).join('')}</div>`;
  $('#hl').addEventListener('toggle', async e => {
    const d = e.target; if(!d.open || d.dataset.loaded) return; d.dataset.loaded = 1;
    const b = $('.hbody', d);
    try{
      const info = await GH.commitInfo(d.dataset.sha);
      const files = (info.files || []).filter(f => !/^src\/js\/(services|posts|site-content)\.js$/.test(f.filename));
      const parent = info.parents && info.parents[0] && info.parents[0].sha;
      b.innerHTML = `<ul class="hfiles">${files.map(f => `<li><span class="tag ${(ST[f.status]||ST.modified)[1]}">${(ST[f.status]||ST.modified)[0]}</span><span>${esc(NICE(f.filename))}</span></li>`).join('')}</ul>
        ${parent && files.length && files.length <= 30 ? `<button class="btn" data-undo>${ic('refresh')}<span>Vrátit tuto změnu</span></button>` : files.length > 30 ? '<p class="muted" style="font-size:13px">Velká technická změna, vrací se jen přes GitHub.</p>' : ''}`;
      const u = $('[data-undo]', b);
      u && u.addEventListener('click', async () => {
        if(!await confirmBox({title:'Vrátit změnu?', text:`„${info.commit.message.split('\n')[0]}“ – ${files.length} soubor(y) se vrátí do předchozího stavu.`, ok:'Vrátit'})) return;
        u.disabled = true; u.innerHTML = '<span class="spin"></span><span>Vracím…</span>';
        try{
          const out = [];
          for(const f of files){
            if(f.status === 'added') out.push({path:f.filename, delete:true});
            else if(f.status === 'renamed'){ out.push({path:f.filename, delete:true}); out.push({path:f.previous_filename, b64: await GH.b64At(f.previous_filename, parent)}); }
            else out.push({path:f.filename, b64: await GH.b64At(f.filename, parent)});
          }
          await GH.commit(out, 'Vráceno: ' + info.commit.message.split('\n')[0]);
          dropSiteCache(); deploys.expect(); toast('Změna je vrácená. Web se teď znovu nasazuje.'); render(main);
        }catch(err){ toast('Vrácení se nepovedlo: ' + esc(err.message), 'err', 8000); u.disabled = false; u.innerHTML = `${ic('refresh')}<span>Vrátit tuto změnu</span>`; }
      });
    }catch(err){ b.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
  }, true);
}
