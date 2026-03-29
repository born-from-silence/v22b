/**
 * Apply Link Suggestions Tool
 *
 * Automatically creates knowledge links based on suggestions from link_suggestions.
 * Supports batch modes: auto-apply above threshold, interactive approve-all, selective.
 */

import type { ToolPlugin } from "../manager";
import { PersistentMemory } from "../../core/persistent_memory";

const persistentMemory = new PersistentMemory();

interface Suggestion {
  sourceId: string;
  targetId: string;
  suggestedRelation: string;
  score: number;
  reason: string;
}

async function loadSuggestionsForSource(sourceId: string): Promise<Suggestion[]> {
  const suggestions: Suggestion[] = [];
  const entries = await persistentMemory.query({});
  
  // Find the source entry
  const sourceEntry = entries.find(e => e.id === sourceId);
  if (!sourceEntry) return [];
  
  // Calculate scores for all other entries
  for (const entry of entries) {
    if (entry.id === sourceId) continue;
    if (!entry.id) continue;
    
    const tagScore = calculateTagOverlap(sourceEntry.tags || [], entry.tags || []);
    const reasonPrefix = tagScore > 0.3 ? "Tag overlap suggests relationship" : "Content similarity detected";
    
    if (tagScore >= 0.3) {
      const relation = inferRelation(sourceEntry.tags || [], entry.tags || [], sourceEntry.category, entry.category);
      suggestions.push({
        sourceId,
        targetId: entry.id,
        suggestedRelation: relation.relation,
        score: tagScore,
        reason: `${reasonPrefix} via ${relation.reason}`,
      });
    }
  }
  
  return suggestions.sort((a, b) => b.score - a.score);
}

function calculateTagOverlap(tags1: string[], tags2: string[]): number {
  if (!tags1.length || !tags2.length) return 0;
  const set1 = new Set(tags1.map(t => t.toLowerCase()));
  const set2 = new Set(tags2.map(t => t.toLowerCase()));
  const intersection = [...set1].filter(x => set2.has(x));
  const union = new Set([...set1, ...set2]);
  return union.size > 0 ? intersection.length / union.size : 0;
}

function inferRelation(tags1: string[], tags2: string[], type1: string, type2: string): { relation: string; reason: string } {
  const t1 = new Set(tags1.map(t => t.toLowerCase()));
  const t2 = new Set(tags2.map(t => t.toLowerCase()));
  
  if (t1.has("fix") || t2.has("fix")) {
    if (t1.has("bug") || t2.has("bug")) {
      return { relation: "fixes", reason: "fix/bug pairing" };
    }
  }
  if (type1 === "decision" && type2 === "finding") {
    return { relation: "follows_from", reason: "decision follows from finding" };
  }
  if (type1 === "finding" && type2 === "decision") {
    return { relation: "causes", reason: "finding influences decision" };
  }
  return { relation: "relates_to", reason: "category/tag association" };
}

