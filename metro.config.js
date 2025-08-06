// metro.config.js
const {getDefaultConfig} = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const workspaceRoot = path.resolve(__dirname, '../..');

config.transformer = {
  ...config.transformer,
  babelTransformerPath: require.resolve('react-native-svg-transformer'),
};

config.resolver = {
  ...config.resolver,
  assetExts: [...config.resolver.assetExts.filter(ext => ext !== 'svg'), 'lottie'],
  sourceExts: [...config.resolver.sourceExts, 'svg'],
  extraNodeModules: {
    ...config.resolver.extraNodeModules,
    crypto: require.resolve('expo-crypto'),
    fs: path.resolve(__dirname, './src/shared/utils/fsPolyfill.js'),
    'text-encoding': require.resolve('text-encoding'),
    stream: require.resolve('stream-browserify'),
    // Add web streams API polyfill
    'web-streams-polyfill': require.resolve('web-streams-polyfill'),
    // Add events polyfill
    'events': require.resolve('events'),
    // Add os polyfill for Node.js os module
    'os': require.resolve('os-browserify'),
    // Add path polyfill for Node.js path module
    'path': require.resolve('path-browserify'),
    // Polyfills for Node HTTP/HTTPS modules required by some packages (e.g. axios)
    http: require.resolve('stream-http'),
    https: require.resolve('https-browserify'),
    zlib: require.resolve('browserify-zlib'),
    url: require.resolve('url'),
  },
  // Add resolveRequest to handle React Native Skia properly
  resolveRequest: (context, moduleName, platform) => {
    // Ensure React Native Skia is resolved correctly
    if (moduleName === '@shopify/react-native-skia') {
      try {
        return context.resolveRequest(context, moduleName, platform);
      } catch (e) {
        console.error('Error resolving React Native Skia:', e);
      }
    }
    return context.resolveRequest(context, moduleName, platform);
  },
  // Enable Node.js-style subpath exports (e.g. "@privy-io/expo/ui")
  unstable_enablePackageExports: true,
  // Prioritize "react-native" and "browser" conditions when resolving package exports
  unstable_conditionNames: ['react-native', 'browser', 'import', 'require', 'default'],
};

module.exports = config;
