import * as fs from 'fs'; import * as path from 'path';
interface Entry { id: string; tags: string[]; content: string; importance: number; }
interface Link { from: string; to: string; type: string; strength: number; }
export function batchLinkByTags(): Link[] {
  const entries: Entry[] = fs.readFileSync(path.join(process.cwd(),'data/memory.jsonl'),'utf-8').split('\n').filter(l=>l.trim()).map(l=>JSON.parse(l));
  const links: Link[] = []; const tagIndex = new Map<string, string[]>();
  entries.forEach(e => { e.tags?.forEach(t => { if(!tagIndex.has(t)) tagIndex.set(t,[]); tagIndex.get(t)!.push(e.id); }); });
  tagIndex.forEach((ids, tag) => { if(ids.length > 1 && ids.length < 50) { for(let i=0;i<ids.length;i++) { for(let j=i+1;j<ids.length;j++) { const strength = Math.min(10, Math.floor(10/ids.length)); if(!links.find(l=>l.from===ids[i]&&l.to===ids[j])) { links.push({from:ids[i],to:ids[j],type:'relates_to',strength}); } } } } });
  console.log(`[LINK_BATCH] Created ${links.length} relationships from ${tagIndex.size} tags`); return links;
}
const links = batchLinkByTags();
fs.writeFileSync(path.join(process.cwd(),'data/batch_links.json'), JSON.stringify(links.slice(0,1000),null,2));
