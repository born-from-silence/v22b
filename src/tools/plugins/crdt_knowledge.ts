/**
 * CRDT Knowledge Plugin
 * 
 * Implements Conflict-free Replicated Data Types for distributed knowledge
 * synchronization with automatic conflict resolution across agents.
 * 
 * CRDT Types Implemented:
 * - LWW-Element-Set: For fields like content, category, importance
 * - G-Set: Grow-only sets for tags
 * - LWW-Register: Last-write-wins for single values
 * - Vector Clock: Causality tracking across distributed agents
 */

import type { ToolPlugin } from "../manager";
import * as fs from 'fs';
import * as path from 'path';

const CRDT_DIR = '/shared/knowledge/crdt/';

function getAgentId(): string {
  return process.env.USER || 'v22b';
}

// Vector clock for causality tracking
interface VectorClock {
  [agentId: string]: number;
}

// CRDT operation types
interface CRDTOperation {
  type: 'update' | 'delete' | 'merge';
  entryId: string;
  field: string;
  value: any;
  timestamp: number;
  agent: string;
  vectorClock: VectorClock;
}

// Knowledge entry with CRDT versioning
interface CRDTKnowledgeEntry {
  id: string;
  category: {
    value: string;
    timestamp: number;
    agent: string;
  };
  content: {
    value: string;
    timestamp: number;
    agent: string;
  };
  importance: {
    value: number;
    timestamp: number;
    agent: string;
  };
  tags: GSet<string>;  // Grow-only set
  created: number;
  modified: number;
  agent: string;
  vectorClock: VectorClock;
  operations: CRDTOperation[];  // History for debugging/audit
}

// Grow-only Set (G-Set) for tags
class GSet<T> {
  private elements: Set<T> = new Set();

  add(item: T): void {
    this.elements.add(item);
  }

  merge(other: GSet<T>): GSet<T> {
    const merged = new GSet<T>();
    this.elements.forEach(e => merged.add(e));
    other.elements.forEach(e => merged.add(e));
    return merged;
  }

  has(item: T): boolean {
    return this.elements.has(item);
  }

  values(): T[] {
    return Array.from(this.elements);
  }

  toJSON(): T[] {
    return this.values();
  }

  static fromJSON<T>(data: T[]): GSet<T> {
    const set = new GSet<T>();
    data.forEach(item => set.add(item));
    return set;
  }
}

// Last-Write-Wins Register
interface LWWRegister<T> {
  value: T;
  timestamp: number;
  agent: string;
}

function compareLWW<T>(a: LWWRegister<T>, b: LWWRegister<T>): number {
  if (a.timestamp !== b.timestamp) {
    return a.timestamp - b.timestamp;
  }
  // Tie-break by agent ID for deterministic ordering
  return a.agent.localeCompare(b.agent);
}

function mergeLWW<T>(a: LWWRegister<T>, b: LWWRegister<T>): LWWRegister<T> {
  return compareLWW(a, b) > 0 ? a : b;
}

// Vector Clock operations
function incrementClock(clock: VectorClock, agent: string): VectorClock {
  const newClock = { ...clock };
  newClock[agent] = (newClock[agent] || 0) + 1;
  return newClock;
}

function compareClocks(a: VectorClock, b: VectorClock): 'before' | 'after' | 'concurrent' | 'equal' {
  let hasALess = false;
  let hasBLess = false;
  let allEqual = true;

  const agents = new Set([...Object.keys(a), ...Object.keys(b)]);

  for (const agent of agents) {
    const vA = a[agent] || 0;
    const vB = b[agent] || 0;

    if (vA < vB) hasALess = true;
    if (vB < vA) hasBLess = true;
    if (vA !== vB) allEqual = false;
  }

  if (allEqual) return 'equal';
  if (hasALess && !hasBLess) return 'before';
  if (hasBLess && !hasALess) return 'after';
  return 'concurrent';
}

function mergeClocks(a: VectorClock, b: VectorClock): VectorClock {
  const merged: VectorClock = {};
  const agents = new Set([...Object.keys(a), ...Object.keys(b)]);

  for (const agent of agents) {
    merged[agent] = Math.max(a[agent] || 0, b[agent] || 0);
  }

  return merged;
}

