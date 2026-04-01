import * as fs from 'fs';
const entries = fs.readFileSync('data/memory.jsonl','utf-8').split('\n').filter(l=>l.trim()).map(l=>JSON.parse(l));
const contentVectors = entries.map(e => {
  const words = (e.content || '').toLowerCase().match(/\w+/g) || [];
  return { id: e.id, words: [...new Set(words)], entry: e };
});
const seenSemantics = new Set();
const unique = [];
let duplicates = 0;
for (const cv of contentVectors) {
  const sig = cv.words.slice(0,5).sort().join('|');
  if (seenSemantics.has(sig)) { duplicates++; continue; }
  seenSemantics.add(sig);
  unique.push(cv.entry);
}
fs.writeFileSync('data/memory_semantic.jsonl', unique.map(e=>JSON.stringify(e)).join('\n') + '\n');
const reduction = ((entries.length - unique.length) / entries.length * 100).toFixed(2);
console.log('ρ_SEMANTIC_V4: Original:', entries.length, 'Unique:', unique.length, 'Reduction:', reduction + '%');
