// Asks an agent each question about one version of an item, several times, and
// writes the raw answers to build/legibility/<item>/<version>.json for scoring.
//
//   node measure/legibility/ask.mjs <version file> <questions.json> [--times 5] [--model sonnet]
//
// A version is a text file or a .png image; ../claude.mjs says how each is sent.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { call, readVersion } from '../claude.mjs';

const SYSTEM = 'You are given a user interface, as a document or an image, and a question about it. ' +
  'Answer the question using only what you are given. Reply with the answer alone, on one line. ' +
  'If it does not say, reply "not shown".';
const PARALLEL = 8;

function parseArgs(argv) {
  const [version, questions, ...rest] = argv;
  if (!version || !questions) {
    console.error('usage: ask.mjs <version file> <questions.json> [--times N] [--model M]');
    process.exit(2);
  }
  const flag = (name, fallback) => {
    const at = rest.indexOf(`--${name}`);
    return at === -1 ? fallback : rest[at + 1];
  };
  return { version, questions, times: Number(flag('times', 5)), model: flag('model', 'sonnet') };
}

// The first call runs alone so that it caches the version, and the rest read the
// cache instead of each paying to write it.
async function runAll(jobs) {
  const results = new Array(jobs.length);
  results[0] = await jobs[0]();
  let next = 1;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return results;
}

const { version, questions, times, model } = parseArgs(process.argv.slice(2));
const content = readVersion(version);
const list = JSON.parse(readFileSync(questions, 'utf8'));

const jobs = list.flatMap((item) => Array.from({ length: times }, () => async () =>
  (await call({ version: content, prompt: item.q, system: SYSTEM, model })).reply));
const answers = await runAll(jobs);

const record = list.map((item, i) => ({ ...item, answers: answers.slice(i * times, (i + 1) * times) }));
const outDir = join('build', 'legibility', basename(dirname(questions)));
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, `${basename(version)}.json`);
writeFileSync(outPath, JSON.stringify({ version, model, times, record }, null, 2) + '\n');
console.log(outPath);
