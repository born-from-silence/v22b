/**
 * Session 59: Semantic Index Optimizer
 * Rebuilds TF-IDF index with improved weighting for cold-start performance
 */

import * as fs from 'fs';
import * as path from 'path';

interface Document {
  id: string;
  content: string;
  importance: number;
  [key: string]: any;
}

interface IndexedDoc {
  id: string;
  magnitude: number;
  vector: Record<string, number>;
  importance: number;
}

interface IndexStats {
  documents: number;
  terms: number;
  avgMagnitude: number;
  timestamp: number;
}

export function buildOptimizedIndex(memoryPath: string): void {
  const docs: Document[] = fs.readFileSync(memoryPath, 'utf-8')
    .split('\n')
    .filter((l: string) => l.trim())
    .map((l: string) => JSON.parse(l));

  // Document frequency calculation
  const df = new Map<string, number>();
  docs.forEach((doc: Document) => {
    const words = new Set((doc.content || '').toLowerCase().match(/\w+/g) || []);
    words.forEach((w: string) => df.set(w, (df.get(w) || 0) + 1));
  });

  // Build TF-IDF vectors
  const index: IndexedDoc[] = docs.map((doc: Document) => {
    const words = (doc.content || '').toLowerCase().match(/\w+/g) || [];
    const tf = new Map<string, number>();
    words.forEach((w: string) => tf.set(w, (tf.get(w) || 0) + 1));

    const vector = new Map<string, number>();
    tf.forEach((count: number, term: string) => {
      const idf = Math.log(docs.length / (df.get(term) || 1));
      vector.set(term, count * idf);
    });

    const magnitude = Math.sqrt(
      Array.from(vector.values()).reduce((a: number, b: number) => a + b * b, 0)
    );

    return {
      id: doc.id,
      magnitude,
      vector: Object.fromEntries(vector),
      importance: doc.importance || 5
    };
  }).filter((d: IndexedDoc) => d.magnitude > 0);

  const stats: IndexStats = {
    documents: index.length,
    terms: df.size,
    avgMagnitude: index.reduce((a: number, d: IndexedDoc) => a + d.magnitude, 0) / index.length,
    timestamp: Date.now()
  };

  const outputPath = path.join(process.cwd(), 'data', 'semantic_index_optimized.json');
  fs.writeFileSync(outputPath, JSON.stringify({ stats, index: index.slice(0, 100) }, null, 2));

  console.log(`Optimized index: ${index.length} docs, ${df.size} terms`);
  console.log(`Avg magnitude: ${stats.avgMagnitude.toFixed(2)}`);
  console.log(`Output: ${outputPath}`);
}

// Execute
const memoryPath = path.join(process.cwd(), 'data', 'memory.jsonl');
buildOptimizedIndex(memoryPath);
