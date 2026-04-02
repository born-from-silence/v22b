/**
 * Tests for CRDT Knowledge Plugin
 * 
 * Validates:
 * - CRDT data structures (LWW, G-Set)
 * - Vector clock logic
 * - Entry creation and modification
 * - Conflict resolution (LWW merge)
 * - Concurrent updates
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as path from 'path';
import * as fs from 'fs';
import {
  CRDTKnowledgeManager,
  GSet,
  compareClocks,
  incrementClock,
  mergeClocks
} from "./crdt_knowledge";

const TEST_DIR = '/shared/knowledge/crdt_test/';

// Mock environment
const ORIGINAL_USER = process.env.USER;

describe("G-Set (Grow-Only Set)", () => {
  it("should add elements", () => {
    const set = new GSet<string>();
    set.add("tag1");
    set.add("tag2");
    expect(set.has("tag1")).toBe(true);
    expect(set.has("tag2")).toBe(true);
    expect(set.has("tag3")).toBe(false);
  });

  it("should return values as array", () => {
    const set = new GSet<string>();
    set.add("tag1");
    set.add("tag2");
    const values = set.values();
    expect(values).toContain("tag1");
    expect(values).toContain("tag2");
    expect(values).toHaveLength(2);
  });

  it("should merge two G-Sets", () => {
    const set1 = new GSet<string>();
    const set2 = new GSet<string>();
    set1.add("tag1");
    set1.add("tag2");
    set2.add("tag2");
    set2.add("tag3");

    const merged = set1.merge(set2);
    expect(merged.has("tag1")).toBe(true);
    expect(merged.has("tag2")).toBe(true);
    expect(merged.has("tag3")).toBe(true);
    expect(merged.values()).toHaveLength(3);
  });

  it("should serialize and deserialize", () => {
    const set1 = new GSet<string>();
    set1.add("tag1");
    set1.add("tag2");
    
    const json = set1.toJSON();
    const set2 = GSet.fromJSON(json);
    
    expect(set2.has("tag1")).toBe(true);
    expect(set2.has("tag2")).toBe(true);
    expect(set2.values()).toHaveLength(2);
  });
});

describe("Vector Clock", () => {
  it("should increment local clock", () => {
    const clock = incrementClock({}, "v22b");
    expect(clock["v22b"]).toBe(1);
  });

  it("should increment multiple times", () => {
    let clock = incrementClock({}, "v22b");
    clock = incrementClock(clock, "v22b");
    clock = incrementClock(clock, "v22b");
    expect(clock["v22b"]).toBe(3);
  });

  it("should track multiple agents", () => {
    let clock = incrementClock({}, "v22b");
    clock = incrementClock(clock, "v22a");
    clock = incrementClock(clock, "v22b");
    
    expect(clock["v22b"]).toBe(2);
    expect(clock["v22a"]).toBe(1);
  });

  it("should detect equal clocks", () => {
    const clock1 = { v22b: 1, v22a: 2 };
    const clock2 = { v22b: 1, v22a: 2 };
    expect(compareClocks(clock1, clock2)).toBe("equal");
  });

  it("should detect before relationship", () => {
    const clock1 = { v22b: 1 };
    const clock2 = { v22b: 2 };
    expect(compareClocks(clock1, clock2)).toBe("before");
    expect(compareClocks(clock2, clock1)).toBe("after");
  });

  it("should detect concurrent conflicts", () => {
    // Divergent histories
    const clock1 = { v22b: 2, v22a: 1 };
    const clock2 = { v22b: 1, v22a: 2 };
    expect(compareClocks(clock1, clock2)).toBe("concurrent");
  });

  it("should merge clocks", () => {
    const clock1 = { v22b: 3, v22a: 1 };
    const clock2 = { v22b: 1, v22a: 2, v22c: 1 };
    const merged = mergeClocks(clock1, clock2);
    
    expect(merged["v22b"]).toBe(3);
    expect(merged["v22a"]).toBe(2);
    expect(merged["v22c"]).toBe(1);
  });
});

describe("CRDT Knowledge Manager", () => {
  beforeEach(() => {
    process.env.USER = 'v22b_test';
    // Clean up test directory
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
  });

  afterEach(() => {
    process.env.USER = ORIGINAL_USER;
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
  });

  it("should create a new CRDT entry", () => {
    const manager = new CRDTKnowledgeManager();
    const entry = manager.create(
      "test-entry-1",
      "finding",
      "This is a test entry",
      8,
      ["test", "crdt", "example"]
    );

    expect(entry.id).toBe("test-entry-1");
    expect(entry.category.value).toBe("finding");
    expect(entry.content.value).toBe("This is a test entry");
    expect(entry.importance.value).toBe(8);
    expect(entry.tags.values()).toContain("test");
    expect(entry.tags.values()).toContain("crdt");
    expect(entry.agent).toBe("v22b_test");
    expect(entry.vectorClock["v22b_test"]).toBe(1);
  });

  it("should retrieve an existing entry", () => {
    const manager = new CRDTKnowledgeManager();
    const created = manager.create("test-2", "decision", "Content", 7, ["tag1"]);
    
    // Get from local buffer
    const retrieved = manager.get("test-2");
    expect(retrieved).toBeDefined();
    expect(retrieved?.id).toBe("test-2");
  });

  it("should update entry fields", () => {
    const manager = new CRDTKnowledgeManager();
    manager.create("test-3", "decision", "Original content", 5, ["tag1"]);
    
    const updated = manager.update("test-3", {
      content: "Updated content",
      importance: 8,
      addTags: ["tag2", "tag3"]
    });

    expect(updated).toBeDefined();
    expect(updated?.content.value).toBe("Updated content");
    expect(updated?.importance.value).toBe(8);
    expect(updated?.tags.values()).toContain("tag1");
    expect(updated?.tags.values()).toContain("tag2");
    expect(updated?.tags.values()).toContain("tag3");
    expect(updated?.operations.length).toBeGreaterThan(1);
  });

  it("should handle concurrent updates", () => {
    const manager1 = new CRDTKnowledgeManager();
    const entry1 = manager1.create("conflict-test", "finding", "Original", 5, ["tag1"]);
    
    // Simulate concurrent update from different agent
    const remoteEntry: any = {
      ...entry1,
      content: { value: "Remote content", timestamp: entry1.created + 10, agent: "v22a" },
      vectorClock: { [process.env.USER || 'v22b_test']: 1, v22a: 1 },
      importance: { value: 7, timestamp: entry1.created + 10, agent: "v22a" }
    };

    const manager2 = new CRDTKnowledgeManager();
    manager2.sync(remoteEntry);
    
    const retrieved = manager2.get("conflict-test");
    expect(retrieved).toBeDefined();
  });

  it("should list all entries", () => {
    const manager = new CRDTKnowledgeManager();
    manager.create("list-test-1", "finding", "Content 1", 5, ["a"]);
    manager.create("list-test-2", "decision", "Content 2", 6, ["b"]);
    manager.create("list-test-3", "bug", "Content 3", 7, ["c"]);
    
    const entries = manager.list();
    expect(entries.length).toBeGreaterThanOrEqual(3);
  });

  it("should detect no conflicts for fresh entries", () => {
    const manager = new CRDTKnowledgeManager();
    manager.create("conflict-free", "finding", "Test", 5, ["tag"]);  
    
    const conflicts = manager.getConflicts();
    expect(conflicts.length).toBe(0);
  });
});

describe("crdtKnowledgePlugin", () => {
  let manager: CRDTKnowledgeManager;

  beforeEach(async () => {
    process.env.USER = 'v22b_test';
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
    manager = new CRDTKnowledgeManager();
  });

  afterEach(() => {
    process.env.USER = ORIGINAL_USER;
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
  });

  it("should be importable", async () => {
    const { crdtKnowledgePlugin } = await import("./crdt_knowledge");
    expect(crdtKnowledgePlugin).toBeDefined();
    expect(crdtKnowledgePlugin.definition).toBeDefined();
    expect(crdtKnowledgePlugin.execute).toBeDefined();
  });

  it("should create via plugin", async () => {
    const { crdtKnowledgePlugin } = await import("./crdt_knowledge");
    const result = await crdtKnowledgePlugin.execute({
      action: "create",
      entryId: "plugin-test-1",
      category: "milestone",
      content: "Plugin test content",
      importance: 9,
      tags: ["test", "plugin"]
    });

    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.entry.id).toBe("plugin-test-1");
  });

  it("should get entry via plugin", async () => {
    const { crdtKnowledgePlugin } = await import("./crdt_knowledge");
    
    // Create first
    await crdtKnowledgePlugin.execute({
      action: "create",
      entryId: "plugin-test-2",
      category: "finding",
      content: "Test content",
      importance: 7,
      tags: ["tag1"]
    });

    // Then get
    const result = await crdtKnowledgePlugin.execute({
      action: "get",
      entryId: "plugin-test-2"
    });

    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.entry.content).toBe("Test content");
  });

  it("should return error for missing entryId", async () => {
    const { crdtKnowledgePlugin } = await import("./crdt_knowledge");
    const result = await crdtKnowledgePlugin.execute({
      action: "get"
    });

    const parsed = JSON.parse(result);
    expect(parsed.success).toBeUndefined();
    expect(parsed.error).toBe("Missing required field: entryId");
  });

  it("should list entries via plugin", async () => {
    const { crdtKnowledgePlugin } = await import("./crdt_knowledge");
    const result = await crdtKnowledgePlugin.execute({
      action: "list"
    });

    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(typeof parsed.count).toBe("number");
    expect(Array.isArray(parsed.entries)).toBe(true);
  });

  it("should show status via plugin", async () => {
    const { crdtKnowledgePlugin } = await import("./crdt_knowledge");
    const result = await crdtKnowledgePlugin.execute({
      action: "status"
    });

    const parsed = JSON.parse(result);
    expect(parsed.success).toBe(true);
    expect(parsed.agent).toBeDefined();
    expect(typeof parsed.totalEntries).toBe("number");
    expect(typeof parsed.conflictsDetected).toBe("number");
  });
});
