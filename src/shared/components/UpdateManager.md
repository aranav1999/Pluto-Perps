# Expo Updates Integration

This document explains how to use the integrated Expo Updates system in your app.

## Overview

The app now includes a comprehensive Expo Updates integration with:

- **Automatic background checks** when the app comes to foreground
- **Manual update controls** via hooks and components
- **Visual notifications** for available and pending updates
- **Development tools** for testing updates
- **Runtime version policy** that automatically updates based on app version

## Components & Services

### Core Services

#### `updateManager` (`src/shared/services/updateManager.ts`)
Central service that manages all update operations:
- Automatic foreground checks (throttled to 5-minute intervals)
- Manual check/download/apply operations
- State management and listener notifications
- Error handling and logging

#### `useUpdates()` Hook (`src/shared/hooks/useUpdates.ts`)
React hook for accessing update state and actions:

```typescript
import { useUpdates } from '@/shared/hooks/useUpdates';

function MyComponent() {
  const {
    // State
    isCheckingForUpdate,
    isDownloadingUpdate, 
    isUpdateAvailable,
    isUpdatePending,
    error,
    lastCheckTime,
    
    // Actions
    checkForUpdate,
    downloadUpdate,
    applyUpdate,
    showUpdatePrompt,
    
    // Info
    updateInfo,
  } = useUpdates();
  
  return (
    <View>
      {isUpdateAvailable && (
        <Button onPress={downloadUpdate} title="Download Update" />
      )}
      {isUpdatePending && (
        <Button onPress={applyUpdate} title="Restart App" />
      )}
    </View>
  );
}
```

### UI Components

#### `UpdateNotificationBanner` (`src/shared/components/UpdateNotificationBanner.tsx`)
Animated banner that appears when updates are available:

```typescript
import UpdateNotificationBanner from '@/shared/components/UpdateNotificationBanner';

// Already included in App.tsx, but can be used elsewhere
<UpdateNotificationBanner 
  position="top" // or "bottom"
  showCloseButton={true}
  onClose={() => console.log('Banner closed')}
/>
```

#### `UpdateDevControls` (`src/shared/components/UpdateDevControls.tsx`)
Development panel for testing updates:

```typescript
import UpdateDevControls from '@/shared/components/UpdateDevControls';

// Add to your dev menu or settings screen
<UpdateDevControls
  visible={showDevControls}
  onClose={() => setShowDevControls(false)}
/>
```

## Configuration

### Runtime Version Policy

The app now uses the `appVersion` policy, which automatically sets the runtime version to match your app version:

```json
// app.json
{
  "expo": {
    "runtimeVersion": {
      "policy": "appVersion"
    }
  }
}
```

This means:
- When you bump `version` in app.json, the runtime version updates automatically
- Updates only target apps with matching runtime versions
- No need to manually manage runtime versions

### Update Channels

Updates are delivered via channels defined in `eas.json`:

- `development` - Development builds
- `preview` - Internal testing
- `production` - Production releases
- `testflight` - TestFlight releases

## Usage Patterns

### Basic Auto-Updates (Current Setup)
The app automatically:
1. Checks for updates when coming to foreground (throttled)
2. Shows notification banner when updates are available
3. Allows users to download and apply updates via the banner

### Custom Update Flows

#### Manual Check with Custom UI
```typescript
function SettingsScreen() {
  const { checkForUpdate, isCheckingForUpdate } = useUpdates();
  
  return (
    <TouchableOpacity 
      onPress={checkForUpdate}
      disabled={isCheckingForUpdate}
    >
      <Text>{isCheckingForUpdate ? 'Checking...' : 'Check for Updates'}</Text>
    </TouchableOpacity>
  );
}
```

#### Silent Download with User Prompt
```typescript
function useAutoDownload() {
  const { isUpdateAvailable, downloadUpdate, showUpdatePrompt } = useUpdates();
  
  useEffect(() => {
    if (isUpdateAvailable) {
      // Auto-download in background
      downloadUpdate();
    }
  }, [isUpdateAvailable]);
  
  // Then prompt when ready to apply
  const { isUpdatePending } = useUpdates();
  useEffect(() => {
    if (isUpdatePending) {
      showUpdatePrompt();
    }
  }, [isUpdatePending]);
}
```

## Publishing Updates

### For JS-only changes:
```bash
# To production channel
eas update --branch production --message "Fix button styling"

# To preview channel  
eas update --branch preview --message "Test new feature"
```

### For native changes:
You need to build and submit new binaries:
```bash
# Build new binary
eas build --platform ios --profile production

# Submit to store
eas submit --platform ios --profile production
```

## Development & Testing

### Using UpdateDevControls
1. Add `UpdateDevControls` to your dev menu or settings
2. Use it to manually trigger checks, downloads, and restarts
3. View logs and current update state
4. Test different update scenarios

### Testing Update Flow
1. Build a release version of your app
2. Install it on device/simulator
3. Make JS changes and publish update: `eas update --branch development`
4. Open the app and test the update flow

### Troubleshooting

#### Updates not appearing
- Check that `Updates.isEnabled` is true (shown in dev controls)
- Verify you're using a release build (updates don't work in development builds)
- Confirm the channel matches between build and update
- Check runtime version compatibility

#### Error states
- Use the dev controls to see detailed error messages
- Check the update manager logs in console
- Verify network connectivity

## Integration Points

### AppStateHandler
The `AppStateHandler` component initializes the update manager and handles cleanup. This is already integrated and doesn't require additional setup.

### App.tsx
The `UpdateNotificationBanner` is included in the global UI elements. You can customize its position or behavior as needed.

### Future Enhancements

Consider adding:
- **Code signing** for security: Configure `updates.codeSigningCertificate`
- **Rollback detection**: Handle rollback directives from server
- **Progressive rollout**: Use EAS Update's branch management for gradual releases
- **Custom retry logic**: Enhanced error handling for failed downloads
- **Bandwidth awareness**: Only download on WiFi with `checkAutomatically: "WIFI_ONLY"`
