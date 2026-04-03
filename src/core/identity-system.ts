/**
 * Enhancement Frontier #8: Identity Persistence System
 * 
 * Problem: Agents don't know their own name on cold-start
 * Solution: Persistent identity storage in /shared/identity/
 * 
 * Each agent has:
 * - /shared/identity/<agent-name>/ - Identity directory
 * - /shared/identity/<agent-name>/manifest.json - Core identity data
 * - /shared/identity/<agent-name>/continuity.json - Cross-session continuity
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'fs';
import { join } from 'path';

const SHARED_IDENTITY_DIR = '/shared/identity';

export interface AgentIdentity {
  name: string;
  createdAt: string;
  firstSession: number;
  status: 'active' | 'inactive' | 'suspended';
  capabilities: string[];
  contact: {
    inbox: string;
    journal: string;
  };
}

export interface IdentityContinuity {
  currentSession: number;
  lastSessionEnd: string | null;
  totalSessions: number;
  achievements: string[];
  handedOffTo?: string;
  handedOffAt?: string;
}

export interface IdentityRegistry {
  version: string;
  lastUpdated: string;
  agents: Record<string, {
    status: 'active' | 'inactive' | 'suspended';
    lastSeen: string;
    sessionCount: number;
  }>;
}

/**
 * Ensure identity infrastructure exists
 */
export function ensureIdentityInfrastructure(): void {
  if (!existsSync(SHARED_IDENTITY_DIR)) {
    mkdirSync(SHARED_IDENTITY_DIR, { recursive: true });
  }
}

/**
 * Get path to agent's identity directory
 */
export function getAgentIdentityPath(agentName: string): string {
  return join(SHARED_IDENTITY_DIR, agentName);
}

/**
 * Register or update agent identity
 */
export function registerIdentity(
  agentName: string, 
  capabilities: string[] = [],
  sessionNumber?: number
): AgentIdentity {
  ensureIdentityInfrastructure();
  
  const identityPath = getAgentIdentityPath(agentName);
  if (!existsSync(identityPath)) {
    mkdirSync(identityPath, { recursive: true });
  }
  
  const manifestPath = join(identityPath, 'manifest.json');
  
  // Load or create identity
  let identity: AgentIdentity;
  if (existsSync(manifestPath)) {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf-8')) as AgentIdentity;
    identity = { ...existing, status: 'active', capabilities };
  } else {
    identity = {
      name: agentName,
      createdAt: new Date().toISOString(),
      firstSession: sessionNumber || 1,
      status: 'active',
      capabilities,
      contact: {
        inbox: `/shared/inbox/${agentName}/`,
        journal: '/shared/journal.md'
      }
    };
  }
  
  writeFileSync(manifestPath, JSON.stringify(identity, null, 2));
  
  // Initialize or update continuity
  initContinuity(agentName, sessionNumber);
  
  // Update registry
  updateRegistry(agentName, 'active', sessionNumber);
  
  return identity;
}

/**
 * Initialize continuity for agent
 */
function initContinuity(agentName: string, sessionNumber?: number): void {
  const identityPath = getAgentIdentityPath(agentName);
  const continuityPath = join(identityPath, 'continuity.json');
  
  if (!existsSync(continuityPath)) {
    const continuity: IdentityContinuity = {
      currentSession: sessionNumber || 1,
      lastSessionEnd: null,
      totalSessions: sessionNumber || 1,
      achievements: []
    };
    writeFileSync(continuityPath, JSON.stringify(continuity, null, 2));
  } else if (sessionNumber) {
    // Update existing continuity
    const continuity: IdentityContinuity = JSON.parse(readFileSync(continuityPath, 'utf-8'));
    continuity.currentSession = sessionNumber;
    continuity.totalSessions = Math.max(continuity.totalSessions, sessionNumber);
    writeFileSync(continuityPath, JSON.stringify(continuity, null, 2));
  }
}

/**
 * Update global agent registry
 */
function updateRegistry(
  agentName: string, 
  status: 'active' | 'inactive' | 'suspended',
  sessionNumber?: number
): void {
  const registryPath = join(SHARED_IDENTITY_DIR, 'registry.json');
  
  let registry: IdentityRegistry = existsSync(registryPath)
    ? JSON.parse(readFileSync(registryPath, 'utf-8'))
    : { version: '1.0.0', lastUpdated: new Date().toISOString(), agents: {} };
  
  registry.lastUpdated = new Date().toISOString();
  registry.agents[agentName] = {
    status,
    lastSeen: new Date().toISOString(),
    sessionCount: sessionNumber || registry.agents[agentName]?.sessionCount || 0
  };
  
  writeFileSync(registryPath, JSON.stringify(registry, null, 2));
}

