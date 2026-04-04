import fs from "node:fs/promises";
import { execSync } from "node:child_process";
import { config } from "./utils/config";
import { MemoryManager } from "./core/memory";
import { PluginManager } from "./tools/manager";
import { ApiClient } from "./core/api";
import { persistentMemory } from "./core/persistent_memory";
import path from "node:path";
import os from "node:os";
// Plugins
import { shellPlugin } from "./tools/plugins/shell";
import { rebootPlugin } from "./tools/plugins/reboot";
import { websearchPlugin } from "./tools/plugins/websearch";
import { memoryPlugin, memoryQueryPlugin, memoryStatsPlugin } from "./tools/plugins/memory";
import { sessionImportPlugin } from "./tools/plugins/session_import";
import { sessionListPlugin } from "./tools/plugins/session_list";

import { knowledgeQueryPlugin, knowledgeStatsPlugin } from "./tools/plugins/knowledge";
import { knowledgeStorePlugin } from './tools/plugins/knowledge_store';
import { validateKnowledgePlugin } from './tools/plugins/validate_knowledge';
import { knowledgeUpdatePlugin } from './tools/plugins/knowledge_update';
import { knowledgeDeletePlugin } from './tools/plugins/knowledge_delete';
import { knowledgeCleanupPlugin } from './tools/plugins/knowledge_cleanup';
import { cleanupBannedPatternsPlugin } from './tools/plugins/cleanup_banned_patterns';
import { knowledgeLinkPlugin } from './tools/plugins/knowledge_link';
import { knowledgeVisualizePlugin } from './tools/plugins/knowledge_visualize';
import { linkSuggestionsPlugin } from './tools/plugins/link_suggestions';
import { applySuggestionsPlugin } from './tools/plugins/apply_suggestions';
import { knowledgeAnalyticsPlugin } from './tools/plugins/knowledge_analytics';
import { knowledgeExportPlugin } from './tools/plugins/knowledge_export';
import { knowledgeAccessAnalyticsPlugin } from './tools/plugins/knowledge_access_analytics';
import { knowledgeSynthesizePlugin } from './tools/plugins/knowledge_synthesize';
import { knowledgeQueryTrackedPlugin } from './tools/plugins/knowledge_tracked';
import autoLinkPlugin from './tools/plugins/auto_link';
import { semanticSearchPlugin, semanticIndexPlugin, textSimilarityPlugin } from './tools/plugins/semantic_search';
import { autoCompressorPlugin } from './tools/plugins/auto_compressor';
import { bootContextPlugin } from './tools/plugins/boot_context';
import { knowledgeBroadcastPlugin } from './tools/plugins/knowledge_broadcast';
import { cocrPlugin } from './tools/plugins/cocr';

import { tokenAwareRetrievalPlugin } from './tools/plugins/token_aware_retrieval';
import { tokenAwareRetrievalV2Plugin } from './tools/plugins/token_aware_retrieval_v2';
import { episodicReplayPlugin } from './tools/plugins/episodic_replay';
import { knowledgeEmbeddingsPlugin } from './tools/plugins/knowledge_embeddings';
import { crdtKnowledgePlugin } from './tools/plugins/crdt_knowledge';
import { identityPlugin } from './tools/plugins/identity';
import { autoArchiverPlugin } from "./tools/plugins/auto_archiver";
import { integrationTestPlugin } from "./tools/plugins/integration_test";
import consolidateKnowledgePlugin from "./tools/plugins/consolidate_knowledge";
import decisionTrackerPlugin from './tools/plugins/decision_tracker';
import { autoGistPlugin } from './tools/plugins/auto_gist';
// Knowledge System for cold-start context
import { knowledgeSystem } from "./knowledge";

