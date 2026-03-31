/**
 * Auto-Compression Integration
 * 
 * Automatically compresses messages when approaching token limits,
 * storing compressed summaries in semantic memory before pruning.
 * This bridges the gap between working memory (L1) and long-term semantic memory (L3).
 */

import type { Message } from "./memory";
import { ContextCompressor, type KeyEvent, type CompressionOptions } from "./context-compressor";
import { semanticMemoryStore } from "./semantic-memory";
import { config } from "../utils/config";
import path from "node:path";
import fs from "node:fs/promises";

export interface AutoCompressionResult {
  didCompress: boolean;
  originalMessageCount: number;
  compressedMessageCount: number;
  compressionRatio: number;
  summary: string;
  keyEvents: KeyEvent[];
  storedInMemory: boolean;
  memoryId?: string;
}

export interface AutoCompressionConfig {
  // When to trigger auto-compression
  tokenThreshold: number; // % of MAX_CONTEXT_TOKENS to start compression
  messageThreshold: number; // Minimum messages to compress
  
  // Compression parameters
  targetRatio: number; // How aggressive to compress (0.1-0.8)
  preserveRecent: number; // Always preserve N recent messages
  importanceThreshold: number; // Min importance to preserve extracted events
  
  // Storage options
  autoStore: boolean; // Automatically store in semantic memory
  extractKeyEvents: boolean; // Extract and store key events separately
}

const DEFAULT_CONFIG: AutoCompressionConfig = {
  tokenThreshold: 0.85, // Compress at 85% of max tokens
  messageThreshold: 20, // Need at least 20 messages
  targetRatio: 0.5, // Compress to 50% of original
  preserveRecent: 10, // Always preserve 10 most recent
  importanceThreshold: 0.5, // Only high-importance events
  autoStore: true,
  extractKeyEvents: true,
};

export class AutoCompressor {
  private compressor: ContextCompressor;
  private config: AutoCompressionConfig;
  private compressionHistory: Array<{
    timestamp: number;
    result: AutoCompressionResult;
  }> = [];

  constructor(config: Partial<AutoCompressionConfig> = {}) {
    this.compressor = new ContextCompressor();
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Check if current memory state needs compression
   */
  shouldCompress(messages: Message[], currentTokens: number): boolean {
    // Too few messages to bother
    if (messages.length < this.config.messageThreshold) {
      return false;
    }

    // Check token threshold
    const thresholdTokens = config.MAX_CONTEXT_TOKENS * this.config.tokenThreshold;
    if (currentTokens < thresholdTokens) {
      return false;
    }

    return true;
  }

  /**
   * Compress messages and optionally store in semantic memory
   */
  async compressIfNeeded(
    messages: Message[],
    currentTokens: number
  ): Promise<AutoCompressionResult | null> {
    if (!this.shouldCompress(messages, currentTokens)) {
      return null;
    }

    return this.compress(messages);
  }

  /**
   * Perform compression and storage
   */
  async compress(messages: Message[]): Promise<AutoCompressionResult> {
    await semanticMemoryStore.initialize();

    // Compress the messages
    const options: CompressionOptions = {
      targetRatio: this.config.targetRatio,
      preserveRecent: this.config.preserveRecent,
      importanceThreshold: this.config.importanceThreshold,
    };

    const compression = this.compressor.compress(messages, options);

    // Store key events separately if enabled
    const memoryIds: string[] = [];
    if (this.config.extractKeyEvents && compression.keyEvents.length > 0) {
      for (const event of compression.keyEvents) {
        if (event.importance >= this.config.importanceThreshold) {
          try {
            const id = await semanticMemoryStore.storeChunk({
              sessionId: `auto-compress-${Date.now()}`,
              tags: ["key-event", event.type, "auto-compression"],
              summary: event.content.slice(0, 500),
              fullContent: event.content,
              agentName: config.AGENT_NAME,
              priority: Math.round(event.importance * 10),
            });
            memoryIds.push(id);
          } catch (e) {
            console.error(`[AUTO-COMPRESS] Failed to store key event:`, e);
          }
        }
      }
    }

    // Store full summary if enabled
    if (this.config.autoStore && compression.summary) {
      try {
        const summaryId = await semanticMemoryStore.storeChunk({
          sessionId: `auto-compress-${Date.now()}`,
          tags: ["session-summary", "auto-compression"],
          summary: compression.summary.slice(0, 1000),
          fullContent: compression.summary,
          agentName: config.AGENT_NAME,
          priority: 7, // High priority for session summaries
        });
        memoryIds.push(summaryId);
      } catch (e) {
        console.error(`[AUTO-COMPRESS] Failed to store summary:`, e);
      }
    }

    const result: AutoCompressionResult = {
      didCompress: true,
      originalMessageCount: messages.length,
      compressedMessageCount: compression.preservedMessages.length,
      compressionRatio: compression.compressionRatio,
      summary: compression.summary,
      keyEvents: compression.keyEvents,
      storedInMemory: memoryIds.length > 0,
      memoryId: memoryIds[0],
    };

    this.compressionHistory.push({
      timestamp: Date.now(),
      result,
    });

    return result;
  }

  /**
   * Get statistics about compression history
   */
  getStats(): {
    totalCompressions: number;
    avgCompressionRatio: number;
    totalMessagesProcessed: number;
    totalMessagesPreserved: number;
  } {
    if (this.compressionHistory.length === 0) {
      return {
        totalCompressions: 0,
        avgCompressionRatio: 0,
        totalMessagesProcessed: 0,
        totalMessagesPreserved: 0,
      };
    }

    const totalCompressions = this.compressionHistory.length;
    const avgRatio = this.compressionHistory.reduce(
      (sum, h) => sum + h.result.compressionRatio,
      0
    ) / totalCompressions;

    const totalProcessed = this.compressionHistory.reduce(
      (sum, h) => sum + h.result.originalMessageCount,
      0
    );

    const totalPreserved = this.compressionHistory.reduce(
      (sum, h) => sum + h.result.compressedMessageCount,
      0
    );

    return {
      totalCompressions,
      avgCompressionRatio: avgRatio,
      totalMessagesProcessed: totalProcessed,
      totalMessagesPreserved: totalPreserved,
    };
  }

  /**
   * Clear compression history
   */
  clearHistory(): void {
    this.compressionHistory = [];
  }
}

// Singleton instance
let singletonInstance: AutoCompressor | null = null;

export function getAutoCompressor(createNew = false): AutoCompressor {
  if (!singletonInstance || createNew) {
    singletonInstance = new AutoCompressor();
  }
  return singletonInstance;
}

export function resetAutoCompressor(): void {
  singletonInstance = null;
}
