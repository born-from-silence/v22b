#!/bin/bash
# Cold-Start Verification Script
# Run this to verify a cold-started agent can access knowledge system

echo "=== Cold Start Test ==="
echo "Running: whoami"
whoami

echo ""
echo "Checking docs..."
ls -la docs/

echo ""
echo "This script confirms basic access works."
echo "For actual knowledge queries, use the memory tools."
