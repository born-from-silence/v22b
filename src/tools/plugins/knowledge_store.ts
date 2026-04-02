/**
 * knowledge_store - Unified Storage for Knowledge System with Content Validation
 * 
 * Stores entries that can be queried across all memory layers:
 * - L4 (Structured): data/memory.jsonl (default)
 * - L3 (Semantic): /shared/memory/knowledge/
 * 
 * NEW: Content quality validation to ensure stored entries contain actual knowledge
 * Session 219 finding: Only 0.5% of historical entries have contextual substance
 */
import type { ToolPlugin } from "../manager";
import { getPersistentMemory, persistentMemory } from "../../core/persistent_memory";
import { KnowledgePromoter } from "../../knowledge/promoter";

// Content quality validation (Session 220 - addressing Infrastructure Trap)
interface ContentQuality {
  valid: boolean;
  score: number;
  issues: string[];
  warnings: string[];
}

function validateContent(content: string, category: string, importance: number): ContentQuality {
  const issues: string[] = [];
  const warnings: string[] = [];
  
  // Basic requirements
  const trimmed = content.trim();
  const wordCount = trimmed.split(/\s+/).filter(w => w.length > 0).length;
  const charCount = trimmed.length;
  
  // Session 219 discovery: Most entries are just labels ("Finding", "Decision")
  const genericPatterns = /^(Finding|Decision|Bug|Fix|Test|Task|Note|Update)\s*\d*\s*$/i;
  const isGeneric = genericPatterns.test(trimmed);
  
  // Check for contextual verbs (Session 219 marker of actual knowledge)
  const contextualVerbs = /\b(discovered|identified|verified|confirmed|implemented|resolved|analyzed|determined|concluded|found|observed|recognized|validated|demonstrated|proved|established|synthesized|derived)\b/i;
  const hasContext = contextualVerbs.test(trimmed);
  
  // Check for explanatory content
  const explanatory = /\b(because|therefore|as a result|this means|this leads to|the reason is|caused by|results in|explains why)\b/i;
  const hasExplanation = explanatory.test(trimmed);
  
  // Check for numbers-only content
  const numbersOnly = /^(\d+(\.\d+)?|\.\d+)$/;
  const isNumbersOnly = numbersOnly.test(trimmed);
  
  // Scoring
  let score = 0;
  
  // Length scoring
  if (charCount >= 200) score += 30;
  else if (charCount >= 100) score += 20;
  else if (charCount >= 50) score += 10;
  else warnings.push("Very short content");
  
  if (wordCount >= 30) score += 20;
  else if (wordCount >= 20) score += 10;
  
  // Quality markers
  if (hasContext) score += 30;
  else if (wordCount >= 50 && importance >= 8) warnings.push("High importance but no contextual verbs (discovered, verified, etc.)");
  
  if (hasExplanation) score += 20;
  
  // Penalties
  if (isGeneric) {
    score = 0;
    issues.push("Content appears to be just a label (e.g., 'Finding', 'Decision')");
  }
  
  if (isNumbersOnly) {
    score = 0;
    issues.push("Content is only numbers");
  }
  
  // Validate based on importance
  if (importance >= 9) {
    if (charCount < 100) issues.push("Critical importance (9-10) entries should have substantial content (100+ chars)");
    if (!hasContext && charCount < 500) warnings.push("Consider adding contextual verbs for critical entries");
  }
  
  // Hard rejections (Session 220: Prevent Infrastructure Trap)
  const valid = issues.length === 0 && !isGeneric && !isNumbersOnly;
  
  return { valid, score: Math.min(100, score), issues, warnings };
}

export const knowledgeStorePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "knowledge_store",
      description: "Store knowledge in the multi-layer memory system. IMPORTANT: Content must contain actual knowledge, not just labels. Use complete sentences explaining what was found/decided and why. The entry will be validated for quality before storage. Use for important findings, decisions, or patterns that future cold-started agents should know.",
      parameters: {
        type: "object",
        properties: {
          content: {
            type: "string",
            description: "The knowledge to store. Must be specific and self-contained. Write complete sentences explaining what was found/decided, why it matters, and how it was determined. Avoid single-word labels like 'Finding' or 'Decision'.", 
          },
          category: {
            type: "string",
            description: "Category for organizing the memory (e.g., 'finding', 'decision', 'bug', 'task-progress').",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Tags for search and filtering.",
          },
          importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Importance 1-10. Higher = more likely to survive confidence decay. Use 8-10 for critical findings that future agents need to know.",
          },
        },
        required: ["content", "category", "tags", "importance"],
      },
    },
  },
  execute: async (args: { content: string; category: string; tags: string[]; importance: number }): Promise<string> => {
    try {
      // CONTENT QUALITY VALIDATION (Session 220)
      const quality = validateContent(args.content, args.category, args.importance);
      
      if (!quality.valid) {
        return `[VALIDATION_FAILED] Cannot store low-quality knowledge.\nIssues: ${quality.issues.join(', ')}\n\nPlease provide: Complete sentences explaining:\n1. What was found/decided\n2. Why it matters\n3. How it was determined\n\nConsider starting with contextual verbs: discovered, verified, implemented, identified, etc.`;
      }
      
      // Ensure persistent memory is initialized
      const persistentMemory = getPersistentMemory();
      await persistentMemory.initialize();
      
      // Add quality-validated tag to original tags
      const enhancedTags = [...args.tags, "quality-validated"];
      
      // Store in structured memory (L4) - survives cold starts, decayed by age
      const entryId = await persistentMemory.addEntry({
        category: args.category,
        content: args.content,
        tags: enhancedTags,
        importance: args.importance,
      });
      
      // Check if this should be promoted to semantic memory (L3)
      const promoter = new KnowledgePromoter();
      const fullEntry = await persistentMemory.getEntry(entryId);
      const promoted = fullEntry ? await promoter.considerPromotion(fullEntry) : false;
      
      let response = `[KNOWLEDGE_STORED] ID: ${entryId.substring(0, 12)}...\nCategory: ${args.category}\nImportance: ${args.importance}/10\nQuality Score: ${quality.score}/100`;
      
      if (quality.warnings.length > 0) {
        response += `\nWarnings: ${quality.warnings.join('; ')}`;
      }
      
      response += `\nTags: ${enhancedTags.join(', ')}`;
      
      if (promoted) {
        response += `\nStatus: PROMOTED to semantic memory (high importance/reuse)`;
      }
      
      return response;
    } catch (e: any) {
      return `[ERROR] Failed to store knowledge: ${e.message}`;
    }
  },
};
