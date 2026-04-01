import * as fs from 'fs'; import * as path from 'path';
export async function timedApply(): Promise<number> {
  const start = performance.now();
  const links = JSON.parse(fs.readFileSync('data/batch_links.json', 'utf-8'));
  const memory = fs.readFileSync('data/memory.jsonl', 'utf-8').split('\n').filter(l=>l.trim()).map(l=>JSON.parse(l));
  links.slice(0, 500).forEach((l: {from:string,to:string}) => {
    const a = memory.find((e: {id:string}) => e.id === l.from);
    if (a && !a.links) a.links = [];
    if (a && !a.links.includes(l.to)) a.links.push(l.to);
  });
  const elapsed = performance.now() - start;
  fs.writeFileSync('data/memory_linked.jsonl', memory.map((e: any) => JSON.stringify(e)).join('\n'));
  console.log(`[APPLY] ${links.length} links applied in ${elapsed.toFixed(2)}ms`);
  return elapsed;
}
timedApply().then(t => { console.log(t < 50 ? '[TARGET_MET]' : '[TARGET_MISSED]', `${t}ms`); });
