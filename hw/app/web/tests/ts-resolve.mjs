// Lets `node --test` run TypeScript sources that use extensionless relative
// imports (Next.js style). Usage:
//   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/*.test.ts
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\\.[cm]?[jt]sx?($|\\?)/.test(specifier)) {
    try { return await next(specifier + '.ts', context); } catch {}
  }
  return next(specifier, context);
}`),
  import.meta.url,
);