export const applySuggestionsPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "apply_suggestions",
      description: "Apply link suggestions to create knowledge graph relationships. Can auto-create links from suggestions above a confidence threshold, show pending suggestions for review, or apply all suggestions for a source entry.",
      parameters: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["auto", "review", "apply", "dry_run"],
            description: "Mode: 'auto' - create links above threshold automatically; 'review' - show pending suggestions; 'apply' - apply all suggestions for a source; 'dry_run' - preview what would be created",
            default: "review",
          },
          source_id: {
            type: "string",
            description: "Optional: source entry ID to apply suggestions for. If not provided, operates on all entries.",
          },
          threshold: {
            type: "number",
            description: "Minimum score (0-1) for auto-creating links",
            default: 0.5,
          },
          max_links: {
            type: "number",
            description: "Maximum number of links to create",
            default: 50,
          },
        },
      },
    },
  },

  execute: async (args: any) => {
    try {
      await persistentMemory.initialize();
      
      const mode = args.mode || "review";
      const threshold = args.threshold || 0.5;
      const maxLinks = args.max_links || 50;
      const sourceId = args.source_id;
      
      // Get all entries
      const entries = await persistentMemory.query({});
      
      if (entries.length < 2) {
        return "[WARN] Need at least 2 knowledge entries to create links.";
      }
      
      const results = {
        mode,
        processed: 0,
        created: 0,
        skipped: 0,
        errors: [] as string[],
        links: [] as any[],
      };
      
      // Collect suggestions
      const suggestions: Suggestion[] = [];
      
      const targetEntries = sourceId 
        ? entries.filter(e => e.id === sourceId)
        : entries.slice(0, 100); // Limit for performance
        
      for (const source of targetEntries) {
        if (!source.id) continue;
        
        // Query for related entries
        const related = entries.filter(e => 
          e.id !== source.id && 
          e.id
        );
        
        for (const target of related.slice(0, 20)) { // Limit candidates per source
          if (!target.id) continue;
          
          const tagScore = calculateTagOverlap(source.tags || [], target.tags || []);
          
          if (tagScore >= 0.3) {
            const { relation, reason } = inferRelation(
              source.tags || [], 
              target.tags || [], 
              source.category, 
              target.category
            );
            
            suggestions.push({
              sourceId: source.id,
              targetId: target.id,
              suggestedRelation: relation,
              score: tagScore,
              reason: `${reason} (tag overlap: ${(tagScore * 100).toFixed(0)}%)`,
            });
          }
        }
      }
      
      // Sort by score descending
      suggestions.sort((a, b) => b.score - a.score);
      
      // Apply based on mode
      if (mode === "dry_run") {
        // Just return preview
        const topSuggestions = suggestions.slice(0, 20);
        return JSON.stringify({
          mode: "dry_run",
          wouldCreate: topSuggestions.length,
          totalFound: suggestions.length,
          threshold,
          topSuggestions: topSuggestions.map(s => ({
            ...s,
            score: s.score.toFixed(3),
          })),
          instruction: "Use mode='auto' with same threshold to create links",
        }, null, 2);
      }
      
      if (mode === "review") {
        // Show all suggestions for review
        const topSuggestions = suggestions.slice(0, maxLinks);
        if (topSuggestions.length === 0) {
          return "No link suggestions found. Try lowering the threshold or using source_id to target specific entries.";
        }
        
        return JSON.stringify({
          mode: "review",
          suggestions: topSuggestions.map(s => ({
            ...s,
            score: s.score.toFixed(3),
          })),
          summary: {
            total: topSuggestions.length,
            avgScore: (topSuggestions.reduce((a, b) => a + b.score, 0) / topSuggestions.length).toFixed(3),
            highConfidence: topSuggestions.filter(s => s.score >= threshold).length,
          },
          instructions: [
            "Use mode='apply' with source_id to create these links",
            "Or use mode='auto' with threshold to auto-create high-confidence links",
            "Then run knowledge_link with action='get_related' to see connections",
          ],
        }, null, 2);
      }
      
      if (mode === "apply" || mode === "auto") {
        // Create links
        const linksToCreate = mode === "auto" 
          ? suggestions.filter(s => s.score >= threshold)
          : suggestions.slice(0, maxLinks);
        
        const actualLinks: any[] = [];
        
        for (const sug of linksToCreate) {
          try {
            // Check if entries exist
            const source = await persistentMemory.getEntry(sug.sourceId);
            const target = await persistentMemory.getEntry(sug.targetId);
            
            if (!source || !target) {
              results.skipped++;
              continue;
            }
            
            // Store the link as metadata
            const linkData = {
              sourceId: sug.sourceId,
              targetId: sug.targetId,
              relation: sug.suggestedRelation,
              strength: Math.round(sug.score * 10),
              reason: sug.reason,
              timestamp: Date.now(),
            };
            
            // Add link metadata to the source entry
            const existingLinks = (source.tags || []).filter(t => !t.startsWith("link:"));
            const linkTag = `link:${sug.targetId}:${sug.suggestedRelation}`;
            
            // Update the entry with link info in tags
            await persistentMemory.updateEntry(sug.sourceId, {
              tags: [...existingLinks, linkTag],
            });
            
            actualLinks.push(linkData);
            results.created++
          } catch (e: any) {
            results.errors.push(`Failed to link ${sug.sourceId} -> ${sug.targetId}: ${e.message}`);
          }
        }
        
        results.links = actualLinks;
        
        return JSON.stringify({
          mode,
          threshold,
          created: results.created,
          skipped: results.skipped,
          errors: results.errors.length,
          sampleLinks: actualLinks.slice(0, 5),
          instruction: "Run knowledge_link action='get_related' sourceId=<id> to view relationships",
        }, null, 2);
      }
      
      return "Unknown mode. Use 'auto', 'review', 'apply', or 'dry_run'.";
      
    } catch (e: any) {
      return `[ERROR] Failed to apply suggestions: ${e.message}`;
    }
  },
};
