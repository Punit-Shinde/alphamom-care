// Lets the app import the repo's shared/ folder (logic shared with the backend) via @shared/*.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const SHARED = path.resolve(__dirname, '../shared');
const config = getDefaultConfig(__dirname);
// Expo SQLite bundles a WebAssembly worker even when web uses blob storage.
if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');
config.watchFolders = [...(config.watchFolders || []), SHARED];

// shared/ is also compiled for Node, which needs './x.js' in imports between its files.
// Those files are .ts on disk, so drop the extension and let Metro find them.
const defaultResolve = config.resolver.resolveRequest;
// @shared/<file> is also mapped here, not only in tsconfig paths, so it resolves even when the
// dev server started before tsconfig changed or runs without tsconfig path support.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  let name = moduleName;
  if (name.startsWith('@shared/')) name = path.join(SHARED, 'src', name.slice('@shared/'.length));
  else if (context.originModulePath.startsWith(SHARED) && name.startsWith('.') && name.endsWith('.js')) name = name.slice(0, -3);
  return (defaultResolve || context.resolveRequest)(context, name, platform);
};

module.exports = config;
