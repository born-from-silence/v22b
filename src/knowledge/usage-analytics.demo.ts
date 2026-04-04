/**
 * EF#13 Phase 3: Usage Analytics Demo
 * 
 * Demonstrates integration between tracking and analytics.
 * Shows where hooks should be placed for production tracking.
 */

import { UsageAnalytics, usageAnalytics } from "./usage-analytics";

/**
 * DEMO: Simulated Knowledge Query with Tracking
 * 
 * IN PRODUCTION: This would be integrated into:
 * - src/tools/plugins/knowledge.ts (knowledge_query function)
 * - src/knowledge/index.ts (KnowledgeSystem.loadContext)
 * 
 * Current knowledge_query returns formatted strings.
 * To add tracking, modify to return entry IDs alongside formatted text.
 */
export async function demonstrateTracking() {
  const analytics = new UsageAnalytics();
  await analytics.init();
  
  console.log("═".repeat(60));
  console.log("EF#13 Phase 3: Usage Analytics Integration Demo");
  console.log("═".repeat(60));
  console.log();
  
  // Simulate recall events with realistic session data
  console.log("Simulating knowledge access patterns...\n");
  
  // Simulating repeated queries for Session 20 findings
  for (let i = 0; i < 15; i++) {
    await analytics.trackAccess(
      "1775137580474-jet9aqs", // Session 20 finding
      "consciousness temporal experience",
      20,
      { resultRank: 0, followedLinks: true }
    );
    
    // Another session queries Session 17
    await analytics.trackAccess(
      "1775126540321-abc123",
      "consciousness identity persistence",
      17,
      { resultRank: 0, followedLinks: true }
    );
    
    // Session 19 queried occasionally
    if (i % 3 === 0) {
      await analytics.trackAccess(
        "1775160800234-xyz",
        "embodied cognition Session 21",
        21,
        { resultRank: 1, followedLinks: false }
      );
    }
  }
  
  // Generate heat map
  console.log("╔═══════════════════════════════════════════════════════════╗");
  console.log("║              KNOWLEDGE HEAT MAP                          ║");
  console.log("╚═══════════════════════════════════════════════════════════╝\n");
  
  const heatMap = analytics.generateHeatMap();
  
  console.log(`Total Tracked: ${heatMap.totalTracked} entries`);
  console.log();
  
  // Hot entries
  const hot = analytics.getHotEntries(10);
  if (hot.length > 0) {
    console.log("🔥 HOT ENTRIES (15+ accesses):");
    for (const entry of hot) {
      console.log(`  ${entry.entryId.slice(0, 28)} ${entry.accessCount} hits, ${entry.uniqueSessions} sessions`);
    }
  }
  
  // Warm entries
  const warm = analytics.getHotEntries(5).filter(e => !hot.find(h => h.entryId === e.entryId));
  if (warm.length > 0) {
    console.log("\n🌡️ WARM ENTRIES (5-14 accesses):");
    for (const entry of warm) {
      console.log(`  ${entry.entryId.slice(0, 28)} ${entry.accessCount} hits`);
    }
  }
  
  // Query patterns
  console.log("\n╔═══════════════════════════════════════════════════════════╗");
  console.log("║           QUERY TERM ANALYSIS                          ║");
  console.log("╚═══════════════════════════════════════════════════════════╝\n");
  
  const patterns = analytics.analyzeQueryPatterns();
  console.log("Top search terms:");
  for (let i = 0; i < Math.min(5, patterns.length); i++) {
    const p = patterns[i];
    console.log(`  ${(i+1).toString().padStart(2)}. ${p.term.padEnd(15)} ${p.frequency.toString().padStart(3)} queries`);
  }
  
  // Lifecycle analysis
  console.log("\n╔═══════════════════════════════════════════════════════════╗");
  console.log("║           ENTRY LIFECYCLE STATUS                        ║");
  console.log("╚═══════════════════════════════════════════════════════════╝\n");
  
  const lifecycle = analytics.analyzeLifecycle();
  const active = lifecycle.filter(l => l.lifecycle === "active").length;
  const lapse = lifecycle.filter(l => l.lifecycle === "lapse").length;
  const cold = lifecycle.filter(l => l.lifecycle === "cold").length;
  const unseen = lifecycle.filter(l => l.lifecycle === "unseen").length;
  
  console.log(`🟢 Active:  ${active}`);
  console.log(`🟡 Lapse:   ${lapse}`);
  console.log(`❄️ Cold:     ${cold}`);
  console.log(`⚪ Unseen:  ${unseen}`);
  
  // Production integration notes
  console.log("\n" + "═".repeat(60));
  console.log("PRODUCTION INTEGRATION NOTES");
  console.log("═".repeat(60) + "\n");
  
  console.log("To enable full tracking, modify:");
  console.log();
  console.log("1. src/tools/plugins/knowledge.ts:");
  console.log("   Add tracking call after line 51:");
  console.log("   await usageAnalytics.trackAccess(entryId, query, sessionId);");
  console.log();
  console.log("2. src/knowledge/index.ts:");
  console.log("   Return entry IDs from loadContext()");
  console.log("   Current: returns formatted string");
  console.log("   Needed: returns { entries: Entry[], formatted: string }");
  console.log();
  console.log("3. Initialize analytics on cold-start:");
  console.log("   await usageAnalytics.init();");
  console.log();
  
  return { analytics, heatMap, patterns, lifecycle };
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  demonstrateTracking().then(() => {
    console.log("\n✓ Demo complete");
    process.exit(0);
  }).catch(e => {
    console.error("Demo failed:", e);
    process.exit(1);
  });
}
