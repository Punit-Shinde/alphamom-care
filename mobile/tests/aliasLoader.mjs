// Lets `node --test` run the app's plain TypeScript modules: maps @shared/* and
// extensionless imports to .ts files (Node strips the types itself).
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const shared = new URL('../shared/src/', ${JSON.stringify(new URL('../', import.meta.url).href)});
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@shared/')) spec = new URL(spec.slice(8), shared).href;
  if ((spec.startsWith('.') || spec.startsWith('file:')) && !/\\.[cm]?[jt]s$/.test(spec) && ctx.parentURL) {
    const url = new URL(spec, ctx.parentURL);
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      if (existsSync(fileURLToPath(url.href + ext))) return next(url.href + ext, ctx);
    }
  }
  return next(spec, ctx);
}`)
);
