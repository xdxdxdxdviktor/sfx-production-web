/* SFX Studio — all website content in one place (used by the preview, SEO centre and media library). */
import { GH } from './api.js';

const FOLDERS = ['services','blog','regions','portfolio','references'];
const FILES = ['about','home','settings'];
let cache = null, at = 0;
export async function loadSite(force = false){
  if(cache && !force && Date.now() - at < 60000) return cache;
  const out = {};
  await Promise.all([
    ...FOLDERS.map(async f => { const list = (await GH.list('content/' + f)).filter(x => x.name.endsWith('.json'));
      out[f] = await Promise.all(list.map(async x => ({...(await GH.readJSON(x.path)), _file: x.path}))); }),
    ...FILES.map(async f => { out[f] = await GH.readJSON(`content/${f}.json`); out[f]._file = `content/${f}.json`; })
  ]);
  cache = out; at = Date.now(); return out;
}
export const dropSiteCache = () => { cache = null; };
/* copy without the Studio's helper fields */
export const clean = o => JSON.parse(JSON.stringify(o, (k, v) => k === '_file' ? undefined : v));
