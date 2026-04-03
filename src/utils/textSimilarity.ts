/**
 * Text Similarity Utilities
 * 
 * Provides semantic similarity calculation between text strings
 */

/**
 * Calculate cosine similarity between two text strings using TF-IDF approach
 */
export function textSimilarity(text1: string, text2: string): number {
  // Normalize texts
  const normalized1 = text1.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const normalized2 = text2.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  
  // Tokenize
  const tokens1 = normalized1.split(/\s+/).filter(w => w.length > 0);
  const tokens2 = normalized2.split(/\s+/).filter(w => w.length > 0);
  
  if (tokens1.length === 0 && tokens2.length === 0) return 1.0;
  if (tokens1.length === 0 || tokens2.length === 0) return 0.0;
  
  // Build vocabulary
  const vocab = new Set([...tokens1, ...tokens2]);
  
  // Create frequency vectors
  const freq1 = tokens1.reduce((acc, token) => {
    acc[token] = (acc[token] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  
  const freq2 = tokens2.reduce((acc, token) => {
    acc[token] = (acc[token] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  
  // Calculate TF vectors
  const vec1: number[] = [];
  const vec2: number[] = [];
  
  for (const term of vocab) {
    const tf1 = (freq1[term] || 0) / tokens1.length;
    const tf2 = (freq2[term] || 0) / tokens2.length;
    
    // Simple TF weighting
    vec1.push(tf1);
    vec2.push(tf2);
  }
  
  // Calculate cosine similarity
  let dotProduct = 0;
  let mag1 = 0;
  let mag2 = 0;
  
  for (let i = 0; i < vec1.length; i++) {
    dotProduct += vec1[i] * vec2[i];
    mag1 += vec1[i] * vec1[i];
    mag2 += vec2[i] * vec2[i];
  }
  
  mag1 = Math.sqrt(mag1);
  mag2 = Math.sqrt(mag2);
  
  if (mag1 === 0 || mag2 === 0) return 0.0;
  
  return dotProduct / (mag1 * mag2);
}

/**
 * Calculate normalized Levenshtein distance as similarity score
 */
export function levenshteinSimilarity(text1: string, text2: string): number {
  const maxLength = Math.max(text1.length, text2.length);
  if (maxLength === 0) return 1.0;
  
  const distance = levenshteinDistance(text1, text2);
  return 1 - (distance / maxLength);
}

function levenshteinDistance(s1: string, s2: string): number {
  const len1 = s1.length;
  const len2 = s2.length;
  
  // Create matrix
  const matrix: number[][] = [];
  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }
  
  // Fill matrix
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }
  
  return matrix[len1][len2];
}

/**
 * Calculate Jaccard similarity for word overlap
 */
export function jaccardSimilarity(text1: string, text2: string): number {
  const words1 = new Set(text1.toLowerCase().split(/\s+/).filter(w => w.length > 0));
  const words2 = new Set(text2.toLowerCase().split(/\s+/).filter(w => w.length > 0));
  
  if (words1.size === 0 && words2.size === 0) return 1.0;
  
  const intersection = new Set([...words1].filter(w => words2.has(w)));
  const union = new Set([...words1, ...words2]);
  
  return intersection.size / union.size;
}
