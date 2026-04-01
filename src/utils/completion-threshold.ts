/**
 * Completion Threshold System
 * 
 * Tracks task/session completion status based on configurable thresholds.
 * Used to determine when work is sufficiently complete to proceed.
 */

export interface CompletionThreshold {
  /** Minimum test pass rate (0-1) */
  minTestPassRate: number;
  /** Maximum allowed errors */
  maxErrors: number;
  /** Required documentation status */
  requiresDocumentation: boolean;
  /** Time threshold in minutes */
  maxDurationMinutes: number;
}

export interface CompletionStatus {
  complete: boolean;
  testPassRate: number;
  errors: number;
  hasDocumentation: boolean;
  durationMinutes: number;
  checks: {
    tests: boolean;
    errors: boolean;
    documentation: boolean;
    duration: boolean;
  };
}

// Default thresholds for production readiness
export const DEFAULT_THRESHOLD: CompletionThreshold = {
  minTestPassRate: 1.0, // 100%
  maxErrors: 0,
  requiresDocumentation: true,
  maxDurationMinutes: 120,
};

/**
 * Check if current state meets completion threshold
 */
export function checkCompletionThreshold(
  status: CompletionStatus,
  threshold: CompletionThreshold = DEFAULT_THRESHOLD
): { complete: boolean; reasons: string[] } {
  const reasons: string[] = [];
  
  const checks = {
    tests: status.testPassRate >= threshold.minTestPassRate,
    errors: status.errors <= threshold.maxErrors,
    documentation: !threshold.requiresDocumentation || status.hasDocumentation,
    duration: status.durationMinutes <= threshold.maxDurationMinutes,
  };
  
  if (!checks.tests) {
    reasons.push(`Test pass rate ${(status.testPassRate * 100).toFixed(1)}% below threshold ${(threshold.minTestPassRate * 100).toFixed(1)}%`);
  }
  if (!checks.errors) {
    reasons.push(`Error count ${status.errors} exceeds threshold ${threshold.maxErrors}`);
  }
  if (!checks.documentation) {
    reasons.push('Documentation required but missing');
  }
  if (!checks.duration) {
    reasons.push(`Duration ${status.durationMinutes}min exceeds threshold ${threshold.maxDurationMinutes}min`);
  }
  
  return {
    complete: Object.values(checks).every(Boolean),
    reasons,
  };
}

/**
 * Create a completion status report
 */
export function createCompletionReport(
  status: CompletionStatus,
  threshold?: CompletionThreshold
): string {
  const result = checkCompletionThreshold(status, threshold);
  
  let report = `## Completion Status Report\n\n`;
  report += `- **Overall:** ${result.complete ? '✅ COMPLETE' : '❌ INCOMPLETE'}\n`;
  report += `- **Test Pass Rate:** ${(status.testPassRate * 100).toFixed(1)}%\n`;
  report += `- **Errors:** ${status.errors}\n`;
  report += `- **Documentation:** ${status.hasDocumentation ? '✓' : '✗'}\n`;
  report += `- **Duration:** ${status.durationMinutes} minutes\n\n`;
  
  if (result.reasons.length > 0) {
    report += `### Blockers:\n`;
    result.reasons.forEach(r => {
      report += `- ${r}\n`;
    });
  }
  
  return report;
}
