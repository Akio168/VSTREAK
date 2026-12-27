const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The 3D body model. Metro does not treat .glb as an asset by default.
config.resolver.assetExts.push('glb');

// The exercise images may not be committed. When they have been imported (npm run import-demos), this swaps the
// committed empty map for the generated index. Without them the app builds and shows its "No demo" state.
const EMPTY_MAP = '@/modules/gym/demos/demoAssets';
const generatedIndex = path.join(__dirname, 'assets/exercise-demos/index.js');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === EMPTY_MAP && fs.existsSync(generatedIndex)) {
    return { type: 'sourceFile', filePath: generatedIndex };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
