import { NavigationState, PartialState } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { navigationRef } from '@/shared/hooks/useAppNavigation';

interface SavedNavigationState {
  state: NavigationState;
  timestamp: number;
  currentRoute: {
    name: string;
    params?: any;
    key: string;
  };
  tabState?: {
    currentTab: string;
    tabParams?: any;
  };
}

const NAVIGATION_STATE_KEY = 'saved_navigation_state_for_faceid';
const STATE_EXPIRY_TIME = 5 * 60 * 1000; // 5 minutes

class NavigationStateManager {
  private savedState: SavedNavigationState | null = null;
  private isFaceIDInProgress = false;

  /**
   * Wait for navigation to be ready with timeout
   */
  private async waitForNavigationReady(timeout: number = 5000): Promise<boolean> {
    const start = Date.now();
    while (!navigationRef.isReady() && Date.now() - start < timeout) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return navigationRef.isReady();
  }

  /**
   * Captures the current navigation state for preservation during Face ID authentication
   */
  async captureCurrentState(): Promise<void> {
    try {
      if (!await this.waitForNavigationReady()) {
        console.warn('[NavigationStateManager] Navigation not ready after timeout, cannot capture state');
        return;
      }

      const currentState = navigationRef.getRootState();
      if (!currentState) {
        console.warn('[NavigationStateManager] No navigation state to capture');
        return;
      }

      // Extract current route information
      const currentRoute = this.getCurrentRoute(currentState);
      
      // Extract tab state if we're in MainTabs
      const tabState = this.getTabState(currentState);

      const savedState: SavedNavigationState = {
        state: currentState,
        timestamp: Date.now(),
        currentRoute,
        tabState,
      };

      this.savedState = savedState;
      
      // Persist to storage for app crash recovery
      await AsyncStorage.setItem(NAVIGATION_STATE_KEY, JSON.stringify(savedState));
      
      console.log('[NavigationStateManager] Navigation state captured:', {
        routeName: currentRoute.name,
        tabState: tabState?.currentTab,
        hasParams: !!currentRoute.params,
        timestamp: new Date(savedState.timestamp).toISOString(),
      });
    } catch (error) {
      console.error('[NavigationStateManager] Failed to capture navigation state:', error);
    }
  }

  /**
   * Restores the previously saved navigation state after successful Face ID authentication
   */
  async restoreState(): Promise<boolean> {
    try {
      if (!this.savedState && !await this.loadPersistedState()) {
        console.log('[NavigationStateManager] No saved state to restore');
        return false;
      }

      const stateToRestore = this.savedState!;
      
      // Check if state is expired
      if (Date.now() - stateToRestore.timestamp > STATE_EXPIRY_TIME) {
        console.log('[NavigationStateManager] Saved state expired, clearing');
        await this.clearSavedState();
        return false;
      }

      if (!navigationRef.isReady()) {
        console.warn('[NavigationStateManager] Navigation not ready, cannot restore state');
        return false;
      }

      // Restore the navigation state
      if (stateToRestore.tabState) {
        // If we have tab state, navigate to the specific tab and screen
        await this.restoreTabNavigation(stateToRestore);
      } else {
        // Direct navigation restoration
        await this.restoreDirectNavigation(stateToRestore);
      }

      console.log('[NavigationStateManager] Navigation state restored successfully');
      await this.clearSavedState();
      return true;
    } catch (error) {
      console.error('[NavigationStateManager] Failed to restore navigation state:', error);
      await this.clearSavedState();
      return false;
    }
  }

  /**
   * Clears the saved navigation state
   */
  async clearSavedState(): Promise<void> {
    try {
      this.savedState = null;
      await AsyncStorage.removeItem(NAVIGATION_STATE_KEY);
      console.log('[NavigationStateManager] Saved state cleared');
    } catch (error) {
      console.error('[NavigationStateManager] Failed to clear saved state:', error);
    }
  }

  /**
   * Checks if Face ID authentication is currently in progress
   */
  isFaceIDAuthInProgress(): boolean {
    return this.isFaceIDInProgress;
  }

  /**
   * Sets the Face ID authentication progress flag
   */
  setFaceIDInProgress(inProgress: boolean): void {
    this.isFaceIDInProgress = inProgress;
    console.log('[NavigationStateManager] Face ID progress:', inProgress);
  }

