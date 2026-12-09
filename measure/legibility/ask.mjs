// Asks an agent each question about one version of an item, several times, and
// writes the raw answers to build/legibility/<item>/<version>.json for scoring.
//
//   node measure/legibility/ask.mjs <version file> <questions.json> [--times 5] [--model sonnet]
//
// The agent runs in an empty directory with no tools, so the document on standard
// input is all it can read. A .ui file is sent with its comment lines removed, as
// component-scope.md §8 measures a source.

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const SYSTEM = 'You are given a document describing a user interface on standard input. ' +
  'Answer the question using only that document. Reply with the answer alone, on one line. ' +
  'If the document does not say, reply "not shown".';
const PARALLEL = 4;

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

function readDocument(path) {
  const text = readFileSync(path, 'utf8');
  if (!path.endsWith('.ui')) return text;
  return text.split(/\r?\n/).filter((line) => !line.trimStart().startsWith('#')).join('\n');
}

function ask(document, question, model, cwd) {
  const args = ['-p', question, '--model', model, '--tools', '', '--strict-mcp-config',
    '--system-prompt', SYSTEM, '--no-session-persistence', '--output-format', 'json'];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`claude exited ${code}: ${out}`));
      resolve(JSON.parse(out).result.trim());
    });
    child.stdin.end(document);
  });
}

async function runAll(jobs) {
  const results = new Array(jobs.length);
  let next = 0;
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
const document = readDocument(version);
const list = JSON.parse(readFileSync(questions, 'utf8'));
const cwd = mkdtempSync(join(tmpdir(), 'legibility-'));

const jobs = list.flatMap((item) =>
  Array.from({ length: times }, () => () => ask(document, item.q, model, cwd)));
const answers = await runAll(jobs);

const record = list.map((item, i) => ({ ...item, answers: answers.slice(i * times, (i + 1) * times) }));
const outDir = join('build', 'legibility', basename(dirname(questions)));
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, `${basename(version)}.json`);
writeFileSync(outPath, JSON.stringify({ version, model, times, record }, null, 2) + '\n');
console.log(outPath);
