/**
 * Knowledge Usage Analytics (Enhancement Frontier #13)
 * 
 * Tracks actual access patterns to enable data-driven knowledge management
 */

import { config } from "../utils/config";

interface AccessEvent {
  entryId: string;
  timestamp: number;
  sessionId: number;
  query: string;
  context?: string;
  resultRank?: number;
  followedLinks?: boolean;
}

interface EntryUsageStats {
  entryId: string;
  totalAccesses: number;
  firstAccess: number;
  lastAccess: number;
  uniqueQueries: Set<string>;
  accessBySession: Map<number, number>;
  avgResultRank: number;
  linkFollowRate: number;
}

export class UsageAnalytics {
  private events: AccessEvent[] = [];
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
  }

  // Track when knowledge is accessed
  async trackAccess(
    entryId: string,
    query: string,
    sessionId: number,
    metadata?: {
      context?: string;
      resultRank?: number;
      followedLinks?: boolean;
    }
  ): Promise<void> {
    const event: AccessEvent = {
      entryId,
      timestamp: Date.now(),
      sessionId,
      query,
      ...metadata,
    };

    this.events.push(event);
  }

  // Get complete usage stats for an entry
  getEntryStats(entryId: string): EntryUsageStats | null {
    const entryEvents = this.events.filter(e => e.entryId === entryId);
    if (entryEvents.length === 0) return null;

    const uniqueQueries = new Set(entryEvents.map(e => e.query));
    const accessBySession = new Map<number, number>();
    
    for (const e of entryEvents) {
      accessBySession.set(e.sessionId, (accessBySession.get(e.sessionId) || 0) + 1);
    }

    const ranks = entryEvents.filter(e => e.resultRank !== undefined).map(e => e.resultRank!);
    const linkEvents = entryEvents.filter(e => e.followedLinks !== undefined);

    return {
      entryId,
      totalAccesses: entryEvents.length,
      firstAccess: entryEvents[0].timestamp,
      lastAccess: entryEvents[entryEvents.length - 1].timestamp,
      uniqueQueries,
      accessBySession,
      avgResultRank: ranks.length > 0 ? ranks.reduce((a, b) => a + b, 0) / ranks.length : -1,
      linkFollowRate: linkEvents.length > 0 
        ? linkEvents.filter(e => e.followedLinks).length / linkEvents.length 
        : 0,
    };
  }

  // Identify "hot" entries (frequently accessed)
  getHotEntries(threshold = 10): { 
    entryId: string; 
    accessCount: number;
    uniqueSessions: number;
    recency: number;
  }[] {
    const stats = new Map<string, { 
      count: number; 
      sessions: Set<number>; 
      lastAccess: number 
    }>();

    for (const e of this.events) {
      const s = stats.get(e.entryId) || { count: 0, sessions: new Set(), lastAccess: 0 };
      s.count++;
      s.sessions.add(e.sessionId);
      s.lastAccess = Math.max(s.lastAccess, e.timestamp);
      stats.set(e.entryId, s);
    }

    const now = Date.now();
    return Array.from(stats.entries())
      .filter(([_, s]) => s.count >= threshold)
      .map(([entryId, s]) => ({
        entryId,
        accessCount: s.count,
        uniqueSessions: s.sessions.size,
        recency: Math.floor((now - s.lastAccess) / (1000 * 60 * 60 * 24)),
      }))
      .sort((a, b) => b.accessCount - a.accessCount);
  }

  // Query pattern analysis - what terms lead to successful retrieval
  analyzeQueryPatterns(): {
    term: string;
    frequency: number;
    uniqueEntriesRetrieved: number;
    avgResultCount: number;
  }[] {
    const termStats = new Map<string, { 
      count: number; 
      entries: Set<string>; 
      totalResults: number 
    }>();

    for (const e of this.events) {
      const terms = e.query.toLowerCase().split(/\s+/);
      for (const term of terms) {
        if (term.length < 3) continue;
        const s = termStats.get(term) || { count: 0, entries: new Set(), totalResults: 0 };
        s.count++;
        s.entries.add(e.entryId);
        termStats.set(term, s);
      }
    }

    return Array.from(termStats.entries())
      .map(([term, s]) => ({
        term,
        frequency: s.count,
        uniqueEntriesRetrieved: s.entries.size,
        avgResultCount: s.count / s.entries.size,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 50);
  }

  // Generate complete heat map
  generateHeatMap(): {
    hotEntries: string[];
    warmEntries: string[];
    coldEntries: string[];
    totalTracked: number;
    coverage: number;
  } {
    const trackedEntries = new Set(this.events.map(e => e.entryId));
    const hotSet = new Set(this.getHotEntries(10).map(e => e.entryId));
    const warmSet = new Set(this.getHotEntries(3).filter(e => !hotSet.has(e.entryId)).map(e => e.entryId));
    const cold = Array.from(trackedEntries).filter(id => !hotSet.has(id) && !warmSet.has(id));

    return {
      hotEntries: Array.from(hotSet),
      warmEntries: Array.from(warmSet),
      coldEntries: cold,
      totalTracked: trackedEntries.size,
      coverage: 0,
    };
  }

  // Lifecycle analysis - from creation to decay
  analyzeLifecycle(): {
    entryId: string;
    created: number;
    firstAccess: number | null;
    lastAccess: number | null;
    totalAccesses: number;
    lifecycle: "cold" | "unseen" | "lapse" | "active"; 
  }[] {
    const result: any[] = [];
    const now = Date.now();

    for (const entryId of this.getAllTrackedEntryIds()) {
      const stats = this.getEntryStats(entryId);
      if (!stats) continue;

      const created = 0;
      const daysSinceAccess = stats.lastAccess 
        ? (now - stats.lastAccess) / (1000 * 60 * 60 * 24)
        : Infinity;

      let lifecycle: "cold" | "unseen" | "lapse" | "active" = "unseen";
      if (stats.totalAccesses === 0) lifecycle = "unseen";
      else if (daysSinceAccess > 30) lifecycle = "cold";
      else if (daysSinceAccess > 7) lifecycle = "lapse";
      else lifecycle = "active";

      result.push({
        entryId,
        created,
        firstAccess: stats.firstAccess,
        lastAccess: stats.lastAccess,
        totalAccesses: stats.totalAccesses,
        lifecycle,
      });
    }

    return result;
  }

  private getAllTrackedEntryIds(): Set<string> {
    return new Set(this.events.map(e => e.entryId));
  }
}

// Singleton instance
export const usageAnalytics = new UsageAnalytics();
