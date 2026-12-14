// Lets the app import the repo's shared/ folder (logic shared with the backend) via @shared/*.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const SHARED = path.resolve(__dirname, '../shared');
const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders || []), SHARED];

// shared/ is also compiled for Node, which needs './x.js' in imports between its files.
// Those files are .ts on disk, so drop the extension and let Metro find them.
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromShared = context.originModulePath.startsWith(SHARED);
  const name = fromShared && moduleName.startsWith('.') && moduleName.endsWith('.js') ? moduleName.slice(0, -3) : moduleName;
  return (defaultResolve || context.resolveRequest)(context, name, platform);
};

module.exports = config;
