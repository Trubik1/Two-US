// Test-only module-resolution hooks for server/routes/*.ts.
//
// Registered from inside tests/routes.test.mjs (module.register) so the shared
// tests/_tg_register.mjs preload does not have to change. It:
//  - maps `express` to tests/_express_shim.mjs, which also provides the
//    `Request` / `Response` type names the route modules import as values;
//  - maps the routes' server-side dependencies (../db.js, ../config.js,
//    ../telegram.js) to the in-memory stubs in tests/_routes_stubs.mjs;
//  - maps './x.js' to './x.ts' when only the TypeScript source exists, the same
//    fallback tests/_tg_hooks.mjs applies.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STUBS_URL = new URL('./_routes_stubs.mjs', import.meta.url).href;
const EXPRESS_SHIM_URL = new URL('./_express_shim.mjs', import.meta.url).href;

// Real modules of server/ that the route layer talks to, and the stub replacing them.
const SERVER_STUBBED = ['/server/db.ts', '/server/config.ts', '/server/telegram.ts'];

function asTsUrl(specifier, context) {
  if (!specifier.startsWith('.') || !specifier.endsWith('.js') || !context.parentURL) return null;
  const tsUrl = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL);
  return existsSync(fileURLToPath(tsUrl)) ? tsUrl.href : null;
}

export async function resolve(specifier, context, next) {
  let resolved;
  try {
    resolved = await next(specifier, context);
  } catch (error) {
    const tsUrl = asTsUrl(specifier, context);
    if (!tsUrl) throw error;
    resolved = { url: tsUrl, format: 'module-typescript', shortCircuit: true };
  }

  const url = resolved.url.replace(/\\/g, '/');

  if (context.parentURL !== EXPRESS_SHIM_URL && url.endsWith('/node_modules/express/index.js')) {
    return { url: EXPRESS_SHIM_URL, format: 'module', shortCircuit: true };
  }
  if (SERVER_STUBBED.some((suffix) => url.endsWith(suffix))) {
    return { url: STUBS_URL, format: 'module', shortCircuit: true };
  }
  return resolved;
}
