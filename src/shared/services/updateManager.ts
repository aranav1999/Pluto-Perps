import * as Updates from 'expo-updates';
import { AppState, AppStateStatus, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface UpdateState {
  isCheckingForUpdate: boolean;
  isDownloadingUpdate: boolean;
  isUpdateAvailable: boolean;
  isUpdatePending: boolean;
  error: string | null;
  lastCheckTime: Date | null;
}

type UpdateListener = (state: UpdateState) => void;

class UpdateManager {
  private listeners: Set<UpdateListener> = new Set();
  private state: UpdateState = {
    isCheckingForUpdate: false,
    isDownloadingUpdate: false,
    isUpdateAvailable: false,
    isUpdatePending: false,
    error: null,
    lastCheckTime: null,
  };
  private appStateSubscription: any = null;
  private isInitialized = false;
  private lastForegroundTime = 0;
  private readonly CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes between checks

  /**
   * Initialize the update manager
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Check if we're in a development build where updates aren't available
      if (__DEV__ && !Updates.isEnabled) {
        console.log('📱 Updates not available in development build');
        this.isInitialized = true;
        return;
      }

      console.log('🔄 Initializing UpdateManager...');
      
      // Get initial update state
      await this.refreshUpdateState();

      // Set up app state listener for foreground checks
      this.setupAppStateListener();

      this.isInitialized = true;
      console.log('✅ UpdateManager initialized');
    } catch (error) {
      console.error('❌ Failed to initialize UpdateManager:', error);
      this.setState({ error: `Initialization failed: ${error}` });
    }
  }

  /**
   * Clean up resources
   */
  cleanup(): void {
    if (this.appStateSubscription) {
      this.appStateSubscription.remove();
      this.appStateSubscription = null;
    }
    this.listeners.clear();
    this.isInitialized = false;
  }

  /**
   * Subscribe to update state changes
   */
  subscribe(listener: UpdateListener): () => void {
    this.listeners.add(listener);
    // Immediately call with current state
    listener(this.state);
    
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Get current update state
   */
  getState(): UpdateState {
    return { ...this.state };
  }

  /**
   * Manually check for updates
   */
  async checkForUpdate(): Promise<void> {
    if (!Updates.isEnabled || this.state.isCheckingForUpdate) {
      return;
    }

    this.setState({ 
      isCheckingForUpdate: true, 
      error: null 
    });

    try {
      console.log('🔍 Checking for updates...');
      const result = await Updates.checkForUpdateAsync();
      
      this.setState({
        isCheckingForUpdate: false,
        isUpdateAvailable: result.isAvailable,
        lastCheckTime: new Date(),
      });

      if (result.isAvailable) {
        console.log('📥 Update available!');
        await this.storeLastUpdateCheck();
      } else {
        console.log('✅ App is up to date');
      }
    } catch (error) {
      console.error('❌ Error checking for updates:', error);
      this.setState({
        isCheckingForUpdate: false,
        error: `Check failed: ${error}`,
      });
    }
  }

  /**
   * Download available update
   */
  async downloadUpdate(): Promise<void> {
    if (!Updates.isEnabled || !this.state.isUpdateAvailable || this.state.isDownloadingUpdate) {
      return;
    }

    this.setState({ 
      isDownloadingUpdate: true, 
      error: null 
    });

    try {
      console.log('⬇️ Downloading update...');
      const result = await Updates.fetchUpdateAsync();
      
      this.setState({
        isDownloadingUpdate: false,
        isUpdatePending: result.isNew,
        isUpdateAvailable: false, // Downloaded, so no longer "available"
      });

      if (result.isNew) {
        console.log('✅ Update downloaded and ready to install');
      }
    } catch (error) {
      console.error('❌ Error downloading update:', error);
      this.setState({
        isDownloadingUpdate: false,
        error: `Download failed: ${error}`,
      });
    }
  }

  /**
   * Apply pending update (restart app)
   */
  async applyUpdate(): Promise<void> {
    if (!Updates.isEnabled || !this.state.isUpdatePending) {
      return;
    }

    try {
      console.log('🔄 Applying update and restarting...');
      await Updates.reloadAsync();
    } catch (error) {
      console.error('❌ Error applying update:', error);
      this.setState({ error: `Restart failed: ${error}` });
    }
  }

  /**
   * Show update prompt to user
   */
  showUpdatePrompt(): void {
    if (this.state.isUpdateAvailable) {
      Alert.alert(
        'Update Available',
        'A new version of the app is available. Would you like to download it now?',
        [
          { text: 'Later', style: 'cancel' },
          { 
            text: 'Download', 
            onPress: () => this.downloadUpdate() 
          },
        ]
      );
    } else if (this.state.isUpdatePending) {
      Alert.alert(
        'Update Ready',
        'An update has been downloaded and is ready to install. Restart the app to apply it.',
        [
          { text: 'Later', style: 'cancel' },
          { 
            text: 'Restart Now', 
            onPress: () => this.applyUpdate() 
          },
        ]
      );
    }
  }

  /**
   * Get update info for display
   */
  getUpdateInfo() {
    return {
      currentlyRunning: Updates.currentlyRunning,
      channel: Updates.channel,
      runtimeVersion: Updates.runtimeVersion,
      checkAutomatically: Updates.checkAutomatically,
      isEnabled: Updates.isEnabled,
      isEmbeddedLaunch: Updates.isEmbeddedLaunch,
      isEmergencyLaunch: Updates.isEmergencyLaunch,
    };
  }

  /**
   * Private: Set up app state listener for foreground checks
   */
  private setupAppStateListener(): void {
    let currentState: AppStateStatus = AppState.currentState;
    
    this.appStateSubscription = AppState.addEventListener('change', async (nextState) => {
      if (currentState.match(/inactive|background/) && nextState === 'active') {
        await this.handleAppForeground();
      }
      currentState = nextState;
    });
  }

  /**
   * Private: Handle app coming to foreground
   */
  private async handleAppForeground(): Promise<void> {
    const now = Date.now();
    
    // Throttle checks to avoid excessive requests
    if (now - this.lastForegroundTime < this.CHECK_INTERVAL_MS) {
      return;
    }
    
    this.lastForegroundTime = now;
    
    try {
      // Check if we should perform an automatic check
      const lastCheck = await this.getLastUpdateCheck();
      const shouldCheck = !lastCheck || 
        (now - lastCheck.getTime()) > this.CHECK_INTERVAL_MS;
      
      if (shouldCheck) {
        await this.checkForUpdate();
      }
    } catch (error) {
      console.error('❌ Error in foreground update check:', error);
    }
  }

  /**
   * Private: Refresh update state from expo-updates
   */
  private async refreshUpdateState(): Promise<void> {
    try {
      // Get the current state from expo-updates
      const updatesState = Updates.useUpdates?.() || {};
      
      this.setState({
        isUpdateAvailable: updatesState.isUpdateAvailable || false,
        isUpdatePending: updatesState.isUpdatePending || false,
      });
    } catch (error) {
      console.warn('⚠️ Could not refresh update state:', error);
    }
  }

  /**
   * Private: Update state and notify listeners
   */
  private setState(updates: Partial<UpdateState>): void {
    this.state = { ...this.state, ...updates };
    this.listeners.forEach(listener => listener(this.state));
  }

  /**
   * Private: Store last update check time
   */
  private async storeLastUpdateCheck(): Promise<void> {
    try {
      await AsyncStorage.setItem('lastUpdateCheck', new Date().toISOString());
    } catch (error) {
      console.warn('⚠️ Could not store last update check time:', error);
    }
  }

  /**
   * Private: Get last update check time
   */
  private async getLastUpdateCheck(): Promise<Date | null> {
    try {
      const stored = await AsyncStorage.getItem('lastUpdateCheck');
      return stored ? new Date(stored) : null;
    } catch (error) {
      console.warn('⚠️ Could not get last update check time:', error);
      return null;
    }
  }
}

// Export singleton instance
export const updateManager = new UpdateManager();

// Export types for use in components
export type { UpdateState };
