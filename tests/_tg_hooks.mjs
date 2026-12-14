// Test-only module-resolution hooks:
//  - maps the tgcloud platform SDK ('sdk', 'sdk/db') to tests/_tg_sdk_stub.mjs
//  - maps './x.js' to './x.ts' when only the TypeScript source exists, so the
//    project's TS modules load through Node's built-in type stripping.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function resolve(specifier, context, next) {
  if (specifier === 'sdk' || specifier.startsWith('sdk/')) {
    return {
      url: new URL('./_tg_sdk_stub.mjs', import.meta.url).href,
      format: 'module',
      shortCircuit: true,
    };
  }

  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL) {
      const tsUrl = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL);
      if (existsSync(fileURLToPath(tsUrl))) {
        return { url: tsUrl.href, format: 'module-typescript', shortCircuit: true };
      }
    }
    throw error;
  }
}
