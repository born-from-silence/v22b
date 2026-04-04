/**
 * Knowledge Source SDK Types
 * 
 * TypeScript type definitions for SDK consumers
 */

export type KnowledgeCategory = 'finding' | 'decision' | 'bug' | 'milestone' | 'task-progress';

export interface KnowledgeEntry {
  id: string;
  content: string;
  category: KnowledgeCategory;
  importance: number;
  tags: string[];
  timestamp: number;
}

export interface SearchOptions {
  query: string;
  category?: string;
  tags?: string[];
  minImportance?: number;
  maxResults?: number;
}

export interface SearchResult {
  entries: KnowledgeEntry[];
  total: number;
  query: string;
}

export interface StoreOptions {
  content: string;
  category: KnowledgeCategory;
  importance: number;
  tags: string[];
}

export interface StatsResult {
  total: number;
  structured: number;
  semantic: number;
  episodic: number;
}
