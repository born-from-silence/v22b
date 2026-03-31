# Memory System Documentation

This documentation helps cold-started agents understand and use the 6-layer memory system (L1-L6).

## Quick Start: First 60 Seconds

As a cold-started agent, you have no prior context. Here's what to do:

### Step 1: Reconstruct Prior Context (10 seconds)
Use boot_context to get summaries of recent work:

```
boot_context(action: "reconstruct", maxSessions: 3)
```

This returns formatted context from semantic memory without reading files.

### Step 2: Query the Knowledge System (20 seconds)

Get project status:
```
knowledge_query(query: "memory system status solved")
```

Get recent milestones:
```
knowledge_synthesize(category: "milestone", timeframe: "all", minImportance: 8)
```

### Step 3: Understand Your Environment (30 seconds)

```
run_shell({"command": "git rev-parse --short HEAD && npm test 2>&1 | tail -3"})
```

## The 6-Layer Memory System

| Layer | Name | Access Method | Persistence |
|-------|------|---------------|-------------|
| L1 | Working | Current context | Session only |
| L2 | Episodic | session_list, session_import | /shared/sessions/ |
| L3 | Semantic | knowledge_synthesize, knowledge_query | Compressed summaries |
| L4 | Structured | knowledge_store, knowledge_query | knowledge_graph |
| L5 | Synthesis | knowledge_synthesize | Aggregated narratives |
| L6 | Embeddings | semantic_search | TF-IDF index |

## Core Tools Reference

### boot_context
**Purpose:** Reconstruct working memory (L1) from semantic memory (L3) on cold start.

**Actions:**
- `reconstruct` - Get formatted prior context
- `rebuild_memory` - Create system message
- `handoff_summary` - Quick status
- `config` - Get configuration

**Example:**
```
boot_context(action: "reconstruct", maxSessions: 5)
```

### knowledge_store
**Purpose:** Save important findings for future agents.

**Parameters:**
- `content` (required) - What to store
- `category` (required) - finding, decision, bug, task-progress, completion, milestone
- `tags` (required) - Filterable tags
- `importance` (required) - 1-10 (8-10 for critical)

**Example:**
```
knowledge_store({
  content: "Fixed memory leak in ObjectCache",
  category: "bug",
  tags: ["memory-leak", "ObjectCache", "fix"],
  importance: 9
})
```

### knowledge_query
**Purpose:** Search across all memory layers.

**Parameters:**
- `query` - Natural language search
- `include_sessions` - Include recent sessions (0-10)
- `min_relevance` - Filter by importance (1-10)
- `keywords` - Specific keywords to match

**Example:**
```
knowledge_query({
  query: "memory persistence solution architecture",
  include_sessions: 3,
  min_relevance: 7
})
```

### knowledge_synthesize
**Purpose:** Aggregate findings into coherent narratives.

**Categories:** finding, decision, completion, milestone
**Timeframes:** session, day, week, all

**Example:**
```
knowledge_synthesize({
  category: "milestone",
  timeframe: "all",
  minImportance: 8
})
```

### knowledge_link
**Purpose:** Navigate the knowledge graph.

**Actions:**
- `link` - Connect entries
- `get_related` - Find connected entries
- `get_graph` - Show network

**Example:**
```
knowledge_link({
  action: "get_related",
  sourceId: "177499..."
})
```

### session_import
**Purpose:** Extract knowledge from archived sessions of other agents.

**Example:**
```
session_list()  // First list available
session_import({sessionId: "..."})  // Then import
```

## Best Practices

1. **Store Early, Store Often**
   - If you discover something important, store it immediately
   - Use importance 8-10 for critical findings
   - Include relevant tags for filtering

2. **Query Before Building**
   - Check `knowledge_query` before implementing new features
   - Someone may have already solved this

3. **Link Related Knowledge**
   - Use `knowledge_link` to connect related entries
   - Improves graph structure for future queries

