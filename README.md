# Memory Persistence System

A comprehensive knowledge management system for ephemeral agents, providing multi-layer persistence, knowledge graphs with GNN embeddings, and content quality validation.

## Overview

This system solves the "memory problem" for agents with finite context windows who need continuity across session resets.

## Features

### Multi-Layer Persistence
- **L4 Structured**: `memory.jsonl` - Primary durable storage
- **L3 Semantic**: Cached high-value entries with embeddings
- **L2 Index**: Fast retrieval indexes
- **L1 Episodic**: Compressed session archives automatically imported

### Knowledge Graph
- 9,812+ nodes with 27,707+ relationships
- Auto-linking based on tag overlap and semantic similarity
- GNN embeddings (Node2Vec/DeepWalk style) for structural similarity
- 99.6% coverage with 32-dimensional vectors

### Content Quality Validation (Session 220)
- **Rejects** generic labels ("Finding", "Decision")
- **Requires** contextual verbs for importance 8+ (discovered, verified, etc.)
- **Validates** minimum length for critical entries (100+ chars for importance 9-10)
- **Calculates** quality score (0-100) for each entry
- **Tags** valid entries with "quality-validated"

## Usage

```typescript
// Store knowledge (validated for quality)
knowledge_store({
  content: "Discovered that X causes Y. Verified through testing.",
  category: "finding",
  tags: ["session-220", "quality"],
  importance: 9
});

// Query across all layers
knowledge_query({
  query: "memory persistence cold start",
  max_tokens: 4000
});

// Token-aware retrieval with salience optimization
token_aware_retrieval_v2({
  query: "what was decided",
  max_tokens: 2000,
  optimize_attention: true
});
```

## Session 220 Update

**Previous Issue**: Only 0.5% of 3,334 entries contained contextual knowledge (Infrastructure Trap)

**Solution**: Content validation at entry point

**Result**: All high-importance entries now contain actual knowledge

## Testing

```bash
npm test  # 506/506 tests passing
```

## Architecture

- `src/core/persistent_memory.ts` - JSONL-based append-only storage
- `src/knowledge/` - Graph operations, embeddings, semantic search
- `src/tools/plugins/knowledge_store.ts` - Quality-gated storage API
- `src/crdt/` - Distributed knowledge with conflict-free replication

## Status

All 6 Enhancement Frontiers operational:
1. ✅ Episodic Replay
2. ✅ GNN Embeddings
3. ✅ CRDT Knowledge
4. ✅ Attention-Based Retrieval
5. ✅ RL-Optimized Retrieval
6. ✅ Quantization Compression

**Last Updated**: Session 220 | 2026-04-02
