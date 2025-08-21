/**
 * Browser Session Manager
 * 
 * Manages browser sessions to prevent conflicts between WebViews and Privy funding flows.
 * Ensures only one browser session is active at a time.
 */

type SessionType = 'webview' | 'auth' | 'funding' | 'export';

interface ActiveSession {
  id: string;
  type: SessionType;
  startTime: number;
  component?: string;
}

class BrowserSessionManager {
  private activeSessions: Map<string, ActiveSession> = new Map();
  private sessionTimeout = 30000; // 30 seconds timeout for stale sessions

  /**
   * Register a new browser session
   */
  registerSession(id: string, type: SessionType, component?: string): boolean {
    // Clean up any stale sessions first
    this.cleanupStaleSessions();

    // Check if there are any conflicting sessions
    const conflictingSessions = this.getConflictingSessions(type);
    
    if (conflictingSessions.length > 0) {
      console.warn(`[BrowserSessionManager] Cannot register ${type} session "${id}" - conflicting sessions:`, 
        conflictingSessions.map(s => `${s.type}:${s.id}`));
      return false;
    }

    const session: ActiveSession = {
      id,
      type,
      startTime: Date.now(),
      component
    };

    this.activeSessions.set(id, session);
    console.log(`[BrowserSessionManager] Registered ${type} session "${id}"`);
    return true;
  }

  /**
   * Unregister a browser session
   */
  unregisterSession(id: string): void {
    const session = this.activeSessions.get(id);
    if (session) {
      this.activeSessions.delete(id);
      console.log(`[BrowserSessionManager] Unregistered ${session.type} session "${id}"`);
    }
  }

  /**
   * Check if a session type can be started (no conflicts)
   */
  canStartSession(type: SessionType): boolean {
    this.cleanupStaleSessions();
    const conflictingSessions = this.getConflictingSessions(type);
    return conflictingSessions.length === 0;
  }

  /**
   * Get all active sessions
   */
  getActiveSessions(): ActiveSession[] {
    this.cleanupStaleSessions();
    return Array.from(this.activeSessions.values());
  }

  /**
   * Get conflicting sessions for a given type
   */
  private getConflictingSessions(type: SessionType): ActiveSession[] {
    const activeSessions = Array.from(this.activeSessions.values());
    
    // Auth and funding sessions conflict with everything
    if (type === 'auth' || type === 'funding') {
      return activeSessions.filter(s => s.type !== type);
    }
    
    // WebView sessions conflict with auth and funding
    if (type === 'webview') {
      return activeSessions.filter(s => s.type === 'auth' || s.type === 'funding');
    }
    
    // Export sessions conflict with auth and funding
    if (type === 'export') {
      return activeSessions.filter(s => s.type === 'auth' || s.type === 'funding');
    }
    
    return [];
  }

  /**
   * Clean up sessions that have been active for too long
   */
  private cleanupStaleSessions(): void {
    const now = Date.now();
    const staleSessionIds: string[] = [];

    for (const [id, session] of this.activeSessions.entries()) {
      if (now - session.startTime > this.sessionTimeout) {
        staleSessionIds.push(id);
      }
    }

    staleSessionIds.forEach(id => {
      console.warn(`[BrowserSessionManager] Cleaning up stale session "${id}"`);
      this.activeSessions.delete(id);
    });
  }

  /**
   * Force close all sessions (for emergency situations)
   */
  closeAllSessions(): void {
    const sessionCount = this.activeSessions.size;
    this.activeSessions.clear();
    console.log(`[BrowserSessionManager] Force closed ${sessionCount} sessions`);
  }

  /**
   * Check if there are any active funding or auth sessions
   */
  hasActiveFundingOrAuthSession(): boolean {
    this.cleanupStaleSessions();
    return Array.from(this.activeSessions.values()).some(session => 
      session.type === 'funding' || session.type === 'auth'
    );
  }

  /**
   * Get a human-readable status of active sessions
   */
  getStatus(): string {
    this.cleanupStaleSessions();
    if (this.activeSessions.size === 0) {
      return 'No active browser sessions';
    }
    
    const sessions = Array.from(this.activeSessions.values());
    return `Active sessions: ${sessions.map(s => `${s.type}:${s.id}`).join(', ')}`;
  }
}

// Export singleton instance
export const browserSessionManager = new BrowserSessionManager();

// Export types for use in components
export type { SessionType, ActiveSession };
