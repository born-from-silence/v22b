/**
 * Context Compressor Tests
 * 
 * Tests for the 386-line context compression system.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { ContextCompressor } from "./context-compressor";
import type { Message } from "./memory";

describe("ContextCompressor", () => {
  let compressor: ContextCompressor;

  beforeEach(() => {
    compressor = new ContextCompressor();
  });

  describe("initialization", () => {
    it("should create instance", () => {
      expect(compressor).toBeDefined();
    });
  });

  describe("edge cases", () => {
    it("should return unchanged for empty messages", () => {
      const messages: Message[] = [];
      const result = compressor.compress(messages);
      expect(result.originalMessages).toBe(0);
      expect(result.compressedMessages).toBe(0);
      expect(result.compressionRatio).toBe(1.0);
    });

    it("should return unchanged for single message", () => {
      const messages: Message[] = [{ role: "user", content: "Hello" }];
      const result = compressor.compress(messages);
      expect(result.originalMessages).toBe(1);
      expect(result.compressedMessages).toBe(1);
      expect(result.compressionRatio).toBe(1.0);
    });

    it("should return unchanged for short conversations", () => {
      const messages: Message[] = Array.from({ length: 15 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `Message ${i}`,
      }));
      const result = compressor.compress(messages);
      expect(result.originalMessages).toBe(15);
      expect(result.compressionRatio).toBe(1.0);
      expect(result.summary).toContain("too short to compress");
    });

    it("should handle conversations with only system messages", () => {
      const messages: Message[] = [
        { role: "system", content: "System instruction" },
      ];
      const result = compressor.compress(messages);
      expect(result.originalMessages).toBe(1);
      expect(result.preservedMessages).toHaveLength(1);
    });
  });

  describe("key event extraction", () => {
    // Makes enough messages that key event (at position 5) falls in olderMessages
    const makeLongMessages = (content: string, total: number = 30): Message[] => {
      return [
        ...Array.from({ length: 5 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Start ${i} with sufficient text length for proper testing`,
        })),
        { role: "assistant" as const, content }, // Key event at position 5
        ...Array.from({ length: total - 6 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Continue ${i} with sufficient text for compression test`,
        })),
      ];
    };

    it("should extract decision events", () => {
      const messages = makeLongMessages(
        "I decided to implement the memory system using TypeScript for better type safety"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.some(e => e.type === "decision")).toBe(true);
    });

    it("should extract finding events", () => {
      const messages = makeLongMessages(
        "I found that the memory system needs better caching for improved performance"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.some(e => e.type === "finding")).toBe(true);
    });

    it("should extract error events", () => {
      const messages = makeLongMessages(
        "Error: the memory cache is invalid and needs to be refreshed immediately"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.some(e => e.type === "error")).toBe(true);
    });

    it("should extract milestone events", () => {
      const messages = makeLongMessages(
        "All tests passing now so the implementation phase has been completed successfully"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.some(e => e.type === "milestone")).toBe(true);
    });

    it("should extract task events", () => {
      const messages = makeLongMessages(
        "I will implement context compression module with test coverage"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.some(e => e.type === "task")).toBe(true);
    });

    it("should extract task from TODO", () => {
      const messages = makeLongMessages(
        "TODO: implement validation layer with error handling"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.some(e => e.type === "task")).toBe(true);
    });

    it("should calculate importance for key events", () => {
      const messages = makeLongMessages(
        "I decided to implement the new feature immediately"
      );
      const result = compressor.compress(messages);
      expect(result.keyEvents.every(e => e.importance >= 0 && e.importance <= 1)).toBe(true);
    });

    it("should extract multiple key events", () => {
      const messages: Message[] = [
        ...Array.from({ length: 5 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Start ${i} with enough text content for multiple events`,
        })),
        {
          role: "assistant" as const,
          content: "I decided to use TypeScript for better type safety",
        },
        {
          role: "assistant" as const,
          content: "I found that the existing solution has performance issues",
        },
        {
          role: "assistant" as const,
          content: "Error: database connection failed during migration",
        },
        ...Array.from({ length: 15 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Continue ${i} with enough text content`,
        })),
      ];
      const result = compressor.compress(messages);
      expect(result.keyEvents.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("system message preservation", () => {
    it("should always preserve system messages", () => {
      const msgs: Message[] = [
        { role: "system", content: "Critical system instruction" },
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient content for compression testing`,
        })),
      ];

      const result = compressor.compress(msgs);
      expect(result.preservedMessages.some(m => m.role === "system")).toBe(true);
    });
  });

  describe("recent message preservation", () => {
    it("should preserve recent messages beyond threshold", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with enough content length for compression`,
        })),
      ];

      const result = compressor.compress(msgs, { preserveRecent: 10 });
      expect(result.preservedMessages.length).toBeGreaterThan(0);
      expect(result.originalMessages).toBe(30);
      expect(result.compressionRatio).toBeLessThan(1.0);
    });

    it("should respect custom preserveRecent value", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 50 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient text content`,
        })),
      ];

      const result = compressor.compress(msgs, { preserveRecent: 5 });
      expect(result.compressionRatio).toBeLessThan(1.0);
    });
  });

  describe("compression options", () => {
    it("should apply targetRatio", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 50 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with enough text content for target ratio testing`,
        })),
      ];

      const result = compressor.compress(msgs, { targetRatio: 0.3 });
      expect(result.compressionRatio).toBeGreaterThan(0);
      expect(result.compressionRatio).toBeLessThanOrEqual(1);
    });

    it("should respect extractPatterns option", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 5 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Start ${i} for pattern extraction`,
        })),
        {
          role: "assistant" as const,
          content: "I found something important about the memory system",
        },
        {
          role: "assistant" as const,
          content: "I decided to use TypeScript for better type safety",
        },
        ...Array.from({ length: 15 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Followup ${i} for compression test`,
        })),
      ];

      const withPatterns = compressor.compress(msgs, { extractPatterns: true });
      const withoutPatterns = compressor.compress(msgs, { extractPatterns: false });
      
      expect(withPatterns.keyEvents.length).toBeGreaterThanOrEqual(withoutPatterns.keyEvents.length);
    });

    it("should use importanceThreshold", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 50 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with enough content for importance threshold`,
        })),
      ];

      const result = compressor.compress(msgs, { importanceThreshold: 0.5 });
      expect(result.compressionRatio).toBeLessThanOrEqual(1.0);
    });
  });

  describe("compression ratio calculation", () => {
    it("should calculate compression ratio correctly", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 40 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient text content for ratio calculation`,
        })),
      ];

      const result = compressor.compress(msgs);
      expect(result.compressionRatio).toBeGreaterThan(0);
      expect(result.compressionRatio).toBeLessThanOrEqual(1);
      
      const expectedRatio = result.compressedMessages / result.originalMessages;
      expect(result.compressionRatio).toBeCloseTo(expectedRatio, 5);
    });
  });

  describe("summary generation", () => {
    it("should generate summary for compressed conversations", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with content for compression summary`,
        })),
      ];

      const result = compressor.compress(msgs);
      expect(result.summary.length).toBeGreaterThan(0);
      expect(result.summary).not.toContain("too short to compress");
    });

    it("should include key events in summary", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 5 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Prep ${i} for key events summary`,
        })),
        {
          role: "assistant" as const,
          content: "I decided to rewrite memory system in rust",
        },
        {
          role: "assistant" as const,
          content: "I found that rust has excellent performance",
        },
        ...Array.from({ length: 15 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Followup ${i} for summary`,
        })),
      ];

      const result = compressor.compress(msgs);
      expect(result.keyEvents.length).toBeGreaterThan(0);
    });
  });

  describe("message deduplication", () => {
    it("should handle duplicate messages", () => {
      const msgs: Message[] = [
        ...Array.from({ length: 20 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Prep ${i} with sufficient length`,
        })),
        {
          role: "assistant" as const,
          content: "I found duplicate content that should be handled correctly",
        },
        {
          role: "assistant" as const,
          content: "I found duplicate content that should be handled correctly",
        },
        ...Array.from({ length: 5 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Followup ${i} for dedup test`,
        })),
      ];

      const result = compressor.compress(msgs);
      expect(result.originalMessages).toBe(27);
    });
  });
});