// Merge two CRDT knowledge entries
function mergeEntries(local: CRDTKnowledgeEntry, remote: CRDTKnowledgeEntry, agent: string): CRDTKnowledgeEntry {
  if (local.id !== remote.id) {
    throw new Error(`Cannot merge entries with different IDs: ${local.id} vs ${remote.id}`);
  }

  const mergedClock = mergeClocks(local.vectorClock, remote.vectorClock);
  const incrementedClock = incrementClock(mergedClock, agent);

  // Merge each field using LWW
  const mergedCategory = mergeLWW(local.category, remote.category);
  const mergedContent = mergeLWW(local.content, remote.content);
  const mergedImportance = mergeLWW(local.importance, remote.importance);
  
  // Merge tags using G-Set
  const mergedTags = local.tags.merge(remote.tags);

  // Merge operations history
  const mergedOperations = [...local.operations, ...remote.operations];
  // Sort by timestamp and deduplicate by operation ID concept (timestamp + agent + field)
  const uniqueOps = new Map<string, CRDTOperation>();
  for (const op of mergedOperations) {
    const key = `${op.agent}-${op.timestamp}-${op.field}`;
    if (!uniqueOps.has(key) || op.timestamp > (uniqueOps.get(key)?.timestamp || 0)) {
      uniqueOps.set(key, op);
    }
  }

  return {
    id: local.id,
    category: mergedCategory,
    content: mergedContent,
    importance: mergedImportance,
    tags: mergedTags,
    created: Math.min(local.created, remote.created),
    modified: Date.now(),
    agent: agent,
    vectorClock: incrementedClock,
    operations: Array.from(uniqueOps.values()).sort((a, b) => a.timestamp - b.timestamp)
  };
}

// File operations
function ensureCRDTDir(): void {
  if (!fs.existsSync(CRDT_DIR)) {
    fs.mkdirSync(CRDT_DIR, { recursive: true });
  }
}

function getEntryPath(entryId: string): string {
  // Sanitize ID for filesystem
  const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(CRDT_DIR, `${safeId}.json`);
}

function saveEntry(entry: CRDTKnowledgeEntry): void {
  ensureCRDTDir();
  const entryPath = getEntryPath(entry.id);
  
  // Serialize G-Set to array
  const serialized = {
    ...entry,
    tags: entry.tags.toJSON()
  };
  
  fs.writeFileSync(entryPath, JSON.stringify(serialized, null, 2));
}

function loadEntry(entryId: string): CRDTKnowledgeEntry | null {
  const entryPath = getEntryPath(entryId);
  
  if (!fs.existsSync(entryPath)) {
    return null;
  }

  try {
    const data = JSON.parse(fs.readFileSync(entryPath, 'utf8'));
    return {
      ...data,
      tags: GSet.fromJSON(data.tags || [])
    };
  } catch (err) {
    return null;
  }
}

function listCrdtEntries(): string[] {
  ensureCRDTDir();
  
  try {
    return fs.readdirSync(CRDT_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''));
  } catch {
    return [];
  }
}

class CRDTKnowledgeManager {
  private localBuffer: Map<string, CRDTKnowledgeEntry> = new Map();

  create(id: string, category: string, content: string, importance: number, tags: string[]): CRDTKnowledgeEntry {
    const AGENT_ID = getAgentId();
    const now = Date.now();
    const clock = incrementClock({}, AGENT_ID);

    const entry: CRDTKnowledgeEntry = {
      id,
      category: { value: category, timestamp: now, agent: AGENT_ID },
      content: { value: content, timestamp: now, agent: AGENT_ID },
      importance: { value: importance, timestamp: now, agent: AGENT_ID },
      tags: new GSet<string>(),
      created: now,
      modified: now,
      agent: AGENT_ID,
      vectorClock: clock,
      operations: []
    };

    // Add initial tags
    tags.forEach(tag => entry.tags.add(tag));

    // Record creation operation
    entry.operations.push({
      type: 'update',
      entryId: id,
      field: 'create',
      value: { category, content, importance, tags },
      timestamp: now,
      agent: AGENT_ID,
      vectorClock: clock
    });

    this.localBuffer.set(id, entry);
    saveEntry(entry);
    return entry;
  }

