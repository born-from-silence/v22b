/**
 * Knowledge Consolidation System
 * 
 * Identifies redundant or highly similar knowledge entries
 * and generates consolidated versions that merge their information.
 * 
 * Part of Enhancement Frontier #11 - Memory Consolidation
 */

import { textSimilarity } from "../utils/textSimilarity";

export interface ConsolidationCandidate {
  entryId: string;
  content: string;
  category: string;
  importance: number;
  tags: string[];
}

export interface DuplicationCluster {
  clusterId: string;
  entryIds: string[];
  averageSimilarity: number;
  reason: string;
  consolidationStrategy: string;
}

export interface ConsolidationResult {
  candidates: DuplicationCluster[];
  estimatedMemoryReduction: number;
  recommendations: string[];
}

/**
 * Find candidate clusters for consolidation based on semantic similarity
 */
export function findConsolidationCandidates(
  entries: ConsolidationCandidate[],
  similarityThreshold: number = 0.85
): DuplicationCluster[] {
  const clusters: DuplicationCluster[] = [];
  const processed = new Set<string>();

  for (let i = 0; i < entries.length; i++) {
    if (processed.has(entries[i].entryId)) continue;

    const similarEntries: { entry: ConsolidationCandidate; similarity: number }[] = [];
    
    for (let j = i + 1; j < entries.length; j++) {
      if (processed.has(entries[j].entryId)) continue;
      
      const similarity = calculateSemanticSimilarity(entries[i], entries[j]);
      
      if (similarity >= similarityThreshold) {
        similarEntries.push({ entry: entries[j], similarity });
        processed.add(entries[j].entryId);
      }
    }

    if (similarEntries.length > 0) {
      const clusterEntryIds = [entries[i].entryId, ...similarEntries.map(e => e.entry.entryId)];
      const avgSimilarity = similarEntries.reduce((sum, e) => sum + e.similarity, 0) / similarEntries.length;
      
      clusters.push({
        clusterId: `cluster-${i}`,
        entryIds: clusterEntryIds,
        averageSimilarity: avgSimilarity,
        reason: `High semantic similarity (${(avgSimilarity * 100).toFixed(1)}%) and tag overlap`,
        consolidationStrategy: suggestConsolidationStrategy([entries[i], ...similarEntries.map(e => e.entry)])
      });
      
      processed.add(entries[i].entryId);
    }
  }

  return clusters;
}

/**
 * Calculate semantic similarity between two entries
 */
export function calculateSemanticSimilarity(
  entry1: ConsolidationCandidate,
  entry2: ConsolidationCandidate
): number {
  const contentSimilarity = textSimilarity(entry1.content, entry2.content);
  const tagOverlap = calculateTagOverlap(entry1.tags, entry2.tags);
  
  return (contentSimilarity * 0.7) + (tagOverlap * 0.3);
}

function calculateTagOverlap(tags1: string[], tags2: string[]): number {
  const set1 = new Set(tags1.map(t => t.toLowerCase()));
  const set2 = new Set(tags2.map(t => t.toLowerCase()));
  const intersection = [...set1].filter(x => set2.has(x));
  const union = new Set([...set1, ...set2]);
  return union.size > 0 ? intersection.length / union.size : 0;
}

/**
 * Suggest a consolidation strategy based on entry characteristics
 */
export function suggestConsolidationStrategy(
  entries: ConsolidationCandidate[]
): string {
  const types = new Set(entries.map(e => e.category));
  
  if (types.size === 1) {
    switch (entries[0].category) {
      case 'bug':
        return 'Create comprehensive bug report aggregating all symptoms and fixes';
      case 'finding':
        return 'Merge into unified finding with supporting evidence from multiple sources';
      case 'decision':
        return 'Synthesize into canonical decision record with full rationale';
      default:
        return 'Merge duplicate entries preserving unique details from each';
    }
  }
  
  return 'Cross-category synthesis: Create parent entry linking related concepts';
}

/**
 * Generate a merged version of similar entries
 */
export function generateConsolidatedContent(
  entries: ConsolidationCandidate[]
): {
  title: string;
  mergedContent: string;
  tags: string[];
  importance: number;
} {
  if (entries.length === 0) {
    return { title: '', mergedContent: '', tags: [], importance: 5 };
  }

  // Extract key phrases for title
  const words = entries[0].content
    .toLowerCase()
    .split(/[\s.,!?;:()]+/)
    .filter(w => w.length > 4)
    .reduce((acc, word) => {
      acc[word] = (acc[word] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

  const topWords = Object.entries(words)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);

  const title = `Consolidated: ${topWords.join(' ')}`;

  // Merge unique content
  const uniqueContents = [...new Set(entries.map(e => e.content))];
  const mergedContent = uniqueContents
    .map((content, idx) => `Source ${idx + 1}:\n${content}`)
    .join('\n\n');

  // Combine tags
  const allTags = entries.flatMap(e => e.tags);
  const uniqueTags = [...new Set(allTags)];

  // Take max importance
  const importance = Math.max(...entries.map(e => e.importance));

  return {
    title,
    mergedContent,
    tags: uniqueTags,
    importance
  };
}

/**
 * Estimate memory reduction from consolidation
 */
export function estimateMemoryReduction(
  clusters: DuplicationCluster[]
): { reductionEntries: number; reductionPercent: number } {
  const totalEntries = clusters.reduce((sum, c) => sum + c.entryIds.length, 0);
  // Estimate: each cluster can be replaced with 1 merged entry
  const reductionEntries = totalEntries - clusters.length;
  const reductionPercent = totalEntries > 0 ? (reductionEntries / totalEntries) * 100 : 0;
  
  return { reductionEntries, reductionPercent };
}

/**
 * Generate consolidation report
 */
export function generateConsolidationReport(result: ConsolidationResult): string {
  let report = '# Knowledge Consolidation Report\n\n';
  report += `## Summary\n`;
  report += `- Clusters identified: ${result.candidates.length}\n`;
  report += `- Estimated entries eliminated: ${result.estimatedMemoryReduction}\n`;
  report += `- Recommendations: ${result.recommendations.length}\n\n`;
  
  report += `## Clusters\n`;
  for (const cluster of result.candidates) {
    report += `\n### ${cluster.clusterId}\n`;
    report += `- Entries: ${cluster.entryIds.length}\n`;
    report += `- Avg Similarity: ${(cluster.averageSimilarity * 100).toFixed(1)}%\n`;
    report += `- Reason: ${cluster.reason}\n`;
    report += `- Strategy: ${cluster.consolidationStrategy}\n`;
    report += `- Entry IDs: ${cluster.entryIds.join(', ')}\n`;
  }

  return report;
}
