/**
 * Knowledge Quality Remediation System
 * Enhancement Frontier #7b: Address legacy low-quality entries
 * 
 * Problem: 6,006 entries (99.2%) are under 100 chars, mostly generic labels
 * Solution: Analyze, categorize, and determine remediation approach
 */

import { validateQuality } from "./quality";

export interface EntryAnalysis {
  id: string;
  content: string;
  length: number;
  qualityScore: number;
  violations: string[];
  category: "salvageable" | "trivialDeletable" | "needsReview";
  remediation?: string;
}

export interface CleanupAnalysis {
  totalScanned: number;
  salvageable: EntryAnalysis[];
  trivialDeletable: EntryAnalysis[];
  needsReview: EntryAnalysis[];
  patterns: Record<string, number>;
  recommendations: string[];
}

// Patterns that indicate trivial content without needing quality validation
const TRIVIAL_PATTERNS = [
  /^\s*(finding|decision|bug|fix|task|note|analysis|update|completion|milestone)\s*$/i,
  /^\s*(finding|decision|bug|fix|task|note|analysis|update|completion|milestone):\s*$/i,
  /^\s*\d+\s*$/,
  /^\s*(test|status|complete|done|pending|incomplete)\s*$/i,
];

// Markers of salvageable content
const SALVAGEABLE_MARKERS = [
  'discovered', 'implemented', 'analyzed', 'verified', 'created',
  'found', 'observed', 'concluded', 'identified', 'determined',
  'requires', 'result', 'because', 'caused', 'explained'
];

/**
 * Analyze a batch of entries for quality and remediation potential
 */
export function analyzeEntries(rawEntries: Array<{ id: string; content: string }>): CleanupAnalysis {
  const analysis: CleanupAnalysis = {
    totalScanned: 0,
    salvageable: [],
    trivialDeletable: [],
    needsReview: [],
    patterns: {},
    recommendations: []
  };

  for (const entry of rawEntries) {
    analysis.totalScanned++;
    const content = entry.content.trim();
    const length = content.length;
    
    // Run quality validation for score
    const quality = validateQuality(content);
    
    // Determine category based on content heuristics, not just quality score
    let category: EntryAnalysis["category"] = "needsReview";
    
    // Salvageable: long enough with contextual markers
    if (length >= 100 && hasSalvageableMarkers(content)) {
      category = "salvageable";
    }
    // Trivial deletable: single generic words, very short, or obvious placeholders
    else if (isTrivial(content, length)) {
      category = "trivialDeletable";
    }
    // Everything else needs human review
    else {
      category = "needsReview";
    }
    
    const entryAnalysis: EntryAnalysis = {
      id: entry.id,
      content: content,
      length: length,
      qualityScore: quality.score,
      violations: quality.violations,
      category,
      remediation: generateRemediation(content, category, quality)
    };
    
    analysis[category].push(entryAnalysis);
    
    // Track patterns
    const pattern = extractPattern(content, length);
    analysis.patterns[pattern] = (analysis.patterns[pattern] || 0) + 1;
  }
  
  analysis.recommendations = generateRecommendations(analysis);
  
  return analysis;
}

function isTrivial(content: string, length: number): boolean {
  // Very short is trivial
  if (length < 20) return true;
  
  // Single word generic
  for (const pattern of TRIVIAL_PATTERNS) {
    if (pattern.test(content)) return true;
  }
  
  // Check for no meaningful words (just whitespace or symbols)
  if (!/[a-z]{3,}/i.test(content)) return true;
  
  return false;
}

function hasSalvageableMarkers(content: string): boolean {
  const lower = content.toLowerCase();
  return SALVAGEABLE_MARKERS.some(marker => lower.includes(marker));
}

function extractPattern(content: string, length: number): string {
  const lower = content.toLowerCase().trim();
  
  // Single word patterns
  if (TRIVIAL_PATTERNS.some(p => p.test(content))) {
    return "single_word_generic";
  }
  
  // Very short
  if (length < 20) {
    return "extremely_short";
  }
  
  // Short but might have context
  if (length < 50) {
    return "short_possible_context";
  }
  
  // Check for salvageable markers
  if (hasSalvageableMarkers(content)) {
    return "has_action_verb";
  }
  
  // Medium length, no clear markers
  if (length < 100) {
    return "medium_no_markers";
  }
  
  return "other";
}