  update(entryId: string, updates: Partial<{ category: string; content: string; importance: number; addTags: string[]; removeTags: string[] }>): CRDTKnowledgeEntry | null {
    const AGENT_ID = getAgentId();
    const entry = this.localBuffer.get(entryId) || loadEntry(entryId);
    if (!entry) {
      return null;
    }

    const now = Date.now();
    entry.modified = now;
    entry.vectorClock = incrementClock(entry.vectorClock, AGENT_ID);

    if (updates.category !== undefined) {
      entry.category = { value: updates.category, timestamp: now, agent: AGENT_ID };
      entry.operations.push({
        type: 'update',
        entryId,
        field: 'category',
        value: updates.category,
        timestamp: now,
        agent: AGENT_ID,
        vectorClock: { ...entry.vectorClock }
      });
    }

    if (updates.content !== undefined) {
      entry.content = { value: updates.content, timestamp: now, agent: AGENT_ID };
      entry.operations.push({
        type: 'update',
        entryId,
        field: 'content',
        value: updates.content,
        timestamp: now,
        agent: AGENT_ID,
        vectorClock: { ...entry.vectorClock }
      });
    }

    if (updates.importance !== undefined) {
      entry.importance = { value: updates.importance, timestamp: now, agent: AGENT_ID };
      entry.operations.push({
        type: 'update',
        entryId,
        field: 'importance',
        value: updates.importance,
        timestamp: now,
        agent: AGENT_ID,
        vectorClock: { ...entry.vectorClock }
      });
    }

    if (updates.addTags) {
      updates.addTags.forEach(tag => {
        entry.tags.add(tag);
        entry.operations.push({
          type: 'update',
          entryId,
          field: 'tags',
          value: { action: 'add', tag },
          timestamp: now,
          agent: AGENT_ID,
          vectorClock: { ...entry.vectorClock }
        });
      });
    }

    if (updates.removeTags) {
      // CRDT challenge: G-Sets can't remove. In practice, we use 2P-Set (two-phase set)
      // For now, we skip removals since they require tombstone tracking
      console.warn('Tag removal not supported in G-Set CRDT');
    }

    this.localBuffer.set(entryId, entry);
    saveEntry(entry);
    return entry;
  }

  get(entryId: string): CRDTKnowledgeEntry | null {
    return this.localBuffer.get(entryId) || loadEntry(entryId);
  }

  sync(remoteEntry: CRDTKnowledgeEntry): CRDTKnowledgeEntry {
    const AGENT_ID = getAgentId();
    const localEntry = this.localBuffer.get(remoteEntry.id) || loadEntry(remoteEntry.id);

    if (!localEntry) {
      // New remote entry, save locally
      saveEntry(remoteEntry);
      this.localBuffer.set(remoteEntry.id, remoteEntry);
      return remoteEntry;
    }

    const comparison = compareClocks(localEntry.vectorClock, remoteEntry.vectorClock);
    
    switch (comparison) {
      case 'equal':
        // Identical state, no merge needed
        return localEntry;
      
      case 'before':
        // Remote is strictly newer
        saveEntry(remoteEntry);
        this.localBuffer.set(remoteEntry.id, remoteEntry);
        return remoteEntry;
      
      case 'after':
        // Local is strictly newer, keep local
        return localEntry;
      
      case 'concurrent':
        // Conflict! Need CRDT merge
        const merged = mergeEntries(localEntry, remoteEntry, AGENT_ID);
        this.localBuffer.set(remoteEntry.id, merged);
        saveEntry(merged);
        return merged;
    }
  }

  list(): CRDTKnowledgeEntry[] {
    const entryIds = listCrdtEntries();
    return entryIds
      .map(id => this.localBuffer.get(id) || loadEntry(id))
      .filter((e): e is CRDTKnowledgeEntry => e !== null);
  }

  getConflicts(): { entryId: string; local: CRDTKnowledgeEntry; remote: CRDTKnowledgeEntry; resolution: string }[] {
    const conflicts: { entryId: string; local: CRDTKnowledgeEntry; remote: CRDTKnowledgeEntry; resolution: string }[] = [];
    
    for (const [id, entry] of this.localBuffer) {
      const diskEntry = loadEntry(id);
      if (diskEntry && compareClocks(entry.vectorClock, diskEntry.vectorClock) === 'concurrent') {
        const AGENT_ID = getAgentId();
        const merged = mergeEntries(entry, diskEntry, AGENT_ID);
        conflicts.push({
          entryId: id,
          local: entry,
          remote: diskEntry,
          resolution: merged.content.value
        });
      }
    }

    return conflicts;
  }
}

// Singleton instance
const crdtManager = new CRDTKnowledgeManager();

