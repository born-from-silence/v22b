/**
 * Knowledge Quality Gate
 * Enforces minimum content standards for knowledge entries
 */

export interface QualityCriteria {
  minLength: number;
  maxLength: number;
  minContextualWords: number;
  prohibitedPatterns: RegExp[];
}

export interface QualityResult {
  valid: boolean;
  score: number; // 0-100
  violations: string[];
  warnings: string[];
}

const DEFAULT_CRITERIA: QualityCriteria = {
  minLength: 100,
  maxLength: 10000,
  minContextualWords: 3,
  prohibitedPatterns: [
    /^\s*(finding|decision|bug|fix|task|note)\s*$/i, // Single-word labels
    /^\s*\d+\s*$/, // Just numbers
    /^\s*(test|update|complete|done)\s*$/i, // Generic status words
  ],
};

const CONTEXTUAL_WORDS = [
  'because', 'therefore', 'however', 'although', 'result', 'caused',
  'discovered', 'identified', 'implemented', 'verified', 'confirmed',
  'analyzed', 'determined', 'observed', 'concluded', 'recommend',
  'should', 'must', 'requires', 'necessary', 'important',
];

/**
 * Validates knowledge content against quality criteria
 */
export function validateQuality(
  content: string,
  criteria: QualityCriteria = DEFAULT_CRITERIA
): QualityResult {
  const violations: string[] = [];
  const warnings: string[] = [];
  let score = 100;

  // Length check
  if (content.length < criteria.minLength) {
    violations.push(`Content too short: ${content.length} chars (min: ${criteria.minLength})`);
    score -= 40;
  }

  if (content.length > criteria.maxLength) {
    violations.push(`Content too long: ${content.length} chars (max: ${criteria.maxLength})`);
    score -= 10;
  }

  // Prohibited patterns
  for (const pattern of criteria.prohibitedPatterns) {
    if (pattern.test(content)) {
      violations.push(`Prohibited pattern detected: "${content.slice(0, 50)}"`);
      score -= 30;
      break;
    }
  }

  // Contextual word analysis
  const contentLower = content.toLowerCase();
  const contextualCount = CONTEXTUAL_WORDS.filter(w => 
    contentLower.includes(w)
  ).length;

  if (contextualCount < criteria.minContextualWords) {
    warnings.push(`Low contextual density: ${contextualCount} contextual words found`);
    score -= 15;
  }

  // Check for specific information
  if (!/[\d\%]/.test(content)) {
    warnings.push('No specific data (numbers, percentages, dates) found');
    score -= 5;
  }

  // Bonus for good structure
  if (content.includes(':') || content.includes('-') || content.includes('\n')) {
    score += 5;
  }

  return {
    valid: violations.length === 0,
    score: Math.max(0, Math.min(100, score)),
    violations,
    warnings,
  };
}

/**
 * Alias for backward compatibility
 */
export const validateKnowledgeQuality = validateQuality;