  /**
   * Checks if there's a saved state available for restoration
   */
  hasSavedState(): boolean {
    return this.savedState !== null;
  }

  /**
   * Gets information about the saved state without restoring it
   */
  getSavedStateInfo(): { routeName: string; tabName?: string; timestamp: Date } | null {
    if (!this.savedState) return null;
    
    return {
      routeName: this.savedState.currentRoute.name,
      tabName: this.savedState.tabState?.currentTab,
      timestamp: new Date(this.savedState.timestamp),
    };
  }

  // Private helper methods

  private getCurrentRoute(state: NavigationState): { name: string; params?: any; key: string } {
    const route = state.routes[state.index];
    
    if (route.state) {
      // Nested navigator, get the active route
      return this.getCurrentRoute(route.state as NavigationState);
    }
    
    return {
      name: route.name,
      params: route.params,
      key: route.key,
    };
  }

  private getTabState(state: NavigationState): { currentTab: string; tabParams?: any } | undefined {
    // Check if we're currently in MainTabs
    const mainTabsRoute = this.findRouteByName(state, 'MainTabs');
    if (!mainTabsRoute?.state) return undefined;

    const tabState = mainTabsRoute.state as NavigationState;
    const currentTabRoute = tabState.routes[tabState.index];
    
    return {
      currentTab: currentTabRoute.name,
      tabParams: currentTabRoute.params,
    };
  }

  private findRouteByName(state: NavigationState, routeName: string): any {
    for (const route of state.routes) {
      if (route.name === routeName) return route;
      if (route.state) {
        const found = this.findRouteByName(route.state as NavigationState, routeName);
        if (found) return found;
      }
    }
    return null;
  }

  private async restoreTabNavigation(stateToRestore: SavedNavigationState): Promise<void> {
    const { tabState, currentRoute } = stateToRestore;
    
    if (!tabState) return;

    // First navigate to MainTabs if not already there
    const currentState = navigationRef.getRootState();
    const isInMainTabs = this.findRouteByName(currentState!, 'MainTabs');
    
    if (!isInMainTabs) {
      navigationRef.navigate('MainTabs' as never);
      // Wait for navigation to complete
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Then navigate to the specific tab
    navigationRef.navigate('MainTabs' as never, {
      screen: tabState.currentTab,
      params: tabState.tabParams,
    } as never);

    // If the current route is not a tab screen, navigate to it
    if (currentRoute.name !== tabState.currentTab) {
      // Wait a bit for tab navigation to complete
      await new Promise(resolve => setTimeout(resolve, 200));
      navigationRef.navigate(currentRoute.name as never, currentRoute.params as never);
    }
  }

  private async restoreDirectNavigation(stateToRestore: SavedNavigationState): Promise<void> {
    const { currentRoute } = stateToRestore;
    
    // Navigate directly to the saved route
    navigationRef.navigate(currentRoute.name as never, currentRoute.params as never);
  }

  /**
   * Validates persisted navigation state
   */
  private isValidNavigationState(state: any): boolean {
    try {
      return (
        state &&
        typeof state === 'object' &&
        typeof state.timestamp === 'number' &&
        state.currentRoute &&
        typeof state.currentRoute.name === 'string' &&
        state.state &&
        Array.isArray(state.state.routes)
      );
    } catch {
      return false;
    }
  }

  private async loadPersistedState(): Promise<boolean> {
    try {
      const persistedState = await AsyncStorage.getItem(NAVIGATION_STATE_KEY);
      if (persistedState) {
        const parsedState = JSON.parse(persistedState);
        
        // ✅ VALIDATE: State integrity before using
        if (!this.isValidNavigationState(parsedState)) {
          console.warn('[NavigationStateManager] Invalid persisted state detected, clearing');
          await AsyncStorage.removeItem(NAVIGATION_STATE_KEY);
          return false;
        }
        
        this.savedState = parsedState;
        return true;
      }
      return false;
    } catch (error) {
      console.error('[NavigationStateManager] Failed to load persisted state:', error);
      // Clear corrupted state
      await AsyncStorage.removeItem(NAVIGATION_STATE_KEY);
      return false;
    }
  }
}

export const navigationStateManager = new NavigationStateManager();
export default navigationStateManager;