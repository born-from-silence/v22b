/**
 * Confidence Decay Module
 * 
 * Implements exponential decay for memory relevance over time.
 * Memories lose importance unless reinforced (accessed/stored again).
 * 
 * Formula: current_relevance = original_relevance * (decay_rate ^ time_since_creation)
 * where time_since_creation is in decay_units (e.g., hours)
 * 
 * Default: 50% decay every 24 hours (half-life of 1 day)
 */

export interface DecayConfig {
  halfLifeHours: number;      // Time for relevance to decay by 50%
  minRelevance: number;       // Floor value (memories never go below this)
  reinforcementBoost: number; // Relevance increase on access
}

export const DEFAULT_DECAY_CONFIG: DecayConfig = {
  halfLifeHours: 24,          // 50% decay per day
  minRelevance: 0.5,          // Never drop below 0.5% of original
  reinforcementBoost: 0.1,      // 10% boost on access
};

export class RelevanceScorer {
  private config: DecayConfig;

  constructor(config: Partial<DecayConfig> = {}) {
    this.config = { ...DEFAULT_DECAY_CONFIG, ...config };
  }

  /**
   * Calculate current relevance given original score and timestamp
   */
  calculateRelevance(
    originalRelevance: number,
    timestamp: number,
    accessCount: number = 0
  ): number {
    const now = Date.now();
    const ageHours = (now - timestamp) / (1000 * 60 * 60);
    const decayRate = Math.pow(0.5, 1 / this.config.halfLifeHours);
    
    // Apply exponential decay
    let currentRelevance = originalRelevance * Math.pow(decayRate, ageHours);
    
    // Apply reinforcement from accesses
    currentRelevance *= (1 + accessCount * this.config.reinforcementBoost);
    
    // Apply floor
    currentRelevance = Math.max(currentRelevance, this.config.minRelevance);
    
    // Cap at original relevance
    currentRelevance = Math.min(currentRelevance, originalRelevance * 2);
    
    return currentRelevance;
  }

  /**
   * Calculate decay factor for a given age
   */
  getDecayFactor(ageHours: number): number {
    const decayRate = Math.pow(0.5, 1 / this.config.halfLifeHours);
    return Math.pow(decayRate, ageHours);
  }

  /**
   * Estimate how much relevance remains after N hours
   */
  estimateRemainingRelevancePercent(hours: number): number {
    return this.getDecayFactor(hours) * 100;
  }
}

/**
 * Pre-computed decay table for common time periods
 */
export const DECAY_TABLE = {
  hour: 97.0,      // 97% after 1 hour
  day: 50.0,       // 50% after 1 day
  week: 6.25,      // 6.25% after 1 week
  month: 0.4,      // 0.4% after 1 month (with default 24h half-life)
};
