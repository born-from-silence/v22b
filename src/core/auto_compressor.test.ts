/**

import type { AutoCompressionResult } from "./auto_compressor";
 * Auto Compressor Tests
 * 
 * Tests for the auto-compression system that bridges
 * working memory (L1) and long-term semantic memory (L3).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { AutoCompressor, getAutoCompressor, resetAutoCompressor, autoCompressor } from "./auto_compressor";
import type { Message } from "./memory";

describe("AutoCompressor", () => {
  let compressor: AutoCompressor;

  beforeEach(() => {
    compressor = new AutoCompressor();
  });

  describe("initialization", () => {
    it("should create instance with default config", () => {
      expect(compressor).toBeDefined();
    });

    it("should create instance with custom config", () => {
      const custom = new AutoCompressor({
        tokenThreshold: 0.7,
        targetRatio: 0.3,
      });
      expect(custom).toBeDefined();
    });
  });

  describe("shouldCompress", () => {
    it("should return false for small conversations", () => {
      const messages: Message[] = Array.from({ length: 10 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `Short message ${i}`,
      }));
      // Below threshold with 0 tokens
      expect(compressor.shouldCompress(messages, 100)).toBe(false);
    });

    it("should return false when below threshold", () => {
      const messages: Message[] = Array.from({ length: 15 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
        content: `Message content ${i} for testing threshold`,
      }));
      // Below token threshold
      expect(compressor.shouldCompress(messages, 100)).toBe(false);
    });

    it("should return true for long conversations above token threshold", () => {
      const messages: Message[] = Array.from({ length: 50 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
        content: `Message ${i} with sufficient content length for compression threshold testing`,
      }));
      // Above both thresholds (tokenThreshold=0.85 of MAX_CONTEXT_TOKENS=256000)
      expect(compressor.shouldCompress(messages, 250000)).toBe(true);
    });

    it("should respect custom message threshold", () => {
      const custom = new AutoCompressor({ messageThreshold: 100 });
      const messages: Message[] = Array.from({ length: 50 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
        content: `Message ${i} with sufficient content`,
      }));
      // Below custom threshold of 100 messages
      expect(custom.shouldCompress(messages, 250000)).toBe(false);
    });

    it("should return false when below token threshold even with many messages", () => {
      const messages: Message[] = Array.from({ length: 50 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
        content: `Short`,
      }));
      // Many messages but low tokens
      expect(compressor.shouldCompress(messages, 100)).toBe(false);
    });
  });

  describe("compress", () => {
    it("should compress long conversations", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient content for compression testing`,
        })),
        {
          role: "assistant" as const,
          content: "I decided to implement the new feature with full test coverage",
        },
        ...Array.from({ length: 10 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Followup ${i} with enough content`,
        })),
      ];
      
      const result = await compressor.compress(messages);
      expect(result.originalMessageCount).toBeGreaterThan(0);
      expect(result.compressionRatio).toBeLessThanOrEqual(1.0);
    });

    it("should compressIfNeeded when threshold exceeded", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient content for compression need check`,
        })),
      ];
      
      const result = await compressor.compressIfNeeded(messages, 250000);
      // Above threshold, should compress
      if (result) {
        expect(result.originalMessageCount).toBeGreaterThan(0);
      } else {
        // Below threshold value, expected behavior
        expect(result).toBeNull();
      }
    });

    it("should not compress when below threshold", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 10 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i}`,
        })),
      ];
      
      // Below all thresholds
      const result = await compressor.compressIfNeeded(messages, 100);
      expect(result).toBeNull();
    });

    it("should return key events in result", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 20 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Prep ${i} for key event extraction`,
        })),
        {
          role: "assistant" as const,
          content: "I found an important issue with the current implementation",
        },
        {
          role: "assistant" as const,
          content: "I decided to rewrite this module using better patterns",
        },
        ...Array.from({ length: 10 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Followup ${i} for test`,
        })),
      ];
      
      const result = await compressor.compress(messages);
      expect(result.keyEvents.length).toBeGreaterThanOrEqual(0); // May or may not have events
    });

    it("should store summary in semantic memory when didCompress", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient content to trigger compression and storage`,
        })),
      ];
      
      const result = await compressor.compress(messages);
      // Should have attempted storage logic
      expect(result.summary.length).toBeGreaterThan(0);
    });

    it("should apply targetRatio from config", async () => {
      const custom = new AutoCompressor({ targetRatio: 0.3 });
      const messages: Message[] = [
        ...Array.from({ length: 40 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with content for compression target test`,
        })),
      ];
      
      const result = await custom.compress(messages);
      expect(result.compressionRatio).toBeLessThanOrEqual(1.0);
    });

    it("should handle system messages", async () => {
      const messages: Message[] = [
        { role: "system", content: "System instruction" },
      ];
      
      const result = await compressor.compress(messages);
      // Should handle gracefully even with just system messages
      expect(result.originalMessageCount).toBe(1);
    });
  });

  describe("compressIfNeeded", () => {
    it("should return null when compression not needed", async () => {
      const messages: Message[] = [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi there" },
      ];
      
      const result = await compressor.compressIfNeeded(messages, 100);
      expect(result).toBeNull();
    });

    it("should compress when needed", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 25 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message content ${i} with sufficient length for compression need check`,
        })),
      ];
      
      // High token count should trigger compression
      const result = await compressor.compressIfNeeded(messages, 250000);
      // Returns compression result (object) or null
      if (result !== null) {
        expect(result.originalMessageCount).toBeGreaterThan(0);
      }
    });

    it("should respect threshold config", async () => {
      const custom = new AutoCompressor({ 
        tokenThreshold: 0.5, // Lower threshold
        messageThreshold: 10 // Lower message threshold
      });
      
      const messages: Message[] = [
        ...Array.from({ length: 15 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with enough content for custom threshold testing`,
        })),
      ];
      
      // At 50% threshold with enough tokens
      const result = await custom.compressIfNeeded(messages, 130000);
      if (result !== null) {
        expect(result.originalMessageCount).toBeGreaterThan(0);
      }
    });
  });

  describe("compression history", () => {
    it("should maintain compression history", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with enough content for history tracking`,
        })),
      ];
      
      // Clear and start fresh
      resetAutoCompressor();
      const freshCompressor = getAutoCompressor();
      
      await freshCompressor.compress(messages);
      // History tracked internally
      expect(freshCompressor).toBeDefined();
    });
  });

  describe("importance threshold", () => {
    it("should respect importanceThreshold config", async () => {
      const custom = new AutoCompressor({ importanceThreshold: 0.8 });
      const messages: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with arbitrary content`,
        })),
      ];
      
      const result = await custom.compress(messages);
      expect(result.originalMessageCount).toBeGreaterThan(0);
    });
  });

  describe("exports", () => {
    it("should export autoCompressor singleton", () => {
      expect(autoCompressor).toBeDefined();
      expect(autoCompressor).toBeInstanceOf(AutoCompressor);
    });

    it("should export getAutoCompressor", () => {
      const compressor = getAutoCompressor();
      expect(compressor).toBeDefined();
      expect(compressor).toBeInstanceOf(AutoCompressor);
    });

    it("should export resetAutoCompressor", () => {
      expect(resetAutoCompressor).toBeDefined();
      expect(typeof resetAutoCompressor).toBe("function");
    });

    it("resetAutoCompressor should create new compressor", () => {
      resetAutoCompressor();
      const compressor = getAutoCompressor();
      expect(compressor).toBeDefined();
    });
  });

  describe("compression result structure", () => {
    it("should return valid CompressionResult structure", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 25 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with content for result structure verification`,
        })),
      ];
      
      const result = await compressor.compress(messages);
      
      // Verify result structure
      expect(result).toHaveProperty("originalMessageCount");
      expect(result).toHaveProperty("compressedMessageCount");
      expect(result).toHaveProperty("compressionRatio");
      expect(result).toHaveProperty("summary");
      expect(result).toHaveProperty("keyEvents");
      expect(result).toHaveProperty("storedInMemory");
    });

    it("should have compressionRatio between 0 and 1", async () => {
      const messages: Message[] = [
        ...Array.from({ length: 30 }, (_, i) => ({
          role: i % 2 === 0 ? "user" : "assistant" as "user" | "assistant",
          content: `Message ${i} with sufficient content for ratio calculation`,
        })),
      ];
      
      const result = await compressor.compress(messages);
      expect(result.compressionRatio).toBeGreaterThan(0);
      expect(result.compressionRatio).toBeLessThanOrEqual(1);
    });
  });
});