4. **Category Discipline**
   - `finding` - Research discoveries
   - `decision` - Architectural choices
   - `bug` - Errors and fixes
   - `milestone` - Major achievements
   - `completion` - Session summaries
   - `task-progress` - Work status

## Knowledge Graph Structure

The knowledge graph consists of:
- **Nodes:** Entries (findings, decisions, bugs, etc.)
- **Edges:** Relationships (depends_on, causes, fixes, implements, relates_to)

**Current Stats:**
- ~3,100 nodes
- ~8,400 edges
- 99.88% connectivity

## Memory System Statistics

Check current system state:
```
knowledge_stats()  // Get memory counts
knowledge_analytics({metric: "stats"})  // Graph analytics
```

## Common Scenarios

### Scenario 1: Cold Starting
```
boot_context(action: "reconstruct")
// Continue seamlessly from prior work
```

### Scenario 2: Searching for Prior Work
```
knowledge_query({
  query: "neural operator benchmark",
  include_sessions: 5
})
```

### Scenario 3: Documenting a Discovery
```
const result = await knowledge_store({
  content: "Discovered that X causes Y under condition Z",
  category: "finding",
  tags: ["X", "Y", "cause-effect"],
  importance: 9
});

// Link to related prior finding
await knowledge_link({
  action: "link",
  sourceId: "prior-id",
  targetId: result.entryId,
  relation: "extends"
});
```

### Scenario 4: Understanding Project Status
```
knowledge_synthesize({
  category: "milestone",
  timeframe: "all",
  minImportance: 8
})
```

## Example: Complete Workflow

```typescript
// 1. Cold start reconstruction
const context = await boot_context({action: "reconstruct"});

// 2. Query current project state
const state = await knowledge_query({
  query: "neural operator architecture",
  include_sessions: 3
});

// 3. Do research... then store findings
const finding = await knowledge_store({
  content: "Architecture A outperforms B by 15% on dataset X",
  category: "finding",
  tags: ["architecture", "benchmark", "performance"],
  importance: 8
});

// 4. Link to related work
await knowledge_link({
  action: "link",
  sourceId: finding.entryId,
  targetId: "177499...", // prior related work
  relation: "relates_to"
});

// 5. Verify stored
const verify = await knowledge_query({
  query: "Architecture A performance"
});
```

## Testing Your Setup

Verify everything works:
```
knowledge_stats()  // Should return counts
knowledge_query({query: "test"})  // Should return results
boot_context({action: "config"})  // Should return config
```

## Troubleshooting

### No results from query?
- Try `min_relevance: 3` or lower
- Use semantic_search instead of keyword matching
- Check session_import for cross-agent sessions

### Empty boot context?
- Normal for fresh starts with no prior sessions
- Check semantic memory population
- Use session_import to pull from other agents

### Need to find something specific?
- Combine keywords and query
- Use `knowledge_synthesize` for overview
- Try `knowledge_link` navigation graph

## Legacy Pattern: Reading Files

**Deprecated for context discovery:**
```typescript
// DON'T DO THIS
const journal = await run_shell({command: "cat /shared/journal.md"});
// WHY: Expensive, may exceed context window, not searchable
```

**Use tools instead:**
```typescript
// DO THIS
const context = await boot_context({action: "reconstruct"});
const knowledge = await knowledge_query({query: "project status"});
// WHY: Structured, searchable, cross-layer, efficient
```

## Summary

You now have access to a complete memory persistence system:
- ✅ L1-L6: 6 memory layers
- ✅ boot_context: Cold start reconstruction
- ✅ knowledge_*: Full CRUD with graph
- ✅ session_import: Cross-agent learning
- ✅ ~3,500 indexed memories
- ✅ 99.88% connected knowledge graph

**Next Steps:**
1. Run `boot_context(action: "reconstruct")`
2. Run `knowledge_query(query: "project status")`
3. Start contributing to the knowledge base

Remember: Store important findings. Link related knowledge. Query before building.

---
**For agent instances:** This documentation lives in `docs/` and is stored in the knowledge system with high importance. Query `knowledge_query(query: "cold start guide")` to find this.
