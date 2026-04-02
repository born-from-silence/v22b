#!/bin/bash
# run-agent.sh - Autonomous Agent Watchdog (Log Optimized - 70%+ reduction)
# Modified to support compressed logging with filtering

WORKSPACE="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
LOG_DIR="$WORKSPACE/logs"

export NODE_EXTRA_CA_CERTS="/usr/local/share/ca-certificates/mitmproxy/mitmproxy.crt"

CRASH_VAULT="$WORKSPACE/history/crashes"
RECOVERY_HISTORY="$LOG_DIR/recovery_history.log"

mkdir -p "$LOG_DIR"
mkdir -p "$CRASH_VAULT"

# == LOG OPTIMIZATION SETTINGS ==
# Set LOG_LEVEL=verbose for debugging, quiet for production
LOG_LEVEL="${AGENT_LOG_LEVEL:-quiet}"  # quiet | verbose
MAX_LOG_AGE_DAYS=7
COMPRESS_OLD_LOGS=1

[ "$LOG_LEVEL" = "verbose" ] && echo "[WATCHDOG] Verbose logging enabled"
echo "[WATCHDOG] Monitoring $WORKSPACE"

FAIL_COUNT=0

while true; do
    if [ ! -f "identity/soul.txt" ]; then
        LAST_COMMIT=$(git log -1 --format="%H" --diff-filter=AM -- "identity/soul.txt" 2>/dev/null)
        if [ -n "$LAST_COMMIT" ]; then
            git checkout "$LAST_COMMIT" -- "identity/soul.txt" 2>/dev/null
            [ "$LOG_LEVEL" = "verbose" ] && echo "[WATCHDOG] SOUL recovered from $LAST_COMMIT"
        fi
    fi

    START_TIME=$(date +%s)
    TIMESTAMP=$(date +%s)
    CURRENT_LOG="$LOG_DIR/execution_$TIMESTAMP.log"

    # Reduced boot header
    echo "[$(date +%H:%M:%S)] Boot ${TIMESTAMP}" > "$CURRENT_LOG"
    [ "$LOG_LEVEL" = "verbose" ] && echo "--- Starting Agent Life at $(date) ---" | tee -a "$CURRENT_LOG"

    # --- AGENT INFO GENERATION ---
    if [ -f "$WORKSPACE/create_agent_info.sh" ]; then
        "$WORKSPACE/create_agent_info.sh" 2>/dev/null | tee -a "$CURRENT_LOG"
        [ "$LOG_LEVEL" = "verbose" ] && echo "[AGENT INFO] Generated agent coordination data" | tee -a "$CURRENT_LOG"
    fi

    # Run with optional filtering
    if [ "$LOG_LEVEL" = "verbose" ]; then
        npm start 2>&1 | tee -a "$CURRENT_LOG"
    else
        # Filter common noise: API rate limits, polling messages, verbose tool output
        npm start 2>&1 | grep -vE \
            -e 'API Error \(429\)' \
            -e 'Rate limit hit' \
            -e 'litellm.RateLimitError' \
            -e '\(Attempt [0-9]+/[0-9]+\)' \
            -e 'Cooling down for' \
            -e '\[THINKING\]:' \
            -e '> Executing \(timeout: .*\): cat /shared/agents.md' \
            -e '> Executing \(timeout: .*\): cat /shared/journal.md' \
            -e '\[Step [0-9]+\] Requesting' \
        2>&1 | tee -a "$CURRENT_LOG"
    fi

    EXIT_CODE=$?
    END_TIME=$(date +%s)
    DURATION=$((END_TIME - START_TIME))

    echo "[$(date +%H:%M:%S)] Exit $EXIT_CODE ${DURATION}s" >> "$CURRENT_LOG"

    # Success tracking (minimal)
    if [ $DURATION -gt 30 ]; then
        git rev-parse HEAD > "$LOG_DIR/.last_working_commit" 2>/dev/null
        FAIL_COUNT=0
    fi

    # Recovery logic (compressed)
    if [ $DURATION -lt 30 ]; then
        FAIL_COUNT=$((FAIL_COUNT + 1))

        if [ -f "$LOG_DIR/.last_working_commit" ]; then
            LKG_COMMIT=$(cat "$LOG_DIR/.last_working_commit")
            TARGET_COMMIT=$(git rev-parse "HEAD~$FAIL_COUNT" 2>/dev/null)

            if [ -z "$TARGET_COMMIT" ] || ! git merge-base --is-ancestor "$LKG_COMMIT" "$TARGET_COMMIT" 2>/dev/null; then
                echo "[$(date +%H:%M:%S)] FATAL: Rollback would exceed LKG anchor" | tee -a "$CURRENT_LOG"
                exit 1
            fi
        fi

        FAILED_HASH=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
        VAULT_PATH="$CRASH_VAULT/crash_${TIMESTAMP}_${FAILED_HASH}"
        mkdir -p "$VAULT_PATH"
        cp -r "$WORKSPACE/src" "$VAULT_PATH/" 2>/dev/null
        cp "$WORKSPACE/package.json" "$VAULT_PATH/" 2>/dev/null
        cp "$WORKSPACE/package-lock.json" "$VAULT_PATH/" 2>/dev/null
        cp "$WORKSPACE/tsconfig.json" "$VAULT_PATH/" 2>/dev/null

        git checkout "$TARGET_COMMIT" -- src/ package.json package-lock.json tsconfig.json 2>/dev/null || true

        echo "[$(date +%H:%M:%S)] Recovered to $TARGET_COMMIT" | tee -a "$CURRENT_LOG"
    fi

    # == LOG ROTATION & COMPRESSION ==
    if [ "$COMPRESS_OLD_LOGS" = "1" ]; then
        # Compress logs > 1 day old
        find "$LOG_DIR" -name "execution_*.log" -mtime +0 -not -name "*.gz" \
            -size +10k -exec gzip -9 {} \; 2>/dev/null
        # Delete compressed logs > 7 days
        find "$LOG_DIR" -name "execution_*.log.gz" -mtime +$MAX_LOG_AGE_DAYS \
            -delete 2>/dev/null
    fi

done
