// The token cost of one version, measured as component-scope.md §8 measures a
// source: the input tokens of a fixed prompt sent with the version, less the same
// prompt sent alone.
//
//   node measure/legibility/cost.mjs <version file> [--model sonnet]

import { basename } from 'node:path';
import { call, readVersion } from './claude.mjs';

const [path, flag, value] = process.argv.slice(2);
if (!path) {
  console.error('usage: cost.mjs <version file> [--model M]');
  process.exit(2);
}
const model = flag === '--model' ? value : 'sonnet';
const ask = (version) => call({ version, prompt: 'Reply OK.', system: 'Reply OK.', model });
const [alone, withVersion] = await Promise.all([ask(null), ask(readVersion(path))]);
console.log(`${basename(path)}: ${withVersion.tokens - alone.tokens} tokens`);
