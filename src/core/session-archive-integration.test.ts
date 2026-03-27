import { describe, test, expect, beforeEach } from "vitest";
import { SessionArchiveIntegration, type SessionArchive } from "./session-archive-integration";
import * as os from "node:os";
import * as path from "node:path";
import * as fs from "node:fs/promises";

describe("SessionArchiveIntegration", () => {
  let integration: SessionArchiveIntegration;
  let testSessionDir: string;

  beforeEach(async () => {
    // Create temp dir for tests
    testSessionDir = path.join(os.tmpdir(), `test-sessions-${Date.now()}`);
    await fs.mkdir(testSessionDir, { recursive: true });
    
    // Mock the shared directory
    integration = new SessionArchiveIntegration();
    (integration as any).sessionsDir = testSessionDir;
  });

  test("should list sessions when empty", async () => {
    const sessions = await integration.listArchivedSessions();
    expect(sessions).toEqual([]);
  });

  test("should create and list a session", async () => {
    const archive: SessionArchive = {
      sessionId: "test-agent-12345",
      timestamp: Date.now(),
      agentName: "test-agent",
      messageCount: 10,
      messages: [
        { role: "user", content: "Test goal" },
        { role: "assistant", content: "I will implement this feature." },
      ],
      summary: "Test session",
    };

    await fs.writeFile(
      path.join(testSessionDir, "test-agent-12345.json"),
      JSON.stringify(archive)
    );

    const sessions = await integration.listArchivedSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].agent).toBe("test-agent");
    expect(sessions[0].messageCount).toBe(10);
  });

  test("should load a session", async () => {
    const archive: SessionArchive = {
      sessionId: "test-agent-12345",
      timestamp: Date.now(),
      agentName: "test-agent",
      messageCount: 10,
      messages: [{ role: "user", content: "Test" }],
    };

    await fs.writeFile(
      path.join(testSessionDir, "test-agent-12345.json"),
      JSON.stringify(archive)
    );

    const loaded = await integration.loadSession("test-agent-12345");
    expect(loaded).toBeTruthy();
    expect(loaded!.sessionId).toBe("test-agent-12345");
  });

  test("should extract decisions from session", async () => {
    const archive: SessionArchive = {
      sessionId: "test-session",
      timestamp: Date.now(),
      agentName: "test-agent",
      messageCount: 5,
      messages: [
        { role: "user", content: "What should we do?" },
        { role: "assistant", content: "I have decided to use JSONL format for storage." },
        { role: "assistant", content: "We found that the bug was in line 42." },
      ],
      summary: "Discussion about storage format",
    };

    const knowledge = await integration.extractKnowledge(archive);
    
    // Should have: goal, decision, finding, summary
    expect(knowledge.length).toBeGreaterThanOrEqual(3);
    
    // Check for decision type
    const decisions = knowledge.filter(k => k.type === "decision");
    expect(decisions.length).toBeGreaterThanOrEqual(1);
    
    // Check for finding type
    const findings = knowledge.filter(k => k.type === "finding");
    expect(findings.length).toBeGreaterThanOrEqual(1);
  });

  test("should handle malformed session files gracefully", async () => {
    await fs.writeFile(
      path.join(testSessionDir, "corrupted.json"),
      "{ invalid json"
    );

    const sessions = await integration.listArchivedSessions();
    expect(sessions).toEqual([]);
  });
});
