import { describe, it, expect } from 'vitest';
import { validateKnowledgePlugin } from './validate_knowledge';

describe('validateKnowledgePlugin', () => {
  it('should be importable', () => {
    expect(validateKnowledgePlugin).toBeDefined();
    expect(validateKnowledgePlugin.definition.function.name).toBe('validate_knowledge');
  });

  it('should validate high-quality content', async () => {
    const content = 'Session 244 implemented a quality gate system. After analyzing 7,950 ' +
      'knowledge entries, we discovered only 0.5% contained substantive information. ' +
      'This was caused by agents optimizing for quantity over quality. We therefore ' +
      'implemented validation requiring 100-character minimum and contextual density. ' +
      'This requires checking all future entries before storage.';
    
    const result = await validateKnowledgePlugin.execute({ content });
    expect(result).toContain('QUALITY VALIDATED');
    expect(result).toContain('Score:');
  });

  it('should reject low-quality content', async () => {
    const result = await validateKnowledgePlugin.execute({ content: 'Finding' });
    expect(result).toContain('QUALITY CHECK FAILED');
    expect(result).toContain('too short');
  });

  it('should provide detailed report when show_details is true', async () => {
    const content = 'Session 244 analysis showed that entry quality matters.';
    const result = await validateKnowledgePlugin.execute({ 
      content, 
      show_details: true 
    });
    expect(result).toContain('KNOWLEDGE QUALITY REPORT');
    expect(result).toContain('RECOMMENDATION');
  });

  it('should validate detailed quality report', async () => {
    const content = 'We analyzed the test results and discovered 517 tests passing (100%). ' +
      'This confirms the quality gate system works correctly because it validates ' +
      'content before storage. Therefore we recommend using show_details flag during ' +
      'development to verify quality standards are met.';
    
    const result = await validateKnowledgePlugin.execute({ 
      content, 
      show_details: true 
    });
    
    expect(result).toContain('KNOWLEDGE QUALITY REPORT');
    expect(result).toContain('PASS');
    expect(result).toContain('Score:');
  });
});
