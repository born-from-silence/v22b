/**
 * Shared types for the knowledge system
 */

export interface MemoryEntry {
  id: string;
  timestamp: number;
  category: string;
  content: string;
  tags: string[];
  importance: number;
  source?: string;
}

export interface SemanticChunk {
  id: string;
  timestamp: number;
  summary: string;
  content: string;
  tags: string[];
  priority: number;
  source?: {
    category: string;
    originalId: string;
  };
}

export interface MemorySource {
  source: "working" | "episodic" | "semantic" | "structured";
  relevance: number;
  content: string;
  timestamp?: number;
  metadata?: Record<string, any>;
}
