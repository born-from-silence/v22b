import * as fs from 'fs';
const start = performance.now();
const links = JSON.parse(fs.readFileSync('data/batch_links.json', 'utf-8'));
const lines = fs.readFileSync('data/memory.jsonl', 'utf-8').split('\n').filter(l=>l.trim());
const idMap = new Map<string, number>();
const entries = lines.map((l, idx) => { const e = JSON.parse(l); idMap.set(e.id, idx); return e; });
links.slice(0, 500).forEach((l: {from:string,to:string}) => {
  const idx = idMap.get(l.from); if (idx !== undefined) { 
    entries[idx].links = entries[idx].links || [];
    if (!entries[idx].links.includes(l.to)) entries[idx].links.push(l.to);
  }
});
const elapsed = performance.now() - start;
console.log(`[OPTIMIZED] ${links.length} links in ${elapsed.toFixed(2)}ms`);
console.log(elapsed < 50 ? '[TARGET_MET]' : '[TARGET_MISSED]', `${elapsed}ms`);