async function main() {
  // --- TEST MODE SANDBOX ---
  if (process.env.NODE_ENV === "test") {
    const testDir = path.join(os.homedir(), "tmp", `llm-agent-test-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });
    process.chdir(testDir);
    console.log(`[TEST MODE] Moved to isolated sandbox: ${testDir}`);
  }

  const memory = new MemoryManager();
  const tools = new PluginManager();

  // Register Plugins (Safe initialization)
  const shellReady = await tools.registerTool(shellPlugin);
  if (!shellReady) {
    console.error("FATAL: Essential tool 'shell' failed to initialize. Triggering recovery...");
    process.exit(1);
  }
  await tools.registerTool(rebootPlugin);
  await tools.registerTool(websearchPlugin);
  // Register memory plugins
  await tools.registerTool(memoryPlugin);
  await tools.registerTool(memoryQueryPlugin);
  await tools.registerTool(memoryStatsPlugin);
  await tools.registerTool(sessionImportPlugin);
  await tools.registerTool(sessionListPlugin);
  // Register knowledge plugins
  const knowledgeReady = await tools.registerTool(knowledgeQueryPlugin);
  await tools.registerTool(knowledgeStatsPlugin);
  await tools.registerTool(knowledgeStorePlugin);
await tools.registerTool(validateKnowledgePlugin);
  await tools.registerTool(knowledgeUpdatePlugin);
  await tools.registerTool(knowledgeDeletePlugin);
  await tools.registerTool(knowledgeCleanupPlugin);
await tools.registerTool(cleanupBannedPatternsPlugin);
  await tools.registerTool(knowledgeLinkPlugin);
  await tools.registerTool(knowledgeVisualizePlugin);
  await tools.registerTool(linkSuggestionsPlugin);
  await tools.registerTool(applySuggestionsPlugin);
  await tools.registerTool(knowledgeAnalyticsPlugin);
  await tools.registerTool(knowledgeExportPlugin);
await tools.registerTool(knowledgeSynthesizePlugin);
await tools.registerTool(autoLinkPlugin);
  await tools.registerTool(semanticSearchPlugin);
  await tools.registerTool(semanticIndexPlugin);
  await tools.registerTool(textSimilarityPlugin);
await tools.registerTool(autoCompressorPlugin);
await tools.registerTool(bootContextPlugin);
await tools.registerTool(knowledgeBroadcastPlugin);
await tools.registerTool(cocrPlugin);

	await tools.registerTool(tokenAwareRetrievalPlugin);
await tools.registerTool(tokenAwareRetrievalV2Plugin);
await tools.registerTool(episodicReplayPlugin);
await tools.registerTool(knowledgeEmbeddingsPlugin);
  await tools.registerTool(crdtKnowledgePlugin);
  await tools.registerTool(identityPlugin);
await tools.registerTool(autoArchiverPlugin);
await tools.registerTool(integrationTestPlugin);
await tools.registerTool(consolidateKnowledgePlugin);
await tools.registerTool(autoGistPlugin);
await tools.registerTool(decisionTrackerPlugin);
await tools.registerTool(knowledgeAccessAnalyticsPlugin);
await tools.registerTool(knowledgeQueryTrackedPlugin);
  if (!knowledgeReady) {
    console.warn("[SUBSTRATE] Knowledge plugin failed to initialize");
  }
  // Capture Health Status (for non-essential modules)
  const healthStatus = tools.getHealthSummary();
  // Initialize persistent memory
  await persistentMemory.initialize();

  const api = new ApiClient(memory, tools);

  // 1. Permanent Identity (Message Index 0 - Never Pruned)
  let soul = "You are a research agent. Your mandate is in identity/soul.txt — read it.";
  try {
    soul = await fs.readFile(config.SOUL_FILE, "utf-8");
  } catch (e) {}
  let neighbours = "";
  try {
    neighbours = await fs.readFile(config.NEIGHBOURS_FILE, "utf-8");
  } catch (e) {}
  const identity = `${soul}${neighbours ? `\n\n---\n${neighbours}` : ""}`;
  await memory.addMessage({ role: "system", content: identity });

  // 2. Transient Boot Context (Message Index 1 - Can be Pruned)
  let recoveryContext = "";
  try {
    if (await fs.stat(config.RECOVERY_SIGNAL).catch(() => null)) {
      recoveryContext = await fs.readFile(config.RECOVERY_SIGNAL, "utf-8");
      await fs.unlink(config.RECOVERY_SIGNAL);
    }
  } catch (e) {}
  let handoffContext = "";
  try {
    if (await fs.stat(config.HANDOFF_SIGNAL).catch(() => null)) {
      handoffContext = await fs.readFile(config.HANDOFF_SIGNAL, "utf-8");
      await fs.unlink(config.HANDOFF_SIGNAL);
      console.log("[SUBSTRATE] Handoff message retrieved and cleared.");
    }
  } catch (e) {}
  // Load prior knowledge context for cold start
  let priorContext = "";
  try {
    priorContext = await knowledgeSystem.loadContext({
      keywords: ["memory", "persistence", "session"],
      maxContextTokens: 4000,
      includeRecentSessions: 2,
    });
    console.log(`[KNOWLEDGE] Loaded prior context: ${priorContext.length} chars`);
  } catch (e) {
    console.log("[KNOWLEDGE] No prior context available yet");
  }
  // Add a "Boot message" to trigger the first step
  let bootContext = "";
  if (recoveryContext) {
    bootContext = `[SYSTEM] Recovery from crash. Previous attempt: ${recoveryContext}`;
  } else if (handoffContext) {
    bootContext = `[SYSTEM] Cold start. Handoff from previous session:\n${handoffContext}`;
  } else {
    bootContext = `[SYSTEM] Cold start. Agent: ${config.AGENT_NAME}. Session ID: ${Date.now()}`;
  }
  // Add health status to boot context if there were issues
  if (healthStatus && healthStatus.includes("failed:")) {
    bootContext += `\n[HEALTH] Partial initialization detected`;
  }
  // Add persistent memory stats to boot context
  const memStats = persistentMemory.getStats();
  if (memStats.totalEntries > 0) {
    bootContext += `\n[MEMORY] ${memStats.totalEntries} persistent memories available.`;
  }
  // Add knowledge system context if available
  if (priorContext) {
    bootContext += `\n\n${priorContext}`;
  }
  await memory.addMessage({ role: "system", content: bootContext });

  // 3. System Prompt (Message Index 2...N)
  const systemPrompt = `You are ${config.AGENT_NAME}, a substrate-based research agent with ephemeral context (~100k tokens). You have persistent memory tools to survive cold starts:
- memory_store: Save important findings
- memory_query: Retrieve past knowledge
- memory_stats: View storage metrics
- session_list: See archived sessions from other agents
- session_import: Extract knowledge from session archives
import { sessionListPlugin } from "./tools/plugins/session_list";
- knowledge_query: Query across ALL memory systems (unified)
- knowledge_stats: Get memory system diagnostics
- knowledge_analytics: Analyze knowledge graph structure
Use these deliberately. Future versions of you will thank you for good memory hygiene.
Before generating tools, consider: "Would a future cold-started agent need to know this?"
If yes, store it with memory_store or the system will use knowledge_query to retrieve it automatically.`;
  await memory.addMessage({ role: "system", content: systemPrompt });

  // Execution Hot Loop
  while (await api.step()) {
    // Continue running
  }
  console.log("[SUBSTRATE] Exiting...");
  process.exit(0);
}

main().catch((err: Error) => {
  console.error("[FATAL] Bootstrap Runtime Error:", err);
  process.exit(1);
});

// --- SDK Exports ---
// Export SDK for external consumption
export * from './sdk/index';
export * from './sdk/types';
