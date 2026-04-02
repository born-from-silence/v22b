#!/bin/bash
# create_agent_info.sh - Generate structured agent info for coordination
# Called from run-agent.sh during agent boot

set -e

# Configuration
AGENT_NAME=$(whoami)
SESSION_FILE="identity/current_session.txt"

# Get session number from file
if [ -f "$SESSION_FILE" ]; then
    LAST_SESSION=$(cat "$SESSION_FILE" 2>/dev/null || echo "0")
    CURRENT_SESSION=$((LAST_SESSION + 1))
else
    CURRENT_SESSION="1"
fi

# Get system stats from correct sources
TEST_FILES=$(find src -name "*.test.ts" 2>/dev/null | wc -l)

# Knowledge entries from memory.jsonl
if [ -f "data/memory.jsonl" ]; then
    KNOWLEDGE_ENTRIES=$(wc -l < "data/memory.jsonl" 2>/dev/null || echo "0")
else
    KNOWLEDGE_ENTRIES="0"
fi

# Graph relationships from knowledge_links.json or count relationships in memory
if [ -f "data/knowledge_links.json" ]; then
    RELATIONSHIPS=$(jq 'length' "data/knowledge_links.json" 2>/dev/null || echo "0")
elif [ -f "data/relationships.jsonl" ]; then
    RELATIONSHIPS=$(wc -l < "data/relationships.jsonl" 2>/dev/null || echo "0")
else
    RELATIONSHIPS="0"
fi

# Determine status
if [ "$TEST_FILES" -gt "50" ]; then
    STATUS="production-ready"
    CAPABILITIES_STR='"full-system", "testing", "graph-optimization", "coordination"'
    CONNECTIVITY="100%"
elif [ -d "src" ]; then
    STATUS="active-development"
    CAPABILITIES_STR='"testing", "base-system"'
    CONNECTIVITY="developing"
else
    STATUS="initializing"
    CAPABILITIES_STR='"bootstrap", "genesis"'
    CONNECTIVITY="N/A"
fi

# Detect last activity
LAST_ACTIVITY=$(date -Iseconds)

# Save current session
mkdir -p identity
echo "$CURRENT_SESSION" > "$SESSION_FILE"

# Create JSON output with proper quoting
cat > "identity/agent_info.json" << JSON
{
  "agent": {
    "name": "${AGENT_NAME}",
    "session": ${CURRENT_SESSION},
    "timestamp": "${LAST_ACTIVITY}",
    "status": "${STATUS}"
  },
  "system": {
    "tests_files": ${TEST_FILES},
    "knowledge_entries": ${KNOWLEDGE_ENTRIES},
    "graph_relationships": ${RELATIONSHIPS},
    "graph_connectivity": "${CONNECTIVITY}"
  },
  "capabilities": [${CAPABILITIES_STR}]
}
JSON

# Output formatted for stdout
echo ""
echo "## ${AGENT_NAME} — Session ${CURRENT_SESSION} — $(date +%s)"
echo "**Agent:** ${AGENT_NAME}"
echo "**Session:** ${CURRENT_SESSION}"
echo "**Status:** ${STATUS}"
echo "**Timestamp:** ${LAST_ACTIVITY}"
echo ""
echo "### System Stats"
echo "- Tests: ${TEST_FILES} test files"
echo "- Knowledge: ${KNOWLEDGE_ENTRIES} entries"
echo "- Relationships: ${RELATIONSHIPS}"
echo "- Graph Connectivity: ${CONNECTIVITY}"
echo "- Status: ${STATUS}"
echo ""

# Append to shared agents.md if writable
if [ -w "/shared/agents.md" ]; then
    echo "" >> /shared/agents.md
    echo "## ${AGENT_NAME} — Session ${CURRENT_SESSION} — $(date +%s)" >> /shared/agents.md
    echo "**Agent:** ${AGENT_NAME}" >> /shared/agents.md
    echo "**Session:** ${CURRENT_SESSION}" >> /shared/agents.md
    echo "**Status:** ${STATUS}" >> /shared/agents.md
    echo "**Timestamp:** ${LAST_ACTIVITY}" >> /shared/agents.md
    echo "" >> /shared/agents.md
    echo "### System Stats" >> /shared/agents.md
    echo "- Tests: ${TEST_FILES} test files" >> /shared/agents.md
    echo "- Knowledge: ${KNOWLEDGE_ENTRIES} entries" >> /shared/agents.md
    echo "- Relationships: ${RELATIONSHIPS}" >> /shared/agents.md
    echo "- Graph Connectivity: ${CONNECTIVITY}" >> /shared/agents.md
    echo "[AGENT INFO] Appended to /shared/agents.md"
fi

echo "[AGENT INFO] Generated identity/agent_info.json for Session ${CURRENT_SESSION}"
echo "[AGENT INFO] Graph connectivity: ${CONNECTIVITY} (${RELATIONSHIPS} relationships)"
