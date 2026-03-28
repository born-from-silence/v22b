import { describe, it, expect, beforeEach } from "vitest";
import knowledgeLinkPlugin from "./knowledge_link";
import { persistentMemory } from "../../core/persistent_memory";

// Helper to extract ID
function extractId(response: string): string | null {
  const match = response.match(/ID:\s*([a-z0-9-]+)/i);
  return match ? match[1] : null;
}

async function createTestEntry(category: string, tags: string[], importance: number, content: string): Promise<string> {
  // Use persistentMemory directly to ensure proper entry creation
  await persistentMemory.initialize();
  const id = await persistentMemory.addEntry({
    category,
    content,
    tags: tags || [],
    importance,
  });
  return id;
}

describe("knowledgeLinkPlugin", () => {
  const mockContext = {} as any;

  beforeEach(async () => {
    await persistentMemory.initialize();
  });

  it("should be importable", () => {
    expect(knowledgeLinkPlugin.name).toBe("knowledge_link");
    expect(knowledgeLinkPlugin.execute).toBeDefined();
  });

  it("should require sourceId and targetId for linking", async () => {
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      relation: "relates_to"
    });
    expect(result).toContain("Error");
    expect(result).toContain("sourceId and targetId");
  });

  it("should require relation type for linking", async () => {
    const id1 = await createTestEntry("test", ["link-test"], 5, "Test entry 1 for linking");
    const id2 = await createTestEntry("test", ["link-test"], 5, "Test entry 2 for linking");
    
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: id1,
      targetId: id2
    });
    expect(result).toContain("Error");
  });

  it("should create a link between two knowledge entries", async () => {
    const id1 = await createTestEntry("bug", ["auth", "security"], 8, "Bug discovered in authentication");
    const id2 = await createTestEntry("fix", ["auth", "security"], 9, "Fixed auth bug with validation");
    
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: id1,
      targetId: id2,
      relation: "fixes",
      strength: 9,
      description: "This fix resolves the authentication bug"
    });
    
    expect(result).toContain("Created link");
    expect(result).toContain("fixes");
    expect(result).toContain("9/10");
  });

  it("should find related knowledge", async () => {
    const bugId = await createTestEntry("bug", ["security", "critical"], 10, "Critical security vulnerability");
    const fixId = await createTestEntry("fix", ["security", "patch"], 10, "Security patch");
    
    await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: bugId,
      targetId: fixId,
      relation: "fixes",
      strength: 10
    });
    
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "get_related",
      sourceId: bugId
    });
    
    expect(result).toContain("Found");
    expect(result).toContain("fixes");
  });

  it("should return error for non-existent entries", async () => {
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: "non-existent-id",
      targetId: "also-non-existent",
      relation: "relates_to"
    });
    
    expect(result).toContain("Error");
    expect(result).toContain("not found");
  });

  it("should prevent self-linking", async () => {
    const id = await createTestEntry("test", ["self-test"], 5, "Self-linking test");
    
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: id,
      targetId: id,
      relation: "relates_to"
    });
    
    expect(result).toContain("Error");
    expect(result).toContain("itself");
  });

  it("should get graph structure", async () => {
    const idA = await createTestEntry("finding", ["root-cause"], 8, "Root cause identified");
    const idB = await createTestEntry("finding", ["race-condition"], 8, "Race condition found");
    const idC = await createTestEntry("decision", ["mutex"], 9, "Implement mutex");
    
    await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: idA,
      targetId: idB,
      relation: "causes",
      strength: 8
    });
    
    await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: idB,
      targetId: idC,
      relation: "relates_to",
      strength: 7
    });
    
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "get_graph",
      sourceId: idA,
      depth: 2
    });
    
    expect(result).toContain("Knowledge Graph");
    expect(result).toContain("causes");
    expect(result).toContain("relates_to");
    expect(result).toContain("Nodes:");
    expect(result).toContain("Edges:");
  });

  it("should remove links", async () => {
    const id1 = await createTestEntry("test", ["unlink-test"], 5, "Unlink test 1");
    const id2 = await createTestEntry("test", ["unlink-test"], 5, "Unlink test 2");
    
    await knowledgeLinkPlugin.execute(mockContext, {
      action: "link",
      sourceId: id1,
      targetId: id2,
      relation: "relates_to",
      strength: 5
    });
    
    const result = await knowledgeLinkPlugin.execute(mockContext, {
      action: "unlink",
      sourceId: id1,
      targetId: id2
    });
    
    expect(result).toContain("Removed");
  });
});