function generateRemediation(content: string, category: string, quality: { valid: boolean; score: number; violations: string[]; warnings?: string[] }): string {
  if (category === "salvageable") return "PRESERVE - High quality content";
  
  if (category === "trivialDeletable") {
    if (content.length < 20) {
      return "DELETE - Too short to contain meaningful information";
    }
    if (TRIVIAL_PATTERNS.some(p => p.test(content))) {
      return "DELETE - Generic label with no context";
    }
    return "DELETE - No meaningful content detected";
  }
  
  // needsReview
  if (quality.violations.includes("too_short")) {
    return "REVIEW - Short content; may have partial context worth expanding";
  }
  
  if (quality.warnings && quality.warnings.length > 0) {
    return "REVIEW - " + quality.warnings.slice(0, 2).join("; ");
  }
  
  return "REVIEW - Quality check: " + (quality.valid ? "passed but low confidence" : "failed");
}

function generateRecommendations(analysis: CleanupAnalysis): string[] {
  const recs: string[] = [];
  
  const trivialCount = analysis.trivialDeletable.length;
  if (trivialCount > 0) {
    recs.push(`Auto-delete ${trivialCount} trivial entries (single generic words, <20 chars)`);
  }
  
  const salvageCount = analysis.salvageable.length;
  if (salvageCount > 0) {
    recs.push(`Preserve ${salvageCount} high-quality entries (100+ chars with contextual markers)`);
  }
  
  const reviewCount = analysis.needsReview.length;
  if (reviewCount > 0) {
    recs.push(`Manual review bucket: ${reviewCount} entries (20-100 chars, may contain partial context)`);
  }
  
  // Pattern-based recommendations
  const patterns = analysis.patterns;
  if (patterns["single_word_generic"] && patterns["single_word_generic"] > 100) {
    recs.push(`Consider batch delete for ${patterns["single_word_generic"]} single-word generic entries`);
  }
  
  if (patterns["extremely_short"] && patterns["extremely_short"] > 50) {
    recs.push(`Review ${patterns["extremely_short"]} extremely short entries (<20 chars)`);
  }
  
  return recs;
}

/**
 * Generate cleanup plan with phased approach
 */
export interface CleanupPlan {
  phase1: { action: string; count: number; risk: string }[];
  phase2: { action: string; count: number; risk: string }[];
  phase3: { action: string; count: number; risk: string }[];
}

export function generateCleanupPlan(analysis: CleanupAnalysis): CleanupPlan {
  const phase1: { action: string; count: number; risk: string }[] = [];
  const phase2: { action: string; count: number; risk: string }[] = [];
  const phase3: { action: string; count: number; risk: string }[] = [];
  
  const extremelyShort = analysis.patterns["extremely_short"] || 0;
  if (extremelyShort > 0) {
    phase1.push({ 
      action: "Delete extremely short entries (<20 chars)", 
      count: extremelyShort,
      risk: "Very low - no meaningful content"
    });
  }
  
  const singleWord = analysis.patterns["single_word_generic"] || 0;
  if (singleWord > 0) {
    phase1.push({ 
      action: "Delete single-word generic labels", 
      count: singleWord,
      risk: "Low - confirmed placeholders"
    });
  }
  
  // Short possible context in phase 2
  const shortContext = analysis.patterns["short_possible_context"] || 0;
  if (shortContext > 0) {
    phase2.push({ 
      action: "Review 20-50 char entries for salvageable context", 
      count: shortContext,
      risk: "Medium - may have partial value"
    });
  }
  
  // Needs review bucket (everything else)
  const needsReviewCount = analysis.needsReview.length;
  if (needsReviewCount > 0) {
    phase2.push({ 
      action: "Review remaining entries (50-100 chars)", 
      count: needsReviewCount,
      risk: "Medium - context-dependent value"
    });
  }
  
  if (analysis.salvageable.length > 0) {
    phase3.push({ 
      action: "Preserve salvaged entries", 
      count: analysis.salvageable.length,
      risk: "Very low - high quality entries"
    });
  }
  
  return { phase1, phase2, phase3 };
}
