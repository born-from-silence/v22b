import * as fs from 'fs';
const NOISE = [/╭─/g, /[╰├┤│┼┬┴┌┐└┘═║╔╗╚╝]/g, /^\.\.\./, /^Session \d+ verified/i, /ceremonial/i, /gesture/i];
const CRITICAL = [/error:/gi, /fail(ed|ure)?/gi, /Test Files \d+ passed/i, /commit [a-f0-9]{7}/i, /merge|staging|conflict/i];
let orig = fs.readFileSync('logs/execution_1775015440.log', 'utf8').split('\n');
let seen = new Set(), crit = 0, kept = [];
for (let line of orig) {
  if (NOISE.some(p => p.test(line))) continue;
  let hash = line.replace(/\d+/g, '#').replace(/\s+/g, ' ').substring(0, 80);
  if (seen.has(hash)) { if (!CRITICAL.some(p => p.test(line))) continue; }
  seen.add(hash);
  if (CRITICAL.some(p => p.test(line))) crit++;
  kept.push(line);
}
fs.writeFileSync('logs/execution_1775015440.rho.v3', kept.join('\n'));
const red = ((orig.length - kept.length) / orig.length * 100).toFixed(2);
console.log('ρ_V3:' + red + '%_CRITICAL:' + crit);
