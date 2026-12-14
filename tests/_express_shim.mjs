// Test-only stand-in for the `express` package.
// The route modules import `Request` / `Response` as *values* (they are types),
// and Node's type stripping does not elide named imports, so those names have to
// exist at link time. Re-export the real library and add placeholders.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const express = require('express');

export default express;
export const Router = express.Router;
export const json = express.json;
export const urlencoded = express.urlencoded;
export const raw = express.raw;
export const text = express.text;
export const staticMiddleware = express.static;

// Type-only names imported by server/routes/*.ts — never used at runtime.
export const Request = undefined;
export const Response = undefined;
export const NextFunction = undefined;
