// Lets `node --test` run the app's plain TypeScript modules: maps @shared/* and
// extensionless imports to .ts files (Node strips the types itself).
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const shared = new URL('../shared/src/', ${JSON.stringify(new URL('../', import.meta.url).href)});
// Native-only modules swapped for in-memory stubs so the offline API runs under node
const stubs = {
  '/src/offline/storage/index.ts': new URL('stubs/offlineStorage.mjs', ${JSON.stringify(import.meta.url)}).href,
  '/src/api/client.ts': new URL('stubs/apiClient.mjs', ${JSON.stringify(import.meta.url)}).href,
  '/src/api/deviceStorage.ts': new URL('stubs/apiClient.mjs', ${JSON.stringify(import.meta.url)}).href,
};
const stubFor = (href) => Object.entries(stubs).find(([end]) => href.endsWith(end))?.[1];
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@shared/')) spec = new URL(spec.slice(8), shared).href;
  if ((spec.startsWith('.') || spec.startsWith('file:')) && !/\\.[cm]?[jt]s$/.test(spec) && ctx.parentURL) {
    const url = new URL(spec, ctx.parentURL);
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      if (existsSync(fileURLToPath(url.href + ext))) return next(stubFor(url.href + ext) ?? url.href + ext, ctx);
    }
  }
  // shared/ uses node-style "./x.js" imports for files that are really ./x.ts
  if (spec.startsWith('.') && spec.endsWith('.js') && ctx.parentURL) {
    const ts = new URL(spec.slice(0, -3) + '.ts', ctx.parentURL);
    if (existsSync(fileURLToPath(ts.href))) return next(ts.href, ctx);
  }
  return next(spec, ctx);
}`)
);
