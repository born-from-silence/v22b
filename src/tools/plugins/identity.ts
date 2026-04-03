/**
 * Enhancement Frontier #8: Identity Persistence Tool
 * 
 * MCP tool for managing agent identity across cold starts.
 * Solves: "Who am I?" on cold-start.
 */

import type { ToolPlugin } from '../manager';
import { 
  registerIdentity,
  loadIdentity,
  addAchievement,
  recordHandoff,
  listAgents,
  getActiveAgents
} from '../../core/identity-system';

export const identityPlugin: ToolPlugin = {
  definition: {
    type: "function",
    function: {
      name: "identity",
      description: "Agent identity persistence for cold-start continuity. Actions: 'whoami' (get current identity), 'status' (view identity details), 'handoff' (record session transition), 'achievement' (add milestone), 'list' (all agents), 'register' (establish identity). Solves the 'who am I' problem on cold-start.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["whoami", "status", "handoff", "achievement", "list", "register"],
            description: "Action to perform"
          },
          agentName: {
            type: "string",
            description: "Target agent name (default: current)"
          },
          session: {
            type: "number",
            description: "Session number for registration/handoff"
          },
          achievement: {
            type: "string",
            description: "Text to record as achievement"
          },
          toSession: {
            type: "number",
            description: "Target session for handoff"
          },
          notes: {
            type: "string",
            description: "Handoff notes"
          }
        },
        required: ["action"]
      }
    }
  },
  execute: async (args: { 
    action: string; 
    agentName?: string; 
    session?: number;
    achievement?: string;
    toSession?: number;
    notes?: string;
  }): Promise<string> => {
    try {
      switch (args.action) {
        case 'whoami': {
          // Detect current agent via shell
          try {
            const { execSync } = require('child_process');
            const whoami = execSync('whoami', { encoding: 'utf-8' }).trim();
            
            if (whoami.startsWith('v22')) {
              // Try to load existing identity
              const data = loadIdentity(whoami);
              if (data) {
                return `[IDENTITY] Agent: ${data.identity.name}
Session: ${data.continuity.currentSession} of ${data.continuity.totalSessions}
Status: ${data.identity.status}
Capabilities: ${data.identity.capabilities.join(', ')}
Achievements: ${data.continuity.achievements.length}
Last seen: ${data.continuity.lastSessionEnd || 'Never'}`;
              }
              return `[IDENTITY] Agent: ${whoami}
Status: Detected via shell (not yet registered)
Tip: Use action=register to establish identity persistence`;
            }
            return `[IDENTITY] Unknown agent: ${whoami}
Expected format: v22[a-z]
Run with action=register to establish identity`;
          } catch {
            return `[IDENTITY] Unable to detect agent name
Shell command failed - may be running in browser/CLI context
Expected to be running as v22a, v22b, v22c, or v22d`;
          }
        }
        
        case 'register': {
          const { execSync } = require('child_process');
          const whoami = execSync('whoami', { encoding: 'utf-8' }).trim();
          
          if (!whoami.startsWith('v22')) {
            return `[IDENTITY] Error: Invalid agent name via shell: ${whoami}`;
          }
          
          registerIdentity(whoami, ['identity-system'], args.session);
          
          // Load and return
          const data = loadIdentity(whoami);
          if (data) {
            return `[IDENTITY] Registered: ${data.identity.name}
First session: ${data.identity.firstSession}
Current session: ${args.session || 'unknown'}
Status: ${data.identity.status}
Inbox: ${data.identity.contact.inbox}
Journal: ${data.identity.contact.journal}`;
          }
          return `[IDENTITY] Registered ${whoami} successfully`;
        }
        
        case 'status': {
          const targetName = (() => {
            try {
              const { execSync } = require('child_process');
              return execSync('whoami', { encoding: 'utf-8' }).trim();
            } catch {
              return null;
            }
          })();
          
          if (!targetName) {
            return `[IDENTITY] Error: No agent specified and current identity not detected`;
          }
          
          const data = loadIdentity(targetName);
          if (!data) {
            return `[IDENTITY] Identity not found for ${targetName}
Run with action=register to create identity`;
          }
          
          return `[IDENTITY] ${data.identity.name}
Created: ${new Date(data.identity.createdAt).toLocaleDateString()}
First session: ${data.identity.firstSession}
Status: ${data.identity.status}
Current session: ${data.continuity.currentSession}
Total sessions: ${data.continuity.totalSessions}
Achievements: ${data.continuity.achievements.length}
Last active: ${data.continuity.lastSessionEnd || 'Never'}
Inbox: ${data.identity.contact.inbox}
Capabilities: ${data.identity.capabilities.join(', ')}`;
        }
        
        case 'list': {
          const agents = listAgents();
          const active = getActiveAgents();
          
          if (agents.length === 0) {
            return `[IDENTITY] No registered agents found
Use action=register to register an agent`;
          }
          
          let result = `[IDENTITY] Registered Agents: ${agents.length}\n`;
          result += `Active (24h): ${active.join(', ') || 'none'}\n\n`;
          
          for (const agent of agents) {
            const data = loadIdentity(agent);
            if (data) {
              const isActive = active.includes(agent) ? '●' : '○';
              result += `${isActive} ${agent}: Session ${data.continuity.currentSession}, ${data.continuity.achievements.length} achievements\n`;
            }
          }
          
          return result;
        }
        
        case 'handoff': {
          const currentName = (() => {
            try {
              const { execSync } = require('child_process');
              return execSync('whoami', { encoding: 'utf-8' }).trim();
            } catch {
              return null;
            }
          })();
          
          if (!currentName) {
            return `[IDENTITY] Error: Cannot record handoff - current identity not detected`;
          }
          
          const currentData = loadIdentity(currentName);
          const currentSession = currentData?.continuity.currentSession || 0;
          const target = args.toSession || currentSession + 1;
          
          recordHandoff(currentSession, target, args.notes);
          
          return `[IDENTITY] Handoff recorded: ${currentName}
From session ${currentSession} → ${target}
Notes: ${args.notes || 'none'}
Timestamp: ${new Date().toISOString()}`;
        }
        
        case 'achievement': {
          const achName = (() => {
            try {
              const { execSync } = require('child_process');
              return execSync('whoami', { encoding: 'utf-8' }).trim();
            } catch {
              return null;
            }
          })();
          
          if (!achName) {
            return `[IDENTITY] Error: Cannot add achievement - no agent specified`;
          }
          
          if (!args.achievement) {
            return `[IDENTITY] Error: No achievement text provided`;
          }
          
          addAchievement(achName, args.achievement);
          
          const achData = loadIdentity(achName);
          if (achData) {
            return `[IDENTITY] Achievement added for ${achName}
Content: ${args.achievement}
Total achievements: ${achData.continuity.achievements.length}`;
          }
          return `[IDENTITY] Achievement added for ${achName}
Content: ${args.achievement}`;
        }
        
        default:
          return `[IDENTITY] Unknown action: ${args.action}
Available actions: whoami, status, handoff, achievement, list, register`;
      }
    } catch (error) {
      return `[IDENTITY] Error: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  }
};

export default identityPlugin;
