import * as fs from 'fs';
const lines = fs.readFileSync('data/memory.jsonl','utf-8').split('\n').filter(l => l.trim());
const entries = lines.map(l => JSON.parse(l));
const CRITICAL = /knowledge_store|Session \d+ complete|milestone|error|fail|TARGET_MET/i;
const CRITICAL_IDS = new Set(entries.filter(e => CRITICAL.test(e.content)).map(e => e.id));
const seen = new Set();
const kept = [];
for (const e of entries) {
  if (CRITICAL_IDS.has(e.id)) { kept.push(e); continue; }
  const words = (e.content || '').toLowerCase().match(/\w+/g) || [];
  const sig = words.slice(0, 3).sort().join('|') + '|' + (e.category || '');
  if (seen.has(sig)) continue;
  seen.add(sig);
  kept.push({ ...e, content: e.content.substring(0, 100) });
}
fs.writeFileSync('data/memory_hybrid.jsonl', kept.map(e => JSON.stringify(e)).join('\n') + '\n');
const reduction = ((entries.length - kept.length) / entries.length * 100);
const red = reduction.toFixed(2);
console.log('HYBRID_V5:', entries.length, '->', kept.length, '=', red + '%');
console.log(reduction >= 70 ? 'TARGET_70: MET' : 'TARGET_70: MISSED');
