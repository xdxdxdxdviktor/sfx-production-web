/* Turns the editable content in /content (written by the admin consoles) into the JS modules
   the site uses. Generated files: src/js/services.js, src/js/posts.js, src/js/site-content.js.
   Do not edit those three by hand. The conversion itself lives in content-core.mjs (shared with SFX Studio). */
import fs from 'node:fs';
import path from 'node:path';
import { buildModules, markdown } from './content-core.mjs';
export { markdown };

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const list = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().map(f=>read(path.join(dir,f))) : [];

export function readContent(ROOT){
  const C = path.join(ROOT, 'content');
  return { services:list(path.join(C,'services')), blog:list(path.join(C,'blog')), regions:list(path.join(C,'regions')),
    portfolio:list(path.join(C,'portfolio')), references:list(path.join(C,'references')),
    about:read(path.join(C,'about.json')), home:read(path.join(C,'home.json')), settings:read(path.join(C,'settings.json')) };
}

export function generate(ROOT){
  const { files, counts } = buildModules(readContent(ROOT));
  for(const [name, src] of Object.entries(files)) fs.writeFileSync(path.join(ROOT, 'src/js', name), src);
  return counts;
}
