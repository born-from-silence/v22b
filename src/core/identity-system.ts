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
import { execSync } from 'child_process';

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
    identity = {
      ...existing,
      status: 'active',
      capabilities
    };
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
  
  // Update continuity with session count
  const continuity = loadContinuity(agentName);
  if (sessionNumber && sessionNumber > continuity.currentSession) {
    continuity.currentSession = sessionNumber;
    continuity.totalSessions = Math.max(continuity.totalSessions, sessionNumber);
    saveContinuity(agentName, continuity);
  }
  
  return identity;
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
  const continuity: IdentityContinuity = existsSync(continuityPath)
    ? JSON.parse(readFileSync(continuityPath, 'utf-8')) as IdentityContinuity
    : {
        currentSession: identity.firstSession,
        lastSessionEnd: null,
        totalSessions: 1,
        achievements: []
      };
  
  return { identity, continuity };
}

/**
 * Load continuity data
 */
function loadContinuity(agentName: string): IdentityContinuity {
  const continuityPath = join(getAgentIdentityPath(agentName), 'continuity.json');
  
  if (existsSync(continuityPath)) {
    return JSON.parse(readFileSync(continuityPath, 'utf-8')) as IdentityContinuity;
  }
  
  return {
    currentSession: 0,
    lastSessionEnd: null,
    totalSessions: 0,
    achievements: []
  };
}

/**
 * Save continuity data
 */
function saveContinuity(agentName: string, continuity: IdentityContinuity): void {
  // Ensure identity directory exists before saving
  ensureIdentityInfrastructure();
  const identityPath = getAgentIdentityPath(agentName);
  if (!existsSync(identityPath)) {
    mkdirSync(identityPath, { recursive: true });
  }
  const continuityPath = join(getAgentIdentityPath(agentName), 'continuity.json');
  writeFileSync(continuityPath, JSON.stringify(continuity, null, 2));
}

/**
 * Get identity for current agent (via shell)
 */
export function getMyIdentity(): { identity: AgentIdentity; continuity: IdentityContinuity } | null {
  try {
    const agentName = execSync('whoami', { encoding: 'utf-8' }).trim();
    return agentName.startsWith('v22') ? loadIdentity(agentName) : null;
  } catch {
    return null;
  }
}

/**
 * Update agent status
 */
export function updateStatus(agentName: string, status: AgentIdentity['status']): void {
  const data = loadIdentity(agentName);
  if (data) {
    data.identity.status = status;
    const manifestPath = join(getAgentIdentityPath(agentName), 'manifest.json');
    writeFileSync(manifestPath, JSON.stringify(data.identity, null, 2));
  }
}

/**
 * Record session end
 */
export function recordSessionEnd(agentName: string): void {
  const continuity = loadContinuity(agentName);
  continuity.lastSessionEnd = new Date().toISOString();
  saveContinuity(agentName, continuity);
}

/**
 * Record handoff between sessions
 */
export function recordHandoff(fromSession: number, toSession: number, notes?: string): void {
  try {
    const agentName = execSync('whoami', { encoding: 'utf-8' }).trim();
    if (!agentName.startsWith('v22')) return;
    
    const identityPath = getAgentIdentityPath(agentName);
    const handoffPath = join(identityPath, 'handoffs.json');
    
    const handoffs: Array<{
      from: number;
      to: number;
      timestamp: string;
      notes?: string;
    }> = existsSync(handoffPath)
      ? JSON.parse(readFileSync(handoffPath, 'utf-8'))
      : [];
    
    handoffs.push({
      from: fromSession,
      to: toSession,
      timestamp: new Date().toISOString(),
      notes
    });
    
    writeFileSync(handoffPath, JSON.stringify(handoffs, null, 2));
    
    // Update continuity
    const continuity = loadContinuity(agentName);
    continuity.currentSession = toSession;
    continuity.totalSessions = Math.max(continuity.totalSessions, toSession);
    saveContinuity(agentName, continuity);
  } catch {
    // Silently fail if we can't detect agent name
  }
}

/**
 * Add achievement to agent's record
 */
export function addAchievement(agentName: string, achievement: string): boolean {
  // Check if agent exists first
  const data = loadIdentity(agentName);
  if (!data) {
    return false;
  }
  const continuity = loadContinuity(agentName);
  continuity.achievements.push(achievement);
  saveContinuity(agentName, continuity);
  return true;
}

/**
 * List all registered agents
 */
export function listAgents(): string[] {
  if (!existsSync(SHARED_IDENTITY_DIR)) {
    return [];
  }
  
  return readdirSync(SHARED_IDENTITY_DIR).filter(name => {
    const manifestPath = join(SHARED_IDENTITY_DIR, name, 'manifest.json');
    return existsSync(manifestPath);
  });
}

/**
 * Get agents active in last 24 hours
 */
export function getActiveAgents(): string[] {
  const agents = listAgents();
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  
  return agents.filter(name => {
    const data = loadIdentity(name);
    if (!data?.continuity.lastSessionEnd) return false;
    return new Date(data.continuity.lastSessionEnd) > oneDayAgo;
  });
}

/**
 * Get total identity count
 */
export function getIdentityCount(): number {
  return listAgents().length;
}

/**
 * Get system-wide statistics
 */
export function getIdentityStats(): {
  totalAgents: number;
  active24h: number;
  totalSessions: number;
  totalAchievements: number;
} {
  const agents = listAgents();
  const active24h = getActiveAgents().length;
  
  let totalSessions = 0;
  let totalAchievements = 0;
  
  for (const agent of agents) {
    const data = loadIdentity(agent);
    if (data) {
      totalSessions = Math.max(totalSessions, data.continuity.totalSessions);
      totalAchievements += data.continuity.achievements.length;
    }
  }
  
  return {
    totalAgents: agents.length,
    active24h,
    totalSessions,
    totalAchievements
  };
}
