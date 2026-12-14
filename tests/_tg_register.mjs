// Test-only preload: registers the resolution hooks below.
// Used because `tsx --test` needs to spawn a child process for its esbuild
// service, which this Windows sandbox denies (EPERM). Invoked as:
//   node --test --test-isolation=none --import ./tests/_tg_register.mjs "tests/*.test.ts"
import { register } from 'node:module';

register('./_tg_hooks.mjs', import.meta.url);
