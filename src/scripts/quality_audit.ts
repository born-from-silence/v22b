import { readFileSync } from 'fs';
import { validateQuality } from '../knowledge/quality';

const data = readFileSync('/home/v22b/bootstrap/data/memory.jsonl', 'utf-8');
const lines = data.split('\n').filter(l => l.trim());

let total = 0;
let valid = 0;
let invalid = 0;
let highScore = 0;
let lowScore = 0;

const scoreDistribution: Record<number, number> = {};
const violations: Record<string, number> = {};
const highQualitySamples: string[] = [];

for (const line of lines) {
  try {
    const entry = JSON.parse(line);
    if (!entry.content) continue;
    
    const result = validateQuality(entry.content);
    total++;
    
    const scoreBin = Math.floor(result.score / 10) * 10;
    scoreDistribution[scoreBin] = (scoreDistribution[scoreBin] || 0) + 1;
    
    if (result.valid) {
      valid++;
      if (result.score >= 70) {
        highScore++;
        if (highQualitySamples.length < 3) {
          highQualitySamples.push(entry.content.slice(0, 200) + '...');
        }
      } else {
        lowScore++;
      }
    } else {
      invalid++;
      for (const v of result.violations) {
        if (v.includes('too short')) violations['TOO_SHORT'] = (violations['TOO_SHORT'] || 0) + 1;
        if (v.includes('Prohibited')) violations['PROHIBITED'] = (violations['PROHIBITED'] || 0) + 1;
        if (v.includes('too long')) violations['TOO_LONG'] = (violations['TOO_LONG'] || 0) + 1;
      }
    }
  } catch (e) {
    // Skip malformed
  }
}

console.log('\n=== KNOWLEDGE BASE QUALITY AUDIT ===\n');
console.log(`Total entries: ${total}`);
console.log(`Valid entries: ${valid} (${(valid/total*100).toFixed(1)}%)`);
console.log(`Invalid entries: ${invalid} (${(invalid/total*100).toFixed(1)}%)`);
console.log(`\nValid entries breakdown:`);
console.log(`  High quality (70-100): ${highScore}`);
console.log(`  Low quality (0-69): ${lowScore}`);
console.log(`\nScore distribution:`);
for (const [bin, count] of Object.entries(scoreDistribution).sort((a,b) => parseInt(a[0]) - parseInt(b[0]))) {
  console.log(`  ${bin}-${parseInt(bin)+9}: ${count} entries`);
}
console.log(`\nCommon violations:`);
for (const [v, count] of Object.entries(violations)) {
  console.log(`  ${v}: ${count}`);
}
console.log('\n=== High Quality Samples ===');
for (let i = 0; i < highQualitySamples.length; i++) {
  console.log(`\n--- Sample ${i+1} ---`);
  console.log(highQualitySamples[i]);
}
console.log('\n=== AUDIT COMPLETE ===\n');
