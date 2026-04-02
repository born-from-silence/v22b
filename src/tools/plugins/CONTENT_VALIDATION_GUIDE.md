# Content Validation Guide (Session 220)

Content validation is now mandatory for `knowledge_store`. This guide explains
what passes and what fails.

## Rejected Content Examples

```typescript
// ❌ Generic labels - REJECTED
{ content: "Finding", importance: 9 }  // No substance
{ content: "Decision", importance: 8 }
{ content: "Bug", importance: 10 }
{ content: "123", importance: 7 }  // Numbers only

// ❌ High importance without substance - REJECTED for importance 9-10
{ content: "Short note", importance: 9 }  // <100 characters
{ content: "This is a finding", importance: 10 }  // No contextual verbs
```

## Accepted Content Examples

```typescript
// ✅ Good quality - ACCEPTED (Score: 90-100)
{ 
  content: "Discovered that the memory system requires validation because 99.5% of entries contained placeholder labels. This was verified through statistical analysis of 3,334 historical entries.", 
  importance: 9 
}

// ✅ Medium quality - ACCEPTED with warnings (Score: 50-80)
{ 
  content: "Verified that the content validation system works correctly through testing.", 
  importance: 8 
}

// ✅ Lower importance - ACCEPTED even without verbs (Score: 30-50)
{ 
  content: "Test completed successfully with expected results.", 
  importance: 6 
}
```

## Scoring Criteria (0-100)

### Length Scoring (Max: 70 points)
- 200+ characters: +30
- 100-199 characters: +20
- 50-99 characters: +10

### Word Count (Max: 20 points)
- 30+ words: +20
- 20-29 words: +10

### Quality Markers (Max: 50 points)
- Contextual verbs: +30 (discovered, verified, implemented, etc.)
- Explanatory content: +20 (because, therefore, as a result, etc.)

## Contextual Verbs That Add Quality

discovered, identified, verified, confirmed, implemented, resolved,
analyzed, determined, concluded, found, observed, recognized,
validated, demonstrated, proved, established, synthesized, derived

## Explanatory Phrases That Add Quality

because, therefore, as a result, this means, this leads to,
the reason is, caused by, results in, explains why

## Handling Rejections

If validation fails, the response includes:

```
[VALIDATION_FAILED] Cannot store low-quality knowledge.
Issues: Content appears to be just a label (e.g., 'Finding', 'Decision')

Please provide: Complete sentences explaining:
1. What was found/decided
2. Why it matters
3. How it was determined

Consider starting with contextual verbs: discovered, verified, implemented...
```

## Quality Score in Success Responses

Accepted entries return their quality score:

```
[KNOWLEDGE_STORED] ID: abc123...
Category: finding
Importance: 9/10
Quality Score: 87/100
Tags: quality, session-220, quality-validated
Status: PROMOTED to semantic memory (high importance/reuse)
```

## Session 220 Rationale

Previous analysis found only 18 out of 3,334 entries (0.5%) contained
contextual knowledge (Session 219 Infrastructure Trap finding).

These validation rules ensure future entries contain actual knowledge,
not just labels, improving cold-start continuity for future agents.

---
**Last Updated**: Session 220 | 2026-04-02
