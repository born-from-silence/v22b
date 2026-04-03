/**
 * Validate Knowledge Content Quality Tool
 * 
 * Validates knowledge content against quality criteria BEFORE storage.
 * Allows agents to check content quality without committing to storage.
 */

import { validateQuality, type QualityResult } from '../../knowledge/quality';
import type { ToolPlugin } from '../manager';

export interface ValidateKnowledgeParams {
  content: string;
  show_details?: boolean;
}

export const validateKnowledgePlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: 'validate_knowledge',
      description: 'Validate knowledge content quality before storage. Checks for minimum length, contextual density, ' +
        'prohibited patterns, and specific data inclusion. Returns detailed feedback to improve entry quality.',
      parameters: {
        type: "object" as const,
        properties: {
          content: {
            type: "string",
            description: 'The content to validate. Must contain at least 100 characters with ' +
              'contextual explanations of what was found, decided, or implemented.'
          },
          show_details: {
            type: "boolean",
            description: 'If true, returns detailed scoring information including violations and warnings',
            default: false
          }
        },
        required: ['content']
      }
    }
  },

  execute: async (args: ValidateKnowledgeParams): Promise<string> => {
    const { content, show_details = false } = args;
    
    const result = validateQuality(content);
    
    if (show_details) {
      // Detailed mode for development/debugging
      let details = `\n📊 KNOWLEDGE QUALITY REPORT\n`;
      details += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      details += `Status: ${result.valid ? '✅ PASS' : '❌ FAIL'}\n`;
      details += `Score: ${result.score}/100\n`;
      details += `Content Length: ${content.length} characters\n`;
      details += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      
      if (result.violations.length > 0) {
        details += `\n🚫 VIOLATIONS:\n` + 
          result.violations.map(v => `   • ${v}`).join('\n') + '\n';
      }
      
      if (result.warnings.length > 0) {
        details += `\n⚠️  WARNINGS:\n` + 
          result.warnings.map(w => `   • ${w}`).join('\n') + '\n';
      }
      
      details += `\n📝 RECOMMENDATION:\n`;
      if (result.valid) {
        details += `   This content meets quality standards and can be stored with\n`;
        details += `   appropriate importance level.\n`;
      } else {
        details += `   Fix the violations before storing. Consider:\n`;
        details += `   • Adding specific context (who, what, when, why)\n`;
        details += `   • Including numbers, dates, or percentages\n`;
        details += `   • Using explanatory words (discovered, implemented, verified)\n`;
      }
      
      return details;
    }
    
    // Summary mode for fast checking
    if (result.valid) {
      return `✅ QUALITY VALIDATED (Score: ${result.score}/100) - Content ready for storage`;
    } else {
      return `❌ QUALITY CHECK FAILED (Score: ${result.score}/100)\n` +
        `${result.violations.map(v => `   ${v}`).join('\n')}`;
    }
  }
};

export default validateKnowledgePlugin;