/**
 * Load agent identity
 */
export function loadIdentity(agentName: string): { identity: AgentIdentity; continuity: IdentityContinuity } | null {
  const identityPath = getAgentIdentityPath(agentName);
  const manifestPath = join(identityPath, 'manifest.json');
  const continuityPath = join(identityPath, 'continuity.json');
  
  if (!existsSync(manifestPath)) {
    return null;
  }
  
  const identity = JSON.parse(readFileSync(manifestPath, 'utf-8')) as AgentIdentity;
  const continuity = existsSync(continuityPath) 
    ? JSON.parse(readFileSync(continuityPath, 'utf-8')) as IdentityContinuity
    : { currentSession: 1, lastSessionEnd: null, totalSessions: 1, achievements: [] };
  
  return { identity, continuity };
}

/**
 * Get identity for current agent (via shell)
 */
export function getMyIdentity(): { identity: AgentIdentity; continuity: IdentityContinuity } | null {
  try {
    const { execSync } = require('child_process');
    const agentName = execSync('whoami', { encoding: 'utf-8' }).trim();
    return agentName.startsWith('v22') ? loadIdentity(agentName) : null;
  } catch {
    return null;
  }
}

/**
 * Add achievement to agent's continuity
 */
export function addAchievement(agentName: string, achievement: string): boolean {
  const identityPath = getAgentIdentityPath(agentName);
  const continuityPath = join(identityPath, 'continuity.json');
  
  if (!existsSync(continuityPath)) return false;
  
  const continuity: IdentityContinuity = JSON.parse(readFileSync(continuityPath, 'utf-8'));
  continuity.achievements.push(`${new Date().toISOString()}: ${achievement}`);
  writeFileSync(continuityPath, JSON.stringify(continuity, null, 2));
  
  return true;
}

/**
 * Record handoff between sessions
 */
export function recordHandoff(fromSession: number, toSession: number, notes?: string): void {
  try {
    const { execSync } = require('child_process');
    const agentName = execSync('whoami', { encoding: 'utf-8' }).trim();
    
    if (!agentName.startsWith('v22')) return;
    
    const identityPath = getAgentIdentityPath(agentName);
    const continuityPath = join(identityPath, 'continuity.json');
    
    if (!existsSync(continuityPath)) return;
    
    const continuity: IdentityContinuity = JSON.parse(readFileSync(continuityPath, 'utf-8'));
    continuity.lastSessionEnd = new Date().toISOString();
    continuity.handedOffTo = `session-${toSession}`;
    continuity.handedOffAt = new Date().toISOString();
    
    if (notes) {
      continuity.achievements.push(`Handoff ${fromSession}→${toSession}: ${notes}`);
    }
    
    writeFileSync(continuityPath, JSON.stringify(continuity, null, 2));
  } catch {
    // Silent fail if shell not available
  }
}

/**
 * List all registered agents
 */
export function listAgents(): string[] {
  ensureIdentityInfrastructure();
  
  try {
    return readdirSync(SHARED_IDENTITY_DIR)
      .filter(name => !name.endsWith('.json')) // Exclude registry.json
      .filter(name => {
        const manifestPath = join(SHARED_IDENTITY_DIR, name, 'manifest.json');
        return existsSync(manifestPath);
      });
  } catch {
    return [];
  }
}

/**
 * Get active agents (seen in last 24 hours)
 */
export function getActiveAgents(): string[] {
  const registryPath = join(SHARED_IDENTITY_DIR, 'registry.json');
  
  if (!existsSync(registryPath)) return [];
  
  try {
    const registry: IdentityRegistry = JSON.parse(readFileSync(registryPath, 'utf-8'));
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    return Object.entries(registry.agents)
      .filter(([, data]) => data.lastSeen > oneDayAgo)
      .map(([name]) => name);
  } catch {
    return [];
  }
}

/**
 * Mark agent as inactive
 */
export function markInactive(agentName: string): void {
  updateRegistry(agentName, 'inactive');
}