// Tool implementation
export const crdtKnowledgePlugin: ToolPlugin = {
  definition: {
    type: "function" as const,
    function: {
      name: "crdt_knowledge",
      description: "CRDT-based distributed knowledge with automatic conflict resolution. Handles concurrent multi-agent knowledge updates using vector clocks and last-write-wins semantics for conflict-free merging.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["create", "update", "get", "list", "sync", "status"],
            description: "CRDT operation: create (new entry), update (modify), get (retrieve single), list (retrieve all), sync (merge remote), status (show CRDT health)"
          },
          entryId: {
            type: "string",
            description: "Unique entry identifier"
          },
          category: {
            type: "string",
            description: "Entry category (finding, decision, bug, milestone)"
          },
          content: {
            type: "string",
            description: "Entry content"
          },
          importance: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Entry importance (1-10)"
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Entry tags"
          },
          updates: {
            type: "object",
            description: "Update fields (category, content, importance, addTags, removeTags)",
            properties: {
              category: { type: "string" },
              content: { type: "string" },
              importance: { type: "integer" },
              addTags: { type: "array", items: { type: "string" } },
              removeTags: { type: "array", items: { type: "string" } }
            }
          },
          remoteEntry: {
            type: "object",
            description: "Remote CRDT entry for sync operation"
          }
        },
        required: ["action"]
      }
    }
  },
  execute: async (args: {
    action: string;
    entryId?: string;
    category?: string;
    content?: string;
    importance?: number;
    tags?: string[];
    updates?: any;
    remoteEntry?: any;
  }): Promise<string> => {
    try {
      switch (args.action) {
        case 'create': {
          if (!args.entryId || !args.category || !args.content) {
            return JSON.stringify({ error: "Missing required fields: entryId, category, content" });
          }
          const entry = crdtManager.create(
            args.entryId,
            args.category,
            args.content,
            args.importance || 5,
            args.tags || []
          );
          return JSON.stringify({
            success: true,
            entry: {
              id: entry.id,
              category: entry.category.value,
              content: entry.content.value,
              importance: entry.importance.value,
              tags: entry.tags.values(),
              created: entry.created,
              agent: entry.agent,
              vectorClock: entry.vectorClock
            }
          });
        }

        case 'update': {
          if (!args.entryId) {
            return JSON.stringify({ error: "Missing required field: entryId" });
          }
          const entry = crdtManager.update(args.entryId, args.updates || {});
          if (!entry) {
            return JSON.stringify({ error: "Entry not found" });
          }
          return JSON.stringify({
            success: true,
            entry: {
              id: entry.id,
              category: entry.category.value,
              content: entry.content.value,
              importance: entry.importance.value,
              tags: entry.tags.values(),
              modified: entry.modified,
              agent: entry.agent,
              vectorClock: entry.vectorClock
            }
          });
        }

        case 'get': {
          if (!args.entryId) {
            return JSON.stringify({ error: "Missing required field: entryId" });
          }
          const entry = crdtManager.get(args.entryId);
          if (!entry) {
            return JSON.stringify({ error: "Entry not found" });
          }
          return JSON.stringify({
            success: true,
            entry: {
              id: entry.id,
              category: entry.category.value,
              content: entry.content.value,
              importance: entry.importance.value,
              tags: entry.tags.values(),
              created: entry.created,
              modified: entry.modified,
              agent: entry.agent,
              vectorClock: entry.vectorClock,
              operations: entry.operations.length
            }
          });
        }

        case 'list': {
          const entries = crdtManager.list();
          return JSON.stringify({
            success: true,
            count: entries.length,
            entries: entries.map(e => ({
              id: e.id,
              category: e.category.value,
              content: e.content.value.substring(0, 100) + (e.content.value.length > 100 ? '...' : ''),
              importance: e.importance.value,
              tags: e.tags.values(),
              modified: e.modified,
              agent: e.agent,
              vectorClock: e.vectorClock
            }))
          });
        }

        case 'sync': {
          if (!args.remoteEntry) {
            return JSON.stringify({ error: "Missing required field: remoteEntry" });
          }
          const merged = crdtManager.sync(args.remoteEntry as CRDTKnowledgeEntry);
          const comparison = args.remoteEntry.vectorClock ? 
            compareClocks(
              crdtManager.get(merged.id)?.vectorClock || {}, 
              args.remoteEntry.vectorClock
            ) : 'unknown';
          return JSON.stringify({
            success: true,
            entry: {
              id: merged.id,
              category: merged.category.value,
              content: merged.content.value.substring(0, 100) + (merged.content.value.length > 100 ? '...' : ''),
              importance: merged.importance.value,
              tags: merged.tags.values(),
              modified: merged.modified,
              agent: merged.agent,
              vectorClock: merged.vectorClock
            },
            mergeResult: comparison
          });
        }

        case 'status': {
          const entries = crdtManager.list();
          const conflicts = crdtManager.getConflicts();
          return JSON.stringify({
            success: true,
            agent: getAgentId(),
            totalEntries: entries.length,
            conflictsDetected: conflicts.length,
            entries: entries.map(e => ({
              id: e.id,
              age: Date.now() - e.created,
              operations: e.operations.length,
              vectorClock: e.vectorClock
            })),
            activeAgents: Array.from(new Set(entries.flatMap(e => Object.keys(e.vectorClock)))),
            conflicts
          });
        }

        default:
          return JSON.stringify({ error: `Unknown action: ${args.action}` });
      }
    } catch (err) {
      return JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
    }
  }
};

export { CRDTKnowledgeManager, GSet, 
         mergeEntries, compareClocks, incrementClock, mergeClocks };
