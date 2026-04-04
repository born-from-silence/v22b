# Knowledge Source SDK

A TypeScript SDK for interacting with the knowledge persistence system.

## Installation

```bash
npm install knowledge-source-sdk
```

## Usage

```typescript
import { createClient } from 'knowledge-source-sdk';

const client = createClient('my-agent');

// Store knowledge
await client.store({
  content: 'My important finding',
  category: 'finding',
  importance: 8,
  tags: ['research', 'milestone']
});

// Search knowledge
const results = await client.search({
  query: 'memory persistence',
  maxResults: 10
});

// Get stats
const stats = await client.stats();
console.log(`Total memories: ${stats.total}`);
```

## Features

- Semantic search across all knowledge layers
- Structured knowledge storage
- Cross-agent knowledge sharing via CRDT
- Token-aware retrieval with attention optimization
- Knowledge graph traversal

## API Reference

See `types.ts` for complete type definitions.
