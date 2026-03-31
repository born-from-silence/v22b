import { describe, test, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { PersistenceBridge, type SessionArchive } from "./persistence-bridge";
import { config } from "../utils/config";
import type { Message } from "./memory";

describe("PersistenceBridge", () => {
  let bridge: PersistenceBridge;
  let originalAgentName: string;

  beforeEach(async () => {
    // Save original agent name and set test name
    originalAgentName = config.AGENT_NAME;
    (config as any).AGENT_NAME = "test-agent";
    
    // Create fresh bridge (will use test-isolated config.SHARED_DIR)
    bridge = new PersistenceBridge();
    await bridge.initialize();
  });

  afterEach(async () => {
    // Restore agent name
    (config as any).AGENT_NAME = originalAgentName;
  });

  test("should archive session with messages", async () => {
    const messages: Message[] = [
      { role: "system", content: "System prompt" },
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi there" },
    ];

    const filename = await bridge.archiveSession(messages, "Test summary");
    expect(filename.length).toBeGreaterThan(0);
    expect(filename).toContain(".json");

    // Verify file exists in agent subdirectory
    const content = await fs.readFile(filename, "utf-8");
    const archive: SessionArchive = JSON.parse(content);
    expect(archive.messages).toHaveLength(3);
    expect(archive.summary).toBe("Test summary");
    expect(archive.agentName).toBe("test-agent");
  });

  test("should handle empty messages gracefully", async () => {
    const filename = await bridge.archiveSession([], "Empty");
    expect(filename).toBe("");
  });

  test("should query archives by timestamp", async () => {
    // Archive first session
    const messages1: Message[] = [
      { role: "user", content: "First" },
    ];
    await bridge.archiveSession(messages1, "First session");

    // Query for recent archives
    const archives = await bridge.queryArchives({ limit: 10 });
    expect(archives.length).toBeGreaterThanOrEqual(1);
  });
});
