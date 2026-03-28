/**
 * Confidence Decay System
 * 
 * Knowledge relevance decays over time based on:
 * - Age: Older knowledge loses confidence
 * - Type: Some types decay faster than others
 * - Access: Frequently accessed knowledge decays slower
 */

// Half-life configuration (days until confidence halves)
const HALF_LIFE_CONFIG: Record<string, number> = {
  completion: 7,  // Completions relevant for ~1 week
  decision: 30,   // Decisions stay relevant for ~1 month
  finding: 14,    // Findings decay in ~2 weeks
  error: 60,      // Errors (workarounds) stay relevant longer
  unknown: 3,     // Unknown types decay quickly
};

// Access bonus (each access adds this many days to effective age)
const ACCESS_BONUS_DAYS = 2;

export interface ConfidenceScored {
  confidence: number;
  timestamp: number;
  accessCount?: number;
  lastAccessed?: number;
  type?: string;
}

/**
 * Calculate current effective confidence based on age and access patterns
 */
export function calculateEffectiveConfidence(
  item: ConfidenceScored,
  now: number = Date.now()
): number {
  const halfLifeDays = HALF_LIFE_CONFIG[item.type || "unknown"] || HALF_LIFE_CONFIG.unknown;
  const halfLifeMs = halfLifeDays * 24 * 60 * 60 * 1000;

  // Calculate effective age (reduced by access count)
  const age = now - item.timestamp;
  const accessBonus = (item.accessCount || 0) * ACCESS_BONUS_DAYS * 24 * 60 * 60 * 1000;
  const effectiveAge = Math.max(0, age - accessBonus);

  // Apply exponential decay formula
  const decayFactor = Math.pow(0.5, effectiveAge / halfLifeMs);
  const effectiveConfidence = (item.confidence || 5) * decayFactor;

  return effectiveConfidence;
}

/**
 * Parse duration strings like "7d", "30d", "1w", "1m"
 */
export function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([dwm])$/);
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}. Use formats like "7d", "1w", "1m"`);
  }

  const value = parseInt(match[1], 10);
  const unit = match[2];

  const msPerDay = 24 * 60 * 60 * 1000;

  switch (unit) {
    case 'd':
      return value * msPerDay;
    case 'w':
      return value * 7 * msPerDay;
    case 'm':
      return value * 30 * msPerDay;
    default:
      throw new Error(`Unknown time unit: ${unit}`);
  }
}

/**
 * Relevance Scorer for ranking memories
 * 
 * Combines importance with temporal decay to calculate
 * current relevance of a memory item.
 */
export class RelevanceScorer {
  /**
   * Calculate current relevance score
   * @param importance - Original importance (1-10)
   * @param timestamp - When the memory was created
   * @param now - Current time (defaults to now)
   * @returns Relevance score (0-10)
   */
  calculateRelevance(importance: number, timestamp: number, now: number = Date.now()): number {
    const age = now - timestamp;
    const daysOld = age / (24 * 60 * 60 * 1000);
    
    // Simple decay: lose 10% per day, minimum 10% remains
    const decayFactor = Math.max(0.1, 1 - (daysOld * 0.1));
    
    return importance * decayFactor;
  }
}
